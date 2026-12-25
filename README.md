<div align="center">

# ClinkerLab

### *Cut the clinker. Keep the strength.*

**Reliability-first, low-carbon concrete mix design & constrained optimisation in the browser.**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Vitest](https://img.shields.io/badge/Tests-21%20Unit%20Tests-6E9F18?style=flat-square&logo=vitest&logoColor=white)](tests/)
[![Zero Backend](https://img.shields.io/badge/Runtime-100%25%20Client--Side-191710?style=flat-square)](#quick-start)
[![Model Validation](https://img.shields.io/badge/5--Fold%20CV%20RMSE-7.14%20MPa-c4472a?style=flat-square)](#validation)

Built for the **Global Innovation League — Future Materials** hackathon (December 2026).

[Features](#what-it-does) · [Architecture](#architecture) · [The Science](#the-science) · [Validation](#validation) · [Screenshots](#screenshots) · [Quick Start](#quick-start) · [Project Structure](#project-structure)

<br />

<img src="assets/screenshots/01-design.png" alt="ClinkerLab Design View" width="100%" />

*Live mix design workspace: batch weights, strength development curve, embodied carbon vs. CEM I baseline, and EN 206 compliance.*

</div>

---

## The Problem

Cement production accounts for roughly **7% of global CO₂ emissions**, and around half of that comes directly from process chemistry rather than kiln fuel: limestone ($\text{CaCO}_3$) is calcined into clinker, releasing $\text{CO}_2$ regardless of the energy source. The strongest lever available to a materials engineer is therefore **less clinker per cubic metre of concrete**.

Supplementary cementitious materials (SCMs) — slag (GGBS), fly ash, calcined clay, limestone, and silica fume — can replace a large fraction of clinker, often at lower cost. What holds them back is **specification risk**, not chemistry: an engineer signing a pour card needs quantitative confidence that a blend will still hit its strength class, satisfy exposure limits, and remain placeable.

Most low-carbon concrete tools are *forward calculators* that require you to guess a mix first. **ClinkerLab inverts the workflow**: state the strength class, exposure class, and reliability target, and ClinkerLab finds the lowest-carbon mix that passes — with the model's measured out-of-fold error priced directly into the design margin.

### Key Highlights

- **~66% Carbon Reduction at Equal Performance**: Finds a **C30/37** mix at **~110 kg CO₂e/m³** compared to a **320 kg CO₂e/m³** pure CEM I baseline designed to the same reliability target.
- **Honest Uncertainty**: Combines 5-fold cross-validated model error ($\sigma = 0.182$) with plant batching variability in log space, exposing the model-allowance factor ($k_{\text{model}}$) as a live slider.
- **Zero-Backend Privacy & Speed**: Runs 100% locally in the browser; a dedicated Web Worker evaluates ~30,000 candidate mixes without blocking the UI.
- **Custom Hand-Crafted UI**: Zero external chart libraries or UI kits — all SVG charts, typography, and print-ready mix sheets are hand-written for clarity and precision.

---

## What It Does

| View | Purpose | Key Outputs |
| --- | --- | --- |
| **Design** | Live mix workbench & real-time feedback | Batch weights by absolute volume, 28-day strength with uncertainty band, 1–365 day strength gain curve, embodied carbon & intensity, cost, EN 206 compliance, chloride & carbonation service-life indicators. |
| **Optimise** | Inverse mix search under real constraints | Lowest-carbon feasible mix from ~30,000 candidates, equal-strength CEM I baseline comparison, and the carbon floor curve across reachable strength classes. |
| **Validation** | Transparent model error & parity analysis | $R^2$, RMSE, MAPE, 5-fold cross-validated RMSE, bias, and predicted-vs-measured parity plot across all 425 published 28-day mixes. |
| **Method** | Full mathematical & provenance audit | Every equation, parameter value, and explicit separation of fitted coefficients vs. literature values. |
| **Export Sheet** | Print-ready specification card | One-page pour & mix design sheet ready for print or PDF ([sample PDF](assets/clinkerlab-mix-sheet.pdf)). |

---

## Architecture

ClinkerLab separates deterministic physics/chemistry calculations from off-thread constrained optimisation so interactive sliders remain instantaneous while the optimiser searches tens of thousands of mixes in the background.

### System Architecture

```mermaid
flowchart LR
    subgraph UI["React UI Layer (src/ui)"]
        A["App.tsx (State and Router)"]
        C["Controls.tsx (Brief, Mix, EPD Library)"]
        CH["Charts.tsx (SVG Gain and Durability)"]
        OV["OptimiseView.tsx (Best Mix and Frontier)"]
        VV["ValidationView.tsx (Parity Plot)"]
        MV["MethodView.tsx (Equations and Provenance)"]
        SH["Sheet.tsx (Printable Spec)"]
    end

    subgraph Core["Physics and Material Engine (src/model)"]
        E["engine.ts (Strength, Carbon, Cost, Reliability)"]
        M["materials.ts (Densities, ICE v3, Prices)"]
        CAL["calibration.json (Fitted Coefficients)"]
    end

    subgraph Worker["Background Thread"]
        W["optimizer.worker.ts"]
        O["optimise.ts (Random + Pattern Search)"]
    end

    A --> C
    A --> CH
    A --> OV
    A --> VV
    A --> MV
    A --> SH
    C -->|Brief, MixInput, Lib| E
    M --> E
    CAL --> E
    E -->|Compute Result| CH
    E -->|Compute Result| SH
    A -->|Debounced Brief + Lib| W
    W --> O
    O --> E
    O -->|OptimiseResult| A
```

### Mix Evaluation & Reliability Pipeline

```mermaid
flowchart TD
    IN["Design Brief and Mix Proportions"] --> VOL["Absolute Volume Batching (kg/m3)"]
    VOL --> BEFF["Effective Binder: B_eff = C + k_S*S + k_F*F + k_Y*Y + k_L*L + k_Si*Si"]
    BEFF --> ABRAM["Abrams Law + Age Curve: f_c28 = A * (B_eff / W - a0)^n"]
    ABRAM --> REL["Log-Space Reliability: P(pass) = Phi(ln(f_c / f_ck) / sigma_total)"]
    VOL --> CARB["Carbon and Cost: ICE v3 (A1-A3) + Road Haul"]
    VOL --> DUR["Durability: Fick 2nd Law (Chloride) and k*sqrt(t) (Carbonation)"]
    REL --> CHK["EN 206 Exposure and Workability Checks"]
    CARB --> CHK
    DUR --> CHK
```

### Constrained Optimiser Flow

```mermaid
flowchart LR
    S1["1. Deterministic Random Search (~30,000 candidate mixes)"] --> F1{"2. Feasibility Gate"}
    F1 -->|"P(pass) >= target, EN 206, Paste >= 25.5%, CEM I >= 15%"| S2["3. Shrinking Pattern Search"]
    S2 --> OUT1["Recommended Mix and Carbon Floor"]
    F1 -->|"100% CEM I Run"| OUT2["Equal-Strength CEM I Baseline"]
```

---

## The Science

### 1. Strength & Efficiency Factors
Each supplementary material is assigned an efficiency factor ($k$) — the mass of ordinary Portland cement replaced by 1 kg of SCM at 28 days. The effective binder-to-water ratio drives Abrams' law:

$$f_{c,28} = A \cdot \left(\frac{B_{\text{eff}}}{W} - a_0\right)^n$$

$$B_{\text{eff}} = C + k_S S + k_F F + k_Y Y + k_L L + k_{Si} Si$$

- **Fitted on data**: $A$, $a_0$, $n$, slag ($k_S$), and fly ash ($k_F$) are fitted on **425 published 28-day mixes** from the UCI Concrete Compressive Strength dataset (Yeh, 1998; 1,030 total mixes from 1 to 365 days). The age-development function capturing slower early gain and stronger late gain in SCM-rich blends is fitted across all 1,030 records.
- **Literature provenance**: Calcined clay ($k_Y$), limestone ($k_L$), and silica fume ($k_{Si}$) factors are drawn from LC3 and silica-fume literature and are explicitly tagged as literature values throughout the UI — never presented as fitted.

### 2. Reliability-First Margin
Predicted strength is treated as a log-normal distribution rather than a point estimate. Out-of-fold model error ($\sigma_{\text{model}} = 0.182$) and plant batching variability ($\sigma_{\text{prod}}$, default 8%) combine in log space:

$$\sigma_{\text{total}} = \sqrt{(k_{\text{model}} \cdot \sigma_{\text{model}})^2 + \sigma_{\text{prod}}^2}$$

$$\text{Required Mean} = f_{ck} \cdot \exp(z \cdot \sigma_{\text{total}}), \qquad P(\text{pass}) = \Phi\!\left(\frac{\ln(f_c / f_{ck})}{\sigma_{\text{total}}}\right)$$

By default, $k_{\text{model}} = 0.5$ — half the calibration scatter is carried as a design allowance, reflecting that part of the scatter is dataset noise rather than model bias. The slider is exposed in the UI so engineers can inspect and adjust the assumption.

### 3. Embodied Carbon & Transport
Cradle-to-gate ($\text{A1–A3}$) emission factors from **ICE Database v3** are combined with road freight at **0.105 kg CO₂e per tonne-kilometre**. Every material's carbon factor and unit price is editable directly in the app so project teams can plug in supplier-specific EPDs.

### 4. Durability Indicators
- **Chloride ingress**: Solved via Fick's second law using the error-function ($\text{erf}$) profile against cover depth.
- **Carbonation**: Modelled with the $k\sqrt{t}$ ingress curve over a 50-year reference horizon.
- Both are presented as **comparative ranking indicators** alongside EN 206-1 Table F.1 exposure limits, not as substitutes for project-specific testing.

---

## Validation

| Metric | Value | Notes |
| --- | --- | --- |
| **Calibration dataset** | 1,030 mixes | UCI / Yeh (1998), ages 1–365 days |
| **28-day subset** | 425 mixes | Primary strength calibration |
| **$R^2$ (28-day)** | **0.766** | 7-parameter physical model |
| **RMSE (28-day)** | **7.11 MPa** | In-sample root mean square error |
| **Mean absolute error** | **14.3%** | Relative error across 28-day mixes |
| **5-Fold Cross-Validated RMSE** | **7.14 MPa** | Out-of-fold error used in reliability margin |
| **Model bias** | **−0.70 MPa** | Slight conservative under-prediction |

<div align="center">
<img src="assets/screenshots/06-validation.png" alt="Predicted vs Measured Parity Plot" width="90%" />
</div>

The UCI dataset contains near-duplicate mixes with noticeably different measured strengths, which places a natural noise floor near $R^2 \approx 0.77$ for an interpretable physical model. Instead of chasing a higher in-sample $R^2$ with an over-parameterised black box that extrapolates poorly, ClinkerLab measures its out-of-fold error and propagates it directly into the required design margin.

---

## Screenshots

### Desktop Views

| Mix Composition & Carbon | EN 206 Compliance & Durability |
| :---: | :---: |
| <img src="assets/screenshots/02-composition.png" alt="Mix Composition" /> | <img src="assets/screenshots/03-compliance.png" alt="Compliance Checks" /> |
| *Batch weights by absolute volume and per-material CO₂e breakdown* | *Exposure class checks, chloride initiation, and carbonation depth* |

| Constrained Optimiser | Carbon Floor Frontier |
| :---: | :---: |
| <img src="assets/screenshots/04-optimise.png" alt="Optimiser View" /> | <img src="assets/screenshots/05-frontier.png" alt="Carbon Floor Frontier" /> |
| *Lowest-carbon feasible mix vs. equal-strength CEM I baseline* | *Minimum achievable embodied carbon across reachable strength classes* |

| Mathematical Method | Parameter Provenance |
| :---: | :---: |
| <img src="assets/screenshots/07-method.png" alt="Method View" /> | <img src="assets/screenshots/08-method-provenance.png" alt="Parameter Provenance" /> |
| *Complete equations for strength, reliability, carbon, and durability* | *Clear distinction between fitted coefficients and literature values* |

### Mobile Responsive Views

<div align="center">
<table>
  <tr>
    <td align="center"><img src="assets/screenshots/09-mobile.png" alt="Mobile Overview" width="280" /><br /><sub><b>Mobile Overview</b> — Hero metrics & brief</sub></td>
    <td align="center"><img src="assets/screenshots/10-mobile-mix.png" alt="Mobile Mix Controls" width="280" /><br /><sub><b>Mobile Mix</b> — Touch-friendly sliders & readouts</sub></td>
  </tr>
</table>
</div>

### Additional Assets
- **Printable Mix Design Sheet**: [`assets/clinkerlab-mix-sheet.pdf`](assets/clinkerlab-mix-sheet.pdf) (generated via the in-app **Export sheet** button)
- **Walkthrough Video**: [`assets/clinkerlab-demo.mp4`](assets/clinkerlab-demo.mp4)

---

## Tech Stack

| Layer | Technology | Role |
| --- | --- | --- |
| **UI & State** | React 18, TypeScript 5.6 | Type-safe views, live brief/mix state, zero external UI kits |
| **Visualisation** | Hand-written SVG & CSS | Custom parity plots, gain curves, composition bars, print stylesheet |
| **Concurrency** | Web Workers (`optimizer.worker.ts`) | Non-blocking ~30,000-mix search + pattern refinement |
| **Build Tooling** | Vite 5.4 | Fast HMR dev server and static `dist/` bundle |
| **Testing** | Vitest 2.1 | 21 unit tests covering physics, durability, and optimiser constraints |
| **Calibration** | Python, NumPy, SciPy (`scripts/fit_model.py`) | Reproducible parameter fitting & 5-fold cross-validation |
| **Media & QA** | Playwright Core | Automated screenshot gallery generation (`scripts/shots.mjs`) |

---

## Quick Start

### Prerequisites
- **Node.js** (v18+ recommended) and **npm**
- *(Optional)* **Python 3** with `numpy` and `scipy` if you want to re-run calibration from scratch

### Installation & Commands

```bash
# 1. Install dependencies
npm install

# 2. Start the local development server (http://localhost:5173)
npm run dev

# 3. Run the 21 unit tests (model engine + optimiser)
npm test

# 4. Build the static production bundle into dist/
npm run build

# 5. Preview the production build locally (http://localhost:4173)
npm run preview
```

Because `npm run build` outputs a purely static site in `dist/` (with `base: './'`), it deploys unchanged to **GitHub Pages**, **Netlify**, **Vercel**, or **Cloudflare Pages**.

---

## Project Structure

```text
.
├── index.html                  # App entry point & metadata
├── package.json                # Dependencies & npm scripts
├── vite.config.ts              # Static build config (base: './')
├── calibration.json            # Root calibration export
├── assets/
│   ├── screenshots/            # 10 desktop & mobile UI captures (01–10)
│   ├── clinkerlab-mix-sheet.pdf# Sample exported 1-page mix sheet
│   └── clinkerlab-demo.mp4     # 60–90s product walkthrough video
├── public/fonts/               # Self-hosted Newsreader, IBM Plex Sans & Mono
├── scripts/
│   ├── fit_model.py            # Reproducible SciPy/NumPy calibration pipeline
│   ├── shots.mjs               # Playwright screenshot gallery generator
│   └── record.mjs              # Demo recording helper
├── src/
│   ├── App.tsx                 # Main shell, tab navigation & worker lifecycle
│   ├── optimizer.worker.ts     # Web Worker running constrained mix search
│   ├── styles.css              # Editorial layout & print-ready CSS
│   ├── data/
│   │   └── calibration.json    # Fitted parameters, CV metrics & 425-mix scatter
│   ├── model/
│   │   ├── materials.ts        # Material library: densities, ICE v3 CO₂e, prices
│   │   ├── engine.ts           # Batching, strength, carbon, cost, durability, P(pass)
│   │   └── optimise.ts         # Random + pattern search, Pareto frontier, CEM I baseline
│   └── ui/
│       ├── Controls.tsx        # Brief, Mix & editable EPD Library panels
│       ├── Charts.tsx          # SVG gain curve, composition bar & durability meters
│       ├── OptimiseView.tsx    # Optimised mix recommendation & carbon floor chart
│       ├── ValidationView.tsx  # Parity plot & out-of-fold error metrics
│       ├── MethodView.tsx      # Equation reference & provenance tables
│       └── Sheet.tsx           # Printable 1-page mix design sheet
└── tests/
    ├── engine.test.ts          # Physics, carbon, reliability & durability tests
    └── optimise.test.ts        # Constraint & baseline optimisation tests
```

---

## Data Sources & Credits

- **Strength Calibration**: Yeh, I.-C. (1998), *Modeling of strength of high-performance concrete using artificial neural networks*, *Cement and Concrete Research* 28(12); dataset via the [UCI Machine Learning Repository](https://archive.ics.uci.edu/dataset/165/concrete+compressive+strength).
- **Embodied Carbon Factors**: [ICE Database v3](https://circularecology.com/embodied-carbon-footprint-database.html), Circular Ecology (2019).
- **Transport Emissions**: UK Government GHG Conversion Factors (HGV, average laden).
- **Exposure Limits**: EN 206-1:2013, Table F.1 (informative), with national annexes acknowledged as governing.
- **Service-Life Approach**: *fib* Model Code for Concrete Structures 2010.
- **LC3 Chemistry**: Scrivener, K. et al. (2018), *Calcined clay limestone cements (LC3)*, *Cement and Concrete Research* 112.

---

## AI Disclosure

Built with AI assistance (code, copy, and interface design) during the hackathon period, as the event rules permit and require disclosing. All scientific equations, calibration parameters, and validation metrics are independently reproducible from `scripts/fit_model.py` and the dataset in this repository.

---

## Scope & Engineering Limits

- **Calibration envelope**: The underlying dataset covers $w/b \approx 0.35\text{–}0.75$, binder contents of $140\text{–}540\text{ kg/m}^3$, and strengths up to $82\text{ MPa}$. Predictions outside this box are extrapolations.
- **Specimen geometry**: The UCI dataset reports compressive strength without specimen geometry; ClinkerLab treats dataset values as 150 mm cube strength, with cylinder strength taken as $0.80 \times f_{c,\text{cube}}$.
- **Design aid disclaimer**: ClinkerLab is a preliminary mix-design and carbon-optimisation aid. Laboratory trial batches, fresh-property verification, and conformity testing govern what gets placed on site.
