import type { MixResult, Brief } from '../model/engine';
import type { OptimiseResult } from '../model/optimise';

const MONO = "'IBM Plex Mono', ui-monospace, monospace";
const INK4 = '#a49c88';
const LINE = '#e2dac8';
const ACCENT = '#c4472a';
const INK = '#191710';

function niceMax(v: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
}

/* ------------------------------------------------------------ gain chart */

export function GainChart({ result, brief }: { result: MixResult; brief: Brief }) {
  const W = 760, H = 250, L = 44, R = 14, T = 14, B = 30;
  const ages = [1, 3, 7, 14, 28, 56, 90, 180, 365];
  const yMax = Math.max(50, niceMax(result.fc28Cyl * 1.35));
  const x = (t: number) => L + (Math.log10(t) / Math.log10(365)) * (W - L - R);
  const y = (v: number) => H - B - (v / yMax) * (H - T - B);
  const sigma = result.sigmaLn;
  const band = result.gain.map((g) => ({ t: g.t, lo: g.fc * Math.exp(-sigma), hi: g.fc * Math.exp(sigma) }));
  const line = result.gain.map((g, i) => `${i === 0 ? 'M' : 'L'}${x(g.t).toFixed(1)},${y(g.fc).toFixed(1)}`).join(' ');
  const bandPath = `M${band.map((b) => `${x(b.t).toFixed(1)},${y(b.hi).toFixed(1)}`).join(' L')} L${[...band].reverse().map((b) => `${x(b.t).toFixed(1)},${y(b.lo).toFixed(1)}`).join(' L')} Z`;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Predicted strength development">
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={LINE} strokeDasharray="1 3" />
          <text x={L - 8} y={y(v) + 3} textAnchor="end" fontFamily={MONO} fontSize="9" fill={INK4}>{v.toFixed(0)}</text>
        </g>
      ))}
      {ages.map((t) => (
        <text key={t} x={x(t)} y={H - B + 14} textAnchor="middle" fontFamily={MONO} fontSize="9" fill={INK4}>{t}</text>
      ))}
      <text x={W - R} y={H - 4} textAnchor="end" fontFamily={MONO} fontSize="8.5" fill={INK4} letterSpacing="0.1em">AGE, DAYS</text>

      <path d={bandPath} fill={ACCENT} opacity="0.09" />
      <line x1={L} x2={W - R} y1={y(brief.fckCyl)} y2={y(brief.fckCyl)} stroke={INK} strokeWidth="1" strokeDasharray="4 3" opacity="0.55" />
      <text x={L + 6} y={y(brief.fckCyl) - 6} fontFamily={MONO} fontSize="8.5" fill={INK} opacity="0.7">{brief.strengthKey} · fck {brief.fckCyl} MPa</text>
      <path d={line} fill="none" stroke={ACCENT} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {result.gain.map((g) => (
        <circle key={g.t} cx={x(g.t)} cy={y(g.fc)} r={g.t === 28 ? 3.4 : 2} fill={g.t === 28 ? ACCENT : '#fffdf8'} stroke={ACCENT} strokeWidth="1.4" />
      ))}
      <g>
        <line x1={x(28)} x2={x(28)} y1={y(result.fc28Cyl)} y2={H - B} stroke={ACCENT} strokeDasharray="2 3" opacity="0.5" />
        <text x={x(28) + 7} y={y(result.fc28Cyl) - 16} fontFamily={MONO} fontSize="9.5" fill={ACCENT}>{result.fc28Cyl.toFixed(1)} MPa at 28d</text>
      </g>
    </svg>
  );
}

/* ------------------------------------------------------- composition bar */

