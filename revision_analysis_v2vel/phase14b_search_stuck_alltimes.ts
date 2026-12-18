// *_v2vel copy (NEW): identical to phase14b_search_stuck_alltimes.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Search for entrance-stuck trials at fixed injection intervals 5 s and 10 s (revised engine, WT, pauses on, seed 42, trials 0-199).
// Metric at t=400 s: number of molecules inside the first 40 nm that belong to a cluster (clusterSize>=2). All trials are tabulated; none is excluded.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation_delayed_v2vel';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT};
const od=(process.env.RESULTS_DIR ?? 'results') + '/phase14_stuck_search'; fs.mkdirSync(od,{recursive:true});
for(const [id,iv] of [['s5',5],['s10',10]] as [string,number][]){
  const p:SimulationParams={moleculeCount:20,injectionIntervalS:iv,injectionMode:'random',randomInjectionMinS:iv,randomInjectionMaxS:iv,velocityMode:'fixedMean',filamentThreshold:5,seed:42,trialsPerCondition:300} as any;
  const rows=['trial,t,n_cluster_in_first40,max_cluster_in_first40,n_moving,n_paused,n_multimer,n_on_rna,n_pending'];
  for(let tr=0;tr<200;tr++){
    const {frames}=runTrial('WT',tr,p,WT,true);
    for(const T of [100,200,400]){ const f=frames.find((x:any)=>Math.abs(x.t-T)<1e-6)!;
      const on=f.molecules.filter((m:any)=>!['pending','finished'].includes(m.status)); const e=on.filter((m:any)=>m.position<=40);
      rows.push([tr,T,e.filter((m:any)=>m.clusterSize>1).length,Math.max(0,...e.map((m:any)=>m.clusterSize)),on.filter((m:any)=>m.clusterSize===1&&m.status==='moving').length,on.filter((m:any)=>m.clusterSize===1&&m.status==='paused').length,on.filter((m:any)=>m.clusterSize>1).length,on.length,f.molecules.filter((m:any)=>m.status==='pending').length].join(','));
    }
  }
  fs.writeFileSync(path.join(od,`search2_${id}.csv`),rows.join('\n')); console.log(id,'done');
}
