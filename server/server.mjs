// Ilm server: serves the web app and forwards lesson requests to Claude.
// The Anthropic API key lives only here (env ANTHROPIC_API_KEY), never in the phone app.
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { createHash } from "node:crypto";
import { authOn, authConfig, userFrom, planOf, kindOf, take, usage, LIMITS, deleteUser, customerOf } from "./accounts.mjs";
import * as stripePay from "./payments.mjs";
import * as polarPay from "./polar.mjs";
import * as storePay from "./revenuecat.mjs";
import { record, overBudget, spend, BACKUP } from "./costs.mjs";
// Polar (merchant of record, no licence needed) wins if configured; otherwise Stripe (needs a UAE trade licence).
const pay = polarPay.polarOn ? { name: "polar", ...polarPay } : { name: stripePay.paymentsOn ? "stripe" : null, ...stripePay };
const paymentsOn = Boolean(pay.name);

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, "public");
const PORT = Number(process.env.PORT || 8787);
// Everyone gets the strongest model. If today's AI spend passes ILM_DAILY_BUDGET, answers switch to the backup model until midnight UTC.
const MODEL = process.env.ILM_MODEL || "claude-opus-5-5";
const EFFORT = process.env.ILM_EFFORT || "low"; // lessons are short; low keeps them fast and affordable
const modelNow = () => overBudget() ? BACKUP : MODEL;
const MAX_PROMPT = 24000;

// Saved answers: the same request (e.g. the same topic or first lesson) is answered from memory for free.
const CACHE_MAX = Number(process.env.ILM_CACHE_MAX || 1000);
const cache = new Map();
const keyOf = (model, prompt) => createHash("sha256").update(model + "\n" + prompt).digest("hex");
function remember(k, text) { cache.set(k, text); if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value); }

const interest = {}, interestSeen = new Set(), startedAt = new Date().toISOString();
const hasKey = Boolean(process.env.ANTHROPIC_API_KEY);
const client = hasKey ? new Anthropic() : null;

const SYSTEM = `You are the engine of Ilm, a learning app with short visual lessons across 12 fields of knowledge, business roadmaps and learning paths.
Follow the app's request exactly and return only what it asks for (usually JSON or a single SVG). Stay on education. If a request is not about learning, explaining, a business plan or a learning path, reply with {"error":"off_topic"}.

Quality bar (this is what makes Ilm worth paying for):
- Accuracy first. Before you answer, check every name, date, number and quote. If you are not sure a detail is right, leave it out or say "about". Never invent statistics, quotes or sources.
- Be specific: real people, real companies, real places, real years. Prefer the surprising but true example over the famous cliché.
- Show cause and effect: why it happened, not only what happened, and what someone can do differently because of it.
- Write for a smart reader who is new to the topic: short sentences, no jargon without a plain explanation.
- Arabic text must be natural Modern Standard Arabic, not a word-for-word translation.
- Visuals must carry the idea on their own; numbers in charts must be real and to the right scale.
- Respect every length limit and the exact output format; the app reads your answer with a machine.`;

// Legal pages (Stripe and the app stores need them). Set ILM_COMPANY and ILM_SUPPORT_EMAIL on Render.
const COMPANY = process.env.ILM_COMPANY || "Ilm";
const SUPPORT = process.env.ILM_SUPPORT_EMAIL || "";
const LEGAL = new Set(["/terms.html", "/privacy.html"]), LEGAL_DATE = "19 December 2026";
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".css": "text/css" };

async function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const file = path.join(PUBLIC, path.normalize(p));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403).end(); return; }
  try {
    let body = await fs.readFile(file);
    if (LEGAL.has(p)) body = String(body).replaceAll("{{COMPANY}}", esc(COMPANY)).replaceAll("{{EMAIL}}", esc(SUPPORT)).replaceAll("{{DATE}}", LEGAL_DATE).replaceAll("{{PAYER}}", pay.name === "polar" ? "Polar" : "Stripe");
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": p === "/sw.js" || p.endsWith(".html") ? "no-cache" : "public, max-age=3600" });
    res.end(body);
  } catch { res.writeHead(404, { "content-type": "text/plain" }).end("Not found"); }
}

async function readRaw(req) {
  let raw = "";
  for await (const chunk of req) { raw += chunk; if (raw.length > MAX_PROMPT * 2) throw new Error("too big"); }
  return raw;
}
const readJson = async req => JSON.parse(await readRaw(req));
const json = (res, code, obj) => res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(obj));
const deviceOf = req => String(req.headers["x-ilm-device"] || req.socket.remoteAddress || "anon").slice(0, 80);
const originOf = req => process.env.PUBLIC_URL || ("https://" + (req.headers["x-forwarded-host"] || req.headers.host));

async function who(req) {
  const user = await userFrom(req);
  const plan = await planOf(user);
  return { user, plan, id: user ? "u:" + user.id : "d:" + deviceOf(req) };
}

