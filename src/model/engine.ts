/**
 * ClinkerLab engine: batch weights -> strength, carbon, cost, durability.
 *
 * Everything here is pure arithmetic on published engineering models, so the
 * app can run entirely in the browser with no server and no hidden state.
 */
import calibration from '../data/calibration.json';
import {
  MATERIALS, TRANSPORT_FACTOR, SCM_KEYS,
  type MaterialKey, type ExposureSpec,
} from './materials';

export const CAL = calibration;
const C = calibration.coefficients;

/** Model coefficients (calibrated; see src/data/calibration.json). */
export const COEF = {
  A: C.A, a0: C.a0, n: C.n,
  kS0: C.kS0, bS: C.bS, kF0: C.kF0, bF: C.bF,
  aa0: C.aa0, aa1: C.aa1, bb0: C.bb0, bb1: C.bb1,
};

export interface LibEntry { co2: number; price: number; density: number }
export type Lib = Record<MaterialKey, LibEntry>;

export function defaultLib(): Lib {
  const out = {} as Lib;
  (Object.keys(MATERIALS) as MaterialKey[]).forEach((k) => {
    out[k] = { co2: MATERIALS[k].co2, price: MATERIALS[k].price, density: MATERIALS[k].density };
  });
  return out;
}

export type ScmFractions = Record<'slag' | 'flyash' | 'clay' | 'limestone' | 'sf', number>;

export interface MixInput {
  binderKg: number;
  wb: number;
  fractions: ScmFractions;
  /** superplasticiser dose, % of binder mass */
  spDosePct: number;
  /** mass fraction of aggregate that is coarse */
  coarseFrac: number;
  /** air content, volume fraction */
  air: number;
}

export interface Brief {
  fckCyl: number;
  strengthKey: string;
  exposure: ExposureSpec;
  reliability: number;
  coverMm: number;
  transportKm: number;
  /** how much of the model's measured error to carry as a design allowance, 0..1 */
  modelAllowance: number;
  /** log-standard-deviation of production variability */
  sigmaProd: number;
  carbonBudget: number | null;
  costCeiling: number | null;
}

export const SIGMA_LN_MODEL = calibration.metrics.sigma_ln;

export const DEFAULT_BRIEF: Brief = {
  fckCyl: 30,
  strengthKey: 'C30/37',
  exposure: { key: 'XC4', label: 'XC4 · cyclic wet and dry', maxWb: 0.5, minBinder: 300, minFck: 30, airEntrained: false, note: '' },
  reliability: 0.90,
  coverMm: 40,
  transportKm: 60,
  modelAllowance: 0.5,
  sigmaProd: 0.08,
  carbonBudget: null,
  costCeiling: null,
};

/* ------------------------------------------------------------------ maths */

