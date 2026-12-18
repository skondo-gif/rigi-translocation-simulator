// constants_v2vel.ts  (NEW FILE; constants.ts is NOT modified)
// Re-exports every constant of constants.ts unchanged, except the two reference velocities used by the
// 'fixedMean' velocity mode. v1.0.0/v1.1.0 used 0.39 and 0.81 nm/s (values of the earlier analysis, hard-coded).
// The values below are the means of the measured moving-segment velocities shipped in
// public/data/01_Moving_segment_velocity_WT_dCARD.csv (WT 0.453 +/- 0.184 nm/s, n = 60 segments;
// delta-2CARD 0.928 +/- 0.340 nm/s, n = 19 segments), rounded to two decimals.
export * from './constants';
export const REFERENCE_VELOCITY_WT_NM_S = 0.45;
export const REFERENCE_VELOCITY_DCARD_NM_S = 0.93;
