import { MATERIALS, EXPOSURES, STRENGTH_CLASSES, SCM_KEYS, type MaterialKey } from '../model/materials';
import { scmSum, type Brief, type Lib, type MixInput, type ScmFractions } from '../model/engine';
import { PRESETS } from '../model/optimise';

const SCM_LABELS: { key: keyof ScmFractions; label: string; max: number }[] = [
  { key: 'slag', label: 'GGBS', max: 0.7 },
  { key: 'flyash', label: 'Fly ash', max: 0.55 },
  { key: 'clay', label: 'Calcined clay', max: 0.5 },
  { key: 'limestone', label: 'Limestone', max: 0.15 },
  { key: 'sf', label: 'Silica fume', max: 0.1 },
];

function Slider({ label, value, min, max, step, onChange, display }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; display: string;
}) {
  return (
    <div className="field">
      <div className="field-label"><span>{label}</span><span className="val">{display}</span></div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))} aria-label={label} />
    </div>
  );
}

export function BriefPanel({ brief, setBrief }: { brief: Brief; setBrief: (b: Brief) => void }) {
  const exposure = EXPOSURES.find((e) => e.key === brief.exposure.key) ?? EXPOSURES[4];
  return (
    <div className="panel">
      <div className="panel-head">
        <span className="panel-title">Design brief</span>
        <span className="panel-note">what must pass</span>
      </div>
      <div className="panel-body">
        <div className="field">
          <div className="field-label"><span>Strength class</span><span className="val">{brief.strengthKey}</span></div>
          <select value={brief.strengthKey} onChange={(e) => {
            const sc = STRENGTH_CLASSES.find((s) => s.key === e.target.value)!;
            setBrief({ ...brief, strengthKey: sc.key, fckCyl: sc.fckCyl });
          }}>
            {STRENGTH_CLASSES.map((s) => <option key={s.key} value={s.key}>{s.key} · fck {s.fckCyl} MPa cylinder / {s.fckCube} cube</option>)}
          </select>
        </div>
        <div className="field">
          <div className="field-label"><span>Exposure class</span><span className="val">{exposure.key}</span></div>
          <select value={brief.exposure.key} onChange={(e) => {
            const ex = EXPOSURES.find((x) => x.key === e.target.value)!;
            setBrief({ ...brief, exposure: ex });
          }}>
            {EXPOSURES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select>
          <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 5 }}>
            Max w/b {exposure.maxWb.toFixed(2)} · min binder {exposure.minBinder} kg/m³
          </div>
        </div>
        <Slider label="Reliability target" value={brief.reliability} min={0.75} max={0.99} step={0.005}
          onChange={(v) => setBrief({ ...brief, reliability: v })} display={`${(brief.reliability * 100).toFixed(1)}%`} />
        <div className="field">
          <div className="field-label"><span>Cover to rebar</span><span className="val">{brief.coverMm} mm</span></div>
          <input type="range" min={20} max={75} step={5} value={brief.coverMm}
            onChange={(e) => setBrief({ ...brief, coverMm: parseInt(e.target.value, 10) })} aria-label="Cover" />
        </div>
        <div className="field">
          <div className="field-label"><span>Haul distance</span><span className="val">{brief.transportKm} km</span></div>
          <input type="range" min={0} max={300} step={10} value={brief.transportKm}
            onChange={(e) => setBrief({ ...brief, transportKm: parseInt(e.target.value, 10) })} aria-label="Transport" />
        </div>
        <details style={{ marginTop: 10 }}>
          <summary style={{ cursor: 'pointer', fontSize: 11.5, color: 'var(--ink-2)', fontFamily: 'var(--mono)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            Conformity settings
          </summary>
          <div style={{ paddingTop: 10 }}>
            <Slider label="Model allowance" value={brief.modelAllowance} min={0} max={1} step={0.05}
              onChange={(v) => setBrief({ ...brief, modelAllowance: v })} display={`${(brief.modelAllowance * 100).toFixed(0)}% of σ`} />
            <Slider label="Production variability" value={brief.sigmaProd} min={0.03} max={0.15} step={0.005}
              onChange={(v) => setBrief({ ...brief, sigmaProd: v })} display={`σ ${(brief.sigmaProd * 100).toFixed(1)}%`} />
            <div className="field">
              <div className="field-label"><span>Carbon budget</span><span className="val">kg CO₂e/m³</span></div>
              <input type="number" placeholder="no cap" value={brief.carbonBudget ?? ''} min={0}
                onChange={(e) => setBrief({ ...brief, carbonBudget: e.target.value === '' ? null : parseFloat(e.target.value) })} />
            </div>
            <div className="field">
              <div className="field-label"><span>Cost ceiling</span><span className="val">USD/m³</span></div>
              <input type="number" placeholder="no cap" value={brief.costCeiling ?? ''} min={0}
                onChange={(e) => setBrief({ ...brief, costCeiling: e.target.value === '' ? null : parseFloat(e.target.value) })} />
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}

export function MixPanel({ mix, setMix, activePreset, setPreset }: {
  mix: MixInput; setMix: (m: MixInput) => void;
  activePreset: string | null; setPreset: (k: string, m: MixInput) => void;
}) {
  const setFraction = (key: keyof ScmFractions, value: number, max: number) => {
    const f = { ...mix.fractions };
    const others = scmSum(f) - f[key];
    const allowed = Math.max(0, Math.min(max, 0.85 - others));
    f[key] = Math.max(0, Math.min(value, allowed));
    if (scmSum(f) > 0.85) {
      const k = 0.85 / scmSum(f);
      (Object.keys(f) as (keyof ScmFractions)[]).forEach((x) => { f[x] *= k; });
    }
    setMix({ ...mix, fractions: f });
  };
  const cem = mix.binderKg * (1 - scmSum(mix.fractions));

  return (
    <div className="panel">
      <div className="panel-head">
        <span className="panel-title">Mix composition</span>
        <span className="panel-note">per m³</span>
      </div>
      <div className="panel-body">
        <div className="preset-grid" style={{ marginBottom: 14 }}>
          {PRESETS.map((p) => (
            <button key={p.key} className="preset" data-active={activePreset === p.key}
              onClick={() => setPreset(p.key, p.mix)} title={p.note}>
              <b>{p.label}</b>
              <span>{p.note}</span>
            </button>
          ))}
        </div>

        <Slider label="Total binder" value={mix.binderKg} min={260} max={520} step={5}
          onChange={(v) => setMix({ ...mix, binderKg: v })} display={`${mix.binderKg} kg`} />
        <Slider label="Water/binder ratio" value={mix.wb} min={0.3} max={0.6} step={0.005}
          onChange={(v) => setMix({ ...mix, wb: v })} display={mix.wb.toFixed(3)} />
        <Slider label="Superplasticiser" value={mix.spDosePct} min={0} max={2.5} step={0.05}
          onChange={(v) => setMix({ ...mix, spDosePct: v })} display={`${mix.spDosePct.toFixed(2)} %`} />

        <div className="hr" />
        <div style={{ fontFamily: 'var(--mono)', fontSize: 9.5, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--ink-3)', marginBottom: 10 }}>
          Cement replacement
        </div>
        {SCM_LABELS.map((s) => {
          const v = mix.fractions[s.key];
          return (
            <div key={s.key} className="field">
              <div className="field-label">
                <span><i className="swatch" style={{ background: MATERIALS[s.key as MaterialKey].color }} />{s.label}</span>
                <span className="val">{(v * 100).toFixed(0)}% · {(v * mix.binderKg).toFixed(0)} kg</span>
              </div>
              <input type="range" min={0} max={s.max} step={0.01} value={v}
                onChange={(e) => setFraction(s.key, parseFloat(e.target.value), s.max)} aria-label={s.label} />
            </div>
          );
        })}
        <div className="rowline" style={{ marginTop: 8 }}>
          <span>CEM I balance</span><b>{cem.toFixed(0)} kg</b>
        </div>
      </div>
    </div>
  );
}

export function LibraryPanel({ lib, setLib }: { lib: Lib; setLib: (l: Lib) => void }) {
  const keys: MaterialKey[] = ['cem', 'slag', 'flyash', 'clay', 'limestone', 'sf', 'sp', 'aggregate'];
  return (
    <details className="panel">
      <summary style={{ listStyle: 'none', cursor: 'pointer' }}>
        <div className="panel-head" style={{ borderBottom: '1px solid var(--line)' }}>
          <span className="panel-title">Material library</span>
          <span className="panel-note">edit factors</span>
        </div>
      </summary>
      <div className="panel-body tight">
        <p style={{ fontSize: 11, color: 'var(--ink-3)', margin: '4px 0 10px' }}>
          Cradle-to-gate factors from ICE Database v3 (Circular Ecology). Prices are indicative: replace them with your supplier's.
        </p>
        <table className="tbl">
          <thead><tr><th>Material</th><th>kg CO₂e/kg</th><th>USD/t</th></tr></thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k}>
                <td>{MATERIALS[k].short}</td>
                <td><input type="number" step="0.001" value={lib[k].co2} style={{ width: 68, padding: '3px 5px', fontSize: 11 }}
                  onChange={(e) => setLib({ ...lib, [k]: { ...lib[k], co2: parseFloat(e.target.value) || 0 } })} /></td>
                <td><input type="number" step="1" value={lib[k].price} style={{ width: 62, padding: '3px 5px', fontSize: 11 }}
                  onChange={(e) => setLib({ ...lib, [k]: { ...lib[k], price: parseFloat(e.target.value) || 0 } })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
