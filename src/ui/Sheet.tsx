import type { Brief, MixResult } from '../model/engine';
import { MATERIALS, type MaterialKey } from '../model/materials';

const KEYS: MaterialKey[] = ['cem', 'slag', 'flyash', 'clay', 'limestone', 'sf', 'water', 'aggregate', 'sp'];

export function Sheet({ result, brief }: { result: MixResult; brief: Brief }) {
  const carbonOf = (k: MaterialKey) => result.carbonByMaterial.find((c) => c.key === k)?.carbon ?? 0;
  return (
    <div className="sheet">
      <h1>ClinkerLab mix design sheet</h1>
      <p style={{ fontSize: 11, margin: '0 0 14px' }}>
        {brief.strengthKey} · {brief.exposure.key} · {brief.coverMm} mm cover · reliability target{' '}
        {(brief.reliability * 100).toFixed(0)}% · w/b {result.wb.toFixed(3)} · binder {result.binder.toFixed(0)} kg/m³
      </p>
      <table className="tbl">
        <thead>
          <tr><th>Constituent</th><th>kg/m³</th><th>L/m³</th><th>kg CO₂e/m³</th></tr>
        </thead>
        <tbody>
          {KEYS.filter((k) => result.masses[k] > 0.01).map((k) => (
            <tr key={k}>
              <td>{MATERIALS[k].name}</td>
              <td>{result.masses[k].toFixed(1)}</td>
              <td>{(result.masses[k] / MATERIALS[k].density).toFixed(1)}</td>
              <td>{carbonOf(k).toFixed(1)}</td>
            </tr>
          ))}
          <tr>
            <td>Transport, {brief.transportKm} km</td>
            <td>-</td>
            <td>-</td>
            <td>{result.carbonTransport.toFixed(1)}</td>
          </tr>
          <tr className="total">
            <td>Total (materials + transport)</td>
            <td>{(result.binder + result.water + result.aggregateKg + result.masses.sp).toFixed(0)}</td>
            <td>1000</td>
            <td>{result.carbon.toFixed(0)}</td>
          </tr>
        </tbody>
      </table>
      <p style={{ fontSize: 11, marginTop: 14 }}>
        Predicted 28-day cylinder strength {result.fc28Cyl.toFixed(1)} MPa ({result.fc28Cube.toFixed(1)} MPa cube) ·
        P(fc ≥ {brief.fckCyl} MPa) = {(result.reliability * 100).toFixed(1)}% · carbon intensity{' '}
        {result.carbonPerMpa.toFixed(1)} kg CO₂e per m³ per MPa · material cost ${result.cost.toFixed(1)}/m³.
      </p>
      <p style={{ fontSize: 10, color: '#555' }}>
        Predictions are model estimates, not a substitute for trial batches and conformity testing.
        Embodied carbon factors: ICE Database v3. ClinkerLab, GIL Future Materials 2026.
      </p>
    </div>
  );
}
