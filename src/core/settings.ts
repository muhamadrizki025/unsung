import { DEFAULT_CONFIG, type EngineConfig } from '../engine';

export type ManagerViewAccess = 'admins' | 'everyone' | 'off';

export interface AppSettings {
  engine: EngineConfig;
  /** Who can open the team balance (manager) view. */
  managerView: ManagerViewAccess;
  /** Alert when one person carries at least this share of a team's unblocking. */
  concentrationThreshold: number;
  /** Teamwork Graph persisted query key for user → team (registered in the TWG query builder). */
  twgTeamsQueryKey: string;
  /** Confluence space key for self-review drafts. Drafts are private to their author. */
  selfReviewSpaceKey: string;
  /** Limit scanning to these project / space keys (empty = everything the app can read). */
  scanProjects: string[];
  scanSpaces: string[];
  lookbackDays: number;
  /** Labelled sample dataset is shown instead of live data. */
  sampleMode: boolean;
  /** Post the kudos comment publicly (true) or only record it (false). */
  thanksAsComment: boolean;
  /** Add a one-line "Credited with Unsung" footer to posted thank-yous. Off by default: the comment is the user's. */
  thanksFooter: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  engine: DEFAULT_CONFIG,
  managerView: 'admins',
  concentrationThreshold: 0.5,
  twgTeamsQueryKey: '',
  selfReviewSpaceKey: '',
  scanProjects: [],
  scanSpaces: [],
  lookbackDays: 90,
  sampleMode: false,
  thanksAsComment: true,
  thanksFooter: false,
};

export function sanitizeSettings(input: Partial<AppSettings>, prev: AppSettings = DEFAULT_SETTINGS): AppSettings {
  const num = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const list = (v: unknown, d: string[]): string[] => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, 200) : d);
  const e: Partial<EngineConfig> = input.engine ?? {};
  const pe = prev.engine;
  return {
    engine: {
      blockedStatuses: list(e.blockedStatuses, pe.blockedStatuses).map((s) => s.toLowerCase()),
      unblockWindowHours: num(e.unblockWindowHours, 1, 336, pe.unblockWindowHours),
      answerWindowHours: num(e.answerWindowHours, 1, 336, pe.answerWindowHours),
      ackWindowDays: num(e.ackWindowDays, 1, 30, pe.ackWindowDays),
      docMinWordsChanged: num(e.docMinWordsChanged, 1, 1000, pe.docMinWordsChanged),
      docSessionMinutes: num(e.docSessionMinutes, 1, 1440, pe.docSessionMinutes),
      newcomerDays: num(e.newcomerDays, 1, 365, pe.newcomerDays),
      pairDailyCap: num(e.pairDailyCap, 1, 20, pe.pairDailyCap),
      minConfidence: num(e.minConfidence, 0, 1, pe.minConfidence),
      enabledSignals: { ...pe.enabledSignals, ...(e.enabledSignals ?? {}) },
      extraThanksWords: list(e.extraThanksWords, pe.extraThanksWords),
      excludedAccountIds: list(e.excludedAccountIds, pe.excludedAccountIds),
      excludedContainers: list(e.excludedContainers, pe.excludedContainers).map((s) => s.toUpperCase()),
    },
    managerView: (['admins', 'everyone', 'off'] as const).includes(input.managerView as ManagerViewAccess) ? (input.managerView as ManagerViewAccess) : prev.managerView,
    concentrationThreshold: num(input.concentrationThreshold, 0.2, 1, prev.concentrationThreshold),
    twgTeamsQueryKey: typeof input.twgTeamsQueryKey === 'string' ? input.twgTeamsQueryKey.trim().slice(0, 200) : prev.twgTeamsQueryKey,
    selfReviewSpaceKey: typeof input.selfReviewSpaceKey === 'string' ? input.selfReviewSpaceKey.trim().slice(0, 64) : prev.selfReviewSpaceKey,
    scanProjects: list(input.scanProjects, prev.scanProjects).map((s) => s.toUpperCase()),
    scanSpaces: list(input.scanSpaces, prev.scanSpaces),
    lookbackDays: num(input.lookbackDays, 7, 365, prev.lookbackDays),
    sampleMode: typeof input.sampleMode === 'boolean' ? input.sampleMode : prev.sampleMode,
    thanksAsComment: typeof input.thanksAsComment === 'boolean' ? input.thanksAsComment : prev.thanksAsComment,
    thanksFooter: typeof input.thanksFooter === 'boolean' ? input.thanksFooter : (prev.thanksFooter ?? false),
  };
}
