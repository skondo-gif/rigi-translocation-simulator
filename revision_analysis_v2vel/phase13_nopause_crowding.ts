// *_v2vel copy (NEW): identical to phase13_nopause_crowding.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// NEW FILE (engine unmodified). Entrance crowding for the NO-PAUSE condition (pauseFrequency=[0]), same protocol as phase11_entrance_crowding.ts
// and phase11_waiting_timecourse.ts: revised ('delayed') rule, WT velocity 0.39 nm/s, seeds 42-61 x 15 trials, sampled every 10 s (crowding: 40-400 s).
// Also writes traces (trials 0-2, seed 42) for the snapshot panel. Output dir: results/phase11_chosen_45_75/nopause_crowding/
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial as runDel } from '../src/lib/simulation_delayed_v2vel';
import { createTrialRng } from '../src/lib/rng';
import { STAT_SEEDS } from '../src/lib/experiments';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const NP:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:[0]};
const od=(process.env.RESULTS_DIR ?? 'results') + '/phase11_chosen_45_75/nopause_crowding'; fs.mkdirSync(od,{recursive:true});
const settings:[string,string,number,number][]=[['5 s','s5',5,5],['10 s','s10',10,10],['20 s','s20',20,20],['30 s','s30',30,30],['20-50 s (submitted)','s20_50',20,50],['45-75 s (chosen)','s45_75',45,75]];
const out=['rule,setting,seed_block,blocked_pct,waiting_mean,outside_mean,entered_by_400,in0_20_mean,in0_20_contact_pct,onrna_contact_pct'];
const wl=['setting,t,waiting_revised_mean'];
const mk=(seed:number,mn:number,mx:number):SimulationParams=>({moleculeCount:20,injectionIntervalS:20,injectionMode:'random',randomInjectionMinS:mn,randomInjectionMaxS:mx,velocityMode:'fixedMean',filamentThreshold:5,seed,trialsPerCondition:300});
for(const [name,id,mn,mx] of settings){
  const w=new Array(41).fill(0); let nTr=0;
  STAT_SEEDS.forEach((seed,b)=>{
    const p=mk(seed,mn,mx);
    let nS=0,blk=0,wait=0,outm=0,in20=0,in20c=0,onr=0,onrc=0,ent=0;
    for(let i=0;i<15;i++){
      const rng=createTrialRng(seed,`WT:${i}`); let t=0; const sch:number[]=[]; for(let k=0;k<20;k++){ t+=mn+rng()*(mx-mn); sch.push(t); }
      const {frames}=runDel('WT',i,p,NP,true); const first=new Set<number>(); nTr++;
      for(const f of frames){ const tn=Math.round(f.t*10); for(const m of f.molecules) if(m.status!=='pending') first.add(m.id);
        if(tn%100===0&&tn<=4000) w[tn/100]+=Math.max(0,sch.filter(s=>s<=f.t).length-first.size);
        if(tn<400||tn%100!==0) continue;
        const act=f.molecules.filter((m:any)=>m.status!=='pending'&&m.status!=='finished'); const onRna=act.filter((m:any)=>m.position>=0);
        nS++; const mp=onRna.length?Math.min(...onRna.map((m:any)=>m.position)):Infinity; if(mp<7.04022) blk++;
        wait+=Math.max(0,sch.filter(s=>s<=f.t).length-first.size); outm+=act.filter((m:any)=>m.position<0).length;
        const z=onRna.filter((m:any)=>m.position<20); in20+=z.length; in20c+=z.filter((m:any)=>m.clusterSize>1).length; onr+=onRna.length; onrc+=onRna.filter((m:any)=>m.clusterSize>1).length;
      }
      ent+=[...first].length;
    }
    out.push(`nopause_delayed,${name},${b+1},${(100*blk/nS).toFixed(2)},${(wait/nS).toFixed(3)},${(outm/nS).toFixed(3)},${(ent/15).toFixed(3)},${(in20/nS).toFixed(3)},${(100*in20c/Math.max(1,in20)).toFixed(2)},${(100*onrc/Math.max(1,onr)).toFixed(2)}`);
  });
  for(let j=0;j<41;j++) wl.push(`${name},${j*10},${(w[j]/nTr).toFixed(3)}`);
  // traces trials 0-2, seed 42
  if(id!=='s30') for(const tr of [0,1,2]){
    const p=mk(42,mn,mx); const rng=createTrialRng(42,`WT:${tr}`); let t=0; const sch=['i,scheduled_s']; for(let k=0;k<20;k++){ t+=mn+rng()*(mx-mn); sch.push(`${k},${t.toFixed(3)}`); }
    fs.writeFileSync(path.join(od,`schedule_${id}_t${tr}.csv`),sch.join('\n'));
    const {frames}=runDel('WT',tr,p,NP,true); const rows=['t,id,status,position,clusterSize'];
    for(const f of frames){ const tt=Math.round(f.t*10); if(tt%10!==0) continue; for(const m of f.molecules) rows.push(`${f.t.toFixed(1)},${m.id},${m.status},${m.position.toFixed(3)},${m.clusterSize}`); }
    fs.writeFileSync(path.join(od,`trace_${id}_t${tr}.csv`),rows.join('\n'));
  }
  console.log(name,'done');
}
fs.writeFileSync(path.join(od,'entrance_crowding_nopause.csv'),out.join('\n')+'\n');
fs.writeFileSync(path.join(od,'waiting_timecourse_nopause.csv'),wl.join('\n')+'\n');
