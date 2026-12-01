import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { view } from '@forge/bridge';
import { api, ApiError, type Bootstrap, type WindowKey } from './api';
import { useAsync, useToast } from './hooks';
import { EmptyState, Logo, Modal, Segmented, Skeleton, Toast, setTeamOrder } from './components/ui';
import { JiraOnlyNote, LowDataBanner, StorageBanner, WelcomeCard } from './components/Onboarding';

// Each module only downloads what it shows: the issue panel never loads the graph or settings.
const HelpMap = lazy(() => import('./views/HelpMap').then((m) => ({ default: m.HelpMap })));
const MyUnsung = lazy(() => import('./views/MyUnsung').then((m) => ({ default: m.MyUnsung })));
const Balance = lazy(() => import('./views/Balance').then((m) => ({ default: m.Balance })));
const Privacy = lazy(() => import('./views/Privacy').then((m) => ({ default: m.Privacy })));
const IssuePanel = lazy(() => import('./views/IssuePanel').then((m) => ({ default: m.IssuePanel })));
const Admin = lazy(() => import('./views/Admin').then((m) => ({ default: m.Admin })));
const SeedDemo = lazy(() => import('./components/SeedDemo').then((m) => ({ default: m.SeedDemo })));

type Tab = 'map' | 'me' | 'balance' | 'privacy';
interface Ctx {
  moduleKey?: string;
  extension?: { issue?: { key?: string } };
}

const WINDOW_OPTIONS: { value: WindowKey; label: string }[] = [
  { value: 'sprint', label: 'This sprint' },
  { value: 'month', label: '30 days' },
  { value: 'quarter', label: 'Quarter' },
];

const Loading = () => (
  <div className="u-stack" aria-busy="true" aria-label="Loading">
    <Skeleton h={200} style={{ borderRadius: 16 }} />
    <Skeleton h={70} />
  </div>
);

function SampleRibbon({ isAdmin, onLive, preview }: { isAdmin: boolean; onLive: () => void; preview?: boolean }) {
  return (
    <div className="u-sample" role="note">
      <span className="u-sample-tag">Sample data</span>
      <span>
        <strong>9 fictional people on 4 teams</strong> (engineering, support and People Ops), two sprints of Jira and Confluence activity, run through the real detection engine. Real scans never mix with it.
      </span>
      <span className="u-spacer" />
      {isAdmin && !preview ? (
        <button type="button" className="u-btn sm" onClick={onLive}>
          Switch to live data
        </button>
      ) : null}
    </div>
  );
}

