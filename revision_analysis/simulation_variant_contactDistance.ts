// simulation_variant_contactDistance.ts
// -----------------------------------------------------------------------------
// NOT part of the original repository. This is a MODIFIED COPY of
// `src/lib/simulation.ts` (commit 00266e4, tag v1.0.0) created ONLY to run sweep (5)
// "Contact distance x Recruitment interval" from Phase 6, because the original engine
// hard-codes PARTICLE_DIAMETER_NM (=7.04022 nm) from constants.ts and does not expose it as a
// SimulationParams field. The original src/lib/simulation.ts is NOT modified or overwritten;
// it continues to be used, unmodified, for every other sweep and for all Phase 0/3 results.
//
// The ONLY functional change from the original: every use of the imported constant
// PARTICLE_DIAMETER_NM is replaced by `this.contactDistanceNm`, read from a new optional
// SimulationParams-like field `contactDistanceNm` (falls back to the original constant if
// omitted, so passing no value reproduces the original engine exactly).
//
// IMPORTANT CAVEAT (recorded here and in ANALYSIS_PLAN.md / PROJECT_STATUS.md, not quietly
// glossed over): in the original engine this ONE constant plays two physically distinct roles
// at once — (a) the hard-core exclusion distance ("cannot overtake", lines ~190/242 of the
// original) and (b) the contact-detection threshold (line ~258 of the original). Sweeping
// "contact distance" in this variant necessarily moves BOTH simultaneously; the engine does not
// allow them to be decoupled without a larger rewrite. This is flagged explicitly rather than
// silently sweeping just one role as if the two were independent.
// -----------------------------------------------------------------------------
import {
  DT_S,
  EXIT_CLEAR_NM,
  INJECTION_JITTER_S,
  MAX_HORIZON_S,
  MIN_EXIT_SPEED_NM_S,
  PARTICLE_DIAMETER_NM as DEFAULT_PARTICLE_DIAMETER_NM,
  REFERENCE_VELOCITY_DCARD_NM_S,
  REFERENCE_VELOCITY_WT_NM_S,
  RNA_LENGTH_NM,
} from '../src/lib/constants';
import { createTrialRng, type Rng } from '../src/lib/rng';
import { mean } from '../src/lib/stats';
import type {
  Condition,
  Distributions,
  MoleculeSnapshot,
  MoleculeStatus,
  SimulationParams,
  TrialAnimation,
  TrialFrame,
  TrialResult,
} from '../src/types';

export type SimulationParamsWithContactDistance = SimulationParams & { contactDistanceNm?: number };

const EPS = 1e-6;

interface MoleculeState {
  id: number;
  injectedAt: number;
  position: number;
  status: MoleculeStatus;
  velocity: number;
  moveElapsed: number;
  moveDurationUntilPause: number;
  pauseRemaining: number;
  pauseDurationOwn: number;
  moveDurationUntilPauseOwn: number;
  finished: boolean;
}

function sampleFrom(values: readonly number[], rng: Rng): number {
  if (values.length === 0) return 0;
  const idx = Math.min(values.length - 1, Math.floor(rng() * values.length));
  return values[idx];
}

function pickReferenceVelocity(velocityValues: readonly number[]): number {
  const m = mean(velocityValues);
  const distToWT = Math.abs(m - REFERENCE_VELOCITY_WT_NM_S);
  const distToDCARD = Math.abs(m - REFERENCE_VELOCITY_DCARD_NM_S);
  return distToWT <= distToDCARD ? REFERENCE_VELOCITY_WT_NM_S : REFERENCE_VELOCITY_DCARD_NM_S;
}

interface ContactGroup {
  memberIds: number[];
}

class TrialSimulatorVariant {
  private molecules: MoleculeState[] = [];
  private params: SimulationParamsWithContactDistance;
  private contactDistanceNm: number;
  private simTime = 0;
  private maxClusterSize = 1;
  private everFormedFilament = false;
  private pauseDurationDist: readonly number[];
  private pauseFrequencyDist: readonly number[];
  private velocityDist: readonly number[];
  private fixedVelocity: number;
  private rng: Rng;

  constructor(params: SimulationParamsWithContactDistance, dist: Distributions, rng: Rng) {
    this.params = params;
    this.contactDistanceNm = params.contactDistanceNm ?? DEFAULT_PARTICLE_DIAMETER_NM;
    this.pauseDurationDist = dist.pauseDuration;
    this.pauseFrequencyDist = dist.pauseFrequency;
    this.velocityDist = dist.velocity;
    this.fixedVelocity = pickReferenceVelocity(dist.velocity);
    this.rng = rng;
    const randomGapMin = Math.min(params.randomInjectionMinS, params.randomInjectionMaxS);
    const randomGapMax = Math.max(params.randomInjectionMinS, params.randomInjectionMaxS);
    let nextInjectionAt = 0;
    for (let i = 0; i < params.moleculeCount; i++) {
      let injectedAt: number;
      if (params.injectionMode === 'random') {
        nextInjectionAt += randomGapMin + rng() * (randomGapMax - randomGapMin);
        injectedAt = nextInjectionAt;
      } else {
        injectedAt = Math.max(0, i * params.injectionIntervalS + (rng() * 2 - 1) * INJECTION_JITTER_S);
      }
      this.molecules.push({
        id: i,
        injectedAt,
        position: -1,
        status: 'pending',
        velocity: 0,
        moveElapsed: 0,
        moveDurationUntilPause: Number.POSITIVE_INFINITY,
        pauseRemaining: 0,
        pauseDurationOwn: 0,
        moveDurationUntilPauseOwn: Number.POSITIVE_INFINITY,
        finished: false,
      });
    }
  }

