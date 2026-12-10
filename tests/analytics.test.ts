// Run: npm test   (Node's built-in runner; fixtures live ONLY in this file, never in app data)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as A from '../src/services/analytics.ts'
import * as F from '../src/services/format.ts'
import { emptySessionService } from '../src/services/sessions.ts'
import type { Routine, TrackingSession } from '../src/types'

// Thursday 10 Dec 2026, 21:48 local
const now = new Date(2026, 11, 10, 21, 48)
const ALL = { from: null, to: '2026-12-10' }
const routine = (p: Partial<Routine> = {}): Routine => ({
  id: 'r1', name: 'Coding', icon: 'Code', description: '', dailyTargetMinutes: 120, schedule: { type: 'daily', days: [0, 1, 2, 3, 4, 5, 6] },
  reminder: { enabled: false, time: null }, accentColor: '#2563EB', createdAt: new Date(2026, 11, 1, 8).toISOString(), updatedAt: '', isArchived: false, archivedAt: null, ...p,
})
let n = 0
/** session on a local day: day offset from Dec 1, start hour, minutes */
const sess = (day: number, minutes: number, o: Partial<TrackingSession> = {}, hour = 10): TrackingSession => {
  const s = new Date(2026, 11, day, hour, 0), e = new Date(+s + minutes * 60000)
  return { id: 's' + ++n, routineId: 'r1', startTime: s.toISOString(), endTime: e.toISOString(), durationMinutes: minutes, createdAt: s.toISOString(), status: 'completed', ...o }
}

test('empty history: zero everything, no fabricated activity', () => {
  const r = routine(), st = A.getStats([], r, ALL, now)
  assert.equal(st.totalMinutes, 0); assert.equal(st.totalSessions, 0); assert.equal(st.completedDays, 0)
  assert.equal(A.getHardestWorkedDay([], r), null)
  assert.deepEqual(A.getRecentSessions([], 'r1'), [])
  assert.ok(A.getContributionLevels([], r, ALL, now).every(d => d.level === 0))
  assert.equal(A.getTodayPerformance([], r, now).invested, 0)
})
test('empty session service returns no sessions', async () => { assert.deepEqual(await emptySessionService.getSessions('x'), []) })

test('activity levels at every boundary (target 120)', () => {
  const lv = (m: number) => A.levelFor(m, 120)
  assert.deepEqual([0, 1, 29, 30, 59, 60, 89, 90, 119, 120, 500].map(lv), [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5])
  assert.equal(A.levelFor(5, 0), 5) // zero target: any time achieves it
})

test('routines are independent', () => {
  const r2 = routine({ id: 'r2' })
  const s = [sess(5, 60), sess(5, 90, { routineId: 'r2' })]
  assert.equal(A.getTotalTrackedMinutes(s, routine(), ALL), 60)
  assert.equal(A.getTotalTrackedMinutes(s, r2, ALL), 90)
})

test('invalid timestamps, cancelled, duplicates and bad durations are ignored', () => {
  const good = sess(5, 60)
  const s = [good, { ...good }, sess(5, 30, { startTime: 'nonsense' }), sess(5, 30, { endTime: '2020-01-01T00:00:00Z' }),
    sess(6, 45, { status: 'cancelled' }), sess(6, 1.5), sess(6, 0), sess(6, -5), sess(6, 20, { status: 'weird' as never }),
    sess(7, 30), { ...sess(7, 30), id: 'other-id' }]
  assert.equal(A.getTotalSessions(s, routine(), ALL), 2) // good + one of the same-span pair
  assert.equal(A.getTotalTrackedMinutes(s, routine(), ALL), 90)
  assert.equal(A.getRecentSessions(s, 'r1').some(x => x.status === 'cancelled'), true) // visible, not counted
})

test('daily totals group by local calendar date (23:30 session stays on its local day)', () => {
  const late = { ...sess(5, 45, {}, 23) } // starts 23:00 local, ends after midnight
  assert.equal(A.getDailyTotal([late], routine(), '2026-12-05').minutes, 45)
  assert.equal(A.getDailyTotal([late], routine(), '2026-12-06').minutes, 0)
})

