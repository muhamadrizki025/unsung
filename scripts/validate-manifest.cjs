// Offline manifest validation with the same validator `forge lint` / `forge deploy` use.
const path = require('path');
const os = require('os');
// Validator from the global Forge CLI; FORGE_MANIFEST_MODULE can point at a standalone @forge/manifest.
const candidates = [process.env.FORGE_MANIFEST_MODULE, path.join(os.homedir(), '.npm-global/lib/node_modules/@forge/cli/node_modules/@forge/manifest'), '@forge/manifest'].filter(Boolean);
let m;
for (const c of candidates) {
  try {
    m = require(c);
    break;
  } catch {
    // try the next one
  }
}
if (!m) {
  console.error('No @forge/manifest found: install the Forge CLI, or set FORGE_MANIFEST_MODULE.');
  process.exit(2);
}
m.validate(false, path.resolve(__dirname, '..', 'manifest.yml')).then((r) => {
  const errs = r.errors || [];
  for (const e of errs) console.log(`${e.level || 'error'}: ${e.message}${e.reference ? ` (${e.reference})` : ''}${e.line ? ` line ${e.line}` : ''}`);
  console.log(r.success ? 'MANIFEST VALID' : `MANIFEST INVALID (${errs.length} issues)`);
  process.exitCode = r.success ? 0 : 1;
});
