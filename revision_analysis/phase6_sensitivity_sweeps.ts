// phase6_sensitivity_sweeps.ts
// -----------------------------------------------------------------------------
// Phase 6: priority 2D sensitivity sweeps (1)(2)(3)(4) of the 5 requested.
// Reuses the UNMODIFIED engine (simulation.ts via runTrial) exactly as audit_script.ts /
// phase3_model_hierarchy.ts do. Sweep (5) "contact distance x recruitment interval" is NOT
// done here because contact distance (PARTICLE_DIAMETER_NM) is a hard-coded constant inside
// simulation.ts, not an exposed SimulationParams field — it is done separately in
// phase6e_contact_distance_sweep.ts against an explicitly-labeled variant engine copy.
//
// Grids are intentionally modest (not exhaustive) — this is a first-pass sensitivity scan to
// map out the qualitative regimes, not a publication-grade Sobol/Morris analysis. All trial
// counts and conditions are reported so the reader can judge statistical precision themselves.
// -----------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation';
import { mulberry32 } from '../src/lib/rng';
import type { Distributions, SimulationParams } from '../src/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function readCsv(name: string): string {
  return fs.readFileSync(path.join(__dirname, '..', 'public', 'data', name), 'utf-8');
}
const vel = parseVelocityCsv(readCsv('01_Moving_segment_velocity_WT_dCARD.csv'));
const pdur = parsePauseDurationCsv(readCsv('02_Pause_segment_duration_WT_dCARD.csv'));
const pfreq = parsePauseFrequencyCsv(readCsv('03_Pause_frequency_WT_dCARD.csv'));
const WT: Distributions = { velocity: vel.values.WT, pauseDuration: pdur.values.WT, pauseFrequency: pfreq.values.WT };

