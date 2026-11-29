// Offline manifest validation with the same validator `forge lint` / `forge deploy` use.
const path = require('path');
const os = require('os');
const m = require(path.join(os.homedir(), '.npm-global/lib/node_modules/@forge/cli/node_modules/@forge/manifest'));
m.validate(false, path.resolve(__dirname, '..', 'manifest.yml')).then((r) => {
  const errs = r.errors || [];
  for (const e of errs) console.log(`${e.level || 'error'}: ${e.message}${e.reference ? ` (${e.reference})` : ''}${e.line ? ` line ${e.line}` : ''}`);
  console.log(r.success ? 'MANIFEST VALID' : `MANIFEST INVALID (${errs.length} issues)`);
  process.exitCode = r.success ? 0 : 1;
});
