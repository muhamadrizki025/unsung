/** Text heuristics shared by detectors. Deterministic and lexicon-based on purpose. */

const HOUR = 3_600_000;

/** Jira returns offsets like +0700; normalise every timestamp to UTC ISO so string compares are safe. */
export function toIso(s: string): string {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toISOString();
}

export const ms = (iso: string): number => Date.parse(iso);
export const hoursBetween = (a: string, b: string): number => (ms(b) - ms(a)) / HOUR;

export function humanDuration(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 36) return `${Math.round(hours)}h`;
  return `${Math.round(hours / 24)} days`;
}

/** Thanks / acknowledgement lexicon. English + Indonesian + a few common others. */
const THANKS_PATTERNS: RegExp[] = [
  /\bthanks?\b/i,
  /\bthank you\b/i,
  /\bthx\b/i,
  /\bty\b/i,
  /\bcheers\b/i,
  /\bmuch appreciated\b/i,
  /\bappreciate (it|this|that|you)\b/i,
  /\b(that|this|it) (worked|works|fixed it|did it|did the trick|helped)\b/i,
  /\bworks now\b/i,
  /\bunblocked\b/i,
  /\blifesaver\b/i,
  /\byou rock\b/i,
  /\bnailed it\b/i,
  /\bmakasih\b/i,
  /\bterima ?kasih\b/i,
  /\bmantap\b/i,
  /\bberhasil\b/i,
  /\bgracias\b/i,
  /\bmerci\b/i,
  /\bdanke\b/i,
  /\bobrigad[oa]\b/i,
  /🙏|👍|🙌|💯|❤️|🎉/u,
];

/** Phrases that look like thanks but are not acknowledgements of help. */
const FALSE_THANKS: RegExp[] = [/\bthanks? in advance\b/i, /\bno,? thanks\b/i, /\bthanks,? but\b/i, /\btia\b/i];

export function isThanks(text: string, extraWords: string[] = []): boolean {
  if (FALSE_THANKS.some((r) => r.test(text))) return false;
  if (THANKS_PATTERNS.some((r) => r.test(text))) return true;
  const lower = text.toLowerCase();
  return extraWords.some((w) => w && lower.includes(w.toLowerCase()));
}

const QUESTION_LEAD =
  /\b(how|why|what|where|when|which|who|does|do|did|is|are|can|could|should|would|will|anyone|any idea|has anyone|is there|gimana|bagaimana|kenapa|apakah|ada yang)\b/i;
const HELP_ASK = /\b(help|stuck|blocked on|can't figure|cannot figure|not sure how|need (a hand|help|eyes)|tolong|bingung)\b/i;

/** A comment is a question if it ends a sentence with "?" and has an interrogative, or asks for help explicitly. */
export function isQuestion(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  const hasQMark = /\?(\s|$|["')\]])/.test(t) || t.endsWith('?');
  if (hasQMark && QUESTION_LEAD.test(t)) return true;
  return HELP_ASK.test(t) && (hasQMark || /\b(anyone|someone|siapa)\b/i.test(t));
}

/** A reply is substantive if it carries more than a few words or contains code / links / steps. */
export function isSubstantive(text: string): boolean {
  const words = wordCount(text);
  if (/```|`[^`]+`|https?:\/\/|\b\d+\.\s/.test(text)) return words >= 4;
  return words >= 12;
}

export function wordCount(text: string): number {
  const m = text.trim().match(/\S+/g);
  return m ? m.length : 0;
}

/** Shorten a quote to at most `max` chars on a word boundary, with an ellipsis. */
export function quote(text: string, max = 220): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > max * 0.6 ? lastSpace : max).trimEnd()}…`;
}

function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []) as string[];
}

/**
 * Approximate words changed between two versions: multiset symmetric difference.
 * Order-insensitive on purpose — it under-counts reorders, which keeps us conservative.
 */
export function wordsChanged(before: string, after: string): number {
  const counts = new Map<string, number>();
  for (const t of tokens(before)) counts.set(t, (counts.get(t) ?? 0) + 1);
  for (const t of tokens(after)) counts.set(t, (counts.get(t) ?? 0) - 1);
  let changed = 0;
  for (const v of counts.values()) changed += Math.abs(v);
  return changed;
}

export function mentionsName(text: string, displayName: string | undefined): boolean {
  if (!displayName) return false;
  const first = displayName.split(/\s+/)[0];
  if (!first || first.length < 2) return false;
  return new RegExp(`(^|[^\\p{L}])@?${escapeRe(first)}([^\\p{L}]|$)`, 'iu').test(text);
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const clamp01 = (n: number): number => Math.max(0, Math.min(1, Math.round(n * 100) / 100));