function GlobalPage({ toast }: { toast: (m: string) => void }) {
  const boot = useAsync(() => api.bootstrap(), []);
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(globalThis.location?.search).get('tab') as Tab) || 'map');
  const [window, setWindow] = useState<WindowKey>('sprint');
  const [version, setVersion] = useState(0);
  const [welcomeHidden, setWelcomeHidden] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const roles = useMemo(() => Object.fromEntries((boot.data?.personas ?? []).map((p) => [p.accountId, p.role])), [boot.data]);
  useEffect(() => {
    if (boot.data) setTeamOrder(boot.data.teams);
  }, [boot.data]);

  if (boot.loading && !boot.data)
    return (
      <div className="u-stack" aria-busy="true">
        <Skeleton h={40} w={320} />
        <Skeleton h={220} />
      </div>
    );
  if (boot.error) {
    const storage = boot.error instanceof ApiError && boot.error.code === 'storage';
    return (
      <EmptyState
        title={storage ? 'Unsung is still setting up' : 'Unsung couldn’t start'}
        body={boot.error.message}
        action={
          <button type="button" className="u-btn primary" onClick={boot.reload}>
            Try again
          </button>
        }
      />
    );
  }
  const b: Bootstrap = boot.data!;
  const preview = b.storage === 'degraded';
  const tabs: { id: Tab; label: string }[] = [
    { id: 'map', label: 'Help map' },
    { id: 'me', label: 'My Unsung' },
    ...(b.canSeeBalance ? [{ id: 'balance' as Tab, label: 'Team balance' }] : []),
    { id: 'privacy', label: 'Privacy' },
  ];
  const refresh = () => {
    boot.reload();
    setVersion((v) => v + 1);
  };

  const loadSample = async () => {
    try {
      await api.loadSample();
      toast('Labelled sample data loaded.');
      refresh();
    } catch (e) {
      toast((e as Error).message);
    }
  };
  const dismissWelcome = async () => {
    setWelcomeHidden(true);
    await api.dismissWelcome().catch(() => undefined);
  };

  const startActions = (primary: boolean): ReactNode => (
    <>
      {b.canLoadSample && !b.sampleMode ? (
        <button type="button" className={`u-btn ${primary ? 'glow' : 'sm'}`} onClick={loadSample}>
          Explore with sample data
        </button>
      ) : null}
      {b.canSeed && !b.demoSeeded ? (
        <button type="button" className={`u-btn ${primary ? '' : 'sm'}`} onClick={() => setSeeding(true)}>
          Seed a demo project
        </button>
      ) : null}
    </>
  );

  const showWelcome = !b.onboarded && !welcomeHidden && !preview;
  return (
    <>
      <header className="u-header">
        <div className="u-brand">
          <Logo />
          <div>
            <h1 className="u-brand-name">Unsung</h1>
            <div className="u-brand-tag">Credit for the work nobody sees</div>
          </div>
        </div>
        <span className="u-spacer" />
        {tab !== 'privacy' && b.hasData ? <Segmented label="Time window" value={window} options={WINDOW_OPTIONS} onChange={setWindow} /> : null}
      </header>
      <main>
      {preview ? <StorageBanner onRetry={refresh} /> : null}
      {showWelcome ? <WelcomeCard boot={b} onDismiss={dismissWelcome} /> : null}
      {b.sampleMode ? (
        <SampleRibbon
          isAdmin={b.viewer.isAdmin}
          preview={preview}
          onLive={async () => {
            await api.clearSample();
            toast('Sample data removed.');
            refresh();
          }}
        />
      ) : null}
      {b.lowData ? <LowDataBanner count={b.liveEvents} actions={startActions(false)} /> : null}
      <nav className="u-tabs" role="tablist" aria-label="Unsung views">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" className="u-tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      <div key={`${tab}-${version}`} role="tabpanel" aria-label={tabs.find((t) => t.id === tab)?.label}>
        <Suspense fallback={<Loading />}>
          {!b.hasData && tab !== 'privacy' ? (
            <EmptyState
              title={b.scan.state === 'running' ? 'Unsung is reading your Jira' : 'Nothing to celebrate yet'}
              body={
                b.scan.state === 'running'
                  ? 'The first scan is running in the background and the map fills in as it goes. Explore the labelled sample data meanwhile.'
                  : b.viewer.isAdmin
                    ? 'Start the first scan in Jira settings → Apps → Unsung settings. On a quiet or brand-new site, explore the labelled sample data, or seed a small demo project to watch live detection end to end.'
                    : 'An admin can start the first scan in Unsung settings. Meanwhile, explore the clearly labelled sample data.'
              }
              action={<div className="u-row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>{startActions(true)}</div>}
            />
          ) : tab === 'map' ? (
            <HelpMap window={window} roles={roles} confluence={b.products.confluence} />
          ) : tab === 'me' ? (
            <MyUnsung window={window} boot={b} toast={toast} />
          ) : tab === 'balance' ? (
            <Balance window={window} />
          ) : (
            <Privacy toast={toast} />
          )}
        </Suspense>
        {!b.products.confluence ? <div style={{ marginTop: 16 }}><JiraOnlyNote products={b.products} /></div> : null}
      </div>
      </main>
      {seeding ? (
        <Modal title="Seed a demo project" onClose={() => setSeeding(false)}>
          <Suspense fallback={<Skeleton h={80} />}>
            <SeedDemo
              toast={toast}
              onChange={() => {
                setSeeding(false);
                refresh();
              }}
            />
          </Suspense>
        </Modal>
      ) : null}
    </>
  );
}

export function App() {
  const [ctx, setCtx] = useState<Ctx>();
  const [teamsReady, setTeamsReady] = useState(false);
  const [toastMsg, toast] = useToast();
  useEffect(() => {
    view.getContext().then((c) => setCtx(c as Ctx), () => setCtx({}));
    // Team colours are stable across every module: same team, same colour.
    api
      .bootstrap()
      .then((b) => {
        setTeamOrder(b.teams);
        // Atlassian Teams come from the Teamwork Graph, which only answers as a signed-in user:
        // any visit refreshes them in the background, at most every 12 hours. No setup needed.
        if (!b.sampleMode) api.refreshTeamsIfStale().catch(() => undefined);
      })
      .catch(() => undefined)
      .finally(() => setTeamsReady(true));
  }, []);
  if (!ctx || !teamsReady) return null;
  const mk = ctx.moduleKey ?? 'unsung-home';
  const isPanel = mk === 'unsung-issue-panel';
  return (
    <div className={`u-app ${isPanel ? 'is-panel' : ''}`}>
      <Suspense fallback={<Loading />}>
        {mk === 'unsung-issue-panel' ? (
          <main>
            <IssuePanel issueKey={ctx.extension?.issue?.key} toast={toast} />
          </main>
        ) : mk === 'unsung-admin' ? (
          <>
            <header className="u-header">
              <div className="u-brand">
                <Logo />
                <div>
                  <h1 className="u-brand-name">Unsung settings</h1>
                  <div className="u-brand-tag">Signals, privacy and data</div>
                </div>
              </div>
            </header>
            <main>
              <Admin toast={toast} />
            </main>
          </>
        ) : mk === 'unsung-privacy' ? (
          <main>
            <Privacy toast={toast} standalone />
          </main>
        ) : (
          <GlobalPage toast={toast} />
        )}
      </Suspense>
      <Toast message={toastMsg} />
    </div>
  );
}
