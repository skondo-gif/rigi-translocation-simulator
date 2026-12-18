// phase9_interval_sweep.ts
// -----------------------------------------------------------------------------
// Additional simulation for Reviewer 2, Major Concern 2 (advisor's plan, 2026-12-09):
// vary the molecule-introduction interval, with and without pauses, and record WHERE along the
// dsRNA each new molecule-molecule contact first occurs.
//
// The simulation engine (src/lib/simulation.ts) is NOT modified. Everything here goes through its
// public API (runTrial) and through the unmodified aggregation helpers of src/lib/experiments.ts
// (computeReachRatePerSeed / computeOccupancyPerSeed / STAT_SEEDS):
//   * Fixed intervals are expressed with the engine's own 'random' injection mode with
//     randomInjectionMinS == randomInjectionMaxS == T (gap = T + rng()*0 = T exactly).
//   * The original condition is the engine's own 'random' mode with [20, 50) s, as in the
//     submitted version.
//   * "No pause" = pause-frequency distribution [0] (the same device used for the submitted Fig. S5D).
//   * Contact events are reconstructed from the engine's recorded frames (runTrial(..., true)) with
//     exactly the engine's contact rule (adjacent active molecules, centre distance <= diameter + 1e-6).
//     The reconstruction is validated against the engine's own maxClusterSize and per-frame clusterSize.
//
// Usage: npx tsx phase9_interval_sweep.ts <conditionId|list> <outDir>
// -----------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation';
import { computeOccupancyPerSeed, computeReachRatePerSeed, STAT_SEEDS } from '../src/lib/experiments';
import { PARTICLE_DIAMETER_NM, RNA_LENGTH_NM, MAX_HORIZON_S, DT_S } from '../src/lib/constants';
import type { Distributions, SimulationParams, TrialFrame } from '../src/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function readCsv(name: string): string {
  return fs.readFileSync(path.join(__dirname, '..', 'public', 'data', name), 'utf-8');
}
const vel = parseVelocityCsv(readCsv('01_Moving_segment_velocity_WT_dCARD.csv'));
const pdur = parsePauseDurationCsv(readCsv('02_Pause_segment_duration_WT_dCARD.csv'));
const pfreq = parsePauseFrequencyCsv(readCsv('03_Pause_frequency_WT_dCARD.csv'));
const WT: Distributions = { velocity: vel.values.WT, pauseDuration: pdur.values.WT, pauseFrequency: pfreq.values.WT };
const WT_NOPAUSE: Distributions = { velocity: WT.velocity, pauseDuration: WT.pauseDuration, pauseFrequency: [0] };

// ---------------------------------------------------------------- design (fixed before running)
const N_REACH_PER_BLOCK = 200; // trials per block for reach rate (SI: "200 trials combined into one block")
const N_OCC_PER_BLOCK = 15; // trials per block for the multimer distribution / contact events (SI: 15)
const THRESHOLDS = [2, 3, 4, 5];

interface IntervalDef { id: string; label: string; kind: 'fixed' | 'random'; min: number; max: number }
const INTERVALS: IntervalDef[] = [
  { id: 'T5', label: '5 s', kind: 'fixed', min: 5, max: 5 },
  { id: 'T10', label: '10 s', kind: 'fixed', min: 10, max: 10 },
  { id: 'T15', label: '15 s', kind: 'fixed', min: 15, max: 15 },
  { id: 'T17p9', label: '17.9 s', kind: 'fixed', min: 17.9, max: 17.9 },
  { id: 'T20', label: '20 s', kind: 'fixed', min: 20, max: 20 },
  { id: 'T30', label: '30 s', kind: 'fixed', min: 30, max: 30 },
  { id: 'Torig', label: '20-50 s (original)', kind: 'random', min: 20, max: 50 },
];
interface CondDef { id: string; interval: IntervalDef; pause: boolean }
const CONDS: CondDef[] = [];
for (const iv of INTERVALS) for (const pause of [true, false]) CONDS.push({ id: `${iv.id}_${pause ? 'pause' : 'nopause'}`, interval: iv, pause });

