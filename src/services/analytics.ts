import type { Routine, TrackingSession } from '../types'

/**
 * Routine analytics. Pure functions: no storage, no React, no clock (callers pass `now`).
 * Metric definitions are documented in docs/ANALYTICS.md. Summary:
 *
 * - A "valid" session belongs to the routine, has status completed, parseable ISO timestamps with
 *   end >= start, and a positive INTEGER durationMinutes. Duplicates (same id, or same routine +
 *   start + end) are counted once. Cancelled sessions are listed in Recent Activity but never counted.
 * - A session belongs to the LOCAL calendar day of its start time (a session that crosses
 *   midnight is not split). Days are 'YYYY-MM-DD' local keys; day arithmetic uses calendar
 *   dates, never millisecond offsets, so DST changes cannot shift a day.
 * - Eligible day = scheduled weekday, on/after the routine creation day, in range, and CLOSED
 *   (up to yesterday). Today is still in progress, so it is never judged as missed or short.
 *   Today's time still counts in totals, completed days and the contribution graph.
 * - Targets are compared in whole minutes. Zero/invalid targets: any tracked time achieves it.
 */

/** Ratio statistics (accuracy, consistency, average) need at least this many eligible days. */
export const MIN_ELIGIBLE_DAYS = 3
/** Inclusive local-day bounds; `from: null` means from the beginning of the routine's history. */
export type DateRange = { from: string | null; to: string }
export type RangeId = '7d' | '30d' | '90d' | '1y' | 'all'
export type Level = 0 | 1 | 2 | 3 | 4 | 5

const pad = (n: number) => String(n).padStart(2, '0')
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const fromKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (k: string, n: number) => { const d = fromKey(k); d.setDate(d.getDate() + n); return toKey(d) }
export const weekdayOf = (k: string) => fromKey(k).getDay()
function* eachDay(from: string, to: string) {
  const d = fromKey(from)
  for (let k = toKey(d); k <= to; d.setDate(d.getDate() + 1), k = toKey(d)) yield k
}

const RANGE_DAYS: Record<Exclude<RangeId, 'all'>, number> = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 }
export const rangeFor = (id: RangeId, now: Date): DateRange => {
  const to = toKey(now)
  return { from: id === 'all' ? null : addDays(to, 1 - RANGE_DAYS[id]), to }
}
const creationKey = (r: Routine, now: Date) => { const d = new Date(r.createdAt); return isNaN(+d) ? toKey(now) : toKey(d) }
export const isScheduled = (r: Routine, key: string) => r.schedule.days.includes(weekdayOf(key))
const inRange = (day: string, range: DateRange) => (!range.from || day >= range.from) && day <= range.to
/** Whole-minute comparison. */
export const achieved = (minutes: number, target: number) => target > 0 ? minutes >= target : minutes > 0
/** Integer percent. Never rounds up to 100 unless the target is really met. */
const ratio = (part: number, whole: number) => {
  const p = Math.round(part * 100 / whole)
  return part < whole ? Math.min(99, p) : p
}
export const percentOfTarget = (minutes: number, target: number) => target > 0 ? Math.round(minutes * 100 / target) : minutes > 0 ? 100 : 0

// ---------- sessions ----------
export interface ValidSession {
  id: string; start: Date; end: Date; day: string; minutes: number; status: TrackingSession['status']
  seconds: number; pausedSeconds: number; source: 'timer' | 'manual'; notes?: string
}

/** Keeps only this routine's well-formed, de-duplicated sessions (completed and cancelled). */
export function normalizeSessions(sessions: readonly TrackingSession[], routineId: string): ValidSession[] {
  const ids = new Set<string>(), spans = new Set<string>(), out: ValidSession[] = []
  for (const s of sessions) {
    if (!s || s.routineId !== routineId || (s.status !== 'completed' && s.status !== 'cancelled')) continue
    if (typeof s.startTime !== 'string' || typeof s.endTime !== 'string') continue
    const start = new Date(s.startTime), end = new Date(s.endTime)
    if (isNaN(+start) || isNaN(+end) || end < start) continue
    if (!Number.isInteger(s.durationMinutes) || s.durationMinutes < 1) continue
    const span = `${+start}|${+end}`
    if (ids.has(s.id) || spans.has(span)) continue
    ids.add(s.id); spans.add(span)
    const seconds = Number.isInteger(s.durationSeconds) && s.durationSeconds! >= 0 ? s.durationSeconds! : s.durationMinutes * 60
    out.push({ id: s.id, start, end, day: toKey(start), minutes: s.durationMinutes, status: s.status, seconds,
      pausedSeconds: Number.isInteger(s.totalPausedSeconds) && s.totalPausedSeconds! > 0 ? s.totalPausedSeconds! : 0, source: s.source === 'manual' ? 'manual' : 'timer', notes: s.notes })
  }
  return out
}
const counted = (s: readonly TrackingSession[], routineId: string) => normalizeSessions(s, routineId).filter(x => x.status === 'completed')

