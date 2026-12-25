/**
 * Constrained search for the lowest-carbon mix that satisfies a design brief.
 *
 * Objective : minimise embodied carbon per cubic metre (or per MPa).
 * Constraints: characteristic strength at the brief's reliability, the exposure
 * class limits on w/b and binder content, a workable paste volume, and at least
 * 15% CEM I for robustness. Cost and carbon budgets are optional caps.
 *
 * Method: deterministic Latin-hypercube-style random search followed by a
 * pattern search around the best candidates. No black-box ML, no server.
 */
import { MATERIALS } from './materials';
import { effRatio, fastEval, requiredEffRatio, scmSum, workabilityFloor, zFor, SIGMA_LN_MODEL, type Brief, type Lib, type MixInput, type ScmFractions } from './engine';

export interface Solution {
  input: MixInput;
  fcCyl: number;
  carbon: number;
  cost: number;
}

export interface OptimiseResult {
  best: Solution | null;
  baseline: Solution | null;
  frontier: { fck: number; carbon: number; solution: Solution }[];
  cloud: { fc: number; carbon: number }[];
  evaluated: number;
  feasible: number;
  ms: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EMPTY: ScmFractions = { slag: 0, flyash: 0, clay: 0, limestone: 0, sf: 0 };

function airFor(brief: Brief) {
  return brief.exposure.airEntrained ? 0.055 : 0.02;
}

function toSolution(input: MixInput, brief: Brief, lib: Lib): Solution {
  const e = fastEval(input, brief, lib);
  return { input, fcCyl: e.fcCyl, carbon: e.carbon, cost: e.cost };
}

/** Random feasible-ish candidate in the search box. */
function sample(rand: () => number, brief: Brief, scmOnly: boolean): MixInput {
  const spDosePct = rand() * 2.8;

  let f: ScmFractions = { ...EMPTY };
  if (scmOnly) {
    const w = [rand(), rand(), rand(), rand()].map((x) => Math.pow(x, 1.6));
    const total = w[0] + w[1] + w[2] + w[3] || 1;
    const cap = 0.45 + 0.28 * rand();
    const scale = cap / total;
    f = {
      slag: Math.min(0.7, w[0] * scale),
      flyash: Math.min(0.5, w[1] * scale),
      clay: Math.min(0.45, w[2] * scale),
      limestone: Math.min(0.15, w[3] * scale),
      sf: rand() < 0.3 ? rand() * 0.06 : 0,
    };
    const s = scmSum(f);
    if (s > 0.78) {
      const k = 0.78 / s;
      (Object.keys(f) as (keyof ScmFractions)[]).forEach((key) => { f[key] *= k; });
    }
  }
  // binder must be large enough to fill a workable paste volume at this w/b
  let vPerKg = 0;
  for (const key of ['cem', 'slag', 'flyash', 'clay', 'limestone', 'sf'] as const) {
    const frac = key === 'cem' ? Math.max(0, 1 - scmSum(f)) : f[key];
    vPerKg += frac / (1000 * MATERIALS[key].density);
  }
  const pasteFloor = 0.255;
  const binderMin = pasteFloor / Math.max(1e-6, vPerKg + (0.26 + 0.12) / 2000 + spDosePct / 100 / 1060);
  const binder = Math.max(260 + rand() * 240, binderMin * (1 + rand() * 0.25));
  const floor = Math.max(0.28, workabilityFloor(f, spDosePct));
  const maxWb = Math.min(0.58, brief.exposure.maxWb);
  const sigmaLn = Math.sqrt(Math.pow(brief.modelAllowance * SIGMA_LN_MODEL, 2) + Math.pow(brief.sigmaProd, 2));
  const required = brief.fckCyl * Math.exp(zFor(brief.reliability) * sigmaLn);
  const wbLimit = effRatio(f) / requiredEffRatio(required);
  let wb: number;
  if (rand() < 0.12) {
    wb = floor + rand() * Math.max(0.001, maxWb - floor);
  } else {
    wb = Math.min(wbLimit, maxWb) * (1 - rand() * 0.02);
  }
  wb = Math.max(0.26, Math.min(wb, maxWb));
  return {
    binderKg: binder,
    wb,
    fractions: f,
    spDosePct,
    coarseFrac: 0.55 + rand() * 0.1,
    air: airFor(brief),
  };
}

/** Pattern search around a candidate, shrinking steps until convergence. */
function refine(start: MixInput, brief: Brief, lib: Lib, iters = 9, freezeScm = false): Solution {
  let best = start;
  let bestVal = fastEval(best, brief, lib);
  const steps = { binder: 24, wb: 0.012, frac: 0.05, sp: 0.35 };
  for (let i = 0; i < iters; i++) {
    let improved = true;
    let guard = 0;
    while (improved && guard++ < 60) {
      improved = false;
      const trials: MixInput[] = [];
      const push = (patch: Partial<MixInput>) => trials.push({ ...best, ...patch });
      for (const d of [-steps.binder, steps.binder]) {
        push({ binderKg: clamp(best.binderKg + d, 240, 560) });
      }
      for (const d of [-steps.wb, steps.wb]) {
        push({ wb: clamp(best.wb + d, 0.28, Math.min(0.6, brief.exposure.maxWb)) });
      }
      for (const d of [-steps.sp, steps.sp]) {
        push({ spDosePct: clamp(best.spDosePct + d, 0, 2.8) });
      }
      if (!freezeScm) {
        for (const key of ['slag', 'flyash', 'clay', 'limestone', 'sf'] as (keyof ScmFractions)[]) {
          for (const d of [-steps.frac, steps.frac]) {
            const cap = key === 'limestone' ? 0.15 : key === 'sf' ? 0.06 : key === 'clay' ? 0.45 : key === 'flyash' ? 0.5 : 0.7;
            const f = { ...best.fractions, [key]: clamp(best.fractions[key] + d, 0, cap) };
            if (scmSum(f) <= 0.8) push({ fractions: f });
          }
        }
      }
      for (const t of trials) {
        const e = fastEval(t, brief, lib);
        if (e.feasible && e.carbon < bestVal.carbon - 1e-6) {
          best = t; bestVal = e; improved = true;
        }
      }
    }
    steps.binder *= 0.55; steps.wb *= 0.55; steps.frac *= 0.5; steps.sp *= 0.55;
  }
  const cleaned: MixInput = {
    ...best,
    fractions: {
      slag: best.fractions.slag >= 0.01 ? best.fractions.slag : 0,
      flyash: best.fractions.flyash >= 0.01 ? best.fractions.flyash : 0,
      clay: best.fractions.clay >= 0.01 ? best.fractions.clay : 0,
      limestone: best.fractions.limestone >= 0.01 ? best.fractions.limestone : 0,
      sf: best.fractions.sf >= 0.01 ? best.fractions.sf : 0,
    },
  };
  const floor = workabilityFloor(cleaned.fractions, cleaned.spDosePct);
  let repaired = cleaned;
  for (let i = 0; i < 40 && !fastEval(repaired, brief, lib).feasible; i++) {
    const next = { ...repaired, wb: Math.max(floor, repaired.wb - 0.002) };
    if (Math.abs(next.wb - repaired.wb) < 1e-9) break;
    repaired = next;
  }
  if (!fastEval(repaired, brief, lib).feasible) repaired = best;
  return toSolution(repaired, brief, lib);
}

function clamp(v: number, lo: number, hi: number) { return Math.min(hi, Math.max(lo, v)); }

export function search(
  brief: Brief, lib: Lib,
  opts: { samples?: number; seed?: number; scmOnly?: boolean } = {},
): { best: Solution | null; cloud: { fc: number; carbon: number }[]; evaluated: number; feasible: number } {
  const rand = mulberry32(opts.seed ?? 20261226);
  const n = opts.samples ?? 24000;
  const keep: { input: MixInput; carbon: number }[] = [];
  const cloud: { fc: number; carbon: number }[] = [];
  let evaluated = 0; let feasible = 0;
  for (let i = 0; i < n; i++) {
    const input = sample(rand, brief, opts.scmOnly !== false);
    const e = fastEval(input, brief, lib);
    evaluated++;
    if (e.feasible) {
      feasible++;
      keep.push({ input, carbon: e.carbon });
      if (i % 3 === 0 && cloud.length < 520) cloud.push({ fc: e.fcCyl, carbon: e.carbon });
    }
  }
  if (!keep.length) return { best: null, cloud, evaluated, feasible };
  keep.sort((a, b) => a.carbon - b.carbon);
  let best: Solution | null = null;
  for (const c of keep.slice(0, 24)) {
    const r = refine(c.input, brief, lib, 9, opts.scmOnly === false);
    if (!best || r.carbon < best.carbon) best = r;
  }
  return { best, cloud, evaluated, feasible };
}

export function optimise(brief: Brief, lib: Lib, opts: { samples?: number; seed?: number } = {}): OptimiseResult {
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const main = search(brief, lib, { samples: opts.samples ?? 30000, seed: opts.seed ?? 20261226 });
  const baseline = search(brief, lib, { samples: 9000, seed: 7, scmOnly: false });

  const frontier: OptimiseResult['frontier'] = [];
  for (const fck of [20, 25, 30, 35, 40, 45, 50]) {
    const sub: Brief = { ...brief, fckCyl: fck };
    const r = search(sub, lib, { samples: 14000, seed: 100 + fck, scmOnly: true });
    if (r.best) frontier.push({ fck, carbon: r.best.carbon, solution: r.best });
  }
  const t1 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  return {
    best: main.best,
    baseline: baseline.best,
    frontier,
    cloud: main.cloud,
    evaluated: main.evaluated + baseline.evaluated,
    feasible: main.feasible,
    ms: Math.round(t1 - t0),
  };
}

/** Default mix shown on first load: a realistic 50% GGBS C30/37. */
export function defaultMix(): MixInput {
  return {
    binderKg: 420,
    wb: 0.358,
    fractions: { slag: 0.5, flyash: 0, clay: 0, limestone: 0, sf: 0 },
    spDosePct: 1.9,
    coarseFrac: 0.6,
    air: 0.02,
  };
}

export const PRESETS: { key: string; label: string; note: string; mix: MixInput }[] = [
  {
    key: 'opc', label: 'CEM I reference', note: '100% Portland cement',
    mix: { binderKg: 400, wb: 0.415, fractions: { ...EMPTY }, spDosePct: 0.9, coarseFrac: 0.6, air: 0.02 },
  },
  {
    key: 'ggbs', label: 'GGBS 50%', note: 'Slag at half the binder',
    mix: { binderKg: 420, wb: 0.358, fractions: { ...EMPTY, slag: 0.5 }, spDosePct: 1.9, coarseFrac: 0.6, air: 0.02 },
  },
  {
    key: 'flyash', label: 'Fly ash 30%', note: 'Class F ash at 30%',
    mix: { binderKg: 410, wb: 0.35, fractions: { ...EMPTY, flyash: 0.3 }, spDosePct: 1.4, coarseFrac: 0.6, air: 0.02 },
  },
  {
    key: 'lc3', label: 'LC3 55%', note: 'Calcined clay 40% + limestone 15%',
    mix: { binderKg: 420, wb: 0.36, fractions: { ...EMPTY, clay: 0.4, limestone: 0.15 }, spDosePct: 1.8, coarseFrac: 0.6, air: 0.02 },
  },
];