const BASE: SimulationParams = {
  moleculeCount: 20,
  injectionIntervalS: 20, // unused in 'random' mode
  injectionMode: 'random',
  randomInjectionMinS: 20,
  randomInjectionMaxS: 50,
  velocityMode: 'fixedMean', // constant WT mean velocity 0.39 nm/s, as in the SI
  filamentThreshold: 5,
  seed: 42,
  trialsPerCondition: 300,
};

const arg = process.argv[2];
const outDir = process.argv[3] ?? '.';
if (arg === 'list' || !arg) {
  console.log(CONDS.map((c) => c.id).join('\n'));
  process.exit(0);
}
const cond = CONDS.find((c) => c.id === arg);
if (!cond) throw new Error(`unknown condition ${arg}`);
fs.mkdirSync(outDir, { recursive: true });

const params: SimulationParams = {
  ...BASE,
  randomInjectionMinS: cond.interval.min,
  randomInjectionMaxS: cond.interval.max,
};
const dist = cond.pause ? WT : WT_NOPAUSE;

// ---------------------------------------------------------------- helpers
function mean(xs: number[]) { return xs.reduce((a, b) => a + b, 0) / xs.length; }
function sem(xs: number[]) {
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1) / xs.length);
}
const D = PARTICLE_DIAMETER_NM;
const EPSC = 1e-6; // same tolerance as the engine (EPS in simulation.ts)

interface Ev {
  t: number; trailId: number; leadId: number; posTrail: number; posLead: number; sizeAfter: number;
  formedAtInjection: number; trailOutside: number; stateTrail: string; stateLead: string;
  dispTrail: number; dispLead: number; pairOnsetNo: number; eventNo: number;
  sizeOnRnaAfter: number; // size of the cluster counting only members whose centre is on the dsRNA (position >= 0)
  locClass: string; // 'outside' (lead < 0: both in the queue outside the entrance), 'straddle' (trail < 0 <= lead), 'on_rna'
}