export function CompositionBar({ result }: { result: MixResult }) {
  const parts = [
    { key: 'cem', label: 'CEM I', color: '#8c8371' },
    { key: 'slag', label: 'GGBS', color: '#5b6b7a' },
    { key: 'flyash', label: 'Fly ash', color: '#a98b5b' },
    { key: 'clay', label: 'Calcined clay', color: '#b5543a' },
    { key: 'limestone', label: 'Limestone', color: '#c9bfa8' },
    { key: 'sf', label: 'Silica fume', color: '#6e6a63' },
    { key: 'water', label: 'Water', color: '#8fa9b8' },
    { key: 'aggregate', label: 'Aggregate', color: '#d8d0be' },
  ] as const;
  const total = parts.reduce((a, p) => a + result.masses[p.key], 0);
  const carbonTotal = result.carbonByMaterial.reduce((a, c) => a + c.carbon, 0) + result.carbonTransport;

  return (
    <div>
      <div style={{ display: 'flex', height: 26, border: '1px solid var(--line-2)', overflow: 'hidden' }}>
        {parts.map((p) => {
          const w = (result.masses[p.key] / total) * 100;
          if (w < 0.05) return null;
          return <div key={p.key} title={`${p.label}: ${result.masses[p.key].toFixed(0)} kg/m3`} style={{ width: `${w}%`, background: p.color }} />;
        })}
      </div>
      <div style={{ display: 'flex', height: 26, marginTop: 3, border: '1px solid var(--line-2)', overflow: 'hidden' }}>
        {result.carbonByMaterial.map((c) => {
          const w = (c.carbon / carbonTotal) * 100;
          if (w < 0.05) return null;
          const color = parts.find((p) => p.key === c.key)?.color ?? '#999';
          return <div key={c.key} title={`${c.key}: ${c.carbon.toFixed(0)} kg CO2e`} style={{ width: `${w}%`, background: color }} />;
        })}
        <div style={{ width: `${(result.carbonTransport / carbonTotal) * 100}%`, background: '#4a463c' }} title="transport" />
      </div>
      <div style={{ display: 'flex', gap: 14, marginTop: 9, flexWrap: 'wrap' }}>
        {parts.map((p) => (
          result.masses[p.key] > 0.5 && (
            <span key={p.key} style={{ display: 'inline-flex', alignItems: 'center', fontFamily: MONO, fontSize: 9.5, color: '#79735f', letterSpacing: '0.02em' }}>
              <i style={{ width: 7, height: 7, background: p.color, display: 'inline-block', marginRight: 5 }} />
              {p.label} {result.masses[p.key].toFixed(0)}
            </span>
          )
        ))}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- pareto chart */

export function ParetoChart({ opt, current }: { opt: OptimiseResult; current?: { fc: number; carbon: number } }) {
  const W = 760, H = 300, L = 48, R = 16, T = 16, B = 34;
  const frontMax = Math.max(...opt.frontier.map((f) => f.carbon), 100);
  const cap = frontMax * 2.1;
  const cloud = opt.cloud.filter((c) => c.carbon <= cap);
  const xs = [...cloud.map((c) => c.fc), ...opt.frontier.map((f) => f.solution.fcCyl), ...(current ? [current.fc] : [])];
  const xMin = Math.min(18, ...xs), xMax = Math.max(52, ...xs);
  const yMin = 0, yMax = niceMax(cap * 0.95);
  const x = (v: number) => L + ((v - xMin) / (xMax - xMin)) * (W - L - R);
  const y = (v: number) => H - B - ((v - yMin) / (yMax - yMin)) * (H - T - B);
  const frontierPath = opt.frontier.map((f, i) => `${i === 0 ? 'M' : 'L'}${x(f.solution.fcCyl).toFixed(1)},${y(f.carbon).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Carbon floor versus strength">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={L} x2={W - R} y1={y(yMin + f * (yMax - yMin))} y2={y(yMin + f * (yMax - yMin))} stroke={LINE} strokeDasharray="1 3" />
          <text x={L - 8} y={y(yMin + f * (yMax - yMin)) + 3} textAnchor="end" fontFamily={MONO} fontSize="9" fill={INK4}>{Math.round(yMin + f * (yMax - yMin))}</text>
        </g>
      ))}
      {[20, 25, 30, 35, 40, 45, 50].filter((v) => v >= xMin && v <= xMax).map((v) => (
        <text key={v} x={x(v)} y={H - B + 15} textAnchor="middle" fontFamily={MONO} fontSize="9" fill={INK4}>{v}</text>
      ))}
      <text x={W - R} y={H - 3} textAnchor="end" fontFamily={MONO} fontSize="8.5" fill={INK4} letterSpacing="0.1em">CHARACTERISTIC STRENGTH, MPa</text>
      <text x={L} y={T - 3} fontFamily={MONO} fontSize="8.5" fill={INK4} letterSpacing="0.1em">kg CO₂e/m³</text>

      {cloud.map((c, i) => (
        <circle key={i} cx={x(c.fc)} cy={y(c.carbon)} r="1.7" fill={INK} opacity="0.13" />
      ))}
      {opt.frontier.length > 1 && (
        <path
          d={`M${x(opt.frontier[0].solution.fcCyl)},${T} ${frontierPath.replace('M', 'L')} L${x(opt.frontier[opt.frontier.length - 1].solution.fcCyl)},${T} Z`}
          fill={INK} opacity="0.035"
        />
      )}
      <path d={frontierPath} fill="none" stroke={ACCENT} strokeWidth="2" strokeLinejoin="round" />
      {opt.frontier.map((f) => (
        <g key={f.fck}>
          <circle cx={x(f.solution.fcCyl)} cy={y(f.carbon)} r="3.6" fill={ACCENT} />
          <text x={x(f.solution.fcCyl)} y={y(f.carbon) - 9} textAnchor="middle" fontFamily={MONO} fontSize="8.5" fill={ACCENT}>{f.carbon.toFixed(0)}</text>
        </g>
      ))}
      {opt.frontier.length > 1 && (
        <text x={L + 10} y={T + 16} fontFamily={MONO} fontSize="8.5" fill={INK4} letterSpacing="0.08em">NO FEASIBLE MIX ABOVE THIS LINE</text>
      )}
      {current && (
        <g>
          <circle cx={x(current.fc)} cy={y(current.carbon)} r="6" fill="none" stroke={INK} strokeWidth="1.5" />
          <circle cx={x(current.fc)} cy={y(current.carbon)} r="2" fill={INK} />
          <text x={x(current.fc) + 10} y={y(current.carbon) + 3} fontFamily={MONO} fontSize="9" fill={INK}>current mix</text>
        </g>
      )}
    </svg>
  );
}

/* --------------------------------------------------------------- scatter */

export function ValidationScatter({ points }: { points: number[][] }) {
  const W = 620, H = 400, L = 46, R = 14, T = 14, B = 38;
  const max = 90;
  const x = (v: number) => L + (v / max) * (W - L - R);
  const y = (v: number) => H - B - (v / max) * (H - T - B);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Predicted versus measured strength">
      <defs><clipPath id="clip"><rect x={L} y={T} width={W - L - R} height={H - T - B} /></clipPath></defs>
      {[0, 20, 40, 60, 80].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={LINE} strokeDasharray="1 3" />
          <line x1={x(v)} x2={x(v)} y1={T} y2={H - B} stroke={LINE} strokeDasharray="1 3" />
          <text x={L - 8} y={y(v) + 3} textAnchor="end" fontFamily={MONO} fontSize="9" fill={INK4}>{v}</text>
          <text x={x(v)} y={H - B + 15} textAnchor="middle" fontFamily={MONO} fontSize="9" fill={INK4}>{v}</text>
        </g>
      ))}
      <path d={`M${x(0)},${y(0)} L${x(max)},${y(max)}`} stroke={INK} strokeWidth="1" opacity="0.5" />
      <g clipPath="url(#clip)">
        <path d={`M${x(0)},${y(0)} L${x(max / 1.2)},${y(max)}`} stroke={INK} strokeWidth="0.8" opacity="0.2" strokeDasharray="3 3" />
        <path d={`M${x(0)},${y(0)} L${x(max)},${y(max * 1.2)}`} stroke={INK} strokeWidth="0.8" opacity="0.2" strokeDasharray="3 3" />
      </g>
      {points.map((p, i) => (
        <circle key={i} cx={x(Math.min(p[1], max))} cy={y(Math.min(p[0], max))} r="2.1" fill={ACCENT} opacity="0.5" />
      ))}
      <text x={L - 36} y={T + 6} fontFamily={MONO} fontSize="8.5" fill={INK4} letterSpacing="0.1em">PREDICTED</text>
      <text x={W - R} y={H - 4} textAnchor="end" fontFamily={MONO} fontSize="8.5" fill={INK4} letterSpacing="0.1em">MEASURED, MPa</text>
      <text x={x(max) - 4} y={y(max) + 12} textAnchor="end" fontFamily={MONO} fontSize="8" fill={INK4}>1:1</text>
    </svg>
  );
}

/* ----------------------------------------------------------- durability */

export function DurabilityMeter({ label, value, unit, cap, good }: { label: string; value: number; unit: string; cap: number; good: boolean }) {
  const pct = Math.max(2, Math.min(100, (value / cap) * 100));
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>{label}</span>
        <span style={{ fontFamily: MONO, fontSize: 12, color: good ? 'var(--green)' : 'var(--amber)' }}>{value.toFixed(0)} {unit}</span>
      </div>
      <div style={{ height: 5, background: 'var(--paper-2)', marginTop: 5, position: 'relative' }}>
        <div style={{ position: 'absolute', inset: 0, width: `${pct}%`, background: good ? 'var(--green)' : 'var(--amber)' }} />
      </div>
    </div>
  );
}
