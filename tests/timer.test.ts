// Run: npm test. Fixtures exist only here, never in app data.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../src/services/timer.ts'
import * as A from '../src/services/analytics.ts'
import type { Routine, TrackingSession } from '../src/types'

const base = new Date(2026, 11, 10, 9, 0, 0)          // Thu 10 Dec 2026 09:00:00 local
const at = (sec: number) => new Date(+base + sec * 1000)
const routine = (id: string, p: Partial<Routine> = {}): Routine => ({ id, name: id, icon: 'Code', description: '', dailyTargetMinutes: 120, schedule: { type: 'daily', days: [0, 1, 2, 3, 4, 5, 6] },
  reminder: { enabled: false, time: null }, accentColor: '#2563EB', createdAt: new Date(2026, 11, 1).toISOString(), updatedAt: '', isArchived: false, archivedAt: null, ...p })
const fresh = (): T.TrackState => ({ routines: [routine('a'), routine('b')], sessions: [], activeTimer: null })
let n = 0; const uid = () => 'id' + ++n
const now = new Date(2026, 11, 10, 21, 48)

test('start, elapsed from timestamps, and display never depends on counting', () => {
  const d = T.startTimer(fresh(), 'a', at(0), uid)
  assert.equal(d.activeTimer!.status, 'running')
  assert.equal(T.elapsedSeconds(d.activeTimer!, +at(0)), 0)
  assert.equal(T.elapsedSeconds(d.activeTimer!, +at(754)), 754) // 12:34 even if no tick ever ran
  assert.equal(T.clockText(754), '00:12:34'); assert.equal(T.clockText(3 * 3600 + 5), '03:00:05')
})

test('pause freezes elapsed; resume excludes the paused time', () => {
  let d = T.startTimer(fresh(), 'a', at(0), uid)
  d = T.pauseTimer(d, at(600))
  assert.equal(T.elapsedSeconds(d.activeTimer!, +at(600)), 600)
  assert.equal(T.elapsedSeconds(d.activeTimer!, +at(5000)), 600) // frozen while paused
  d = T.resumeTimer(d, at(1200))                                  // paused for 600s
  assert.equal(d.activeTimer!.totalPausedSeconds, 600)
  assert.equal(T.elapsedSeconds(d.activeTimer!, +at(1500)), 900)  // 600 before + 300 after
})
test('repeated pause/resume taps are harmless', () => {
  let d = T.startTimer(fresh(), 'a', at(0), uid)
  d = T.pauseTimer(d, at(60)); const p = T.pauseTimer(d, at(90)); assert.equal(p, d)
  d = T.resumeTimer(d, at(120)); const r = T.resumeTimer(d, at(150)); assert.equal(r, d)
  assert.equal(d.activeTimer!.totalPausedSeconds, 60)
})

test('stop saves one completed session without paused time', () => {
  let d = T.startTimer(fresh(), 'a', at(0), uid)
  d = T.pauseTimer(d, at(1800)); d = T.resumeTimer(d, at(2400)); d = T.stopTimer(d, at(4200))
  assert.equal(d.activeTimer, null); assert.equal(d.sessions.length, 1)
  const s = d.sessions[0]
  assert.deepEqual([s.durationSeconds, s.durationMinutes, s.totalPausedSeconds, s.status, s.source], [3600, 60, 600, 'completed', 'timer'])
  assert.equal(s.startTime, at(0).toISOString()); assert.equal(s.endTime, at(4200).toISOString())
})
test('stopping a paused timer ends it at the pause time', () => {
  let d = T.startTimer(fresh(), 'a', at(0), uid)
  d = T.pauseTimer(d, at(900)); d = T.stopTimer(d, at(9999))
  assert.equal(d.sessions[0].durationSeconds, 900); assert.equal(d.sessions[0].endTime, at(900).toISOString())
})
test('double stop cannot create a duplicate session', () => {
  let d = T.startTimer(fresh(), 'a', at(0), uid); d = T.stopTimer(d, at(300))
  assert.throws(() => T.stopTimer(d, at(301)), { code: 'no-timer' })
  assert.equal(d.sessions.length, 1)
})
test('too short and too long timers are not saved', () => {
  const d = T.startTimer(fresh(), 'a', at(0), uid)
  assert.throws(() => T.stopTimer(d, at(59)), { code: 'too-short' })
  assert.equal(T.stopTimer(d, at(60)).sessions[0].durationMinutes, 1)
  assert.throws(() => T.stopTimer(d, at(16 * 3600 + 1)), { code: 'too-long' })
  assert.equal(d.sessions.length, 0) // state untouched on failure
})
test('discard records nothing and is idempotent', () => {
  let d = T.startTimer(fresh(), 'a', at(0), uid); d = T.discardTimer(d)
  assert.equal(d.activeTimer, null); assert.equal(d.sessions.length, 0)
  assert.equal(T.discardTimer(d), d)
})

