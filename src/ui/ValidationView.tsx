import calibration from '../data/calibration.json';
import { ValidationScatter } from './Charts';
import type { Brief } from '../model/engine';

const m = calibration.metrics;

export function ValidationView({ brief }: { brief: Brief }) {
  return (
    <div className="shell">
      <div className="view-head">
        <div>
          <div className="eyebrow">Validation</div>
          <h2>Measured, not asserted.</h2>
          <p className="view-sub" style={{ marginTop: 14 }}>
            The strength model is fitted and tested on {m.n_total.toLocaleString()} published concrete
            mixes, then cross-validated: every mix is predicted by a model that never saw it. The error
            that comes out is what the reliability calculation uses.
          </p>
        </div>
        <div className="panel" style={{ margin: 0 }}>
          <div className="panel-head"><span className="panel-title">Dataset</span><span className="panel-note">UCI · 1998</span></div>
          <div className="panel-body tight">
            <div className="rowline"><span>Source</span><b>Yeh, UCI ML Repo</b></div>
            <div className="rowline"><span>Mixes</span><b>{m.n_total.toLocaleString()}</b></div>
            <div className="rowline"><span>28-day records</span><b>{m.n_28}</b></div>
            <div className="rowline"><span>Ages</span><b>1–365 days</b></div>
            <div className="rowline"><span>Variables</span><b>cement, slag, ash, water, SP, aggregate</b></div>
          </div>
        </div>
      </div>

      <div className="kpis" style={{ marginBottom: 18 }}>
        <div className="kpi">
          <div className="stat-label">R², 28-day</div>
          <div className="stat-value">{m.r2_28.toFixed(3)}</div>
          <div className="stat-sub">coefficient of determination</div>
        </div>
        <div className="kpi">
          <div className="stat-label">RMSE, 28-day</div>
          <div className="stat-value">{m.rmse_28.toFixed(2)}<small>MPa</small></div>
          <div className="stat-sub">in-sample fit</div>
        </div>
        <div className="kpi">
          <div className="stat-label">5-fold CV RMSE</div>
          <div className="stat-value">{m.cv_rmse.toFixed(2)}<small>MPa</small></div>
          <div className="stat-sub">out-of-fold, the number we trust</div>
        </div>
        <div className="kpi">
          <div className="stat-label">Mean absolute error</div>
          <div className="stat-value">{m.mape_28.toFixed(1)}<small>%</small></div>
          <div className="stat-sub">of measured strength</div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <span className="panel-title">Predicted vs measured, 28 days</span>
          <span className="panel-note">n = {m.n_28}</span>
        </div>
        <div className="panel-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 26, alignItems: 'start' }}>
            <div>
              <ValidationScatter points={calibration.scatter28} />
              <div className="fig-cap">
                <span>Fig. 03 — parity line with ±20% band</span>
                <span>each dot is one published mix</span>
              </div>
            </div>
            <div>
              <h3>Where the error sits</h3>
              <table className="tbl">
                <thead><tr><th>Binder family</th><th>n</th><th>MAPE</th><th>Bias</th></tr></thead>
                <tbody>
                  {Object.entries(calibration.by_family).map(([k, v]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>{v.n}</td>
                      <td>{v.mape}%</td>
                      <td>{v.bias > 0 ? '+' : ''}{v.bias} MPa</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p style={{ fontSize: 11.5, color: 'var(--ink-3)', marginTop: 12 }}>
                Blended binders carry slightly more scatter than plain cement, which is exactly why the
                brief asks for a reliability target rather than a single strength number.
              </p>
              <div className="hr" />
              <h3>What the data cannot tell us</h3>
              <p style={{ fontSize: 11.5, color: 'var(--ink-3)', margin: 0 }}>
                The dataset contains no calcined clay and no limestone filler, so those two strength
                efficiencies come from the LC3 literature and are labelled as literature values in the
                method. The app never presents them as fitted.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <span className="panel-title">Model in one line</span>
          <span className="panel-note">efficiency factors + Abrams law</span>
        </div>
        <div className="panel-body">
          <div className="eq">
            f_c,28 = A · ( B_eff / W − a0 )^n    with  B_eff = C + kS·S + kF·F + kY·Y + kL·L + kSi·Si
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
            {[
              ['A', calibration.coefficients.A.toFixed(3)],
              ['a0', calibration.coefficients.a0.toFixed(3)],
              ['n', calibration.coefficients.n.toFixed(3)],
              ['k GGBS', calibration.coefficients.kS0.toFixed(3)],
              ['k fly ash', calibration.coefficients.kF0.toFixed(3)],
              ['fly-ash fade', calibration.coefficients.bF.toFixed(3)],
              ['sigma log', m.sigma_ln.toFixed(3)],
              ['bias', `${m.bias_28.toFixed(2)} MPa`],
            ].map(([k, v]) => (
              <div key={k}>
                <div className="stat-label">{k}</div>
                <div className="stat-value" style={{ fontSize: 17 }}>{v}</div>
              </div>
            ))}
          </div>
          <p style={{ fontSize: 11.5, color: 'var(--ink-3)', marginTop: 14, marginBottom: 0 }}>
            Current brief: {brief.strengthKey}, {brief.exposure.key}, {(brief.reliability * 100).toFixed(0)}% reliability.
            The required mean strength shown on the design screen is derived from these numbers, not typed in.
          </p>
        </div>
      </div>
    </div>
  );
}
