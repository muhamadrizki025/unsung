/**
 * Labelled SAMPLE dataset: 9 people on 4 teams (engineering, support and People Ops) over ~2 sprints, written as raw Jira / Confluence
 * REST payloads. It is run through the real normalizers + detectors, so sample mode exercises the
 * same code path as a live scan. Includes deliberate noise that must NOT be credited.
 */
import type { JiraIssue, Person } from '../engine';
import type { TicketClose } from '../engine/aggregate';
import { issue, m, makeClock, mentionHtml, page, resetSeq, type Persona, type RawPage } from './builders';

const id = (n: string): string => `712020:${n}`;

export const TEAMS = ['Payments', 'Platform', 'Customer Care', 'People Ops'] as const;

export const PERSONAS = {
  priya: { id: id('a3f1c9d2-priya'), displayName: 'Priya Raman', team: 'Payments', role: 'Senior engineer', joinedDaysAgo: 610 },
  diego: { id: id('b7e24f10-diego'), displayName: 'Diego Alvarez', team: 'Payments', role: 'Engineer', joinedDaysAgo: 420 },
  mei: { id: id('c90d3a77-mei'), displayName: 'Mei Tanaka', team: 'Payments', role: 'Engineer (new joiner)', joinedDaysAgo: 24 },
  ana: { id: id('d41b8e05-ana'), displayName: 'Ana Kovač', team: 'Platform', role: 'Site reliability engineer', joinedDaysAgo: 880 },
  tomas: { id: id('e5c27b9a-tomas'), displayName: 'Tomás Silva', team: 'Platform', role: 'Platform engineer', joinedDaysAgo: 300 },
  bayu: { id: id('f62a0d4c-bayu'), displayName: 'Bayu Pratama', team: 'Platform', role: 'Platform engineer', joinedDaysAgo: 190 },
  grace: { id: id('a7d93c61-grace'), displayName: 'Grace Okafor', team: 'Customer Care', role: 'Support lead', joinedDaysAgo: 720 },
  lena: { id: id('b8f05e32-lena'), displayName: 'Lena Fischer', team: 'Customer Care', role: 'Support specialist (new joiner)', joinedDaysAgo: 31 },
  sari: { id: id('c3a71f48-sari'), displayName: 'Sari Wulandari', team: 'People Ops', role: 'HR business partner', joinedDaysAgo: 950 },
} satisfies Record<string, Persona>;

export const BOT: Persona = { id: id('automation-bot'), displayName: 'Automation for Jira', team: '', role: 'bot', joinedDaysAgo: 2000, accountType: 'app' };

export interface SampleDataset {
  siteUrl: string;
  anchor: string;
  people: Person[];
  teams: Record<string, string>;
  roles: Record<string, string>;
  issues: JiraIssue[];
  pages: RawPage[];
  tickets: TicketClose[];
  statusCategories: Record<string, string>;
}

import { SAMPLE_SITE } from '../engine/sampleSite';
export { SAMPLE_SITE };