function analyzeTrial(frames: TrialFrame[]) {
  const injT: Record<number, number> = {};
  const entryT: Record<number, number> = {};
  const finT: Record<number, number> = {};
  const pairCount = new Map<string, number>();
  let prevPairs = new Set<string>();
  let prevState = new Map<number, { status: string; pos: number }>();
  const events: Ev[] = [];
  let maxCluster = 1;
  let maxOnRna = 1;
  let clusterSizeMismatchFrames = 0;
  const standing: { size: number; center: number }[] = [];
  let eventNo = 0;

  for (let k = 0; k < frames.length; k++) {
    const f = frames[k];
    for (const m of f.molecules) {
      if (m.status !== 'pending' && injT[m.id] === undefined) injT[m.id] = f.t;
      if (m.status !== 'pending' && m.position >= 0 && entryT[m.id] === undefined) entryT[m.id] = f.t;
      if (m.status === 'finished' && finT[m.id] === undefined) finT[m.id] = f.t;
    }
    const act = f.molecules
      .filter((m) => m.status !== 'pending' && m.status !== 'finished')
      .sort((a, b) => a.position - b.position);
    const runs: number[][] = [];
    let cur: number[] = [];
    const pairs = new Set<string>();
    for (let i = 0; i < act.length; i++) {
      if (cur.length > 0 && act[i].position - act[i - 1].position <= D + EPSC) {
        cur.push(i);
        pairs.add(`${act[i - 1].id}-${act[i].id}`);
      } else {
        if (cur.length > 0) runs.push(cur);
        cur = [i];
      }
    }
    if (cur.length > 0) runs.push(cur);
    const runLenOf = new Array<number>(act.length);
    for (const r of runs) for (const i of r) runLenOf[i] = r.length;
    for (const r of runs) if (r.length > maxCluster) maxCluster = r.length;
    // same contact rule restricted to molecules whose centre is on the dsRNA (position >= 0): the
    // queue waiting outside the entrance (position < 0) is not part of any "on-RNA" cluster
    const onr = act.filter((m) => m.position >= 0);
    const onrLen = new Map<number, number>();
    const runsO: number[][] = [];
    let curO: number[] = [];
    for (let i = 0; i < onr.length; i++) {
      if (curO.length > 0 && onr[i].position - onr[i - 1].position <= D + EPSC) curO.push(i);
      else { if (curO.length > 0) runsO.push(curO); curO = [i]; }
    }
    if (curO.length > 0) runsO.push(curO);
    for (const r of runsO) { if (r.length > maxOnRna) maxOnRna = r.length; for (const i of r) onrLen.set(onr[i].id, r.length); }
    // validate against the engine's own per-molecule clusterSize
    for (let i = 0; i < act.length; i++) if (act[i].clusterSize !== runLenOf[i]) { clusterSizeMismatchFrames++; break; }

    // new contact onsets: pair in contact now, not in contact in the previous frame
    for (let i = 1; i < act.length; i++) {
      const key = `${act[i - 1].id}-${act[i].id}`;
      if (!pairs.has(key) || prevPairs.has(key)) continue;
      const trail = act[i - 1];
      const lead = act[i];
      const pt = prevState.get(trail.id);
      const pl = prevState.get(lead.id);
      const n = (pairCount.get(key) ?? 0) + 1;
      pairCount.set(key, n);
      eventNo++;
      events.push({
        t: f.t, trailId: trail.id, leadId: lead.id, posTrail: trail.position, posLead: lead.position,
        sizeAfter: runLenOf[i], formedAtInjection: !pt || pt.status === 'pending' ? 1 : 0,
        trailOutside: trail.position < 0 ? 1 : 0,
        stateTrail: !pt || pt.status === 'pending' ? 'new' : pt.status,
        stateLead: !pl || pl.status === 'pending' ? 'new' : pl.status,
        dispTrail: pt && pt.status !== 'pending' ? (Math.abs(trail.position - pt.pos) > 1e-9 ? 1 : 0) : -1,
        dispLead: pl && pl.status !== 'pending' ? (Math.abs(lead.position - pl.pos) > 1e-9 ? 1 : 0) : -1,
        pairOnsetNo: n, eventNo,
        sizeOnRnaAfter: onrLen.get(lead.id) ?? 0,
        locClass: lead.position < 0 ? 'outside' : trail.position < 0 ? 'straddle' : 'on_rna',
      });
    }
    // standing multimers at the occupancy sampling times (40..400 s every 10 s) -- where multimers
    // *are*, as opposed to where they *formed*
    const tenths = Math.round(f.t * 10);
    if (tenths >= 400 && tenths % 100 === 0 && Math.abs(f.t * 10 - tenths) < 1e-3) {
      for (const r of runs) if (r.length >= 2) standing.push({ size: r.length, center: mean(r.map((i) => act[i].position)) });
    }
    prevPairs = pairs;
    prevState = new Map(f.molecules.map((m) => [m.id, { status: m.status, pos: m.position }]));
  }
  return { events, maxCluster, maxOnRna, clusterSizeMismatchFrames, injT, entryT, finT, standing, nMol: frames[0].molecules.length };
}

// ---------------------------------------------------------------- run
const t0 = Date.now();
const out: Record<string, unknown> = {
  cond_id: cond.id, interval_id: cond.interval.id, interval_label: cond.interval.label,
  interval_kind: cond.interval.kind, interval_min_s: cond.interval.min, interval_max_s: cond.interval.max,
  pause: cond.pause, velocity_mode: 'fixedMean', velocity_nm_s: 0.39, particle_diameter_nm: D, rna_length_nm: RNA_LENGTH_NM,
  dt_s: DT_S, horizon_s: MAX_HORIZON_S, seeds: STAT_SEEDS, n_reach_per_block: N_REACH_PER_BLOCK, n_occ_per_block: N_OCC_PER_BLOCK,
  molecule_count_max: BASE.moleculeCount,
};

