import { useMemo, useState } from 'react';
import { api, ApiError, type IssueHelpers } from '../api';
import { useAsync } from '../hooks';
import { Receipt } from '../components/Receipt';
import { Avatar, Modal, Skeleton, TeamChip, firstName } from '../components/ui';

type Helper = IssueHelpers['helpers'][number];

function ThankDialog({ issueKey, helper, onClose, onDone }: { issueKey: string; helper: Helper; onClose: () => void; onDone: (msg: string) => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const preview = useAsync(() => api.previewThanks(issueKey, helper.person.accountId, note), [issueKey, helper.person.accountId, note]);
  const send = async () => {
    setBusy(true);
    setErr(undefined);
    try {
      const r = await api.thank(issueKey, helper.person.accountId, note);
      onDone(r.simulated ? `Sample mode: nothing was posted. ${firstName(helper.person.displayName)} would see your thanks on ${issueKey}.` : r.posted ? `Thanks posted on ${issueKey}.` : 'Thanks recorded.');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not post the thanks.');
      setBusy(false);
    }
  };
  return (
    <Modal title={`Thank ${firstName(helper.person.displayName)}`} onClose={onClose}>
      <div className="u-field">
        <label htmlFor="u-note">Add a personal note (optional)</label>
        <textarea id="u-note" className="u-textarea" maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Saved our release." />
      </div>
      <div className="u-field">
        <span className="u-label">This comment will be posted on {issueKey}, as you:</span>
        <div className="u-preview" aria-live="polite">
          {preview.data?.preview ?? '…'}
        </div>
      </div>
      {err ? (
        <div className="u-alert" role="alert">
          {err}
        </div>
      ) : null}
      <div className="u-row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="u-btn subtle" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="u-btn glow" onClick={send} disabled={busy}>
          {busy ? 'Posting…' : 'Post thanks'}
        </button>
      </div>
    </Modal>
  );
}

export function IssuePanel({ issueKey, toast }: { issueKey?: string; toast: (m: string) => void }) {
  const { data, loading, error, reload } = useAsync(() => api.issueHelpers(issueKey), [issueKey]);
  const [thanking, setThanking] = useState<Helper>();
  const names = useMemo(() => new Map(Object.entries(data?.names ?? {})), [data]);
  if (loading && !data)
    return (
      <div className="u-stack">
        <Skeleton h={18} w={200} />
        <Skeleton h={120} />
      </div>
    );
  if (error) return <p className="u-muted">Unsung couldn’t load: {error.message}</p>;
  if (!data) return null;
  return (
    <div>
      {data.sample ? (
        <div className="u-sample" style={{ marginBottom: 12 }}>
          <span className="u-sample-tag">Sample</span>
          <span>
            Showing sample issue <strong>{data.issueKey}</strong>. Live issues show real helpers after a scan.
          </span>
        </div>
      ) : null}
      {data.helpers.length === 0 ? (
        <p className="u-muted" style={{ margin: '4px 0' }}>
          No help from others detected on this issue yet. When someone unblocks it or answers a question here, they’ll show up with a receipt.
        </p>
      ) : (
        <>
          <p className="u-muted" style={{ margin: '0 0 10px', fontSize: 13 }}>
            {data.helpers.length === 1 ? 'One person' : `${data.helpers.length} people`} helped move this work, beyond the assignee.
          </p>
          {data.helpers.map((h) => (
            <section className="u-helper" key={h.person.accountId} aria-label={`${h.person.displayName}'s help`}>
              <div className="u-row">
                <Avatar name={h.person.displayName} team={h.events[0]?.helperTeam} size="sm" />
                <strong>{h.person.displayName}</strong>
                <TeamChip team={h.events[0]?.helperTeam} />
                <span className="u-spacer" />
                {h.thankedByMe ? (
                  <span className="u-thanked">✓ Thanked</span>
                ) : (
                  <button type="button" className="u-btn glow sm" onClick={() => setThanking(h)}>
                    Thank {firstName(h.person.displayName)}
                  </button>
                )}
              </div>
              {h.events.map((e) => (
                <Receipt key={e.id} event={e} names={names} compact />
              ))}
            </section>
          ))}
        </>
      )}
      {thanking ? (
        <ThankDialog
          issueKey={data.issueKey}
          helper={thanking}
          onClose={() => setThanking(undefined)}
          onDone={(m) => {
            setThanking(undefined);
            toast(m);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}
