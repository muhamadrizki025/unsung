import { it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { evaluate, formatReport } from './evaluate';

it('prints precision and recall per signal', () => {
  const r = evaluate();
  const text = formatReport(r);
  const dir = path.resolve(__dirname);
  fs.writeFileSync(path.join(dir, 'results.json'), `${JSON.stringify({ ...r, results: r.results }, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, 'results.md'), `${text}\n`);
});
