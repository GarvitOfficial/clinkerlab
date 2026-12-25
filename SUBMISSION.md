# Devpost submission draft — ClinkerLab

Everything below is ready to paste. Nothing has been submitted.

---

## Project title

**ClinkerLab — reliability-first low-carbon concrete design**

## Tagline (Devpost "Elevator pitch")

Find the concrete mix that cuts the most carbon and still passes its strength class, with the model's
measured error priced into the design margin.

## Track

Computational Materials Science (also fits Sustainable Materials and Advanced Manufacturing).

## Built with

TypeScript, React, Vite, Web Workers, SVG, Python, NumPy, SciPy, Vitest, Playwright

---

## Inspiration

Cement is about 7% of global CO₂ emissions, and roughly half of that is process chemistry: the CO₂
leaves the kiln whatever fuel you burn. The lever is therefore less clinker per cubic metre. Slag, fly
ash and calcined clay can replace most of it — but a specifier has to be sure the blend still makes its
strength class, still meets its exposure class, and can still be placed. Most low-carbon concrete tools
are calculators that need the answer first. We wanted the inverse: state the requirement, get the mix.

## What it does

You give ClinkerLab a design brief: strength class (C20/25 to C50/60), exposure class (X0 to XS3), a
reliability target, cover depth and haul distance. It returns:

- **A live mix design** — batch weights by absolute volume, w/b, superplasticiser dose, aggregate
  content — with predicted 28-day strength, strength development to 365 days, embodied carbon, carbon
  intensity, cost, EN 206 exposure compliance, and chloride and carbonation service-life indicators.
- **The lowest-carbon mix that still passes** — a constrained search over roughly 30,000 candidate
  mixes, plus the carbon floor for every strength class it can reach, and the CEM I baseline it is
  measured against at equal strength.
- **The model's error, in public** — R², RMSE, mean absolute error and five-fold cross-validated RMSE
  on 425 published mixes, with a parity plot. That error is what the reliability calculation uses.

It runs entirely in the browser. No server, no account, no data leaves the tab.

## How we built it

**Strength.** Efficiency-factor binder plus Abrams' law. Each supplementary material is credited with
how many kilograms of Portland cement one kilogram replaces at 28 days; the effective binder over water
gives an effective w/b, and Abrams' law converts that to strength. The coefficients, including the slag
and fly-ash efficiency factors, are fitted on 425 published 28-day mixes from the UCI Concrete
Compressive Strength dataset (Yeh, 1998), and the age function is fitted on all 1,030 records from 1 to
365 days. Calcined clay, limestone and silica fume factors come from the LC3 and silica-fume literature
and are labelled as literature values throughout the app.

**Reliability.** Two scatter sources are combined in log space: the model's cross-validated error
(σ = 0.182) and plant batching variability (default 8%). The brief's reliability target fixes the
required mean strength, so the app reports P(pass) rather than a single number, and the "model
allowance" is a visible slider rather than a hidden fudge factor.

**Carbon.** Mass times cradle-to-gate factor for every constituent (ICE Database v3) plus road
transport, with editable factors and prices so a project can substitute its own EPD numbers.

**Durability.** Chloride ingress solved with Fick's second law and the error-function solution;
carbonation with k√t. Both are presented as comparative indicators, not as a specification.

**Optimiser.** Deterministic random search aimed at the strength constraint, then a shrinking pattern
search around the lowest-carbon survivors. Feasibility covers strength at the target reliability, w/b
and binder inside the exposure limits, paste volume, minimum CEM I, a cap of three supplementary
materials, and a water/binder ratio the admixture dose can actually deliver. It runs in a Web Worker so
the interface never blocks, and the CEM I baseline is a second optimisation at the same strength, so the
headline saving compares equal performance rather than equal mix.

**Interface.** Hand-written CSS and hand-written SVG charts. No chart library, no UI kit, no template.

## Challenges

The hardest part was refusing to let the optimiser cheat. Early versions produced 85% clinker
replacement mixes with 10% silica fume at w/b 0.33 and no superplasticiser — physically absurd, and
better on paper than any real concrete. Each of those escapes had to be closed with a real engineering
constraint (workability floor, paste volume, component count, exposure limits), and each constraint had
to be justified rather than tuned.

The second was honesty about accuracy. The calibration dataset contains near-duplicate mixes with very
different measured strengths, which caps achievable R² around 0.77 for a physical model of this size.
Rather than chase a nicer number with a flexible model that extrapolates badly, we kept the
interpretable model and made the error a first-class part of the product.

## Accomplishments

- A model whose error is measured out-of-fold and then used, not just reported.
- An optimiser that finds a C30/37 mix at about 110 kg CO₂e/m³ against a 320 kg CO₂e/m³ CEM I baseline
  at the same strength — a 66% reduction — while satisfying every exposure and workability constraint.
- A carbon floor curve that shows where the real limit is: the binding constraint is the water/binder
  ratio, not the binder quantity.
- 21 unit tests, a reproducible calibration pipeline, and a static build that runs anywhere.

## What we learned

Carbon accounting and strength prediction are the easy halves. The hard half is the design margin: how
much of a model's error belongs in the mix, and how to make that choice visible to the engineer who has
to sign the pour card. Every low-carbon concrete tool eventually meets the same question, and answering
it in public is more useful than a better regression.

## What's next

- Calibrate the calcined-clay and limestone factors on LC3 mix data instead of literature values.
- Replace the comparative durability indicators with a full fib Model Code service-life calculation
  parameterised by environment.
- Add a cost and carbon view per cubic metre of structural element, not per cubic metre of concrete.
- Trial-batch import: fit the plant's own recent cube results so the margin reflects that plant.

## Credits and disclosure

- Strength dataset: Yeh, I.-C. (1998), *Cement and Concrete Research* 28(12), via the UCI Machine
  Learning Repository.
- Carbon factors: ICE Database v3, Circular Ecology (2019).
- Transport: UK greenhouse-gas conversion factors (HGV, average laden).
- Exposure limits: EN 206-1:2013 Table F.1 (informative).
- Service life: fib Model Code 2010.
- LC3 chemistry: Scrivener et al. (2018).
- **AI tools were used** for code, copy and design during the hackathon period, as the rules permit and
  require disclosing. All scientific parameters are reproducible from `scripts/fit_model.py` and the
  data in the repository.

## Demonstration assets

- Screenshot gallery: `assets/screenshots/` (1500×1000, 3:2, judge-readable).
- Demo video: `assets/clinkerlab-demo.mp4`.
- Mix design sheet: `assets/clinkerlab-mix-sheet.pdf`.

## Video script (60–90 s)

1. **0:00** Design view. "Concrete is 7% of global CO₂, and half of that is the clinker itself.
   ClinkerLab designs the mix that cuts the most of it and still passes."
2. **0:10** Drag GGBS from 50% to 0% and back. Carbon jumps from 240 to 400 and back; the compliance
   strip flips. "Every kilogram of clinker you remove shows up here immediately."
3. **0:25** Switch the preset to LC3. "Calcined clay and limestone, the chemistry with the most room to
   move."
4. **0:35** Open Optimise. "Thirty thousand candidate mixes, checked against the strength class at a
   90% reliability target, the exposure limits and what a plant can actually place."
5. **0:55** Point at the result: about 110 kg CO₂e/m³, 66% below CEM I at equal strength. Apply it.
6. **1:05** Open Validation. "This is why the margin can be trusted: the model's error is measured
   out-of-fold at 7.1 MPa, and that number is what the reliability calculation uses."
7. **1:20** Close on the read-out. "ClinkerLab. Cut the clinker, keep the strength."
