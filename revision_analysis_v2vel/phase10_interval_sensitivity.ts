// *_v2vel copy (NEW): identical to phase10_interval_sensitivity.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Sensitivity of the revised (no-outside-placement) model to the introduction interval. WT parameters only.
// NOT a fit: HS-AFM values are not used here. Reports reach (>=2..5) and S5B-type occupancy for each interval.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation_delayed_v2vel';
import { STAT_SEEDS } from '../src/lib/experiments';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT};
const IV:[string,number,number][]=[['fixed 20',20,20],['fixed 25',25,25],['fixed 30',30,30],['fixed 40',40,40],['fixed 50',50,50],['fixed 60',60,60],['fixed 80',80,80],['fixed 100',100,100],['random 20-50 (paper)',20,50]];
const out=['interval,block,seed,reach2,reach3,reach4,reach5,occ1,occ2,occ3,occ4,occ5plus,molecules_entered'];
for(const [lab,mn,mx] of IV) STAT_SEEDS.forEach((seed,b)=>{
  const p:SimulationParams={moleculeCount:20,injectionIntervalS:20,injectionMode:'random',randomInjectionMinS:mn,randomInjectionMaxS:mx,velocityMode:'fixedMean',filamentThreshold:5,seed,trialsPerCondition:300};
  const rc=[0,0,0,0]; for(let i=0;i<200;i++){const {result}=runTrial('WT',i,p,WT,false); [2,3,4,5].forEach((t,k)=>{if(result.maxClusterSize>=t) rc[k]++;});}
  const oc=[0,0,0,0,0]; let sum=0, ent=0;
  for(let i=0;i<15;i++){const {frames}=runTrial('WT',i,p,WT,true); const seen=new Set<number>();
    for(const f of frames){ for(const m of f.molecules) if(m.status!=='pending') seen.add(m.id);
      const tn=Math.round(f.t*10); if(tn<400||tn%100!==0||Math.abs(f.t*10-tn)>1e-3) continue;
      for(const m of f.molecules){ if(m.status==='pending'||m.status==='finished') continue; oc[Math.min(5,m.clusterSize)-1]++; sum++; } }
    ent+=seen.size;}
  out.push([`"${lab}"`,b+1,seed,...rc.map(x=>(x/2).toFixed(2)),...oc.map(x=>(x/sum*100).toFixed(2)),(ent/15).toFixed(2)].join(','));
});
fs.writeFileSync((process.env.RESULTS_DIR ?? 'results') + '/phase10_reanalysis/interval_sensitivity_delayed.csv',out.join('\n')+'\n');
