/**
 * Deterministic writers: the self-review draft and the thank-you comment.
 * No LLM: the draft is built from the events themselves, so every sentence links to a receipt.
 * Rovo can polish the wording later, but it never has to invent anything.
 */
import type { HelpEvent, Person } from './types';
import type { TimeWindow } from './aggregate';
import { adfDoc } from './normalize/adf';

export interface DraftBullet {
  text: string;
  url?: string;
  quote?: string;
}
export interface DraftSection {
  heading: string;
  intro: string;
  bullets: DraftBullet[];
}
export interface SelfReviewDraft {
  title: string;
  summary: string;
  sections: DraftSection[];
  markdown: string;
  storage: string; // Confluence storage format
  eventCount: number;
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const first = (n?: string): string => (n ?? 'someone').split(/\s+/)[0];

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Lower-case the first letter of a receipt fact so it reads as the rest of a sentence, unless the
 * fact opens with a person's name, an issue key, an acronym or a version ("Ana confirmed…", "PR #4…", "v3–v5…").
 */
export function continueSentence(fact: string, names: Iterable<string>): string {
  const firstWord = fact.split(/\s+/)[0] ?? '';
  const bare = firstWord.replace(/['’]s$/, '').replace(/[^\p{L}\p{N}-]/gu, '');
  for (const n of names) {
    if (!n) continue;
    if (fact.startsWith(n) || bare === n.split(/\s+/)[0]) return fact;
  }
  if (bare.length > 1 && bare === bare.toUpperCase()) return fact; // PR, PAY-212, API
  if (/^v\d/.test(bare)) return fact;
  return fact.charAt(0).toLowerCase() + fact.slice(1);
}

/** "A, B and C" */
function listing(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function buildSelfReview(input: { person: Person; events: HelpEvent[]; people: Person[]; window: TimeWindow }): SelfReviewDraft {
  const name = new Map(input.people.map((p) => [p.accountId, p.displayName]));
  const allNames = [...name.values()];
  const seen = new Set<string>();
  const mine = input.events
    .filter((e) => e.helperId === input.person.accountId && e.status !== 'not-help' && !e.redacted)
    .filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)))
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const helped = new Set(mine.map((e) => e.helpedId));
  const teams = new Set(mine.map((e) => e.helpedTeam).filter(Boolean));
  const whereOf = (e: HelpEvent): string => (e.sourceType === 'jira' ? e.sourceKey : `“${e.sourceTitle}”`);

  const bullet = (e: HelpEvent): DraftBullet => {
    const who = first(name.get(e.helpedId));
    const where = whereOf(e);
    const verb =
      e.kind === 'unblock' ? `Unblocked ${who} on ${where}` : e.kind === 'answer' ? `Answered ${who}'s question on ${where}` : `Improved ${where} (owned by ${who})`;
    // The verb already names a page's owner, so a doc-care bullet never repeats "Page owned by …".
    const facts = e.kind === 'doc-care' ? e.receipt.facts.filter((f) => !/^Page owned by /.test(f)) : e.receipt.facts;
    const fact = facts[1] ?? facts[0];
    const helpQuote = e.receipt.quotes.find((q) => q.role === 'ack') ?? e.receipt.quotes.find((q) => q.role === 'help');
    return { text: fact ? `${verb}: ${continueSentence(fact, allNames)}` : verb, url: e.url, quote: helpQuote?.text };
  };

  const sections: DraftSection[] = [];
  const add = (heading: string, intro: string, list: HelpEvent[]): void => {
    if (list.length) sections.push({ heading, intro, bullets: list.slice(-6).reverse().map(bullet) });
  };
  const unblocks = mine.filter((e) => e.kind === 'unblock');
  const answers = mine.filter((e) => e.kind === 'answer');
  const docs = mine.filter((e) => e.kind === 'doc-care');
  const cross = mine.filter((e) => e.tags.includes('cross-team'));
  const newcomers = mine.filter((e) => e.tags.includes('newcomer'));
  add('Unblocking teammates', `I unblocked ${plural(new Set(unblocks.map((e) => e.helpedId)).size, 'person', 'people')} so their work could move again.`, unblocks);
  add('Answering questions', `I answered ${plural(answers.length, 'question')} in other people's issues and pages.`, answers);
  add('Improving shared documentation', `I improved ${plural(new Set(docs.map((e) => e.sourceId)).size, 'page')} I don't own.`, docs);
  // Cross-team and new-joiner help are tags on the receipts above: summarise them once, by name,
  // instead of listing the same receipts (and links) a second time.
  const reach: DraftBullet[] = [];
  if (cross.length) {
    const otherTeams = [...new Set(cross.map((e) => e.helpedTeam).filter((t): t is string => !!t))].sort();
    reach.push({
      text: `${plural(cross.length, 'time')} the help went to another team${otherTeams.length ? ` (${listing(otherTeams)})` : ''}: ${listing([...new Set(cross.map(whereOf))])}.`,
    });
  }
  if (newcomers.length) {
    const byPerson = new Map<string, string[]>();
    for (const e of newcomers) (byPerson.get(e.helpedId) ?? byPerson.set(e.helpedId, []).get(e.helpedId)!).push(whereOf(e));
    const parts = [...byPerson.entries()].map(([id, w]) => `${first(name.get(id))} (${listing([...new Set(w)])})`);
    reach.push({ text: `I helped ${plural(byPerson.size, 'new joiner')} in their first 90 days: ${listing(parts)}.` });
  }
  if (reach.length) sections.push({ heading: 'Beyond my own team', intro: 'Counted from the receipts above, not extra items.', bullets: reach });

  const title = `Self-review draft: ${input.person.displayName}, ${input.window.label.toLowerCase()}`;
  const summary = mine.length
    ? `Beyond my own tickets, I helped ${plural(helped.size, 'person', 'people')}${teams.size > 1 ? ` across ${teams.size} teams` : ''}, ${plural(mine.length, 'time')} in total. Every receipt below links to the issue or page where it happened.`
    : 'No help events found in this window yet. Try a longer window, or run a scan first.';

  // Name only the products the receipts came from (a Jira-only site never claims Confluence).
  const products = mine.some((e) => e.sourceType === 'confluence') ? 'Jira and Confluence' : 'Jira';
  const note = `Draft generated by Unsung from ${products} activity. Private until you share it. Edit freely.`;
  const md: string[] = [`# ${title}`, '', `> ${note}`, '', summary, ''];
  for (const s of sections) {
    md.push(`## ${s.heading}`, '', s.intro, '');
    for (const b of s.bullets) {
      md.push(`- ${b.url ? `[${b.text}](${b.url})` : b.text}${b.quote ? `\n  > “${b.quote}”` : ''}`);
    }
    md.push('');
  }

  const st: string[] = [
    `<ac:structured-macro ac:name="info"><ac:rich-text-body><p>${esc(note)}</p></ac:rich-text-body></ac:structured-macro>`,
    `<p>${esc(summary)}</p>`,
  ];
  for (const s of sections) {
    st.push(`<h2>${esc(s.heading)}</h2><p>${esc(s.intro)}</p><ul>`);
    for (const b of s.bullets) {
      const label = b.url ? `<a href="${esc(b.url)}">${esc(b.text)}</a>` : esc(b.text);
      st.push(`<li><p>${label}</p>${b.quote ? `<blockquote><p>${esc(b.quote)}</p></blockquote>` : ''}</li>`);
    }
    st.push('</ul>');
  }

  return { title, summary, sections, markdown: md.join('\n'), storage: st.join(''), eventCount: mine.length };
}

export interface ThankYou {
  preview: string;
  adf: ReturnType<typeof adfDoc>;
}

/** The comment is posted as the user, so it ends with their words. A credit line is opt-in (admin setting). */
export const THANKS_FOOTER = 'Credited with Unsung: help that never becomes a ticket still counts.';

export function buildThankYou(input: { helper: Person; events: HelpEvent[]; note?: string; footer?: boolean }): ThankYou {
  const kinds = new Set(input.events.map((e) => e.kind));
  const what = kinds.has('unblock') ? 'unblocking this' : kinds.has('answer') ? 'answering the question here' : 'improving this';
  const helpQuote = input.events.flatMap((e) => e.receipt.quotes).find((q) => q.role === 'help' && q.authorId === input.helper.accountId);
  const lines = [
    `🙌 Thank you {{@${input.helper.accountId}|${input.helper.displayName}}} for ${what}.${input.note ? ` ${input.note.trim()}` : ''}`,
    ...(helpQuote ? [`“${helpQuote.text}”`] : []),
    ...(input.footer ? [THANKS_FOOTER] : []),
  ];
  const preview = lines.map((l) => l.replace(/\{\{@[^|]+\|([^}]+)\}\}/g, '@$1')).join('\n');
  return { preview, adf: adfDoc(lines) };
}
