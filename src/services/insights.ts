import type { Routine, TrackingSession } from '../types'
import { prefs } from './preferences.ts'
import * as A from './analytics.ts'

/** Cross-routine analytics, built on analytics.ts. Pure: callers pass routines, sessions and `now`. */
export const RANGES = { '7d': '7 days', '30d': '30 days', '90d': '90 days', '6m': '6 months', '12m': '12 months', all: 'All time' }
export type Range = keyof typeof RANGES
export function boundsFor(id: Range, rs: Routine[], s: TrackingSession[], now: Date) {
  const to = A.toKey(now)
  if (id === 'all') {
    const keys = [...rs.map(r => A.toKey(new Date(r.createdAt))), ...rs.flatMap(r => A.normalizeSessions(s, r.id).map(v => v.day))].sort()
    return { from: keys[0] ?? to, to }
  }
  if (id === '6m' || id === '12m') {
    const d = new Date(now.getFullYear(), now.getMonth() - (id === '6m' ? 6 : 12), now.getDate())
    return { from: A.addDays(A.toKey(d), 1), to }
  }
  return { from: A.addDays(to, 1 - parseInt(id)), to }
}
type Bounds = { from: string; to: string }
/** Archived routines are not judged on or after their archive day. */
const capped = (r: Routine, b: Bounds) => {
  if (!r.isArchived || !r.archivedAt) return b
  const end = A.addDays(A.toKey(new Date(r.archivedAt)), -1)
  return { from: b.from, to: end < b.to ? end : b.to }
}
const done = (s: TrackingSession[], r: Routine) => A.normalizeSessions(s, r.id).filter(v => v.status === 'completed').map(v => ({ ...v, routine: r }))

export function getStreaks(s: TrackingSession[], r: Routine, now: Date) {
  const today = A.toKey(now), all = done(s, r)
  const totals = new Map<string, number>()
  all.forEach(v => totals.set(v.day, (totals.get(v.day) ?? 0) + v.minutes))
  const best = { length: 0, from: '', to: '' }
  let run = 0, start = ''
  const end = capped(r, { from: '', to: today }).to
  for (let k = A.toKey(new Date(r.createdAt)); k <= end; k = A.addDays(k, 1)) {
    if (!A.isScheduled(r, k)) continue
    if (A.achieved(totals.get(k) ?? 0, r.dailyTargetMinutes)) {
      if (!run++) start = k
      if (run > best.length) Object.assign(best, { length: run, from: start, to: k })
    } else if (k !== today) run = 0 // today is still open
  }
  return { current: r.isArchived ? 0 : run, best }
}

export function getReport(rs: Routine[], s: TrackingSession[], b: Bounds, now: Date) {
  const rows = rs.map(r => {
    const c = capped(r, b), eligible = A.getEligibleDays(r, c, now)
    const list = done(s, r).filter(v => v.day >= b.from && v.day <= b.to)
    const completed = A.getCompletedDays(s, r, c, now), missed = A.getMissedDays(s, r, c, now)
    const met = eligible.filter(k => A.achieved(A.getDailyTotal(s, r, k).minutes, r.dailyTargetMinutes)).length
    return { r, list, eligible: eligible.length, met, active: eligible.length - missed, completed, missed,
      minutes: list.reduce((n, v) => n + v.minutes, 0), average: A.getAverageDailyMinutes(s, r, c, now),
      accuracy: A.getAccuracy(s, r, c, now), consistency: A.getConsistency(s, r, c, now), streak: getStreaks(s, r, now) }
  })
  const sessions = rows.flatMap(x => x.list)
  const sum = (f: (x: typeof rows[number]) => number) => rows.reduce((n, x) => n + f(x), 0)
  const days: { key: string; minutes: number; sessions: number }[] = []
  for (let k = b.from; k <= b.to; k = A.addDays(k, 1)) days.push({ key: k, minutes: 0, sessions: 0 })
  const byKey = new Map(days.map(d => [d.key, d]))
  sessions.forEach(v => { const d = byKey.get(v.day)!; d.minutes += v.minutes; d.sessions++ })
  const weeks = new Map<string, { key: string; minutes: number; sessions: number }>()
  days.forEach(d => {
    const key = A.addDays(d.key, -((A.weekdayOf(d.key) - prefs.weekStart + 7) % 7))
    const w = weeks.get(key) ?? { key, minutes: 0, sessions: 0 }
    w.minutes += d.minutes; w.sessions += d.sessions; weeks.set(key, w)
  })
  const total = sum(x => x.minutes), eligible = sum(x => x.eligible)
  const pooled = (n: number) => eligible >= A.MIN_ELIGIBLE_DAYS ? Math.floor(n * 100 / eligible) : null
  return { rows, days, weeks: [...weeks.values()], total, sessions: sessions.length,
    average: days.length ? Math.round(total / days.length) : 0,
    completed: sum(x => x.completed), missed: sum(x => x.missed),
    consistency: pooled(sum(x => x.active)), accuracy: pooled(sum(x => x.met)) }
}

export function getInsights(rs: Routine[], s: TrackingSession[], b: Bounds, now: Date) {
  const rep = getReport(rs, s, b, now), active = rep.days.filter(d => d.minutes)
  if (active.length < 3) return ['Track time on at least 3 days to see insights.']
  const top = (f: (key: string) => string) => {
    const m = new Map<string, number>()
    active.forEach(d => m.set(f(d.key), (m.get(f(d.key)) ?? 0) + d.minutes))
    return [...m].sort((a, c) => c[1] - a[1])[0][0]
  }
  const name = (key: string, o: Intl.DateTimeFormatOptions) => A.fromKey(key).toLocaleDateString('en-GB', o)
  const out = [`You invested the most time on ${top(k => name(k, { weekday: 'long' }))}s.`,
    `Your most productive month was ${top(k => name(k, { month: 'long', year: 'numeric' }))}.`]
  const lead = [...rep.rows].sort((a, c) => c.minutes - a.minutes)[0]
  out.push(`${lead.r.name} received the most tracked time.`)
  const weak = rep.rows.filter(x => !x.r.isArchived && x.accuracy !== null && x.accuracy < 50).sort((a, c) => a.accuracy! - c.accuracy!)[0]
  if (weak) out.push(`Suggestion: give ${weak.r.name} more attention. It met its target on ${weak.accuracy}% of scheduled days.`)
  // Compare only when the previous period is fully covered by routine history.
  const prev = { from: A.addDays(b.from, -rep.days.length), to: A.addDays(b.from, -1) }
  if (rep.consistency !== null && rs.some(r => A.toKey(new Date(r.createdAt)) <= prev.from)) {
    const before = getReport(rs, s, prev, now).consistency
    if (before !== null) {
      const diff = rep.consistency - before
      out.push(diff ? `Consistency ${diff > 0 ? 'rose' : 'fell'} by ${Math.abs(diff)} points compared with the previous period.` : 'Consistency matched the previous period.')
    }
  }
  return out
}
