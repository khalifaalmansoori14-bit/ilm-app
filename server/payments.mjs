// Subscriptions with Stripe Checkout. Off until STRIPE_SECRET_KEY and the price IDs are set.
import { createHmac, timingSafeEqual } from "node:crypto";
import { setPlan, profileByCustomer, customerOf } from "./accounts.mjs";

const SK = process.env.STRIPE_SECRET_KEY || "";
const WH = process.env.STRIPE_WEBHOOK_SECRET || "";
const PRICES = {
  plus: { month: process.env.STRIPE_PRICE_PLUS_MONTH, year: process.env.STRIPE_PRICE_PLUS_YEAR },
  founder: { month: process.env.STRIPE_PRICE_FOUNDER_MONTH, year: process.env.STRIPE_PRICE_FOUNDER_YEAR },
};
const TRIAL_DAYS = Number(process.env.ILM_TRIAL_DAYS ?? 7);
export const paymentsOn = Boolean(SK && WH && PRICES.plus.month && PRICES.founder.month);

async function stripe(pathname, params) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null) body.append(k, String(v));
  const r = await fetch("https://api.stripe.com/v1" + pathname, { method: "POST", headers: { authorization: "Bearer " + SK, "content-type": "application/x-www-form-urlencoded" }, body });
  const j = await r.json();
  if (!r.ok) throw new Error("stripe " + r.status + " " + (j.error && j.error.message));
  return j;
}

export async function checkout(user, plan, period, origin) {
  const price = PRICES[plan] && (PRICES[plan][period] || PRICES[plan].month);
  if (!price) throw new Error("no price");
  const customer = await customerOf(user.id).catch(() => null);
  const s = await stripe("/checkout/sessions", {
    mode: "subscription",
    "line_items[0][price]": price, "line_items[0][quantity]": 1,
    client_reference_id: user.id,
    ...(customer ? { customer } : { customer_email: user.email }),
    "metadata[plan]": plan, "metadata[uid]": user.id,
    "subscription_data[metadata][plan]": plan, "subscription_data[metadata][uid]": user.id,
    // 7-day free trial on Plus for first-time customers.
    ...(plan === "plus" && !customer && TRIAL_DAYS > 0 ? { "subscription_data[trial_period_days]": TRIAL_DAYS } : {}),
    allow_promotion_codes: true,
    success_url: origin + "/?upgraded=1", cancel_url: origin + "/",
  });
  return s.url;
}

// Cancel every live subscription of a customer right away (used when an account is deleted).
export async function cancelAll(customer) {
  if (!SK || !customer) return;
  const r = await fetch("https://api.stripe.com/v1/subscriptions?status=all&limit=100&customer=" + encodeURIComponent(customer), { headers: { authorization: "Bearer " + SK } });
  const j = await r.json(); if (!r.ok) throw new Error("stripe " + r.status);
  for (const s of j.data || []) if (!["canceled", "incomplete_expired"].includes(s.status)) {
    const d = await fetch("https://api.stripe.com/v1/subscriptions/" + s.id, { method: "DELETE", headers: { authorization: "Bearer " + SK } });
    if (!d.ok) throw new Error("stripe cancel " + d.status);
  }
}

export async function portal(user, origin) {
  const customer = await customerOf(user.id);
  if (!customer) throw new Error("no customer");
  const s = await stripe("/billing_portal/sessions", { customer, return_url: origin + "/" });
  return s.url;
}

function verify(raw, header) {
  const parts = Object.fromEntries(String(header || "").split(",").map(p => p.split("=")));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 600) return false;
  const want = createHmac("sha256", WH).update(parts.t + "." + raw).digest();
  const got = Buffer.from(parts.v1, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function webhook(raw, sigHeader) {
  if (!verify(raw, sigHeader)) return 400;
  const ev = JSON.parse(raw);
  const o = ev.data && ev.data.object;
  if (ev.type === "checkout.session.completed" && o.client_reference_id) {
    await setPlan(o.client_reference_id, { plan: (o.metadata && o.metadata.plan) || "plus", stripe_customer: o.customer });
  } else if (ev.type === "customer.subscription.updated" || ev.type === "customer.subscription.deleted") {
    const live = ev.type === "customer.subscription.updated" && ["active", "trialing", "past_due"].includes(o.status);
    const uid = (o.metadata && o.metadata.uid) || (await profileByCustomer(o.customer).catch(() => null) || {}).id;
    if (uid) await setPlan(uid, { plan: live ? (o.metadata && o.metadata.plan) || "plus" : "free", stripe_customer: o.customer });
  }
  return 200;
}
