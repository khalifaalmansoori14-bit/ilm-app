// App Store / Google Play subscriptions, through RevenueCat.
// The phone app logs in to RevenueCat with the Supabase user id, so
// app_user_id here is the same id as profiles.id.
import { timingSafeEqual } from "node:crypto";
import { authOn, setPlan } from "./accounts.mjs";

const AUTH = process.env.REVENUECAT_WEBHOOK_AUTH || "";
export const on = Boolean(AUTH && authOn);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GIVE = new Set(["INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE", "UNCANCELLATION", "SUBSCRIPTION_EXTENDED", "TEMPORARY_ENTITLEMENT_GRANT"]);

function same(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

export function planFrom(ev) {
  const ids = [...(ev.entitlement_ids || []), ev.entitlement_id, ev.new_product_id, ev.product_id].filter(Boolean).join(" ").toLowerCase();
  return ids.includes("founder") ? "founder" : "plus";
}

// Returns an HTTP status code.
export async function webhook(raw, headers) {
  if (!on) return 404;
  if (!same(headers.authorization || "", AUTH) && !same(headers.authorization || "", "Bearer " + AUTH)) return 401;
  let body; try { body = JSON.parse(raw); } catch { return 400; }
  const ev = body && body.event; if (!ev) return 400;
  const ids = [ev.app_user_id, ev.original_app_user_id, ...(ev.aliases || [])].filter(id => UUID.test(id || ""));
  if (!ids.length) return 200; // anonymous buyer: nothing to link yet
  const userId = ids[0];
  if (GIVE.has(ev.type)) await setPlan(userId, { plan: planFrom(ev) });
  else if (ev.type === "EXPIRATION") await setPlan(userId, { plan: "free" });
  // CANCELLATION / BILLING_ISSUE: keep the plan until EXPIRATION arrives.
  return 200;
}
