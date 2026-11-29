/**
 * Orchestrates every detector over a set of timelines and applies the quality guards:
 * excluded containers/people, bots, self-help, opt-out, min confidence, dedupe across
 * signals (an unblocking comment that also answered a question counts once), and a
 * per-pair-per-day cap so one chatty thread can't dominate.
 */
import type { EngineContext, HelpEvent, Person, Timeline } from './types';
import { mergeConfig, type EngineConfig } from './types';
import { detectUnblocks } from './signals/unblock';
import { detectAnswers } from './signals/answer';
import { detectDocCare } from './signals/docCare';
import { isBot } from './signals/common';

export function buildContext(input: {
  people: Person[];
  teams?: Record<string, string> | Map<string, string>;
  optedOut?: Iterable<string>;
  config?: Partial<EngineConfig>;
}): EngineContext {
  const people = new Map<string, Person>();
  for (const p of input.people) {
    const prev = people.get(p.accountId);
    people.set(p.accountId, {
      ...prev,
      ...p,
      displayName: p.displayName && p.displayName !== 'Unknown' ? p.displayName : prev?.displayName ?? p.displayName,
      firstSeenAt: [prev?.firstSeenAt, p.firstSeenAt].filter(Boolean).sort()[0],
    });
  }
  const teams = input.teams instanceof Map ? input.teams : new Map(Object.entries(input.teams ?? {}));
  return { config: mergeConfig(input.config), people, teams, optedOut: new Set(input.optedOut ?? []) };
}

export function detectAll(timelines: Timeline[], ctx: EngineContext): HelpEvent[] {
  const cfg = ctx.config;
  const raw: HelpEvent[] = [];
  for (const t of timelines) {
    const container = t.source === 'jira' ? t.projectKey : t.spaceKey;
    if (cfg.excludedContainers.includes(container)) continue;
    if (t.source === 'jira' && cfg.enabledSignals.unblock) raw.push(...detectUnblocks(t, ctx));
    if (cfg.enabledSignals.answer) raw.push(...detectAnswers(t, ctx));
    if (t.source === 'confluence' && cfg.enabledSignals['doc-care']) raw.push(...detectDocCare(t, ctx));
  }
  return applyGuards(raw, ctx);
}

export function applyGuards(events: HelpEvent[], ctx: EngineContext): HelpEvent[] {
  const cfg = ctx.config;
  const excluded = new Set(cfg.excludedAccountIds);
  let list = events.filter(
    (e) =>
      e.helperId !== e.helpedId &&
      !isBot(ctx, e.helperId) &&
      !isBot(ctx, e.helpedId) &&
      !excluded.has(e.helperId) &&
      !excluded.has(e.helpedId) &&
      !ctx.optedOut.has(e.helperId) &&
      !ctx.optedOut.has(e.helpedId) &&
      e.confidence >= cfg.minConfidence,
  );

  // Dedupe by id, keep the highest confidence.
  const byId = new Map<string, HelpEvent>();
  for (const e of list) {
    const prev = byId.get(e.id);
    if (!prev || e.confidence > prev.confidence) byId.set(e.id, e);
  }
  list = [...byId.values()];

  // An answer whose reply is the same comment that unblocked the issue merges into the unblock.
  const unblockByComment = new Map<string, HelpEvent>();
  for (const e of list) if (e.kind === 'unblock') unblockByComment.set(`${e.sourceId}|${e.helperId}|${e.occurredAt}`, e);
  list = list.filter((e) => {
    if (e.kind !== 'answer') return true;
    const u = unblockByComment.get(`${e.sourceId}|${e.helperId}|${e.occurredAt}`);
    if (!u) return true;
    for (const q of e.receipt.quotes) {
      if (!u.receipt.quotes.some((x) => x.at === q.at && x.authorId === q.authorId)) u.receipt.quotes.push(q);
    }
    u.receipt.quotes.sort((a, b) => a.at.localeCompare(b.at));
    u.confidence = Math.round(Math.min(1, Math.max(u.confidence, e.confidence) + 0.05) * 100) / 100;
    return false;
  });

  // Per pair per day cap (keep the strongest).
  const buckets = new Map<string, HelpEvent[]>();
  for (const e of list) {
    const k = `${e.helperId}>${e.helpedId}@${e.occurredAt.slice(0, 10)}`;
    (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(e);
  }
  const capped: HelpEvent[] = [];
  for (const group of buckets.values()) {
    group.sort((a, b) => b.confidence - a.confidence || a.occurredAt.localeCompare(b.occurredAt));
    capped.push(...group.slice(0, cfg.pairDailyCap));
  }
  return capped.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));
}
