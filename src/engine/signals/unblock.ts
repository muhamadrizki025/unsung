/**
 * S1 — Unblocked.
 * Y comments on X's issue while it is blocked; within the window the issue leaves its blocked
 * state (status out of a "Blocked"-like status, Flagged removed, or "is blocked by" link removed).
 * Confidence rises when X thanks or mentions Y afterwards.
 */
import type { EngineContext, HelpEvent, IssueTimeline, TextItem } from '../types';
import { assigneeAt } from '../normalize/jira';
import { clamp01, hoursBetween, humanDuration, isMeToo, isQuestion, isSubstantive, isThanks, mentionsName, quote } from '../text';
import { firstName, isBot, nameOf, withTeams } from './common';

export interface BlockedInterval {
  start: string;
  end?: string;
  /** What made it blocked: 'in “Blocked”', 'flagged as an impediment', 'blocked by PAY-9'. */
  reason: string;
  /** How it ended: "moved Blocked → In Progress". */
  endReason?: string;
  endBy?: string;
}

const BLOCKED_LINK = /is blocked by\s+([A-Z][A-Z0-9_]+-\d+)/i;

export function blockedIntervals(t: IssueTimeline, blockedStatuses: string[]): BlockedInterval[] {
  const blockedSet = new Set(blockedStatuses.map((s) => s.toLowerCase()));
  let statusBlocked = false;
  let statusName = '';
  let flagged = false;
  const blockers = new Set<string>();
  const out: BlockedInterval[] = [];
  let open: BlockedInterval | null = null;

  const isBlocked = (): boolean => statusBlocked || flagged || blockers.size > 0;
  for (const c of t.changes) {
    const before = isBlocked();
    let describe = '';
    if (c.field === 'status') {
      const was = statusBlocked;
      statusBlocked = !!c.to && blockedSet.has(c.to.toLowerCase());
      if (statusBlocked) statusName = c.to ?? 'Blocked';
      describe = statusBlocked ? `in “${c.to}”` : was ? `moved ${c.from} → ${c.to}` : '';
    } else if (c.field === 'flagged') {
      flagged = !!c.to && c.to.trim() !== '';
      describe = flagged ? 'flagged as an impediment' : 'impediment flag removed';
    } else if (c.field === 'link') {
      const added = c.to?.match(BLOCKED_LINK);
      const removed = c.from?.match(BLOCKED_LINK);
      if (added) {
        blockers.add(added[1].toUpperCase());
        describe = `blocked by ${added[1].toUpperCase()}`;
      } else if (removed) {
        blockers.delete(removed[1].toUpperCase());
        describe = `blocker ${removed[1].toUpperCase()} unlinked`;
      }
    } else {
      continue;
    }
    const after = isBlocked();
    if (!before && after) {
      open = { start: c.at, reason: describe || `in “${statusName}”` };
    } else if (before && !after && open) {
      open.end = c.at;
      open.endReason = describe;
      open.endBy = c.authorId;
      out.push(open);
      open = null;
    }
  }
  if (open) out.push(open);
  return out;
}

function ackFor(ctx: EngineContext, t: IssueTimeline, ownerId: string, helper: TextItem, until: string): TextItem | undefined {
  const helperName = nameOf(ctx, helper.authorId);
  const after = t.comments.filter((c) => c.authorId === ownerId && c.createdAt > helper.createdAt && c.createdAt <= until);
  // Prefer an ack that names the helper; otherwise accept the owner's next thanks if it directly follows.
  const named = after.find(
    (c) => isThanks(c.text, ctx.config.extraThanksWords) && (c.mentions.includes(helper.authorId) || mentionsName(c.text, helperName)),
  );
  if (named) return named;
  const idx = t.comments.indexOf(helper);
  const next = t.comments.slice(idx + 1).find((c) => !isBot(ctx, c.authorId));
  if (next && next.authorId === ownerId && next.createdAt <= until && isThanks(next.text, ctx.config.extraThanksWords)) return next;
  return undefined;
}

export function detectUnblocks(t: IssueTimeline, ctx: EngineContext): HelpEvent[] {
  const cfg = ctx.config;
  const events: HelpEvent[] = [];
  for (const iv of blockedIntervals(t, cfg.blockedStatuses)) {
    if (!iv.end) continue;
    const ownerId = assigneeAt(t, iv.start) ?? t.reporterId;
    if (!ownerId) continue;
    const candidates = t.comments.filter(
      (c) =>
        c.authorId !== ownerId &&
        c.authorId !== t.reporterId &&
        !isBot(ctx, c.authorId) &&
        c.createdAt >= iv.start &&
        c.createdAt <= iv.end! &&
        hoursBetween(c.createdAt, iv.end!) <= cfg.unblockWindowHours,
    );
    if (candidates.length === 0) continue;
    const ackUntil = new Date(Date.parse(iv.end) + 72 * 3_600_000).toISOString();
    const lastByHelper = new Map<string, TextItem>();
    for (const c of candidates) lastByHelper.set(c.authorId, c);
    const primary = candidates[candidates.length - 1];

    for (const helpComment of lastByHelper.values()) {
      const ack = ackFor(ctx, t, ownerId, helpComment, ackUntil);
      const isPrimary = helpComment === primary;
      if (!isPrimary && !ack) continue; // secondary helpers need the owner's word for it
      // Without the owner's word, the comment itself has to carry help: a status ping ("any ETA?"),
      // a "+1" or a social line is not what unblocked the issue.
      if (!ack && (!isSubstantive(helpComment.text) || isQuestion(helpComment.text) || isMeToo(helpComment.text))) continue;
      const hrs = hoursBetween(helpComment.createdAt, iv.end);
      let conf = isPrimary ? 0.55 : 0.45;
      if (isSubstantive(helpComment.text)) conf += 0.1;
      if (ack) conf += 0.2;
      if (hrs <= 12) conf += 0.1;
      if (iv.endBy === helpComment.authorId) conf += 0.05;

      const helper = firstName(ctx, helpComment.authorId);
      const owner = firstName(ctx, ownerId);
      const quotes: HelpEvent['receipt']['quotes'] = [
        { authorId: helpComment.authorId, at: helpComment.createdAt, text: quote(helpComment.text), url: helpComment.url, role: 'help' },
      ];
      const ownerContext = t.comments
        .filter((c) => c.authorId === ownerId && c.createdAt >= iv.start && c.createdAt < helpComment.createdAt)
        .pop();
      if (ownerContext) quotes.unshift({ authorId: ownerId, at: ownerContext.createdAt, text: quote(ownerContext.text, 160), url: ownerContext.url, role: 'context' });
      if (ack) quotes.push({ authorId: ownerId, at: ack.createdAt, text: quote(ack.text, 160), url: ack.url, role: 'ack' });

      events.push(
        withTeams(ctx, {
          id: `unblock:jira:${t.id}:${helpComment.authorId}:${iv.start}`,
          kind: 'unblock',
          helperId: helpComment.authorId,
          helpedId: ownerId,
          sourceType: 'jira',
          sourceId: t.id,
          sourceKey: t.key,
          sourceTitle: t.summary,
          container: t.projectKey,
          url: helpComment.url ?? t.url,
          occurredAt: helpComment.createdAt,
          confidence: clamp01(conf),
          receipt: {
            headline: `${helper} unblocked ${owner} on ${t.key}`,
            quotes,
            facts: [
              `Was ${iv.reason}`,
              `${iv.endReason ?? 'unblocked'} ${humanDuration(hrs)} after ${helper}'s comment`,
              ...(ack ? [`${owner} acknowledged it`] : []),
            ],
          },
        }),
      );
    }
  }
  return events;
}
