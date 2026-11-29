import { useEffect, useState } from 'react';
import { api, ApiError, type AppSettings, type ScanStatus } from '../api';
import { useAsync } from '../hooks';
import { EmptyState, Skeleton, Switch, KIND_LABEL } from '../components/ui';
import { SeedDemo } from '../components/SeedDemo';

const listText = (l: string[]) => l.join(', ');
const textList = (s: string) =>
  s
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

function ScanCard({ toast, sampleMode, confluence, onChange }: { toast: (m: string) => void; sampleMode: boolean; confluence: boolean; onChange: () => void }) {
  const status = useAsync(() => api.scanStatus(), []);
  const [busy, setBusy] = useState<string>();
  const s: ScanStatus | undefined = status.data;
  useEffect(() => {
    if (s?.state !== 'running') return;
    const t = setInterval(status.reload, 5000);
    return () => clearInterval(t);
  }, [s?.state, status.reload]);
  const run = async (what: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(what);
    try {
      await fn();
      toast(done);
      status.reload();
      onChange();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : `Could not ${what}.`);
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <section className="u-card u-card-pad u-stack" aria-labelledby="u-scan">
      <div>
        <div className="u-eyebrow">Data</div>
        <h2 className="u-h2" id="u-scan">
          Scanning and sample data
        </h2>
      </div>
      <p className="u-muted" style={{ margin: 0, fontSize: 13 }}>
        {confluence
          ? 'The first scan reads the last 90 days of Jira issues (comments, status changes, links) and Confluence page versions, in the background. After that, Unsung updates live from Jira and Confluence events.'
          : 'The first scan reads the last 90 days of Jira issues (comments, status changes, links) in the background, then Unsung updates live from Jira events.'}
      </p>
      {!confluence ? (
        <p className="u-banner" style={{ margin: 0 }} role="note">
          <strong>Jira only.</strong>
          <span>Confluence isn’t on this site, so doc-care signals and Confluence self-review drafts are off. They switch on by themselves once Confluence is added.</span>
        </p>
      ) : null}
      <div className="u-row" style={{ flexWrap: 'wrap' }}>
        <button type="button" className="u-btn primary" disabled={!!busy || s?.state === 'running'} onClick={() => run('scan', api.startScan, 'Scan started. It runs in the background.')}>
          {s?.state === 'running' ? 'Scanning…' : 'Run scan now'}
        </button>
        <button type="button" className="u-btn" disabled={!!busy} onClick={() => run('refresh teams', api.refreshTeams, 'Teams refreshed from the Teamwork Graph.')}>
          Refresh teams
        </button>
        <span className="u-spacer" />
        {sampleMode ? (
          <button type="button" className="u-btn" disabled={!!busy} onClick={() => run('switch to live data', api.clearSample, 'Sample data removed. Showing live data.')}>
            Switch to live data
          </button>
        ) : (
          <button type="button" className="u-btn glow" disabled={!!busy} onClick={() => run('load sample data', api.loadSample, 'Labelled sample data loaded.')}>
            Load sample data
          </button>
        )}
      </div>
      {s ? (
        <p className="u-subtlest" style={{ margin: 0, fontSize: 12 }} aria-live="polite">
          Last scan: {s.state}
          {s.startedAt ? ` · started ${new Date(s.startedAt).toLocaleString()}` : ''} · {s.issuesScanned} issues · {s.pagesScanned} pages · {s.eventsFound} help events
          {s.message ? ` · ${s.message}` : ''}
        </p>
      ) : null}
    </section>
  );
}