export function normCdf(z: number): number {
  // Abramowitz & Stegun 26.2.17
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

export function erf(x: number): number {
  const s = Math.sign(x); const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

/** Inverse error function by bisection (fast enough, and exact to 1e-9). */
export function erfinv(y: number): number {
  let lo = -6, hi = 6;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (erf(mid) < y) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export function zFor(p: number): number {
  let lo = -6, hi = 6;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (normCdf(mid) < p) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/* -------------------------------------------------------------- strength */

export function scmSum(f: ScmFractions): number {
  return f.slag + f.flyash + f.clay + f.limestone + f.sf;
}

export function efficiency(key: MaterialKey, fractionOfBinder: number, lib: Lib): number {
  const spec = MATERIALS[key];
  const k = Math.max(0, spec.k.base * (1 - spec.k.slope * fractionOfBinder));
  return k;
}

export function effectiveBinder(m: Record<MaterialKey, number>, lib: Lib): number {
  let eff = m.cem;
  for (const key of SCM_KEYS) eff += efficiency(key, m[key] / (m.cem + sumScmMass(m)), lib) * m[key];
  return eff;
}

function sumScmMass(m: Record<MaterialKey, number>): number {
  return SCM_KEYS.reduce((a, k) => a + m[k], 0);
}

/** 28-day cube strength, MPa. Abrams/Bolomey law on the effective water/binder ratio. */
export function strength28Cube(effBinderKg: number, waterKg: number): number {
  const x = Math.max(effBinderKg / Math.max(waterKg, 1) - COEF.a0, 1e-3);
  return COEF.A * Math.pow(x, COEF.n);
}

/** Age factor relative to 28 days. SCM-rich mixes gain later, lose early. */
export function ageFactor(ageDays: number, scmFraction: number): number {
  const aa = COEF.aa0 + COEF.aa1 * scmFraction;
  const bb = COEF.bb0 + COEF.bb1 * scmFraction;
  const norm = (COEF.aa0 + COEF.aa1 * scmFraction + 28 * (COEF.bb0 + COEF.bb1 * scmFraction)) / 28;
  return (ageDays / (aa + bb * ageDays)) * norm;
}

/** Effective-binder ratio B_eff/B for a set of SCM fractions. */
export function effRatio(f: ScmFractions): number {
  let eff = Math.max(0, 1 - scmSum(f));
  for (const key of SCM_KEYS) eff += efficiency(key, f[key as keyof ScmFractions] ?? 0, defaultLib()) * (f[key as keyof ScmFractions] ?? 0);
  return eff;
}

/** B_eff/W that the model needs to reach a given characteristic cylinder strength. */
export function requiredEffRatio(fcCyl: number): number {
  const cube = fcCyl / 0.8;
  return Math.pow(Math.max(cube, 1) / COEF.A, 1 / COEF.n) + COEF.a0;
}

/** Minimum water/binder ratio that still gives a placeable mix at a given SP dose. */
export function workabilityFloor(f: ScmFractions, spDosePct: number): number {
  const s = scmSum(f);
  const cem = Math.max(0, 1 - s);
  const demand = cem * MATERIALS.cem.waterDemand + f.slag * MATERIALS.slag.waterDemand
    + f.flyash * MATERIALS.flyash.waterDemand + f.clay * MATERIALS.clay.waterDemand
    + f.limestone * MATERIALS.limestone.waterDemand + f.sf * MATERIALS.sf.waterDemand;
  return 0.40 * demand - 0.035 * spDosePct;
}

/* ------------------------------------------------------------ durability */

export interface Durability {
  chlorideYears: number;
  carbonationDepth50: number;
  carbonationMargin: number;
  dApparent: number;
}

/**
 * Time to depassivation by chloride ingress, from Fick's second law with an
 * error-function solution (fib Model Code 2010 / DuraCrete form):
 *   C(x,t) = Cs * erfc(x / (2 sqrt(D t)))
 * solved for the time at which C reaches the critical threshold at cover depth.
 * D_apparent is a comparative indicator, calibrated so that a well-made OPC mix
 * at w/b 0.45 and 40 mm cover gives roughly 35-40 years, in line with field data.
 */
export function chlorideServiceLife(wb: number, scm: number, f: ScmFractions, coverMm: number): { years: number; d: number } {
  const D = 2.5e-13
    * Math.exp(6 * (wb - 0.45))
    * Math.exp(-2.2 * f.slag - 1.6 * f.flyash - 1.8 * f.clay - 3.0 * f.sf);
  const Cs = 0.6;   // surface chloride, % by mass of binder
  const Ccrit = 0.05; // corrosion threshold, % by mass of binder
  const inv = erfinv(1 - Ccrit / Cs);
  const tSec = Math.pow(coverMm / 1000, 2) / (4 * D * inv * inv);
  return { years: tSec / 3.156e7, d: D };
}

/** Carbonation depth, mm, x = k sqrt(t); k grows with w/b and with SCM content. */
export function carbonationDepth(wb: number, scmFraction: number, years: number): number {
  const k = 6.0 * Math.sqrt(Math.max(wb - 0.2, 0.02)) * (1 + 0.9 * scmFraction);
  return k * Math.sqrt(years);
}

/* ---------------------------------------------------------------- result */

export interface Check { id: string; label: string; ok: boolean; detail: string; hard: boolean }

export interface MixResult {
  masses: Record<MaterialKey, number>;
  binder: number;
  water: number;
  wb: number;
  effBinder: number;
  fc28Cube: number;
  fc28Cyl: number;
  gain: { t: number; fc: number }[];
  carbon: number;
  carbonMaterials: number;
  carbonTransport: number;
  carbonByMaterial: { key: MaterialKey; kg: number; carbon: number }[];
  carbonPerMpa: number;
  cost: number;
  pasteVolume: number;
  aggregateKg: number;
  aggregateVolume: number;
  coarseKg: number;
  fineKg: number;
  spDosePct: number;
  durability: Durability;
  reliability: number;
  sigmaLn: number;
  requiredMeanCyl: number;
  checks: Check[];
  valid: boolean;
}

export function massesFromInput(input: MixInput): Record<MaterialKey, number> {
  const B = input.binderKg;
  const f = input.fractions;
  const s = scmSum(f);
  const m = {} as Record<MaterialKey, number>;
  m.slag = B * f.slag;
  m.flyash = B * f.flyash;
  m.clay = B * f.clay;
  m.limestone = B * f.limestone;
  m.sf = B * f.sf;
  m.cem = Math.max(0, B * (1 - s));
  m.water = input.wb * B;
  m.sp = (input.spDosePct / 100) * B;
  m.aggregate = 0;
  return m;
}

export function computeMix(input: MixInput, brief: Brief, lib: Lib): MixResult {
  const m = massesFromInput(input);
  const binder = input.binderKg;
  const scmFrac = scmSum(input.fractions);
  const eff = effectiveBinder(m, lib);
  const fc28Cube = strength28Cube(eff, m.water);
  const fc28Cyl = 0.8 * fc28Cube;

  // absolute volume batching
  const vBinder = (['cem', ...SCM_KEYS] as MaterialKey[]).reduce((a, k) => a + m[k] / (1000 * lib[k].density), 0);
  const vWater = m.water / 1000;
  const vSp = m.sp / (1000 * lib.sp.density);
  const vAgg = 1 - vBinder - vWater - vSp - input.air;
  const aggKg = Math.max(0, vAgg) * 1000 * lib.aggregate.density;
  m.aggregate = aggKg;
  const pasteVolume = vBinder + vWater + vSp;

  // carbon
  let carbonMaterials = 0;
  const carbonByMaterial: { key: MaterialKey; kg: number; carbon: number }[] = [];
  (['cem', ...SCM_KEYS, 'water', 'aggregate', 'sp'] as MaterialKey[]).forEach((k) => {
    const c = m[k] * lib[k].co2;
    carbonMaterials += c;
    carbonByMaterial.push({ key: k, kg: m[k], carbon: c });
  });
  const totalMass = (['cem', ...SCM_KEYS, 'water', 'aggregate', 'sp'] as MaterialKey[]).reduce((a, k) => a + m[k], 0);
  const carbonTransport = totalMass * (brief.transportKm * TRANSPORT_FACTOR / 1000);
  const carbon = carbonMaterials + carbonTransport;

  const cost = (['cem', ...SCM_KEYS, 'water', 'aggregate', 'sp'] as MaterialKey[]).reduce((a, k) => a + m[k] * lib[k].price / 1000, 0);

  // reliability
  const sigmaLn = Math.sqrt(Math.pow(brief.modelAllowance * SIGMA_LN_MODEL, 2) + Math.pow(brief.sigmaProd, 2));
  const reliability = normCdf(Math.log(Math.max(fc28Cyl, 1e-6) / brief.fckCyl) / sigmaLn);
  const requiredMeanCyl = brief.fckCyl * Math.exp(zFor(brief.reliability) * sigmaLn);

  const chlor = chlorideServiceLife(input.wb, scmFrac, input.fractions, brief.coverMm);
  const carb50 = carbonationDepth(input.wb, scmFrac, 50);
  const durability: Durability = {
    chlorideYears: chlor.years,
    carbonationDepth50: carb50,
    carbonationMargin: brief.coverMm - 10 - carb50,
    dApparent: chlor.d,
  };

  const gain = [1, 3, 7, 14, 28, 56, 90, 180, 365].map((t) => ({
    t, fc: fc28Cyl * ageFactor(t, scmFrac),
  }));

  const checks: Check[] = [];
  checks.push({
    id: 'strength', label: 'Strength class', hard: true,
    ok: reliability >= brief.reliability,
    detail: `P(fc ≥ ${brief.fckCyl} MPa) = ${(reliability * 100).toFixed(1)}% vs ${(brief.reliability * 100).toFixed(0)}% target`,
  });
  checks.push({
    id: 'wb', label: 'Max w/b', hard: true,
    ok: input.wb <= brief.exposure.maxWb + 1e-9,
    detail: `${input.wb.toFixed(3)} vs ${brief.exposure.maxWb.toFixed(2)} (${brief.exposure.key})`,
  });
  checks.push({
    id: 'binder', label: 'Min binder', hard: true,
    ok: binder >= brief.exposure.minBinder - 1e-9,
    detail: `${binder.toFixed(0)} vs ${brief.exposure.minBinder} kg/m³ (${brief.exposure.key})`,
  });
  checks.push({
    id: 'paste', label: 'Paste volume', hard: false,
    ok: pasteVolume >= 0.255 && vAgg > 0.55,
    detail: `${(pasteVolume * 100).toFixed(1)}% paste, ${(vAgg * 100).toFixed(1)}% aggregate`,
  });
  checks.push({
    id: 'work', label: 'Workability', hard: true,
    ok: input.wb >= workabilityFloor(input.fractions, input.spDosePct) - 1e-9,
    detail: `w/b ${input.wb.toFixed(3)} vs floor ${workabilityFloor(input.fractions, input.spDosePct).toFixed(3)} at ${input.spDosePct.toFixed(1)}% SP`,
  });
  checks.push({
    id: 'cement', label: 'CEM I share', hard: false,
    ok: m.cem / binder >= 0.15 - 1e-9,
    detail: `${((m.cem / binder) * 100).toFixed(0)}% of binder (min 15% for robustness)`,
  });
  checks.push({
    id: 'chloride', label: 'Chloride initiation', hard: false,
    ok: durability.chlorideYears >= 50,
    detail: `${durability.chlorideYears.toFixed(0)} years to depassivation at ${brief.coverMm} mm cover`,
  });
  checks.push({
    id: 'carbonation', label: 'Carbonation at 50 y', hard: false,
    ok: durability.carbonationMargin >= 0,
    detail: `${durability.carbonationDepth50.toFixed(0)} mm depth vs ${Math.max(brief.coverMm - 10, 0)} mm to rebar`,
  });
  if (brief.carbonBudget != null) {
    checks.push({ id: 'carbon', label: 'Carbon budget', hard: false, ok: carbon <= brief.carbonBudget, detail: `${carbon.toFixed(0)} vs ${brief.carbonBudget.toFixed(0)} kg CO2e/m³` });
  }
  if (brief.costCeiling != null) {
    checks.push({ id: 'cost', label: 'Cost ceiling', hard: false, ok: cost <= brief.costCeiling, detail: `$${cost.toFixed(1)} vs $${brief.costCeiling.toFixed(1)} per m³` });
  }

  return {
    masses: m, binder, water: m.water, wb: input.wb, effBinder: eff,
    fc28Cube, fc28Cyl, gain, carbon, carbonMaterials, carbonTransport,
    carbonByMaterial, carbonPerMpa: carbon / Math.max(fc28Cyl, 1), cost,
    pasteVolume, aggregateKg: aggKg, aggregateVolume: Math.max(0, vAgg),
    coarseKg: aggKg * input.coarseFrac, fineKg: aggKg * (1 - input.coarseFrac),
    spDosePct: input.spDosePct, durability, reliability, sigmaLn, requiredMeanCyl,
    checks, valid: vAgg > 0.45 && pasteVolume < 0.45,
  };
}

/** Cheapest-to-evaluate subset used by the optimiser. */
export interface FastEval {
  fcCyl: number; carbon: number; cost: number; wb: number; binder: number; paste: number; feasible: boolean;
}

export function componentCount(f: ScmFractions): number {
  return (['slag', 'flyash', 'clay', 'limestone', 'sf'] as (keyof ScmFractions)[])
    .filter((k) => f[k] >= 0.02).length;
}

export function fastEval(input: MixInput, brief: Brief, lib: Lib): FastEval {
  const m = massesFromInput(input);
  const binder = input.binderKg;
  const eff = effectiveBinder(m, lib);
  const fc28Cube = strength28Cube(eff, m.water);
  const fcCyl = 0.8 * fc28Cube;

  const vBinder = (['cem', ...SCM_KEYS] as MaterialKey[]).reduce((a, k) => a + m[k] / (1000 * lib[k].density), 0);
  const vWater = m.water / 1000;
  const vSp = m.sp / (1000 * lib.sp.density);
  const vAgg = 1 - vBinder - vWater - vSp - input.air;
  const paste = vBinder + vWater + vSp;

  let carbon = 0; let cost = 0; let mass = 0;
  for (const k of ['cem', ...SCM_KEYS, 'water', 'sp'] as MaterialKey[]) {
    carbon += m[k] * lib[k].co2; cost += m[k] * lib[k].price / 1000; mass += m[k];
  }
  const aggKg = Math.max(0, vAgg) * 1000 * lib.aggregate.density;
  carbon += aggKg * lib.aggregate.co2; cost += aggKg * lib.aggregate.price / 1000; mass += aggKg;
  carbon += mass * (brief.transportKm * TRANSPORT_FACTOR / 1000);

  const sigmaLn = Math.sqrt(Math.pow(brief.modelAllowance * SIGMA_LN_MODEL, 2) + Math.pow(brief.sigmaProd, 2));
  const z = zFor(brief.reliability);
  const required = brief.fckCyl * Math.exp(z * sigmaLn);
  const scmFrac = scmSum(input.fractions);

  const feasible =
    fcCyl >= required &&
    input.wb <= brief.exposure.maxWb + 1e-9 &&
    binder >= brief.exposure.minBinder - 1e-9 &&
    paste >= 0.255 && vAgg > 0.55 &&
    m.cem / binder >= 0.15 - 1e-9 &&
    input.wb >= workabilityFloor(input.fractions, input.spDosePct) - 1e-9 &&
    (brief.carbonBudget == null || carbon <= brief.carbonBudget) &&
    (brief.costCeiling == null || cost <= brief.costCeiling) &&
    scmFrac <= 0.8 &&
    componentCount(input.fractions) <= 3;

  return { fcCyl, carbon, cost, wb: input.wb, binder, paste, feasible };
}
