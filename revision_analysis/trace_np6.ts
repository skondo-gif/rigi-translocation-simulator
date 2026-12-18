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
// No-pause example trial 6 (seed 42): composition at 276 s matches the submitted Fig. S5A No-pause panel (8 single molecules)
const outDir = process.argv[2]; fs.mkdirSync(outDir, { recursive: true });
for (const [id, mn, mx] of [['Torig',20,50],['T15',15,15],['T10',10,10],['T5',5,5]] as [string,number,number][]) {
  const { frames } = runTrial('WT', 6, { ...BASE, randomInjectionMinS: mn, randomInjectionMaxS: mx, seed: 42 }, NP, true);
  const rows = ['t,id,status,position,clusterSize'];
  for (const f of frames) { const tt = Math.round(f.t * 10); if (tt % 10 !== 0) continue; for (const m of f.molecules) rows.push(`${f.t.toFixed(1)},${m.id},${m.status},${m.position.toFixed(3)},${m.clusterSize}`); }
  fs.writeFileSync(path.join(outDir, `trace6_${id}_nopause.csv`), rows.join('\n'));
}
