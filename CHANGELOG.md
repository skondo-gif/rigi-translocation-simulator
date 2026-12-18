# Changelog

## 1.2.0 (draft; release date to be added)

The fixed velocities used in the analyses were updated from 0.39 / 0.81 nm/s to 0.45 / 0.93 nm/s (WT / Δ2CARD), the means of the moving-segment velocity data in `public/data/01_Moving_segment_velocity_WT_dCARD.csv` (segment level; rounded). The earlier values came from a previous analysis. Added (no existing file is changed except metadata: version numbers in `package.json`, `CITATION.cff`, `.zenodo.json`, and this README/CHANGELOG):

- `src/lib/constants_v2vel.ts`, `src/lib/simulation_v2vel.ts`, `src/lib/simulation_delayed_v2vel.ts`: copies of the engine files that differ only in the velocity constants / the import of them.
- `revision_analysis_v2vel/`: the analysis scripts of v1.1.0 that were re-run, pointed at the `_v2vel` engines (audit, sensitivity-sweep and interval-sweep scripts were not re-run and are not copied), `run_v2vel.sh`, and scripts for the example trials.
- `results_v2vel/`: key output tables.
- README: section "Updated velocities (v1.2.0)". Results of v1.1.0 (0.39 / 0.81 nm/s) remain in the archive for reference but are superseded.

Unchanged: `src/lib/simulation.ts`, `src/lib/simulation_delayed.ts`, `src/lib/constants.ts`, `src/lib/experiments.ts`, `revision_analysis/`, the app, `public/data/`.

## 1.1.0 (released; Zenodo DOI 10.5281/zenodo.25371159)

Added (no existing file of v1.0.0 is changed except metadata: version numbers in `package.json`,
`CITATION.cff`, `.zenodo.json`, and this README/CHANGELOG):

- `src/lib/simulation_delayed.ts`: copy of `src/lib/simulation.ts` with one rule changed. A molecule that
  is due is introduced only when the entrance is free (last molecule ≥ one particle diameter from the
  entrance) and is placed at position 0; nothing is placed outside the dsRNA.
- `revision_analysis/`: 40 files (39 analysis scripts and one engine variant, `simulation_variant_contactDistance.ts`) used for additional simulations (introduction interval
  sweep, entrance crowding, contact positions, example traces) in response to peer review.
  Scripts read `public/data/` and the engine files; output goes to `$RESULTS_DIR` (default `./results`).
- README: section "Injection rules and revision analyses".

Unchanged: `src/lib/simulation.ts`, `src/lib/experiments.ts`, the app, `public/data/`.

## 1.0.0 (2026-10-13)

Initial release (Zenodo DOI 10.5281/zenodo.23334132).
