/**
 * Seeded synthetic thread generator for the scale eval (`npm run eval`).
 *
 * Why it exists: the 63 hand cases in ./cases.ts are small and one detector rule was fixed after
 * reading them, so their numbers are in-sample. This generator writes several hundred Jira issues
 * and Confluence pages from scenario templates, with a THIRD cast (not the sample data's, not the
 * hand set's), and labels each thread by construction: the scenario says who helped whom before
 * any detector runs.
 *
 * Two splits share the scenario templates but draw their wording from DISJOINT phrase pools:
 * - `dev`      — the split I read errors from and fixed detector bugs against.
 * - `heldout`  — reported, never used to change a rule. Different seed, different questions,
 *                answers, thanks phrases (incl. Indonesian / Javanese / Sundanese ones),
 *                pings, deferrals and social chatter.
 * Honest limit: one person wrote both pools, so the held-out split guards against fitting the
 * specific errors seen, not against the author's sense of how people write.
 *
 * Tags are labelled from their definitions: cross-team = different teams in the cast;
 * newcomer = the helped person joined ≤ 90 days before the help.
 */
import { issue, m, makeClock, mentionHtml, page, resetSeq, type CommentSpec, type ChangeSpec, type Persona } from '../src/sample/builders';
import type { SignalKind, SignalTag } from '../src/engine';
import type { EvalCase, Expected } from './cases';
import type { Cast } from './evaluate';

export type Split = 'dev' | 'heldout' | 'heldoutB';
export const SYNTH_ANCHOR = new Date('2026-12-01T09:00:00Z');
const DAY = 86_400_000;
const sid = (n: string): string => `557058:synth-${n}`;

export const SYNTH_PEOPLE = {
  ayu: { id: sid('ayu'), displayName: 'Ayu Lestari', team: 'People Ops', role: 'HR business partner', joinedDaysAgo: 1100 },
  dimas: { id: sid('dimas'), displayName: 'Dimas Pratama', team: 'People Ops', role: 'Recruiter (new joiner)', joinedDaysAgo: 85 },
  grace: { id: sid('grace'), displayName: 'Grace Okafor', team: 'Support', role: 'Support lead', joinedDaysAgo: 800 },
  budi: { id: sid('budi'), displayName: 'Budi Santoso', team: 'Support', role: 'Support agent (new joiner)', joinedDaysAgo: 82 },
  elena: { id: sid('elena'), displayName: 'Elena Petrova', team: 'Finance', role: 'Controller', joinedDaysAgo: 1500 },
  farid: { id: sid('farid'), displayName: 'Farid Hakim', team: 'Finance', role: 'AP specialist', joinedDaysAgo: 400 },
  hana: { id: sid('hana'), displayName: 'Hana Suzuki', team: 'IT', role: 'IT admin', joinedDaysAgo: 900 },
  tomi: { id: sid('tomi'), displayName: 'Tomi Saputra', team: 'IT', role: 'Helpdesk engineer', joinedDaysAgo: 130 },
  ivan: { id: sid('ivan'), displayName: 'Ivan Morales', team: 'Sales', role: 'Account executive', joinedDaysAgo: 300 },
  nia: { id: sid('nia'), displayName: 'Nia Kurniawati', team: 'Sales', role: 'SDR (new joiner)', joinedDaysAgo: 84 },
  lucia: { id: sid('lucia'), displayName: 'Lucia Bianchi', team: 'Marketing', role: 'Marketing ops', joinedDaysAgo: 700 },
  marco: { id: sid('marco'), displayName: 'Marco Rossi', team: 'Legal', role: 'Counsel', joinedDaysAgo: 1300 },
} satisfies Record<string, Persona>;
export const SYNTH_BOT: Persona = { id: sid('bot'), displayName: 'Service Desk Bot', team: '', role: 'bot', joinedDaysAgo: 3000, accountType: 'app' };
export const SYNTH_CAST: Cast = { people: SYNTH_PEOPLE, bot: SYNTH_BOT, anchor: SYNTH_ANCHOR };
type Slug = keyof typeof SYNTH_PEOPLE;
const SLUGS = Object.keys(SYNTH_PEOPLE) as Slug[];
const PROJECT: Record<string, string> = { 'People Ops': 'PEOPLE', Support: 'SUP', Finance: 'FIN', IT: 'IT', Sales: 'SALES', Marketing: 'MKT', Legal: 'LEGAL' };

// ───────────────────────── seeded randomness ─────────────────────────
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ───────────────────────── phrase pools (disjoint per split) ─────────────────────────
interface Topic {
  summary: string;
  /** A real question. */
  q: string;
  /** A complete, substantive answer. */
  a: string;
  /** A short but complete answer (link or one-liner). */
  short: string;
  /** The owner's "I'm blocked" note. */
  ctx: string;
  /** The comment that actually unblocks it. */
  fix: string;
}
type Pools = {
  topics: Topic[];
  ackNamed: string[];
  ackPlain: string[];
  pings: string[];
  socialQ: string[];
  socialA: string[];
  socialClose: string[];
  nonAnswer: string[];
  nonAnswerClose: string[];
  defer: string[];
  deferClose: string[];
  counterQ: string[];
  counterFollow: string[];
  tia: string[];
  selfAnswer: string[];
  glad: string[];
  meToo: string[];
  vendorFixed: string[];
  ownFix: string[];
  docs: { title: string; base: string; added: string; message: string }[];
};

