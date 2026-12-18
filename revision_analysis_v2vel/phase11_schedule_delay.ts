// *_v2vel copy (NEW): identical to phase11_schedule_delay.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Fraction of molecules that enter on schedule (revised model). WT, seed 42, 60 trials per setting, pauses on.
// Schedule is reconstructed from the same RNG draws as the TrialSimulator constructor (random mode). Engine unmodified.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation_delayed_v2vel';
import { createTrialRng } from '../src/lib/rng';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT};
const settings:[string,number,number][]=[['fixed 20',20,20],['fixed 30',30,30],['fixed 40',40,40],['fixed 50',50,50],['fixed 60',60,60],['fixed 80',80,80],['random 20-50 (paper)',20,50],['random 30-60',30,60],['random 35-65',35,65],['random 40-70',40,70],['random 45-75',45,75],['random 50-80',50,80]];
const out=['setting,n_scheduled_by_400,n_entered,pct_on_schedule_within_2s,mean_delay_s,median_delay_s'];
for(const [name,mn,mx] of settings){
  const p:SimulationParams={moleculeCount:20,injectionIntervalS:20,injectionMode:'random',randomInjectionMinS:mn,randomInjectionMaxS:mx,velocityMode:'fixedMean',filamentThreshold:5,seed:42,trialsPerCondition:300};
  let nsch=0,nent=0,ontime=0; const delays:number[]=[];
  for(let i=0;i<60;i++){
    const rng=createTrialRng(42,`WT:${i}`); let t=0; const sch:number[]=[]; for(let k=0;k<20;k++){ t+=mn+rng()*(mx-mn); sch.push(t); }
    const {frames}=runTrial('WT',i,p,WT,true); const first=new Map<number,number>();
    for(const f of frames) for(const m of f.molecules) if(m.status!=='pending'&&!first.has(m.id)) first.set(m.id,f.t);
    for(let k=0;k<20;k++){ if(sch[k]>398) continue; nsch++; const e=first.get(k); const d=(e===undefined?400:e)-sch[k]; if(e!==undefined) nent++; delays.push(d); if(d<=2) ontime++; }
  }
  delays.sort((a,b)=>a-b); const mean=delays.reduce((a,b)=>a+b,0)/delays.length;
  out.push(`${name},${(nsch/60).toFixed(2)},${(nent/60).toFixed(2)},${(100*ontime/nsch).toFixed(1)},${mean.toFixed(1)},${delays[Math.floor(delays.length/2)].toFixed(1)}`); console.log(out[out.length-1]);
}
fs.writeFileSync((process.env.RESULTS_DIR ?? 'results') + '/phase10_reanalysis/schedule_delay.csv',out.join('\n')+'\n');
