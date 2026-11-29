import type { PageTimeline, PageVersion, Person, TextItem } from '../types';
import { storageToText } from './adf';
import { toIso } from '../text';

/** Minimal shapes of Confluence Cloud REST v2 payloads we read. */
export interface ConfPage {
  id: string;
  title: string;
  spaceId?: string;
  authorId: string; // creator
  ownerId?: string;
  createdAt: string;
  _links?: { webui?: string };
}
export interface ConfVersion {
  number: number;
  authorId: string;
  createdAt: string;
  message?: string;
  minorEdit?: boolean;
}
export interface ConfComment {
  id: string;
  parentCommentId?: string;
  version: { authorId: string; createdAt: string };
  body: { storage?: { value: string } };
  _links?: { webui?: string };
}

export interface NormalizeConfluenceInput {
  siteUrl: string;
  spaceKey: string;
  page: ConfPage;
  versions: ConfVersion[];
  /** Storage-format body for each version number (we only fetch the versions we need). */
  bodies: Record<number, string>;
  comments?: ConfComment[];
  /** accountId → display name, used to render @mentions inside quotes. */
  displayNames?: Record<string, string>;
}

export function normalizeConfluencePage(input: NormalizeConfluenceInput): { timeline: PageTimeline; people: Person[] } {
  const base = input.siteUrl.replace(/\/$/, '');
  const wiki = `${base}/wiki`;
  const people = new Map<string, Person>();
  const seen = (id: string, at: string): void => {
    const prev = people.get(id);
    if (!prev || (prev.firstSeenAt && at < prev.firstSeenAt)) {
      people.set(id, { accountId: id, displayName: prev?.displayName ?? 'Unknown', firstSeenAt: at });
    }
  };

  const versions: PageVersion[] = input.versions
    .slice()
    .sort((a, b) => a.number - b.number)
    .map((v) => {
      seen(v.authorId, toIso(v.createdAt));
      return {
        number: v.number,
        authorId: v.authorId,
        createdAt: toIso(v.createdAt),
        message: v.message || undefined,
        minorEdit: v.minorEdit,
        text: storageToText(input.bodies[v.number] ?? '').text,
      };
    });

  const pageUrl = input.page._links?.webui ? `${wiki}${input.page._links.webui}` : `${wiki}/pages/${input.page.id}`;
  const comments: TextItem[] = (input.comments ?? [])
    .map((c) => {
      seen(c.version.authorId, toIso(c.version.createdAt));
      const { text: raw, mentions } = storageToText(c.body.storage?.value ?? '');
      const text = raw.replace(/@user:([\w:-]+)/g, (_m, id: string) => `@${input.displayNames?.[id] ?? 'someone'}`);
      return {
        id: c.id,
        authorId: c.version.authorId,
        createdAt: toIso(c.version.createdAt),
        text,
        mentions,
        parentId: c.parentCommentId,
        url: c._links?.webui ? `${wiki}${c._links.webui}` : `${pageUrl}?focusedCommentId=${c.id}`,
      };
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return {
    timeline: {
      source: 'confluence',
      id: input.page.id,
      title: input.page.title,
      spaceKey: input.spaceKey,
      url: pageUrl,
      ownerId: input.page.ownerId,
      creatorId: input.page.authorId,
      versions,
      comments,
    },
    people: [...people.values()],
  };
}
