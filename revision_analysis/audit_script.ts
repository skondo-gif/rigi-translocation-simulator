// audit_script.ts
// -----------------------------------------------------------------------------
// Phase 0 監査用スクリプト。元の legacy リポジトリ(skondo-gif/rigi-translocation-simulator)
// の simulation engine を一切改変せず、そのまま import して Node (tsx) から実行する。
// 目的:
//   (1) デフォルトパラメータ(App.tsx の DEFAULT_PARAMS: velocityMode='fixedMean',
//       injectionMode='random')で、Reviewer 2 Major Concern 2 の指摘通り
//       no-pause 条件が構造的に0%になることを、コード自体の実行で確認する
//       (これまでは文章・定数だけの検証だったが、ここで実際にシミュレーションを
//       走らせて確認する)。
//   (2) 著者がすでに組み込んでいる代替モード 'distribution'(速度を1ステップごとに
//       実測分布から再抽選する)を no-pause 条件に適用した場合に、速度の異質性だけで
//       接触が生じうるか（H2相当）をテストする。
//   (3) experiments.ts の computeReachRatePerSeed / computeOccupancyPerSeed を
//       そのまま使い、実際に Fig. S5 相当の数値(到達率)を再現する。
//
// 出力は全て JSON で標準出力に書き出す。レポジトリのコードは一切変更しない
// (読み取り専用の "audit_script.ts" を追加しているだけ)。
// -----------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation';
import { computeReachRatePerSeed, buildDistributionFor, STAT_SEEDS } from '../src/lib/experiments';
import { PARTICLE_DIAMETER_NM, REFERENCE_VELOCITY_WT_NM_S, REFERENCE_VELOCITY_DCARD_NM_S, RANDOM_INJECTION_MIN_S, RANDOM_INJECTION_MAX_S, RNA_LENGTH_NM } from '../src/lib/constants';
import type { Distributions, DistributionSet, SimulationParams } from '../src/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function readCsv(name: string): string {
  return fs.readFileSync(path.join(__dirname, '..', 'public', 'data', name), 'utf-8');
}

const velocityCsv = readCsv('01_Moving_segment_velocity_WT_dCARD.csv');
const pauseDurationCsv = readCsv('02_Pause_segment_duration_WT_dCARD.csv');
const pauseFrequencyCsv = readCsv('03_Pause_frequency_WT_dCARD.csv');

const vel = parseVelocityCsv(velocityCsv);
const pdur = parsePauseDurationCsv(pauseDurationCsv);
const pfreq = parsePauseFrequencyCsv(pauseFrequencyCsv);

const DISTS: DistributionSet = {
  WT: { velocity: vel.values.WT, pauseDuration: pdur.values.WT, pauseFrequency: pfreq.values.WT },
  dCARD: { velocity: vel.values.dCARD, pauseDuration: pdur.values.dCARD, pauseFrequency: pfreq.values.dCARD },
};

console.error('--- loaded distributions (n) ---');
console.error('velocity WT/dCARD:', DISTS.WT.velocity.length, DISTS.dCARD.velocity.length);
console.error('pauseDuration WT/dCARD:', DISTS.WT.pauseDuration.length, DISTS.dCARD.pauseDuration.length);
console.error('pauseFrequency WT/dCARD:', DISTS.WT.pauseFrequency.length, DISTS.dCARD.pauseFrequency.length);

const out: Record<string, unknown> = {};

// -----------------------------------------------------------------------------
// (0) constants actually used by the published default configuration
// -----------------------------------------------------------------------------
out.constants_used_for_default_run = {
  PARTICLE_DIAMETER_NM,
  REFERENCE_VELOCITY_WT_NM_S,
  REFERENCE_VELOCITY_DCARD_NM_S,
  RANDOM_INJECTION_MIN_S,
  RANDOM_INJECTION_MAX_S,
  RNA_LENGTH_NM,
  dt_critical_s_WT: PARTICLE_DIAMETER_NM / REFERENCE_VELOCITY_WT_NM_S,
};

// -----------------------------------------------------------------------------
// (1) DEFAULT (legacy, as actually shipped) params: fixedMean velocity, random injection
// -----------------------------------------------------------------------------
const DEFAULT_PARAMS: SimulationParams = {
  moleculeCount: 20,
  injectionIntervalS: 20,
  injectionMode: 'random',
  randomInjectionMinS: RANDOM_INJECTION_MIN_S,
  randomInjectionMaxS: RANDOM_INJECTION_MAX_S,
  velocityMode: 'fixedMean',
  filamentThreshold: 5,
  seed: 42,
  trialsPerCondition: 300,
};

