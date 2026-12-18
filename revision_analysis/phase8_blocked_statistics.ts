// phase8_blocked_statistics.ts
// -----------------------------------------------------------------------------
// Re-run the key comparisons (Model 0/2/3 comparison, Comparison B matched-velocity) using the
// SAME statistical design as the paper's own Fig. S5C-D: 20 fixed master seeds (42-61, one
// "block" per seed), 200 trials per block, mean +- SEM across the 20 blocks -- not a single
// 300-trial run at one seed. This directly answers "what is the seed-to-seed uncertainty" before
// this goes in front of a reviewer or the PI.
//
// Reuses the unmodified engine (simulation.ts, experiments.ts, STAT_SEEDS) exactly as
// audit_script.ts does, via runTrial directly (for the continuous "largest multimer reached"
// metric, which computeReachRatePerSeed does not expose) and computeReachRatePerSeed (for the
// threshold reach-rate curves, re-using the author's own function unmodified).
// -----------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation';
import { computeReachRatePerSeed, STAT_SEEDS } from '../src/lib/experiments';
import { PARTICLE_DIAMETER_NM, REFERENCE_VELOCITY_WT_NM_S, REFERENCE_VELOCITY_DCARD_NM_S } from '../src/lib/constants';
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
const N_PER_BLOCK = 200; // matches the paper's own "200 trials/block" reach-rate convention
const THRESHOLDS = [2, 3, 4, 5];

function mean(xs: number[]) { return xs.reduce((a, b) => a + b, 0) / xs.length; }
function sem(xs: number[]) {
  const m = mean(xs);
  const variance = xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1);
  return Math.sqrt(variance / xs.length);
}

/** Blocked "largest multimer reached per trial" statistic: mean per block (one value per seed),
 *  returned as the per-block array so mean+-SEM can be computed the same way as reach rate. */
function blockedMeanMaxCluster(dist: Distributions, params: SimulationParams, n: number): number[] {
  const perBlock: number[] = [];
  for (const seed of STAT_SEEDS) {
    const p: SimulationParams = { ...params, seed };
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const { result } = runTrial('WT', i, p, dist, false);
      sum += result.maxClusterSize;
    }
    perBlock.push(sum / n);
  }
  return perBlock;
}

const out: Record<string, unknown> = {};

// -----------------------------------------------------------------------------
// Model comparison: No-pause fixedMean (Model 0), No-pause distribution/velocity-het (Model 2),
// Native WT with pauses (Model 3) -- all at the published recruitment range [20,50) s.
// -----------------------------------------------------------------------------
{
  const noPauseFixedMean: SimulationParams = { ...BASE, velocityMode: 'fixedMean' };
  const noPauseDist: SimulationParams = { ...BASE, velocityMode: 'distribution' };
  const nativeWT: SimulationParams = { ...BASE, velocityMode: 'fixedMean' };
  const noPauseDistInput: Distributions = { velocity: WT.velocity, pauseDuration: WT.pauseDuration, pauseFrequency: [0] };

  const models: Record<string, { params: SimulationParams; dist: Distributions }> = {
    model0_noPause_fixedMean: { params: noPauseFixedMean, dist: noPauseDistInput },
    model2_noPause_velocityHet: { params: noPauseDist, dist: noPauseDistInput },
    model3_nativeWT_withPauses: { params: nativeWT, dist: WT },
  };

  const modelComparison: Record<string, unknown> = {};
  for (const [name, { params, dist }] of Object.entries(models)) {
    const reach = await computeReachRatePerSeed(dist, params, N_PER_BLOCK, THRESHOLDS);
    const maxClusterBlocks = blockedMeanMaxCluster(dist, params, N_PER_BLOCK);
    const reachSummary: Record<number, { mean: number; sem: number; blocks: number[] }> = {};
    for (const th of THRESHOLDS) {
      reachSummary[th] = { mean: mean(reach[th]), sem: sem(reach[th]), blocks: reach[th] };
    }
    modelComparison[name] = {
      reachRatePct: reachSummary,
      maxClusterSize: { mean: mean(maxClusterBlocks), sem: sem(maxClusterBlocks), blocks: maxClusterBlocks },
    };
  }
  out['model_comparison_blocked_20seeds_200trials'] = modelComparison;
}

// -----------------------------------------------------------------------------
// Comparison B: native WT (pauses) vs matched effective velocity (continuous, never stops)
// -----------------------------------------------------------------------------
{
  const F_PAUSE_WT = 0.251;
  const V_EFF_WT = (1 - F_PAUSE_WT) * REFERENCE_VELOCITY_WT_NM_S;
  const nativeParams: SimulationParams = { ...BASE, velocityMode: 'fixedMean' };
  const matchedParams: SimulationParams = { ...BASE, velocityMode: 'distribution' };
  const matchedDist: Distributions = { velocity: [V_EFF_WT], pauseDuration: [1], pauseFrequency: [0] };

  const conditions: Record<string, { params: SimulationParams; dist: Distributions }> = {
    native_WT_with_pauses: { params: nativeParams, dist: WT },
    matched_effective_velocity_no_pause: { params: matchedParams, dist: matchedDist },
  };

  const comparisonB: Record<string, unknown> = { F_pause_WT_used: F_PAUSE_WT, v_eff_WT: V_EFF_WT };
  for (const [name, { params, dist }] of Object.entries(conditions)) {
    const reach = await computeReachRatePerSeed(dist, params, N_PER_BLOCK, THRESHOLDS);
    const maxClusterBlocks = blockedMeanMaxCluster(dist, params, N_PER_BLOCK);
    const reachSummary: Record<number, { mean: number; sem: number; blocks: number[] }> = {};
    for (const th of THRESHOLDS) {
      reachSummary[th] = { mean: mean(reach[th]), sem: sem(reach[th]), blocks: reach[th] };
    }
    comparisonB[name] = {
      reachRatePct: reachSummary,
      maxClusterSize: { mean: mean(maxClusterBlocks), sem: sem(maxClusterBlocks), blocks: maxClusterBlocks },
    };
  }
  out['comparisonB_blocked_20seeds_200trials'] = comparisonB;
}

console.log(JSON.stringify(out, null, 2));