const BASE: SimulationParams = {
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

function runMany(dist: Distributions, params: SimulationParams, n: number) {
  let anyContact = 0;
  let maxSum = 0;
  for (let i = 0; i < n; i++) {
    const { result } = runTrial('WT', i, params, dist, false);
    if (result.maxClusterSize >= 2) anyContact++;
    maxSum += result.maxClusterSize;
  }
  return { fractionWithAnyContact: anyContact / n, maxClusterSizeMean: maxSum / n, n };
}

// Recruitment-interval grid shared by sweeps (1)(2)(4), spanning well below/above Delta_t_critical
const GAP_MINS = [10, 14, 17, 18.05, 19, 20, 25, 30, 40, 60];
const GAP_WIDTH = 30; // gapMax = gapMin + GAP_WIDTH, same convention as phase3

function paramsWithGap(base: SimulationParams, gapMin: number): SimulationParams {
  return { ...base, randomInjectionMinS: gapMin, randomInjectionMaxS: gapMin + GAP_WIDTH };
}

const out: Record<string, unknown> = {};

// -----------------------------------------------------------------------------
// Sweep (1): Recruitment interval x Moving velocity, NO pause, constant velocity
// (generalizes Model 1 across a range of velocities, not just the two measured constructs)
// -----------------------------------------------------------------------------
{
  const velocities = [0.2, 0.3, 0.39, 0.5, 0.6, 0.81, 1.0]; // nm/s; 0.39/0.81 are the measured WT/dCARD means, others exploratory
  const noPause = (v: number): Distributions => ({ velocity: [v], pauseDuration: [1], pauseFrequency: [0] });
  const grid: Array<{ gapMinS: number; velocity: number; fractionWithAnyContact: number; maxClusterSizeMean: number }> = [];
  for (const gapMin of GAP_MINS) {
    for (const v of velocities) {
      const params = { ...paramsWithGap(BASE, gapMin), velocityMode: 'distribution' as const };
      const r = runMany(noPause(v), params, N_TRIALS);
      grid.push({ gapMinS: gapMin, velocity: v, ...r });
    }
  }
  out['sweep1_recruitmentInterval_x_velocity_noPause'] = grid;
}

// -----------------------------------------------------------------------------
// Sweep (2): Recruitment interval x Velocity heterogeneity (CV), NO pause.
// Synthetic truncated-normal velocity distributions, mean fixed at measured WT mean (0.39 nm/s),
// CV swept as an EXPLORATORY sensitivity parameter (not claimed to be measured) since the
// empirical distribution has one fixed CV; candidate CVs per the task's suggested list.
// Truncated at >=0 by resampling (rejection), generated with a fixed, documented seed
// (NOT the per-trial engine RNG) so the input arrays are reproducible and auditable.
// -----------------------------------------------------------------------------
{
  const MEAN_V = 0.39;
  const CVS = [0, 0.1, 0.2, 0.3, 0.5];
  const N_SAMPLES = 4000;
  function truncatedNormalSamples(mean: number, cv: number, n: number, seed: number): number[] {
    if (cv === 0) return [mean];
    const sd = mean * cv;
    const rng = mulberry32(seed);
    const out: number[] = [];
    // Box-Muller, rejecting negative draws (sd is modest relative to mean for cv<=0.5, so
    // rejection rate is low; documented here rather than silently truncating/clamping).
    while (out.length < n) {
      const u1 = rng();
      const u2 = rng();
      const z = Math.sqrt(-2 * Math.log(u1 || 1e-12)) * Math.cos(2 * Math.PI * u2);
      const x = mean + sd * z;
      if (x > 0) out.push(x);
    }
    return out;
  }
  const grid: Array<{ gapMinS: number; cv: number; empiricalMean: number; empiricalSd: number; fractionWithAnyContact: number; maxClusterSizeMean: number }> = [];
  for (const gapMin of GAP_MINS) {
    for (const cv of CVS) {
      const samples = truncatedNormalSamples(MEAN_V, cv, N_SAMPLES, 1000 + Math.round(cv * 1000));
      const m = samples.reduce((a, b) => a + b, 0) / samples.length;
      const sd = Math.sqrt(samples.reduce((a, b) => a + (b - m) ** 2, 0) / samples.length);
      const dist: Distributions = { velocity: samples, pauseDuration: [1], pauseFrequency: [0] };
      const params = { ...paramsWithGap(BASE, gapMin), velocityMode: 'distribution' as const };
      const r = runMany(dist, params, N_TRIALS);
      grid.push({ gapMinS: gapMin, cv, empiricalMean: m, empiricalSd: sd, ...r });
    }
  }
  out['sweep2_recruitmentInterval_x_velocityCV_noPause'] = grid;
}

// -----------------------------------------------------------------------------
// Sweep (3): Pause frequency x Pause duration, legacy default recruitment [20,50) s,
// constant (fixedMean) velocity at the measured WT mean. Both axes are MULTIPLIERS applied to
// the measured WT empirical distributions (preserves the measured SHAPE / relative spread while
// scanning magnitude) rather than independently-invented values, per the task's caution against
// treating correlated, measured quantities as free independent parameters.
// -----------------------------------------------------------------------------
{
  const F_MULTS = [0, 0.25, 0.5, 1, 1.5, 2];
  const D_MULTS = [0, 0.25, 0.5, 1, 1.5, 2];
  const grid: Array<{ freqMult: number; durMult: number; fractionWithAnyContact: number; maxClusterSizeMean: number }> = [];
  for (const fMult of F_MULTS) {
    for (const dMult of D_MULTS) {
      const scaledFreq = fMult === 0 ? [0] : WT.pauseFrequency.map((v) => v * fMult);
      const scaledDur = dMult === 0 ? [0.001] : WT.pauseDuration.map((v) => v * dMult);
      const dist: Distributions = { velocity: WT.velocity, pauseDuration: scaledDur, pauseFrequency: scaledFreq };
      const params = { ...paramsWithGap(BASE, 20), velocityMode: 'fixedMean' as const };
      const r = runMany(dist, params, N_TRIALS);
      grid.push({ freqMult: fMult, durMult: dMult, ...r });
    }
  }
  out['sweep3_pauseFrequency_x_pauseDuration_legacyRecruitment'] = grid;
}

// -----------------------------------------------------------------------------
// Sweep (4): Recruitment interval x Pause frequency (pause duration fixed at measured WT shape),
// constant (fixedMean) velocity at the measured WT mean.
// -----------------------------------------------------------------------------
{
  const F_MULTS = [0, 0.25, 0.5, 1, 1.5, 2];
  const grid: Array<{ gapMinS: number; freqMult: number; fractionWithAnyContact: number; maxClusterSizeMean: number }> = [];
  for (const gapMin of GAP_MINS) {
    for (const fMult of F_MULTS) {
      const scaledFreq = fMult === 0 ? [0] : WT.pauseFrequency.map((v) => v * fMult);
      const dist: Distributions = { velocity: WT.velocity, pauseDuration: WT.pauseDuration, pauseFrequency: scaledFreq };
      const params = { ...paramsWithGap(BASE, gapMin), velocityMode: 'fixedMean' as const };
      const r = runMany(dist, params, N_TRIALS);
      grid.push({ gapMinS: gapMin, freqMult: fMult, ...r });
    }
  }
  out['sweep4_recruitmentInterval_x_pauseFrequency'] = grid;
}

console.log(JSON.stringify(out, null, 2));