const DEV: Pools = {
  topics: [
    { summary: 'Payslip shows the wrong tax bracket', q: 'Why does my November payslip use the old tax bracket?', a: 'The payroll system only picks up the new bracket after HR approves the change form; I approved yours this morning, so the December run will correct it and refund the difference.', short: 'It updates on the next run, see https://wiki.example.com/payroll-faq', ctx: 'Blocked: payroll will not re-run the slip until someone confirms the bracket.', fix: 'Approved the bracket change in the HR portal and asked payroll for an off-cycle correction; they confirmed it goes out on Thursday.' },
    { summary: 'Customer locked out after SSO switch', q: 'How do I unlock a customer account that is stuck after the SSO migration?', a: 'Open the admin console, find the user, choose Reset identity provider and send them the magic link; the old password login is disabled for SSO domains, which is why they loop.', short: 'Use Reset identity provider in the admin console, then resend the link.', ctx: 'Blocked: the customer cannot log in and I do not have admin rights for identity resets.', fix: 'Reset the identity provider for that account and re-sent the magic link; the customer confirmed on chat that they are back in.' },
    { summary: 'Vendor invoice stuck in approval', q: 'Who can approve a vendor invoice above 25k while Elena is on leave?', a: 'Above 25k the delegate is the finance director; I added you as a submitter on the delegation rule so the invoice now routes to him automatically, no need to resubmit.', short: 'The finance director is the delegate above 25k this month.', ctx: 'Blocked: the invoice is sitting in approval and the vendor threatens a late fee.', fix: 'Added the finance director as delegate on the approval rule and pushed the invoice through; it is approved and scheduled for Friday payment.' },
    { summary: 'Laptop for new hire not enrolling', q: 'What do I do when a new laptop says awaiting configuration for hours?', a: 'That means the serial number was never added to the enrolment group; send me the serial or add it under Devices, Import, then reboot the laptop once and it picks up the profile.', short: 'Add the serial under Devices, Import and reboot it once.', ctx: 'Blocked: Monday starter laptop stuck on awaiting configuration.', fix: 'The serial was missing from the enrolment group; I added it and re-pushed the profile, a single reboot should finish the setup.' },
    { summary: 'Discount above 20 percent for a renewal', q: 'Can I offer a 25 percent discount on a renewal without deal desk approval?', a: 'No, anything above 20 percent needs deal desk; but for renewals under 50k you can use the fast lane form, which is usually approved within two hours.', short: 'Not without deal desk, use the renewal fast lane form.', ctx: 'Blocked: the customer wants a signed quote today and the discount is above my limit.', fix: 'Approved the 25 percent renewal discount in deal desk with a one-year term condition; you can send the quote now.' },
    { summary: 'Campaign emails landing in spam', q: 'Why are our campaign emails landing in spam for Gmail users?', a: 'The new sending domain has no DMARC record yet, so Gmail treats it as unauthenticated; I added DMARC with p=none and DKIM keys, give it a few hours to propagate.', short: 'Missing DMARC on the new domain, see https://wiki.example.com/email-auth', ctx: 'Blocked: the launch email cannot go out while Gmail puts it in spam.', fix: 'Published the DMARC record and rotated the DKIM key for the new sending domain; a seed test now lands in the Gmail inbox.' },
    { summary: 'NDA template for a contractor', q: 'Which NDA template should I use for a freelance designer?', a: 'Use the mutual NDA v4 from the legal templates page, not the employee one; fill in the project scope in clause 2 and send it through the e-sign tool so it is filed automatically.', short: 'Mutual NDA v4 from the legal templates page.', ctx: 'Blocked: cannot brief the designer until an NDA is signed.', fix: 'Reviewed the scope, sent the mutual NDA v4 through e-sign and it came back signed an hour ago; you can share the brief now.' },
    { summary: 'Kapan payroll bulan ini cair', q: 'Kapan gaji bulan ini cair? Tanggal 25 jatuh di hari Minggu.', a: 'Kalau tanggal 25 jatuh di akhir pekan, gaji dibayar hari kerja sebelumnya, jadi Jumat tanggal 23; jadwal lengkapnya ada di halaman kalender payroll.', short: 'Jumat tanggal 23, cek kalender payroll di wiki.', ctx: 'Diblokir: belum bisa kirim pengumuman ke karyawan sebelum tanggal pasti.', fix: 'Sudah saya konfirmasi ke bank, transfer gaji dijadwalkan Jumat tanggal 23 jam 10 pagi, pengumuman bisa dikirim sekarang.' },
    { summary: 'Gimana cara reset token VPN', q: 'Gimana cara reset token VPN kalau HP lama hilang?', a: 'Buka portal IT, pilih Perangkat, hapus token lama, lalu daftar ulang pakai aplikasi authenticator di HP baru; kalau tidak bisa login portal, minta kode sementara ke helpdesk.', short: 'Hapus token lama di portal IT lalu daftar ulang di HP baru.', ctx: 'Diblokir: tidak bisa akses VPN sama sekali sejak HP hilang.', fix: 'Token lama sudah saya hapus dan saya kirim kode sementara lewat email, silakan daftar ulang authenticator di HP baru.' },
    { summary: 'Apakah lembur dihitung saat WFH', q: 'Apakah lembur saat WFH tetap dihitung untuk tim support?', a: 'Tetap dihitung asal ada persetujuan atasan di sistem absensi sebelum lembur dimulai; untuk shift malam tambahannya 1,5 kali sesuai kebijakan yang berlaku.', short: 'Dihitung, asal disetujui atasan di sistem absensi dulu.', ctx: 'Diblokir: rekap lembur tim belum bisa dikirim ke payroll.', fix: 'Sudah saya cek kebijakannya dan saya setujui semua lembur WFH tim di sistem absensi, rekapnya bisa dikirim ke payroll.' },
  ],
  ackNamed: ['Thanks {h}!', 'Thank you {h}, that worked.', 'Cheers {h}, sorted.', 'Much appreciated {h}.', 'Gracias {h}!', 'Makasih banyak {h}!', 'Terima kasih {h}, sudah beres.', 'Suwun {h}!', 'Nuhun pisan {h}'],
  ackPlain: ['Thanks, that worked!', 'Perfect, that fixed it.', 'Works now 🙏', 'Mantap, berhasil!', 'Great, thank you!'],
  pings: ['Any ETA on this?', '+1, same here.', 'Following.', 'Is there an update?', 'Ada update?'],
  socialQ: ['How was your weekend?', 'Anyone up for lunch at 12?', 'Did you watch the match last night?'],
  socialA: ['Great, we went hiking near Bandung and the weather was perfect the whole day.', 'Count me in, I will grab a table at the usual place downstairs.', 'Yes, what a finish, I still cannot believe that last minute goal.'],
  socialClose: ['Nice, thanks for sharing!', 'Haha cheers 😄', 'See you there, thanks!'],
  nonAnswer: ['No idea, sorry, maybe ask Legal about that one.', 'Not sure, I have never dealt with that before, sorry.', 'Gak tau juga, coba tanya tim Finance.'],
  nonAnswerClose: ['Ok, thanks anyway.', 'Ok will do, thanks.', 'Oke, makasih.'],
  defer: ['Good question, I will check with the vendor and get back to you next week.', 'Let me look into it tomorrow and come back to you with the details.', 'Nanti saya cek dulu ke tim payroll, besok saya kabari ya.'],
  deferClose: ['Thanks!', 'Thank you, appreciate it.', 'Siap, makasih.'],
  counterQ: ['Which country is the employee in?', 'Is this for the EU entity or the US one?', 'Apakah ini untuk karyawan kontrak?'],
  counterFollow: ['Indonesia, Jakarta office.', 'The EU entity.', 'Iya, kontrak.'],
  tia: [' Thanks in advance!', ' TIA', ' Thanks in advance 🙂'],
  selfAnswer: ['Never mind, found it myself: the answer was in the policy page under exceptions.', 'Ah sorry, solved it, I was looking at the wrong environment all along.', 'Udah ketemu sendiri, ternyata ada di halaman kebijakan bagian pengecualian.'],
  glad: ['Nice, glad you found it.', 'Great, good to hear that.', 'Sip, syukurlah ketemu.'],
  meToo: ['I am also blocked by this, our export job has been failing since Monday and my team cannot ship either.', 'Same problem on our side, the whole sales team cannot log in to the CRM since this morning.'],
  vendorFixed: ['The vendor fixed it on their side, closing the blocker.', 'Provider confirmed an outage on their end, resolved now.'],
  ownFix: ['Found it myself: the approval rule had my old manager as approver, updated it and it went through.', 'Sorted it out on my own, the config flag was off in the staging tenant, turned it on.'],
  docs: [
    { title: 'Leave policy 2027', base: 'Leave policy. Employees receive 18 days of annual leave. Carry over is not allowed.', added: 'Carry over of up to 5 days is allowed until 31 March, approved by your manager in the HR portal.', message: 'Updated outdated carry over rules' },
    { title: 'Refund FAQ', base: 'Refund FAQ. Card refunds take 3 days.', added: 'Card refunds take 5 to 10 business days and Amex up to 14 days; the refund date is in order history.', message: 'Fix refund timings' },
    { title: 'Expense policy', base: 'Expense policy. Meals up to 20 euro per day.', added: 'Client dinners up to 60 euro per person need the receipt and the attendee list attached in the expense tool.', message: 'Add client dinner rules' },
    { title: 'Laptop request guide', base: 'Laptop requests. Use the IT form.', added: 'New joiners get a laptop on day one if the request is in five working days before the start date; otherwise a loaner.', message: '' },
    { title: 'Panduan onboarding karyawan', base: 'Panduan onboarding. Hari pertama ambil laptop.', added: 'Hari pertama ambil laptop di meja IT lantai 3, lalu aktifkan akun SSO dan passkey sebelum jam 10 pagi.', message: 'Perbaiki langkah SSO yang sudah usang' },
  ],
};

