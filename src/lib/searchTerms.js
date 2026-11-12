const MAX_PREFIX = 15;
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'to', 'of', 'in', 'on', 'a', 'an', 'is', 'be', 'with', 'by', 'at', 'or', 'as', 'it',
  'this', 'that', 'from', 'are', 'we', 'our', 'will', 'can', 'so', 'if', 'all', 'into', 'not',
]);

/**
 * Search words for a query, longest first. Must stay in step with
 * buildSearchKeywords in functions/src/shared/requestIndex.ts.
 */
export function searchTerms(input) {
  const raw = String(input || '').trim().toLowerCase();
  if (!raw) return [];
  if (/^[^\s@]+@[^\s@]+$/.test(raw)) return [raw];
  const ticket = raw.match(/^req-?(\d{4})-?(\d+)$/);
  if (ticket) return [`req-${ticket[1]}-${ticket[2].padStart(6, '0')}`];
  const words = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word))
    .map((word) => word.slice(0, MAX_PREFIX));
  return [...new Set(words)].sort((a, b) => b.length - a.length);
}
