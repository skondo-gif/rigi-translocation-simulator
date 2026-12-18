// *_v2vel copy (NEW): identical to phase11_trace_set.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Traces (1-s resolution) + reconstructed injection schedule for the reply figure. Revised engine, WT, pauses on, seed 42, trials 0-2 (fixed in advance, not selected).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation_delayed_v2vel';
import { createTrialRng } from '../src/lib/rng';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT};
const od=(process.env.RESULTS_DIR ?? 'results') + '/phase11_chosen_45_75/trace_set'; fs.mkdirSync(od,{recursive:true});
const S:[string,number,number][]=[['s5',5,5],['s10',10,10],['s20',20,20],['s45_75',45,75],['s20_50',20,50]];
for(const [id,mn,mx] of S) for(const tr of [0,1,2]){
  const p:SimulationParams={moleculeCount:20,injectionIntervalS:20,injectionMode:'random',randomInjectionMinS:mn,randomInjectionMaxS:mx,velocityMode:'fixedMean',filamentThreshold:5,seed:42,trialsPerCondition:300};
  const rng=createTrialRng(42,`WT:${tr}`); let t=0; const sch=['i,scheduled_s']; for(let k=0;k<20;k++){ t+=mn+rng()*(mx-mn); sch.push(`${k},${t.toFixed(3)}`); }
  fs.writeFileSync(path.join(od,`schedule_${id}_t${tr}.csv`),sch.join('\n'));
  const {frames}=runTrial('WT',tr,p,WT,true); const rows=['t,id,status,position,clusterSize'];
  for(const f of frames){ const tt=Math.round(f.t*10); if(tt%10!==0) continue; for(const m of f.molecules) rows.push(`${f.t.toFixed(1)},${m.id},${m.status},${m.position.toFixed(3)},${m.clusterSize}`); }
  fs.writeFileSync(path.join(od,`trace_${id}_t${tr}.csv`),rows.join('\n')); console.log(id,tr,frames.length);
}