test('accuracy, consistency, completed, missed, average (daily routine)', () => {
  // created Dec 1; closed days Dec 1..9 = 9 eligible
  const s = [sess(1, 120), sess(2, 150), sess(3, 30), sess(4, 119), sess(5, 120, {}, 8), sess(5, 0.5 as never)]
  const r = routine()
  assert.equal(A.getEligibleDays(r, ALL, now).length, 9)
  assert.equal(A.getAccuracy(s, r, ALL, now), 33) // days 1,2,5 of 9
  assert.equal(A.getConsistency(s, r, ALL, now), 56) // days 1-5 active of 9 (55.6)
  assert.equal(A.getCompletedDays(s, r, ALL, now), 3)
  assert.equal(A.getMissedDays(s, r, ALL, now), 4) // days 6-9; partial days 3,4 are active
  assert.equal(A.getAverageDailyMinutes(s, r, ALL, now), Math.round((120 + 150 + 30 + 119 + 120) / 9))
  assert.notEqual(A.getAccuracy(s, r, ALL, now), A.getConsistency(s, r, ALL, now)) // separate metrics
})

test('percentages never round up to 100 unless fully met', () => {
  const r = routine({ createdAt: new Date(2026, 11, 1).toISOString() })
  // 8 of 9 eligible days with activity = 88.9 -> 89; construct 299/300 style case via many days
  const s = Array.from({ length: 8 }, (_, i) => sess(i + 1, 120))
  assert.equal(A.getAccuracy(s, r, ALL, now), 89)
  const big = routine({ createdAt: new Date(2026, 0, 1).toISOString() }) // 343 eligible days
  const full = Array.from({ length: 342 }, (_, i) => { const d = new Date(2026, 0, 1 + i, 9); return sess(1, 120, { startTime: d.toISOString(), endTime: new Date(+d + 7200000).toISOString() }) })
  assert.equal(A.getConsistency(full, big, ALL, now), 99)
})

test('unscheduled days are excluded from eligibility and missed days', () => {
  const r = routine({ schedule: { type: 'weekdays', days: [1, 2, 3, 4, 5] } }) // Dec 1 2026 is Tuesday
  const eligible = A.getEligibleDays(r, ALL, now)
  assert.ok(eligible.every(k => ![0, 6].includes(A.weekdayOf(k))))
  assert.equal(eligible.length, 7) // Tue1 Wed2 Thu3 Fri4 Mon7 Tue8 Wed9
  assert.equal(A.getMissedDays([sess(5, 60)], r, ALL, now), 7) // Sat Dec 5 activity does not rescue or count
  assert.equal(A.getCompletedDays([sess(5, 200)], r, ALL, now), 0) // unscheduled day cannot be "completed"
  assert.equal(A.getTotalTrackedMinutes([sess(5, 60)], r, ALL), 60) // but time still counts in totals
})

test('future days and days before creation are excluded', () => {
  const r = routine({ createdAt: new Date(2026, 11, 8, 9).toISOString() })
  assert.deepEqual(A.getEligibleDays(r, ALL, now), ['2026-12-08', '2026-12-09']) // today (10th) is in progress
  const levels = A.getContributionLevels([sess(12, 60)], r, { from: '2026-12-01', to: '2027-01-31' }, now)
  assert.equal(levels.at(-1)!.key, '2026-12-10') // never past today
  assert.equal(levels[0].beforeCreation, true)
  assert.equal(A.getTotalTrackedMinutes([sess(12, 60)], r, ALL), 0) // session dated in the future is ignored
})

test('insufficient data returns null instead of misleading percentages', () => {
  const r = routine({ createdAt: new Date(2026, 11, 9, 9).toISOString() }) // only Dec 9 closed
  assert.equal(A.getAccuracy([sess(9, 120)], r, ALL, now), null)
  assert.equal(A.getConsistency([sess(9, 120)], r, ALL, now), null)
  assert.equal(A.getAverageDailyMinutes([sess(9, 120)], r, ALL, now), null)
  assert.equal(A.getCompletedDays([sess(9, 120)], r, ALL, now), 1) // counts stay exact
})

