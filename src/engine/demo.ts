/**
 * Demo cast for the "Seed demo project" admin action.
 *
 * A judge's test site usually has one human user, and Unsung never credits self-help, so a
 * seeded project authored entirely by that admin would (correctly) produce zero help events.
 * The seeder therefore writes every comment with a visible marker such as
 * `[Unsung demo · Priya]` and labels every issue `unsung-demo`. On issues that carry the label
 * (and only there), the Jira normaliser attributes marked comments to fictional cast members
 * with synthetic ids (`unsung-demo:priya`). Everything else is the live pipeline: real Jira
 * REST payloads, real changelog, real triggers, the same detectors.
 *
 * Guarantees: markers are ignored on unlabelled issues; only names in DEMO_CAST resolve; a
 * marker can never produce a real account id, so nobody can fake credit for a real person.
 */
import type { Person } from './types';

export const DEMO_LABEL = 'unsung-demo';
export const DEMO_OWNER_LABEL_PREFIX = 'unsung-demo-owner-';
export const DEMO_ID_PREFIX = 'unsung-demo:';
export const DEMO_MARKER_RE = /^\s*\[Unsung demo · ([A-Za-zÀ-ž]{2,20})\]\s*/u;

export interface DemoActor {
  slug: string;
  displayName: string;
  team: string;
  role: string;
  /** How long before the issue was created this person first showed up (newcomer signal). */
  joinedDaysAgo: number;
}

export const DEMO_CAST: DemoActor[] = [
  { slug: 'priya', displayName: 'Priya Raman', team: 'Payments', role: 'Senior engineer', joinedDaysAgo: 700 },
  { slug: 'ana', displayName: 'Ana Kovač', team: 'Platform', role: 'Platform engineer', joinedDaysAgo: 500 },
  { slug: 'tomas', displayName: 'Tomás Herrera', team: 'Payments', role: 'New joiner', joinedDaysAgo: 21 },
  { slug: 'mei', displayName: 'Mei Lin', team: 'Customer Care', role: 'Support lead', joinedDaysAgo: 400 },
  { slug: 'jonas', displayName: 'Jonas Berg', team: 'Platform', role: 'SRE', joinedDaysAgo: 900 },
];

export const demoId = (slug: string): string => `${DEMO_ID_PREFIX}${slug}`;
export const isDemoId = (id: string | undefined): boolean => !!id && id.startsWith(DEMO_ID_PREFIX);

const bySlug = new Map(DEMO_CAST.map((a) => [a.slug, a]));
const byFirst = new Map(DEMO_CAST.map((a) => [fold(a.displayName.split(' ')[0]), a]));

function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function demoMarker(slug: string): string {
  const a = bySlug.get(slug);
  if (!a) throw new Error(`Unknown demo actor ${slug}`);
  return `[Unsung demo · ${a.displayName.split(' ')[0]}]`;
}

/** Parse a comment's leading marker. Returns the actor and the text without the marker. */
export function parseDemoMarker(text: string): { actor: DemoActor; text: string } | undefined {
  const m = text.match(DEMO_MARKER_RE);
  if (!m) return undefined;
  const actor = byFirst.get(fold(m[1]));
  return actor ? { actor, text: text.slice(m[0].length) } : undefined;
}

export function isDemoIssue(labels: string[] | undefined): boolean {
  return !!labels?.includes(DEMO_LABEL);
}

export function demoOwnerFromLabels(labels: string[] | undefined): DemoActor | undefined {
  const l = labels?.find((x) => x.startsWith(DEMO_OWNER_LABEL_PREFIX));
  return l ? bySlug.get(l.slice(DEMO_OWNER_LABEL_PREFIX.length)) : undefined;
}

export function demoPerson(a: DemoActor, issueCreatedIso: string): Person {
  const first = new Date(Date.parse(issueCreatedIso) - a.joinedDaysAgo * 86_400_000).toISOString();
  return { accountId: demoId(a.slug), displayName: a.displayName, accountType: 'demo', firstSeenAt: first };
}

export const DEMO_TEAMS: Record<string, string> = Object.fromEntries(DEMO_CAST.map((a) => [demoId(a.slug), a.team]));