test('only one active timer, enforced in the service', () => {
  const d = T.startTimer(fresh(), 'a', at(0), uid)
  assert.throws(() => T.startTimer(d, 'b', at(5), uid), (e: T.TrackingError) => e.code === 'active-timer' && e.routineId === 'a')
  assert.throws(() => T.startTimer(d, 'a', at(5), uid), { code: 'active-timer' }) // same routine: no duplicate either
  const paused = T.pauseTimer(d, at(10))
  assert.throws(() => T.startTimer(paused, 'b', at(20), uid), { code: 'active-timer' }) // paused still blocks
  assert.equal(d.activeTimer!.routineId, 'a') // never silently replaced
})
test('cannot start for a missing or archived routine', () => {
  const d = fresh(); d.routines[1] = routine('b', { isArchived: true })
  assert.throws(() => T.startTimer(d, 'b', at(0), uid), { code: 'no-routine' })
  assert.throws(() => T.startTimer(d, 'zzz', at(0), uid), { code: 'no-routine' })
})

test('restart recovery: a stored timer keeps its time using only timestamps', () => {
  let d = T.startTimer(fresh(), 'a', at(0), uid); d = T.pauseTimer(d, at(300)); d = T.resumeTimer(d, at(360))
  const restored = T.sanitizeTimer(JSON.parse(JSON.stringify(d.activeTimer)))!   // what survives process death
  assert.deepEqual(restored, d.activeTimer)
  assert.equal(T.elapsedSeconds(restored, +at(360 + 7200)), 300 + 7200)          // two hours later, no JS ran in between
  const paused = T.sanitizeTimer(JSON.parse(JSON.stringify(T.pauseTimer(d, at(500)).activeTimer)))!
  assert.equal(T.elapsedSeconds(paused, +at(99999)), 440)
})
test('corrupt stored timers are rejected, never turned into sessions', () => {
  const ok = T.startTimer(fresh(), 'a', at(0), uid).activeTimer!
  for (const x of [null, 5, {}, { ...ok, startTime: 'garbage' }, { ...ok, status: 'weird' }, { ...ok, totalPausedSeconds: -4 }, { ...ok, id: '' },
    { ...ok, status: 'paused', pausedAt: null }, { ...ok, status: 'paused', pausedAt: 'nope' }, { ...ok, status: 'paused', pausedAt: new Date(+at(0) - 1000).toISOString() }])
    assert.equal(T.sanitizeTimer(x), null)
})
test('clock moved backwards never yields negative time', () => {
  const t = T.startTimer(fresh(), 'a', at(1000), uid).activeTimer!
  assert.equal(T.elapsedSeconds(t, +at(0)), 0)
  const paused = T.pauseTimer({ ...fresh(), activeTimer: t }, at(0)).activeTimer!
  assert.ok(Date.parse(paused.pausedAt!) >= Date.parse(paused.startTime)); assert.notEqual(T.sanitizeTimer(paused), null)
})

