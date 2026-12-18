// *_v2vel copy (NEW): identical to phase11_waiting_timecourse.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Mean number of molecules that are past their scheduled introduction time but have not entered (revised engine) and, for the submitted engine,
// the mean number placed outside the dsRNA (position<0), vs time. WT, pauses on, seeds 42-61 x 15 trials, every 10 s.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial as runOrig } from '../src/lib/simulation_v2vel';
import { runTrial as runDel } from '../src/lib/simulation_delayed_v2vel';
import { createTrialRng } from '../src/lib/rng';
import { STAT_SEEDS } from '../src/lib/experiments';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT};
const S:[string,number,number][]=[['5 s',5,5],['10 s',10,10],['20 s',20,20],['20-50 s (submitted)',20,50],['45-75 s (chosen)',45,75]];
const out=['setting,t,waiting_revised_mean,outside_submitted_mean'];
for(const [name,mn,mx] of S){
  const nT=41; const w=new Array(nT).fill(0), o=new Array(nT).fill(0); let n=0;
  for(const seed of STAT_SEEDS) for(let i=0;i<15;i++){
    const p:SimulationParams={moleculeCount:20,injectionIntervalS:20,injectionMode:'random',randomInjectionMinS:mn,randomInjectionMaxS:mx,velocityMode:'fixedMean',filamentThreshold:5,seed,trialsPerCondition:300};
    const rng=createTrialRng(seed,`WT:${i}`); let t=0; const sch:number[]=[]; for(let k=0;k<20;k++){ t+=mn+rng()*(mx-mn); sch.push(t); }
    const fd=runDel('WT',i,p,WT,true).frames, fo=runOrig('WT',i,p,WT,true).frames; n++;
    const seen=new Set<number>(); let jd=0;
    for(const f of fd){ for(const m of f.molecules) if(m.status!=='pending') seen.add(m.id); const tn=Math.round(f.t*10); if(tn%100!==0||tn>4000) continue; const j=tn/100; w[j]+=Math.max(0,sch.filter(s=>s<=f.t).length-seen.size); }
    for(const f of fo){ const tn=Math.round(f.t*10); if(tn%100!==0||tn>4000) continue; o[tn/100]+=f.molecules.filter((m:any)=>m.status!=='pending'&&m.status!=='finished'&&m.position<0).length; }
  }
  for(let j=0;j<nT;j++) out.push(`${name},${j*10},${(w[j]/n).toFixed(3)},${(o[j]/n).toFixed(3)}`); console.log(name,'done');
}
fs.writeFileSync((process.env.RESULTS_DIR ?? 'results') + '/phase11_chosen_45_75/waiting_timecourse.csv',out.join('\n')+'\n');
