// phase6e_contact_distance_sweep.ts
// -----------------------------------------------------------------------------
// Phase 6, sweep (5): Contact distance x Recruitment interval.
// Uses simulation_variant_contactDistance.ts (a modified copy of simulation.ts whose ONLY
// change is exposing PARTICLE_DIAMETER_NM as a configurable params.contactDistanceNm field —
// see that file's header comment for the full rationale and the exclusion/contact-threshold
// conflation caveat). The ORIGINAL simulation.ts is untouched and still used for sweeps 1-4.
//
// Before trusting the variant for new conditions, we first reproduce Model 0 exactly
// (contactDistanceNm omitted -> should fall back to the real PARTICLE_DIAMETER_NM constant and
// give the same structural 0.00% as audit_script.ts's 1a result) as a regression check.
// -----------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrialVariant, DEFAULT_PARTICLE_DIAMETER_NM, type SimulationParamsWithContactDistance } from './simulation_variant_contactDistance';
import { REFERENCE_VELOCITY_WT_NM_S } from '../src/lib/constants';
import type { Distributions } from '../src/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function readCsv(name: string): string {
  return fs.readFileSync(path.join(__dirname, '..', 'public', 'data', name), 'utf-8');
}
const vel = parseVelocityCsv(readCsv('01_Moving_segment_velocity_WT_dCARD.csv'));
const pdur = parsePauseDurationCsv(readCsv('02_Pause_segment_duration_WT_dCARD.csv'));
const pfreq = parsePauseFrequencyCsv(readCsv('03_Pause_frequency_WT_dCARD.csv'));
const WT: Distributions = { velocity: vel.values.WT, pauseDuration: pdur.values.WT, pauseFrequency: pfreq.values.WT };

const BASE: SimulationParamsWithContactDistance = {
  moleculeCount: 20,
  injectionIntervalS: 20,
  injectionMode: 'random',
  randomInjectionMinS: 20,
  randomInjectionMaxS: 50,
  velocityMode: 'fixedMean',
  filamentThreshold: 5,
  seed: 42,
  trialsPerCondition: 300,
};
const N_TRIALS = 300;
const noPauseDist: Distributions = { velocity: WT.velocity, pauseDuration: WT.pauseDuration, pauseFrequency: [0] };

function runMany(dist: Distributions, params: SimulationParamsWithContactDistance, n: number) {
  let anyContact = 0;
  let maxSum = 0;
  for (let i = 0; i < n; i++) {
    const { result } = runTrialVariant('WT', i, params, dist);
    if (result.maxClusterSize >= 2) anyContact++;
    maxSum += result.maxClusterSize;
  }
  return { fractionWithAnyContact: anyContact / n, maxClusterSizeMean: maxSum / n, n };
}

const out: Record<string, unknown> = {};

// --- Regression check: variant with contactDistanceNm OMITTED must match Model 0 exactly ---
out['regression_check_variant_matches_model0_legacy_default'] = runMany(noPauseDist, BASE, N_TRIALS);

// --- Sweep (5): Contact distance x Recruitment interval, NO pause, fixedMean velocity (WT, 0.39 nm/s) ---
// Contact-distance values: 7.04022 nm is the AFM-measured RIG-I particle diameter used
// throughout the paper (empirical). The others are EXPLORATORY sensitivity values only,
// bracketing it loosely (roughly the range AFM apparent-width/domain-spacing measurements in
// the manuscript's own helicase/CTD discussion span, ~5-12 nm) — they are NOT independently
// measured contact distances and must not be reported as such.
const CONTACT_DISTANCES_NM = [3.5, 5, 7.04022, 9, 12];
const GAP_MINS = [10, 14, 17, 18.05, 19, 20, 25, 30, 40, 60];
const GAP_WIDTH = 30;

const grid: Array<{ contactDistanceNm: number; gapMinS: number; deltaTCriticalS: number; fractionWithAnyContact: number; maxClusterSizeMean: number }> = [];
for (const dC of CONTACT_DISTANCES_NM) {
  for (const gapMin of GAP_MINS) {
    const params: SimulationParamsWithContactDistance = {
      ...BASE,
      contactDistanceNm: dC,
      randomInjectionMinS: gapMin,
      randomInjectionMaxS: gapMin + GAP_WIDTH,
    };
    const r = runMany(noPauseDist, params, N_TRIALS);
    grid.push({ contactDistanceNm: dC, gapMinS: gapMin, deltaTCriticalS: dC / REFERENCE_VELOCITY_WT_NM_S, ...r });
  }
}
out['sweep5_contactDistance_x_recruitmentInterval_noPause_fixedMeanWT'] = grid;
out['note_default_particle_diameter_nm'] = DEFAULT_PARTICLE_DIAMETER_NM;

console.log(JSON.stringify(out, null, 2));
