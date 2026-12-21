const CSV_FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CSV/DDE injection) in text cells
 * by prefixing values that start with `=`, `+`, `-`, `@`, `\t`, or `\r` with a
 * single quote (`'`). Use `formatCsvNumericCell` for numeric/credit-note columns
 * so negative numbers (e.g. `-50.00`) remain valid numbers for Excel/QuickBooks.
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (!str) return '';
  return CSV_FORMULA_PREFIX_RE.test(str) ? `'${str}` : str;
}

/**
 * Sanitizes a text cell against formula injection and RFC-4180 quotes it.
 */
export function formatCsvTextCell(value: unknown): string {
  const safe = sanitizeCsvCell(value);
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Formats a numeric or credit-note CSV column without adding a leading quote
 * on negative finite numbers (e.g. `-50.00`), preserving Excel `SUM()` and
 * QuickBooks Online CSV import compatibility while rejecting arbitrary strings.
 */
export function formatCsvNumericCell(value: unknown, decimals = 2): string {
  if (value === undefined || value === null || value === '') return '';
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return '';
  const safeDecimals =
    Number.isInteger(decimals) && decimals >= 0 && decimals <= 6 ? decimals : 2;
  const fixed = num.toFixed(safeDecimals);
  // Normalize -0.00 to 0.00
  return /^-\s*0+(?:\.0+)?$/.test(fixed) ? (0).toFixed(safeDecimals) : fixed;
}

/**
 * Joins a CSV header row and pre-formatted cell rows into a single string.
 * Headers are sanitized and RFC-4180 quoted; callers format data cells via
 * `formatCsvTextCell` or `formatCsvNumericCell`.
 */
export function buildCsvDocument(
  headers: readonly string[],
  rows: readonly (readonly string[])[],
  lineEnding = '\r\n',
): string {
  const headerLine = headers.map((h) => formatCsvTextCell(h)).join(',');
  const dataLines = rows.map((row) => row.join(','));
  return [headerLine, ...dataLines].join(lineEnding);
}
