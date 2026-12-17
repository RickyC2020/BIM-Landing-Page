export const LEDGER_RULES = {
  PRE_SAVE_MATH_TOLERANCE: 0.05,
  LINE_MATH_CHECK_MIN_TOLERANCE: 0.05,
  LINE_MATH_CHECK_REL_TOLERANCE: 0.005,
  PRE_SAVE_PRICE_SPIKE_MIN_PCT: 0.25,
  LEDGER_PRICE_HIKE_MIN_PCT: 2,
  LEDGER_PRICE_HIKE_MAX_PCT: 50,
  SUBTOTAL_MIN_TOLERANCE: 1.0,
  SUBTOTAL_REL_TOLERANCE: 0.02,
  HISTORY_MISMATCH_EXCLUDE_REL: 0.25,
  MAX_SEASONAL_MONTHS: 36,
  MIN_SEASONAL_INVOICES: 6,
  MIN_SEASONAL_SPAN_DAYS: 330,
  MIN_SEASONAL_MONTHS: 12,
  DUP_SUPPLIER_SUFFIX_RE:
    /\b(limited|ltd|incorporated|inc|corporation|corp|company|co|llc|plc|group|jamaica|ja|wholesale|wsale|distributors|distributor|distribution|dist|trading|enterprises|enterprise|industries|industry|manufacturing|mfg|holdings|holding|stores|store|supermarket|mart|marketing|mktg)\b/gi,
} as const;