  private isActive(m: MoleculeState): boolean {
    return !m.finished && m.status !== 'pending';
  }

  private minActivePosition(): number {
    let min = Number.POSITIVE_INFINITY;
    for (const m of this.molecules) {
      if (this.isActive(m) && m.position < min) min = m.position;
    }
    return min;
  }

  private handleInjection(): void {
    for (const m of this.molecules) {
      if (m.status !== 'pending' || m.injectedAt > this.simTime) continue;
      const minPos = this.minActivePosition();
      m.position = Number.isFinite(minPos) ? Math.min(0, minPos - this.contactDistanceNm) : 0;
      m.pauseDurationOwn = sampleFrom(this.pauseDurationDist, this.rng);
      const ownFreq = sampleFrom(this.pauseFrequencyDist, this.rng);
      m.moveDurationUntilPauseOwn = ownFreq > 0 ? 100 / ownFreq : Number.POSITIVE_INFINITY;
      this.startMovingSegment(m);
    }
  }

  private startMovingSegment(mol: MoleculeState): void {
    mol.status = 'moving';
    mol.moveDurationUntilPause = mol.moveDurationUntilPauseOwn;
    mol.moveElapsed = 0;
  }

  private resolveMovement(): void {
    const active = this.molecules.filter((m) => this.isActive(m));
    active.sort((a, b) => b.position - a.position);

    let frontLimit = RNA_LENGTH_NM;
    for (const m of active) {
      if (m.status === 'moving') {
        m.velocity =
          this.params.velocityMode === 'fixedMean'
            ? this.fixedVelocity
            : Math.max(0, sampleFrom(this.velocityDist, this.rng));
      }
      const proposed = m.status === 'moving' ? m.velocity * DT_S : 0;
      const actualDisp = Math.max(0, Math.min(proposed, frontLimit - m.position));
      if (actualDisp > 0) m.position += actualDisp;

      if (m.position >= RNA_LENGTH_NM - EPS) {
        m.finished = true;
        m.status = 'finished';
        m.position = RNA_LENGTH_NM;
        frontLimit = RNA_LENGTH_NM;
      } else {
        frontLimit = m.position - this.contactDistanceNm;
      }
    }
  }

  private computeContactGroups(): ContactGroup[] {
    const active = this.molecules.filter((m) => this.isActive(m));
    active.sort((a, b) => a.position - b.position);

    const groups: ContactGroup[] = [];
    let current: number[] = [];
    let prevPos: number | null = null;
    for (const m of active) {
      if (current.length > 0 && prevPos !== null && m.position - prevPos <= this.contactDistanceNm + EPS) {
        current.push(m.id);
      } else {
        if (current.length > 0) groups.push({ memberIds: current });
        current = [m.id];
      }
      prevPos = m.position;
    }
    if (current.length > 0) groups.push({ memberIds: current });
    return groups;
  }

  private updateClusterStats(groups: ContactGroup[]): void {
    for (const g of groups) {
      if (g.memberIds.length > this.maxClusterSize) this.maxClusterSize = g.memberIds.length;
      if (g.memberIds.length >= this.params.filamentThreshold) this.everFormedFilament = true;
    }
  }

  private advanceClocks(): void {
    for (const m of this.molecules) {
      if (!this.isActive(m)) continue;
      if (m.status === 'moving') {
        m.moveElapsed += DT_S;
        if (m.moveElapsed >= m.moveDurationUntilPause) {
          m.status = 'paused';
          m.pauseRemaining = Math.max(DT_S, m.pauseDurationOwn);
        }
      } else if (m.status === 'paused') {
        m.pauseRemaining -= DT_S;
        if (m.pauseRemaining <= 0) {
          this.startMovingSegment(m);
        }
      }
    }
  }

  private advanceExiting(): void {
    for (const m of this.molecules) {
      if (!m.finished) continue;
      if (m.position >= RNA_LENGTH_NM + EXIT_CLEAR_NM) continue;
      m.position += Math.max(m.velocity, MIN_EXIT_SPEED_NM_S) * DT_S;
    }
  }

  private allExited(): boolean {
    return this.molecules.every((m) => m.finished && m.position >= RNA_LENGTH_NM + EXIT_CLEAR_NM);
  }

  run(): { result: TrialResult } {
    let lastGroups: ContactGroup[] = [];
    while (this.simTime <= MAX_HORIZON_S + EPS && !this.allExited()) {
      this.handleInjection();
      this.resolveMovement();
      lastGroups = this.computeContactGroups();
      this.updateClusterStats(lastGroups);
      this.advanceClocks();
      this.advanceExiting();
      this.simTime += DT_S;
    }

    let endHasFilament = false;
    for (const g of lastGroups) {
      if (g.memberIds.length >= this.params.filamentThreshold) {
        endHasFilament = true;
        break;
      }
    }

    return {
      result: {
        condition: 'WT',
        trialIndex: -1,
        everFormedFilament: this.everFormedFilament,
        maxClusterSize: this.maxClusterSize,
        endHasFilament,
        endTimeS: this.simTime,
      },
    };
  }
}

export function runTrialVariant(
  condition: Condition,
  trialIndex: number,
  params: SimulationParamsWithContactDistance,
  dist: Distributions,
): { result: TrialResult } {
  const rng = createTrialRng(params.seed, `${condition}:${trialIndex}`);
  const sim = new TrialSimulatorVariant(params, dist, rng);
  const { result } = sim.run();
  result.condition = condition;
  result.trialIndex = trialIndex;
  return { result };
}

export { DEFAULT_PARTICLE_DIAMETER_NM };