// (1) reach rate: 20 seeds x 200 trials (no frames) -- own loop, cross-checked against the unmodified helper
const reachBlocks: Record<number, number[]> = {};
for (const th of THRESHOLDS) reachBlocks[th] = [];
const meanMaxBlocks: number[] = [];
const trialRows: string[] = ['cond_id,seed,block_id,trial,max_cluster,end_time_s'];
STAT_SEEDS.forEach((seed, b) => {
  const counts: Record<number, number> = {};
  for (const th of THRESHOLDS) counts[th] = 0;
  let sumMax = 0;
  for (let i = 0; i < N_REACH_PER_BLOCK; i++) {
    const { result } = runTrial('WT', i, { ...params, seed }, dist, false);
    for (const th of THRESHOLDS) if (result.maxClusterSize >= th) counts[th]++;
    sumMax += result.maxClusterSize;
    trialRows.push(`${cond.id},${seed},${b + 1},${i},${result.maxClusterSize},${result.endTimeS.toFixed(1)}`);
  }
  for (const th of THRESHOLDS) reachBlocks[th].push((counts[th] / N_REACH_PER_BLOCK) * 100);
  meanMaxBlocks.push(sumMax / N_REACH_PER_BLOCK);
});
const helperReach = await computeReachRatePerSeed(dist, params, N_REACH_PER_BLOCK, THRESHOLDS);
let reachEqualsHelper = true;
for (const th of THRESHOLDS) for (let b = 0; b < 20; b++) if (helperReach[th][b] !== reachBlocks[th][b]) reachEqualsHelper = false;
out['reach_rate_pct'] = Object.fromEntries(
  THRESHOLDS.map((th) => [th, { mean: mean(reachBlocks[th]), sem: sem(reachBlocks[th]), blocks: reachBlocks[th] }]),
);
out['mean_max_cluster'] = { mean: mean(meanMaxBlocks), sem: sem(meanMaxBlocks), blocks: meanMaxBlocks };
out['reach_equals_unmodified_helper'] = reachEqualsHelper;

// (2) multimer distribution (occupancy): the unmodified helper, 20 seeds x 15 trials
const occ = await computeOccupancyPerSeed(dist, params, N_OCC_PER_BLOCK);
const occClasses = ['monomer', 'dimer', 'trimer', 'tetramer', 'pentamer_or_larger'];
out['occupancy_pct'] = Object.fromEntries(
  occClasses.map((c, j) => [c, { mean: mean(occ.map((r) => r[j])), sem: sem(occ.map((r) => r[j])), blocks: occ.map((r) => r[j]) }]),
);

// (3) contact events + molecule records: same 20 seeds x 15 trials, with frames
const evHeader = [
  'cond_id', 'interval_id', 'planned_interval', 'pause_condition', 'block_id', 'seed', 'trial', 'trial_uid', 'event_no_in_trial',
  't_s', 'trail_id', 'lead_id', 'pos_trail_nm', 'pos_lead_nm', 'contact_pos_mid_nm', 'contact_pos_norm_pct', 'multimer_size_after',
  'formed_at_injection', 'trail_outside_entrance', 'state_before_trail', 'state_before_lead', 'displaced_trail', 'displaced_lead',
  'pair_onset_number', 'inj_t_trail_s', 'inj_t_lead_s', 'actual_inj_gap_s', 'entry_t_trail_s', 'entry_t_lead_s',
  'size_on_rna_after', 'location_class',
].join(',');
const evRows: string[] = [evHeader];
const molRows: string[] = ['cond_id,block_id,seed,trial,trial_uid,mol_id,injected_t_s,entered_rna_t_s,finished_t_s'];
const trRows: string[] = [
  'cond_id,block_id,seed,trial,trial_uid,max_cluster_engine,max_cluster_reconstructed,max_cluster_on_rna,cluster_mismatch,n_injected_by_400s,n_entered_rna_by_400s,n_events,n_events_formed_on_rna,first_event_t_s,end_time_s',
];
const planned = cond.interval.kind === 'fixed' ? `${cond.interval.min}` : `U[${cond.interval.min};${cond.interval.max})`;
const standingHist: Record<string, number[]> = {}; // by cluster size class -> counts per 5-nm bin
const BIN0 = -150, BIN1 = 115, BINW = 5;
const nBins = (BIN1 - BIN0) / BINW;
standingHist['size2'] = new Array(nBins).fill(0);
standingHist['size3plus'] = new Array(nBins).fill(0);
let mismatchTrials = 0;
let mismatchFrames = 0;
let deterministicOk = true;
const fmt = (x: number | undefined) => (x === undefined ? '' : x.toFixed(1));

