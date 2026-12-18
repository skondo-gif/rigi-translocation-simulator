// *_v2vel copy (NEW): identical to phase12_nopause_gaps.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Example trace (trial 0 of seed 42; NOT selected) for the response figure: molecule positions vs time.
// Engine unmodified; same parameters as phase9_interval_sweep.ts. Output: one CSV per condition.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation_delayed_v2vel';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd = (n: string) => fs.readFileSync(path.join(__dirname, '..', 'public', 'data', n), 'utf-8');
const vel = parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv'));
const pdur = parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv'));
const pfreq = parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT: Distributions = { velocity: vel.values.WT, pauseDuration: pdur.values.WT, pauseFrequency: pfreq.values.WT };
const NP: Distributions = { ...WT, pauseFrequency: [0] };
const BASE: SimulationParams = { moleculeCount: 20, injectionIntervalS: 20, injectionMode: 'random', randomInjectionMinS: 20, randomInjectionMaxS: 50, velocityMode: 'fixedMean', filamentThreshold: 5, seed: 42, trialsPerCondition: 300 };

const outFile = process.argv[2];
const SET: [string, number, number][] = [['fixed 5',5,5],['fixed 10',10,10],['fixed 15',15,15],['fixed 17.9',17.9,17.9],['fixed 20',20,20],['fixed 25',25,25],['fixed 30',30,30],['fixed 40',40,40],['fixed 50',50,50],['fixed 60',60,60],['random 20-50',20,50],['random 45-75',45,75]];
const rows = ['setting,trial,gap_nm'];
for (const [lab, mn, mx] of SET) {
  for (let tr = 0; tr < 15; tr++) {
    const p = { ...BASE, randomInjectionMinS: mn, randomInjectionMaxS: mx, injectionMode: (mn===mx?'fixed':'random') as any, injectionIntervalS: mn, seed: 42 };
    const { frames } = runTrial('WT', tr, p, NP, true);
    for (const f of frames) {
      const tt = Math.round(f.t * 10); if (tt % 100 !== 0 || f.t < 40) continue;
      const pos = f.molecules.filter(m => (m.status==='moving'||m.status==='paused') && m.position >= 0).map(m => m.position).sort((a,b)=>a-b);
      for (let k = 1; k < pos.length; k++) rows.push(`${lab},${tr},${(pos[k]-pos[k-1]).toFixed(4)}`);
    }
  }
  console.log(lab);
}
fs.writeFileSync(outFile, rows.join('\n'));
