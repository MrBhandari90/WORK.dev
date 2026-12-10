# Timer and time recording (Part 4)

Code: `src/services/timer.ts` (pure rules, tested), `src/services/tracking.ts` (persistence), `src/hooks/useTimer.ts`,
`src/components/{TimerCard,ManualSessionSheet,SessionDetail}.tsx`. Tests: `tests/timer.test.ts` (`npm test`).

## Data model
- `TrackingSession` (Part 3) gained optional fields: `durationSeconds`, `totalPausedSeconds`, `source` ('timer' | 'manual'),
  `notes`, `updatedAt`. Old records stay valid (no `source` means timer). Seconds are primary; `durationMinutes` =
  round(seconds / 60) is what analytics reads.
- `ActiveTimer` is a separate persisted record (`AppData.activeTimer`): `startTime`, `status` running|paused, `pausedAt`,
  `totalPausedSeconds`. Sessions are stored only when saved, so only completed work ever reaches analytics.
- Sessions and the timer live in the existing `workdev` store (`AppData.sessions`, `AppData.activeTimer`) and are written through
  the existing serialized `mutate()` queue. There is no second storage system.

## Persistence and accuracy
`elapsed = (end - startTime) - totalPausedSeconds`, with `end = pausedAt` when paused and `now` when running.
Nothing is counted: the one-second interval only redraws. Every transition (start, pause, resume, stop, discard) is
written before the UI continues. After a restart the stored timer is validated and elapsed time is recomputed from its timestamps;
the app also reopens the routine that owns it. An unreadable timer is dropped (raw copy kept under `workdev.corrupt-timer`);
it never becomes a session.

## Rules
- One timer app-wide, enforced in `startTimer()` (typed `active-timer` error naming the owning routine). Paused counts as active.
- Stop first freezes the clock (pause), shows the summary, and Save writes the session and clears the timer in one atomic step.
  Replaying Stop cannot duplicate (session id = timer id, and the timer is gone).
- Timer sessions must be 1 minute to 16 hours. Shorter or longer ones cannot be saved (discard, or add manually).
- Manual: date not in the future, end not in the future, end != start, end earlier than start means the next day (overnight),
  1 minute to 16 hours, notes up to 200 characters, no overlap or duplicate within the same routine (also not with that
  routine's running timer). Only manual sessions can be edited. Deleting any session needs confirmation.
- A routine with a running or paused timer cannot be archived (stop or discard first). Deleting a routine removes its timer and sessions.

## Limitations
- Elapsed time uses the device clock. Changing the clock while a timer runs changes the result (backwards is clamped at 0; a large
  forward jump just yields a long session, rejected if over 16 hours).
- There is no foreground service or notification. Nothing runs while the app is closed; the time is recomputed from timestamps on return.
- Past days are judged against the routine's current schedule and target.