const HELDOUT: Pools = {
  topics: [
    { summary: 'Benefits enrolment window closed early', q: 'Why did the benefits enrolment window close before the 30th?', a: 'The provider moved the cut-off to the 25th this year because of the new plan year; I reopened enrolment for your team until Friday and sent the link to everyone who missed it.', short: 'The provider moved the cut-off, see https://wiki.example.com/benefits-2027', ctx: 'Blocked: three new joiners could not enrol before the window closed.', fix: 'Reopened the enrolment window for those three people until Friday and emailed them the link; the provider confirmed it on their side.' },
    { summary: 'Chat widget missing on the help centre', q: 'Where did the chat widget go on the help centre for logged-in customers?', a: 'The last theme update dropped the widget snippet from the logged-in template; I put it back in the footer partial and published the theme, it shows again after a hard refresh.', short: 'It was dropped from the logged-in template, I re-added the snippet.', ctx: 'Blocked: customers cannot reach live chat and the queue is growing.', fix: 'Restored the chat widget snippet in the logged-in footer template and republished the theme; tested with a customer account and it loads.' },
    { summary: 'Corporate card limit for a conference', q: 'How do I raise my corporate card limit for a conference booking?', a: 'Raise a limit change in the card portal with the event and amount; for anything under 10k it is auto-approved for managers, and I bumped yours to 8k for this month already.', short: 'Limit change in the card portal, auto-approved under 10k.', ctx: 'Blocked: the conference booking fails because my card limit is too low.', fix: 'Raised the corporate card limit to 8k for this month in the card portal; the booking should go through now.' },
    { summary: 'Shared mailbox not visible in Outlook', q: 'Is there a way to get the shared support mailbox to show up in Outlook?', a: 'You were missing the full access permission on the mailbox; I added it, and Outlook picks it up automatically within an hour, or you can add it under Account settings, Open another mailbox.', short: 'Add it under Account settings, Open another mailbox, after access is granted.', ctx: 'Blocked: I cannot answer the shared support inbox at all.', fix: 'Granted full access on the shared support mailbox and forced a sync; restart Outlook and it appears in the folder list.' },
    { summary: 'Quote template shows old pricing', q: 'Does anyone know why the quote template still shows last year\'s price list?', a: 'The CPQ price book is pinned per opportunity; switch the opportunity to the 2027 price book in the pricing tab and regenerate the quote, the template itself is fine.', short: 'Switch the opportunity to the 2027 price book and regenerate.', ctx: 'Blocked: I cannot send the proposal with wrong prices.', fix: 'Switched your opportunity to the 2027 price book and regenerated the quote; the PDF now shows the new list prices.' },
    { summary: 'Webinar registrations not syncing to CRM', q: 'Has anyone seen webinar registrations stop syncing to the CRM?', a: 'The integration token expired on the 1st; I re-authorised it with the marketing service account and re-ran the sync for the last two weeks, all 412 registrations are in now.', short: 'The integration token expired, re-authorise it in the connector settings.', ctx: 'Blocked: sales has no leads from last week\'s webinar.', fix: 'Re-authorised the webinar connector with the service account and backfilled the last two weeks; 412 registrations are now in the CRM.' },
    { summary: 'Data processing addendum for a client', q: 'Should we sign the client\'s own DPA or send ours?', a: 'Send ours first; we only accept a client DPA after legal review, and our version already covers the standard contractual clauses, so most clients sign it as is.', short: 'Send ours first, client DPAs need legal review.', ctx: 'Blocked: the client will not start the pilot without a signed DPA.', fix: 'Reviewed the client\'s DPA, marked up two clauses and agreed them with their counsel on a call; it is signed now, the pilot can start.' },
    { summary: 'Berapa limit reimburse kacamata', q: 'Berapa limit reimburse kacamata untuk karyawan tetap?', a: 'Limitnya 1,5 juta per tahun untuk lensa dan 1 juta untuk frame setiap dua tahun; ajukan lewat portal benefit dengan foto resep dokter dan kuitansi.', short: 'Lensa 1,5 juta per tahun, frame 1 juta per dua tahun.', ctx: 'Diblokir: klaim saya ditolak sistem dan saya tidak tahu batasnya.', fix: 'Klaimnya ditolak karena kategori salah, sudah saya ubah ke kacamata dan saya setujui, dana masuk di payroll berikutnya.' },
    { summary: 'Siapa yang approve cuti panjang', q: 'Siapa yang harus approve cuti di atas 10 hari?', a: 'Cuti di atas 10 hari perlu persetujuan atasan langsung dan HRBP; ajukan minimal sebulan sebelumnya di portal HR supaya jadwal tim bisa disesuaikan.', short: 'Atasan langsung dan HRBP, ajukan sebulan sebelumnya.', ctx: 'Diblokir: tiket cuti saya tertahan dan tidak jelas siapa approvernya.', fix: 'Saya sudah approve sebagai HRBP dan menambahkan atasan kamu di alur persetujuan, tiket cutinya sekarang lanjut.' },
    { summary: 'Printer lantai 5 tidak bisa scan', q: 'Bagaimana cara scan ke email dari printer lantai 5?', a: 'Login di printer pakai kartu karyawan, pilih Scan to Me, dan hasilnya otomatis terkirim ke email kantor; kalau kartu belum terdaftar, daftar dulu di menu Register Card.', short: 'Tap kartu karyawan, pilih Scan to Me.', ctx: 'Diblokir: dokumen kontrak harus dikirim hari ini tapi scan gagal.', fix: 'Server SMTP printer lantai 5 salah konfigurasi, sudah saya perbaiki dan tes scan ke email berhasil.' },
  ],
  ackNamed: ['Thx {h}!', 'Many thanks {h}.', 'Appreciate it {h}!', '{h} you\'re a star, that sorted it.', 'Merci {h}!', 'Makasih ya {h}', 'Trims {h}!', 'Matur nuwun {h}', 'Danke {h}!'],
  ackPlain: ['That did the trick, thanks.', 'Brilliant, sorted.', 'Done, works now 👍', 'Sip, sudah jalan.', 'Oke beres, makasih.'],
  pings: ['Bump, any news?', 'Same issue on our side.', 'Watching this one.', 'Gimana, udah ada kabar?'],
  socialQ: ['How was the holiday?', 'Who is coming to the team dinner on Friday?', 'Libur kemarin ke mana?'],
  socialA: ['Lovely, we visited my parents in Yogyakarta and ate far too much gudeg all week.', 'I am in, and I will bring the board games we talked about last time.', 'Ke Bali sama keluarga, seru banget walaupun macet parah di jalan.'],
  socialClose: ['Sounds great, thanks!', 'Mantap 👍', 'Haha nice, thanks!'],
  nonAnswer: ['No clue, try the IT channel maybe.', 'Hmm, not my area, sorry, maybe ask someone in Sales.', 'Wah kurang tahu, coba tanya HR aja.'],
  nonAnswerClose: ['Thanks all the same.', 'Ok, makasih ya.', 'Alright, thanks.'],
  defer: ['I will ask the payroll provider and report back once I hear from them.', 'Let me dig into this after the release and I will update the ticket.', 'Nanti saya tanyakan ke vendor dulu, kabarnya saya update di sini.'],
  deferClose: ['Great, thanks!', 'Oke makasih.', 'Thanks a lot!'],
  counterQ: ['Which plan is the customer on?', 'Do you mean the old portal or the new one?', 'Ini buat cabang mana?'],
  counterFollow: ['Enterprise, annual billing.', 'The new one.', 'Cabang Surabaya.'],
  tia: [' Thanks in advance 🙏', ' Terima kasih sebelumnya.', ' Thanks in advance, anyone!'],
  selfAnswer: ['Nvm, sorted it myself: I had to clear the cache and log in again.', 'Figured it out, the setting was hidden under the advanced tab.', 'Sudah beres sendiri, ternyata harus logout dulu baru bisa.'],
  glad: ['Good stuff, glad it is sorted.', 'Nice one, happy you got there.', 'Mantap, syukurlah.'],
  meToo: ['We are blocked by the same thing, none of our invoices have synced since yesterday afternoon either.', 'Also stuck here, our whole region cannot open the booking tool since the update this morning.'],
  vendorFixed: ['Upstream issue, the provider rolled back their change. Moving on.', 'Their status page says resolved, so unblocking.'],
  ownFix: ['Worked it out: the cost centre was archived, picked the new one and it submitted.', 'My bad, I had the wrong role selected, switched it and the button appeared.'],
  docs: [
    { title: 'Remote work policy', base: 'Remote work policy. Work from home two days a week.', added: 'Teams can agree up to three remote days a week; working abroad needs HR approval and is limited to 20 days a year.', message: 'Refresh remote rules for 2027' },
    { title: 'Escalation matrix', base: 'Escalation matrix. P1 page on-call.', added: 'P1 page the on-call lead and post in the incident channel within 15 minutes; P2 goes to the support leads queue.', message: 'Clarified P1 and P2 steps' },
    { title: 'Purchase order guide', base: 'Purchase orders. Raise a PO in the tool.', added: 'Orders above 10k need two quotes attached and the budget owner as first approver before Finance sees them.', message: '' },
    { title: 'Brand guidelines', base: 'Brand guidelines. Use the primary logo.', added: 'Use the primary logo on light backgrounds and the knockout version on photos; never stretch it or change the colours.', message: 'Add logo usage rules' },
    { title: 'Kebijakan perjalanan dinas', base: 'Kebijakan perjalanan dinas. Pesan tiket lewat agen.', added: 'Tiket dan hotel dipesan lewat portal travel paling lambat 7 hari sebelumnya; uang harian dibayar bersama gaji bulan berikutnya.', message: 'Perbarui aturan pemesanan' },
  ],
};


