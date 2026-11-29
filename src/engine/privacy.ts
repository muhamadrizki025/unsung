/**
 * Privacy rules. "Celebrate, don't surveil":
 *  - Opted-out people never appear, as helper or helped.
 *  - Events marked "not help" disappear.
 *  - Viewers only see receipts from issues/pages they can open themselves. Events on sources the
 *    viewer can't see stay countable (the helper earned them) but lose every quote, title and link.
 */
import type { AccountId, HelpEvent } from './types';

export interface PermissionChecker {
  /** Return the subset of source ids the viewer may open. Implementations should batch + cache. */
  visibleSources(sourceType: 'jira' | 'confluence', sourceIds: string[]): Promise<Set<string>>;
}

/** Everyone sees everything — used in sample-data mode and tests. */
export const allowAll: PermissionChecker = {
  async visibleSources(_t, ids) {
    return new Set(ids);
  },
};

export function redact(e: HelpEvent): HelpEvent {
  const what = e.kind === 'doc-care' ? 'a page' : e.kind === 'unblock' ? 'an issue' : 'a thread';
  return {
    ...e,
    sourceKey: '',
    sourceTitle: `Restricted ${e.sourceType === 'jira' ? 'issue' : 'page'}`,
    url: '',
    container: '',
    receipt: {
      headline: `Helped on ${what} you don't have access to`,
      quotes: [],
      facts: ['Details hidden: you can’t open the source'],
    },
    redacted: true,
  };
}

export async function applyPrivacy(
  events: HelpEvent[],
  opts: { optedOut: Set<AccountId>; checker: PermissionChecker },
): Promise<HelpEvent[]> {
  const kept = events.filter((e) => e.status !== 'not-help' && !opts.optedOut.has(e.helperId) && !opts.optedOut.has(e.helpedId));
  const jiraIds = [...new Set(kept.filter((e) => e.sourceType === 'jira').map((e) => e.sourceId))];
  const confIds = [...new Set(kept.filter((e) => e.sourceType === 'confluence').map((e) => e.sourceId))];
  const [jiraOk, confOk] = await Promise.all([
    jiraIds.length ? opts.checker.visibleSources('jira', jiraIds) : Promise.resolve(new Set<string>()),
    confIds.length ? opts.checker.visibleSources('confluence', confIds) : Promise.resolve(new Set<string>()),
  ]);
  return kept.map((e) => ((e.sourceType === 'jira' ? jiraOk : confOk).has(e.sourceId) ? e : redact(e)));
}
