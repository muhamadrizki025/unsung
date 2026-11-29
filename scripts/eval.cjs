// npm run eval: score the detectors on the labelled cases in eval/cases.ts and print the table.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
execFileSync(process.execPath, [path.join(root, 'node_modules/vitest/vitest.mjs'), 'run', '--config', 'eval/vitest.eval.mts', '--reporter=dot'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
process.stdout.write(fs.readFileSync(path.join(root, 'eval/results.md'), 'utf8'));
