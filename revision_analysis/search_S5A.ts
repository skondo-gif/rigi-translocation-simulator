// Search which (seed, trial) of the unmodified engine reproduces the SUBMITTED Fig. S5A snapshots.
// Target (from the submitted PDF): WT t=383 s -> left-to-right: 7 clustered (green), 1 paused single (orange), 3 moving singles (blue);
// No pause t=276 s -> 8 single moving molecules (blue), no contact.
// Example trace (trial 0 of seed 42; NOT selected) for the response figure: molecule positions vs time.
// Engine unmodified; same parameters as phase9_interval_sweep.ts. Output: one CSV per condition.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd = (n: string) => fs.readFileSync(path.join(__dirname, '..', 'public', 'data', n), 'utf-8');
const vel = parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv'));
const pdur = parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv'));
const pfreq = parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT: Distributions = { velocity: vel.values.WT, pauseDuration: pdur.values.WT, pauseFrequency: pfreq.values.WT };
const NP: Distributions = { ...WT, pauseFrequency: [0] };
const BASE: SimulationParams = { moleculeCount: 20, injectionIntervalS: 20, injectionMode: 'random', randomInjectionMinS: 20, randomInjectionMaxS: 50, velocityMode: 'fixedMean', filamentThreshold: 5, seed: 42, trialsPerCondition: 300 };
function snap(frames: any[], t: number) {
  const f = frames.find((x) => Math.abs(x.t - t) < 1e-6);
  if (!f) return null;
  const act = f.molecules.filter((m: any) => m.status !== 'pending' && m.status !== 'finished').sort((a: any, b: any) => a.position - b.position);
  return act;
}
const sig = (act: any[]) => act.map((m) => (m.clusterSize > 1 ? 'G' : m.status === 'paused' ? 'O' : 'B')).join('');
const SEEDS = (process.argv[2] ?? '42').split(',').map(Number);
const NT = Number(process.argv[3] ?? 200);
for (const seed of SEEDS) {
  for (let i = 0; i < NT; i++) {
    const p = { ...BASE, seed };
    const w = snap(runTrial('WT', i, p, WT, true).frames, 383);
    const n = snap(runTrial('WT', i, p, NP, true).frames, 276);
    const sw = w ? sig(w) : '-', sn = n ? sig(n) : '-';
    if (sw === 'GGGGGGGOBBB') console.log('WT383 match: seed', seed, 'trial', i, sw);
    if (sn === 'BBBBBBBB') console.log('NP276 match: seed', seed, 'trial', i, sn);
    if (i < 3 && seed === SEEDS[0]) console.log('seed', seed, 'trial', i, 'WT383', sw, 'NP276', sn);
  }
}
// dump positions of all NP candidates
const out: string[] = [];
for (let i = 0; i < NT; i++) {
  const n = snap(runTrial('WT', i, { ...BASE, seed: SEEDS[0] }, NP, true).frames, 276);
  if (n && sig(n) === 'BBBBBBBB') out.push(`${i},` + n.map((m: any) => m.position.toFixed(2)).join(','));
}
fs.writeFileSync('/tmp/np_candidates.csv', out.join('\n'));
