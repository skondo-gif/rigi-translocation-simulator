// *_v2vel copy (NEW): identical to phase10_contact_onsets.ts except the engine imports (simulation_v2vel / simulation_delayed_v2vel: fixed velocities WT 0.45, delta-2CARD 0.93 nm/s; see src/lib/constants_v2vel.ts).
// Where do contacts start? Contact onset = a neighbouring pair that was NOT in contact in the previous frame and is in contact now.
// Position = centre of the trailing molecule at onset. Paper setting (WT, 20-50 s, 400 s), seeds 42-61 x 15 trials with frames.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { parsePauseDurationCsv, parsePauseFrequencyCsv, parseVelocityCsv } from '../src/lib/csv';
import { runTrial as runOrig } from '../src/lib/simulation_v2vel';
import { runTrial as runDel } from '../src/lib/simulation_delayed_v2vel';
import { STAT_SEEDS } from '../src/lib/experiments';
import type { Distributions, SimulationParams } from '../src/types';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rd=(n:string)=>fs.readFileSync(path.join(__dirname, '..', 'public','data',n),'utf-8');
const vel=parseVelocityCsv(rd('01_Moving_segment_velocity_WT_dCARD.csv')), pdur=parsePauseDurationCsv(rd('02_Pause_segment_duration_WT_dCARD.csv')), pfreq=parsePauseFrequencyCsv(rd('03_Pause_frequency_WT_dCARD.csv'));
const WT:Distributions={velocity:vel.values.WT,pauseDuration:pdur.values.WT,pauseFrequency:pfreq.values.WT};
const D=7.04022+1e-6;
const out=['rule,seed,trial,t,pos_trailing,pos_leading,lead_paused,max_cluster_trial'];
for(const [rule,run] of [['original',runOrig],['delayed',runDel]] as const) for(const seed of STAT_SEEDS){
  const p:SimulationParams={moleculeCount:20,injectionIntervalS:20,injectionMode:'random',randomInjectionMinS:20,randomInjectionMaxS:50,velocityMode:'fixedMean',filamentThreshold:5,seed,trialsPerCondition:300};
  for(let i=0;i<15;i++){
    const {frames,result}=run('WT',i,p,WT,true); let prev=new Set<string>(); const rows:string[]=[];
    for(const f of frames){
      const act=f.molecules.filter((m:any)=>m.status!=='pending'&&m.status!=='finished').sort((a:any,b:any)=>a.position-b.position);
      const cur=new Set<string>();
      for(let k=0;k+1<act.length;k++){ const a=act[k], b=act[k+1]; if(b.position-a.position<=D){ const key=a.id+'-'+b.id; cur.add(key);
        if(!prev.has(key)) rows.push(`${rule},${seed},${i},${f.t.toFixed(1)},${a.position.toFixed(2)},${b.position.toFixed(2)},${b.status==='paused'?1:0},${result.maxClusterSize}`); } }
      prev=cur;
    }
    out.push(...rows);
  }
}
fs.writeFileSync((process.env.RESULTS_DIR ?? 'results') + '/phase10_reanalysis/contact_onsets.csv',out.join('\n')+'\n');
