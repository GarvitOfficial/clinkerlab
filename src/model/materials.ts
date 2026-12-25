/**
 * Material library.
 *
 * Embodied-carbon factors are cradle-to-gate (A1-A3) values in kg CO2e per kg
 * of material, taken from the ICE Database v3 (Circular Ecology, 2019) and
 * rounded. Prices are indicative 2026 bulk rates in USD per tonne and are
 * editable in the app, because they vary by region and by month.
 *
 * Strength-efficiency factors (k) describe how many kilograms of ordinary
 * Portland cement a kilogram of the material replaces at 28 days. The GGBS and
 * fly-ash factors are CALIBRATED on the UCI dataset (see src/data/calibration.json);
 * the calcined-clay, limestone and silica-fume factors are taken from the
 * literature and are flagged as such in the Method view.
 */

export type MaterialKey =
  | 'cem' | 'slag' | 'flyash' | 'clay' | 'limestone' | 'sf' | 'water' | 'aggregate' | 'sp';

export interface MaterialSpec {
  key: MaterialKey;
  name: string;
  short: string;
  /** particle density, g/cm3 (= t/m3) */
  density: number;
  /** kg CO2e per kg, cradle-to-gate A1-A3 */
  co2: number;
  /** indicative bulk price, USD per tonne */
  price: number;
  /** water demand factor relative to OPC (workability heuristic) */
  waterDemand: number;
  /** UI colour */
  color: string;
  /** strength efficiency model */
  k: { base: number; slope: number; provenance: 'calibrated' | 'literature' };
  blurb: string;
}

export const MATERIALS: Record<MaterialKey, MaterialSpec> = {
  cem: {
    key: 'cem', name: 'Portland cement (CEM I)', short: 'CEM I', density: 3.15,
    co2: 0.85, price: 125, waterDemand: 1.0, color: '#8C8371',
    k: { base: 1, slope: 0, provenance: 'calibrated' },
    blurb: 'The clinker carrier. ~0.85 kg CO2e per kg, and the reason concrete has a carbon problem.',
  },
  slag: {
    key: 'slag', name: 'Ground granulated blast-furnace slag', short: 'GGBS', density: 2.9,
    co2: 0.0817, price: 95, waterDemand: 0.96, color: '#5B6B7A',
    k: { base: 0.7562, slope: 0.0, provenance: 'calibrated' },
    blurb: 'Steelmaking by-product. Slow early, excellent late; cuts chloride ingress sharply.',
  },
  flyash: {
    key: 'flyash', name: 'Fly ash (Class F)', short: 'Fly ash', density: 2.3,
    co2: 0.0177, price: 40, waterDemand: 0.92, color: '#A98B5B',
    k: { base: 0.818, slope: 1.2448, provenance: 'calibrated' },
    blurb: 'Coal-combustion pozzolan. Cheap and low-carbon, but its strength credit fades above ~40% replacement.',
  },
  clay: {
    key: 'clay', name: 'Calcined clay (metakaolin-rich)', short: 'Calcined clay', density: 2.6,
    co2: 0.3, price: 115, waterDemand: 1.18, color: '#B5543A',
    k: { base: 1.0, slope: 0.15, provenance: 'literature' },
    blurb: 'Limestone-calcined-clay cement (LC3) chemistry. Abundant worldwide; needs more water and superplasticiser.',
  },
  limestone: {
    key: 'limestone', name: 'Limestone filler', short: 'Limestone', density: 2.71,
    co2: 0.0274, price: 35, waterDemand: 0.97, color: '#C9BFA8',
    k: { base: 0.2, slope: 0.0, provenance: 'literature' },
    blurb: 'Filler, not a binder on its own, but it reacts with calcined clay and packs the paste.',
  },
  sf: {
    key: 'sf', name: 'Silica fume', short: 'Silica fume', density: 2.2,
    co2: 0.028, price: 780, waterDemand: 1.35, color: '#6E6A63',
    k: { base: 2.2, slope: 0.0, provenance: 'literature' },
    blurb: 'Very reactive microsilica. Small doses buy strength and durability; it drinks water.',
  },
  water: {
    key: 'water', name: 'Mixing water', short: 'Water', density: 1.0,
    co2: 0.0003, price: 3, waterDemand: 1, color: '#8FA9B8',
    k: { base: 0, slope: 0, provenance: 'calibrated' }, blurb: 'Water.',
  },
  aggregate: {
    key: 'aggregate', name: 'Crushed aggregate (SSD)', short: 'Aggregate', density: 2.65,
    co2: 0.0075, price: 22, waterDemand: 1, color: '#7A7568',
    k: { base: 0, slope: 0, provenance: 'calibrated' }, blurb: 'Coarse and fine aggregate, batched by absolute volume.',
  },
  sp: {
    key: 'sp', name: 'Superplasticiser (PCE)', short: 'Superplasticiser', density: 1.06,
    co2: 2.0, price: 2600, waterDemand: 1, color: '#3F3B33',
    k: { base: 0, slope: 0, provenance: 'calibrated' },
    blurb: 'Polycarboxylate ether. Buys workability without water, at a real carbon cost per kilogram.',
  },
};

