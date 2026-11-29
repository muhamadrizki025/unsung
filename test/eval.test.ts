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