export interface DayTotal { key: string; minutes: number; sessions: number }
function dayMap(s: readonly TrackingSession[], routineId: string, range?: DateRange) {
  const map = new Map<string, DayTotal>()
  for (const v of counted(s, routineId)) {
    if (range && !inRange(v.day, range)) continue
    const t = map.get(v.day) ?? { key: v.day, minutes: 0, sessions: 0 }
    t.minutes += v.minutes; t.sessions++; map.set(v.day, t)
  }
  return map
}

// ---------- required service functions ----------
export function getDailyTotal(s: readonly TrackingSession[], routine: Routine, key: string): DayTotal {
  return dayMap(s, routine.id, { from: key, to: key }).get(key) ?? { key, minutes: 0, sessions: 0 }
}

/** 0 none · 1 <25% · 2 25–49% · 3 50–74% · 4 75–99% · 5 ≥100% of the daily target. */
export function levelFor(minutes: number, target: number): Level {
  if (minutes <= 0) return 0
  if (target <= 0 || minutes >= target) return 5
  if (minutes * 4 < target) return 1
  if (minutes * 2 < target) return 2
  if (minutes * 4 < target * 3) return 3
  return 4
}

export interface ContributionDay extends DayTotal { level: Level; scheduled: boolean; beforeCreation: boolean }
/** One entry per local day from range.from (or creation) to min(range.to, today). Future days are never returned. */
export function getContributionLevels(s: readonly TrackingSession[], routine: Routine, range: DateRange, now: Date): ContributionDay[] {
  const created = creationKey(routine, now), today = toKey(now)
  const from = range.from ?? created, to = range.to < today ? range.to : today
  const totals = dayMap(s, routine.id, { from, to })
  return [...eachDay(from, to)].map(key => {
    const t = totals.get(key) ?? { key, minutes: 0, sessions: 0 }
    return { ...t, level: levelFor(t.minutes, routine.dailyTargetMinutes), scheduled: isScheduled(routine, key), beforeCreation: key < created }
  })
}

/** Scheduled, closed (≤ yesterday) days on/after creation within the range. */
export function getEligibleDays(routine: Routine, range: DateRange, now: Date): string[] {
  const created = creationKey(routine, now), yesterday = addDays(toKey(now), -1)
  const from = range.from && range.from > created ? range.from : created
  const to = range.to < yesterday ? range.to : yesterday
  return [...eachDay(from, to)].filter(k => isScheduled(routine, k))
}

function eligibleStats(s: readonly TrackingSession[], routine: Routine, range: DateRange, now: Date) {
  const days = getEligibleDays(routine, range, now), totals = dayMap(s, routine.id, range)
  return { days, totals }
}

/** Scheduled days with target achieved ÷ eligible days. null when fewer than MIN_ELIGIBLE_DAYS. */
export function getAccuracy(s: readonly TrackingSession[], routine: Routine, range: DateRange, now: Date): number | null {
  const { days, totals } = eligibleStats(s, routine, range, now)
  if (days.length < MIN_ELIGIBLE_DAYS) return null
  return ratio(days.filter(k => achieved(totals.get(k)?.minutes ?? 0, routine.dailyTargetMinutes)).length, days.length)
}
/** Scheduled days with ≥1 valid session ÷ eligible days. null when fewer than MIN_ELIGIBLE_DAYS. */
export function getConsistency(s: readonly TrackingSession[], routine: Routine, range: DateRange, now: Date): number | null {
  const { days, totals } = eligibleStats(s, routine, range, now)
  if (days.length < MIN_ELIGIBLE_DAYS) return null
  return ratio(days.filter(k => (totals.get(k)?.sessions ?? 0) > 0).length, days.length)
}
/** Scheduled days (today included) on which the target was achieved. */
export function getCompletedDays(s: readonly TrackingSession[], routine: Routine, range: DateRange, now: Date): number {
  const created = creationKey(routine, now), today = toKey(now)
  const from = range.from && range.from > created ? range.from : created, to = range.to < today ? range.to : today
  const totals = dayMap(s, routine.id, range)
  return [...eachDay(from, to)].filter(k => isScheduled(routine, k) && achieved(totals.get(k)?.minutes ?? 0, routine.dailyTargetMinutes)).length
}
/** Eligible days with no activity. A partial day is active, not missed. */
export function getMissedDays(s: readonly TrackingSession[], routine: Routine, range: DateRange, now: Date): number {
  const { days, totals } = eligibleStats(s, routine, range, now)
  return days.filter(k => !(totals.get(k)?.sessions)).length
}
/** All valid tracked minutes in range (scheduled or not). */
export function getTotalTrackedMinutes(s: readonly TrackingSession[], routine: Routine, range: DateRange): number {
  let n = 0; for (const t of dayMap(s, routine.id, range).values()) n += t.minutes; return n
}
export function getTotalSessions(s: readonly TrackingSession[], routine: Routine, range: DateRange): number {
  let n = 0; for (const t of dayMap(s, routine.id, range).values()) n += t.sessions; return n
}
/** Minutes tracked on eligible days ÷ eligible days (whole minutes). null when insufficient data. */
export function getAverageDailyMinutes(s: readonly TrackingSession[], routine: Routine, range: DateRange, now: Date): number | null {
  const { days, totals } = eligibleStats(s, routine, range, now)
  if (days.length < MIN_ELIGIBLE_DAYS) return null
  return Math.round(days.reduce((n, k) => n + (totals.get(k)?.minutes ?? 0), 0) / days.length)
}