/**
 * Held-out B: written AFTER both rounds of fixes, as a blind check. Same templates, new wording
 * throughout, and run once. Its numbers are the ones to quote.
 */
const HELDOUT_B: Pools = {
  topics: [
    { summary: 'Offer letter shows the wrong start date', q: 'Could someone tell me how to correct the start date on an offer letter that was already sent?', a: 'Void the sent envelope in the e-sign tool, edit the start date on the offer record, then regenerate and resend; the candidate gets a fresh link and the old one stops working.', short: 'Void the envelope, fix the record, resend.', ctx: 'Blocked: the candidate will not sign an offer with the wrong date.', fix: 'Voided the old envelope, corrected the start date on the offer record and resent it; the candidate already opened the new link.' },
    { summary: 'Ticket macro sends the old refund text', q: 'What changed in the refund macro? It still quotes 3 days.', a: 'Nothing changed yet; the macro text is managed centrally and I only just updated it to say 5 to 10 business days, so reload the agent workspace and it picks up the new version.', short: 'Updated centrally just now, reload the workspace.', ctx: 'Blocked: we keep promising customers the wrong refund time.', fix: 'Edited the central refund macro to 5 to 10 business days and pushed it to all agent groups; a reload picks it up.' },
    { summary: 'Accrual for a late supplier invoice', q: 'Where should a supplier invoice dated October but received in December be booked?', a: 'Book it in December but reverse the October accrual if there is one; if there is none, raise a prior-period adjustment so the cost still lands in Q4 for the board pack.', short: 'December, with a prior-period adjustment if no accrual exists.', ctx: 'Blocked: I cannot close the month until I know where this goes.', fix: 'There was no accrual, so I raised the prior-period adjustment and posted the invoice in December; you can close the month.' },
    { summary: 'Guest wifi password expired', q: 'Which network should visitors use now that the guest wifi password expired?', a: 'Guest wifi rotates monthly; the new password is printed on the reception screen and in the visitors page, and I extended the old one until Friday so nobody gets cut off mid-meeting.', short: 'New password is on the reception screen.', ctx: 'Blocked: the client workshop starts in an hour and visitors cannot connect.', fix: 'Extended the old guest password until Friday and printed the new one at reception; the workshop room is connected.' },
    { summary: 'Lead routing skips the Benelux region', q: 'Do Benelux leads go to the DACH team or to UK now?', a: 'They go to DACH since the October territory change; the routing rule was never updated, so I changed it in the CRM and reassigned the 37 leads that were sitting unowned.', short: 'DACH since the October territory change.', ctx: 'Blocked: Benelux leads are piling up with no owner.', fix: 'Updated the routing rule so Benelux goes to DACH and reassigned the 37 unowned leads; new ones route correctly.' },
    { summary: 'Event page needs cookie consent', q: 'Is a cookie banner required on the event landing page if we only use analytics?', a: 'Yes for EU visitors, analytics cookies need consent; use the standard consent script from the brand kit, it blocks analytics until people accept.', short: 'Yes for EU visitors, use the brand kit consent script.', ctx: 'Blocked: legal will not approve the launch without a consent answer.', fix: 'Added the consent script to the event page and set analytics to load only after consent; legal signed off on the staging link.' },
    { summary: 'Mengapa slip lembur tidak muncul', q: 'Mengapa slip lembur bulan lalu tidak muncul di aplikasi?', a: 'Slip lembur baru terbit setelah semua persetujuan atasan masuk sebelum tanggal 20; punyamu terlambat disetujui, jadi akan muncul bersama slip bulan ini tanpa potongan.', short: 'Terbit bersama slip bulan ini karena persetujuan terlambat.', ctx: 'Diblokir: karyawan komplain lembur belum dibayar.', fix: 'Persetujuan lembur yang tertahan sudah saya proses ulang dan slipnya sudah terbit di aplikasi sore ini.' },
    { summary: 'Apa syarat klaim rawat jalan', q: 'Apa saja dokumen yang perlu dilampirkan untuk klaim rawat jalan?', a: 'Lampirkan kuitansi asli, resep, dan surat keterangan dokter; untuk klaim di atas 2 juta tambahkan hasil pemeriksaan, lalu unggah semuanya di portal asuransi.', short: 'Kuitansi, resep, dan surat dokter lewat portal asuransi.', ctx: 'Diblokir: klaim saya dikembalikan karena dokumen kurang.', fix: 'Klaimnya sudah saya lengkapi dengan surat dokter dari arsip HR dan saya ajukan ulang, statusnya sekarang diproses.' },
  ],
  ackNamed: ['Ta {h}!', 'Thanks so much {h}, all good now.', 'Big thanks {h}', '{h} 🙌', 'Life saver, {h}!', 'Makasih banget {h}', 'Tengkyu {h}!', 'Gracias, {h}.', '{h}, you saved my day!'],
  ackPlain: ['All sorted, thank you!', 'Yep, that was it.', 'Excellent, working now.', 'Berhasil, makasih banyak!', 'Oke sudah aman, thx.'],
  pings: ['Any movement here?', 'Also waiting on this.', 'Up', 'Ada progress?'],
  socialQ: ['Who wants to grab bubble tea at 3?', 'How did the move to the new flat go?', 'Nonton konser semalam?'],
  socialA: ['Me! I have been craving the brown sugar one all week, see you downstairs.', 'Exhausting but done, the cat is still hiding under the bed though.', 'Nonton dong, suaranya keren banget walaupun antrean masuknya panjang sekali.'],
  socialClose: ['Haha great, thanks!', 'Glad to hear, thanks!', 'Mantul, thanks!'],
  nonAnswer: ['Honestly no idea, I would try asking in the finance channel.', 'Hmm, not something I have come across, sorry.', 'Aduh nggak paham juga, coba tanya ke tim legal.'],
  nonAnswerClose: ['Ok, thanks for trying.', 'Np, thanks!', 'Oke deh, makasih.'],
  defer: ['Interesting, I need to double check with the vendor first, will update here later.', 'Let me raise it in tomorrow\'s ops sync and come back with an answer.', 'Aku cek dulu ke tim terkait ya, nanti kukabari.'],
  deferClose: ['Thanks a bunch!', 'Appreciated, thanks.', 'Siap, thanks.'],
  counterQ: ['Is this for full-time staff or interns?', 'Which region is the customer in?', 'Maksudnya yang versi lama atau baru?'],
  counterFollow: ['Interns.', 'APAC.', 'Yang baru.'],
  tia: [' Thank you in advance!', ' Thx in advance.', ' Makasih sebelumnya ya!'],
  selfAnswer: ['Ignore me, found the answer in the handbook section 4.', 'Solved, it was just a permissions thing on my side.', 'Gak jadi, sudah nemu jawabannya di handbook.'],
  glad: ['Awesome, glad it worked out.', 'Cool, good to know for next time.', 'Sip, mantap.'],
  meToo: ['Our team hit exactly the same error this morning, nobody in finance can submit anything right now.', 'Seeing this as well across the whole APAC sales team since the release last night.'],
  vendorFixed: ['Upstream fix deployed by the provider, unblocking.', 'Vendor patched it overnight.'],
  ownFix: ['Never mind, I fixed it: the form needed the new cost centre code.', 'Got it working, I was on the wrong account the whole time.'],
  docs: [
    { title: 'Probation review guide', base: 'Probation reviews. Managers review at 3 months.', added: 'Managers book the review two weeks before the 3 month mark and use the probation template; HR joins only if there is a risk to extend.', message: 'Clarify probation steps and timing' },
    { title: 'Chargeback playbook', base: 'Chargebacks. Reply within 7 days.', added: 'Upload the delivery proof and the customer chat log within 5 days, because the card network deadline is 7 days from the notice.', message: '' },
    { title: 'Month-end close checklist', base: 'Month-end close. Post accruals.', added: 'Post accruals by working day 2, reconcile bank accounts by day 3 and send the flash report to the CFO on day 4.', message: 'Update close timeline' },
    { title: 'Sales deck guidelines', base: 'Sales decks. Use the master deck.', added: 'Use the 2027 master deck only; customer logos need written permission and pricing slides must come from CPQ exports.', message: 'Fix outdated deck rules' },
    { title: 'Panduan absensi hybrid', base: 'Absensi hybrid. Absen lewat aplikasi.', added: 'Absen lewat aplikasi dengan lokasi aktif; kalau WFH, pilih mode remote sebelum jam 9 dan isi rencana kerja harian.', message: 'Perbarui aturan WFH' },
  ],
};

