// Headless screenshots of the local harness build (.harness-dist) at desktop and mobile sizes.
// Usage: npm --prefix static/main run build:harness && node scripts/screenshot.mjs [filter]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createRequire } from 'node:module';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, '.harness-dist');
const out = path.join(root, 'docs', 'screenshots');
fs.mkdirSync(out, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const file = fs.existsSync(p) && fs.statSync(p).isFile() ? p : path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(4319, r));

const shots = [
  { name: 'home-desktop', q: '', w: 1440, h: 900 },
  { name: 'home-mobile', q: '', w: 390, h: 844 },
  { name: 'home-dark-desktop', q: 'theme=dark', w: 1440, h: 900 },
  { name: 'me-desktop', q: 'tab=me', w: 1440, h: 900 },
  { name: 'me-mobile', q: 'tab=me', w: 390, h: 844 },
  { name: 'balance-desktop', q: 'tab=balance', w: 1440, h: 900 },
  { name: 'balance-mobile', q: 'tab=balance', w: 390, h: 844 },
  { name: 'privacy-desktop', q: 'tab=privacy', w: 1440, h: 900 },
  { name: 'issue-panel', q: 'module=unsung-issue-panel&issue=PAY-212', w: 560, h: 900 },
  { name: 'issue-panel-mobile', q: 'module=unsung-issue-panel&issue=PAY-212', w: 390, h: 844 },
  { name: 'issue-thank-dialog', q: 'module=unsung-issue-panel&issue=PAY-212', w: 560, h: 900, act: 'thank' },
  { name: 'admin-desktop', q: 'module=unsung-admin', w: 1440, h: 900 },
  { name: 'empty-desktop', q: 'empty=1', w: 1440, h: 900 },
  { name: 'welcome-desktop', q: 'empty=1&welcome=1', w: 1440, h: 900 },
  { name: 'welcome-mobile', q: 'empty=1&welcome=1', w: 390, h: 844 },
  { name: 'low-data-desktop', q: 'low=1', w: 1440, h: 900 },
  { name: 'storage-fallback-desktop', q: 'storage=fail', w: 1440, h: 900 },
  { name: 'jira-only-admin', q: 'module=unsung-admin&confluence=0', w: 1440, h: 900 },
  { name: 'jira-only-me', q: 'tab=me&confluence=0', w: 1440, h: 900 },
  { name: 'confluence-not-installed-admin', q: 'module=unsung-admin&confluence=403', w: 1440, h: 900 },
  { name: 'home-compact-desktop', q: '', w: 1440, h: 900, act: 'dense' },
  { name: 'seed-confirm-dialog', q: 'module=unsung-admin&empty=1', w: 1440, h: 900, act: 'seed-confirm' },
  { name: 'seed-needs-project', q: 'module=unsung-admin&empty=1&seedcreate=0', w: 1440, h: 900, act: 'seed-run' },
  { name: 'seeded-live-desktop', q: 'empty=1', w: 1440, h: 900, act: 'seed-home' },
  { name: 'seeded-live-mobile', q: 'empty=1', w: 390, h: 844, act: 'seed-home' },
  { name: 'seeded-live-jira-only', q: 'empty=1&confluence=0', w: 1440, h: 900, act: 'seed-home' },
];
const filter = process.argv[2];
const browser = await chromium.launch();
const errors = [];
const a11y = {};
for (const s of shots.filter((x) => !filter || x.name.includes(filter))) {
  const page = await browser.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 1, colorScheme: s.q.includes('dark') ? 'dark' : 'light' });
  page.on('pageerror', (e) => errors.push(`${s.name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${s.name}: console ${m.text()}`));
  await page.goto(`http://127.0.0.1:4319/index.html?${s.q}&latency=0`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1900);
  if (s.act === 'thank') {
    await page.getByRole('button', { name: /^Thank Priya/ }).click();
    await page.getByLabel(/personal note/i).fill('Retries are clean in staging now.');
    await page.waitForTimeout(600);
  }
  if (s.act === 'dense') {
    await page.getByRole('button', { name: 'Compact' }).click();
    await page.waitForTimeout(600);
  }
  if (s.act === 'seed-confirm' || s.act === 'seed-run') {
    await page.getByRole('button', { name: /Seed demo project/ }).click();
    await page.getByLabel(/I understand/).check();
    if (s.act === 'seed-run') {
      await page.getByRole('button', { name: 'Create demo project' }).click();
      await page.getByLabel('Existing project key').waitFor({ timeout: 10000 });
      await page.getByLabel('Existing project key').fill('OPS');
    }
    await page.waitForTimeout(500);
  }
  if (s.act === 'seed-home') {
    await page.getByRole('button', { name: 'Seed a demo project' }).first().click();
    await page.getByRole('button', { name: /Seed demo project/ }).click();
    await page.getByLabel(/I understand/).check();
    await page.getByRole('button', { name: 'Create demo project' }).click();
    await page.getByText(/See .+’s receipts/).waitFor({ timeout: 20000 });
    await page.waitForTimeout(4200); // let the toast fade
  }
  const file = path.join(out, `${s.name}.png`);
  await page.screenshot({ path: file, fullPage: !['thank', 'seed-confirm'].includes(s.act) });
  // Accessibility: axe-core on the final state of every shot; serious/critical issues fail the run.
  await page.addScriptTag({ path: axePath });
  const axe = await page.evaluate(async () => {
    const r = await globalThis.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
  });
  a11y[s.name] = axe;
  for (const v of axe) if (v.impact === 'serious' || v.impact === 'critical') errors.push(`${s.name}: a11y ${v.impact} ${v.id} (${v.help}) at ${v.nodes.join(', ')}`);
  // Overflow check: nothing should be wider than the viewport.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 1) errors.push(`${s.name}: horizontal overflow ${overflow}px`);
  console.log('saved', path.relative(root, file));
  await page.close();
}
await browser.close();
server.close();
// A filtered run merges its shots into the existing report, so the full set can be shot in batches.
const reportFile = path.join(root, 'docs', 'a11y-report.json');
const prior = filter && fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, 'utf8')).shots ?? {} : {};
const known = new Set(shots.map((x) => x.name));
const merged = Object.fromEntries(Object.entries({ ...prior, ...a11y }).filter(([k]) => known.has(k)).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(reportFile, JSON.stringify({ generatedBy: 'scripts/screenshot.mjs (axe-core)', shots: merged }, null, 2));
if (errors.length) {
  console.log('ISSUES:\n' + errors.join('\n'));
  process.exitCode = 1;
}
