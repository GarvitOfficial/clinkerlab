import calibration from '../data/calibration.json';
import { MATERIALS, SCM_KEYS, type MaterialKey } from '../model/materials';
import type { Brief, MixResult } from '../model/engine';

const c = calibration.coefficients;

export function MethodView({ brief, result }: { brief: Brief; result: MixResult }) {
  return (
    <div className="shell">
      <div className="view-head" style={{ gridTemplateColumns: '1fr' }}>
        <div>
          <div className="eyebrow">Method</div>
          <h2>Every number, and where it comes from.</h2>
          <p className="view-sub" style={{ marginTop: 14 }}>
            ClinkerLab is a design aid, not a testing laboratory. What follows is the full chain from
            published data to the number on the screen, including the parts that are estimates.
          </p>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="panel">
          <div className="panel-head"><span className="panel-title">1 · The problem</span><span className="panel-note">why clinker</span></div>
          <div className="panel-body prose">
            <p>
              Cement production is responsible for roughly 7% of global CO₂ emissions, and about half of
              that is process chemistry rather than fuel: limestone is calcined into clinker and the CO₂
              leaves the kiln whatever energy source you use. The single most effective lever is therefore
              not a better kiln but <strong>less clinker per cubic metre of concrete</strong>.
            </p>
            <p>
              Supplementary cementitious materials replace part of that clinker. They work, they are
              cheaper per tonne, and they are available today. What stops them being used more is not
              chemistry but risk: engineers need to know a specific mix will still make its strength class
              and still meet its exposure requirements. That is the question this tool answers.
            </p>
            <div className="rowline"><span>1 kg CEM I</span><b>{MATERIALS.cem.co2} kg CO₂e</b></div>
            <div className="rowline"><span>1 kg GGBS</span><b>{MATERIALS.slag.co2} kg CO₂e</b></div>
            <div className="rowline"><span>1 kg calcined clay</span><b>{MATERIALS.clay.co2} kg CO₂e</b></div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><span className="panel-title">2 · Strength</span><span className="panel-note">calibrated</span></div>
          <div className="panel-body prose">
            <p>
              Each SCM is credited with an efficiency factor: how many kilograms of ordinary Portland
              cement one kilogram of it replaces at 28 days. The effective binder divided by water gives an
              effective water/binder ratio, and Abrams' law converts that into strength.
            </p>
            <div className="eq">f_c,28 = {c.A.toFixed(2)} · (B_eff / W − {c.a0.toFixed(3)})^{c.n.toFixed(3)}
{'\n'}B_eff = C + {c.kS0.toFixed(3)}·S + {c.kF0.toFixed(2)}·(1 − {c.bF.toFixed(2)}·r_F)·F + k_Y·Y + k_L·L + k_Si·Si</div>
            <p>
              A, a₀, n and the slag and fly-ash factors are fitted on {calibration.metrics.n_28} published
              28-day mixes. The age function, which makes SCM-rich mixes slower early and stronger late, is
              fitted on all {calibration.metrics.n_total.toLocaleString()} records from 1 to 365 days.
            </p>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><span className="panel-title">3 · Carbon</span><span className="panel-note">cradle to gate</span></div>
          <div className="panel-body prose">
            <p>
              Embodied carbon is the sum of each constituent's mass times its cradle-to-gate factor (A1–A3),
              plus road transport at 0.105 kg CO₂e per tonne-kilometre. Batching energy, reinforcement,
              formwork and end-of-life are excluded, because they are the same for every mix compared here.
            </p>
            <p>
              Factors come from the ICE Database v3. They are averages for European production; the
              library is editable so a project can substitute its own EPD values in one place.
            </p>
            <div className="rowline"><span>This mix, materials</span><b>{result.carbonMaterials.toFixed(0)} kg CO₂e/m³</b></div>
            <div className="rowline"><span>Transport, {brief.transportKm} km</span><b>{result.carbonTransport.toFixed(0)} kg CO₂e/m³</b></div>
            <div className="rowline"><span>Total</span><b>{result.carbon.toFixed(0)} kg CO₂e/m³</b></div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><span className="panel-title">4 · Reliability</span><span className="panel-note">not a single number</span></div>
          <div className="panel-body prose">
            <p>
              A predicted strength is a distribution, not a point. Two sources of scatter are combined in
              log space: the model's own cross-validated error (σ = {calibration.metrics.sigma_ln.toFixed(3)})
              and the batching variability of the plant (default 8%). The brief's reliability target then
              fixes the required mean strength.
            </p>
            <div className="eq">σ_total = √( (k_model · σ_model)² + σ_prod² )
required mean = f_ck · exp( z · σ_total )
P(pass) = Φ( ln(f_c / f_ck) / σ_total )</div>
            <p>
              k_model defaults to 0.5: half the measured error is carried as a design allowance, because part
              of it is noise in the calibration set rather than bias in the model. The slider is exposed
              rather than hidden, so the assumption is visible and arguable.
            </p>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><span className="panel-title">5 · Durability</span><span className="panel-note">comparative indicators</span></div>
          <div className="panel-body prose">
            <p>
              Chloride ingress is solved with Fick's second law and the error-function solution. The time
              to depassivation at the cover depth is reported for a surface chloride of 0.6% and a critical
              threshold of 0.05% by mass of binder.
            </p>
            <div className="eq">C(x,t) = C_s · erfc( x / (2√(D·t)) )
D_app = D₀ · exp(6(w/b − 0.45)) · exp(−2.2·r_GGBS − 1.6·r_FA − 1.8·r_clay)</div>
            <p>
              Carbonation is the familiar k√t model, with k rising with water/binder ratio and with SCM
              content. Both are comparative: they rank mixes reliably, and they are not a substitute for the
              governing specification or a service-life model calibrated to the actual environment.
            </p>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><span className="panel-title">6 · Optimiser</span><span className="panel-note">brute force, on purpose</span></div>
          <div className="panel-body prose">
            <p>
              The search draws roughly 26,000 candidate mixes from the design box, keeps the feasible ones,
              and runs a shrinking pattern search around the 24 lowest-carbon survivors. Feasibility means:
              strength at the reliability target, w/b and binder inside the exposure limits, paste volume
              above 25.5%, aggregate below 45%, and at least 15% CEM I.
            </p>
            <p>
              Seven further runs, one per strength class, produce the carbon floor curve. The baseline for
              the "against CEM I" figure is a separate optimisation restricted to 100% Portland cement, at
              the same strength class and reliability, so the comparison is at equal performance rather than
              at equal mix.
            </p>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><span className="panel-title">Parameter provenance</span><span className="panel-note">fitted vs literature</span></div>
        <div className="panel-body">
          <table className="tbl">
            <thead><tr><th>Parameter</th><th>Value</th><th>Provenance</th><th>Source</th></tr></thead>
            <tbody>
              <tr><td>A, a₀, n</td><td>{c.A.toFixed(2)} / {c.a0.toFixed(3)} / {c.n.toFixed(3)}</td><td>fitted</td><td>UCI concrete dataset, 425 28-day mixes</td></tr>
              <tr><td>k GGBS</td><td>{c.kS0.toFixed(3)}</td><td>fitted</td><td>same</td></tr>
              <tr><td>k fly ash, fade</td><td>{c.kF0.toFixed(3)}, {c.bF.toFixed(3)}</td><td>fitted</td><td>same</td></tr>
              <tr><td>Age function a, b</td><td>a = {c.aa0.toFixed(2)} {c.aa1 < 0 ? '−' : '+'} {Math.abs(c.aa1).toFixed(2)}·s, b = {c.bb0.toFixed(2)} {c.bb1 < 0 ? '−' : '+'} {Math.abs(c.bb1).toFixed(2)}·s</td><td>fitted</td><td>all 1,030 records</td></tr>
              {SCM_KEYS.filter((k) => MATERIALS[k as MaterialKey].k.provenance === 'literature').map((k) => (
                <tr key={k}>
                  <td>k {MATERIALS[k as MaterialKey].short}</td>
                  <td>{MATERIALS[k as MaterialKey].k.base.toFixed(2)}</td>
                  <td>literature</td>
                  <td>{k === 'clay' ? 'LC3 / metakaolin reactivity studies' : k === 'limestone' ? 'filler effect, EN 206 k-value approach' : 'silica fume reactivity, fib Model Code'}</td>
                </tr>
              ))}
              <tr><td>CO₂ factors</td><td>see library</td><td>published</td><td>ICE Database v3 (Circular Ecology, 2019)</td></tr>
              <tr><td>Transport</td><td>0.105 kg CO₂e/t·km</td><td>published</td><td>UK freight conversion factors, HGV average laden</td></tr>
              <tr><td>Exposure limits</td><td>see brief</td><td>indicative</td><td>EN 206-1:2013, Table F.1 (informative)</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start', marginTop: 18 }}>
        <div className="panel">
          <div className="panel-head"><span className="panel-title">Limits</span><span className="panel-note">read this</span></div>
          <div className="panel-body prose">
            <p>
              The calibration set covers w/b roughly 0.35–0.75, binder contents of 140–540 kg/m³ and
              strengths up to 82 MPa. Predictions outside that box are extrapolation and the app does not
              warn you individually: treat a C60 mix as a hypothesis, not a result.
            </p>
            <p>
              The dataset reports strength without specimen geometry; it is treated here as 150 mm cube
              strength, and cylinder strength is taken as 0.80 of it. Real mixes need a trial batch and
              conformity testing to EN 206 or the local equivalent. No mix should be placed on the strength
              of a model alone.
            </p>
          </div>
        </div>
        <div className="panel">
          <div className="panel-head"><span className="panel-title">References</span><span className="panel-note">open sources</span></div>
          <div className="panel-body">
            <ol className="refs">
              <li>Yeh, I.-C. (1998). Modeling of strength of high-performance concrete using artificial neural networks. <i>Cement and Concrete Research</i> 28(12). Dataset: <a href="https://archive.ics.uci.edu/dataset/165/concrete+compressive+strength">UCI ML Repository</a>.</li>
              <li>Circular Ecology (2019). <i>ICE Database v3 — embodied carbon of construction materials</i>. <a href="https://circularecology.com/embodied-carbon-footprint-database.html">circularecology.com</a></li>
              <li>EN 206-1:2013, <i>Concrete — Specification, performance, production and conformity</i>, Table F.1.</li>
              <li>fib (2013). <i>Model Code for Concrete Structures 2010</i>, service-life and chloride ingress provisions.</li>
              <li>Scrivener, K. et al. (2018). Calcined clay limestone cements (LC3). <i>Cement and Concrete Research</i> 112.</li>
              <li>Andrew, R. (2018). Global CO₂ emissions from cement production. <i>Earth System Science Data</i> 10.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
