import type { ReactNode } from 'react';
import type { Bootstrap } from '../api';
import { KindIcon } from './ui';

const Shield = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 1.8 13 3.7v4c0 3-2.1 5.3-5 6.5-2.9-1.2-5-3.5-5-6.5v-4z" />
    <path d="M5.8 8.1 7.3 9.6l3-3.1" />
  </svg>
);

/** First-run welcome: what Unsung finds, how it proves it, and the privacy promise. */
export function WelcomeCard({ boot, onDismiss, actions }: { boot: Bootstrap; onDismiss: () => void; actions?: ReactNode }) {
  const steps: { icon: ReactNode; title: string; body: ReactNode }[] = [
    {
      icon: <KindIcon kind="unblock" size={16} />,
      title: 'It finds the help that never becomes a ticket',
      body: boot.products.confluence ? (
        <>Unblocking a teammate, answering someone else’s question and improving a page you don’t own, read from Jira comments, status changes, blocker links and Confluence edits.</>
      ) : (
        <>Unblocking a teammate and answering someone else’s question, read from Jira comments, status changes and blocker links. {confluenceNotInstalled(boot.products) ? 'Install Unsung on this site’s Confluence too' : 'Add Confluence later'} and page improvements count too.</>
      ),
    },
    {
      icon: <KindIcon kind="answer" size={16} />,
      title: 'Every item comes with a receipt',
      body: <>The quoted comment, the status change and a link to where it happened. Detection is rule-based and explains itself: no AI guesses, nothing invented.</>,
    },
    {
      icon: <Shield />,
      title: 'It celebrates. It never surveils',
      body: <>No rankings and no “least helpful” list. You only see receipts from issues and pages you can open, anyone can opt out in one click, and data stays in Atlassian.</>,
    },
  ];
  return (
    <section className="u-welcome" aria-labelledby="u-welcome-title">
      <div className="u-welcome-head">
        <div>
          <div className="u-eyebrow">Welcome to Unsung</div>
          <h2 className="u-h1" id="u-welcome-title">
            Credit for the work nobody sees, in three steps
          </h2>
        </div>
        <button type="button" className="u-btn subtle sm" onClick={onDismiss}>
          Got it
        </button>
      </div>
      <ol className="u-welcome-steps">
        {steps.map((s, i) => (
          <li key={s.title} className="u-welcome-step">
            <span className="u-welcome-num" aria-hidden="true">
              {i + 1}
            </span>
            <div>
              <h3 className="u-welcome-title">
                {s.icon}
                {s.title}
              </h3>
              <p>{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
      {actions ? <div className="u-row u-welcome-actions">{actions}</div> : null}
    </section>
  );
}

export function StorageBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="u-banner warn" role="status">
      <strong>Storage is still being set up on this site.</strong>
      <span>You’re looking at a read-only preview with labelled sample data. Nothing you do here is saved.</span>
      <span className="u-spacer" />
      <button type="button" className="u-btn sm" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

export function LowDataBanner({ count, actions }: { count: number; actions?: ReactNode }) {
  return (
    <div className="u-banner" role="note">
      <strong>
        {count} {count === 1 ? 'moment' : 'moments'} of help found so far.
      </strong>
      <span>Unsung fills in as people unblock and answer each other. Want the full picture now?</span>
      <span className="u-spacer" />
      {actions}
    </div>
  );
}

/** True when the site has Confluence but Unsung was installed on Jira only. */
export const confluenceNotInstalled = (p: Bootstrap['products']): boolean => p.confluenceState === 'not-installed';

export function JiraOnlyNote({ products }: { products: Bootstrap['products'] }) {
  return (
    <p className="u-subtlest u-jira-only" style={{ margin: 0, fontSize: 12 }}>
      {confluenceNotInstalled(products)
        ? 'Running on Jira only: this site has Confluence, but Unsung isn’t installed there yet, so page improvements and Confluence drafts are off. An admin can switch them on by installing Unsung on Confluence too. Everything else works.'
        : 'Running on Jira only: Confluence isn’t on this site, so page improvements and Confluence drafts are off. Everything else works.'}
    </p>
  );
}
