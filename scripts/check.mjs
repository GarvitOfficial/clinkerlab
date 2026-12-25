// quick numeric sanity check of the default state
import { computeMix, DEFAULT_BRIEF, defaultLib } from '../src/model/engine.ts';
import { defaultMix, optimise } from '../src/model/optimise.ts';
const lib = defaultLib();
const mix = defaultMix();
const r = computeMix(mix, DEFAULT_BRIEF, lib);
console.log('default mix:', {fcCyl: r.fc28Cyl.toFixed(2), carbon: r.carbon.toFixed(0), cost: r.cost.toFixed(1), rel: (r.reliability*100).toFixed(1), req: r.requiredMeanCyl.toFixed(1), paste: (r.pasteVolume*100).toFixed(1), agg: r.aggregateKg.toFixed(0)});
console.log('checks:', r.checks.map(c=>`${c.label}:${c.ok?'ok':'FAIL'}(${c.detail})`).join(' | '));
const t0=Date.now();
const o = optimise(DEFAULT_BRIEF, lib);
console.log('opt ms', Date.now()-t0, 'best', o.best && {carbon:o.best.carbon.toFixed(0), fc:o.best.fcCyl.toFixed(1), binder:o.best.input.binderKg.toFixed(0), wb:o.best.input.wb.toFixed(3), f:o.best.input.fractions, sp:o.best.input.spDosePct.toFixed(2)});
console.log('baseline', o.baseline && {carbon:o.baseline.carbon.toFixed(0), fc:o.baseline.fcCyl.toFixed(1), wb:o.baseline.input.wb.toFixed(3), binder:o.baseline.input.binderKg.toFixed(0)});
console.log('frontier', o.frontier.map(f=>`${f.fck}:${f.carbon.toFixed(0)}`).join(' '));
console.log('cloud', o.cloud.length, 'feasible', o.feasible);