export interface HardestDay extends DayTotal { percentOfTarget: number }
/**
 * Day with the most tracked minutes. TIE-BREAK: the EARLIEST date wins (the record is set by
 * whoever reached it first; later equal days do not replace it), so the result is deterministic.
 */
export function getHardestWorkedDay(s: readonly TrackingSession[], routine: Routine, range: DateRange = { from: null, to: '9999-12-31' }): HardestDay | null {
  let best: DayTotal | null = null
  for (const t of dayMap(s, routine.id, range).values())
    if (!best || t.minutes > best.minutes || (t.minutes === best.minutes && t.key < best.key)) best = t
  return best && { ...best, percentOfTarget: percentOfTarget(best.minutes, routine.dailyTargetMinutes) }
}

/** Newest first (ties by id). Includes cancelled sessions so their status can be shown. */
export function getRecentSessions(s: readonly TrackingSession[], routineId: string, limit = Infinity): ValidSession[] {
  return normalizeSessions(s, routineId).sort((a, b) => +b.start - +a.start || (a.id < b.id ? 1 : -1)).slice(0, limit)
}

// ---------- screen-level helpers ----------
export interface TodayPerformance { invested: number; target: number; remaining: number; percent: number; extra: number; exceeded: boolean; scheduledToday: boolean }
export function getTodayPerformance(s: readonly TrackingSession[], routine: Routine, now: Date): TodayPerformance {
  const key = toKey(now), invested = getDailyTotal(s, routine, key).minutes, target = routine.dailyTargetMinutes
  const done = achieved(invested, target)
  return { invested, target, remaining: Math.max(0, target - invested), percent: done ? 100 : ratio(invested, target), extra: done && target > 0 ? invested - target : 0, exceeded: done && invested > target, scheduledToday: isScheduled(routine, key) }
}

export interface DayDescription { percent: number; scheduled: boolean; status: string }
export function describeDay(routine: Routine, total: DayTotal, now: Date): DayDescription {
  const key = total.key, today = toKey(now), scheduled = isScheduled(routine, key)
  const percent = percentOfTarget(total.minutes, routine.dailyTargetMinutes)
  let status: string
  if (key < creationKey(routine, now)) status = 'Before this routine was created.'
  else if (!scheduled) status = total.minutes ? 'Unscheduled day. Bonus activity.' : 'Unscheduled day.'
  else if (achieved(total.minutes, routine.dailyTargetMinutes)) status = 'Target achieved.'
  else if (total.minutes) status = key === today ? 'In progress.' : 'Partially completed.'
  else status = key === today ? 'Not started yet.' : 'Missed.'
  return { percent, scheduled, status }
}

export interface RoutineStats {
  accuracy: number | null; consistency: number | null; completedDays: number; missedDays: number
  totalMinutes: number; totalSessions: number; averageDailyMinutes: number | null; eligibleDays: number
}
export function getStats(s: readonly TrackingSession[], routine: Routine, range: DateRange, now: Date): RoutineStats {
  return {
    accuracy: getAccuracy(s, routine, range, now), consistency: getConsistency(s, routine, range, now),
    completedDays: getCompletedDays(s, routine, range, now), missedDays: getMissedDays(s, routine, range, now),
    totalMinutes: getTotalTrackedMinutes(s, routine, range), totalSessions: getTotalSessions(s, routine, range),
    averageDailyMinutes: getAverageDailyMinutes(s, routine, range, now), eligibleDays: getEligibleDays(routine, range, now).length,
  }
}