STAT_SEEDS.forEach((seed, b) => {
  for (let i = 0; i < N_OCC_PER_BLOCK; i++) {
    const p = { ...params, seed };
    const { result, frames } = runTrial('WT', i, p, dist, true);
    if (b < 2 && i < 3) {
      const again = runTrial('WT', i, p, dist, true);
      if (JSON.stringify(again.result) !== JSON.stringify(result) || again.frames.length !== frames.length ||
          JSON.stringify(again.frames[frames.length - 1]) !== JSON.stringify(frames[frames.length - 1])) deterministicOk = false;
    }
    const a = analyzeTrial(frames);
    const uid = `${cond.id}|${seed}|${i}`;
    const mism = a.maxCluster !== result.maxClusterSize ? 1 : 0;
    mismatchTrials += mism;
    mismatchFrames += a.clusterSizeMismatchFrames;
    const nInj = Object.keys(a.injT).length;
    const nEnt = Object.keys(a.entryT).length;
    let nOnRna = 0;
    let firstT = '';
    a.events.forEach((e, idx) => {
      if (!e.formedAtInjection) nOnRna++;
      if (idx === 0) firstT = e.t.toFixed(1);
      const mid = (e.posTrail + e.posLead) / 2;
      evRows.push([
        cond.id, cond.interval.id, planned, cond.pause ? 'pause' : 'nopause', b + 1, seed, i, uid, e.eventNo,
        e.t.toFixed(1), e.trailId, e.leadId, e.posTrail.toFixed(4), e.posLead.toFixed(4), mid.toFixed(4),
        ((mid / RNA_LENGTH_NM) * 100).toFixed(3), e.sizeAfter, e.formedAtInjection, e.trailOutside, e.stateTrail, e.stateLead,
        e.dispTrail, e.dispLead, e.pairOnsetNo, fmt(a.injT[e.trailId]), fmt(a.injT[e.leadId]),
        a.injT[e.trailId] !== undefined && a.injT[e.leadId] !== undefined ? (a.injT[e.trailId] - a.injT[e.leadId]).toFixed(1) : '',
        fmt(a.entryT[e.trailId]), fmt(a.entryT[e.leadId]), e.sizeOnRnaAfter, e.locClass,
      ].join(','));
    });
    for (let id = 0; id < a.nMol; id++) {
      molRows.push([cond.id, b + 1, seed, i, uid, id, fmt(a.injT[id]), fmt(a.entryT[id]), fmt(a.finT[id])].join(','));
    }
    trRows.push([cond.id, b + 1, seed, i, uid, result.maxClusterSize, a.maxCluster, a.maxOnRna, mism, nInj, nEnt, a.events.length, nOnRna, firstT, result.endTimeS.toFixed(1)].join(','));
    for (const s of a.standing) {
      const bin = Math.min(nBins - 1, Math.max(0, Math.floor((s.center - BIN0) / BINW)));
      standingHist[s.size === 2 ? 'size2' : 'size3plus'][bin]++;
    }
  }
});

out['validation'] = {
  reconstructed_max_cluster_mismatch_trials: mismatchTrials,
  per_frame_clusterSize_mismatch_frames: mismatchFrames,
  deterministic_replay_ok: deterministicOk,
  n_trials_with_frames: STAT_SEEDS.length * N_OCC_PER_BLOCK,
};
out['standing_multimer_center_hist'] = { bin0_nm: BIN0, bin_width_nm: BINW, n_bins: nBins, counts: standingHist,
  note: 'cluster-centre positions of existing multimers at 10-s samples (40-400 s); NOT formation positions' };
out['runtime_s'] = (Date.now() - t0) / 1000;

fs.writeFileSync(path.join(outDir, `${cond.id}.summary.json`), JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(outDir, `${cond.id}.trials_reach.csv`), trialRows.join('\n') + '\n');
fs.writeFileSync(path.join(outDir, `${cond.id}.events.csv`), evRows.join('\n') + '\n');
fs.writeFileSync(path.join(outDir, `${cond.id}.molecules.csv`), molRows.join('\n') + '\n');
fs.writeFileSync(path.join(outDir, `${cond.id}.trials_events.csv`), trRows.join('\n') + '\n');
console.log(`${cond.id} done in ${out['runtime_s']} s; events=${evRows.length - 1}; mismatchTrials=${mismatchTrials}; mismatchFrames=${mismatchFrames}; reachEqualsHelper=${reachEqualsHelper}`);
