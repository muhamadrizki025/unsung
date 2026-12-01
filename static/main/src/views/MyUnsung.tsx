import { useMemo, useState } from 'react';
import { isSampleUrl } from '../../../../src/engine/sampleSite';
import { api, ApiError, type Bootstrap, type WindowKey, type SelfReviewDraft } from '../api';
import { useAsync } from '../hooks';
import { Receipt, namesOf } from '../components/Receipt';
import { Avatar, EmptyState, KindIcon, KIND_LABEL, Skeleton, TeamChip, firstName } from '../components/ui';

function DraftDoc({ draft }: { draft: SelfReviewDraft }) {
  return (
    <article className="u-doc" aria-label="Self-review draft preview">
      <div className="u-doc-info">Draft written from your receipts. Private until you share it. Edit anything; every receipt links to where it happened.</div>
      <h3>{draft.title}</h3>
      <p>{draft.summary}</p>
      {draft.sections.map((s) => (
        <section key={s.heading}>
          <h4>{s.heading}</h4>
          <p>{s.intro}</p>
          <ul>
            {s.bullets.map((b, i) => (
              <li key={i}>
                {b.url && isSampleUrl(b.url) ? (
                  <span title="Sample data: this receipt points to a fictional site.">
                    {b.text} <span className="u-chip sample-link">sample link</span>
                  </span>
                ) : b.url ? (
                  <a href={b.url} target="_blank" rel="noreferrer">
                    {b.text}
                  </a>
                ) : (
                  b.text
                )}
                {b.quote ? <blockquote>“{b.quote}”</blockquote> : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}

export function MyUnsung({ window, boot, toast }: { window: WindowKey; boot: Bootstrap; toast: (m: string) => void }) {
  const [as, setAs] = useState<string | undefined>(boot.defaultPersona);
  const [saving, setSaving] = useState(false);
  const { data, loading, error } = useAsync(() => api.me(window, as), [window, as]);
  const overview = useAsync(() => api.overview(window), [window]);
  const names = useMemo(() => {
    const m = namesOf(overview.data?.people ?? []);
    for (const p of boot.personas) m.set(p.accountId, p.displayName);
    return m;
  }, [overview.data, boot.personas]);
  const persona = boot.personas.find((p) => p.accountId === as);

  const save = async () => {
    setSaving(true);
    try {
      const r = await api.saveSelfReview(window, as);
      toast(r.simulated ? 'Sample mode: the draft would be saved as a private Confluence draft.' : 'Saved as a private Confluence draft.');
      if (r.url) globalThis.open(r.url, '_blank', 'noopener');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not save the draft.');
    } finally {
      setSaving(false);
    }
  };
  const copy = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.draft.markdown);
      toast('Markdown copied.');
    } catch {
      toast('Copy is blocked here. Select the draft text instead.');
    }
  };

  return (
    <div className="u-stack">
      {boot.sampleMode ? (
        <div className="u-card u-card-pad u-row" style={{ flexWrap: 'wrap' }}>
          <div style={{ minWidth: 220 }}>
            <div className="u-eyebrow">Sample mode</div>
            <div className="u-muted" style={{ fontSize: 13 }}>
              Pick a sample person to see Unsung through their eyes. With live data this page shows you.
            </div>
          </div>
          <span className="u-spacer" />
          <label className="sr-only" htmlFor="u-persona">
            View as
          </label>
          <select id="u-persona" className="u-select" style={{ width: 260 }} value={as} onChange={(e) => setAs(e.target.value)}>
            {boot.personas.map((p) => (
              <option key={p.accountId} value={p.accountId}>
                {p.displayName} · {p.team}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {loading && !data ? (
        <div className="u-grid-main">
          <Skeleton h={420} />
          <Skeleton h={420} />
        </div>
      ) : error ? (
        <EmptyState title="Couldn’t load your Unsung" body={error.message} />
      ) : data ? (
        <div className="u-grid-main">
          <section className="u-card" aria-labelledby="u-me-title">
            <div className="u-detail-head">
              <Avatar name={names.get(data.accountId) ?? 'You'} team={data.summary?.team ?? persona?.team} size="lg" />
              <div>
                <div className="u-eyebrow">My Unsung · {window === 'sprint' ? 'this sprint' : window === 'month' ? 'last 30 days' : 'this quarter'}</div>
                <h2 className="u-h1" id="u-me-title">
                  {data.given.length ? `${persona ? firstName(persona.displayName) : 'You'} helped ${data.summary?.given.peopleHelped ?? 0} ${data.summary?.given.peopleHelped === 1 ? 'person' : 'people'}` : 'Your help shows up here'}
                </h2>
                <div className="u-row" style={{ gap: 6, marginTop: 4 }}>
                  <TeamChip team={data.summary?.team ?? persona?.team} />
                  {persona ? <span className="u-chip">Viewing as {firstName(persona.displayName)}</span> : null}
                </div>
              </div>
            </div>
            {data.summary ? (
              <div className="u-kinds">
                {(['unblock', 'answer', 'doc-care'] as const).filter((k) => k !== 'doc-care' || boot.products.confluence || data.summary!.given.byKind[k] > 0).map((k) => (
                  <div className="u-kind" key={k}>
                    <b>{data.summary!.given.byKind[k]}</b>
                    <span>
                      <KindIcon kind={k} size={13} />
                      {KIND_LABEL[k]}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="u-receipts" tabIndex={0} aria-label="Your receipts">
              {data.given.length === 0 ? (
                <p className="u-muted">No help found in this window. Unsung only counts help to other people’s work, with evidence. Try “Quarter”.</p>
              ) : (
                data.given.map((e, i) => <Receipt key={e.id} event={e} names={names} compact style={{ animationDelay: `${Math.min(i, 6) * 0.05}s` }} />)
              )}
            </div>
          </section>
          <section aria-labelledby="u-draft-title" className="u-stack" style={{ position: 'sticky', top: 12 }}>
            <div className="u-row" style={{ flexWrap: 'wrap' }}>
              <h2 className="u-h2" id="u-draft-title">
                Self-review draft
              </h2>
              <span className="u-spacer" />
              <button type="button" className="u-btn sm" onClick={copy}>
                Copy markdown
              </button>
              {boot.products.confluence ? (
                <button type="button" className="u-btn primary sm" onClick={save} disabled={saving || data.draft.eventCount === 0 || boot.storage === 'degraded'}>
                  {saving ? 'Saving…' : 'Save as private Confluence draft'}
                </button>
              ) : null}
            </div>
            <DraftDoc draft={data.draft} />
            <p className="u-subtlest" style={{ fontSize: 12, margin: 0 }}>
              {boot.products.confluence ? '' : boot.products.confluenceState === 'not-installed' ? 'Unsung isn’t installed on this site’s Confluence yet, so copy the markdown into your review tool. ' : 'Confluence isn’t on this site, so copy the markdown into your review tool. '}
              Want it in your own voice? Ask the Unsung agent in Rovo: “Polish my self-review draft”. It can only cite these receipts.
            </p>
          </section>
        </div>
      ) : null}
    </div>
  );
}
