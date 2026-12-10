import { Preferences } from '@capacitor/preferences'
import type { AppData, Routine, TrackingSession } from '../types'
import { sanitizeTimer } from './timer'
const KEY = 'workdev'
export const MAX_ROUTINES = 20
export const emptyData: AppData = { version: 1, onboarded: false, preferences: {}, routines: [], logs: [], sessions: [], activeTimer: null }
export async function load(): Promise<AppData> {
  const { value } = await Preferences.get({ key: KEY })
  if (!value) return emptyData
  try {
    const d = JSON.parse(value)
    const out: AppData = { ...emptyData, ...d, routines: readRoutines(d.routines), logs: Array.isArray(d.logs) ? d.logs : [], sessions: readSessions(d.sessions), activeTimer: sanitizeTimer(d.activeTimer) }
    // Keep a copy of the raw value if any record had to be dropped.
    // An unreadable active timer is dropped, never turned into a fake session; the raw value is kept.
    if (d.activeTimer != null && !out.activeTimer) await Preferences.set({ key: KEY + '.corrupt-timer', value: JSON.stringify(d.activeTimer) })
    if (d.routines != null && out.routines.length !== d.routines.length) await Preferences.set({ key: KEY + '.corrupt', value })
    return out
  } catch {
    await Preferences.set({ key: KEY + '.corrupt', value })
    return emptyData
  }
}
export const save = (d: AppData) => Preferences.set({ key: KEY, value: JSON.stringify(d) })
export const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

/** Drops unusable or duplicate records and upgrades the Part 1 shape. */
function readRoutines(list: unknown): Routine[] {
  if (!Array.isArray(list)) return []
  const seen = new Set<string>()
  return list.flatMap((r): Routine[] => {
    if (!r || typeof r.id !== 'string' || typeof r.name !== 'string' || seen.has(r.id)) return []
    seen.add(r.id)
    const days: number[] = (r.schedule?.days ?? r.scheduledDays ?? [0, 1, 2, 3, 4, 5, 6]).filter((n: unknown) => typeof n === 'number' && n >= 0 && n <= 6)
    const at = r.createdAt ?? new Date().toISOString()
    return [{ id: r.id, name: r.name, icon: r.icon ?? 'Target', description: r.description ?? '',
      dailyTargetMinutes: r.dailyTargetMinutes ?? r.targetMin ?? 60,
      schedule: { type: r.schedule?.type ?? 'custom', days },
      reminder: { enabled: !!r.reminder?.enabled, time: r.reminder?.time ?? null },
      accentColor: r.accentColor ?? '#2563EB', createdAt: at, updatedAt: r.updatedAt ?? at,
      isArchived: !!(r.isArchived ?? r.archived), archivedAt: r.archivedAt ?? null }]
  })
}

/** Keeps records that at least have ids; analytics ignores malformed ones, nothing is rewritten here. */
function readSessions(list: unknown): TrackingSession[] {
  return Array.isArray(list) ? list.filter((s): s is TrackingSession => !!s && typeof s.id === 'string' && typeof s.routineId === 'string') : []
}
