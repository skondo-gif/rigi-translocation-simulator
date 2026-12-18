// NEW (v2vel): list the t=400 s snapshot signature of EVERY trial (seed 42, trials 0-199; revised/delayed rule; injection 20-50 s; WT with pauses and WT without pauses)
// so that the example shown in Fig. S5A can be chosen by a stated rule and all trials remain documented. Nothing is excluded.
// Signature, left to right (entrance -> far end): G = multimerized (cluster >= 2), O = paused single, B = moving single.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial } from '../src/lib/simulation_delayed_v2vel';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname,'..','public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT};
const NP:Distributions={...WT,pauseFrequency:[0]};
const od=(process.env.RESULTS_DIR ?? 'results')+'/phase15_S5A'; fs.mkdirSync(od,{recursive:true});
const p:SimulationParams={moleculeCount:20,injectionIntervalS:20,injectionMode:'random',randomInjectionMinS:20,randomInjectionMaxS:50,velocityMode:'fixedMean',filamentThreshold:5,seed:42,trialsPerCondition:300} as any;
const rows=['condition,trial,n_on_rna,signature'];
for(const [cond,D] of [['WT',WT],['NoPause',NP]] as [string,Distributions][]) for(let tr=0;tr<200;tr++){
  const {frames}=runTrial('WT',tr,p,D,true); const f=frames.find((x:any)=>Math.abs(x.t-400)<1e-6)!;
  const on=f.molecules.filter((m:any)=>!['pending','finished'].includes(m.status)&&m.position>=0).sort((a:any,b:any)=>a.position-b.position);
  rows.push([cond,tr,on.length,on.map((m:any)=>m.clusterSize>1?'G':m.status==='paused'?'O':'B').join('')].join(','));
}
fs.writeFileSync(path.join(od,'S5A_candidates_t400.csv'),rows.join('\n')); console.log('done');
