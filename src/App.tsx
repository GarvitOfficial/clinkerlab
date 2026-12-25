import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_BRIEF, computeMix, defaultLib, type Brief, type Lib, type MixInput } from './model/engine';
import { MATERIALS, type MaterialKey } from './model/materials';
import { defaultMix, type OptimiseResult } from './model/optimise';
import { BriefPanel, LibraryPanel, MixPanel } from './ui/Controls';
import { CompositionBar, DurabilityMeter, GainChart } from './ui/Charts';
import { OptimiseView } from './ui/OptimiseView';
import { ValidationView } from './ui/ValidationView';
import { MethodView } from './ui/MethodView';
import { Sheet } from './ui/Sheet';

type View = 'design' | 'optimise' | 'validation' | 'method';

const f0 = (n: number) => n.toFixed(0);
const f1 = (n: number) => n.toFixed(1);

function readout(r: ReturnType<typeof computeMix>, brief: Brief, saving: number | null): string[] {
  const cementShare = r.masses.cem / r.binder;
  const out: string[] = [];
  out.push(`At w/b ${r.wb.toFixed(3)}, ${f0(r.binder)} kg/m³ of binder carries ${f0(r.carbon)} kg CO₂e per cubic metre${
    saving != null && saving > 0 ? `, ${f0(saving)}% below a pure CEM I mix designed for the same class` : ''}.`);
  out.push(`The model puts it at ${f1(r.fc28Cyl)} MPa cylinder strength at 28 days, ${(r.reliability * 100).toFixed(0)}% reliable against ${brief.strengthKey}.`);
  if (cementShare > 0.95) {
    out.push('With no supplementary material there is no clinker saving to show, and the chloride credit is thin.');
  } else {
    out.push(`${f0((1 - cementShare) * 100)}% of the binder is supplementary, which is where both the carbon saving and the chloride resistance come from.`);
  }
  out.push(`Chloride initiation sits at ${f0(r.durability.chlorideYears)} years and carbonation reaches ${f0(r.durability.carbonationDepth50)} mm in 50 years, against ${f0(Math.max(brief.coverMm - 10, 0))} mm of cover.`);
  const failed = r.checks.filter((c) => c.hard && !c.ok);
  if (failed.length) out.push(`It does not pass yet: ${failed.map((f) => f.label.toLowerCase()).join(', ')}.`);
  return out;
}

function Mark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
      <rect width="26" height="26" fill="#191710" />
      <circle cx="9" cy="10.5" r="4.1" fill="#c4472a" />
      <circle cx="17" cy="16.5" r="3.4" fill="#f4f1ea" />
      <circle cx="16.5" cy="7.5" r="1.6" fill="#8c8371" />
    </svg>
  );
}

