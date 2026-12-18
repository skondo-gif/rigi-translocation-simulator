// Trace (1-s resolution) of the entrance-stuck trial selected from phase14_search_stuck (trial 36 (5 s) and trial 6 (10 s), chosen by phase14b ranking).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation_delayed';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT};
const od=(process.env.RESULTS_DIR ?? 'results') + '/phase14_stuck_search'; 
for(const [id,iv,TR] of [['s5',5,100],['s10',10,88],['s5',5,93],['s10',10,1]] as [string,number,number][]){
  const p:SimulationParams={moleculeCount:20,injectionIntervalS:iv,injectionMode:'random',randomInjectionMinS:iv,randomInjectionMaxS:iv,velocityMode:'fixedMean',filamentThreshold:5,seed:42,trialsPerCondition:300} as any;
  const {frames}=runTrial('WT',TR,p,WT,true); const rows=['t,id,status,position,clusterSize'];
  for(const f of frames){ if(Math.round(f.t*10)%10!==0) continue; for(const m of f.molecules) rows.push(`${f.t.toFixed(1)},${m.id},${m.status},${m.position.toFixed(3)},${m.clusterSize}`); }
  fs.writeFileSync(path.join(od,`trace3_${id}_t${TR}.csv`),rows.join('\n')); console.log(id,frames.length);
}
