// Reconstruct the scheduled injection times of trial 0 (seed 42, WT) for the random 20-50 s mode.
// Same RNG and same draw order as the TrialSimulator constructor (first moleculeCount draws). Engine unmodified.
import fs from 'node:fs';
import { createTrialRng } from '../src/lib/rng';
const [mn, mx, out] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
const rng = createTrialRng(42, 'WT:0');
let t = 0; const rows = ['i,scheduled_s'];
for (let i = 0; i < 20; i++) { t += mn + rng() * (mx - mn); rows.push(`${i},${t.toFixed(3)}`); }
fs.writeFileSync(out, rows.join('\n')); console.log(rows.slice(0, 6).join(' | '));
