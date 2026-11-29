/**
 * Rovo actions + MCP tools, shaped for an LLM caller. Pure over UnsungService so they are tested
 * like everything else. Design rules:
 *  - Every claim the agent can make maps to a receipt here: `receiptId` + `link` + quoted evidence.
 *  - Restricted events (viewer can't open the source) carry no title, quote or link.
 *  - Results say whether they come from live or labelled sample data.
 *  - Writes need `confirm === true`; otherwise the action only returns a preview.
 *  - No storage fallback: the agent never gets sample data dressed up as live data.
 */
import { makeWindow, type HelpEvent, type WindowKey } from '../engine';
import { UnsungService } from './service';
import { toEnvelopeError } from './dispatch';

export type ActionPayload = Record<string, unknown> & { context?: { accountId?: string; jira?: { issueKey?: string } } };

const KIND: Record<HelpEvent['kind'], string> = { unblock: 'unblocked', answer: 'answered a question', 'doc-care': 'improved a page' };
const WINDOWS: WindowKey[] = ['sprint', 'month', 'quarter'];
const win = (v: unknown, d: WindowKey): WindowKey => (WINDOWS.includes(v as WindowKey) ? (v as WindowKey) : d);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export const CITATION_RULE =
  'Cite only these receipts. Every statement about help must link the receipt it came from (use `link`). Never invent, merge or embellish help. Restricted items: say only that the person helped on something the user cannot open.';
export const SAMPLE_NOTE = 'This site is showing Unsung’s labelled SAMPLE data (fictional people). Tell the user these are sample results.';

export interface Brief {
  receiptId: string;
  kind: string;
  helper: string;
  helped: string;
  when: string;
  restricted?: true;
  what: string;
  where?: string;
  link?: string;
  evidence?: string[];
  facts?: string[];
  tags?: string[];
  confidence?: number;
}

export function brief(e: HelpEvent, names: Map<string, string>): Brief {
  const who = (id: string) => names.get(id) ?? 'Someone';
  const base = { receiptId: e.id, kind: KIND[e.kind], helper: who(e.helperId), helped: who(e.helpedId), when: e.occurredAt };
  if (e.redacted) return { ...base, restricted: true, what: e.receipt.headline };
  return {
    ...base,
    what: e.receipt.headline,
    where: [e.sourceKey, e.sourceTitle].filter(Boolean).join(' · '),
    link: e.url,
    evidence: e.receipt.quotes.map((q) => `${who(q.authorId)} (${q.role}): “${q.text}”`),
    facts: e.receipt.facts,
    tags: e.tags,
    confidence: e.confidence,
  };
}

function frame(sample: boolean, events: Brief[], emptyHint: string) {
  return {
    dataSource: sample ? 'sample' : 'live',
    ...(sample ? { sampleNote: SAMPLE_NOTE } : {}),
    rule: CITATION_RULE,
    ...(events.length ? {} : { message: emptyHint }),
  };
}

export async function helpGiven(s: UnsungService, p: ActionPayload) {
  const w = win(p.window, 'sprint');
  const who = str(p.accountId);
  const r = who ? await s.person(who, w) : await s.me(w);
  const { names, sample } = await s.directory();
  const id = who || (r as { accountId?: string }).accountId || '';
  const events = r.given.slice(-25).reverse().map((e) => brief(e, names));
  return {
    person: names.get(id) ?? (who ? 'Unknown person' : 'You'),
    window: makeWindow(w).label,
    total: r.given.length,
    peopleHelped: new Set(r.given.map((e) => e.helpedId)).size,
    ...frame(sample, events, `No help found for this window. Try window "month" or "quarter".`),
    events,
  };
}

