import { useEffect, useRef, useState } from 'react';
import { router } from '@forge/bridge';
import { api, ApiError, type SeedView } from '../api';
import { Modal } from './ui';

/**
 * Admin-only "Seed demo project": shows exactly what will be created, needs an explicit
 * confirmation, drives the server-side seeder in bounded steps, and can remove it all again.
 */
export function SeedDemo({ toast, onChange, compact }: { toast: (m: string) => void; onChange?: () => void; compact?: boolean }) {
  const [view, setView] = useState<SeedView>();
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState<'seed' | 'remove'>();
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [projectKey, setProjectKey] = useState('');
  const [needsProject, setNeedsProject] = useState(false);
  const [confirmedOnce, setConfirmedOnce] = useState(false);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    api.seedStatus().then(
      (v) => {
        setView(v);
        setNeedsProject(v.state.errorCode === 'needs-project');
      },
      (e: Error) => setError(e.message),
    );
    return () => {
      live.current = false;
    };
  }, []);

  const drive = async (key?: string) => {
    setConfirmedOnce(true);
    setBusy(true);
    setConfirming(undefined);
    try {
      let v = await api.seedDemo(key);
      for (let i = 0; i < 40 && live.current && v.state.status === 'running'; i++) {
        setView(v);
        v = await api.seedDemo(key);
      }
      if (!live.current) return;
      setView(v);
      if (v.state.status === 'done') {
        setNeedsProject(false);
        toast(`Demo project ${v.state.projectKey} is ready. Unsung is scanning it now.`);
        onChange?.();
      } else if (v.state.errorCode === 'needs-project') {
        setNeedsProject(true);
      } else if (v.state.status === 'error') {
        toast(v.state.message ?? 'Seeding stopped.');
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === 'needs-project') setNeedsProject(true);
      toast(e instanceof ApiError ? e.message : 'Seeding failed.');
    } finally {
      if (live.current) setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setConfirming(undefined);
    try {
      const r = await api.removeDemo();
      toast(r.failed.length ? `Removed demo data from Unsung; couldn’t delete ${r.failed.join(', ')} in Jira.` : `Demo ${r.removed === 'project' ? 'project' : 'issues'} removed, and ${r.events} demo help events cleared.`);
      setView(await api.seedStatus());
      onChange?.();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not remove the demo.');
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p className="u-muted" style={{ margin: 0, fontSize: 13 }}>{error}</p>;
  if (!view) return null;
  const st = view.state;
  const p = view.plan;
  const pct = st.total ? Math.round((st.cursor / st.total) * 100) : 0;
  const running = busy || st.status === 'running';

  return (
    <div className="u-seed u-stack" style={{ gap: 10 }}>
      {!compact ? (
        <p className="u-muted" style={{ margin: 0, fontSize: 13 }}>
          Watch live detection on your own site, even if you are its only user. Unsung creates a small Jira project as you, with blocked issues, questions and thank-yous between five fictional people. Every item is labelled <code>{p.label}</code>.
        </p>
      ) : null}
      {running ? (
        <div className="u-progress-wrap" aria-live="polite">
          <div className="u-progress" role="progressbar" aria-label="Seeding the demo project" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div style={{ width: `${Math.max(4, pct)}%` }} />
          </div>
          <span className="u-subtlest" style={{ fontSize: 12 }}>
            Creating the demo project… {st.cursor}/{st.total} steps
          </span>
        </div>
      ) : st.status === 'done' ? (
        <div className="u-row" style={{ flexWrap: 'wrap' }}>
          <span className="u-chip ok">Demo project {st.projectKey} is live</span>
          <span className="u-muted" style={{ fontSize: 13 }}>
            Its help appears in Unsung about a minute after seeding.
          </span>
          <span className="u-spacer" />
          <button type="button" className="u-btn sm" onClick={() => router.navigate?.(`/browse/${st.refs.A1 ?? st.projectKey}`)}>
            Open in Jira
          </button>
          <button type="button" className="u-btn sm subtle" onClick={() => setConfirming('remove')}>
            Remove demo
          </button>
        </div>
      ) : needsProject ? null : (
        <div className="u-row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="u-btn glow" disabled={!view.available} onClick={() => (setUnderstood(false), setConfirming('seed'))}>
            {st.status === 'error' && !needsProject ? 'Resume seeding…' : 'Seed demo project…'}
          </button>
          {!view.available ? <span className="u-subtlest" style={{ fontSize: 12 }}>Open this from Jira as an admin to seed.</span> : null}
        </div>
      )}
      {needsProject && !running && st.status !== 'done' ? (
        <form
          className="u-row u-seed-project"
          style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!projectKey.trim()) return;
            if (confirmedOnce) drive(projectKey.trim());
            else (setUnderstood(false), setConfirming('seed'));
          }}
        >
          <div className="u-field" style={{ minWidth: 200, maxWidth: 520, flex: '1 1 260px' }}>
            <label htmlFor="u-seed-key">Existing project key</label>
            <input id="u-seed-key" className="u-input" value={projectKey} onChange={(e) => setProjectKey(e.target.value.toUpperCase())} placeholder="e.g. OPS" maxLength={10} />
            <span className="u-help">{st.message ?? 'Unsung couldn’t create a project here.'} Only labelled issues are added; nothing existing is changed.</span>
          </div>
          <button type="submit" className="u-btn primary" disabled={!projectKey.trim()}>
            Seed into this project
          </button>
        </form>
      ) : null}
      {st.warnings.length ? <p className="u-subtlest" style={{ margin: 0, fontSize: 12 }}>{st.warnings.join(' ')}</p> : null}

      {confirming === 'seed' ? (
        <Modal title="Create a demo project in Jira?" onClose={() => setConfirming(undefined)}>
          <p className="u-muted" style={{ margin: 0 }}>Unsung will create these real items on this site, as you:</p>
          <ul className="u-seed-list">
            <li>
              A project <b>“Unsung demo”</b> (key UNSUNG, or the next free key). If you can’t create projects, you’ll pick an existing one.
            </li>
            <li>
              <b>{p.issues} issues</b>, <b>{p.comments} comments</b>, <b>{p.links} blocker links</b> (added, then resolved) and <b>{p.transitions} moves to Done</b>.
            </li>
            <li>
              Every issue is labelled <code>{p.label}</code> and titled “[Unsung demo] …”; every comment starts with a marker such as <code>[Unsung demo · Priya]</code> naming the fictional person who “wrote” it.
            </li>
            <li>Jira may notify watchers as usual. You can remove everything from here afterwards.</li>
          </ul>
          <label className="u-check">
            <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
            <span>I understand this creates real, labelled Jira items on this site.</span>
          </label>
          <div className="u-row">
            <span className="u-spacer" />
            <button type="button" className="u-btn subtle" onClick={() => setConfirming(undefined)}>
              Cancel
            </button>
            <button type="button" className="u-btn primary" disabled={!understood} onClick={() => drive(needsProject ? projectKey.trim() || undefined : undefined)}>
              Create demo project
            </button>
          </div>
        </Modal>
      ) : null}
      {confirming === 'remove' ? (
        <Modal title="Remove the demo?" onClose={() => setConfirming(undefined)}>
          <p className="u-muted" style={{ margin: 0 }}>
            {st.createdProject
              ? `Unsung moves project ${st.projectKey} to Jira’s trash (restorable for 60 days) and clears its demo help events.`
              : `Unsung deletes the ${Object.keys(st.refs).length} labelled demo issues from ${st.projectKey} and clears their demo help events. Nothing else in the project is touched.`}
          </p>
          <div className="u-row">
            <span className="u-spacer" />
            <button type="button" className="u-btn subtle" onClick={() => setConfirming(undefined)}>
              Keep it
            </button>
            <button type="button" className="u-btn primary" onClick={remove}>
              Remove demo
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
