# Changelog

## 1.1.0 (draft; release date to be added)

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