export async function helpReceived(s: UnsungService, p: ActionPayload) {
  const w = win(p.window, 'sprint');
  const who = str(p.accountId);
  const r = who ? await s.person(who, w) : await s.me(w);
  const { names, sample } = await s.directory();
  const events = r.received.slice(-25).reverse().map((e) => brief(e, names));
  const helpers = new Map<string, number>();
  for (const e of r.received) helpers.set(names.get(e.helperId) ?? 'Someone', (helpers.get(names.get(e.helperId) ?? 'Someone') ?? 0) + 1);
  return {
    window: makeWindow(w).label,
    total: r.received.length,
    helpers: [...helpers.entries()].map(([name, times]) => ({ name, times })).sort((a, b) => b.times - a.times || a.name.localeCompare(b.name)),
    ...frame(sample, events, `Nobody's help was found for this window. Try window "month" or "quarter".`),
    events,
  };
}

export async function goToHelpers(s: UnsungService, p: ActionPayload) {
  // No topic = the go-to helpers across everything the viewer can see.
  const topic = str(p.topic);
  const list = await s.goToHelpers(topic, win(p.window, 'quarter'));
  const { names, sample } = await s.directory();
  const helpers = list.map((h) => ({ name: h.displayName, accountId: h.accountId, timesHelped: h.count, examples: h.examples.map((e) => brief(e, names)) }));
  return {
    topic: topic || 'everything',
    ...frame(
      sample,
      helpers.flatMap((h) => h.examples),
      topic ? `Nobody has helped on "${topic}" in this window. Try a project key, a broader word, or no topic.` : 'No help found in this window yet. An admin can run the first scan or seed the demo project in Unsung settings.',
    ),
    helpers,
  };
}

export async function draftThanks(s: UnsungService, p: ActionPayload) {
  const issueKey = str(p.issueKey) || p.context?.jira?.issueKey || '';
  if (!issueKey) return { error: 'Which issue? Give an issue key such as PAY-212.' };
  const helperId = str(p.helperAccountId);
  if (helperId && p.confirm === true) {
    const r = await s.thank(issueKey, helperId, str(p.note));
    return { ...r, message: r.simulated ? 'Sample mode: recorded, nothing was posted.' : r.posted ? 'Posted the thank-you comment as the user.' : 'Recorded the thanks (comments are turned off by the admin).' };
  }
  const data = await s.issueHelpers(issueKey);
  const { names } = await s.directory();
  const previews = await Promise.all(
    data.helpers
      .filter((h) => !helperId || h.person.accountId === helperId)
      .map(async (h) => ({
        helper: h.person.displayName,
        helperAccountId: h.person.accountId,
        alreadyThankedByYou: h.thankedByMe,
        preview: (await s.previewThanks(data.issueKey, h.person.accountId, str(p.note))).preview,
        basedOn: h.events.map((e) => brief(e, names)),
      })),
  );
  return {
    issueKey: data.issueKey,
    dataSource: data.sample ? 'sample' : 'live',
    previews,
    ...(previews.length ? {} : { message: `Unsung found no help from other people on ${data.issueKey}.` }),
    next: 'Show each preview exactly. Post only after the user says yes, by calling again with helperAccountId and confirm=true.',
  };
}

export async function selfReview(s: UnsungService, p: ActionPayload) {
  const w = win(p.window, 'quarter');
  if (p.confirm === true) return s.saveSelfReview(w);
  const me = await s.me(w);
  const { names, sample } = await s.directory();
  const receipts = me.given.map((e) => brief(e, names));
  return {
    title: me.draft.title,
    markdown: me.draft.markdown,
    receipts: receipts.length,
    ...frame(sample, receipts, 'No help found to build a review from. Try window "quarter".'),
    next: 'Show the draft. You may polish wording in the user’s voice but keep every link and add no new claims. Save only if the user asks: call again with confirm=true.',
  };
}

/** Run an action and turn failures into a plain `{ error }` the agent can relay. */
export async function runAction<T>(svc: () => Promise<UnsungService>, fn: (s: UnsungService) => Promise<T>, log?: (m: string, e: unknown) => void): Promise<T | { error: string }> {
  try {
    return await fn(await svc());
  } catch (e) {
    const env = toEnvelopeError(e, log);
    return { error: env.ok ? 'Unknown error' : env.error };
  }
}
