import { api, type WindowKey } from '../api';
import { useAsync } from '../hooks';
import { Avatar, EmptyState, Skeleton, teamColor } from '../components/ui';

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Half-filled circle: one side carries more than its share. */
const LoadIcon = () => (
  <svg className="u-alert-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M8 1.75a6.25 6.25 0 0 1 0 12.5z" fill="currentColor" />
  </svg>
);

export function Balance({ window }: { window: WindowKey }) {
  const { data, loading, error } = useAsync(() => api.balance(window), [window]);
  if (loading && !data)
    return (
      <div className="u-balance">
        <Skeleton h={300} />
        <Skeleton h={300} />
        <Skeleton h={300} />
      </div>
    );
  if (error) return <EmptyState title="Team balance is not available" body={error.message} />;
  if (!data?.length) return <EmptyState title="No teams yet" body="Teams come from the Teamwork Graph. An admin can refresh them in Unsung settings." />;
  return (
    <div className="u-stack">
      <div className="u-card u-card-pad" style={{ display: 'grid', gap: 6 }}>
        <div className="u-eyebrow">For managers · glue balance</div>
        <h2 className="u-h1">Who carries the team, before burnout and before reviews</h2>
        <p className="u-muted" style={{ margin: 0, maxWidth: 820 }}>
          Each person’s share of the team’s help next to their share of its closed tickets. Big gaps are not problems to fix. They are work your reviews should see. Shares only, never a ranking.
        </p>
      </div>
      <div className="u-balance">
        {data.map((t) => (
          <section className="u-card" key={t.team} aria-labelledby={`bal-${t.team}`}>
            <div className="u-card-head">
              <span className="u-dot" style={{ background: teamColor(t.team), width: 12, height: 12 }} />
              <h3 className="u-h2" id={`bal-${t.team}`}>
                {t.team}
              </h3>
            </div>
            <div style={{ padding: '6px 18px 16px' }}>
              {t.members.map((m) => (
                <div className="u-bal-row" key={m.accountId}>
                  <div className="u-row" style={{ gap: 8 }}>
                    <Avatar name={m.displayName} team={t.team} size="sm" />
                    <span style={{ fontWeight: 650 }}>{m.displayName}</span>
                  </div>
                  <div className="u-bal-bars" aria-label={`${m.displayName}: ${pct(m.helpShare)} of help, ${pct(m.unblockShare)} of unblocking, ${pct(m.ticketShare)} of tickets`}>
                    <div className="u-bal-bar">
                      <span>Help</span>
                      <div className="u-bal-track">
                        <div className="u-bal-fill help" style={{ width: pct(m.helpShare) }} />
                      </div>
                      <span>{pct(m.helpShare)}</span>
                    </div>
                    <div className="u-bal-bar">
                      <span>Unblocks</span>
                      <div className="u-bal-track">
                        <div className="u-bal-fill unblock" style={{ width: pct(m.unblockShare) }} />
                      </div>
                      <span>{pct(m.unblockShare)}</span>
                    </div>
                    <div className="u-bal-bar">
                      <span>Tickets</span>
                      <div className="u-bal-track">
                        <div className="u-bal-fill tix" style={{ width: pct(m.ticketShare) }} />
                      </div>
                      <span>{pct(m.ticketShare)}</span>
                    </div>
                  </div>
                </div>
              ))}
              {t.alerts.map((a) => (
                <div className="u-alert" role="note" key={a.accountId + a.kind}>
                  <LoadIcon />
                  <span>
                    <b>{a.kind === 'unblock-concentration' ? 'Concentration' : 'Invisible load'}:</b> {a.message}{' '}
                    {a.kind === 'unblock-concentration' ? 'Consider spreading the load, and make sure their review reflects it.' : 'Consider spreading the load.'}
                  </span>
                </div>
              ))}
              {t.alerts.length === 0 ? (
                <p className="u-subtlest" style={{ fontSize: 12, margin: '10px 0 0' }}>
                  {!t.enoughData ? `Only ${t.totalHelp} help ${t.totalHelp === 1 ? 'event' : 'events'} in this window: too little to compare. Try a longer window.` : 'Help is spread evenly here.'}
                </p>
              ) : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
