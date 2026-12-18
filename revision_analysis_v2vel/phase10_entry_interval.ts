// *_v2vel copy (NEW): identical to phase10_entry_interval.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Actual interval between successive entries onto the dsRNA (revised model) vs the set interval. WT, seed 42, 15 trials each.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation_delayed_v2vel';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT};
const out=['set_interval,mean_actual_interval,sd,n_intervals'];
for(const iv of [5,10,15,17.9,20,25,30,40,50,60,80,100]){
  const p:SimulationParams={moleculeCount:20,injectionIntervalS:20,injectionMode:'random',randomInjectionMinS:iv,randomInjectionMaxS:iv,velocityMode:'fixedMean',filamentThreshold:5,seed:42,trialsPerCondition:300};
  const gaps:number[]=[];
  for(let i=0;i<15;i++){ const {frames}=runTrial('WT',i,p,WT,true); const first=new Map<number,number>();
    for(const f of frames) for(const m of f.molecules) if(m.status!=='pending'&&!first.has(m.id)) first.set(m.id,f.t);
    const ts=[...first.entries()].sort((a,b)=>a[0]-b[0]).map(x=>x[1]); for(let k=1;k<ts.length;k++) gaps.push(ts[k]-ts[k-1]); }
  const m=gaps.reduce((a,b)=>a+b,0)/gaps.length, sd=Math.sqrt(gaps.reduce((a,b)=>a+(b-m)**2,0)/(gaps.length-1));
  out.push(`${iv},${m.toFixed(2)},${sd.toFixed(2)},${gaps.length}`); console.log(iv,m.toFixed(1));
}
fs.writeFileSync((process.env.RESULTS_DIR ?? 'results') + '/phase10_reanalysis/entry_interval.csv',out.join('\n')+'\n');
