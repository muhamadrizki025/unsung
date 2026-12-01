/**
 * Labelled evaluation set for Unsung's detectors.
 *
 * A separate cast from the sample data (People Ops, Finance, Support, Legal, Platform), so the
 * engine is not graded on the data it was tuned on. Each case is one Jira issue or Confluence
 * page as raw REST payloads, run through the real normalisers and detectors.
 *
 * `expect` is the human label: the credits a fair reader would give after reading the thread,
 * written BEFORE looking at what the engine outputs. Tags are labelled by hand too: cross-team =
 * helper and helped sit on different teams; newcomer = the helped person joined < 90 days ago.
 * Cases marked `trap` are deliberate negatives (look like help, are not).
 */
import { issue, m, makeClock, mentionHtml, page, resetSeq, type Persona, type RawPage } from '../src/sample/builders';
import type { JiraIssue, SignalKind, SignalTag } from '../src/engine';

export const ANCHOR = new Date('2026-12-01T09:00:00Z');
const c = makeClock(ANCHOR);
const id = (n: string): string => `557058:eval-${n}`;

export const CAST = {
  nadia: { id: id('nadia'), displayName: 'Nadia Rahman', team: 'People Ops', role: 'HR business partner', joinedDaysAgo: 900 },
  omar: { id: id('omar'), displayName: 'Omar Haddad', team: 'Finance', role: 'Payroll lead', joinedDaysAgo: 1200 },
  jun: { id: id('jun'), displayName: 'Jun Park', team: 'Finance', role: 'Accountant (new joiner)', joinedDaysAgo: 40 },
  sofia: { id: id('sofia'), displayName: 'Sofia Romano', team: 'Support', role: 'Support lead', joinedDaysAgo: 700 },
  rina: { id: id('rina'), displayName: 'Rina Wijaya', team: 'Support', role: 'Support agent (new joiner)', joinedDaysAgo: 20 },
  kai: { id: id('kai'), displayName: 'Kai Nakamura', team: 'Platform', role: 'Platform engineer', joinedDaysAgo: 500 },
  maya: { id: id('maya'), displayName: 'Maya Cohen', team: 'Platform', role: 'Engineer', joinedDaysAgo: 650 },
  theo: { id: id('theo'), displayName: 'Theo Laurent', team: 'Legal', role: 'Counsel', joinedDaysAgo: 1000 },
  luis: { id: id('luis'), displayName: 'Luis Ortega', team: 'People Ops', role: 'Recruiter (new joiner)', joinedDaysAgo: 15 },
} satisfies Record<string, Persona>;
export const BOT: Persona = { id: id('bot'), displayName: 'Automation for Jira', team: '', role: 'bot', joinedDaysAgo: 3000, accountType: 'app' };
export type Slug = keyof typeof CAST | 'bot';

export interface Expected<S extends string = Slug> {
  kind: SignalKind;
  helper: S;
  helped: S;
  tags?: SignalTag[];
}
export interface EvalCase<S extends string = Slug> {
  id: string;
  /** What a reader sees in the thread, and why it is (or is not) help. */
  note: string;
  trap?: boolean;
  jira?: JiraIssue;
  page?: RawPage;
  expect: Expected<S>[];
}

const { nadia, omar, jun, sofia, rina, kai, maya, theo, luis } = CAST;
const cases: EvalCase[] = [];
let n = 0;
const J = (note: string, expect: Expected[], spec: Parameters<typeof issue>[0], trap = false) => cases.push({ id: `J${++n}`, note, trap, jira: issue(spec), expect });
const P = (note: string, expect: Expected[], spec: Parameters<typeof page>[0], trap = false) => cases.push({ id: `C${++n}`, note, trap, page: page(spec), expect });
const ip = 'In Progress';
const blockedStatus = (by: Persona, d: number, h: number, mm = 0) => ({ by, at: c(d, h, mm), field: 'status' as const, from: ip, to: 'Blocked' });
const unblockStatus = (by: Persona, d: number, h: number, mm = 0, to = ip) => ({ by, at: c(d, h, mm), field: 'status' as const, from: 'Blocked', to });

