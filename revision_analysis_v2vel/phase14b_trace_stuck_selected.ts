// *_v2vel copy (NEW): identical to phase14b_trace_stuck.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Trace of the entrance-stuck trials selected from phase14b_search_stuck_alltimes (new velocities): trial 63 (5 s) and trial 107 (10 s); rule = largest n_cluster_in_first40, then max_cluster_in_first40, among snapshots with moving, paused and multimerized molecules; ties -> lowest trial.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation_delayed_v2vel';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT};
const od=(process.env.RESULTS_DIR ?? 'results') + '/phase14_stuck_search'; 
for(const [id,iv,TR] of [['s5',5,63],['s10',10,107]] as [string,number,number][]){
  const p:SimulationParams={moleculeCount:20,injectionIntervalS:iv,injectionMode:'random',randomInjectionMinS:iv,randomInjectionMaxS:iv,velocityMode:'fixedMean',filamentThreshold:5,seed:42,trialsPerCondition:300} as any;
  const {frames}=runTrial('WT',TR,p,WT,true); const rows=['t,id,status,position,clusterSize'];
  for(const f of frames){ if(Math.round(f.t*10)%10!==0) continue; for(const m of f.molecules) rows.push(`${f.t.toFixed(1)},${m.id},${m.status},${m.position.toFixed(3)},${m.clusterSize}`); }
  fs.writeFileSync(path.join(od,`trace2_${id}_t${TR}.csv`),rows.join('\n')); console.log(id,frames.length);
}
