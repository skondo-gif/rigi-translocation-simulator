// *_v2vel copy (NEW): identical to phase9_delayed_reach.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Sensitivity analysis (copy of the engine): molecules are never placed outside the dsRNA entrance;
// injection is delayed until the entrance is free. Reach rates only; same seeds/blocks as phase9_interval_sweep.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation_delayed_v2vel';
import { STAT_SEEDS } from '../src/lib/experiments';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT};
const NP:Distributions={...WT,pauseFrequency:[0]};
const IV=[['T5',5,5],['T10',10,10],['T15',15,15],['T17p9',17.9,17.9],['T20',20,20],['T30',30,30],['Torig',20,50]] as const;
const TH=[2,3,4,5]; const N=200;
const out:string[]=['interval,pause,th,mean_pct,sem_pct'];
for(const [id,mn,mx] of IV) for(const pause of [true,false]){
  const params:SimulationParams={moleculeCount:20,injectionIntervalS:20,injectionMode:'random',randomInjectionMinS:mn,randomInjectionMaxS:mx,velocityMode:'fixedMean',filamentThreshold:5,seed:42,trialsPerCondition:300};
  const blocks:Record<number,number[]>={2:[],3:[],4:[],5:[]};
  for(const seed of STAT_SEEDS){const c:Record<number,number>={2:0,3:0,4:0,5:0};
    for(let i=0;i<N;i++){const {result}=runTrial('WT',i,{...params,seed},pause?WT:NP,false);for(const t of TH) if(result.maxClusterSize>=t)c[t]++;}
    for(const t of TH) blocks[t].push(c[t]/N*100);}
  for(const t of TH){const b=blocks[t];const m=b.reduce((a,x)=>a+x,0)/b.length;const sd=Math.sqrt(b.reduce((a,x)=>a+(x-m)**2,0)/(b.length-1)/b.length);out.push(`${id},${pause?'pause':'nopause'},${t},${m.toFixed(3)},${sd.toFixed(3)}`);}
  console.log(id,pause,'reach5',(blocks[5].reduce((a,x)=>a+x,0)/20).toFixed(2));
}
fs.mkdirSync((process.env.RESULTS_DIR ?? 'results') + '/phase9/delayed_injection',{recursive:true});
fs.writeFileSync((process.env.RESULTS_DIR ?? 'results') + '/phase9/delayed_injection/reach_delayed.csv',out.join('\n')+'\n');