/** Cradle-to-gate transport, kg CO2e per tonne-kilometre (DEFRA/BEIS freight factor, HGV average laden). */
export const TRANSPORT_FACTOR = 0.105;

export const BINDER_KEYS: MaterialKey[] = ['cem', 'slag', 'flyash', 'clay', 'limestone', 'sf'];
export const SCM_KEYS: MaterialKey[] = ['slag', 'flyash', 'clay', 'limestone', 'sf'];

export interface ExposureSpec {
  key: string;
  label: string;
  maxWb: number;
  minBinder: number;
  /** minimum characteristic cylinder strength, MPa */
  minFck: number;
  airEntrained: boolean;
  note: string;
}

/**
 * Indicative limiting values for 50-year design life, adapted from the
 * informative tables of EN 206-1:2013 (Table F.1). National annexes differ and
 * a real specification always governs: the app states this next to the check.
 */
export const EXPOSURES: ExposureSpec[] = [
  { key: 'X0', label: 'X0 · no corrosion risk', maxWb: 0.65, minBinder: 240, minFck: 20, airEntrained: false, note: 'Dry or permanently wet interior concrete.' },
  { key: 'XC1', label: 'XC1 · dry or permanently wet', maxWb: 0.65, minBinder: 260, minFck: 20, airEntrained: false, note: 'Reinforced concrete inside dry buildings.' },
  { key: 'XC2', label: 'XC2 · wet, rarely dry', maxWb: 0.6, minBinder: 280, minFck: 25, airEntrained: false, note: 'Foundations, retaining walls, buried elements.' },
  { key: 'XC3', label: 'XC3 · moderate humidity', maxWb: 0.55, minBinder: 280, minFck: 30, airEntrained: false, note: 'Sheltered exterior concrete, car parks.' },
  { key: 'XC4', label: 'XC4 · cyclic wet and dry', maxWb: 0.5, minBinder: 300, minFck: 30, airEntrained: false, note: 'Slabs, kerbs, parapets exposed to rain.' },
  { key: 'XD1', label: 'XD1 · chlorides, moderate', maxWb: 0.5, minBinder: 300, minFck: 30, airEntrained: false, note: 'De-icing salt spray, bridge decks.' },
  { key: 'XD2', label: 'XD2 · chlorides, wet and dry', maxWb: 0.45, minBinder: 320, minFck: 35, airEntrained: false, note: 'Car park decks, splash zones.' },
  { key: 'XS1', label: 'XS1 · seawater, airborne salt', maxWb: 0.5, minBinder: 300, minFck: 30, airEntrained: false, note: 'Coastal structures above the splash zone.' },
  { key: 'XS2', label: 'XS2 · seawater, submerged', maxWb: 0.45, minBinder: 320, minFck: 35, airEntrained: false, note: 'Marine structures in permanent contact.' },
  { key: 'XS3', label: 'XS3 · seawater, splash zone', maxWb: 0.45, minBinder: 340, minFck: 35, airEntrained: false, note: 'Tidal and splash zones: the harshest case.' },
  { key: 'XF1', label: 'XF1 · freeze-thaw, moderate', maxWb: 0.55, minBinder: 300, minFck: 30, airEntrained: true, note: 'Vertical surfaces exposed to rain and frost.' },
  { key: 'XF2', label: 'XF2 · freeze-thaw + de-icing', maxWb: 0.55, minBinder: 300, minFck: 25, airEntrained: true, note: 'Road and bridge decks.' },
];

export interface StrengthClass {
  key: string;
  fckCyl: number;
  fckCube: number;
}

export const STRENGTH_CLASSES: StrengthClass[] = [
  { key: 'C20/25', fckCyl: 20, fckCube: 25 },
  { key: 'C25/30', fckCyl: 25, fckCube: 30 },
  { key: 'C30/37', fckCyl: 30, fckCube: 37 },
  { key: 'C35/45', fckCyl: 35, fckCube: 45 },
  { key: 'C40/50', fckCyl: 40, fckCube: 50 },
  { key: 'C45/55', fckCyl: 45, fckCube: 55 },
  { key: 'C50/60', fckCyl: 50, fckCube: 60 },
];
