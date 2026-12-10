/** Pure notification planning. See quiet-hours and once-only rules below. */
import type { AppData } from '../types'
import * as A from './analytics.ts'
import { getStreaks } from './insights.ts'

export interface NotifyPrefs { on: boolean; routines: boolean; daily: boolean; evening: boolean; goals: boolean; streaks: boolean; names: boolean; quiet: boolean; dailyAt: string; eveningAt: string; quietFrom: string; quietTo: string }
export const notifyPrefs = (d: AppData): NotifyPrefs => ({ on: false, routines: true, daily: false, evening: false, goals: true, streaks: true, names: true, quiet: false, dailyAt: '09:00', eveningAt: '20:00', quietFrom: '22:00', quietTo: '07:00', ...(d.preferences.notify as Partial<NotifyPrefs> | undefined) })
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
/** Start inclusive, end exclusive; may cross midnight. Anything due inside is skipped, never queued. */
export function isQuiet(p: NotifyPrefs, at: Date) {
  const now = at.getHours() * 60 + at.getMinutes(), a = mins(p.quietFrom), b = mins(p.quietTo)
  return p.quiet && (a <= b ? now >= a && now < b : now >= a || now < b)
}
export interface Note { key: string; title: string; body: string; channel: 'reminders' | 'daily' | 'achievements'; extra: { routineId?: string; open?: 'summary' }; at?: Date }
const active = (d: AppData) => d.routines.filter(r => !r.isArchived)

export function planScheduled(d: AppData, now: Date, days = 14): Note[] {
  const p = notifyPrefs(d), out: Note[] = []
  if (!p.on) return out
  for (let i = 0; i < days; i++) {
    const key = A.addDays(A.toKey(now), i)
    const at = (time: string) => { const x = A.fromKey(key); x.setHours(0, mins(time)); return x }
    const add = (n: Note) => { if (n.at! > now && !isQuiet(p, n.at!)) out.push(n) }
    if (p.routines) for (const r of active(d)) {
      if (!r.reminder.enabled || !r.reminder.time || !A.isScheduled(r, key)) continue
      if (!i && A.achieved(A.getDailyTotal(d.sessions, r, key).minutes, r.dailyTargetMinutes)) continue
      add({ key: `r:${r.id}:${key}`, title: p.names ? `Time for ${r.name}` : 'Routine reminder', body: 'Your daily target is waiting. Take a small step today.', channel: 'reminders', extra: { routineId: r.id }, at: at(r.reminder.time) })
    }
    if (p.daily) add({ key: 'd:' + key, title: 'Make time for your goals', body: 'Your routines are ready whenever you are.', channel: 'daily', extra: {}, at: at(p.dailyAt) })
    if (p.evening) {
      // Text is fixed when scheduled: real totals for today (replanned on every change), neutral for later days.
      const totals = i ? [] : d.routines.map(r => A.getDailyTotal(d.sessions, r, key).minutes).filter(Boolean)
      const m = totals.reduce((a, b) => a + b, 0)
      const body = i ? 'Open WORK.dev to see your day.' : m ? `You invested ${Math.floor(m / 60)}h ${m % 60}m across ${totals.length} routine${totals.length > 1 ? 's' : ''} today.` : "Your day isn't over yet. Take a small step toward your goals."
      add({ key: 'e:' + key, title: 'Your day on WORK.dev', body, channel: 'daily', extra: { open: 'summary' }, at: at(p.eveningAt) })
    }
  }
  return out
}
/** Goals and streaks reached today. Each key is used once, even if sessions are later edited. */
export function planEarned(d: AppData, now: Date): (Note & { enabled: boolean })[] {
  const p = notifyPrefs(d), key = A.toKey(now), quiet = isQuiet(p, now)
  return active(d).flatMap(r => {
    if (!A.isScheduled(r, key) || r.dailyTargetMinutes <= 0 || A.getDailyTotal(d.sessions, r, key).minutes < r.dailyTargetMinutes) return []
    const name = p.names ? r.name : 'routine', extra = { routineId: r.id }
    const list = [{ key: `g:${r.id}:${key}`, title: 'Daily target achieved!', body: `You completed your ${name} goal today.`, channel: 'achievements' as const, extra, enabled: p.on && p.goals && !quiet }]
    const n = getStreaks(d.sessions, r, now).current
    if ([3, 7, 14, 30, 100].includes(n)) list.push({ key: `s:${r.id}:${n}`, title: "You're building consistency!", body: `${n} scheduled days in a row completed for ${name}.`, channel: 'achievements', extra, enabled: p.on && p.streaks && !quiet })
    return list
  })
}
