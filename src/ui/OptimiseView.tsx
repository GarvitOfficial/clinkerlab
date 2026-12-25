import { massesFromInput, type Brief, type MixResult } from '../model/engine';
import type { OptimiseResult } from '../model/optimise';
import { ParetoChart } from './Charts';
import { MATERIALS, STRENGTH_CLASSES, type MaterialKey } from '../model/materials';

const f0 = (n: number) => n.toFixed(0);
const f1 = (n: number) => n.toFixed(1);
const BINDER: MaterialKey[] = ['cem', 'slag', 'flyash', 'clay', 'limestone', 'sf'];

export function OptimiseView({ opt, running, brief, current, onApply }: {
  opt: OptimiseResult | null; running: boolean; brief: Brief; current: MixResult; onApply: () => void;
}) {
  const saving = opt?.best && opt.baseline ? (1 - opt.best.carbon / opt.baseline.carbon) * 100 : null;
  const best = opt?.best;
  const masses = best ? massesFromInput(best.input) : null;

  return (
    <div className="shell">
      <div className="view-head">
        <div>
          <div className="eyebrow">Optimiser</div>
          <h2>The lowest-carbon mix<br /><em>that still passes.</em></h2>
          <p className="view-sub" style={{ marginTop: 14 }}>
            A constrained search over binder composition, water/binder ratio and admixture dose. Every
            candidate is checked against the strength class at the brief's reliability, the exposure
            limits, a workable paste volume and a 15% minimum CEM I share.
          </p>
        </div>
        <div className="panel" style={{ margin: 0 }}>
          <div className="panel-head"><span className="panel-title">Search</span>
            <span className="panel-note">{running ? <><span className="spinner" />running</> : 'complete'}</span>
          </div>
          <div className="panel-body tight">
            <div className="rowline"><span>Mixes evaluated</span><b>{opt ? opt.evaluated.toLocaleString() : '—'}</b></div>
            <div className="rowline"><span>Feasible candidates</span><b>{opt ? opt.feasible.toLocaleString() : '—'}</b></div>
            <div className="rowline"><span>Solve time</span><b>{opt ? `${opt.ms} ms` : '—'}</b></div>
            <div className="rowline"><span>Objective</span><b>min CO₂e/m³</b></div>
            <div className="rowline"><span>Target</span><b>{brief.strengthKey} · {(brief.reliability * 100).toFixed(0)}%</b></div>
          </div>
        </div>
      </div>

      {!best && (
        <div className="panel">
          <div className="panel-body">
            {running ? <span className="muted"><span className="spinner" />Searching the design space…</span>
              : <span className="muted">No feasible mix for this brief. Relax the carbon or cost cap, or move to a lower exposure class.</span>}
          </div>
        </div>
      )}

      {best && masses && (
        <>
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Recommended mix · {brief.strengthKey} · {brief.exposure.key}</span>
              <span className="chip accent">{(brief.reliability * 100).toFixed(0)}% reliability</span>
            </div>
            <div className="panel-body">
              <div className="kpis" style={{ border: 0 }}>
                <div className="kpi" style={{ paddingLeft: 0 }}>
                  <div className="stat-label">Embodied carbon</div>
                  <div className="stat-value">{f0(best.carbon)}<small>kg CO₂e/m³</small></div>
                  <div className="stat-sub">{saving != null ? `${saving > 0 ? '−' : '+'}${Math.abs(saving).toFixed(0)}% vs CEM I at equal strength` : ''}</div>
                </div>
                <div className="kpi">
                  <div className="stat-label">Predicted strength</div>
                  <div className="stat-value">{f1(best.fcCyl)}<small>MPa</small></div>
                  <div className="stat-sub">cylinder, 28 days</div>
                </div>
                <div className="kpi">
                  <div className="stat-label">Binder</div>
                  <div className="stat-value">{f0(best.input.binderKg)}<small>kg/m³</small></div>
                  <div className="stat-sub">w/b {best.input.wb.toFixed(3)}</div>
                </div>
                <div className="kpi">
                  <div className="stat-label">Cost</div>
                  <div className="stat-value">${f1(best.cost)}<small>/m³</small></div>
                  <div className="stat-sub">{opt?.baseline ? `CEM I baseline $${f1(opt.baseline.cost)}` : ''}</div>
                </div>
              </div>
              <div className="hr" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
                <div>
                  <div className="stat-label">Binder make-up</div>
                  <div style={{ fontFamily: 'var(--mono)', fontSize: 12.5, marginTop: 4 }}>
                    {BINDER.filter((k) => masses[k] > best.input.binderKg * 0.01).map((k) => `${MATERIALS[k].short} ${f0(masses[k])}`).join(' · ')}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-3)', marginTop: 4 }}>
                    Superplasticiser {best.input.spDosePct.toFixed(2)}% of binder · air {(best.input.air * 100).toFixed(1)}%
                  </div>
                </div>
                <button className="btn" onClick={onApply}>Apply to design</button>
              </div>
              <div style={{ display: 'flex', height: 22, marginTop: 14, border: '1px solid var(--line-2)' }}>
                {BINDER.map((k) => {
                  const w = (masses[k] / best.input.binderKg) * 100;
                  if (w < 0.4) return null;
                  return <div key={k} title={`${MATERIALS[k].short} ${masses[k].toFixed(0)} kg`} style={{ width: `${w}%`, background: MATERIALS[k].color }} />;
                })}
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Carbon floor vs strength</span>
              <span className="panel-note">{opt!.frontier.length} of 7 classes reachable</span>
            </div>
            <div className="panel-body">
              <ParetoChart opt={opt!} current={{ fc: current.fc28Cyl, carbon: current.carbon }} />
              <div className="fig-cap">
                <span>Fig. 02 — every dot is a feasible mix found by the search; the line is the lowest carbon at each strength class</span>
                <span>dots = search cloud</span>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Frontier by strength class</span>
              <span className="panel-note">{opt!.frontier.length} of 7 strength classes</span>
            </div>
            <div className="panel-body">
              <table className="tbl">
                <thead>
                  <tr><th>Class</th><th>kg CO₂e/m³</th><th>MPa</th><th>Binder</th><th>w/b</th><th>GGBS</th><th>Fly ash</th><th>Clay</th><th>Lime</th></tr>
                </thead>
                <tbody>
                  {opt!.frontier.map((f) => {
                    const fr = f.solution.input.fractions;
                    return (
                      <tr key={f.fck}>
                        <td>{STRENGTH_CLASSES.find((s) => s.fckCyl === f.fck)?.key ?? `C${f.fck}`}</td>
                        <td>{f0(f.carbon)}</td>
                        <td>{f1(f.solution.fcCyl)}</td>
                        <td>{f0(f.solution.input.binderKg)}</td>
                        <td>{f.solution.input.wb.toFixed(3)}</td>
                        <td>{f0(fr.slag * 100)}%</td>
                        <td>{f0(fr.flyash * 100)}%</td>
                        <td>{f0(fr.clay * 100)}%</td>
                        <td>{f0(fr.limestone * 100)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p style={{ fontSize: 11.5, color: 'var(--ink-3)', marginTop: 12, marginBottom: 0 }}>
                The floor rises with strength because what binds the search is the water/binder ratio, not
                the binder quantity: a stronger mix needs less water per kilogram of binder, and the cheapest
                carbon saving is the last kilogram of clinker removed while w/b still passes. Classes above
                C35 sit outside the workable window at this reliability target, and the calibration itself
                stops at 82 MPa cube strength, so the search reports nothing rather than extrapolating.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