export function buildCases(): EvalCase[] {
  resetSeq();
  cases.length = 0;
  n = 0;

  // ───────────────────────── Unblocked: positives ─────────────────────────
  J('Payroll export blocked on a bank file format; Kai explains the field order; Omar unblocks and thanks him.', [{ kind: 'unblock', helper: 'kai', helped: 'omar', tags: ['cross-team'] }], {
    key: 'FIN-101', summary: 'Payroll export rejected by the bank', reporter: omar, assignee: omar, created: c(20, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(omar, 19, 9), unblockStatus(omar, 19, 15)],
    comments: [
      { by: omar, at: c(19, 9, 5), text: 'Blocked: the bank rejects our payroll file with "invalid header". Same file worked last month.' },
      { by: kai, at: c(19, 12), text: 'The bank moved to the new SEPA pain.001.001.09 schema on the 1st. The header now needs `InitgPty/Id`. I updated the export template in the finance-tools repo, just regenerate.' },
      { by: omar, at: c(19, 15, 5), text: `Regenerated and the bank accepted it. Thank you ${m(kai)}!` },
    ],
  });
  J('Flagged onboarding ticket for a new hire laptop; Maya finds the stuck MDM enrolment; flag removed, Luis thanks her.', [{ kind: 'unblock', helper: 'maya', helped: 'luis', tags: ['cross-team', 'newcomer'] }], {
    key: 'PEOPLE-44', summary: 'New hire laptop not enrolling in MDM', reporter: luis, assignee: luis, created: c(8, 8), status: ip, statusCategory: 'indeterminate',
    changes: [{ by: luis, at: c(7, 9), field: 'Flagged', from: null, to: 'Impediment' }, { by: luis, at: c(7, 13), field: 'Flagged', from: 'Impediment', to: null }],
    comments: [
      { by: luis, at: c(7, 9, 2), text: 'The laptop for Monday’s starter is stuck on "Awaiting configuration". Anyone know who owns MDM?' },
      { by: maya, at: c(7, 11), text: `${m(luis)} the serial was never added to the enrolment group. I added it and re-pushed the profile; reboot it once and it should pick it up.` },
      { by: luis, at: c(7, 13, 10), text: 'Rebooted, it enrolled. Thanks Maya 🙏' },
    ],
  });
  J('Contract renewal blocked by a legal sub-task link; Theo answers the clause question in a comment and the link is removed.', [{ kind: 'unblock', helper: 'theo', helped: 'nadia', tags: ['cross-team'] }], {
    key: 'PEOPLE-51', summary: 'Renew benefits provider contract', reporter: nadia, assignee: nadia, created: c(15, 8), status: ip, statusCategory: 'indeterminate',
    changes: [{ by: nadia, at: c(14, 9), field: 'Link', from: null, to: 'This issue is blocked by LEGAL-7' }, { by: nadia, at: c(13, 16), field: 'Link', from: 'This issue is blocked by LEGAL-7', to: null }],
    comments: [
      { by: theo, at: c(13, 11), text: 'Reviewed the renewal. Clause 9.2 auto-renews for 24 months unless we give notice by the 15th; the rest matches the old terms. You are fine to sign if you send the notice-waiver email I drafted in LEGAL-7.' },
      { by: nadia, at: c(13, 16, 10), text: `Perfect, sent. Thanks ${m(theo)}, that saved a week.` },
    ],
  });
  J('Support ticket waiting on an account merge; Kai runs the merge script and explains; no thanks, but status moves an hour later.', [{ kind: 'unblock', helper: 'kai', helped: 'sofia', tags: ['cross-team'] }], {
    key: 'SUP-310', summary: 'Customer has two accounts after SSO switch', reporter: sofia, assignee: sofia, created: c(6, 8), status: ip, statusCategory: 'indeterminate',
    changes: [{ by: sofia, at: c(5, 9), field: 'status', from: ip, to: 'Waiting for support' }, { by: sofia, at: c(5, 14), field: 'status', from: 'Waiting for support', to: ip }],
    comments: [
      { by: sofia, at: c(5, 9, 5), text: 'Need engineering to merge the two accounts, I can’t do it from the admin panel.' },
      { by: kai, at: c(5, 13), text: 'Merged acct 88213 into 88190 with the merge script; tickets and invoices moved over. The old login now redirects.' },
    ],
  });
  J('Two people comment while blocked; the second one fixes it and is thanked by name; the first (a "+1") is not help.', [{ kind: 'unblock', helper: 'maya', helped: 'jun', tags: ['cross-team', 'newcomer'] }], {
    key: 'FIN-120', summary: 'Expense tool rejects receipts over 5 MB', reporter: jun, assignee: jun, created: c(10, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(jun, 9, 9), unblockStatus(jun, 9, 16)],
    comments: [
      { by: jun, at: c(9, 9, 3), text: 'Blocked: month-end receipts are scanned PDFs over 5 MB and the upload fails.' },
      { by: omar, at: c(9, 10), text: 'Same for me.' },
      { by: maya, at: c(9, 14), text: 'Raised the upload limit to 20 MB on the expense service and redeployed. Existing failed uploads can be retried from the drafts tab.' },
      { by: jun, at: c(9, 16, 5), text: `Works now, thanks ${m(maya)}!` },
    ],
  });
  J('Two genuine helpers: Kai finds the cause, Maya ships the fix; the owner thanks both by name.', [
    { kind: 'unblock', helper: 'kai', helped: 'sofia', tags: ['cross-team'] },
    { kind: 'unblock', helper: 'maya', helped: 'sofia', tags: ['cross-team'] },
  ], {
    key: 'SUP-322', summary: 'Password reset emails not arriving for one domain', reporter: sofia, assignee: sofia, created: c(12, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(sofia, 11, 9), unblockStatus(sofia, 11, 17)],
    comments: [
      { by: sofia, at: c(11, 9, 5), text: 'Blocked: customers on acme-health.org never get reset emails.' },
      { by: kai, at: c(11, 11), text: 'Their mail server rejects us because our SPF record is missing the new sending IP range 203.0.113.0/24. That is the cause.' },
      { by: maya, at: c(11, 15), text: 'Added the range to SPF and DKIM-signed the reset template. Test email to their domain delivered.' },
      { by: sofia, at: c(11, 17, 5), text: `Confirmed with the customer. Thank you ${m(kai)} and ${m(maya)}!` },
    ],
  });
  J('Indonesian thread: blocked status "Diblokir"; Kai explains, Rina says makasih.', [{ kind: 'unblock', helper: 'kai', helped: 'rina', tags: ['cross-team', 'newcomer'] }], {
    key: 'SUP-330', summary: 'Pelanggan tidak bisa login lewat aplikasi', reporter: rina, assignee: rina, created: c(5, 2), status: ip, statusCategory: 'indeterminate',
    changes: [{ by: rina, at: c(4, 3), field: 'status', from: ip, to: 'Diblokir' }, { by: rina, at: c(4, 7), field: 'status', from: 'Diblokir', to: ip }],
    comments: [
      { by: rina, at: c(4, 3, 5), text: 'Pelanggan dapat error 401 terus di aplikasi Android versi 5.2.' },
      { by: kai, at: c(4, 5), text: 'Versi 5.2 masih pakai token lama. Saya sudah aktifkan fallback di server, minta pelanggan logout lalu login lagi.' },
      { by: rina, at: c(4, 7, 3), text: 'Berhasil, makasih Kai 🙏' },
    ],
  });
  J('Blocked on a missing approval; Nadia (not owner) approves in Workday and says so; Omar unblocks without thanks.', [{ kind: 'unblock', helper: 'nadia', helped: 'omar', tags: ['cross-team'] }], {
    key: 'FIN-133', summary: 'Bonus payout waiting for HR approval', reporter: omar, assignee: omar, created: c(18, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(omar, 17, 9), unblockStatus(omar, 16, 10)],
    comments: [
      { by: omar, at: c(17, 9, 10), text: 'Blocked until HR approves the Q4 bonus batch.' },
      { by: nadia, at: c(16, 9), text: 'Approved the Q4 bonus batch in Workday just now, including the two late additions from Sales.' },
    ],
  });
  J('Blocked by a link to an infra issue; Maya comments with the workaround and unlinks the blocker herself.', [{ kind: 'unblock', helper: 'maya', helped: 'kai', tags: [] }], {
    key: 'PLAT-77', summary: 'Nightly backup job fails on the reports DB', reporter: kai, assignee: kai, created: c(9, 8), status: ip, statusCategory: 'indeterminate',
    changes: [{ by: kai, at: c(8, 9), field: 'Link', from: null, to: 'This issue is blocked by PLAT-70' }, { by: maya, at: c(8, 12), field: 'Link', from: 'This issue is blocked by PLAT-70', to: null }],
    comments: [{ by: maya, at: c(8, 11, 30), text: 'You do not need PLAT-70: point the backup at the read replica (reports-ro.internal) and it skips the lock. I tested it, unlinking.' }],
  });
  J('A request from a new joiner, blocked on access; Sofia grants it and explains where; Rina thanks her.', [{ kind: 'unblock', helper: 'sofia', helped: 'rina', tags: ['newcomer'] }], {
    key: 'SUP-341', summary: 'Need access to the refunds queue', reporter: rina, assignee: rina, created: c(3, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(rina, 3, 9), unblockStatus(rina, 3, 11)],
    comments: [
      { by: rina, at: c(3, 9, 2), text: 'I can’t see the refunds queue, so I can’t pick up my assigned refunds.' },
      { by: sofia, at: c(3, 10), text: `${m(rina)} added you to the "Support – Refunds" group. Refresh and it is under Queues → Refunds, sorted by oldest first.` },
      { by: rina, at: c(3, 11, 2), text: 'I can see it, thank you Sofia!' },
    ],
  });
  J('Help that lands after the 48 h window: the fix comment is 3 days before the unblock. A fair reader still calls it help.', [{ kind: 'unblock', helper: 'theo', helped: 'nadia', tags: ['cross-team'] }], {
    key: 'PEOPLE-60', summary: 'Offer letter template needs the new non-compete wording', reporter: nadia, assignee: nadia, created: c(25, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(nadia, 24, 9), unblockStatus(nadia, 20, 9)],
    comments: [
      { by: theo, at: c(23, 10), text: 'New wording is in the Legal clause library under "Employment 2026 / Restrictive covenants". Use variant B for Indonesia, variant A elsewhere.' },
      { by: nadia, at: c(20, 9, 5), text: `Updated all templates, thanks ${m(theo)}.` },
    ],
  });
  J('Helper is the reporter, not the assignee: Sofia reported it, Kai owns it, Sofia supplies the missing log line that unblocks Kai.', [{ kind: 'unblock', helper: 'sofia', helped: 'kai', tags: ['cross-team'] }], {
    key: 'PLAT-81', summary: 'Webhook signature mismatch for one customer', reporter: sofia, assignee: kai, created: c(14, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(kai, 13, 9), unblockStatus(kai, 13, 14)],
    comments: [
      { by: kai, at: c(13, 9, 5), text: 'Blocked: I cannot reproduce. Need the raw request the customer sends.' },
      { by: sofia, at: c(13, 12), text: 'Customer sent the raw request: they URL-encode the body before signing. Attached request.txt.' },
      { by: kai, at: c(13, 14, 5), text: `That explains it, thanks ${m(sofia)}.` },
    ],
  });

  // ───────────────────────── Unblocked: traps ─────────────────────────
  J('TRAP: the owner fixes it themselves; a colleague only asked for an ETA.', [], {
    key: 'FIN-140', summary: 'VAT report totals off by rounding', reporter: omar, assignee: omar, created: c(11, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(omar, 10, 9), unblockStatus(omar, 10, 15)],
    comments: [
      { by: jun, at: c(10, 11), text: 'Any ETA on this? I need the report for Friday.' },
      { by: omar, at: c(10, 15, 5), text: 'Found it myself: rounding per line instead of per invoice. Fixed.' },
    ],
  }, true);
  J('TRAP: someone else says they are blocked too; the vendor fixed it.', [], {
    key: 'SUP-350', summary: 'Chat widget down for EU customers', reporter: sofia, assignee: sofia, created: c(7, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(sofia, 6, 9), unblockStatus(sofia, 6, 13)],
    comments: [
      { by: rina, at: c(6, 10), text: 'I am also blocked by this, two of my customers are waiting.' },
      { by: sofia, at: c(6, 13, 5), text: 'Vendor status page says resolved, widget is back.' },
    ],
  }, true);
  J('TRAP: only an automation comment while blocked.', [], {
    key: 'PLAT-90', summary: 'Certificate renewal for status page', reporter: maya, assignee: maya, created: c(9, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(maya, 8, 9), unblockStatus(maya, 8, 12)],
    comments: [{ by: BOT, at: c(8, 10), text: 'Reminder: this issue has been blocked for 1 hour. SLA breach in 23 hours.' }],
  }, true);
  J('TRAP: a manager pings for status; the owner unblocks after an external reply.', [], {
    key: 'PEOPLE-70', summary: 'Background check provider delay', reporter: luis, assignee: luis, created: c(6, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(luis, 5, 9), unblockStatus(luis, 5, 16)],
    comments: [
      { by: nadia, at: c(5, 11), text: 'Where are we with this one? The start date is next Monday.' },
      { by: luis, at: c(5, 16, 5), text: 'Provider sent the report, we are clear.' },
    ],
  }, true);
  J('TRAP: the issue is never unblocked; good advice still waiting to be tried.', [], {
    key: 'FIN-150', summary: 'Card reconciliation stuck', reporter: jun, assignee: jun, created: c(4, 8), status: 'Blocked', statusCategory: 'indeterminate',
    changes: [blockedStatus(jun, 3, 9)],
    comments: [{ by: omar, at: c(3, 11), text: 'Try re-importing the statement with the 2026 template, the column order changed.' }],
  }, true);
  J('TRAP: the owner comments a self-update and unblocks; nobody else spoke.', [], {
    key: 'PLAT-95', summary: 'Disk alert on log cluster', reporter: kai, assignee: kai, created: c(2, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(kai, 2, 9), unblockStatus(kai, 2, 12)],
    comments: [{ by: kai, at: c(2, 10), text: 'Waiting for the storage team, will retry after their maintenance window.' }],
  }, true);
  J('TRAP: a social comment ("good luck!") from a teammate, then the owner solves it.', [], {
    key: 'SUP-360', summary: 'Bulk refund CSV import fails', reporter: sofia, assignee: sofia, created: c(13, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(sofia, 12, 9), unblockStatus(sofia, 12, 15)],
    comments: [
      { by: rina, at: c(12, 10), text: 'Good luck with this one, it looks painful 😅' },
      { by: sofia, at: c(12, 15, 5), text: 'Fixed: the file had a BOM. Removed it and the import ran.' },
    ],
  }, true);
  J('TRAP: a teammate reassigns the ticket to themselves while it is blocked and closes the blocker in a separate issue; no comment here explains anything.', [], {
    key: 'LEGAL-12', summary: 'NDA template update', reporter: theo, assignee: theo, created: c(16, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(theo, 15, 9), unblockStatus(theo, 15, 17)],
    comments: [{ by: nadia, at: c(15, 12), text: 'Moving my questions to PEOPLE-80 so this stays clean.' }],
  }, true);

  // ───────────────────────── Answered: positives ─────────────────────────
  J('Question about payroll cut-off; Omar answers; Jun thanks him.', [{ kind: 'answer', helper: 'omar', helped: 'jun', tags: ['newcomer'] }], {
    key: 'FIN-160', summary: 'December payroll timeline', reporter: jun, assignee: jun, created: c(9, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: jun, at: c(9, 9), text: 'When is the cut-off for December overtime claims? The policy page says two different dates.' },
      { by: omar, at: c(9, 11), text: `${m(jun)} it is the 18th this year because of the holiday close. I fixed the policy page so it only shows one date now.` },
      { by: jun, at: c(9, 12), text: 'Great, thanks Omar!' },
    ],
  });
  J('Support agent asks how to issue a partial refund; Sofia answers with steps; Rina says "that worked".', [{ kind: 'answer', helper: 'sofia', helped: 'rina', tags: ['newcomer'] }], {
    key: 'SUP-370', summary: 'Partial refund for a damaged item', reporter: rina, assignee: rina, created: c(2, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: rina, at: c(2, 9), text: 'How do I refund only one item from a multi-item order? I only see "refund all".' },
      { by: sofia, at: c(2, 10), text: '1. Open the order 2. Click the item line 3. Choose "Refund line" and pick the reason. The button only shows after the order is marked delivered.' },
      { by: rina, at: c(2, 11), text: 'That worked 👍' },
    ],
  });
  J('HR question answered across teams, no acknowledgement yet; the answer is complete.', [{ kind: 'answer', helper: 'nadia', helped: 'kai', tags: ['cross-team'] }], {
    key: 'PEOPLE-81', summary: 'Parental leave and on-call', reporter: kai, assignee: nadia, created: c(6, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: kai, at: c(6, 9), text: 'Does on-call allowance continue during parental leave, or does it stop on the first day?' },
      { by: nadia, at: c(6, 13), text: `${m(kai)} it stops on the first day of leave and restarts when you are back on the rota. The average of your last 3 months is added to your leave pay, so you do not lose out.` },
    ],
  });
  J('Legal question in Indonesian; Theo answers; Nadia says terima kasih.', [{ kind: 'answer', helper: 'theo', helped: 'nadia', tags: ['cross-team'] }], {
    key: 'PEOPLE-85', summary: 'Kontrak kerja waktu tertentu', reporter: nadia, assignee: nadia, created: c(10, 2), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: nadia, at: c(10, 3), text: 'Apakah PKWT boleh diperpanjang lebih dari sekali untuk posisi yang sama?' },
      { by: theo, at: c(10, 5), text: 'Boleh, selama total jangka waktu tidak lebih dari 5 tahun sesuai PP 35/2021. Saya taruh ringkasan pasalnya di halaman Legal FAQ.' },
      { by: nadia, at: c(10, 6), text: 'Terima kasih Theo, jelas sekali.' },
    ],
  });
  J('Question answered after some chatter by a reply that @mentions the asker.', [{ kind: 'answer', helper: 'maya', helped: 'luis', tags: ['cross-team', 'newcomer'] }], {
    key: 'PEOPLE-90', summary: 'Interview loop for platform role', reporter: luis, assignee: luis, created: c(5, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: luis, at: c(5, 9), text: 'Which take-home exercise should candidates for the platform role get, the Go one or the Terraform one?' },
      { by: nadia, at: c(5, 9, 30), text: 'Adding Maya, she runs that loop.' },
      { by: maya, at: c(5, 12), text: `${m(luis)} the Terraform one, the Go exercise is for backend roles. It lives in the hiring-exercises repo with a grading rubric.` },
      { by: luis, at: c(5, 13), text: 'Thanks Maya, sending it today.' },
    ],
  });
  J('Answer with a link and no thanks: a short but complete pointer.', [{ kind: 'answer', helper: 'kai', helped: 'sofia', tags: ['cross-team'] }], {
    key: 'SUP-380', summary: 'Status page wording', reporter: sofia, assignee: sofia, created: c(8, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: sofia, at: c(8, 9), text: 'Is there an approved template for incident updates on the status page?' },
      { by: kai, at: c(8, 10), text: 'Yes, use this one: https://wiki.example.com/incident-update-template' },
    ],
  });
  J('Two questions in one thread, each answered by a different person and acknowledged.', [
    { kind: 'answer', helper: 'omar', helped: 'theo', tags: ['cross-team'] },
    { kind: 'answer', helper: 'nadia', helped: 'theo', tags: ['cross-team'] },
  ], {
    key: 'LEGAL-20', summary: 'Contractor engagement checklist', reporter: theo, assignee: theo, created: c(12, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: theo, at: c(12, 9), text: 'How are contractor invoices approved today, and by whom?' },
      { by: omar, at: c(12, 10), text: 'Budget owner approves in Coupa, then Finance does a 3-way match before payment. Over 10k also needs the CFO.' },
      { by: theo, at: c(12, 11), text: 'Thanks Omar. And who signs the contractor agreement on our side?' },
      { by: nadia, at: c(12, 13), text: `${m(theo)} the hiring manager signs up to 6 months, People Ops signs longer engagements so we can check misclassification risk.` },
      { by: theo, at: c(12, 14), text: 'Perfect, thank you Nadia.' },
    ],
  });
  J('Confluence page comment thread: threaded reply answers the question, asker thanks.', [{ kind: 'answer', helper: 'omar', helped: 'rina', tags: ['cross-team', 'newcomer'] }], {
    key: 'SUP-390', summary: 'Refund timing for card payments', reporter: rina, assignee: rina, created: c(3, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: rina, at: c(3, 9), text: 'How long does a card refund take to show on the customer statement? They keep asking.' },
      { by: omar, at: c(3, 12), text: 'Usually 5 to 10 business days after we issue it; Amex can take up to 14. The refund date is in the order history if they need proof.' },
      { by: rina, at: c(3, 13), text: 'Thank you, that helps a lot!' },
    ],
  });
  P('Confluence: question in a page comment, threaded reply, thanks.', [{ kind: 'answer', helper: 'kai', helped: 'jun', tags: ['cross-team', 'newcomer'] }], {
    id: '700101', title: 'Month-end close checklist', spaceKey: 'FIN', creator: omar,
    versions: [{ by: omar, at: c(30, 9), body: 'Month-end close checklist. Step 1 export ledger. Step 2 reconcile cards. Step 3 accruals.' }],
    comments: [
      { id: 'q1', by: jun, at: c(6, 9), html: '<p>Where does the ledger export land? I cannot find the file after step 1.</p>' },
      { id: 'a1', parent: 'q1', by: kai, at: c(6, 11), html: '<p>It goes to the finance-exports bucket under /ledger/YYYY-MM, not your downloads. I added the path to step 1.</p>' },
      { by: jun, at: c(6, 12), html: `<p>Found it, thanks ${mentionHtml(kai)}</p>` },
    ],
  });
  P('Confluence: question answered by the page owner (the owner can still answer someone else\'s question).', [{ kind: 'answer', helper: 'sofia', helped: 'luis', tags: ['cross-team', 'newcomer'] }], {
    id: '700102', title: 'Escalation matrix', spaceKey: 'SUP', creator: sofia,
    versions: [{ by: sofia, at: c(40, 9), body: 'Escalation matrix. P1 page on-call. P2 Slack support-leads. P3 queue.' }],
    comments: [
      { id: 'q2', by: luis, at: c(4, 9), html: '<p>Which priority is a candidate who cannot join their onsite interview because of an outage?</p>' },
      { id: 'a2', parent: 'q2', by: sofia, at: c(4, 10), html: '<p>Treat it as P2 and post in support-leads; we will give them a dial-in link and tell the panel.</p>' },
      { by: luis, at: c(4, 11), html: '<p>Great, thanks Sofia</p>' },
    ],
  });
  J('An answer that is also phrased with a question at the end, but carries the steps.', [{ kind: 'answer', helper: 'maya', helped: 'sofia', tags: ['cross-team'] }], {
    key: 'SUP-395', summary: 'Export of chat transcripts', reporter: sofia, assignee: sofia, created: c(7, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: sofia, at: c(7, 9), text: 'Can we export all chat transcripts for one customer? Legal asked for them.' },
      { by: maya, at: c(7, 10), text: 'Yes: run `transcripts export --customer 4411 --since 2026-01-01` from the support-tools box, it writes a zip to /exports. Want me to run it for you?' },
      { by: sofia, at: c(7, 12), text: 'Ran it myself, thanks Maya!' },
    ],
  });
  J('A good answer from a peer on the same team, no ack.', [{ kind: 'answer', helper: 'omar', helped: 'jun', tags: ['newcomer'] }], {
    key: 'FIN-170', summary: 'Accrual for unbilled consultants', reporter: jun, assignee: jun, created: c(4, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: jun, at: c(4, 9), text: 'Should unbilled consultant hours be accrued at the PO rate or the latest invoice rate?' },
      { by: omar, at: c(4, 10), text: 'At the PO rate. Invoice rates include expenses, which we accrue separately on line 2140.' },
    ],
  });

  // ───────────────────────── Answered: traps ─────────────────────────
  J('TRAP: "thanks in advance" and no reply at all.', [], {
    key: 'FIN-180', summary: 'Mileage rate 2027', reporter: jun, assignee: jun, created: c(3, 8), status: ip, statusCategory: 'indeterminate',
    comments: [{ by: jun, at: c(3, 9), text: 'What is the mileage rate for 2027? Thanks in advance!' }],
  }, true);
  J('TRAP: the reply is a counter-question, not an answer.', [], {
    key: 'SUP-400', summary: 'Refund for a gift card', reporter: rina, assignee: rina, created: c(3, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: rina, at: c(3, 9), text: 'Can we refund a gift card purchase?' },
      { by: sofia, at: c(3, 10), text: 'Which country is the customer in?' },
    ],
  }, true);
  J('TRAP: the asker answers their own question.', [], {
    key: 'PLAT-100', summary: 'Rotate API keys', reporter: kai, assignee: kai, created: c(5, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: kai, at: c(5, 9), text: 'Where is the key rotation runbook?' },
      { by: kai, at: c(5, 10), text: 'Never mind, found it in the platform space under Security.' },
    ],
  }, true);
  J('TRAP: a reply that only says "no idea, ask someone else".', [], {
    key: 'PEOPLE-95', summary: 'Visa sponsorship question', reporter: luis, assignee: luis, created: c(5, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: luis, at: c(5, 9), text: 'Do we sponsor visas for contractors in Singapore?' },
      { by: maya, at: c(5, 10), text: 'No idea, maybe ask People Ops or Legal about that one.' },
    ],
  }, true);
  J('TRAP: rhetorical complaint, a sympathetic "+1" reply.', [], {
    key: 'PLAT-105', summary: 'CI is slow again', reporter: maya, assignee: maya, created: c(2, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: maya, at: c(2, 9), text: 'Why is CI taking 40 minutes again?' },
      { by: kai, at: c(2, 10), text: 'Yeah, same here, so annoying.' },
    ],
  }, true);
  J('TRAP: an automation bot posts the "answer".', [], {
    key: 'SUP-410', summary: 'Customer asks about SLA', reporter: rina, assignee: rina, created: c(2, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: rina, at: c(2, 9), text: 'What is the response SLA for enterprise customers?' },
      { by: BOT, at: c(2, 9, 1), text: 'Automated reply: see the SLA policy at https://wiki.example.com/sla for response times by plan.' },
    ],
  }, true);
  J('TRAP: a statement, not a question, followed by a comment.', [], {
    key: 'FIN-190', summary: 'Q4 budget file', reporter: omar, assignee: omar, created: c(6, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: omar, at: c(6, 9), text: 'Uploaded the Q4 budget file to the shared drive.' },
      { by: jun, at: c(6, 10), text: 'Looks good to me, the totals match the board deck numbers.' },
    ],
  }, true);
  J('TRAP: a question asked to a group, the next comment is someone else asking the same thing.', [], {
    key: 'PEOPLE-99', summary: 'Holiday calendar 2027', reporter: nadia, assignee: nadia, created: c(4, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: luis, at: c(4, 9), text: 'Is the 2027 holiday calendar published yet?' },
      { by: jun, at: c(4, 10), text: 'Also wondering about this, I need to plan leave for March and April.' },
    ],
  }, true);
  J('TRAP: reply promises to look later; never answers.', [], {
    key: 'SUP-420', summary: 'Invoice language', reporter: sofia, assignee: sofia, created: c(4, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: sofia, at: c(4, 9), text: 'Can invoices be issued in German for DACH customers?' },
      { by: omar, at: c(4, 10), text: 'Good question, I will check with the billing vendor next week and get back to you.' },
    ],
  }, true);
  J('TRAP: question answered 6 days later by someone else (well outside the 72 h window) with a generic link dump that does not answer it.', [], {
    key: 'PLAT-110', summary: 'Laptop refresh policy', reporter: luis, assignee: luis, created: c(14, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: luis, at: c(14, 9), text: 'How often do engineers get a laptop refresh?' },
      { by: kai, at: c(8, 9), text: 'All IT policies are here: https://wiki.example.com/it' },
    ],
  }, true);
  J('TRAP: question, then the asker is thanked for raising it (thanks flows the wrong way).', [], {
    key: 'LEGAL-30', summary: 'GDPR request process', reporter: theo, assignee: theo, created: c(7, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: rina, at: c(7, 9), text: 'Who handles GDPR deletion requests that come through support?' },
      { by: theo, at: c(7, 10), text: 'Thanks for flagging, Rina. Let me think about the right owner for this.' },
    ],
  }, true);

  // ───────────────────────── Cared for docs: positives ─────────────────────────
  const words = (k: number, seed: string) => Array.from({ length: k }, (_, i) => `${seed}${i}`).join(' ');
  P('Kai rewrites the outdated SSO section of Nadia\'s onboarding page; Nadia thanks him.', [{ kind: 'doc-care', helper: 'kai', helped: 'nadia', tags: ['cross-team'] }], {
    id: '700201', title: 'New hire onboarding guide', spaceKey: 'PEOPLE', creator: nadia,
    versions: [
      { by: nadia, at: c(60, 9), body: `Onboarding guide. Day one: collect laptop. SSO: use the old Okta tile. ${words(40, 'old')}` },
      { by: kai, at: c(10, 14), message: 'Updated outdated SSO steps for the new IdP', body: `Onboarding guide. Day one: collect laptop. SSO: sign in at id.example.com with your work email, then enrol a passkey. ${words(40, 'new')}` },
    ],
    comments: [{ by: nadia, at: c(9, 9), html: `<p>Thanks ${mentionHtml(kai)} for fixing the SSO part!</p>` }],
  });
  P('Rina (new) fixes the refund FAQ she found wrong, a sizeable edit with a fix message; no thanks.', [{ kind: 'doc-care', helper: 'rina', helped: 'sofia', tags: [] }], {
    id: '700202', title: 'Refund FAQ', spaceKey: 'SUP', creator: sofia,
    versions: [
      { by: sofia, at: c(50, 9), body: `Refund FAQ. Card refunds take 3 days. ${words(30, 'faq')}` },
      { by: rina, at: c(2, 10), message: 'Fix refund timings (5-10 business days, Amex 14)', body: `Refund FAQ. Card refunds take 5 to 10 business days and Amex up to 14 days; the refund date is in order history. ${words(30, 'faqnew')}` },
    ],
  });
  P('Omar edits across a session of three quick versions on Theo\'s contract page; merged into one session.', [{ kind: 'doc-care', helper: 'omar', helped: 'theo', tags: ['cross-team'] }], {
    id: '700203', title: 'Vendor contract approval flow', spaceKey: 'LEGAL', creator: theo,
    versions: [
      { by: theo, at: c(30, 9), body: `Vendor contracts. Legal reviews all contracts. ${words(20, 'v')}` },
      { by: omar, at: c(5, 10), body: `Vendor contracts. Legal reviews all contracts. Finance checks budget first. ${words(20, 'v')} ${words(10, 'fin')}` },
      { by: omar, at: c(5, 10, 20), body: `Vendor contracts. Legal reviews all contracts. Finance checks budget first; over 10k needs CFO. ${words(20, 'v')} ${words(18, 'fin')}` },
      { by: omar, at: c(5, 10, 40), message: 'Clarified the finance step', body: `Vendor contracts. Legal reviews all contracts. Finance checks budget first; over 10k needs CFO; POs are raised in Coupa. ${words(20, 'v')} ${words(26, 'fin')}` },
    ],
  });
  P('Maya adds a whole troubleshooting section to Kai\'s runbook (same team).', [{ kind: 'doc-care', helper: 'maya', helped: 'kai', tags: [] }], {
    id: '700204', title: 'Backup runbook', spaceKey: 'PLAT', creator: kai,
    versions: [
      { by: kai, at: c(40, 9), body: `Backup runbook. Run the nightly job. ${words(15, 'bk')}` },
      { by: maya, at: c(8, 15), message: 'Add troubleshooting for lock timeouts', body: `Backup runbook. Run the nightly job. Troubleshooting: if the job hits a lock timeout, point it at reports-ro.internal. ${words(15, 'bk')} ${words(35, 'ts')}` },
    ],
  });
  P('Page owned by someone other than the creator: Nadia owns it now; Luis improves it (new joiner helping, not helped).', [{ kind: 'doc-care', helper: 'luis', helped: 'nadia', tags: [] }], {
    id: '700205', title: 'Interview scorecard guide', spaceKey: 'PEOPLE', creator: maya, owner: nadia,
    versions: [
      { by: maya, at: c(90, 9), body: `Scorecards. Rate 1 to 4. ${words(20, 'sc')}` },
      { by: luis, at: c(3, 11), message: 'Updated with the 2026 competencies and examples', body: `Scorecards. Rate 1 to 4 against the 2026 competencies: ownership, clarity, collaboration. Examples per level below. ${words(20, 'sc')} ${words(30, 'ex')}` },
    ],
  });
  P('Theo corrects a legal error in the support macro page; medium edit with a fix message.', [{ kind: 'doc-care', helper: 'theo', helped: 'sofia', tags: ['cross-team'] }], {
    id: '700206', title: 'Support macros', spaceKey: 'SUP', creator: sofia,
    versions: [
      { by: sofia, at: c(20, 9), body: `Macros. Data deletion: we delete data within 90 days. ${words(25, 'mc')}` },
      { by: theo, at: c(4, 9), message: 'Fix GDPR deletion wording (30 days, not 90)', body: `Macros. Data deletion: we delete personal data within 30 days of a verified request, as GDPR requires. ${words(25, 'mc')} ${words(6, 'gd')}` },
    ],
  });

  // ───────────────────────── Cared for docs: traps ─────────────────────────
  P('TRAP: the owner rewrites their own page.', [], {
    id: '700301', title: 'Payroll calendar', spaceKey: 'FIN', creator: omar,
    versions: [
      { by: omar, at: c(30, 9), body: `Payroll calendar. ${words(20, 'pc')}` },
      { by: omar, at: c(2, 9), message: 'Updated for 2027', body: `Payroll calendar 2027. ${words(60, 'pc27')}` },
    ],
  }, true);
  P('TRAP: a two-word typo fix by a colleague.', [], {
    id: '700302', title: 'Leave policy', spaceKey: 'PEOPLE', creator: nadia,
    versions: [
      { by: nadia, at: c(30, 9), body: `Leave policy. Employees recieve 20 days. ${words(30, 'lp')}` },
      { by: kai, at: c(3, 9), message: 'typo', body: `Leave policy. Employees receive 20 days. ${words(30, 'lp')}` },
    ],
  }, true);
  P('TRAP: an automation reformats the whole page.', [], {
    id: '700303', title: 'Support rota', spaceKey: 'SUP', creator: sofia,
    versions: [
      { by: sofia, at: c(30, 9), body: `Support rota. ${words(30, 'rota')}` },
      { by: BOT, at: c(2, 1), message: 'Automated table refresh', body: `Support rota. ${words(60, 'rota2')}` },
    ],
  }, true);
  P('TRAP: a minor edit flag with a small change (adding a date).', [], {
    id: '700304', title: 'Office closure notice', spaceKey: 'PEOPLE', creator: nadia,
    versions: [
      { by: nadia, at: c(10, 9), body: `Office closed for the holidays. ${words(20, 'oc')}` },
      { by: luis, at: c(5, 9), minor: true, body: `Office closed for the holidays from 24 December to 2 January. ${words(20, 'oc')}` },
    ],
  }, true);
  P('TRAP: the creator (who is also the owner) adds meeting notes after a colleague\'s small edit.', [], {
    id: '700305', title: 'Platform weekly', spaceKey: 'PLAT', creator: maya,
    versions: [
      { by: maya, at: c(7, 9), body: `Platform weekly. ${words(10, 'pw')}` },
      { by: kai, at: c(7, 9, 30), body: `Platform weekly. Kai: on call. ${words(10, 'pw')}` },
      { by: maya, at: c(7, 11), message: 'Notes', body: `Platform weekly. Kai: on call. ${words(10, 'pw')} ${words(80, 'notes')}` },
    ],
  }, true);
  P('TRAP: a colleague adds only their own name to an attendee list (5 words).', [], {
    id: '700306', title: 'Offsite attendees', spaceKey: 'PEOPLE', creator: nadia,
    versions: [
      { by: nadia, at: c(9, 9), body: `Offsite attendees: Nadia, Omar, Sofia. ${words(10, 'oa')}` },
      { by: maya, at: c(8, 9), body: `Offsite attendees: Nadia, Omar, Sofia, Maya Cohen (Platform team). ${words(10, 'oa')}` },
    ],
  }, true);

  // ───────────────────────── Mixed / guard cases ─────────────────────────
  J('An unblocking comment that also answers the owner\'s question counts once, as an unblock.', [{ kind: 'unblock', helper: 'omar', helped: 'nadia', tags: ['cross-team'] }], {
    key: 'PEOPLE-110', summary: 'Relocation allowance payout', reporter: nadia, assignee: nadia, created: c(6, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(nadia, 5, 9), unblockStatus(nadia, 5, 13)],
    comments: [
      { by: nadia, at: c(5, 9, 5), text: 'Blocked: which cost centre should the relocation allowance be charged to?' },
      { by: omar, at: c(5, 11), text: 'Charge it to CC-4100 (People programs); the hiring team’s cost centre gets the recharge at quarter end automatically.' },
      { by: nadia, at: c(5, 13, 5), text: 'Thanks Omar, submitted.' },
    ],
  });
  J('Four genuine answers from the same person to the same asker on one day (the engine keeps at most three per pair per day, by design).', [
    { kind: 'answer', helper: 'sofia', helped: 'rina', tags: ['newcomer'] },
    { kind: 'answer', helper: 'sofia', helped: 'rina', tags: ['newcomer'] },
    { kind: 'answer', helper: 'sofia', helped: 'rina', tags: ['newcomer'] },
    { kind: 'answer', helper: 'sofia', helped: 'rina', tags: ['newcomer'] },
  ], {
    key: 'SUP-430', summary: 'First week questions', reporter: rina, assignee: rina, created: c(1, 1), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: rina, at: c(1, 2), text: 'Where do I find the macros list?' },
      { by: sofia, at: c(1, 2, 10), text: 'Top bar, Macros, then filter by your team; the starred ones are the most used.' },
      { by: rina, at: c(1, 3), text: 'Thanks! And how do I merge duplicate tickets?' },
      { by: sofia, at: c(1, 3, 10), text: 'Open the newer one, choose Merge from the menu and pick the older ticket as the target.' },
      { by: rina, at: c(1, 4), text: 'Thanks! What is the tag for billing issues?' },
      { by: sofia, at: c(1, 4, 10), text: 'Use billing-general unless it is a refund, then use billing-refund so it routes to the right queue.' },
      { by: rina, at: c(1, 5), text: 'Thanks! Who approves goodwill credits?' },
      { by: sofia, at: c(1, 5, 10), text: 'Team leads approve up to 50 euro, above that it goes to me with the ticket link.' },
      { by: rina, at: c(1, 6), text: 'Thank you so much Sofia!' },
    ],
  });
  J('Someone thanks a person who did not help (thanks to the wrong person is not credit for them); the actual helper is credited.', [{ kind: 'answer', helper: 'kai', helped: 'jun', tags: ['cross-team', 'newcomer'] }], {
    key: 'FIN-200', summary: 'ERP login loop', reporter: jun, assignee: jun, created: c(3, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: jun, at: c(3, 9), text: 'Why does the ERP keep sending me back to the login page?' },
      { by: kai, at: c(3, 10), text: `${m(jun)} your browser blocks third-party cookies for the ERP domain; allow erp.example.com in settings and it stops looping.` },
      { by: jun, at: c(3, 11), text: 'Fixed! Thanks Kai. And thanks Omar for pointing me to this ticket.' },
    ],
  });
  P('Confluence TRAP: page comment question, reply is just an emoji reaction-style comment.', [], {
    id: '700401', title: 'Expense policy', spaceKey: 'FIN', creator: omar,
    versions: [{ by: omar, at: c(30, 9), body: `Expense policy. ${words(20, 'ep')}` }],
    comments: [
      { id: 'q4', by: luis, at: c(3, 9), html: '<p>Can candidates expense their travel to onsite interviews?</p>' },
      { id: 'a4', parent: 'q4', by: jun, at: c(3, 10), html: '<p>👀 good one</p>' },
    ],
  }, true);
  P('Confluence: substantial edit by a non-owner AND an answered comment question on the same page.', [
    { kind: 'doc-care', helper: 'sofia', helped: 'omar', tags: ['cross-team'] },
    { kind: 'answer', helper: 'omar', helped: 'sofia', tags: ['cross-team'] },
  ], {
    id: '700402', title: 'Customer credit policy', spaceKey: 'FIN', creator: omar,
    versions: [
      { by: omar, at: c(30, 9), body: `Customer credits. ${words(20, 'cc')}` },
      { by: sofia, at: c(6, 9), message: 'Add the support approval tiers and examples', body: `Customer credits. Support leads approve up to 50 euro; above that Finance approves. ${words(20, 'cc')} ${words(30, 'tier')}` },
    ],
    comments: [
      { id: 'q5', by: sofia, at: c(6, 10), html: '<p>Do credits above 500 euro need a second approver in Finance?</p>' },
      { id: 'a5', parent: 'q5', by: omar, at: c(6, 12), html: '<p>Yes, above 500 the controller signs off as well; I added it to the page. Thanks for the tiers section.</p>' },
      { by: sofia, at: c(6, 13), html: '<p>Great, thanks Omar</p>' },
    ],
  });
  J('TRAP: reporter and assignee are the same and they converse with themselves.', [], {
    key: 'LEGAL-40', summary: 'Trademark renewal', reporter: theo, assignee: theo, created: c(5, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(theo, 4, 9), unblockStatus(theo, 4, 11)],
    comments: [
      { by: theo, at: c(4, 9, 5), text: 'Is the renewal deadline the 10th or the 12th?' },
      { by: theo, at: c(4, 10), text: 'Checked the registry, it is the 12th. Filed today.' },
    ],
  }, true);
  J('TRAP: a reassignment hand-off comment ("handing to Maya") just before the status moves.', [], {
    key: 'PLAT-120', summary: 'Rate limit for partner API', reporter: kai, assignee: kai, created: c(6, 8), status: ip, statusCategory: 'indeterminate',
    changes: [blockedStatus(kai, 5, 9), unblockStatus(kai, 5, 11)],
    comments: [{ by: nadia, at: c(5, 10), text: 'FYI I am out tomorrow, ping Omar for anything HR related.' }],
  }, true);
  J('Answer in a ticket where the asker is not the reporter; reply mentions the asker; thanks with 🙏 only.', [{ kind: 'answer', helper: 'theo', helped: 'rina', tags: ['cross-team', 'newcomer'] }], {
    key: 'SUP-440', summary: 'Customer wants contract copy', reporter: sofia, assignee: sofia, created: c(4, 8), status: ip, statusCategory: 'indeterminate',
    comments: [
      { by: rina, at: c(4, 9), text: 'Can we send a customer a copy of their signed contract by email?' },
      { by: theo, at: c(4, 11), text: `${m(rina)} yes, from the contracts portal only, never as an attachment from your inbox, so the access is logged.` },
      { by: rina, at: c(4, 12), text: '🙏' },
    ],
  });

  return [...cases];
}
