/**
 * Data minimisation for outbound search queries: only a short, purpose-specific phrase leaves Aitherly.
 * Removes URLs, emails, phone numbers, long digit runs and any excluded term (venture name, tagline),
 * strips punctuation and caps the length. The result is a generic research phrase, never a document.
 */
const STOP = new Set(["the", "and", "for", "with", "from", "into", "that", "this", "who", "are", "was", "our", "your", "their", "its", "you", "can", "all", "any", "have", "has"]);

export function minimiseQuery(raw: string, opts: { exclude?: string[]; maxWords?: number; maxChars?: number } = {}): string {
  let s = String(raw ?? "")
    // eslint-disable-next-line no-control-regex -- deliberately strips control characters from third-party or user text
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/https?:\/\/\S+|www\.\S+/gi, " ")
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, " ")
    .replace(/\+?\d[\d ().-]{6,}\d/g, " ")
    .replace(/\b\d{5,}\b/g, " ");
  for (const term of opts.exclude ?? []) {
    const t = term.trim();
    if (t.length < 3) continue;
    s = s.replace(new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ");
  }
  const words = s.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
  return words.slice(0, opts.maxWords ?? 14).join(" ").slice(0, opts.maxChars ?? 200).trim();
}
