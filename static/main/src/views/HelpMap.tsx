import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { api, type Overview, type WindowKey, type HelpEvent, type PersonSummary } from '../api';
import { useAsync } from '../hooks';
// The force-directed graph (d3-force) is the heaviest piece: load it after the reveal paints.
const HelpGraph = lazy(() => import('../components/HelpGraph').then((m) => ({ default: m.HelpGraph })));
import { Receipt, namesOf } from '../components/Receipt';
import { Avatar, EmptyState, KindIcon, KIND_LABEL, Skeleton, TeamChip, firstName } from '../components/ui';

function Reveal({ o, onOpen, confluence }: { o: Overview; onOpen: (id: string) => void; confluence: boolean }) {
  const s = o.spotlight;
  if (!s) return null;
  const max = Math.max(s.ticketsClosed, s.totalHelp, 1);
  const first = firstName(s.displayName);
  const period = o.window.key === 'sprint' ? 'this sprint' : o.window.key === 'month' ? 'in the last 30 days' : 'this quarter';
  return (
    <section className="u-reveal" aria-labelledby="u-reveal-title">
      <div>
        <div className="u-eyebrow">The work nobody sees · {o.window.label}</div>
        <p className="u-reveal-line1" id="u-reveal-title">
          {s.ticketsClosed > 0 ? `${s.displayName} closed ${s.ticketsClosed} ${s.ticketsClosed === 1 ? 'ticket' : 'tickets'} ${period}.` : `Help that never became a ticket, ${period}.`}
        </p>
        <p className="u-reveal-line2">
          {first} also helped <em>{s.peopleHelped} people</em>
          {s.teamsReached > 1 ? (
            <>
              {' '}
              on <em>{s.teamsReached} teams</em>
            </>
          ) : null}
          {s.peopleUnblocked ? `, and unblocked ${s.peopleUnblocked} of them.` : '.'}
        </p>
        <p className="u-reveal-note">
          No ticket report shows this. Unsung found it in {confluence ? 'Jira comments, status changes and Confluence edits' : 'Jira comments and status changes'}, and every item comes with a receipt.
        </p>
        <button type="button" className="u-btn glow" onClick={() => onOpen(s.accountId)}>
          See {first}’s receipts →
        </button>
      </div>
      {s.ticketsClosed > 0 ? (
      <div className="u-tally" aria-label={`${s.ticketsClosed} tickets closed versus ${s.totalHelp} acts of help`}>
        <div className="u-tally-row">
          <span>Tickets closed</span>
          <div className="u-tally-bar">
            <div className="u-tally-fill tickets" style={{ width: `${(s.ticketsClosed / max) * 100}%` }} />
          </div>
          <span className="u-tally-num">{s.ticketsClosed}</span>
        </div>
        <div className="u-tally-row">
          <span>Times helping</span>
          <div className="u-tally-bar">
            <div className="u-tally-fill help" style={{ width: `${(s.totalHelp / max) * 100}%` }} />
          </div>
          <span className="u-tally-num">{s.totalHelp}</span>
        </div>
        <div className="u-tally-caption">What a sprint report counts, next to what the team actually got from {first}.</div>
      </div>
      ) : null}
    </section>
  );
}

function Stats({ o, confluence }: { o: Overview; confluence: boolean }) {
  const all: [string, number, React.ReactNode][] = [
    ['People unblocked', o.totals.byKind.unblock, <KindIcon key="u" kind="unblock" size={14} />],
    ['Questions answered', o.totals.byKind.answer, <KindIcon key="a" kind="answer" size={14} />],
    ['Docs cared for', o.totals.byKind['doc-care'], <KindIcon key="d" kind="doc-care" size={14} />],
    ['Across teams', o.totals.crossTeam, <span key="x" className="u-dot" style={{ background: 'var(--u-glow-strong)' }} />],
    ['New joiners helped', o.totals.newcomer, <span key="n" className="u-dot" style={{ background: '#22a06b' }} />],
  ];
  // On a Jira-only site a "0 Docs cared for" tile is a contradiction, not a fact: leave it out.
  const items = all.filter(([label, n]) => label !== 'Docs cared for' || confluence || n > 0);
  return (
    <div className="u-stats" style={{ '--u-stat-cols': items.length } as React.CSSProperties}>
      {items.map(([label, n, icon]) => (
        <div className="u-stat" key={label}>
          <div className="u-stat-num">{n}</div>
          <div className="u-stat-label">
            {icon}
            {label}
          </div>
        </div>
      ))}
    </div>
  );
}

