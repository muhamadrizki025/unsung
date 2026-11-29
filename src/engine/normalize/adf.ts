/** Flatten Atlassian Document Format (Jira comment bodies) into plain text + mentions. */

export interface AdfNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
}

const BLOCKS = new Set(['paragraph', 'heading', 'listItem', 'blockquote', 'codeBlock', 'panel', 'tableRow', 'rule']);

export function adfToText(doc: unknown): { text: string; mentions: string[] } {
  if (typeof doc === 'string') return { text: doc, mentions: [] };
  const mentions: string[] = [];
  const parts: string[] = [];
  const walk = (node: AdfNode | undefined, inCode = false): void => {
    if (!node || typeof node !== 'object') return;
    switch (node.type) {
      case 'text':
        parts.push(inCode ? `\`${node.text ?? ''}\`` : node.text ?? '');
        return;
      case 'mention': {
        const id = String(node.attrs?.id ?? '');
        if (id) mentions.push(id);
        parts.push(String(node.attrs?.text ?? '@someone'));
        return;
      }
      case 'emoji':
        parts.push(String(node.attrs?.text ?? node.attrs?.shortName ?? ''));
        return;
      case 'hardBreak':
        parts.push('\n');
        return;
      case 'inlineCard':
      case 'blockCard':
        parts.push(String(node.attrs?.url ?? ''));
        return;
      default:
        break;
    }
    const code = inCode || node.type === 'codeBlock';
    for (const child of node.content ?? []) walk(child, code);
    if (BLOCKS.has(node.type)) parts.push('\n');
  };
  walk(doc as AdfNode);
  const text = parts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { text, mentions: [...new Set(mentions)] };
}

/** Build an ADF document from paragraphs; mentions are written inline as {{@accountId|Name}}. */
export function adfDoc(paragraphs: string[]): { version: 1; type: 'doc'; content: AdfNode[] } {
  return {
    version: 1,
    type: 'doc',
    content: paragraphs.map((p) => ({ type: 'paragraph', content: splitMentions(p) })),
  };
}

function splitMentions(p: string): AdfNode[] {
  const out: AdfNode[] = [];
  const re = /\{\{@([^|}]+)\|([^}]+)\}\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(p))) {
    if (m.index > last) out.push({ type: 'text', text: p.slice(last, m.index) });
    out.push({ type: 'mention', attrs: { id: m[1], text: `@${m[2]}` } });
    last = m.index + m[0].length;
  }
  if (last < p.length) out.push({ type: 'text', text: p.slice(last) });
  return out;
}

/** Flatten Confluence storage-format XHTML into text + user mentions. */
export function storageToText(xhtml: string): { text: string; mentions: string[] } {
  const mentions: string[] = [];
  const withMentions = xhtml.replace(/<ri:user[^>]*ri:account-id="([^"]+)"[^>]*\/?>(?:<\/ri:user>)?/g, (_m, id: string) => {
    mentions.push(id);
    return `@user:${id}`;
  });
  const text = withMentions
    .replace(/<(br|\/p|\/h\d|\/li|\/tr|\/pre)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
  return { text, mentions: [...new Set(mentions)] };
}