export default function App() {
  const [view, setView] = useState<View>('design');
  const [brief, setBrief] = useState<Brief>(DEFAULT_BRIEF);
  const [mix, setMix] = useState<MixInput>(defaultMix());
  const [lib, setLib] = useState<Lib>(defaultLib);
  const [preset, setPreset] = useState<string | null>('ggbs');
  const [opt, setOpt] = useState<OptimiseResult | null>(null);
  const [running, setRunning] = useState(true);
  const worker = useRef<Worker | null>(null);
  const seq = useRef(0);

  const result = useMemo(() => computeMix(mix, brief, lib), [mix, brief, lib]);

  useEffect(() => {
    const w = new Worker(new URL('./optimizer.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onmessage = (e: MessageEvent<{ id: number; result?: OptimiseResult; error?: string }>) => {
      if (e.data.id !== seq.current) return;
      if (e.data.result) setOpt(e.data.result);
      setRunning(false);
    };
    return () => w.terminate();
  }, []);

  useEffect(() => {
    const id = ++seq.current;
    setRunning(true);
    const t = setTimeout(() => {
      worker.current?.postMessage({ id, brief, lib });
    }, 260);
    return () => clearTimeout(t);
  }, [brief, lib]);

  const applyOptimised = useCallback(() => {
    if (!opt?.best) return;
    setMix(opt.best.input);
    setPreset(null);
    setView('design');
  }, [opt]);

  const allHardPass = result.checks.filter((c) => c.hard).every((c) => c.ok);
  const saving = opt?.baseline ? (1 - result.carbon / opt.baseline.carbon) * 100 : null;

  return (
    <>
      <header className="site-head no-print">
        <div className="shell">
          <div className="brand">
            <Mark />
            <div>
              <div className="brand-name">ClinkerLab</div>
              <div className="brand-sub">Low-carbon concrete design</div>
            </div>
          </div>
          <nav className="tabs" role="tablist">
            {(['design', 'optimise', 'validation', 'method'] as View[]).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} className="tab" onClick={() => setView(v)}>
                {v === 'design' ? 'Design' : v === 'optimise' ? 'Optimise' : v === 'validation' ? 'Validation' : 'Method'}
              </button>
            ))}
          </nav>
          <div className="head-actions">
            <button className="btn ghost" onClick={() => window.print()}>Export sheet</button>
          </div>
        </div>
      </header>

      {view === 'design' && (
        <>
          <section className="hero shell">
            <div>
              <div className="eyebrow">GIL · Future Materials 2026</div>
              <h1>Cut the clinker.<br /><em>Keep the strength.</em></h1>
              <p className="lede">
                ClinkerLab designs concrete mixes that meet a real strength class, exposure class and
                reliability target at the lowest embodied carbon it can find, and it publishes the
                model's measured error instead of hiding it.
              </p>
              <div className="evidence">
                <div><b>0.766</b><span>R² on 425 published 28-day mixes</span></div>
                <div><b>7.1 MPa</b><span>5-fold cross-validated RMSE</span></div>
                <div><b>1,030</b><span>mixes behind the calibration</span></div>
              </div>
            </div>
            <div className="verdict">
              <div className="verdict-tag">
                <span>Live mix · {brief.strengthKey} · {brief.exposure.key}</span>
                <span className={`chip ${allHardPass ? 'ok' : 'bad'}`}>{allHardPass ? 'meets brief' : 'out of spec'}</span>
              </div>
              <div className="verdict-body">
                <div className="verdict-grid">
                  <div>
                    <div className="stat-label">28-day strength</div>
                    <div className="stat-value">{f1(result.fc28Cyl)}<small>MPa</small></div>
                    <div className="stat-sub">cylinder, predicted</div>
                  </div>
                  <div>
                    <div className="stat-label">Embodied carbon</div>
                    <div className="stat-value">{f0(result.carbon)}<small>kg CO₂e/m³</small></div>
                    <div className="stat-sub">cradle-to-gate + {brief.transportKm} km</div>
                  </div>
                  <div>
                    <div className="stat-label">Against CEM I</div>
                    <div className={`stat-value ${saving != null && saving > 0 ? 'pos' : ''}`}>
                      {saving == null ? '—' : `${saving > 0 ? '−' : '+'}${Math.abs(saving).toFixed(0)}`}{saving == null ? null : <small>%</small>}
                    </div>
                    <div className="stat-sub">at equal strength</div>
                  </div>
                  <div>
                    <div className="stat-label">Reliability</div>
                    <div className="stat-value">{(result.reliability * 100).toFixed(1)}<small>%</small></div>
                    <div className="stat-sub">P(fc ≥ {brief.fckCyl} MPa)</div>
                  </div>
                </div>
                <div className="ladder">
                  {[
                    { name: 'CEM I', value: opt?.baseline?.carbon ?? null, accent: false },
                    { name: 'This mix', value: result.carbon, accent: true },
                    { name: 'Optimised', value: opt?.best?.carbon ?? null, accent: false },
                  ].map((row) => {
                    const max = opt?.baseline?.carbon ?? Math.max(result.carbon, 1);
                    const w = row.value == null ? 0 : Math.max(2, (row.value / max) * 100);
                    return (
                      <div className="ladder-row" key={row.name}>
                        <span className="ladder-name">{row.name}</span>
                        <div className="ladder-track">
                          <div className={`ladder-fill ${row.accent ? 'accent' : ''}`} style={{ width: `${w}%` }} />
                        </div>
                        <span className="ladder-val">{row.value == null ? '—' : f0(row.value)}</span>
                      </div>
                    );
                  })}
                  <div style={{ fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink-4)', letterSpacing: '0.06em', marginTop: 4 }}>
                    KG CO₂E PER M³ AT THIS STRENGTH CLASS
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="workspace shell">
            <aside>
              <BriefPanel brief={brief} setBrief={setBrief} />
              <MixPanel mix={mix} setMix={(m) => { setMix(m); setPreset(null); }}
                activePreset={preset} setPreset={(k, m) => { setPreset(k); setMix(m); }} />
              <LibraryPanel lib={lib} setLib={setLib} />
            </aside>

            <div className="results">
              <div className="kpis">
                <div className="kpi">
                  <div className="stat-label">Strength, 28d</div>
                  <div className="stat-value">{f1(result.fc28Cyl)}<small>MPa</small></div>
                  <div className="stat-sub">{f1(result.fc28Cube)} MPa cube</div>
                </div>
                <div className="kpi">
                  <div className="stat-label">Carbon</div>
                  <div className="stat-value">{f0(result.carbon)}<small>kg/m³</small></div>
                  <div className="stat-sub">{f0(result.carbonMaterials)} + {f0(result.carbonTransport)} transport</div>
                </div>
                <div className="kpi">
                  <div className="stat-label">Carbon intensity</div>
                  <div className="stat-value">{f1(result.carbonPerMpa)}<small>kg/MPa</small></div>
                  <div className="stat-sub">per m³, per MPa</div>
                </div>
                <div className="kpi">
                  <div className="stat-label">Cost</div>
                  <div className="stat-value">${f1(result.cost)}<small>/m³</small></div>
                  <div className="stat-sub">materials only</div>
                </div>
              </div>

              <div className="panel">
                <div className="panel-head">
                  <span className="panel-title">Strength development</span>
                  <span className="panel-note">log age axis</span>
                </div>
                <div className="panel-body">
                  <GainChart result={result} brief={brief} />
                  <div className="fig-cap">
                    <span>Fig. 01 — predicted gain, shaded band = 1σ model + production</span>
                    <span>cube→cylinder factor 0.80</span>
                  </div>
                </div>
              </div>

              <div className="panel">
                <div className="panel-head">
                  <span className="panel-title">Composition and batch weights</span>
                  <span className="panel-note">absolute volume, per m³</span>
                </div>
                <div className="panel-body">
                  <CompositionBar result={result} />
                  <div style={{ display: 'flex', gap: 26, marginTop: 6, fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink-4)', letterSpacing: '0.06em' }}>
                    <span>TOP BAR: MASS</span>
                    <span>SECOND BAR: CARBON</span>
                  </div>
                  <div className="hr" />
                  <table className="tbl">
                    <thead>
                      <tr><th>Constituent</th><th>kg/m³</th><th>L/m³</th><th>kg CO₂e</th><th>USD</th></tr>
                    </thead>
                    <tbody>
                      {(['cem', 'slag', 'flyash', 'clay', 'limestone', 'sf', 'water', 'sp'] as MaterialKey[])
                        .filter((k) => result.masses[k] > 0.05)
                        .map((k) => {
                          const carbon = result.carbonByMaterial.find((c) => c.key === k)?.carbon ?? 0;
                          return (
                            <tr key={k}>
                              <td>{MATERIALS[k].name}</td>
                              <td>{f1(result.masses[k])}</td>
                              <td>{f1(result.masses[k] / MATERIALS[k].density)}</td>
                              <td>{f1(carbon)}<span className="cbar"><i style={{ width: `${Math.min(100, (carbon / result.carbon) * 100)}%` }} /></span></td>
                              <td>{f1(result.masses[k] * lib[k].price / 1000)}</td>
                            </tr>
                          );
                        })}
                      <tr>
                        <td>Aggregate (SSD)</td>
                        <td>{f0(result.aggregateKg)}</td>
                        <td>{f0(result.aggregateKg / MATERIALS.aggregate.density)}</td>
                        <td>{f1(result.aggregateKg * lib.aggregate.co2)}<span className="cbar"><i style={{ width: `${Math.min(100, (result.aggregateKg * lib.aggregate.co2 / result.carbon) * 100)}%` }} /></span></td>
                        <td>{f1(result.aggregateKg * lib.aggregate.price / 1000)}</td>
                      </tr>
                      <tr>
                        <td>Transport, {brief.transportKm} km</td>
                        <td>—</td><td>—</td>
                        <td>{f1(result.carbonTransport)}</td>
                        <td>—</td>
                      </tr>
                      <tr className="total">
                        <td>Total</td>
                        <td>{f0(result.binder + result.water + result.aggregateKg + result.masses.sp)}</td>
                        <td>1000</td>
                        <td>{f0(result.carbon)}</td>
                        <td>{f1(result.cost)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid-2">
                <div className="panel">
                  <div className="panel-head">
                    <span className="panel-title">Compliance</span>
                    <span className="panel-note">{result.checks.filter((c) => c.ok).length}/{result.checks.length} pass</span>
                  </div>
                  <div className="checks">
                    {result.checks.map((c) => (
                      <div className="check" key={c.id}>
                        <svg className="check-icon" viewBox="0 0 14 14" aria-hidden="true">
                          {c.ok
                            ? <path d="M2.5 7.2 L5.6 10.3 L11.5 3.9" fill="none" stroke="#2f6b4b" strokeWidth="1.6" />
                            : <path d="M3.4 3.4 L10.6 10.6 M10.6 3.4 L3.4 10.6" fill="none" stroke={c.hard ? '#9c2b1e' : '#a06f18'} strokeWidth="1.6" />}
                        </svg>
                        <div>
                          <div className="check-label">{c.label}</div>
                          <div className="check-detail">{c.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-head">
                    <span className="panel-title">Service life indicators</span>
                    <span className="panel-note">{brief.coverMm} mm cover</span>
                  </div>
                  <div className="panel-body">
                    <DurabilityMeter label="Chloride initiation" value={result.durability.chlorideYears} unit="years" cap={120}
                      good={result.durability.chlorideYears >= 50} />
                    <DurabilityMeter label="Carbonation at 50 years" value={result.durability.carbonationDepth50} unit="mm" cap={brief.coverMm}
                      good={result.durability.carbonationMargin >= 0} />
                    <div className="hr" />
                    <div className="rowline"><span>Apparent chloride diffusivity</span><b>{(result.durability.dApparent * 1e13).toFixed(1)} ×10⁻¹³ m²/s</b></div>
                    <div className="rowline"><span>Required mean strength</span><b>{f1(result.requiredMeanCyl)} MPa</b></div>
                    <div className="rowline"><span>σ in log space</span><b>{result.sigmaLn.toFixed(3)}</b></div>
                    <p style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 10, marginBottom: 0 }}>
                      Comparative indicators from Fick's second law and a carbonation k-√t model, not a
                      substitute for the governing specification.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <section className="readout shell">
            <div>
              <div className="eyebrow" style={{ color: 'var(--ink-3)' }}>Read-out</div>
              <div style={{ marginTop: 12 }}>
                {readout(result, brief, saving).map((line, i) => (
                  <p key={i} style={{ fontSize: 15, lineHeight: 1.6, color: i === 0 ? 'var(--ink)' : 'var(--ink-2)', margin: '0 0 6px', maxWidth: '80ch' }}>{line}</p>
                ))}
              </div>
            </div>
            <div>
              <button className="btn" onClick={() => setView('optimise')}>Open the optimiser</button>
              <p style={{ fontFamily: 'var(--mono)', fontSize: 9.5, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--ink-4)', marginTop: 14, lineHeight: 1.6 }}>
                Design aid only. Trial batches and conformity testing still decide what gets placed.
              </p>
            </div>
          </section>
        </>
      )}

      {view === 'optimise' && (
        <OptimiseView opt={opt} running={running} brief={brief} current={result} onApply={applyOptimised} />
      )}
      {view === 'validation' && <ValidationView brief={brief} />}
      {view === 'method' && <MethodView brief={brief} result={result} />}

      <footer className="footer no-print">
        <div className="shell">
          <span>ClinkerLab · Global Innovation League, Future Materials 2026</span>
          <span>Calibrated on the UCI concrete dataset · factors from ICE v3 · built with AI assistance</span>
        </div>
      </footer>

      <Sheet result={result} brief={brief} />
    </>
  );
}
