// Subscriptions through Polar (merchant of record: Polar sells on your behalf, so no UAE licence or Stripe account is needed to start).
// On when POLAR_ACCESS_TOKEN, POLAR_WEBHOOK_SECRET and the Plus/Founder monthly product IDs are set. Polar wins over Stripe if both are set.
import { createHmac, timingSafeEqual } from "node:crypto";
import { setPlan } from "./accounts.mjs";

const TOKEN = process.env.POLAR_ACCESS_TOKEN || "";
const SECRET = process.env.POLAR_WEBHOOK_SECRET || "";
const API = process.env.POLAR_API_URL || (process.env.POLAR_SANDBOX === "1" ? "https://sandbox-api.polar.sh" : "https://api.polar.sh");
const PRODUCTS = {
  plus: { month: process.env.POLAR_PLUS_MONTH, year: process.env.POLAR_PLUS_YEAR },
  founder: { month: process.env.POLAR_FOUNDER_MONTH, year: process.env.POLAR_FOUNDER_YEAR },
};
const PLAN_OF = Object.fromEntries(Object.entries(PRODUCTS).flatMap(([plan, p]) => Object.values(p).filter(Boolean).map(id => [id, plan])));
export const polarOn = Boolean(TOKEN && SECRET && PRODUCTS.plus.month && PRODUCTS.founder.month);

async function polar(method, pathname, body) {
  const r = await fetch(API + pathname, { method, headers: { authorization: "Bearer " + TOKEN, "content-type": "application/json", accept: "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) throw new Error("polar " + r.status + " " + JSON.stringify(j && (j.detail || j.error) || "").slice(0, 200));
  return j;
}

// The Ilm user id is Polar's external customer id, so no extra table is needed.
export async function checkout(user, plan, period, origin) {
  const product = PRODUCTS[plan] && (PRODUCTS[plan][period] || PRODUCTS[plan].month);
  if (!product) throw new Error("no product");
  const c = await polar("POST", "/v1/checkouts/", {
    products: [product], external_customer_id: user.id, customer_email: user.email,
    metadata: { plan, uid: user.id }, success_url: origin + "/?upgraded=1", return_url: origin + "/",
  });
  return c.url;
}

export async function portal(user, origin) {
  const s = await polar("POST", "/v1/customer-sessions/", { external_customer_id: user.id, return_url: origin + "/" });
  return s.customer_portal_url;
}

// Revoke every live subscription (used when an account is deleted).
export async function cancelAll(userId) {
  if (!polarOn || !userId) return;
  const j = await polar("GET", "/v1/subscriptions/?active=true&limit=100&external_customer_id=" + encodeURIComponent(userId));
  for (const s of (j && j.items) || []) await polar("DELETE", "/v1/subscriptions/" + s.id);
}

// Standard Webhooks signature: HMAC-SHA256 of "id.timestamp.body", keyed with the secret as shown in Polar.
export function verify(raw, h) {
  const id = h["webhook-id"], ts = h["webhook-timestamp"], sig = String(h["webhook-signature"] || "");
  if (!id || !ts || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 600) return false;
  const want = createHmac("sha256", Buffer.from(SECRET, "utf8")).update(`${id}.${ts}.${raw}`).digest();
  return sig.split(" ").some(part => {
    const got = Buffer.from(part.split(",")[1] || "", "base64");
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

const LIVE = ["active", "trialing", "past_due"];
export async function webhook(raw, headers) {
  if (!verify(raw, headers)) return 400;
  const ev = JSON.parse(raw);
  const s = ev.data || {};
  if (!String(ev.type).startsWith("subscription.")) return 200;
  const uid = (s.customer && s.customer.external_id) || (s.metadata && s.metadata.uid);
  if (!uid) { console.error("polar webhook: no user id on", ev.type); return 200; }
  const plan = PLAN_OF[s.product_id] || (s.metadata && s.metadata.plan) || "plus";
  const live = ev.type !== "subscription.revoked" && LIVE.includes(s.status);
  await setPlan(uid, { plan: live ? plan : "free" });
  console.log("polar", ev.type, s.status, live ? plan : "free");
  return 200;
}
