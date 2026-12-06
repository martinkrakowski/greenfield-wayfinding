// Central environment configuration for the Plan API. Read at require time for
// defaults; the route reads these values per request so tests can inject them.
// OPENROUTER_API_KEY is server-only and never logged. Without it /api/plan answers
// 503 {"code":"unavailable"} and the client falls back to the on-device planner.

const PORT = Number(process.env.PORT) || 8081;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || undefined;
const PLAN_MODEL = process.env.PLAN_MODEL || 'openai/gpt-4o-mini';
const PLAN_MODEL_FALLBACK = process.env.PLAN_MODEL_FALLBACK || 'meta-llama/llama-3.1-8b-instruct';
const PLAN_DAILY_LIMIT = Number(process.env.PLAN_DAILY_LIMIT) || 300;
// Per-IP share of the daily budget. Must be in (0, 1]; anything else falls back to 0.1.
const PLAN_IP_DAILY_SHARE_RAW = Number(process.env.PLAN_IP_DAILY_SHARE);
const PLAN_IP_DAILY_SHARE =
  Number.isFinite(PLAN_IP_DAILY_SHARE_RAW) && PLAN_IP_DAILY_SHARE_RAW > 0 && PLAN_IP_DAILY_SHARE_RAW <= 1
    ? PLAN_IP_DAILY_SHARE_RAW
    : 0.1;

module.exports = {
  PORT,
  OPENROUTER_API_KEY,
  PLAN_MODEL,
  PLAN_MODEL_FALLBACK,
  PLAN_DAILY_LIMIT,
  PLAN_IP_DAILY_SHARE,
};
