import { useState } from 'react';
import { isSampleUrl } from '../../../../src/engine/sampleSite';
import type { HelpEvent, Person } from '../api';
import { ConfidenceDots, KindIcon, KIND_LABEL, firstName, relTime } from './ui';

const ROLE_LABEL: Record<string, string> = { context: 'asked', help: 'helped', ack: 'thanked', outcome: 'changed' };

export function Receipt({
  event,
  names,
  onNotHelp,
  compact,
  dense,
  style,
}: {
  event: HelpEvent;
  names: Map<string, string>;
  onNotHelp?: (e: HelpEvent) => void;
  compact?: boolean;
  /** Dense list mode: one help quote, facts behind “Why it counted”. */
  dense?: boolean;
  style?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const name = (id: string) => firstName(names.get(id) ?? 'Someone');
  if (event.redacted) {
    return (
      <article className="u-receipt redacted" style={style} aria-label="Restricted help event">
        <div className="u-receipt-top">
          <span className="u-receipt-icon" aria-hidden="true">
            <KindIcon kind={event.kind} />
          </span>
          <div>
            <div className="u-receipt-head">{event.receipt.headline}</div>
            <div className="u-receipt-src">{relTime(event.occurredAt)} · details hidden because you can’t open the source</div>
          </div>
        </div>
      </article>
    );
  }
  const where = event.sourceType === 'jira' ? event.sourceKey : event.sourceTitle;
  const short = dense && !open;
  const quotes = short ? event.receipt.quotes.filter((q) => q.role === 'help').slice(0, 1) : compact ? event.receipt.quotes.filter((q) => q.role !== 'context') : event.receipt.quotes;
  return (
    <article className={`u-receipt${short ? ' dense' : ''}`} style={style} aria-label={event.receipt.headline}>
      <div className="u-receipt-top">
        <span className="u-receipt-icon" title={KIND_LABEL[event.kind]}>
          <KindIcon kind={event.kind} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div className="u-receipt-head">{event.receipt.headline}</div>
          <div className="u-receipt-src">
            {KIND_LABEL[event.kind]} · {event.sourceType === 'jira' ? event.sourceTitle : `${event.container} space`} · <time dateTime={event.occurredAt}>{relTime(event.occurredAt)}</time>
          </div>
        </div>
      </div>
      <div className="u-quotes">
        {quotes.map((q, i) => (
          <div key={i} className={`u-quote ${q.role}`}>
            <span className="u-quote-role">{ROLE_LABEL[q.role] ?? q.role}</span>
            <div className="u-quote-text">
              <span className="u-quote-who">{name(q.authorId)}:</span> “{q.text}”
            </div>
          </div>
        ))}
      </div>
      {short ? null : (
        <ul className="u-facts" aria-label="Why this counted">
          {event.receipt.facts.map((f, i) => (
            <li key={i}>{f}</li>
          ))}
        </ul>
      )}
      <div className="u-receipt-foot">
        {event.url && isSampleUrl(event.url) ? (
          <span className="u-chip sample-link" title="Sample data: this receipt points to a fictional site, so there is nothing to open.">
            Sample link · {where}
          </span>
        ) : event.url ? (
          <a href={event.url} target="_blank" rel="noreferrer">
            Open {where} ↗
          </a>
        ) : null}
        {event.tags.includes('cross-team') ? <span className="u-chip glow">Cross-team</span> : null}
        {event.tags.includes('newcomer') ? <span className="u-chip">Helped a new joiner</span> : null}
        <span className="u-spacer" />
        {dense ? (
          <button type="button" className="u-btn link sm" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Less' : 'Why it counted'}
          </button>
        ) : null}
        <ConfidenceDots value={event.confidence} />
        {onNotHelp ? (
          <button type="button" className="u-btn link sm" onClick={() => onNotHelp(event)} aria-label={`Mark “${event.receipt.headline}” as not help`}>
            Not help?
          </button>
        ) : null}
      </div>
    </article>
  );
}

export const namesOf = (people: Person[] | { accountId: string; displayName: string }[]): Map<string, string> => new Map(people.map((p) => [p.accountId, p.displayName]));
