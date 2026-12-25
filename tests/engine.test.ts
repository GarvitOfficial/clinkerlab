import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BRIEF, computeMix, defaultLib, erfinv, erf, normCdf, zFor,
  strength28Cube, ageFactor, massesFromInput, scmSum, workabilityFloor,
  type MixInput,
} from '../src/model/engine';
import { defaultMix } from '../src/model/optimise';

const lib = defaultLib();
const base = defaultMix();

const withMix = (patch: Partial<MixInput>): MixInput => ({ ...base, ...patch });

describe('numerics', () => {
  it('erf and erfinv round-trip', () => {
    for (const x of [-1.2, -0.3, 0, 0.4, 1.5]) expect(erfinv(erf(x))).toBeCloseTo(x, 6);
  });
  it('normCdf and zFor agree', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 4);
    expect(normCdf(zFor(0.95))).toBeCloseTo(0.95, 4);
    expect(normCdf(zFor(0.9))).toBeCloseTo(0.9, 4);
  });
});

describe('strength model', () => {
  it('falls as water increases', () => {
    const dry = strength28Cube(350, 120);
    const wet = strength28Cube(350, 180);
    expect(dry).toBeGreaterThan(wet);
  });
  it('rises with binder', () => {
    expect(strength28Cube(400, 150)).toBeGreaterThan(strength28Cube(300, 150));
  });
  it('gains strength with age, and SCM mixes gain later', () => {
    expect(ageFactor(7, 0)).toBeLessThan(ageFactor(28, 0));
    expect(ageFactor(28, 0)).toBeCloseTo(1, 3);
    expect(ageFactor(90, 0.5) / ageFactor(7, 0.5)).toBeGreaterThan(ageFactor(90, 0) / ageFactor(7, 0));
  });
});

describe('mix computation', () => {
  const r = computeMix(base, DEFAULT_BRIEF, lib);
  it('batches to one cubic metre', () => {
    const v = (['cem', 'slag', 'flyash', 'clay', 'limestone', 'sf'] as const)
      .reduce((a, k) => a + r.masses[k] / (1000 * lib[k].density), 0)
      + r.water / 1000 + r.masses.sp / (1000 * lib.sp.density) + base.air;
    expect(v + r.aggregateVolume).toBeCloseTo(1, 3);
  });
  it('passes every hard check in the default state', () => {
    expect(r.checks.filter((c) => c.hard).every((c) => c.ok)).toBe(true);
    expect(r.reliability).toBeGreaterThanOrEqual(DEFAULT_BRIEF.reliability);
  });
  it('charges carbon for transport', () => {
    const near = computeMix(base, { ...DEFAULT_BRIEF, transportKm: 0 }, lib);
    const far = computeMix(base, { ...DEFAULT_BRIEF, transportKm: 200 }, lib);
    expect(far.carbon).toBeGreaterThan(near.carbon);
  });
  it('reduces carbon when clinker is replaced at equal w/b', () => {
    const opc = computeMix(withMix({ fractions: { slag: 0, flyash: 0, clay: 0, limestone: 0, sf: 0 } }), DEFAULT_BRIEF, lib);
    const blended = computeMix(base, DEFAULT_BRIEF, lib);
    expect(blended.carbon).toBeLessThan(opc.carbon);
  });
  it('reliability rises with predicted strength', () => {
    const strong = computeMix(withMix({ wb: 0.33 }), DEFAULT_BRIEF, lib);
    const weak = computeMix(withMix({ wb: 0.5 }), DEFAULT_BRIEF, lib);
    expect(strong.reliability).toBeGreaterThan(weak.reliability);
  });
  it('flags a mix that cannot be placed at its admixture dose', () => {
    const stiff = withMix({ wb: 0.3, spDosePct: 0, fractions: { slag: 0.5, flyash: 0, clay: 0, limestone: 0, sf: 0 } });
    expect(workabilityFloor(stiff.fractions, 0)).toBeGreaterThan(0.3);
    expect(computeMix(stiff, DEFAULT_BRIEF, lib).checks.find((c) => c.id === 'work')!.ok).toBe(false);
  });
  it('charges every supplementary material less carbon than Portland cement', () => {
    for (const k of ['slag', 'flyash', 'clay', 'limestone', 'sf'] as const) {
      expect(lib[k].co2).toBeLessThan(lib.cem.co2);
    }
  });
  it('keeps masses consistent with the requested binder', () => {
    const m = massesFromInput(base);
    const total = m.cem + m.slag + m.flyash + m.clay + m.limestone + m.sf;
    expect(total).toBeCloseTo(base.binderKg, 6);
    expect(m.water).toBeCloseTo(base.wb * base.binderKg, 6);
    expect(scmSum(base.fractions)).toBeCloseTo(0.5, 6);
  });
});