function runManyTrials(condition: 'WT' | 'dCARD', dist: Distributions, params: SimulationParams, n: number) {
  let maxClusterSizes: number[] = [];
  let anyContact = 0; // maxClusterSize >= 2 ever during the trial
  for (let i = 0; i < n; i++) {
    const { result } = runTrial(condition, i, params, dist, false);
    maxClusterSizes.push(result.maxClusterSize);
    if (result.everFormedFilament) {
      // filamentThreshold could be >2; track separately below using maxClusterSize
    }
    if (result.maxClusterSize >= 2) anyContact++;
  }
  return {
    n,
    fractionWithAnyContact: anyContact / n,
    maxClusterSizeMean: maxClusterSizes.reduce((a, b) => a + b, 0) / n,
    maxClusterSizeDistribution: (() => {
      const counts: Record<number, number> = {};
      for (const s of maxClusterSizes) counts[s] = (counts[s] ?? 0) + 1;
      return counts;
    })(),
  };
}

// 1a. Legacy default, WT no-pause (pauseFrequency forced to 0), fixedMean velocity
{
  const noPauseDist: Distributions = { velocity: DISTS.WT.velocity, pauseDuration: DISTS.WT.pauseDuration, pauseFrequency: [0] };
  const params: SimulationParams = { ...DEFAULT_PARAMS, velocityMode: 'fixedMean' };
  out['1a_legacy_fixedMean_noPause_300trials'] = runManyTrials('WT', noPauseDist, params, 300);
}

// 1b. Same no-pause condition but with the author's built-in 'distribution' velocityMode
//     (velocity resampled every 0.1s step from the measured WT distribution) — tests whether
//     velocity heterogeneity ALONE (H2) can produce contact without any pausing.
{
  const noPauseDist: Distributions = { velocity: DISTS.WT.velocity, pauseDuration: DISTS.WT.pauseDuration, pauseFrequency: [0] };
  const params: SimulationParams = { ...DEFAULT_PARAMS, velocityMode: 'distribution' };
  out['1b_distributionMode_noPause_300trials'] = runManyTrials('WT', noPauseDist, params, 300);
}

// 1c. Sanity: legacy fixedMean, WT native (pauses on) — should show substantial contact
{
  const params: SimulationParams = { ...DEFAULT_PARAMS, velocityMode: 'fixedMean' };
  out['1c_legacy_fixedMean_WTnative_300trials'] = runManyTrials('WT', DISTS.WT, params, 300);
}

// 1d. distribution-mode, WT native (both velocity heterogeneity AND pausing) for comparison
{
  const params: SimulationParams = { ...DEFAULT_PARAMS, velocityMode: 'distribution' };
  out['1d_distributionMode_WTnative_300trials'] = runManyTrials('WT', DISTS.WT, params, 300);
}

// -----------------------------------------------------------------------------
// (2) Reproduce the published reach-rate figure exactly as experiments.ts computes it
//     (20 seeds x 200 trials/seed, thresholds 2,3,4,5), for wtNative/dcNative/velocityKO/noPause
// -----------------------------------------------------------------------------
async function reproduceReachRate() {
  const conditions: Array<'wtNative' | 'dcNative' | 'velocityKO' | 'noPause'> = [
    'wtNative', 'dcNative', 'velocityKO', 'noPause',
  ];
  const reach: Record<string, Record<number, { mean: number; sem: number; values: number[] }>> = {};
  for (const id of conditions) {
    const dist = buildDistributionFor(DISTS, id);
    const r = await computeReachRatePerSeed(dist, DEFAULT_PARAMS, 200, [2, 3, 4, 5]);
    reach[id] = {};
    for (const th of [2, 3, 4, 5]) {
      const values = r[th];
      const m = values.reduce((a, b) => a + b, 0) / values.length;
      const variance = values.reduce((a, b) => a + (b - m) ** 2, 0) / (values.length - 1);
      reach[id][th] = { mean: m, sem: Math.sqrt(variance / values.length), values };
    }
  }
  return reach;
}

const reachRate = await reproduceReachRate();
out['2_reproduced_reach_rate_fig_S5_equivalent'] = reachRate;

console.log(JSON.stringify(out, null, 2));