test('today counts toward completed days and totals but is not judged as missed', () => {
  const r = routine()
  assert.equal(A.getCompletedDays([sess(10, 130)], r, ALL, now), 1)
  assert.equal(A.getMissedDays([], r, ALL, now), 9)
  assert.equal(A.describeDay(r, { key: '2026-12-10', minutes: 0, sessions: 0 }, now).status, 'Not started yet.')
  assert.equal(A.describeDay(r, { key: '2026-12-09', minutes: 0, sessions: 0 }, now).status, 'Missed.')
})

test('total hours use integer minutes', () => {
  const s = [sess(2, 7), sess(3, 8), sess(4, 7700)]
  assert.equal(A.getTotalTrackedMinutes(s, routine(), ALL), 7715)
  assert.equal(F.hm(7715), '128h 35m')
})

test('hardest worked day and deterministic tie-break (earliest date wins)', () => {
  const r = routine()
  const s = [sess(3, 100), sess(5, 200), sess(5, 142), sess(7, 342), sess(2, 60)]
  const best = A.getHardestWorkedDay(s, r)!
  assert.equal(best.key, '2026-12-05') // 342 == 342, Dec 5 is earlier than Dec 7
  assert.equal(best.sessions, 2); assert.equal(best.percentOfTarget, 285)
  assert.equal(A.getHardestWorkedDay(s, r)!.key, best.key) // stable
})

test('recent sessions: newest first, limited', () => {
  const s = [sess(1, 10), sess(4, 10), sess(3, 10, {}, 15), sess(3, 10, {}, 9), sess(6, 10), sess(7, 10), sess(8, 10)]
  const rec = A.getRecentSessions(s, 'r1', 5)
  assert.equal(rec.length, 5); assert.equal(rec[0].day, '2026-12-08'); assert.ok(rec.every((x, i) => !i || +rec[i - 1].start >= +x.start))
})

test('today performance: partial, exact, exceeded', () => {
  const r = routine()
  let t = A.getTodayPerformance([sess(10, 85)], r, now)
  assert.deepEqual([t.invested, t.remaining, t.percent, t.exceeded], [85, 35, 71, false])
  t = A.getTodayPerformance([sess(10, 119)], r, now); assert.equal(t.percent, 99)
  t = A.getTodayPerformance([sess(10, 120)], r, now); assert.deepEqual([t.percent, t.exceeded, t.extra], [100, false, 0])
  t = A.getTodayPerformance([sess(10, 150)], r, now); assert.deepEqual([t.invested, t.percent, t.exceeded, t.extra, t.remaining], [150, 100, true, 30, 0])
})

test('range filters', () => {
  assert.deepEqual(A.rangeFor('7d', now), { from: '2026-12-04', to: '2026-12-10' })
  assert.equal(A.rangeFor('1y', now).from, '2025-12-11')
  assert.equal(A.rangeFor('all', now).from, null)
  const r = routine({ createdAt: new Date(2026, 0, 1).toISOString() })
  const s = [sess(2, 60), sess(9, 60)]
  assert.equal(A.getTotalSessions(s, r, A.rangeFor('7d', now)), 1)
  assert.equal(A.getTotalSessions(s, r, A.rangeFor('30d', now)), 2)
  assert.equal(A.getEligibleDays(r, A.rangeFor('7d', now), now).length, 6) // Dec 4..9
})

test('DST boundaries do not shift days', () => {
  assert.equal(A.addDays('2026-03-07', 1), '2026-03-08'); assert.equal(A.addDays('2026-03-08', 1), '2026-03-09')
  assert.equal(A.addDays('2026-10-31', 1), '2026-11-01'); assert.equal(A.addDays('2026-11-01', 1), '2026-11-02')
  assert.equal(A.addDays('2026-12-31', 1), '2027-01-01')
})

test('formatting and schedule labels', () => {
  assert.deepEqual([F.duration(85), F.duration(120), F.duration(35), F.duration(0)], ['1h 25m', '2h', '35m', '0m'])
  assert.equal(F.shortDate(new Date(2026, 11, 10)), '10/12/2026') // default DD/MM/YYYY
  assert.equal(F.longDate('2026-12-10'), 'Thursday, 10/12/2026')
  assert.equal(F.scheduleLabel(routine({ schedule: { type: 'custom', days: [0, 3, 1] } })), 'Mon, Wed, Sun')
})
