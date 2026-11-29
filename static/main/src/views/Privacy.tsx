import { useState } from 'react';
import { api } from '../api';
import { useAsync } from '../hooks';
import { Skeleton, Switch } from '../components/ui';

const PRINCIPLES: [string, string][] = [
  ['Celebrate, don’t surveil', 'Unsung only shows help people give. There is no “least helpful” list, no score and no ranking.'],
  ['Receipts, not guesses', 'Every item quotes the comment, status change or page edit it came from, and links to it. No AI guessing.'],
  ['You only see what you can open', 'Quotes and links from issues or pages you can’t access are hidden from you.'],
  ['Your data stays in Atlassian', 'Runs on Atlassian: no external servers, no third-party AI, no data leaves your site.'],
  ['Opt out any time', 'Turn yourself off and Unsung stops showing you as a helper or as someone who was helped, everywhere.'],
  ['“Not help?” is one click', 'Anyone involved can remove an item. It disappears from every view and the agent.'],
];

export function Privacy({ toast, standalone }: { toast: (m: string) => void; standalone?: boolean }) {
  const { data, loading, reload } = useAsync(() => api.myPrivacy(), []);
  const [busy, setBusy] = useState(false);
  const toggle = async (show: boolean) => {
    setBusy(true);
    try {
      await api.setOptOut(!show);
      toast(show ? 'You’re visible in Unsung again.' : 'You’re now hidden from Unsung everywhere.');
      reload();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="u-stack" style={{ maxWidth: standalone ? 820 : undefined }}>
      <section className="u-card u-card-pad u-stack">
        <div>
          <div className="u-eyebrow">Your choice</div>
          <h2 className="u-h1">Show me in Unsung</h2>
        </div>
        {loading && !data ? (
          <Skeleton h={24} w={300} />
        ) : (
          <Switch checked={!data?.optedOut} disabled={busy} onChange={toggle} label={data?.optedOut ? 'Hidden: you don’t appear as a helper or as someone helped.' : 'Visible: your help can be credited, and others can thank you.'} />
        )}
        <p className="u-muted" style={{ margin: 0, fontSize: 13 }}>
          Opting out applies to every view, the Rovo agent and the MCP tools right away.
        </p>
      </section>
      <section aria-labelledby="u-principles">
        <h2 className="u-h2" id="u-principles" style={{ marginBottom: 10 }}>
          How Unsung treats people
        </h2>
        <div className="u-principles">
          {PRINCIPLES.map(([t, b]) => (
            <div className="u-principle" key={t}>
              <b>{t}</b>
              <span className="u-muted" style={{ fontSize: 13 }}>
                {b}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