export function buildSampleDataset(anchor: Date = new Date()): SampleDataset {
  resetSeq();
  const c = makeClock(anchor);
  const { priya, diego, mei, ana, tomas, bayu, grace, lena, sari } = PERSONAS;
  const issues: JiraIssue[] = [];
  const pages: RawPage[] = [];

  // ───────────── Payments ─────────────
  issues.push(
    issue({
      key: 'PAY-212',
      summary: 'Refund webhook retries double-charge some merchants',
      reporter: grace,
      assignee: diego,
      created: c(9, 8),
      status: 'In Review',
      statusCategory: 'indeterminate',
      changes: [
        { by: diego, at: c(8, 10), field: 'status', from: 'To Do', to: 'In Progress' },
        { by: diego, at: c(7, 11), field: 'status', from: 'In Progress', to: 'Blocked' },
        { by: diego, at: c(6, 14, 20), field: 'status', from: 'Blocked', to: 'In Progress' },
        { by: diego, at: c(5, 16), field: 'status', from: 'In Progress', to: 'In Review' },
      ],
      comments: [
        { by: diego, at: c(7, 11, 5), text: 'Blocked: retries reuse a fresh idempotency key each attempt, so the gateway treats them as new charges. Not sure what key format the gateway expects for refunds. Anyone know?' },
        { by: ana, at: c(7, 15), text: `${m(diego)} checked the gateway side: it passes the Idempotency-Key header through untouched and keeps keys for 24h. So the fix has to be on our side, not Platform.` },
        { by: priya, at: c(6, 11, 10), text: 'The key needs the merchant prefix: `mrc_{merchantId}:{refundId}`. I pushed a helper to payments-common (PR #418). Call `buildRefundKey()` once before the first attempt and reuse it for every retry, and the gateway will dedupe them.' },
        { by: diego, at: c(6, 14, 30), text: `That worked, thanks ${m(priya)}! Retries are clean in staging now 🙏 And thanks ${m(ana)} for ruling out the gateway.` },
      ],
    }),
    issue({
      key: 'PAY-219',
      summary: 'Add 3DS2 challenge flow for EU cards',
      reporter: diego,
      assignee: mei,
      created: c(12, 9),
      status: 'In Progress',
      statusCategory: 'indeterminate',
      changes: [
        { by: mei, at: c(11, 10), field: 'status', from: 'To Do', to: 'In Progress' },
        { by: mei, at: c(4, 9, 30), field: 'Flagged', from: null, to: 'Impediment' },
        { by: mei, at: c(4, 13, 45), field: 'Flagged', from: 'Impediment', to: null },
      ],
      comments: [
        { by: mei, at: c(4, 9, 32), text: "I can't get the sandbox test cards to trigger a 3DS challenge. Every card is frictionless. Is there a setting I'm missing?" },
        { by: priya, at: c(4, 11, 50), text: `${m(mei)} the sandbox only challenges when \`challengeIndicator=04\` is sent AND you use card 4000 0027 6000 3184. I added both to the README of the 3ds-sandbox repo so the next person doesn't lose a morning on it.` },
        { by: mei, at: c(4, 13, 50), text: 'Thank you so much Priya!! It challenges now. Unflagging.' },
      ],
    }),
    issue({
      key: 'PAY-221',
      summary: 'Payout report shows UTC dates to merchants in Jakarta',
      reporter: grace,
      assignee: mei,
      created: c(10, 7),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(3, 16),
      comments: [
        { by: mei, at: c(9, 10), text: 'Where does the payout report get the merchant timezone from? I can only find a country code on the merchant record.' },
        { by: ana, at: c(9, 12, 15), text: `${m(mei)} the timezone lives in the merchant-settings service, not the merchant record. Use GET /settings/{merchantId} and read \`locale.tz\`. The report job already has a client for it in reports/clients.ts.` },
        { by: mei, at: c(9, 15), text: `Thanks ${m(ana)}, that was exactly it!` },
      ],
    }),
    issue({
      key: 'PAY-225',
      summary: 'Partial refunds fail for split-tender orders',
      reporter: lena,
      assignee: diego,
      created: c(6, 8),
      status: 'In Progress',
      statusCategory: 'indeterminate',
      comments: [
        { by: diego, at: c(5, 10), text: 'How should we allocate a partial refund across two tenders? Proportionally, or card first then wallet?' },
        { by: priya, at: c(5, 11, 30), text: `${m(diego)} finance's rule is gift card / wallet last: refund to the card first up to its captured amount, then the remainder to the wallet. It's in the Refund allocation rules page, section 2. I linked it on the epic too.` },
        { by: diego, at: c(5, 12), text: 'Perfect, thanks Priya. Implementing card-first.' },
      ],
    }),
    // Noise: Diego unblocks himself. Nobody else helped, so nothing is credited.
    issue({
      key: 'PAY-230',
      summary: 'Reconciliation job times out on month-end volume',
      reporter: diego,
      assignee: diego,
      created: c(8, 8),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(2, 15),
      changes: [
        { by: diego, at: c(7, 9), field: 'status', from: 'In Progress', to: 'Blocked' },
        { by: diego, at: c(6, 17), field: 'status', from: 'Blocked', to: 'In Progress' },
      ],
      comments: [
        { by: diego, at: c(7, 9, 5), text: 'Blocked until the read replica is resized.' },
        { by: diego, at: c(6, 16, 50), text: 'Replica resized, unblocking. Thanks in advance to whoever reviews the batch-size change.' },
      ],
    }),
    // Noise: short counter-question isn't an answer.
    issue({
      key: 'PAY-233',
      summary: 'Investigate flaky checkout e2e test',
      reporter: mei,
      assignee: mei,
      created: c(3, 9),
      status: 'To Do',
      statusCategory: 'new',
      comments: [
        { by: mei, at: c(3, 10), text: 'Does anyone know why checkout-e2e fails only on Mondays?' },
        { by: diego, at: c(3, 11), text: 'No idea, maybe ask Platform?' },
      ],
    }),
    // Older help (quarter view)
    issue({
      key: 'PAY-174',
      summary: 'Migrate card vault calls to the new tokenization API',
      reporter: priya,
      assignee: diego,
      created: c(52, 8),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(40, 12),
      changes: [
        { by: diego, at: c(48, 10), field: 'status', from: 'In Progress', to: 'Blocked' },
        { by: diego, at: c(47, 9), field: 'status', from: 'Blocked', to: 'In Progress' },
      ],
      comments: [
        { by: diego, at: c(48, 10, 5), text: 'The new tokenization API rejects our service token with 403. Blocked until I find out which scope is missing.' },
        { by: tomas, at: c(47, 7, 40), text: `${m(diego)} the service account needs the \`vault:tokenize\` scope; I added it in the IAM repo (change 2291) and redeployed the token broker. Should work after the 08:30 rollout.` },
        { by: diego, at: c(47, 9, 10), text: `Works now, thanks ${m(tomas)}!` },
      ],
    }),
  );

  // ───────────── Platform ─────────────
  issues.push(
    issue({
      key: 'PLAT-88',
      summary: 'Staging deploys fail during secrets rotation',
      reporter: tomas,
      assignee: tomas,
      created: c(11, 8),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(7, 10),
      changes: [
        { by: tomas, at: c(10, 9), field: 'Flagged', from: null, to: 'Impediment' },
        { by: tomas, at: c(10, 15, 10), field: 'Flagged', from: 'Impediment', to: null },
      ],
      comments: [
        { by: tomas, at: c(10, 9, 5), text: 'Flagging: every staging deploy during the rotation window fails with "secret not found". Blocks the whole release train.' },
        { by: BOT, at: c(10, 9, 6), text: 'This issue is flagged. The on-call engineer has been notified automatically.' },
        { by: priya, at: c(10, 11), text: 'We hit this in Payments last month: the rotation job starts before the vault-agent sidecar is ready. Add an init container that waits for /vault/secrets/.ready. Snippet: https://bitbucket.example/payments/deploy/src/main/init-wait.yaml' },
        { by: tomas, at: c(10, 15, 20), text: `Deploys green with the init container. Thank you ${m(priya)}, saved the release.` },
      ],
    }),
    issue({
      key: 'PLAT-90',
      summary: 'Grafana alerts missing for the new ledger service',
      reporter: ana,
      assignee: bayu,
      created: c(9, 7),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(5, 11),
      changes: [
        { by: bayu, at: c(8, 13), field: 'status', from: 'In Progress', to: 'Blocked' },
        { by: bayu, at: c(8, 17, 40), field: 'status', from: 'Blocked', to: 'In Progress' },
      ],
      comments: [
        { by: bayu, at: c(8, 13, 5), text: 'Alerts are defined but never fire. I think the ledger service metrics are not scraped at all?' },
        { by: tomas, at: c(8, 16), text: `${m(bayu)} the ledger namespace was missing the \`prometheus.io/scrape\` annotation. I opened PR #77 on the helm chart with the annotation and a recording rule for p95 latency.` },
        { by: bayu, at: c(8, 17, 45), text: `makasih ${m(tomas)} 🙏 metrics are flowing, alerts fire in staging.` },
      ],
    }),
    issue({
      key: 'PLAT-93',
      summary: 'Rate limiter returns 500 instead of 429',
      reporter: grace,
      assignee: bayu,
      created: c(6, 6),
      status: 'In Review',
      statusCategory: 'indeterminate',
      changes: [
        { by: bayu, at: c(5, 10), field: 'status', from: 'In Progress', to: 'Blocked' },
        { by: bayu, at: c(4, 9, 15), field: 'status', from: 'Blocked', to: 'In Progress' },
      ],
      comments: [
        { by: bayu, at: c(5, 10, 5), text: 'Blocked: the limiter throws inside the payments client wrapper and I cannot see where the 500 is coming from.' },
        { by: priya, at: c(4, 7, 30), text: `${m(bayu)} the payments client wraps every error as InternalError. Catch \`RateLimitedError\` before the wrapper (client.ts line 140) and map it to 429 with Retry-After. I paired with Diego on the same thing in PAY-198.` },
        { by: bayu, at: c(4, 9, 20), text: 'makasih Priya 🙏 now returns 429 with Retry-After.' },
      ],
    }),
    issue({
      key: 'PLAT-95',
      summary: 'Decide Postgres minor upgrade window',
      reporter: ana,
      assignee: ana,
      created: c(7, 8),
      status: 'In Progress',
      statusCategory: 'indeterminate',
      comments: [
        { by: ana, at: c(7, 9), text: 'Which services still pin pg-driver 8.x? Want to know before choosing the upgrade window.' },
        { by: tomas, at: c(7, 13), text: `${m(ana)} only three: ledger, payout-report and the legacy admin. I listed versions and owners in the dependency sheet and pinged the owners about a Thursday window.` },
        { by: ana, at: c(7, 14), text: `Great, thank you ${m(tomas)}. Thursday it is.` },
      ],
    }),
    issue({
      key: 'PLAT-97',
      summary: 'Cost spike on the analytics cluster',
      reporter: ana,
      assignee: ana,
      created: c(2, 8),
      status: 'In Progress',
      statusCategory: 'indeterminate',
      comments: [
        { by: ana, at: c(2, 9), text: 'Any idea why the analytics cluster doubled its spend this week? Nothing changed on our side.' },
        { by: priya, at: c(2, 10, 30), text: `${m(ana)} that's our new fraud model backfill. It runs a full scan of transactions every hour. I've already moved it to the nightly schedule; spend should drop tomorrow. Sorry for the surprise!` },
        { by: ana, at: c(2, 11), text: 'Ah, that explains it. Thanks Priya!' },
      ],
    }),
    // Noise: bot nags and the owner unflags it herself. No human helper.
    issue({
      key: 'PLAT-99',
      summary: 'Rotate TLS certs for internal gateway',
      reporter: bayu,
      assignee: bayu,
      created: c(5, 8),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(3, 9),
      changes: [
        { by: bayu, at: c(4, 8), field: 'Flagged', from: null, to: 'Impediment' },
        { by: bayu, at: c(3, 8), field: 'Flagged', from: 'Impediment', to: null },
      ],
      comments: [{ by: BOT, at: c(3, 7), text: 'Reminder: this issue has been flagged for 24 hours.' }],
    }),
  );

  // ───────────── Customer Care ─────────────
  issues.push(
    issue({
      key: 'SUP-41',
      summary: 'Customer refunds stuck in "pending" for more than 5 days',
      reporter: lena,
      assignee: grace,
      created: c(8, 7),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(6, 12),
      changes: [{ by: grace, at: c(8, 8), field: 'Link', from: null, to: 'This issue is blocked by PAY-212' }, { by: grace, at: c(7, 9, 30), field: 'Link', from: 'This issue is blocked by PAY-212', to: null }],
      comments: [
        { by: grace, at: c(8, 8, 5), text: 'Blocked on the double-charge bug. Customers are asking daily; I need something to tell them.' },
        { by: priya, at: c(7, 8), text: `${m(grace)} while PAY-212 is in progress, finance can release stuck refunds manually. I ran the reconciliation script for the 14 affected customers this morning; they will see the refund in 1–2 days. Here is a customer-safe wording you can paste.` },
        { by: grace, at: c(7, 9, 40), text: 'Thank you Priya, sent the workaround to all 14 customers. Unlinking for now.' },
      ],
    }),
    issue({
      key: 'SUP-44',
      summary: 'Macro for chargeback disputes',
      reporter: lena,
      assignee: lena,
      created: c(13, 9),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(9, 15),
      comments: [
        { by: lena, at: c(12, 10), text: 'How long do we have to respond to a chargeback dispute? The old macro says 7 days but the bank email says 10?' },
        { by: grace, at: c(12, 11, 20), text: `${m(lena)} it depends on the card network: Visa is 10 days from notification, Mastercard is 45 but we aim for 7 to be safe. I've added a table to the Chargeback playbook page and updated the macro.` },
        { by: lena, at: c(12, 12), text: `That's so helpful, thank you ${m(grace)}!` },
      ],
    }),
    issue({
      key: 'SUP-47',
      summary: 'Explain partial captures to customers',
      reporter: lena,
      assignee: lena,
      created: c(5, 9),
      status: 'In Progress',
      statusCategory: 'indeterminate',
      comments: [
        { by: lena, at: c(5, 10), text: 'How do I tell if a refund was partially captured? The admin panel shows two different amounts and I don\'t want to give the customer the wrong one.' },
        { by: priya, at: c(5, 13), text: `${m(lena)} the top number is the authorized amount, the second is captured. If captured < authorized, the difference was never charged, so it isn't refunded either. I added tooltips to the admin panel so it's labelled from next week.` },
        { by: lena, at: c(5, 14), text: 'Thank you Priya, that makes total sense now!' },
      ],
    }),
    // Noise: "thanks in advance" with no answer.
    issue({
      key: 'SUP-50',
      summary: 'Monthly chargeback export',
      reporter: lena,
      assignee: lena,
      created: c(1, 8),
      status: 'To Do',
      statusCategory: 'new',
      comments: [{ by: lena, at: c(1, 9), text: 'Does anyone know how to export the chargeback report as CSV? Thanks in advance!' }],
    }),
    issue({
      key: 'SUP-38',
      summary: 'Onboarding: shadow escalations queue',
      reporter: grace,
      assignee: lena,
      created: c(28, 9),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(20, 12),
      comments: [
        { by: lena, at: c(27, 10), text: 'Which queue do refund escalations go to when the merchant is in Germany? There are two DE queues.' },
        { by: grace, at: c(27, 10, 40), text: `${m(lena)} DE-Payments for anything with money movement, DE-General for everything else. I added you to both and pinned the routing doc in the channel.` },
        { by: lena, at: c(27, 11), text: 'Got it, thank you Grace!' },
      ],
    }),
  );

  // ───────────── People Ops ─────────────
  issues.push(
    issue({
      key: 'PEOPLE-31',
      summary: 'Benefits enrolment rejects new joiners before Friday cut-off',
      reporter: sari,
      assignee: sari,
      created: c(11, 8),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(8, 15),
      changes: [
        { by: sari, at: c(10, 9), field: 'Flagged', from: null, to: 'Impediment' },
        { by: sari, at: c(9, 11), field: 'Flagged', from: 'Impediment', to: null },
      ],
      comments: [
        { by: sari, at: c(10, 9, 5), text: 'Flagged: the benefits portal rejects the enrolment for Mei and Lena because their start dates look like they are in the future. Enrolment closes on Friday and they lose cover for a month if we miss it.' },
        { by: bayu, at: c(9, 9), text: `${m(sari)} the HR sync sends start dates as UTC midnight, so anyone who starts on a Monday in Jakarta shows up as Sunday. I patched the sync to send local dates and re-ran it for this month's joiners; both records validate now.` },
        { by: sari, at: c(9, 11, 10), text: `Both are enrolled before the cut-off. Terima kasih ${m(bayu)} 🙏` },
      ],
    }),
    issue({
      key: 'PEOPLE-34',
      summary: 'Candidate comms during the checkout outage',
      reporter: sari,
      assignee: sari,
      created: c(4, 8),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(3, 16),
      comments: [
        { by: sari, at: c(4, 9), text: 'How should we word the notice to candidates whose onsite interviews tomorrow depend on the payments demo? I do not want to overpromise.' },
        { by: grace, at: c(4, 10, 30), text: `${m(sari)} use our customer incident template minus the status page link: say what is affected, that the panel still goes ahead, and when they will hear from you next. I put a candidate version in the shared macros folder.` },
        { by: sari, at: c(4, 11), text: 'Used it word for word, thanks Grace!' },
      ],
    }),
  );
  issues.push(
    issue({
      key: 'SUP-53',
      summary: 'First-month leave question',
      reporter: lena,
      assignee: lena,
      created: c(6, 9),
      status: 'Done',
      statusCategory: 'done',
      resolved: c(6, 13),
      comments: [
        { by: lena, at: c(6, 10), text: 'Can I take a half day of leave in my first month, or do I have to wait until probation ends?' },
        { by: sari, at: c(6, 11), text: `${m(lena)} yes: leave accrues from day one and half days are fine. Book it in the HR portal under Annual leave with Grace as approver; probation does not block leave.` },
        { by: lena, at: c(6, 12), text: 'Perfect, thanks Sari!' },
      ],
    }),
  );

  // ───────────── Confluence ─────────────
  const runbookV1 = `<h2>Rollback</h2><p>To roll back a payments deploy, run the Jenkins job payments-rollback with the previous build number.</p><p>Then post in #payments-oncall.</p><h2>Escalation</h2><p>Page the Payments secondary if the error rate stays above 2% for 10 minutes.</p>`;
  const runbookV2 = `<h2>Rollback</h2><p>Payments deploys moved to Argo CD in October. To roll back, open the payments-api application in Argo CD, choose History and rollback, and pick the last healthy revision.</p><p>Do not use the old Jenkins payments-rollback job: it no longer has deploy rights and fails silently.</p><p>Confirm the rollout with kubectl argo rollouts status payments-api and watch the refund error rate dashboard for five minutes.</p><p>Then post in #payments-oncall.</p><h2>Escalation</h2><p>Page the Payments secondary if the error rate stays above 2% for 10 minutes.</p>`;
  pages.push(
    page({
      id: '983041',
      title: 'Payments on-call runbook',
      spaceKey: 'ENG',
      creator: diego,
      versions: [
        { by: diego, at: c(70, 10), body: runbookV1 },
        { by: priya, at: c(3, 14), message: 'Fix outdated rollback steps (we moved to Argo CD)', body: runbookV2 },
      ],
      comments: [{ by: diego, at: c(3, 16), html: `<p>Thanks ${mentionHtml(priya)}! I would have followed the Jenkins steps at 3am.</p>` }],
    }),
  );
  const faqV1 = `<h2>Refund timelines</h2><p>Refunds take 5-10 business days.</p>`;
  const faqV2 = `<h2>Refund timelines</h2><p>Card refunds take 5-10 business days to reach the customer after we issue them. Wallet refunds are instant.</p><h2>Refund vs chargeback</h2><p>A refund is something we start. A chargeback is started by the customer's bank and has a deadline we must answer by. Never tell a customer to open a chargeback to speed up a refund, because it freezes the refund until the dispute closes.</p><p>If a refund is pending for more than 5 days, check SUP-41 for the manual release process.</p>`;
  pages.push(
    page({
      id: '983127',
      title: 'Refund policy FAQ for agents',
      spaceKey: 'CX',
      creator: grace,
      versions: [
        { by: grace, at: c(90, 9), body: faqV1 },
        { by: priya, at: c(6, 10), message: 'Clarify refund vs chargeback', body: faqV2 },
        { by: priya, at: c(6, 10, 25), message: '', body: faqV2.replace('instant.', 'instant (usually within a minute).') },
      ],
    }),
  );
  const devV1 = `<h2>Local setup</h2><p>Run docker-compose up in the repo root. Use Node 16.</p>`;
  const devV2 = `<h2>Local setup</h2><p>Install Node 22 with the version in .nvmrc. Run docker compose up -d postgres redis from the repo root, then npm run dev. The old docker-compose file with the mock ledger was removed; the dev server now starts the ledger stub itself.</p><p>If ports 5432 or 6379 are taken, copy .env.example to .env and change POSTGRES_PORT and REDIS_PORT.</p>`;
  pages.push(
    page({
      id: '983200',
      title: 'Local development setup',
      spaceKey: 'ENG',
      creator: ana,
      versions: [
        { by: ana, at: c(200, 9), body: devV1 },
        { by: bayu, at: c(11, 15), message: 'Update outdated setup steps (Node 22, compose v2)', body: devV2 },
      ],
      comments: [{ by: mei, at: c(10, 9), html: `<p>Followed this on my first day and it worked first time. Thanks ${mentionHtml(bayu)}!</p>` }],
    }),
  );
  const cbV1 = `<h2>Chargeback macro</h2><p>Use the dispute macro. Respond within 7 days.</p>`;
  const cbV2 = `<h2>Chargeback macro</h2><p>Use the dispute macro and attach the order timeline export.</p><h2>Deadlines by network</h2><p>Visa: 10 days from notification. Mastercard: 45 days, but we answer within 7 to keep a buffer. Amex: 20 days.</p><p>Escalate to Grace if the evidence pack is missing the delivery proof.</p>`;
  pages.push(
    page({
      id: '983305',
      title: 'Chargeback playbook',
      spaceKey: 'CX',
      creator: lena,
      versions: [
        { by: lena, at: c(20, 9), body: cbV1 },
        { by: grace, at: c(12, 11, 30), message: 'Add deadlines per card network', body: cbV2 },
        // Noise: Lena's own typo fix on her own page.
        { by: lena, at: c(11, 9), message: 'typo', body: cbV2.replace('buffer', 'safety buffer'), minor: true },
      ],
    }),
  );
  const onbV1 = `<h2>New service checklist</h2><p>Create a repo. Add a Jenkinsfile.</p>`;
  const onbV2 = `<h2>New service checklist</h2><p>Create the repo from the service template so it ships with health checks and structured logging. Register the service in the catalog with an owner team and on-call rotation.</p><p>Add the prometheus.io/scrape annotation to the namespace, or your alerts will never fire. Ask Platform for a dashboard review before go-live.</p>`;
  pages.push(
    page({
      id: '983411',
      title: 'Service onboarding checklist',
      spaceKey: 'ENG',
      creator: tomas,
      versions: [
        { by: tomas, at: c(150, 9), body: onbV1 },
        { by: ana, at: c(8, 10), message: 'Add metrics scrape step after PLAT-90', body: onbV2 },
      ],
      comments: [
        { id: '77001', by: mei, at: c(8, 12), html: '<p>Is the service template the payments one or the generic one?</p>' },
        { id: '77002', parent: '77001', by: ana, at: c(8, 13), html: `<p>${mentionHtml(mei)} the generic one in platform/templates. The payments template adds PCI logging and is only for card data services.</p>` },
        { id: '77003', parent: '77001', by: mei, at: c(8, 14), html: '<p>Thanks Ana, that cleared it up.</p>' },
      ],
    }),
  );

  // ───────────── Ticket throughput (closed issues per person) ─────────────
  // Priya closes few tickets this sprint (3). Most of her time went to other people's work.
  const closes: Record<string, number[]> = {
    [priya.id]: [2, 6, 11, 18, 25, 33, 47, 61, 75],
    [diego.id]: [1, 2, 3, 4, 6, 8, 9, 10, 12, 16, 19, 22, 28, 35, 44, 58, 70],
    [mei.id]: [3, 7, 10, 13, 18],
    [ana.id]: [1, 4, 6, 9, 12, 13, 21, 30, 41, 55],
    [tomas.id]: [1, 2, 5, 7, 8, 11, 12, 15, 23, 39, 50, 66],
    [bayu.id]: [2, 3, 5, 6, 9, 10, 13, 17, 26, 48],
    [grace.id]: [1, 3, 6, 8, 11, 14, 20, 31, 52],
    [lena.id]: [1, 2, 4, 5, 7, 9, 12, 13, 19],
    [sari.id]: [3, 8, 9, 16, 27, 40, 64],
  };
  const tickets: TicketClose[] = [];
  const prefix: Record<string, string> = { Payments: 'PAY', Platform: 'PLAT', 'Customer Care': 'SUP', 'People Ops': 'PEOPLE' };
  let n = 100;
  for (const p of Object.values(PERSONAS)) {
    for (const d of closes[p.id]) tickets.push({ accountId: p.id, issueKey: `${prefix[p.team]}-${n++}`, resolvedAt: new Date(c(d, 15)).toISOString() });
  }

  const people: Person[] = Object.values(PERSONAS).map((p) => ({
    accountId: p.id,
    displayName: p.displayName,
    accountType: 'atlassian',
    firstSeenAt: new Date(c(p.joinedDaysAgo, 9)).toISOString(),
  }));
  people.push({ accountId: BOT.id, displayName: BOT.displayName, accountType: 'app' });

  return {
    siteUrl: SAMPLE_SITE,
    anchor: anchor.toISOString(),
    people,
    teams: Object.fromEntries(Object.values(PERSONAS).map((p) => [p.id, p.team])),
    roles: Object.fromEntries(Object.values(PERSONAS).map((p) => [p.id, p.role])),
    issues,
    pages,
    tickets,
    statusCategories: { 'to do': 'new', 'in progress': 'indeterminate', blocked: 'indeterminate', 'in review': 'indeterminate', done: 'done' },
  };
}
