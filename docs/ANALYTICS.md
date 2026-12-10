# Routine analytics: metric definitions

Implemented in `src/services/analytics.ts` (pure functions, covered by `tests/analytics.test.ts`, run with `npm test`).

**Valid session**: belongs to the routine (matched by routine id), `status: completed`, parseable ISO start/end with end >= start,
positive integer `durationMinutes`. Duplicates (same id, or same routine + start + end) count once. Cancelled sessions appear in
Recent Activity but are never counted.

**Day**: the device's local calendar date of the session's start time. Sessions crossing midnight are not split.
Day arithmetic uses calendar dates, so DST changes cannot shift a day.

**Eligible day**: a scheduled weekday, on/after the routine's creation day, inside the selected range, and closed (up to yesterday).
Today is still in progress, so it is not judged. Unscheduled days, future days and pre-creation days are never eligible.

| Metric | Definition |
|---|---|
| Accuracy | eligible days with tracked minutes >= daily target / eligible days x 100 |
| Consistency | eligible days with >= 1 valid session / eligible days x 100 |
| Completed days | scheduled days (today included) with target achieved |
| Missed days | eligible days with no activity (partial days are active, not missed) |
| Total hours | all valid minutes in range, scheduled or not, shown as `Xh Ym` |
| Total sessions | valid completed sessions in range |
| Average daily time | minutes tracked on eligible days / eligible days |
| Personal record | day with the most minutes (all time). **Tie-break: earliest date wins.** |

- Percentages are whole numbers and never round up to 100 unless every eligible day qualifies.
- Accuracy, consistency and average show "—" until there are at least 3 eligible days (`MIN_ELIGIBLE_DAYS`).
- Zero/invalid target: any tracked time counts as achieved.
- Contribution levels: 0 none, 1 <25%, 2 25-49%, 3 50-74%, 4 75-99%, 5 >=100% of target (integer comparisons).
- Time filters (7d/30d/90d/1y/All) are rolling windows ending today. Personal Record and Recent Activity are always all-time.
- Today and past days are judged against the routine's CURRENT schedule and target (no history of edits is stored).

## Session integration
Part 4 implements `SessionService` in `src/services/tracking.ts` (installed by importing it in `main.tsx`). See `docs/TRACKING.md`.
