// AI spending: what each answer cost, today's total, and a daily cap.
// Prices are US dollars per million tokens (Anthropic list prices, Dec 2026).
const PRICES = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-opus-5": [5, 25],
  "claude-opus-4-8": [5, 25],
  "claude-sonnet-5": [2, 10],
};
const priceOf = model => PRICES[model] || PRICES[Object.keys(PRICES).find(k => String(model).startsWith(k))] || [4, 20];

// When today's spend passes the cap, answers switch to the backup model instead of stopping.
export const BUDGET = Number(process.env.ILM_DAILY_BUDGET || 25); // USD per day, 0 = no cap
export const BACKUP = process.env.ILM_BACKUP_MODEL || "claude-haiku-5-5";

let day = "", today = fresh(), month = "", thisMonth = fresh();
function fresh() { return { calls: 0, inTok: 0, outTok: 0, usd: 0, byModel: {} }; }
function roll() {
  const d = new Date().toISOString().slice(0, 10);
  if (d !== day) { day = d; today = fresh(); }
  if (d.slice(0, 7) !== month) { month = d.slice(0, 7); thisMonth = fresh(); }
}

export function overBudget() { roll(); return BUDGET > 0 && today.usd >= BUDGET; }

// usage = the API's usage object. Cache reads cost 5% of input, cache writes 125%.
export function record(model, usage) {
  roll();
  if (!usage) return 0;
  const [pin, pout] = priceOf(model);
  const inTok = (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0);
  const usd = ((usage.input_tokens || 0) + 0.05 * (usage.cache_read_input_tokens || 0) + 1.25 * (usage.cache_creation_input_tokens || 0)) * pin / 1e6
    + (usage.output_tokens || 0) * pout / 1e6;
  for (const t of [today, thisMonth]) {
    t.calls++; t.inTok += inTok; t.outTok += usage.output_tokens || 0; t.usd += usd;
    const m = t.byModel[model] || (t.byModel[model] = { calls: 0, usd: 0 });
    m.calls++; m.usd += usd;
  }
  return usd;
}

const round = t => ({ ...t, usd: +t.usd.toFixed(4), avgUsdPerCall: t.calls ? +(t.usd / t.calls).toFixed(4) : null,
  byModel: Object.fromEntries(Object.entries(t.byModel).map(([k, v]) => [k, { calls: v.calls, usd: +v.usd.toFixed(4) }])) });
export function spend() { roll(); return { today: round(today), month: round(thisMonth), dailyBudgetUsd: BUDGET || null, overBudget: overBudget(), backupModel: BACKUP }; }