test('live session mirrors the timer in whole minutes and is never stored', () => {
  let d = T.startTimer(fresh(), 'a', at(0), uid)
  assert.equal(T.liveSession(d.activeTimer!, +at(59)), null)
  assert.equal(T.liveSession(d.activeTimer!, +at(125))!.durationMinutes, 2)
  d = T.pauseTimer(d, at(300))
  assert.equal(T.liveSession(d.activeTimer!, +at(9000))!.durationMinutes, 5) // paused: does not grow
  assert.equal(d.sessions.length, 0)
})

// ---------- manual entry ----------
const man = (o: Partial<T.ManualInput> = {}): T.ManualInput => ({ date: '2026-12-09', start: '10:00', end: '11:15', ...o })
test('valid manual session is saved with exact local timestamps and feeds analytics', () => {
  const d = T.createManualSession(fresh(), 'a', man({ notes: '  Refactor  ' }), now, uid)
  const s = d.sessions[0]
  assert.deepEqual([s.durationMinutes, s.durationSeconds, s.source, s.status, s.notes], [75, 4500, 'manual', 'completed', 'Refactor'])
  assert.equal(s.startTime, new Date(2026, 11, 9, 10, 0).toISOString())
  const r = d.routines[0]
  assert.equal(A.getTotalTrackedMinutes(d.sessions, r, { from: null, to: '2026-12-10' }), 75)
  assert.equal(A.getDailyTotal(d.sessions, r, '2026-12-09').minutes, 75)
})
test('invalid manual entries are rejected', () => {
  const bad = (o: Partial<T.ManualInput>, re: RegExp) => assert.throws(() => T.createManualSession(fresh(), 'a', man(o), now, uid), (e: Error) => re.test(e.message))
  bad({ date: '2026-12-11' }, /future/); bad({ date: '' }, /date/); bad({ date: '2026-02-31' }, /valid date/)
  bad({ start: '' }, /start/); bad({ end: '' }, /end time/); bad({ start: '25:00' }, /start/); bad({ end: '9:5' }, /end time/)
  bad({ start: '10:00', end: '10:00' }, /different/)
  bad({ date: '2026-12-10', start: '21:00', end: '22:30' }, /future/)       // ends after "now" (21:48)
  bad({ start: '01:00', end: '18:00' }, /16 hours/)
  bad({ notes: 'x'.repeat(201) }, /notes/)
  assert.throws(() => T.createManualSession(fresh(), 'nope', man(), now, uid), { code: 'no-routine' })
})
test('overnight session: start on the chosen date, end on the next local date', () => {
  const d = T.createManualSession(fresh(), 'a', man({ date: '2026-12-08', start: '23:00', end: '01:30' }), now, uid)
  const s = d.sessions[0]
  assert.equal(s.durationMinutes, 150)
  assert.equal(s.startTime, new Date(2026, 11, 8, 23, 0).toISOString()); assert.equal(s.endTime, new Date(2026, 11, 9, 1, 30).toISOString())
  assert.equal(A.getDailyTotal(d.sessions, d.routines[0], '2026-12-08').minutes, 150) // counted on its start day
})
test('overlap and duplicate protection (same routine only)', () => {
  const d = T.createManualSession(fresh(), 'a', man(), now, uid)
  const tryAdd = (o: Partial<T.ManualInput>, routine = 'a') => T.createManualSession(d, routine, man(o), now, uid)
  assert.throws(() => tryAdd({}), /already exists/)
  assert.throws(() => tryAdd({ start: '10:30', end: '12:00' }), /overlaps/)
  assert.throws(() => tryAdd({ start: '09:00', end: '10:01' }), /overlaps/)
  assert.throws(() => tryAdd({ start: '10:15', end: '10:45' }), /overlaps/)   // fully inside
  assert.equal(tryAdd({ start: '11:15', end: '12:00' }).sessions.length, 2)    // touching edges is fine
  assert.equal(tryAdd({}, 'b').sessions.length, 2)                             // other routine is independent
})
test('manual entry cannot overlap this routine’s running timer', () => {
  const d = T.startTimer(fresh(), 'a', new Date(2026, 11, 10, 20, 0), uid)
  assert.throws(() => T.createManualSession(d, 'a', man({ date: '2026-12-10', start: '19:00', end: '20:30' }), now, uid), /timer/)
  assert.equal(T.createManualSession(d, 'a', man({ date: '2026-12-10', start: '18:00', end: '19:30' }), now, uid).sessions.length, 1)
  assert.equal(T.createManualSession(d, 'b', man({ date: '2026-12-10', start: '19:00', end: '20:30' }), now, uid).sessions.length, 1)
})
test('edit and delete: analytics recalculate', () => {
  let d = T.createManualSession(fresh(), 'a', man(), now, uid)
  const id = d.sessions[0].id, r = d.routines[0], range = { from: null, to: '2026-12-10' }
  d = T.updateManualSession(d, id, man({ end: '12:00' }), now)
  assert.equal(d.sessions.length, 1); assert.equal(d.sessions[0].durationMinutes, 120); assert.equal(d.sessions[0].id, id)
  assert.equal(A.getTotalTrackedMinutes(d.sessions, r, range), 120)
  assert.throws(() => T.updateManualSession(d, id, man({ start: '12:00', end: '11:00' }), now), /./) // invalid edit rejected, original kept
  d = T.deleteSession(d, id)
  assert.equal(d.sessions.length, 0); assert.equal(A.getTotalTrackedMinutes(d.sessions, r, range), 0)
  assert.equal(A.getHardestWorkedDay(d.sessions, r), null)
  assert.throws(() => T.deleteSession(d, id), { code: 'not-found' })
})
test('editing may overlap only itself; timer sessions cannot be edited', () => {
  let d = T.createManualSession(fresh(), 'a', man(), now, uid)
  assert.equal(T.updateManualSession(d, d.sessions[0].id, man({ start: '10:10' }), now).sessions[0].durationMinutes, 65)
  d = T.startTimer(d, 'b', at(0), uid); d = T.stopTimer(d, at(600))
  assert.throws(() => T.updateManualSession(d, d.sessions.find(s => s.source === 'timer')!.id, man(), now), /manual/)
})
test('timer sessions appear in analytics with minutes rounded from seconds', () => {
  let d = T.startTimer(fresh(), 'a', new Date(2026, 11, 10, 8, 0), uid); d = T.stopTimer(d, new Date(2026, 11, 10, 8, 45, 40))
  assert.equal(d.sessions[0].durationMinutes, 46)
  assert.equal(A.getTodayPerformance(d.sessions, d.routines[0], now).invested, 46)
  assert.equal(A.getRecentSessions(d.sessions, 'a')[0].source, 'timer')
})
test('Part 3 records without the new fields still work', () => {
  const old: TrackingSession = { id: 'o', routineId: 'a', startTime: new Date(2026, 11, 9, 8).toISOString(), endTime: new Date(2026, 11, 9, 9).toISOString(), durationMinutes: 60, createdAt: '', status: 'completed' }
  const rs = A.getRecentSessions([old], 'a')
  assert.deepEqual([rs[0].seconds, rs[0].pausedSeconds, rs[0].source], [3600, 0, 'timer'])
  const withOld = { ...fresh(), sessions: [old] }
  assert.throws(() => T.createManualSession(withOld, 'a', man({ start: '08:30', end: '09:30' }), now, uid), /overlaps/) // old records still protect their time
  assert.equal(T.createManualSession(withOld, 'a', man({ start: '09:00', end: '09:30' }), now, uid).sessions.length, 2)
})
