/**
 * S3 — Cared for a doc they don't own.
 * Y edits a Confluence page that Y neither owns nor created, and the edit is non-trivial
 * (words changed across an editing session ≥ threshold, measured from version history).
 */
import type { EngineContext, HelpEvent, PageTimeline, PageVersion } from '../types';
import { clamp01, isThanks, mentionsName, quote, wordsChanged } from '../text';
import { firstName, isBot, nameOf, withTeams } from './common';

const FIX_MESSAGE = /\b(fix|fixed|correct|update|updated|outdated|stale|typo|clarif|broken|deprecat|refresh|perbaik)/i;

interface Session {
  authorId: string;
  versions: PageVersion[];
  before: PageVersion;
}

export function editSessions(t: PageTimeline, sessionMinutes: number): Session[] {
  const vs = t.versions;
  const out: Session[] = [];
  for (let i = 1; i < vs.length; i++) {
    const v = vs[i];
    const last = out[out.length - 1];
    const prev = vs[i - 1];
    if (last && last.authorId === v.authorId && prev.authorId === v.authorId && (Date.parse(v.createdAt) - Date.parse(prev.createdAt)) / 60_000 <= sessionMinutes) {
      last.versions.push(v);
    } else {
      out.push({ authorId: v.authorId, versions: [v], before: prev });
    }
  }
  return out;
}

/** First sentence present in `after` but not in `before` — the receipt snippet. */
export function addedSnippet(before: string, after: string): string | undefined {
  const split = (s: string): string[] => s.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length > 12);
  const prior = new Set(split(before));
  return split(after).find((s) => !prior.has(s));
}

export function detectDocCare(t: PageTimeline, ctx: EngineContext): HelpEvent[] {
  const cfg = ctx.config;
  const ownerId = t.ownerId ?? t.creatorId;
  const events: HelpEvent[] = [];
  for (const s of editSessions(t, cfg.docSessionMinutes)) {
    if (s.authorId === ownerId || s.authorId === t.creatorId || isBot(ctx, s.authorId)) continue;
    const lastV = s.versions[s.versions.length - 1];
    const changed = wordsChanged(s.before.text, lastV.text);
    const message = s.versions.map((v) => v.message).filter(Boolean).join(' · ');
    const fixy = FIX_MESSAGE.test(message);
    if (changed < cfg.docMinWordsChanged && !(fixy && changed >= Math.ceil(cfg.docMinWordsChanged / 2))) continue;
    if (s.versions.every((v) => v.minorEdit) && changed < cfg.docMinWordsChanged * 2) continue;

    const ownerName = nameOf(ctx, ownerId);
    const helperName = nameOf(ctx, s.authorId);
    const thanks = t.comments.find(
      (c) => c.authorId === ownerId && c.createdAt > lastV.createdAt && isThanks(c.text) && (c.mentions.includes(s.authorId) || mentionsName(c.text, helperName)),
    );

    let conf = 0.55 + Math.min(0.25, changed / 240);
    if (fixy) conf += 0.1;
    if (thanks) conf += 0.1;

    const snippet = addedSnippet(s.before.text, lastV.text);
    const quotes: HelpEvent['receipt']['quotes'] = [];
    if (message) quotes.push({ authorId: s.authorId, at: lastV.createdAt, text: quote(message, 160), url: t.url, role: 'help' });
    if (snippet) quotes.push({ authorId: s.authorId, at: lastV.createdAt, text: quote(snippet, 200), url: t.url, role: 'outcome' });
    if (thanks) quotes.push({ authorId: ownerId, at: thanks.createdAt, text: quote(thanks.text, 160), url: thanks.url, role: 'ack' });

    const first = s.versions[0].number;
    const range = first === lastV.number ? `v${first}` : `v${first}–v${lastV.number}`;
    events.push(
      withTeams(ctx, {
        id: `doc-care:confluence:${t.id}:${s.authorId}:${first}`,
        kind: 'doc-care',
        helperId: s.authorId,
        helpedId: ownerId,
        sourceType: 'confluence',
        sourceId: t.id,
        sourceKey: t.id,
        sourceTitle: t.title,
        container: t.spaceKey,
        url: t.url,
        occurredAt: lastV.createdAt,
        confidence: clamp01(conf),
        receipt: {
          headline: `${firstName(ctx, s.authorId)} improved “${t.title}”, a page ${ownerName.split(' ')[0]} owns`,
          quotes,
          facts: [`${range}: ${changed} words changed`, `Page owned by ${ownerName}`, ...(thanks ? [`${ownerName.split(' ')[0]} said thanks`] : [])],
        },
      }),
    );
  }
  return events;
}
