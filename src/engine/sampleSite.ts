/**
 * The labelled sample data lives on a fictional site. Its links must never look clickable:
 * the UI shows them as "sample link" labels instead of anchors.
 */
export const SAMPLE_SITE = 'https://unsung-sample.atlassian.net';
export const isSampleUrl = (url?: string): boolean => !!url && (url === SAMPLE_SITE || url.startsWith(`${SAMPLE_SITE}/`));