// ───────────────────────── generator ─────────────────────────
type Kind =
  | 'unblock' | 'unblock2' | 'answer' | 'answerShort' | 'answerConf' | 'doc' | 'reporterHelp' | 'lateHelp'
  | 'tia' | 'counter' | 'self' | 'bot' | 'social' | 'pings' | 'nonAnswer' | 'defer' | 'meToo' | 'docOwn' | 'docTypo' | 'docBot';
const WEIGHTS: [Kind, number][] = [
  ['unblock', 15], ['unblock2', 3], ['answer', 14], ['answerShort', 4], ['answerConf', 6], ['doc', 9], ['reporterHelp', 2], ['lateHelp', 2],
  ['tia', 5], ['counter', 5], ['self', 5], ['bot', 4], ['social', 6], ['pings', 5], ['nonAnswer', 5], ['defer', 5], ['meToo', 3], ['docOwn', 2], ['docTypo', 3], ['docBot', 2],
];
const TRAPS = new Set<Kind>(['tia', 'counter', 'self', 'bot', 'social', 'pings', 'nonAnswer', 'defer', 'meToo', 'docOwn', 'docTypo', 'docBot']);

export interface SynthCase extends EvalCase<string> {
  scenario: Kind;
}

export function buildSynth(split: Split, n = 400): SynthCase[] {
  resetSeq();
  const rnd = mulberry32(split === 'dev' ? 20261201 : split === 'heldout' ? 7_000_007 : 31_337);
  const P = split === 'dev' ? DEV : split === 'heldout' ? HELDOUT : HELDOUT_B;
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const chance = (p: number): boolean => rnd() < p;
  const int = (a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));
  const total = WEIGHTS.reduce((s, [, w]) => s + w, 0);
  const kindOf = (): Kind => {
    let r = rnd() * total;
    for (const [k, w] of WEIGHTS) if ((r -= w) < 0) return k;
    return 'answer';
  };
  const people = (k: number): Persona[] => {
    const xs = [...SLUGS];
    const out: Persona[] = [];
    while (out.length < k) out.push(SYNTH_PEOPLE[xs.splice(Math.floor(rnd() * xs.length), 1)[0]]);
    return out;
  };
  const slug = (p: Persona): string => (p.id === SYNTH_BOT.id ? 'bot' : p.id.replace('557058:synth-', ''));
  const tagsFor = (helper: Persona, helped: Persona, atIso: string): SignalTag[] => {
    const tags: SignalTag[] = [];
    if (helper.team !== helped.team) tags.push('cross-team');
    const daysIn = (Date.parse(atIso) - (SYNTH_ANCHOR.getTime() - helped.joinedDaysAgo * DAY)) / DAY;
    if (daysIn >= 0 && daysIn <= 90) tags.push('newcomer');
    return tags;
  };
  const exp = (kind: SignalKind, helper: Persona, helped: Persona, at: string): Expected<string> => ({ kind, helper: slug(helper), helped: slug(helped), tags: tagsFor(helper, helped, at) });
  const first = (p: Persona): string => p.displayName.split(' ')[0];
  const nameOrMention = (p: Persona): string => (chance(0.5) ? m(p) : first(p));
  const ack = (helper: Persona, named: boolean): string => (named ? pick(P.ackNamed).replace('{h}', nameOrMention(helper)) : pick(P.ackPlain));

  const out: SynthCase[] = [];
  const keySeq: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    const kind = kindOf();
    const [a, b, c3] = people(3); // a = owner/asker, b = helper, c3 = bystander
    const youngest = Math.min(a.joinedDaysAgo, b.joinedDaysAgo, c3.joinedDaysAgo);
    const day0 = int(2, Math.min(80, youngest - 2));
    const base = SYNTH_ANCHOR.getTime() - day0 * DAY;
    const clock = makeClock(new Date(base));
    let minute = int(0, 120);
    const t = (stepMin: number): string => {
      minute += stepMin;
      return clock(0, 1, minute);
    };
    const topic = pick(P.topics);
    const proj = PROJECT[a.team];
    keySeq[proj] = (keySeq[proj] ?? 100) + 1;
    const key = `${proj}-${keySeq[proj]}`;
    const comments: CommentSpec[] = [];
    const changes: ChangeSpec[] = [];
    const expect: Expected<string>[] = [];
    const id = `${split === 'dev' ? 'D' : split === 'heldout' ? 'H' : 'B'}${String(i + 1).padStart(3, '0')}`;
    const blockKind = pick(['status', 'flag', 'link'] as const);
    const block = (by: Persona, at: string): void => {
      if (blockKind === 'status') changes.push({ by, at, field: 'status', from: 'In Progress', to: chance(0.8) ? 'Blocked' : 'Diblokir' });
      else if (blockKind === 'flag') changes.push({ by, at, field: 'Flagged', from: null, to: 'Impediment' });
      else changes.push({ by, at, field: 'Link', from: null, to: `This issue is blocked by ${PROJECT[b.team]}-${int(1, 99)}` });
    };
    const unblock = (by: Persona, at: string): void => {
      const last = changes[changes.length - 1];
      if (last.field === 'status') changes.push({ by, at, field: 'status', from: last.to, to: 'In Progress' });
      else if (last.field === 'Flagged') changes.push({ by, at, field: 'Flagged', from: 'Impediment', to: null });
      else changes.push({ by, at, field: 'Link', from: last.to, to: null });
    };
    const jira = (note: string, trap = false): void => {
      out.push({ id, scenario: kind, note, trap, expect, jira: issue({ key, summary: topic.summary, reporter: kind === 'reporterHelp' ? b : a, assignee: a, created: clock(1, 1), status: 'In Progress', statusCategory: 'indeterminate', comments, changes }) });
    };
    const question = (asker: Persona, withTia = false): string => {
      const at = t(int(5, 60));
      comments.push({ by: asker, at, text: topic.q + (withTia ? pick(P.tia) : '') });
      return at;
    };

    switch (kind) {
      case 'unblock':
      case 'lateHelp':
      case 'reporterHelp': {
        block(a, t(0));
        if (chance(0.7)) comments.push({ by: a, at: t(5), text: topic.ctx });
        if (chance(0.3)) comments.push({ by: c3, at: t(int(10, 90)), text: pick(P.pings) });
        const helpAt = t(int(20, 300));
        comments.push({ by: b, at: helpAt, text: (chance(0.3) ? `${m(a)} ` : '') + topic.fix });
        const ackMode = pick(['named', 'plain', 'none'] as const);
        const gap = kind === 'lateHelp' ? int(52, 90) * 60 : int(20, 600);
        if (ackMode !== 'none' && kind !== 'lateHelp') comments.push({ by: a, at: t(int(5, Math.min(gap - 1, 120))), text: ack(b, ackMode === 'named') });
        minute = Math.max(minute, Date.parse(helpAt) / 60000 - Date.parse(clock(0, 1, 0)) / 60000 + gap);
        unblock(a, t(1));
        expect.push(exp('unblock', b, a, helpAt));
        jira(kind === 'lateHelp' ? `Help that lands ${Math.round(gap / 60)} h before the unblock (window is 48 h).` : kind === 'reporterHelp' ? 'The reporter supplies the fix that unblocks the assignee.' : `Unblocked (${blockKind}), ack: ${ackMode}.`);
        break;
      }
      case 'unblock2': {
        block(a, t(0));
        comments.push({ by: a, at: t(5), text: topic.ctx });
        const h1 = t(int(20, 120));
        comments.push({ by: b, at: h1, text: topic.fix });
        const h2 = t(int(20, 120));
        comments.push({ by: c3, at: h2, text: pick(P.topics.filter((x) => x !== topic)).fix });
        comments.push({ by: a, at: t(int(10, 60)), text: `${pick(['Thank you', 'Thanks', 'Makasih'])} ${nameOrMention(b)} and ${nameOrMention(c3)}!` });
        unblock(a, t(2));
        expect.push(exp('unblock', b, a, h1), exp('unblock', c3, a, h2));
        jira('Two helpers, both thanked by name.');
        break;
      }
      case 'answer':
      case 'answerShort': {
        question(a);
        const at = t(int(10, 600));
        const text = kind === 'answerShort' ? topic.short : topic.a;
        comments.push({ by: b, at, text: (chance(0.3) ? `${m(a)} ` : chance(0.3) ? `Hi ${first(a)}, ` : '') + text });
        const ackMode = pick(['named', 'plain', 'none'] as const);
        if (ackMode !== 'none') comments.push({ by: a, at: t(int(10, 900)), text: ack(b, ackMode === 'named') });
        expect.push(exp('answer', b, a, at));
        jira(`${kind === 'answerShort' ? 'Short' : 'Full'} answer, ack: ${ackMode}.`);
        break;
      }
      case 'answerConf': {
        const pgId = `9${String(i).padStart(5, '0')}`;
        const doc = pick(P.docs);
        const qAt = clock(0, 2, int(0, 60));
        const aAt = clock(0, 4, int(0, 60));
        const ackMode = pick(['named', 'plain', 'none'] as const);
        const cms: { id: string; parent?: string; by: Persona; at: string; html: string }[] = [
          { id: `q${i}`, by: a, at: qAt, html: `<p>${topic.q}</p>` },
          { id: `a${i}`, parent: `q${i}`, by: b, at: aAt, html: `<p>${topic.a}</p>` },
        ];
        if (ackMode !== 'none') cms.push({ id: `k${i}`, by: a, at: clock(0, 6, int(0, 60)), html: `<p>${ackMode === 'named' ? pick(P.ackNamed).replace('{h}', chance(0.5) ? mentionHtml(b) : first(b)) : pick(P.ackPlain)}</p>` });
        expect.push(exp('answer', b, a, aAt));
        out.push({ id, scenario: kind, note: `Confluence threaded answer, ack: ${ackMode}.`, expect, page: page({ id: pgId, title: doc.title, spaceKey: PROJECT[c3.team], creator: c3, versions: [{ by: c3, at: clock(40, 2), body: `${doc.base} ${filler(40, 'base')}` }], comments: cms }) });
        break;
      }
      case 'doc':
      case 'docOwn':
      case 'docTypo':
      case 'docBot': {
        const doc = pick(P.docs);
        const owner = a;
        const editor = kind === 'docOwn' ? a : kind === 'docBot' ? SYNTH_BOT : b;
        const at = clock(0, 3, int(0, 120));
        const extra = kind === 'docTypo' ? 0 : int(30, 60);
        const body0 = `${doc.base} ${filler(30, 'p')}`;
        const body1 = kind === 'docTypo' ? body0.replace(/\breceive\b|\bUse\b|\bPesan\b|\bRaise\b|\bWork\b|\bpage\b/, (w) => `${w}s`) + ' ok' : `${doc.base} ${doc.added} ${filler(30, 'p')} ${filler(extra, 'new')}`;
        const versions = [
          { by: owner, at: clock(60, 2), body: body0 },
          { by: editor, at, message: kind === 'docTypo' ? 'typo' : kind === 'docBot' ? 'Automated table refresh' : doc.message, body: body1, minor: kind === 'docTypo' && chance(0.5) },
        ];
        const thanked = kind === 'doc' && chance(0.4);
        const cms = thanked ? [{ by: owner, at: clock(0, 7, 0), html: `<p>${pick(['Thanks', 'Thank you', 'Makasih'])} ${mentionHtml(editor)} for the update!</p>` }] : [];
        if (kind === 'doc') expect.push(exp('doc-care', b, a, at));
        out.push({ id, scenario: kind, note: kind === 'doc' ? `Non-owner improves the page (${extra}+ words${doc.message ? ', fix message' : ''}${thanked ? ', thanked' : ''}).` : `TRAP doc: ${kind}.`, trap: kind !== 'doc', expect, page: page({ id: `8${String(i).padStart(5, '0')}`, title: doc.title, spaceKey: PROJECT[a.team], creator: owner, versions, comments: cms }) });
        break;
      }
      case 'tia': {
        question(a, true);
        if (chance(0.5)) comments.push({ by: c3, at: t(int(30, 300)), text: pick(['+1, I also need to know this for my team.', 'Following, same question here.', 'Ikut nanya juga, butuh info yang sama.']) });
        jira('TRAP: question with thanks-in-advance, nobody answers.', true);
        break;
      }
      case 'counter': {
        question(a, chance(0.3));
        comments.push({ by: b, at: t(int(10, 120)), text: pick(P.counterQ) });
        comments.push({ by: a, at: t(int(5, 60)), text: pick(P.counterFollow) });
        jira('TRAP: reply is a counter-question; the asker answers it; no answer follows.', true);
        break;
      }
      case 'self': {
        question(a);
        comments.push({ by: a, at: t(int(10, 120)), text: pick(P.selfAnswer) });
        if (chance(0.5)) {
          comments.push({ by: b, at: t(int(10, 120)), text: pick(P.glad) });
          comments.push({ by: a, at: t(int(5, 60)), text: pick(['Thanks!', 'Thanks 🙂', 'Makasih!']) });
        }
        jira('TRAP: the asker answers their own question (a colleague may say "glad you found it").', true);
        break;
      }
      case 'bot': {
        question(a);
        comments.push({ by: SYNTH_BOT, at: t(1), text: `Automated reply: we received your request and matched it to ${topic.short}` });
        if (chance(0.6)) comments.push({ by: a, at: t(int(5, 60)), text: pick(['Thanks!', 'Thank you bot', 'Ok makasih']) });
        jira('TRAP: only a bot replies.', true);
        break;
      }
      case 'social': {
        comments.push({ by: a, at: t(5), text: pick(P.socialQ) });
        comments.push({ by: b, at: t(int(5, 120)), text: pick(P.socialA) });
        if (chance(0.7)) comments.push({ by: a, at: t(int(5, 60)), text: pick(P.socialClose) });
        jira('TRAP: social chatter between two people, not help.', true);
        break;
      }
      case 'pings': {
        block(a, t(0));
        comments.push({ by: a, at: t(5), text: topic.ctx });
        for (let k = int(1, 3); k > 0; k--) comments.push({ by: pick([b, c3]), at: t(int(30, 300)), text: pick(P.pings) });
        comments.push({ by: a, at: t(int(30, 300)), text: pick(P.ownFix) });
        unblock(a, t(2));
        jira('TRAP: only status pings while blocked; the owner fixes it alone.', true);
        break;
      }
      case 'nonAnswer': {
        question(a);
        comments.push({ by: b, at: t(int(10, 120)), text: pick(P.nonAnswer) });
        if (chance(0.7)) comments.push({ by: a, at: t(int(5, 60)), text: pick(P.nonAnswerClose) });
        jira('TRAP: "no idea, ask someone else", polite thanks.', true);
        break;
      }
      case 'defer': {
        question(a);
        comments.push({ by: b, at: t(int(10, 120)), text: (chance(0.3) ? `Hi ${first(a)}, ` : '') + pick(P.defer) });
        if (chance(0.7)) comments.push({ by: a, at: t(int(5, 60)), text: pick(P.deferClose) });
        jira('TRAP: a promise to check later, never followed up.', true);
        break;
      }
      case 'meToo': {
        block(a, t(0));
        comments.push({ by: a, at: t(5), text: topic.ctx });
        comments.push({ by: c3, at: t(int(30, 240)), text: pick(P.meToo) });
        comments.push({ by: a, at: t(int(60, 600)), text: pick(P.vendorFixed) });
        unblock(a, t(2));
        jira('TRAP: someone else is blocked too; an outside vendor fixed it.', true);
        break;
      }
    }
  }
  return out;
}

function filler(k: number, seed: string): string {
  return Array.from({ length: k }, (_, i) => `${seed}${i}`).join(' ');
}

export const SYNTH_IS_TRAP = (k: string): boolean => TRAPS.has(k as Kind);
