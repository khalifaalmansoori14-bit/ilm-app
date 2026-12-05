// Ilm server: serves the web app and forwards lesson requests to Claude.
// The Anthropic API key lives only here (env ANTHROPIC_API_KEY), never in the phone app.
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { createHash } from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, "public");
const PORT = Number(process.env.PORT || 8787);
const MODEL = process.env.ILM_MODEL || "claude-opus-5-5";
const EFFORT = process.env.ILM_EFFORT || "low"; // lessons are short; low keeps them fast and cheap
const PER_DEVICE_DAILY = Number(process.env.ILM_DEVICE_DAILY || 30); // AI calls per phone per day (a lesson is about 2)
const GLOBAL_DAILY = Number(process.env.ILM_GLOBAL_DAILY || 3000); // hard cap for the whole app per day, protects your bill
const MAX_PROMPT = 24000;

// Saved answers: the same request (e.g. the same topic or first lesson) is answered from memory for free.
const CACHE_MAX = Number(process.env.ILM_CACHE_MAX || 1000);
const cache = new Map();
const keyOf = prompt => createHash("sha256").update(MODEL + "\n" + prompt).digest("hex");
function remember(k, text) { cache.set(k, text); if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value); }

const hasKey = Boolean(process.env.ANTHROPIC_API_KEY);
const client = hasKey ? new Anthropic() : null;

const SYSTEM = `You are the engine of Ilm, a learning app with short visual lessons across 12 fields of knowledge, business roadmaps and learning paths.
Follow the app's request exactly and return only what it asks for (usually JSON or a single SVG). Stay on education. If a request is not about learning, explaining, a business plan or a learning path, reply with {"error":"off_topic"}.`;

// --- simple daily counters (in memory; resets on restart and at midnight UTC) ---
let day = new Date().toISOString().slice(0, 10);
let used = new Map();
let total = 0;
function allow(device) {
  const d = new Date().toISOString().slice(0, 10);
  if (d !== day) { day = d; used = new Map(); total = 0; }
  const n = used.get(device) || 0;
  if (n >= PER_DEVICE_DAILY || total >= GLOBAL_DAILY) return false;
  used.set(device, n + 1); total++;
  return true;
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".css": "text/css" };

async function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const file = path.join(PUBLIC, path.normalize(p));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403).end(); return; }
  try {
    const body = await fs.readFile(file);
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": p === "/sw.js" || p.endsWith(".html") ? "no-cache" : "public, max-age=3600" });
    res.end(body);
  } catch { res.writeHead(404, { "content-type": "text/plain" }).end("Not found"); }
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) { raw += chunk; if (raw.length > MAX_PROMPT * 2) throw new Error("too big"); }
  return JSON.parse(raw);
}

async function sample(req, res) {
  if (!client) { res.writeHead(503, { "content-type": "text/plain" }).end("AI key not set"); return; }
  let body;
  try { body = await readJson(req); } catch { res.writeHead(400).end("bad request"); return; }
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  if (!prompt || prompt.length > MAX_PROMPT) { res.writeHead(400).end("bad prompt"); return; }
  const k = keyOf(prompt);
  if (cache.has(k)) {
    const text = cache.get(k); cache.delete(k); cache.set(k, text); // keep recently used
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-ilm-cache": "hit" }).end(text);
    return;
  }
  const device = String(req.headers["x-ilm-device"] || req.socket.remoteAddress || "anon").slice(0, 80);
  if (!allow(device)) { res.writeHead(429, { "content-type": "text/plain" }).end("daily limit"); return; }

  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" });
  try {
    // Server-side fallbacks exist for Opus / Sonnet / Fable, not for Haiku.
    const fb = /haiku/.test(MODEL) ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
    const stream = client.beta.messages.stream({
      model: MODEL,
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
  if (url.pathname === "/v1/health") { res.writeHead(hasKey ? 200 : 503, { "content-type": "application/json" }).end(JSON.stringify({ ok: hasKey, model: MODEL })); return; }
  if (url.pathname === "/v1/sample" && req.method === "POST") return sample(req, res);
  if (req.method === "GET") return serveStatic(req, res);
  res.writeHead(405).end();
}).listen(PORT, () => console.log(`Ilm running on http://localhost:${PORT}  (AI ${hasKey ? "on, " + MODEL : "OFF: set ANTHROPIC_API_KEY"})`));
