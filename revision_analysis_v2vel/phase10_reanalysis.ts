// *_v2vel copy (NEW): identical to phase10_reanalysis.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Re-analysis of the submitted paper's simulation analyses (Fig. S5B, S5C, S5D + "about 11 molecules introduced")
// under BOTH injection rules: 'original' (src/lib/simulation.ts, unmodified) and 'delayed' (simulation_delayed.ts copy).
// Design follows the paper's Methods: 20-50 s random interval, 0.39 nm/s (WT) / 0.81 (D2CARD), 20 molecules, 400 s,
// S5B: 20 blocks x 15 trials, records every 10 s from 40 s to 400 s (classes 1,2,3,4,>=5);
// S5C/D: 20 blocks x 200 trials, max multimer size per trial. Seeds 42-61.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial as runOrig } from '../src/lib/simulation_v2vel';
import { runTrial as runDelayed } from '../src/lib/simulation_delayed_v2vel';
import { STAT_SEEDS, buildDistributionFor } from '../src/lib/experiments';
import type { DistributionSet, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const dists:DistributionSet={WT:{velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT},dCARD:{velocity:vel.values.dCARD,pauseDuration:pdur.values.dCARD,pauseFrequency:pfreq.values.dCARD}} as DistributionSet;
const params:SimulationParams={moleculeCount:20,injectionIntervalS:20,injectionMode:'random',randomInjectionMinS:20,randomInjectionMaxS:50,velocityMode:'fixedMean',filamentThreshold:5,seed:42,trialsPerCondition:300};
const rules:[string,typeof runOrig][]=[['original',runOrig],['delayed',runDelayed]];
const conds=['wtNative','velocityKO','noPause'] as const;
const TH=[2,3,4,5]; const NR=200, NO=15;
const mean=(x:number[])=>x.reduce((a,b)=>a+b,0)/x.length;
const sem=(x:number[])=>{const m=mean(x);return Math.sqrt(x.reduce((a,b)=>a+(b-m)**2,0)/(x.length-1)/x.length)};
const reachRows=['rule,condition,threshold,block,seed,pct'], occRows=['rule,condition,class,block,seed,pct'], nRows=['rule,condition,block,seed,mean_molecules_introduced_by_400s,mean_molecules_entered_rna'];
const t0=Date.now();
for(const [rule,run] of rules) for(const c of conds){
  const dist=buildDistributionFor(dists,c);
  STAT_SEEDS.forEach((seed,b)=>{
    const p={...params,seed}; const cnt:Record<number,number>={2:0,3:0,4:0,5:0};
    for(let i=0;i<NR;i++){const {result}=run('WT',i,p,dist,false); for(const t of TH) if(result.maxClusterSize>=t) cnt[t]++;}
    for(const t of TH) reachRows.push(`${rule},${c},${t},${b+1},${seed},${(cnt[t]/NR*100).toFixed(3)}`);
    if(c!=='wtNative') return;
    const counts=[0,0,0,0,0]; let sum=0, inj=0, ent=0;
    for(let i=0;i<NO;i++){
      const {frames}=run('WT',i,p,dist,true); const seen=new Set<number>(), seenR=new Set<number>();
      for(const f of frames){
        for(const m of f.molecules){ if(m.status!=='pending') seen.add(m.id); if(m.status!=='pending'&&m.position>=0) seenR.add(m.id); }
        const tn=Math.round(f.t*10); if(tn<400||tn%100!==0||Math.abs(f.t*10-tn)>1e-3) continue;
        for(const m of f.molecules){ if(m.status==='pending'||m.status==='finished') continue; counts[Math.min(5,m.clusterSize)-1]++; sum++; }
      }
      inj+=seen.size; ent+=seenR.size;
    }
    ['1','2','3','4','5+'].forEach((l,j)=>occRows.push(`${rule},${c},${l},${b+1},${seed},${(counts[j]/sum*100).toFixed(3)}`));
    nRows.push(`${rule},${c},${b+1},${seed},${(inj/NO).toFixed(3)},${(ent/NO).toFixed(3)}`);
  });
  console.log(rule,c,'done',((Date.now()-t0)/1000).toFixed(0),'s');
}
const od=(process.env.RESULTS_DIR ?? 'results') + '/phase10_reanalysis'; fs.mkdirSync(od,{recursive:true});
fs.writeFileSync(od+'/reach_blocks.csv',reachRows.join('\n')+'\n'); fs.writeFileSync(od+'/occupancy_blocks.csv',occRows.join('\n')+'\n'); fs.writeFileSync(od+'/molecules_introduced_blocks.csv',nRows.join('\n')+'\n');
