import { it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { evaluate, formatReport, formatSynth } from './evaluate';
import { SYNTH_CAST, buildSynth } from './synth';

it('prints precision and recall per signal', () => {
  const dir = path.resolve(__dirname);
  const hand = evaluate();
  const dev = buildSynth('dev');
  const held = buildSynth('heldout');
  const heldB = buildSynth('heldoutB');
  const rHeldB = evaluate(heldB, SYNTH_CAST);
  const rDev = evaluate(dev, SYNTH_CAST);
  const rHeld = evaluate(held, SYNTH_CAST);
  const text = [
    formatReport(hand),
    '',
    '---',
    '',
    formatSynth('Synthetic scale set, DEV split (seed 20261201; errors shown, used to find bugs)', dev, rDev, true),
    '',
    formatSynth('Synthetic scale set, HELD-OUT A (seed 7000007; blind for round 1, NOT blind after round 2, see docs/EVAL.md)', held, rHeld, false),
    '',
    formatSynth('Synthetic scale set, HELD-OUT B (seed 31337; written after all fixes, run once; the number to quote)', heldB, rHeldB, false),
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'results.json'), `${JSON.stringify(hand, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, 'synth-results.json'), `${JSON.stringify({ dev: { ...rDev, results: undefined }, heldout: { ...rHeld, results: undefined }, heldoutB: { ...rHeldB, results: undefined } }, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, 'results.md'), `${text}\n`);
});
