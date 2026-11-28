# Model card — FIREWATCH UB ignition model

| | |
|---|---|
| **Model** | L2-regularised logistic regression + Platt calibration (`src/utils/mlModelEngine.ts`) |
| **Predicts** | P(≥ 1 verified fire in a khoroo during a calendar month) |
| **Status today** | **Locked** — there are 0 verified real incidents in the database, so no real model exists and the UI shows the transparent risk index only |
| **Intended use** | Prioritising prevention (inspections, stove/flue campaigns, public warnings) |
| **Not for** | Taking emergency calls, live dispatch, insurance or individual-household decisions |

## Features (11)
Ger household share · log population · road-access impedance · baseline response time · prior incident rate (strictly causal, months before only) · heating/wind seasonality · monthly max temperature · RH deficit · max wind · antecedent dry days · vapour-pressure deficit.
Weather features use the **district-month archive aggregate for every row** (positive or negative), which removed a target-leakage path present in the original code (positives used the exact fire-day weather).

## Training & evaluation
- **Data intake:** only rows with `dataOrigin === 'real'` and `isDemo !== true` pass `validateRealIncidentRow` (district, coordinates inside UB, date ≤ today, plausible response time, dedup by canonical key). DEMO rows can never enter — see `src/utils/mlHonesty.test.ts`.
- **Split:** chronological *fit* months → *calibration* months (Platt) → *validation* months (all reported metrics). The original code calibrated on half the validation set and then reported metrics on all of it (optimistic) — fixed.
- **Cross-validation:** rolling-origin temporal CV (4 folds) and leave-one-district-out spatial CV, reported as mean ± sd.
- **Metrics:** ROC-AUC, PR-AUC (imbalance-aware), Brier vs base-rate Brier (skill), log-loss, ECE with a reliability diagram.
- **Gate:** probabilities are published only if positives ≥ 10 train / 4 validation, AUC ≥ 0.65, Brier < baseline, ECE ≤ 0.12.
- **Class imbalance:** not re-weighted (we need calibrated probabilities); handled through PR-AUC and Brier skill.
- **Explanations:** per-prediction contributions `w_j · z_j` (logit space), top 4 per khoroo.
- **Compute:** server-side for real data; the in-browser **ML lab** runs a DEMO sandbox in a Web Worker.

## DEMO sandbox results (synthetic data — not about Ulaanbaatar)
Hidden rule: `logit = −3.4 + 1.9·ger + 1.2·heating + 0.9·dry air + 0.5·wind`, 3 years × 204 khoroos (seed 20261127):

| Metric | Value |
|---|---|
| ROC-AUC (validation) | 0.679 |
| PR-AUC | 0.472 (base rate ≈ 0.31) |
| Brier | 0.203 vs baseline 0.221 |
| ECE | 0.027 |
| Temporal CV AUC | 0.669 ± 0.042 (4 folds) |
| Spatial CV AUC | 0.648 ± 0.039 (8 folds) |

The model recovers the hidden "cold → heating → fires" structure (negative temperature/VPD weights, positive ger share). This only shows that the pipeline works.

## Limitations & risks
- No real labels yet; khoroo geometry is approximate; population and ger share are reference values.
- Under-reporting in incident logs would bias the model towards well-reported areas.
- A risk map can stigmatise neighbourhoods — the UI frames scores as *where prevention helps most*, never as blame, and always pairs them with concrete safety actions.

## Ethics & privacy
Incident import rejects personal data (phone numbers, register IDs, e-mails); public heat clusters are k-anonymous (k = 5).