export function Admin({ toast }: { toast: (m: string) => void }) {
  const { data, loading, error, reload } = useAsync(() => api.getSettings(), []);
  const boot = useAsync(() => api.bootstrap(), []);
  const [s, setS] = useState<AppSettings>();
  const [saving, setSaving] = useState(false);
  useEffect(() => setS(data), [data]);
  const confluence = boot.data?.products.confluence ?? true;
  if (loading && !s)
    return (
      <div className="u-stack">
        <Skeleton h={140} />
        <Skeleton h={300} />
      </div>
    );
  if (error) {
    const forbidden = error instanceof ApiError && error.code === 'forbidden';
    return (
      <EmptyState
        title={forbidden ? 'Settings are for Jira admins' : 'Unsung is still setting up'}
        body={error.message}
        action={
          forbidden ? undefined : (
            <button type="button" className="u-btn primary" onClick={reload}>
              Try again
            </button>
          )
        }
      />
    );
  }
  if (!s) return null;
  const set = (patch: Partial<AppSettings>) => setS({ ...s, ...patch });
  const setEngine = (patch: Partial<AppSettings['engine']>) => setS({ ...s, engine: { ...s.engine, ...patch } });
  const save = async () => {
    setSaving(true);
    try {
      setS(await api.saveSettings(s));
      toast('Settings saved. New rules apply to the next scan and to live updates.');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="u-stack" style={{ maxWidth: 1000 }}>
      <ScanCard toast={toast} sampleMode={s.sampleMode} confluence={confluence} onChange={reload} />

      <section className="u-card u-card-pad u-stack" aria-labelledby="u-demo">
        <div>
          <div className="u-eyebrow">Try it live</div>
          <h2 className="u-h2" id="u-demo">
            Demo project
          </h2>
        </div>
        <SeedDemo toast={toast} onChange={reload} />
      </section>

      <section className="u-card u-card-pad u-stack" aria-labelledby="u-signals">
        <div>
          <div className="u-eyebrow">Signals</div>
          <h2 className="u-h2" id="u-signals">
            What counts as help
          </h2>
        </div>
        <div className="u-row" style={{ flexWrap: 'wrap', gap: 24 }}>
          {(['unblock', 'answer', 'doc-care'] as const).map((k) => (
            <Switch
              key={k}
              checked={s.engine.enabledSignals[k] && (k !== 'doc-care' || confluence)}
              disabled={k === 'doc-care' && !confluence}
              onChange={(v) => setEngine({ enabledSignals: { ...s.engine.enabledSignals, [k]: v } })}
              label={k === 'doc-care' && !confluence ? `${KIND_LABEL[k]} (needs Confluence)` : KIND_LABEL[k]}
            />
          ))}
        </div>
        <div className="u-form-grid">
          <div className="u-field">
            <label htmlFor="f-blocked">“Blocked” statuses</label>
            <input id="f-blocked" className="u-input" value={listText(s.engine.blockedStatuses)} onChange={(e) => setEngine({ blockedStatuses: textList(e.target.value) })} />
            <span className="u-help">Comma-separated. The Flagged field and “is blocked by” links always count.</span>
          </div>
          <div className="u-field">
            <label htmlFor="f-window">Unblock window (hours)</label>
            <input id="f-window" type="number" min={1} max={336} className="u-input" value={s.engine.unblockWindowHours} onChange={(e) => setEngine({ unblockWindowHours: Number(e.target.value) })} />
            <span className="u-help">Help must come at most this long before the issue moves out of Blocked.</span>
          </div>
          <div className="u-field">
            <label htmlFor="f-doc">Doc edit size (words changed)</label>
            <input id="f-doc" type="number" min={1} className="u-input" value={s.engine.docMinWordsChanged} onChange={(e) => setEngine({ docMinWordsChanged: Number(e.target.value) })} />
            <span className="u-help">Smaller edits (typos) are ignored.</span>
          </div>
          <div className="u-field">
            <label htmlFor="f-conf">Minimum confidence</label>
            <input id="f-conf" type="number" step={0.05} min={0} max={1} className="u-input" value={s.engine.minConfidence} onChange={(e) => setEngine({ minConfidence: Number(e.target.value) })} />
            <span className="u-help">Higher = fewer, surer items. Default 0.5.</span>
          </div>
          <div className="u-field">
            <label htmlFor="f-thanks">Extra “thanks” words</label>
            <input id="f-thanks" className="u-input" value={listText(s.engine.extraThanksWords)} onChange={(e) => setEngine({ extraThanksWords: textList(e.target.value) })} />
            <span className="u-help">English, Indonesian and common European thanks are built in.</span>
          </div>
          <div className="u-field">
            <label htmlFor="f-excl">Excluded projects / spaces</label>
            <input id="f-excl" className="u-input" value={listText(s.engine.excludedContainers)} onChange={(e) => setEngine({ excludedContainers: textList(e.target.value) })} />
            <span className="u-help">For example HR, LEGAL. Nothing from these is read into Unsung.</span>
          </div>
        </div>
      </section>

      <section className="u-card u-card-pad u-stack" aria-labelledby="u-vis">
        <div>
          <div className="u-eyebrow">People</div>
          <h2 className="u-h2" id="u-vis">
            Visibility and teams
          </h2>
        </div>
        <div className="u-form-grid">
          <div className="u-field">
            <label htmlFor="f-mgr">Team balance view</label>
            <select id="f-mgr" className="u-select" value={s.managerView} onChange={(e) => set({ managerView: e.target.value as AppSettings['managerView'] })}>
              <option value="admins">Jira admins only</option>
              <option value="everyone">Everyone</option>
              <option value="off">Off</option>
            </select>
          </div>
          <div className="u-field">
            <label htmlFor="f-twg">Teamwork Graph query key</label>
            <input id="f-twg" className="u-input" value={s.twgTeamsQueryKey} onChange={(e) => set({ twgTeamsQueryKey: e.target.value })} placeholder="from the TWG query builder" />
            <span className="u-help">Saved user→team Cypher query. Without it, teams fall back to Jira projects.</span>
          </div>
          <div className="u-field">
            <label htmlFor="f-space">Space for self-review drafts</label>
            <input id="f-space" className="u-input" value={s.selfReviewSpaceKey} disabled={!confluence} onChange={(e) => set({ selfReviewSpaceKey: e.target.value })} placeholder={confluence ? 'e.g. TEAM' : 'Needs Confluence'} />
            <span className="u-help">{confluence ? 'Drafts are private to their author until they publish.' : 'Without Confluence, people copy their draft as markdown instead.'}</span>
          </div>
          <div className="u-field" style={{ alignContent: 'start' }}>
            <span className="u-label">Thank-you comments</span>
            <Switch checked={s.thanksAsComment} onChange={(v) => set({ thanksAsComment: v })} label="Post thanks as a Jira comment" />
          </div>
        </div>
      </section>

      <div className="u-row">
        <span className="u-spacer" />
        <button type="button" className="u-btn subtle" onClick={() => setS(data)}>
          Discard changes
        </button>
        <button type="button" className="u-btn primary" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    </div>
  );
}
