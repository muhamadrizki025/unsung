/**
 * Unsung signal engine — core types.
 *
 * Everything in src/engine is pure TypeScript: no Forge imports, no I/O.
 * Raw Jira / Confluence REST payloads are first normalised into timelines
 * (see ./normalize), then each detector turns timelines into HelpEvents
 * that carry their own receipts (quoted evidence + timestamps + links).
 */

export type AccountId = string;

export interface Person {
  accountId: AccountId;
  displayName: string;
  /** 'atlassian' | 'app' | 'customer' — bots/automation are 'app'. */
  accountType?: string;
  /** Earliest Jira/Confluence activity we know about (ISO). Used for S4 newcomer detection. */
  firstSeenAt?: string;
  avatarUrl?: string;
}

/** A single authored text item — Jira comment, Confluence footer/inline comment. */
export interface TextItem {
  id: string;
  authorId: AccountId;
  createdAt: string; // ISO
  text: string; // plain text (ADF / storage already flattened)
  /** accountIds explicitly @mentioned in the text. */
  mentions: AccountId[];
  /** Parent comment id for threaded replies (Confluence). */
  parentId?: string;
  url?: string;
}

/** A field change from the Jira changelog. */
export interface FieldChange {
  at: string;
  authorId: AccountId;
  field: string; // lower-cased: 'status' | 'flagged' | 'link' | 'assignee' | ...
  from: string | null;
  to: string | null;
  /** Jira status category key of `to` when known: 'new' | 'indeterminate' | 'done'. */
  toCategory?: string;
}

export interface IssueTimeline {
  source: 'jira';
  id: string;
  key: string;
  summary: string;
  projectKey: string;
  url: string;
  createdAt: string;
  reporterId?: AccountId;
  /** Assignee at time of fetch. Historic assignees are recovered from changes. */
  assigneeId?: AccountId;
  resolvedAt?: string;
  statusCategory?: string;
  comments: TextItem[];
  changes: FieldChange[];
}

export interface PageVersion {
  number: number;
  authorId: AccountId;
  createdAt: string;
  message?: string;
  /** Plain-text body of the page at this version. */
  text: string;
  minorEdit?: boolean;
}

export interface PageTimeline {
  source: 'confluence';
  id: string;
  title: string;
  spaceKey: string;
  url: string;
  ownerId?: AccountId;
  creatorId: AccountId;
  versions: PageVersion[];
  comments: TextItem[];
}

export type Timeline = IssueTimeline | PageTimeline;

export type SignalKind = 'unblock' | 'answer' | 'doc-care';
export type SignalTag = 'cross-team' | 'newcomer';

export interface EvidenceQuote {
  /** Who said / did it. */
  authorId: AccountId;
  at: string;
  text: string;
  url?: string;
  role: 'help' | 'context' | 'ack' | 'outcome';
}

export interface Receipt {
  /** One-line, human explanation of why this counted. */
  headline: string;
  quotes: EvidenceQuote[];
  /** Short facts: "moved Blocked → In Progress 3h later". */
  facts: string[];
}

export interface HelpEvent {
  /** Deterministic id: kind:source:sourceId:helper:anchor */
  id: string;
  kind: SignalKind;
  tags: SignalTag[];
  helperId: AccountId;
  helpedId: AccountId;
  sourceType: 'jira' | 'confluence';
  sourceId: string;
  sourceKey: string; // issue key or page id
  sourceTitle: string;
  container: string; // project key / space key
  url: string;
  occurredAt: string;
  confidence: number; // 0..1
  receipt: Receipt;
  helperTeam?: string;
  helpedTeam?: string;
  status?: 'active' | 'not-help';
  /** Set by privacy filtering when the viewer cannot open the source. */
  redacted?: boolean;
  /** True for events derived from the labelled sample dataset. */
  sample?: boolean;
}

export interface EngineConfig {
  /** Status names (case-insensitive) that mean "blocked". */
  blockedStatuses: string[];
  /** Hours between a helper comment and the unblock for S1. */
  unblockWindowHours: number;
  /** Hours a reply may follow a question for S2. */
  answerWindowHours: number;
  /** Days an acknowledgement may follow the reply for S2. */
  ackWindowDays: number;
  /** Words changed for a Confluence edit to count as non-trivial (S3). */
  docMinWordsChanged: number;
  /** Merge consecutive versions by the same editor inside this many minutes. */
  docSessionMinutes: number;
  /** Days since first activity that make someone a newcomer (S4). */
  newcomerDays: number;
  /** Max events credited per helper→helped pair per day. */
  pairDailyCap: number;
  minConfidence: number;
  enabledSignals: Record<SignalKind, boolean>;
  /** Extra thanks words — the defaults are already multilingual. */
  extraThanksWords: string[];
  excludedAccountIds: AccountId[];
  excludedContainers: string[];
}

export const DEFAULT_CONFIG: EngineConfig = {
  blockedStatuses: ['blocked', 'on hold', 'waiting', 'impeded', 'waiting for support', 'diblokir'],
  unblockWindowHours: 48,
  answerWindowHours: 72,
  ackWindowDays: 7,
  docMinWordsChanged: 25,
  docSessionMinutes: 60,
  newcomerDays: 90,
  pairDailyCap: 3,
  minConfidence: 0.5,
  enabledSignals: { unblock: true, answer: true, 'doc-care': true },
  extraThanksWords: [],
  excludedAccountIds: [],
  excludedContainers: [],
};

export interface EngineContext {
  config: EngineConfig;
  people: Map<AccountId, Person>;
  /** accountId → team name (from Teamwork Graph). Missing = unknown team. */
  teams: Map<AccountId, string>;
  /** Opted-out people never appear as helper or helped. */
  optedOut: Set<AccountId>;
}

export function mergeConfig(partial?: Partial<EngineConfig>): EngineConfig {
  return {
    ...DEFAULT_CONFIG,
    ...(partial ?? {}),
    enabledSignals: { ...DEFAULT_CONFIG.enabledSignals, ...(partial?.enabledSignals ?? {}) },
  };
}
