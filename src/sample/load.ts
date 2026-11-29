import { buildContext, detectAll, normalizeConfluencePage, normalizeJiraIssue, type HelpEvent, type Person, type Timeline } from '../engine';
import type { TicketClose } from '../engine/aggregate';
import { buildSampleDataset, type SampleDataset } from './dataset';

export interface ScannedDataset {
  dataset: SampleDataset;
  timelines: Timeline[];
  people: Person[];
  teams: Record<string, string>;
  events: HelpEvent[];
  tickets: TicketClose[];
}

/** Run the labelled sample dataset through the real normalizers and detectors. */
export function scanSample(anchor: Date = new Date(), optedOut: string[] = []): ScannedDataset {
  const dataset = buildSampleDataset(anchor);
  const people: Person[] = [...dataset.people];
  const names = Object.fromEntries(dataset.people.map((p) => [p.accountId, p.displayName]));
  const timelines: Timeline[] = [];
  for (const raw of dataset.issues) {
    const n = normalizeJiraIssue(raw, { siteUrl: dataset.siteUrl, statusCategories: dataset.statusCategories });
    timelines.push(n.timeline);
    people.push(...n.people);
  }
  for (const raw of dataset.pages) {
    const n = normalizeConfluencePage({ siteUrl: dataset.siteUrl, displayNames: names, ...raw });
    timelines.push(n.timeline);
    people.push(...n.people);
  }
  const ctx = buildContext({ people, teams: dataset.teams, optedOut });
  const events = detectAll(timelines, ctx).map((e) => ({ ...e, sample: true }));
  return { dataset, timelines, people: [...ctx.people.values()], teams: dataset.teams, events, tickets: dataset.tickets };
}
