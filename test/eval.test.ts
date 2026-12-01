import { describe, expect, it } from 'vitest';
import { evaluate } from '../eval/evaluate';
import { buildCases } from '../eval/cases';

describe('precision eval (npm run eval)', () => {
  const r = evaluate();
  it('has at least 60 labelled cases, a third of them traps', () => {
    expect(r.cases).toBeGreaterThanOrEqual(60);
    expect(r.traps).toBeGreaterThanOrEqual(20);
    expect(new Set(buildCases().map((c) => c.id)).size).toBe(r.cases);
  });
  it('regression floor: overall precision stays at or above 0.9 (the published number is in eval/results.md)', () => {
    expect(r.bySignal['all credits'].precision!).toBeGreaterThanOrEqual(0.9);
    expect(r.trapCasesWithAnyCredit).toBeLessThanOrEqual(3);
  });
});

describe('synthetic scale eval (eval/synth.ts)', () => {
  it('is seeded: the same split builds the same threads twice', async () => {
    const { buildSynth } = await import('../eval/synth');
    expect(JSON.stringify(buildSynth('dev', 50))).toBe(JSON.stringify(buildSynth('dev', 50)));
  });
  it('has several hundred threads per split with a real share of noise, and the splits share almost no comment text', async () => {
    const { buildSynth } = await import('../eval/synth');
    for (const s of ['dev', 'heldout', 'heldoutB'] as const) {
      const cs = buildSynth(s);
      expect(cs.length).toBe(400);
      expect(cs.filter((c) => c.trap).length).toBeGreaterThan(150);
    }
    const text = (s: 'dev' | 'heldoutB') => new Set(buildSynth(s).flatMap((c) => c.jira?.fields.comment?.comments.map((x) => JSON.stringify(x.body)) ?? []));
    const dev = text('dev');
    const b = [...text('heldoutB')];
    const overlap = b.filter((x) => dev.has(x));
    // Only the few shared template lines ("Thanks!", "+1, I also need to know this…") repeat.
    expect(overlap.length / b.length).toBeLessThan(0.05); // 8 of 234 today
  });
  it('regression floor on blind held-out B (published in docs/EVAL.md): precision ≥ 0.8, at most 45 false credits on noise', async () => {
    const { buildSynth, SYNTH_CAST } = await import('../eval/synth');
    const r = evaluate(buildSynth('heldoutB'), SYNTH_CAST);
    expect(r.bySignal['all credits'].precision!).toBeGreaterThanOrEqual(0.8);
    expect(r.trapCredits).toBeLessThanOrEqual(45);
  });
});
