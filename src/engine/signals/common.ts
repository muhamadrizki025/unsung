import type { AccountId, EngineContext, HelpEvent, SignalTag } from '../types';
import { hoursBetween } from '../text';

export function isBot(ctx: EngineContext, id: AccountId): boolean {
  const p = ctx.people.get(id);
  if (!p) return id === 'unknown';
  if (p.accountType === 'app') return true;
  return /\b(automation|bot)\b/i.test(p.displayName);
}

export function nameOf(ctx: EngineContext, id: AccountId): string {
  return ctx.people.get(id)?.displayName ?? 'Someone';
}

export function firstName(ctx: EngineContext, id: AccountId): string {
  return nameOf(ctx, id).split(/\s+/)[0];
}

/** Derived tags: S4 newcomer + S5 cross-team. */
export function deriveTags(ctx: EngineContext, helperId: AccountId, helpedId: AccountId, at: string): SignalTag[] {
  const tags: SignalTag[] = [];
  const th = ctx.teams.get(helperId);
  const td = ctx.teams.get(helpedId);
  if (th && td && th !== td) tags.push('cross-team');
  const first = ctx.people.get(helpedId)?.firstSeenAt;
  if (first) {
    const daysIn = hoursBetween(first, at) / 24;
    if (daysIn >= 0 && daysIn <= ctx.config.newcomerDays) tags.push('newcomer');
  }
  return tags;
}

export function withTeams(ctx: EngineContext, e: Omit<HelpEvent, 'helperTeam' | 'helpedTeam' | 'tags'>): HelpEvent {
  return {
    ...e,
    tags: deriveTags(ctx, e.helperId, e.helpedId, e.occurredAt),
    helperTeam: ctx.teams.get(e.helperId),
    helpedTeam: ctx.teams.get(e.helpedId),
    status: 'active',
  };
}
