// *_v2vel copy (NEW): identical to phase11_entrance_crowding.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Entrance crowding vs introduction interval. WT, pauses on, 400 s, seeds 42-61 x 15 trials, sampled every 10 s from 40 to 400 s.
// Rules: 'original' (src/lib/simulation.ts, unmodified) and 'delayed' (simulation_delayed.ts copy). Schedule reconstructed from the same RNG draws.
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
const settings:[string,number,number][]=[['5 s',5,5],['10 s',10,10],['20 s',20,20],['30 s',30,30],['20-50 s (submitted)',20,50],['45-75 s (chosen)',45,75]];
const out=['rule,setting,seed_block,blocked_pct,waiting_mean,outside_mean,entered_by_400,in0_20_mean,in0_20_contact_pct,onrna_contact_pct'];
for(const [rule,run] of [['original',runOrig],['delayed',runDel]] as const) for(const [name,mn,mx] of settings) STAT_SEEDS.forEach((seed,b)=>{
  const p:SimulationParams={moleculeCount:20,injectionIntervalS:20,injectionMode:'random',randomInjectionMinS:mn,randomInjectionMaxS:mx,velocityMode:'fixedMean',filamentThreshold:5,seed,trialsPerCondition:300};
  let nS=0,blk=0,wait=0,outm=0,in20=0,in20c=0,onr=0,onrc=0,ent=0;
  for(let i=0;i<15;i++){
    const rng=createTrialRng(seed,`WT:${i}`); let t=0; const sch:number[]=[]; for(let k=0;k<20;k++){ t+=mn+rng()*(mx-mn); sch.push(t); }
    const {frames}=run('WT',i,p,WT,true); const first=new Set<number>();
    for(const f of frames){ const tn=Math.round(f.t*10); for(const m of f.molecules) if(m.status!=='pending') first.add(m.id);
      if(tn<400||tn%100!==0) continue;
      const act=f.molecules.filter((m:any)=>m.status!=='pending'&&m.status!=='finished'); const onRna=act.filter((m:any)=>m.position>=0);
      nS++; const mp=onRna.length?Math.min(...onRna.map((m:any)=>m.position)):Infinity; if(mp<7.04022) blk++;
      wait+=Math.max(0,sch.filter(s=>s<=f.t).length-first.size); outm+=act.filter((m:any)=>m.position<0).length;
      const z=onRna.filter((m:any)=>m.position<20); in20+=z.length; in20c+=z.filter((m:any)=>m.clusterSize>1).length; onr+=onRna.length; onrc+=onRna.filter((m:any)=>m.clusterSize>1).length;
    }
    ent+=[...first].length;
  }
  out.push(`${rule},${name},${b+1},${(100*blk/nS).toFixed(2)},${(wait/nS).toFixed(3)},${(outm/nS).toFixed(3)},${(ent/15).toFixed(3)},${(in20/nS).toFixed(3)},${(100*in20c/Math.max(1,in20)).toFixed(2)},${(100*onrc/Math.max(1,onr)).toFixed(2)}`);
});
fs.writeFileSync((process.env.RESULTS_DIR ?? 'results') + '/phase11_chosen_45_75/entrance_crowding.csv',out.join('\n')+'\n');
