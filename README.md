# RIG-I translocation simulator

A one-dimensional simulation of RIG-I molecules translocating along dsRNA, pausing, and forming
multi-molecule complexes, built to examine how pausing relates to filament formation
(WT vs. Δ2CARD RIG-I). The simulator runs in the browser (React + TypeScript + Vite); the user
interface is in Japanese.

- Archived releases (Zenodo):
  - v1.1.0 (adds the revision analyses described below): DOI _to be added after release_
  - v1.0.0 (version submitted with the manuscript): [10.5281/zenodo.23334132](https://doi.org/10.5281/zenodo.23334132)
  - all versions: [10.5281/zenodo.23334131](https://doi.org/10.5281/zenodo.23334131)
- Paper: _to be added_

## Model

| Item | Value |
|---|---|
| dsRNA | straight line, 106 nm |
| RIG-I | circle, 7.04022 nm in diameter |
| Time step | 0.1 s |
| Maximum duration | 400 s per run, frames at 0, 0.1, …, 400 s (a run ends earlier once every molecule has left the dsRNA) |
| Molecules per run | up to 20 |
| Introduction | sequential at the 5′ end; the gap to the previous molecule is drawn uniformly from 20–50 s |
| Velocity | constant mean velocity per construct: WT 0.39 nm/s, Δ2CARD 0.81 nm/s (default; the app can optionally resample the measured velocities at every step instead) |
| Pause duration, pause frequency | each drawn once per molecule at its introduction, by resampling (with replacement) the measured values in `public/data/` |

Rules:

- Molecules move unidirectionally from the 5′ end toward the other end. A molecule that reaches the
  far end (106 nm) is treated as dissociated and no longer blocks the molecules behind it.
- A molecule cannot overtake the molecule ahead: its step is limited so that the centre-to-centre
  distance stays at least one particle diameter. The limit is recomputed at every step, so a trailing
  molecule advances again as soon as the molecule ahead moves away.
- Two molecules whose centre-to-centre distance is ≤ one particle diameter are bound. A group of
  bound molecules is a complex; an unbound molecule is a complex of size 1. Complexes are recomputed
  from positions at every step; there is no persistent bound state, bond lifetime, or binding
  probability.
- A pause frequency of *f* events/100 s of moving time is converted to a moving time of 100/*f* s
  before each pause (no pause if *f* = 0).
- A molecule that is due for introduction while the 5′ entrance is blocked waits just outside the
  entrance (position < 0). These waiting molecules are counted in the same contact groups.
  (This is the rule of `src/lib/simulation.ts`, used by the app and by v1.0.0. An alternative rule is
  provided in `src/lib/simulation_delayed.ts`; see "Injection rules" below.)

Randomness: every trial draws from its own pseudo-random sequence (`mulberry32`, initialised by
hashing `seed:condition:trialIndex` with `xmur3`; see `src/lib/rng.ts`), so identical inputs always
give identical results.

## Injection rules and revision analyses (added in v1.1.0)

`src/lib/simulation.ts` and the app are unchanged from v1.0.0. v1.1.0 only adds files:

**Two injection rules.** The engine in `src/lib/simulation.ts` ("original" rule) introduces a molecule
at its scheduled time even if the 5′ entrance is occupied; the new molecule is then placed outside the
dsRNA (position < 0), in contact with the molecule ahead, and is counted in the contact groups.
`src/lib/simulation_delayed.ts` ("delayed" rule) is a copy of the engine that differs in one place:
a molecule that is due is introduced only when the last molecule on the dsRNA is at least one particle
diameter (7.04022 nm) from the entrance, and it is then placed at position 0. Nothing is ever placed
outside the dsRNA. The two files can be compared with `diff src/lib/simulation.ts src/lib/simulation_delayed.ts`.
The delayed rule is a sensitivity analysis, not a refit: no measured value was changed.

**Analysis scripts** in `revision_analysis/` (run with `npx tsx`, from the repository root). They import
the engine files and the data in `public/data/` without modifying them. Output goes to `$RESULTS_DIR`
(default `./results`). Some scripts do not create their output folders; run
`mkdir -p results/phase10_reanalysis results/phase11_chosen_45_75 results/phase9/delayed_injection` first.

| Group | Scripts | Purpose |
|---|---|---|
| Audit of the v1.0.0 model | `audit_script.ts`, `phase3_model_hierarchy.ts`, `phase6_sensitivity_sweeps.ts`, `phase6e_contact_distance_sweep.ts` (uses `simulation_variant_contactDistance.ts`, a copy of the engine with the contact distance made a parameter), `phase8_blocked_statistics.ts` | Reproduce v1.0.0 results, model-hierarchy and sensitivity sweeps (original rule) |
| Introduction-interval sweep | `phase9_interval_sweep.ts`, `phase9_interval_sweep_T5.ts`, `phase9_delayed_reach.ts`, `phase10_interval_sensitivity.ts` | Reach rates and contact positions versus the introduction interval, with and without pauses |
| Re-analysis of Fig. S5B–D under both rules | `phase10_reanalysis.ts`, `phase11_reanalysis_chosen.ts` | S5B occupancy and S5C/D reach rates, original and delayed rule (seeds 42–61) |
| Entrance crowding and entry timing | `phase10_entry_interval*.ts`, `phase10_schedule_torig.ts`, `phase11_entrance_crowding.ts`, `phase11_entry_interval_45_75.ts`, `phase11_schedule_delay.ts`, `phase11_waiting_timecourse.ts`, `phase12_nopause_gaps.ts`, `phase13_nopause_crowding.ts` | How many molecules wait at the entrance, and when molecules actually enter |
| Contact positions | `phase10_contact_onsets.ts`, `phase11_contact_onsets_chosen.ts` | Where along the dsRNA a contact first occurs |
| Example traces and trial search | `phase9_trace_*.ts`, `phase10_trace_T20.ts`, `phase11_trace_*.ts`, `trace_np6.ts`, `search_S5A.ts`, `phase14*.ts` | Position-versus-time traces; search of trials for illustrative snapshots (all trials are tabulated; none is excluded from the tables) |

**Reproducing the key numbers** (about 1.5 minutes on one core):

```bash
npm ci
RESULTS_DIR=results npx tsx revision_analysis/phase10_reanalysis.ts
```

writes `results/phase10_reanalysis/{reach_blocks,occupancy_blocks,molecules_introduced_blocks}.csv`.
Means over the 20 blocks of the percentage of trials in which the largest complex reached at least
2 / 3 / 4 / 5 molecules (seeds 42–61, 200 trials per block, 20–50 s random introduction interval, 400 s):

| Condition | Rule | ≥2 | ≥3 | ≥4 | ≥5 |
|---|---|---|---|---|---|
| WT | original | 100.0 | 99.2 | 92.1 | 74.5 |
| WT | delayed | 100.0 | 98.1 | 81.1 | 51.8 |
| Δ2CARD velocity, WT pauses | original | 99.5 | 89.3 | 68.5 | 46.5 |
| Δ2CARD velocity, WT pauses | delayed | 99.5 | 89.1 | 67.4 | 44.5 |
| WT without pauses | both | 0 | 0 | 0 | 0 |

Interpretation notes:

- Without pauses all molecules move at the same constant velocity from the same position. With an
  introduction interval of at least 20 s the gap between neighbours (≥ 0.39 nm/s × 20 s = 7.8 nm)
  exceeds the contact distance (7.04 nm) and never shrinks, so no contact occurs by construction.
  The critical interval is the contact distance divided by the velocity (about 18 s).
- With a shorter interval, contacts without pauses arise at the entrance (original rule: from
  molecules placed outside the dsRNA; delayed rule: from molecules queuing behind the entrance).
- "Contact" is a geometric proximity (centre distance ≤ 7.04022 nm) in this model. It does not
  represent a persistent complex or biochemical activation.
- With the delayed rule at an interval shorter than the entrance-clearing time (about 18 s) the entry
  rate is capped at about one molecule per 18 s, so intervals of 5 s and 10 s give almost the same results.

## Statistics used for the figures

All statistics use 20 fixed random numbers (seeds 42–61), each defining one independent block.

- **Complex-size occupancy**: one 400-s simulation is a trial; 15 trials make one block. In each
  trial the complex size (1, 2, 3, 4, ≥5) of every molecule on the dsRNA is recorded every 10 s from
  40 s to 400 s (37 records per trial; the first 30 s are excluded because few molecules have entered
  the dsRNA), excluding molecules not yet introduced or already dissociated. The occupancy of each
  size is its share of all records of the block (`computeOccupancyPerSeed` in
  `src/lib/experiments.ts`).
- **Complex-size reach rate**: 200 trials per block. For each trial the largest complex size reached
  is compared with the thresholds 2, 3, 4 and 5; the reach rate is the percentage of the block's 200
  trials that met each threshold.
- **Paired design**: within a block, WT and each knockout condition use the same trial numbers and
  therefore the same random draws; they differ only in which measured distribution is applied
  (`buildDistributionFor` in `src/lib/experiments.ts`).

Values regenerated with this release may differ from those plotted in the manuscript figures in the
first decimal place (at most about 0.4 percentage points for occupancy and 0.1 for reach rate); the
conclusions and the significance of every comparison are unchanged.

## Running

Requires Node.js 18 or later (developed with Node 24 / npm 11).

```bash
npm ci
npm run dev        # open the printed URL (default http://localhost:5173)
npm run typecheck
npm run build      # output in dist/
```

The figures are regenerated in the app with the **図の生成 (Figure generator)** panel. The four
snapshot panels (WT, ΔCARD, WT without pausing, WT with ΔCARD velocity) are regenerated with

```bash
npm run snapshots  # writes snapshots/*.svg and snapshots/snapshots_meta.json
```

## Data (`public/data/`)

Measured by HS-AFM. Each CSV has a `Group` column (WT / ΔCARD). Files without a suffix are the ones
used by the simulator and are identical to the `_ge3s` files (segments of at least 3 s).

| File | Quantity | n (WT / ΔCARD) |
|---|---|---|
| `01_Moving_segment_velocity_WT_dCARD.csv` | moving velocity (nm/s) | 60 / 19 |
| `02_Pause_segment_duration_WT_dCARD.csv` | pause duration (s) | 27 / 4 |
| `03_Pause_frequency_WT_dCARD.csv` | pause frequency (events / 100 s of moving time) | 16 / 10 |

The remaining files (`_nocutoff_backup`, `_ge1.3s`, `_ge2s`, `_ge3s`) are the same measurements with
other cutoffs, kept for sensitivity analyses; they can be loaded from the app's data panel.

## Layout

```
src/lib/        simulation engine (simulation.ts; simulation_delayed.ts = alternative injection rule), constants, RNG, CSV parsing, experiments, statistics
revision_analysis/  analysis scripts added in v1.1.0 (see above)
src/components/ user interface and figure generation
public/data/    measured distributions (CSV)
scripts/        make_snapshots.ts (snapshot figures)
```

## License and citation

Released under the MIT License (see `LICENSE`). To cite this software, use the metadata in
`CITATION.cff` (GitHub's "Cite this repository") or the DOI above.
