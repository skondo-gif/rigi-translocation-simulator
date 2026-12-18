#!/usr/bin/env bash
# Re-run of the analyses behind Figs. S5A-D, S5E-G and S6 with the updated fixed velocities (WT 0.45, delta-2CARD 0.93 nm/s).
# Usage (from the repository root): RESULTS_DIR=results_v2vel bash revision_analysis_v2vel/run_v2vel.sh [A|B|C]
# A: reach / occupancy / interval sweep / traces; B: entrance crowding, entry timing, contact onsets; C: tables used to choose / document the example trials shown in the figures (every trial is listed).
set -e
R="${RESULTS_DIR:-results_v2vel}"; mkdir -p "$R/phase14_stuck_search" "$R/phase15_S5A" "$R/phase10_reanalysis" "$R/phase11_chosen_45_75" "$R/phase9/delayed_injection"
export RESULTS_DIR="$R"
T="npx tsx revision_analysis_v2vel"
case "${1:-all}" in
 A|all)
  $T/phase10_reanalysis.ts
  $T/phase10_interval_sensitivity.ts
  $T/phase9_delayed_reach.ts
  $T/phase11_reanalysis_chosen.ts 45 75 "$R/phase11_chosen_45_75"
  $T/phase11_trace_set.ts
  $T/phase11_trace_set_more.ts
  $T/phase9_trace_delayed.ts "$R/phase9/delayed_injection/trace" ;;
esac
case "${1:-all}" in
 B|all)
  $T/phase11_entrance_crowding.ts
  $T/phase11_waiting_timecourse.ts
  $T/phase13_nopause_crowding.ts
  $T/phase10_entry_interval.ts
  $T/phase10_entry_interval_Torig.ts
  $T/phase11_entry_interval_45_75.ts
  $T/phase10_contact_onsets.ts
  $T/phase11_schedule_delay.ts
  $T/phase12_nopause_gaps.ts "$R/phase11_chosen_45_75/nopause_gaps.csv" ;;
esac
case "${1:-all}" in
 C|all)
  $T/phase14b_search_stuck_alltimes.ts
  $T/phase14b_trace_stuck_selected.ts      # trials 63 (5 s) and 107 (10 s), chosen from the search tables by the rule stated in the script
  $T/phase15_S5A_candidates.ts ;;          # t = 400 s composition of every trial (WT and no pause), for reference
esac
