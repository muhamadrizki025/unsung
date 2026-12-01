import type { Products } from './service';

/**
 * Reads the app's Confluence probe (`GET /wiki/api/v2/spaces?limit=1` as the app).
 * - 2xx: Confluence is on the site and the app can read it.
 * - 401/403: the site has Confluence but the app is not installed there (a Jira-only install of
 *   the app on a site with both products). Doc signals cannot work, so this counts as OFF, and the
 *   UI says how to switch it on instead of claiming Confluence works.
 * - anything else (404, 5xx, network): no Confluence on this site.
 */
export function productsFromConfluenceProbe(status: number | 'error'): Products {
  if (typeof status === 'number' && status >= 200 && status < 300) return { confluence: true, confluenceState: 'on' };
  if (status === 401 || status === 403) return { confluence: false, confluenceState: 'not-installed' };
  return { confluence: false, confluenceState: 'absent' };
}
