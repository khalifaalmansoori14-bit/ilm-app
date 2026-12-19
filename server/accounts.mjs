// Accounts, plans and daily limits.
// Sign-in is Supabase (free tier). Without SUPABASE_* settings everyone is a guest and limits are per phone.
const SB_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SB_ANON = process.env.SUPABASE_ANON_KEY || "";       // public key, safe to show in the app
const SB_SERVICE = process.env.SUPABASE_SERVICE_KEY || ""; // secret, server only
export const authOn = Boolean(SB_URL && SB_ANON && SB_SERVICE);
export const authConfig = authOn ? { url: SB_URL, anonKey: SB_ANON } : null;

// AI requests per day (a lesson with its drawing is about 2).
export const LIMITS = {
  guest: Number(process.env.ILM_LIMIT_GUEST || 8),
  free: Number(process.env.ILM_LIMIT_FREE || 10),
  plus: Number(process.env.ILM_LIMIT_PLUS || 100),
  founder: Number(process.env.ILM_LIMIT_FOUNDER || 250),
};
const GLOBAL_DAILY = Number(process.env.ILM_GLOBAL_DAILY || 3000);

const tokenCache = new Map(); // access token -> { user, at }
const planCache = new Map();  // user id -> { plan, at }

async function sb(pathname, opts = {}) {
  const r = await fetch(SB_URL + pathname, { ...opts, headers: { apikey: SB_SERVICE, authorization: "Bearer " + SB_SERVICE, "content-type": "application/json", ...(opts.headers || {}) } });
  if (!r.ok) throw new Error("supabase " + r.status + " " + (await r.text()).slice(0, 200));
  return r.status === 204 ? null : r.json().catch(() => null);
}

export async function userFrom(req) {
  if (!authOn) return null;
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
  if (!m) return null;
  const hit = tokenCache.get(m[1]);
  if (hit && Date.now() - hit.at < 5 * 60e3) return hit.user;
  try {
    const r = await fetch(SB_URL + "/auth/v1/user", { headers: { apikey: SB_ANON, authorization: "Bearer " + m[1] } });
    if (!r.ok) return null;
    const u = await r.json();
    const user = { id: u.id, email: u.email };
    tokenCache.set(m[1], { user, at: Date.now() });
    if (tokenCache.size > 5000) tokenCache.delete(tokenCache.keys().next().value);
    return user;
  } catch { return null; }
}

export async function planOf(user) {
  if (!user) return "guest";
  const hit = planCache.get(user.id);
  if (hit && Date.now() - hit.at < 60e3) return hit.plan;
  let plan = "free";
  try {
    const rows = await sb(`/rest/v1/profiles?id=eq.${user.id}&select=plan`);
    if (rows && rows[0] && ["free", "plus", "founder"].includes(rows[0].plan)) plan = rows[0].plan;
  } catch (e) { console.error(e.message); }
  planCache.set(user.id, { plan, at: Date.now() });
  return plan;
}

export async function setPlan(userId, fields) {
  await sb(`/rest/v1/profiles?on_conflict=id`, { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ id: userId, ...fields, updated_at: new Date().toISOString() }) });
  planCache.delete(userId);
}

export async function profileByCustomer(customerId) {
  const rows = await sb(`/rest/v1/profiles?stripe_customer=eq.${encodeURIComponent(customerId)}&select=id,plan`);
  return rows && rows[0];
}

// Delete the account: profile row and the sign-in user (Supabase admin API).
export async function deleteUser(userId) {
  await sb(`/rest/v1/profiles?id=eq.${userId}`, { method: "DELETE" }).catch(e => console.error(e.message));
  await sb(`/auth/v1/admin/users/${userId}`, { method: "DELETE" });
  planCache.delete(userId);
}

export async function customerOf(userId) {
  const rows = await sb(`/rest/v1/profiles?id=eq.${userId}&select=stripe_customer`);
  return rows && rows[0] && rows[0].stripe_customer;
}

// --- daily counters (in memory; reset at midnight UTC and on restart) ---
let day = "";
let used = new Map(), extras = new Map(), total = 0;
function roll() { const d = new Date().toISOString().slice(0, 10); if (d !== day) { day = d; used = new Map(); extras = new Map(); total = 0; } }

// Which kind of request is this? Business plans and role paths are premium features.
export function kindOf(prompt) {
  if (prompt.startsWith("You are Ilm's business mentor. The learner wants to open this business")) return "biz";
  if (prompt.startsWith("You are Ilm, a tutor that builds a personal learning path")) return "goal";
  return "lesson";
}

export function usage(who, plan) { roll(); return { used: used.get(who) || 0, limit: LIMITS[plan] }; }

// Returns null if allowed (and counts it), or a refusal code.
export function take(who, plan, kind) {
  roll();
  if (total >= GLOBAL_DAILY) return "busy";
  const n = used.get(who) || 0;
  if (n >= LIMITS[plan]) return "limit";
  const premium = (kind === "biz" && plan !== "founder") || (kind === "goal" && plan !== "plus" && plan !== "founder");
  if (premium) {
    const key = who + ":" + kind;
    if ((extras.get(key) || 0) >= 1) return kind === "biz" ? "founder" : "plus";
    extras.set(key, (extras.get(key) || 0) + 1);
  }
  used.set(who, n + 1); total++;
  return null;
}
