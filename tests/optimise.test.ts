import { describe, expect, it } from 'vitest';
import { DEFAULT_BRIEF, computeMix, defaultLib, requiredEffRatio, scmSum, zFor, SIGMA_LN_MODEL } from '../src/model/engine';
import { optimise } from '../src/model/optimise';
import { EXPOSURES } from '../src/model/materials';

const lib = defaultLib();
const run = optimise(DEFAULT_BRIEF, lib, { samples: 12000 });

describe('optimiser', () => {
  it('finds a feasible mix', () => {
    expect(run.best).not.toBeNull();
    expect(run.feasible).toBeGreaterThan(100);
  });

  it('meets the reliability target it was given', () => {
    const best = run.best!;
    const sigmaLn = Math.sqrt(Math.pow(DEFAULT_BRIEF.modelAllowance * SIGMA_LN_MODEL, 2) + Math.pow(DEFAULT_BRIEF.sigmaProd, 2));
    const required = DEFAULT_BRIEF.fckCyl * Math.exp(zFor(DEFAULT_BRIEF.reliability) * sigmaLn);
    expect(best.fcCyl).toBeGreaterThanOrEqual(required - 0.05);
  });

  it('beats the all-cement baseline on carbon', () => {
    expect(run.baseline).not.toBeNull();
    expect(run.best!.carbon).toBeLessThan(run.baseline!.carbon * 0.8);
  });

  it('respects exposure limits', () => {
    const best = run.best!;
    expect(best.input.wb).toBeLessThanOrEqual(DEFAULT_BRIEF.exposure.maxWb + 1e-9);
    expect(best.input.binderKg).toBeGreaterThanOrEqual(DEFAULT_BRIEF.exposure.minBinder - 1e-9);
    expect(scmSum(best.input.fractions)).toBeLessThanOrEqual(0.8001);
  });

  it('produces a full design that passes the hard checks', () => {
    const r = computeMix(run.best!.input, DEFAULT_BRIEF, lib);
    expect(r.checks.filter((c) => c.hard).every((c) => c.ok)).toBe(true);
  });

  it('tightens w/b when the exposure class is harsher', () => {
    const harsh = { ...DEFAULT_BRIEF, exposure: EXPOSURES.find((e) => e.key === 'XS3')! };
    const r = optimise(harsh, lib, { samples: 12000 });
    expect(r.best!.input.wb).toBeLessThanOrEqual(0.45 + 1e-9);
  });

  it('is deterministic for a fixed seed', () => {
    const a = optimise(DEFAULT_BRIEF, lib, { samples: 6000 });
    const b = optimise(DEFAULT_BRIEF, lib, { samples: 6000 });
    expect(a.best!.carbon).toBeCloseTo(b.best!.carbon, 6);
  });

  it('requiredEffRatio inverts the strength law', () => {
    const ratio = requiredEffRatio(40);
    expect(ratio).toBeGreaterThan(2);
  });
});