function PeopleList({ people, selected, onSelect }: { people: PersonSummary[]; selected?: string; onSelect: (id: string) => void }) {
  const max = Math.max(1, ...people.map((p) => p.given.total));
  return (
    <ul className="u-people" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))' }} aria-label="People, alphabetical">
      {people.map((p) => (
        <li key={p.accountId}>
          <button type="button" className="u-person" aria-current={p.accountId === selected} onClick={() => onSelect(p.accountId)}>
            <Avatar name={p.displayName} team={p.team} />
            <span style={{ minWidth: 0 }}>
              <span className="u-person-name">{p.displayName}</span>
              <br />
              <span className="u-person-meta">
                {p.given.total ? `Helped ${p.given.peopleHelped} ${p.given.peopleHelped === 1 ? 'person' : 'people'}${p.given.teamsReached > 1 ? ` on ${p.given.teamsReached} teams` : ''}` : `Was helped ${p.received}×`}
              </span>
            </span>
            <span className="u-mini" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <i key={i} className={i < Math.ceil((p.given.total / max) * 5) ? 'on' : ''} style={{ height: 6 + i * 4 }} />
              ))}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PersonDetail({ accountId, window, names, roles, onChanged, confluence = true }: { accountId: string; window: WindowKey; names: Map<string, string>; roles?: Record<string, string>; onChanged?: () => void; confluence?: boolean }) {
  const [tab, setTab] = useState<'given' | 'received'>('given');
  const [dense, setDense] = useState(() => {
    try {
      return localStorage.getItem('unsung:dense') === '1';
    } catch {
      return false;
    }
  });
  const toggleDense = () => {
    setDense(!dense);
    try {
      localStorage.setItem('unsung:dense', dense ? '0' : '1');
    } catch {
      // storage may be blocked in the iframe; the toggle still works for this view
    }
  };
  const { data, loading, error, reload } = useAsync(() => api.person(accountId, window), [accountId, window]);
  useEffect(() => setTab('given'), [accountId]);
  const notHelp = async (e: HelpEvent) => {
    await api.markNotHelp(e.id);
    reload();
    onChanged?.();
  };
  if (loading && !data)
    return (
      <div className="u-card u-card-pad u-stack">
        <Skeleton h={56} w={240} />
        <Skeleton h={64} />
        <Skeleton h={180} />
      </div>
    );
  if (error) return <div className="u-card u-card-pad">Couldn’t load this person: {error.message}</div>;
  const s = data!.summary;
  const name = s?.displayName ?? names.get(accountId) ?? 'Someone';
  const list = tab === 'given' ? data!.given : data!.received;
  return (
    <section className="u-card" aria-label={`${name}'s help`} style={{ position: 'sticky', top: 12 }}>
      <div className="u-detail-head">
        <Avatar name={name} team={s?.team} size="lg" />
        <div style={{ minWidth: 0 }}>
          <h2 className="u-h1" style={{ fontSize: 20 }}>
            {name}
          </h2>
          <div className="u-row" style={{ gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
            <TeamChip team={s?.team} />
            {roles?.[accountId] ? <span className="u-chip">{roles[accountId]}</span> : null}
            {accountId.startsWith('unsung-demo:') ? <span className="u-chip demo">Demo person</span> : null}
          </div>
        </div>
      </div>
      {s ? (
        <>
          <div className="u-kinds">
            {(['unblock', 'answer', 'doc-care'] as const).filter((k) => k !== 'doc-care' || confluence || s.given.byKind[k] > 0).map((k) => (
              <div className="u-kind" key={k}>
                <b>{s.given.byKind[k]}</b>
                <span>
                  <KindIcon kind={k} size={13} />
                  {KIND_LABEL[k]}
                </span>
              </div>
            ))}
          </div>
          <div className="u-vs">
            <b>{s.ticketsClosed}</b> {s.ticketsClosed === 1 ? 'ticket' : 'tickets'} closed · helped <b>{s.given.peopleHelped}</b> {s.given.peopleHelped === 1 ? 'person' : 'people'}
            {s.given.teamsReached ? (
              <>
                {' '}
                on <b>{s.given.teamsReached}</b> {s.given.teamsReached === 1 ? 'team' : 'teams'}
              </>
            ) : null}
            {s.given.crossTeam ? ` · ${s.given.crossTeam} cross-team` : ''}
          </div>
        </>
      ) : null}
      <div style={{ padding: '0 20px 10px' }} className="u-row">
        <div className="u-seg" role="tablist" aria-label="Help direction">
          <button type="button" role="tab" aria-selected={tab === 'given'} onClick={() => setTab('given')}>
            Gave · {data!.given.length}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'received'} onClick={() => setTab('received')}>
            Received · {data!.received.length}
          </button>
        </div>
        <span className="u-spacer" />
        <button type="button" className="u-btn subtle sm" aria-pressed={dense} onClick={toggleDense}>
          {dense ? 'Full receipts' : 'Compact'}
        </button>
      </div>
      <div className="u-receipts" role="tabpanel" tabIndex={0} aria-label={`${name}’s receipts`}>
        {list.length === 0 ? (
          <p className="u-muted" style={{ margin: '8px 0' }}>
            Nothing in this window. Try a longer one.
          </p>
        ) : (
          list.map((e, i) => <Receipt key={e.id} event={e} names={names} dense={dense} onNotHelp={notHelp} style={{ animationDelay: `${Math.min(i, 6) * 0.06}s` }} />)
        )}
      </div>
    </section>
  );
}

export function HelpMap({ window, roles, onChanged, confluence = true }: { window: WindowKey; roles?: Record<string, string>; onChanged?: () => void; confluence?: boolean }) {
  const { data: o, loading, error, reload } = useAsync(() => api.overview(window), [window]);
  const [selected, setSelected] = useState<string>();
  useEffect(() => {
    if (o && (!selected || !o.people.some((p) => p.accountId === selected))) setSelected(o.spotlight?.accountId ?? o.people.find((p) => p.given.total > 0)?.accountId);
  }, [o]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => namesOf(o?.people ?? []), [o]);

  if (loading && !o)
    return (
      <div className="u-stack" aria-busy="true">
        <Skeleton h={220} style={{ borderRadius: 16 }} />
        <Skeleton h={70} />
        <div className="u-grid-main">
          <Skeleton h={460} />
          <Skeleton h={460} />
        </div>
      </div>
    );
  if (error) return <EmptyState title="Unsung couldn’t load" body={error.message} />;
  if (!o || o.totals.events === 0)
    return (
      <EmptyState
        title="No help found in this window yet"
        body={window === 'quarter' ? 'Nothing in the last 90 days. If Unsung was just installed, the first scan may still be running.' : 'Help is quieter in short windows. The quarter view usually has more.'}
      />
    );

  const select = (id: string) => {
    setSelected(id);
    if (globalThis.innerWidth < 1080) setTimeout(() => document.getElementById('u-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  return (
    <>
      <Reveal o={o} onOpen={select} confluence={confluence} />
      <Stats o={o} confluence={confluence} />
      <div className="u-grid-main">
        <div className="u-stack">
          <section className="u-card" aria-labelledby="u-graph-title">
            <div className="u-card-head">
              <h2 className="u-h2" id="u-graph-title">
                Who helps whom
              </h2>
              <span className="u-muted" style={{ fontSize: 12 }}>
                {o.window.label} · bigger circle, more help given
              </span>
            </div>
            <Suspense fallback={<Skeleton h={380} style={{ margin: 12, width: 'auto' }} />}>
              <HelpGraph overview={o} selected={selected} spotlight={o.spotlight?.accountId} onSelect={select} />
            </Suspense>
            <div className="u-legend">
              {o.teams.map((t) => (
                <span key={t}>
                  <span className="u-dot" style={{ background: `var(--u-team-${o.teams.indexOf(t) % 4})` }} />
                  {t}
                </span>
              ))}
              <span>
                <span className="u-line" />
                Helped (arrow points to who was helped)
              </span>
              <span>
                <span className="u-line cross" />
                Across teams
              </span>
            </div>
          </section>
          <section className="u-card" aria-labelledby="u-people-title">
            <div className="u-card-head">
              <h2 className="u-h2" id="u-people-title">
                People
              </h2>
              <span className="u-muted" style={{ fontSize: 12 }}>
                Alphabetical. Unsung celebrates help; it doesn’t rank people.
              </span>
            </div>
            <PeopleList people={o.people} selected={selected} onSelect={select} />
          </section>
        </div>
        <div id="u-detail">
          {selected ? (
            <PersonDetail
              accountId={selected}
              window={window}
              names={names}
              roles={roles}
              confluence={confluence}
              onChanged={() => {
                reload();
                onChanged?.();
              }}
            />
          ) : null}
        </div>
      </div>
    </>
  );
}