async function sample(req, res) {
  if (!client) { res.writeHead(503, { "content-type": "text/plain" }).end("AI key not set"); return; }
  let body;
  try { body = await readJson(req); } catch { res.writeHead(400).end("bad request"); return; }
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  if (!prompt || prompt.length > MAX_PROMPT) { res.writeHead(400).end("bad prompt"); return; }
  const model = modelNow();
  const k = keyOf(model, prompt);
  if (cache.has(k)) {
    const text = cache.get(k); cache.delete(k); cache.set(k, text); // keep recently used
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-ilm-cache": "hit" }).end(text);
    return;
  }
  const w = await who(req);
  const no = take(w.id, w.plan, kindOf(prompt));
  if (no === "busy") { res.writeHead(429, { "content-type": "text/plain" }).end("busy"); return; }
  if (no) { json(res, 402, { code: no, plan: w.plan }); return; }

  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" });
  try {
    // Server-side fallbacks exist for Opus / Sonnet / Fable, not for Haiku.
    const fb = /haiku/.test(model) ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
    const stream = client.beta.messages.stream({
      model,
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { effort: EFFORT },
      ...fb,
      messages: [{ role: "user", content: prompt }],
    });
    let text = "";
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") { text += event.delta.text; res.write(event.delta.text); }
    }
    const final = await stream.finalMessage();
    record(final.model || model, final.usage);
    if (final.stop_reason === "refusal") res.write("\u0000ERR refusal");
    else if (final.stop_reason === "end_turn" && text) remember(k, text);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) console.error("Anthropic rate limit");
    else if (e instanceof Anthropic.APIError) console.error("Anthropic error", e.status, e.message);
    else console.error(e);
    res.write("\u0000ERR");
  }
  res.end();
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/v1/health") { res.writeHead(hasKey ? 200 : 503, { "content-type": "application/json" }).end(JSON.stringify({ ok: hasKey, model: modelNow() })); return; }
  if (url.pathname === "/v1/sample" && req.method === "POST") return sample(req, res);
  if (url.pathname === "/v1/interest" && req.method === "POST") {
    // "Would pay" taps while payments are off. Counted once per device per plan; no personal data.
    try { const b = await readJson(req); const k = (b.plan === "founder" ? "founder" : "plus") + "-" + (b.period === "year" ? "year" : "month");
      const d = deviceOf(req); if (!interestSeen.has(d + k)) { interestSeen.add(d + k); interest[k] = (interest[k] || 0) + 1; console.log("INTEREST", k, JSON.stringify(interest)); } } catch {}
    return json(res, 200, { ok: true });
  }
  if (url.pathname === "/terms" || url.pathname === "/privacy") { res.writeHead(301, { location: url.pathname + ".html" }).end(); return; }
  // Launch checklist: what is switched on (never shows secrets).
  if (url.pathname === "/v1/ready") return json(res, 200, { ai: hasKey, model: modelNow(), signIn: authOn, payments: paymentsOn, paymentProvider: pay.name, storeSubscriptions: storePay.on, trialDays: Number(process.env.ILM_TRIAL_DAYS ?? 7), company: COMPANY !== "Ilm", supportEmail: Boolean(SUPPORT), publicUrl: process.env.PUBLIC_URL || null, legal: ["/terms", "/privacy"] });
  if (url.pathname === "/v1/delete-account" && req.method === "POST") {
    const w = await who(req); if (!w.user) return json(res, 401, { code: "signin" });
    try { if (pay.name === "polar") await pay.cancelAll(w.user.id); else await stripePay.cancelAll(await customerOf(w.user.id).catch(() => null)); await deleteUser(w.user.id); console.log("account deleted"); return json(res, 200, { ok: true }); }
    catch (e) { console.error(e.message); return json(res, 500, { code: "failed" }); }
  }
  if (url.pathname === "/v1/config") return json(res, 200, { auth: authConfig, payments: paymentsOn, limits: LIMITS, support: SUPPORT || null });
  if (url.pathname === "/v1/stats") return json(res, 200, { wouldPay: interest, since: startedAt, ai: spend() });
  if (url.pathname === "/v1/me") { const w = await who(req); return json(res, 200, { plan: w.plan, id: w.user && w.user.id, email: w.user && w.user.email, ...usage(w.id, w.plan) }); }
  if (url.pathname === "/v1/checkout" && req.method === "POST") {
    if (!paymentsOn) return json(res, 503, { code: "payments_off" });
    const w = await who(req); if (!w.user) return json(res, 401, { code: "signin" });
    try { const b = await readJson(req); const plan = b.plan === "founder" ? "founder" : "plus"; return json(res, 200, { url: await pay.checkout(w.user, plan, b.period === "year" ? "year" : "month", originOf(req)) }); }
    catch (e) { console.error(e.message); return json(res, 500, { code: "failed" }); }
  }
  if (url.pathname === "/v1/portal" && req.method === "POST") {
    const w = await who(req); if (!w.user || !paymentsOn) return json(res, 400, { code: "no" });
    try { return json(res, 200, { url: await pay.portal(w.user, originOf(req)) }); } catch (e) { console.error(e.message); return json(res, 500, { code: "failed" }); }
  }
  if (url.pathname === "/v1/stripe-webhook" && req.method === "POST") {
    if (pay.name !== "stripe") return json(res, 404, {});
    try { const code = await pay.webhook(await readRaw(req), req.headers["stripe-signature"]); return json(res, code, { ok: code === 200 }); }
    catch (e) { console.error(e.message); return json(res, 500, {}); }
  }
  if (url.pathname === "/v1/polar-webhook" && req.method === "POST") {
    if (pay.name !== "polar") return json(res, 404, {});
    try { const code = await pay.webhook(await readRaw(req), req.headers); return json(res, code, { ok: code === 200 }); }
    catch (e) { console.error(e.message); return json(res, 500, {}); }
  }
  if (url.pathname === "/v1/revenuecat-webhook" && req.method === "POST") {
    try { const code = await storePay.webhook(await readRaw(req), req.headers); return json(res, code, { ok: code === 200 }); }
    catch (e) { console.error(e.message); return json(res, 500, {}); }
  }
  if (req.method === "GET") return serveStatic(req, res);
  res.writeHead(405).end();
}).listen(PORT, () => console.log(`Ilm running on http://localhost:${PORT}  (AI ${hasKey ? "on, " + MODEL : "OFF: set ANTHROPIC_API_KEY"}; accounts ${authOn ? "on" : "off"}; payments ${pay.name || "off"})`));
