import type { AppData, Routine, TrackingSession } from '../types'

export const APP_VERSION = '1.0.0'
export interface Backup { app: 'WORK.dev'; schemaVersion: 1; appVersion: string; exportedAt: string; preferences: Record<string, unknown>; routines: Routine[]; sessions: TrackingSession[] }
const date = (v: unknown) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) && !isNaN(Date.parse(v))
const id = (v: unknown) => typeof v === 'string' && v.length > 0
const validRoutine = (r: any) => !!r && id(r.id) && id(r.name) && typeof r.icon === 'string' && typeof r.description === 'string'
  && Number.isInteger(r.dailyTargetMinutes) && r.dailyTargetMinutes >= 0 && Array.isArray(r.schedule?.days) && r.schedule.days.every((d: unknown) => [0, 1, 2, 3, 4, 5, 6].includes(d as number))
  && ['daily', 'weekdays', 'weekends', 'custom'].includes(r.schedule.type) && typeof r.reminder?.enabled === 'boolean'
  && /^#[0-9a-f]{6}$/i.test(r.accentColor) && date(r.createdAt) && typeof r.isArchived === 'boolean'
export const validSession = (s: any) => !!s && id(s.id) && id(s.routineId) && date(s.startTime) && date(s.endTime) && Date.parse(s.endTime) >= Date.parse(s.startTime)
  && Number.isInteger(s.durationMinutes) && s.durationMinutes > 0 && ['completed', 'cancelled'].includes(s.status)
  && [s.durationSeconds, s.totalPausedSeconds].every(n => n === undefined || (Number.isInteger(n) && n >= 0))
const unique = (list: { id: string }[]) => new Set(list.map(x => x.id)).size === list.length
const check = (ok: unknown, message: string) => { if (!ok) throw new Error(message) }

/** Throws a readable error; nothing is written until the whole file passes. */
export function validateBackup(text: string): Backup {
  let b: any
  try { b = JSON.parse(text) } catch { throw new Error('This file is not valid JSON. Choose a WORK.dev backup file.') }
  check(b?.app === 'WORK.dev', 'This is not a WORK.dev backup.')
  check(b.schemaVersion === 1, 'Unsupported backup version. Update WORK.dev and try again.')
  check(Array.isArray(b.routines) && Array.isArray(b.sessions), 'The backup is missing routines or sessions.')
  check(b.routines.every(validRoutine), 'The backup has a malformed routine.')
  check(b.sessions.every(validSession), 'The backup has a session with invalid data, time or duration.')
  check(unique(b.routines) && unique(b.sessions), 'The backup has duplicate IDs.')
  const ids = new Set(b.routines.map((r: Routine) => r.id))
  check(b.sessions.every((s: TrackingSession) => ids.has(s.routineId)), 'A session refers to a routine that is not in the backup.')
  return b
}
/** Active timers are never exported. Unreadable sessions are left out and counted. */
export function exportAllData(d: AppData, now = new Date()) {
  const ids = new Set(d.routines.map(r => r.id))
  const sessions = d.sessions.filter(s => validSession(s) && ids.has(s.routineId))
  const json = JSON.stringify({ app: 'WORK.dev', schemaVersion: 1, appVersion: APP_VERSION, exportedAt: now.toISOString(), preferences: d.preferences, routines: d.routines, sessions }, null, 2)
  validateBackup(json)
  return { json, skipped: d.sessions.length - sessions.length }
}
const limit = (d: AppData) => { check(d.routines.filter(r => !r.isArchived).length <= 20, 'This would exceed 20 active routines. Archive some first.'); return d }
/** Conflict rule: a record already on this device wins over one with the same ID. */
export function mergeBackup(d: AppData, b: Backup): AppData {
  const add = <T extends { id: string }>(mine: T[], theirs: T[]) => { const have = new Set(mine.map(x => x.id)); return [...mine, ...theirs.filter(x => !have.has(x.id))] }
  return limit({ ...d, routines: add(d.routines, b.routines), sessions: add(d.sessions, b.sessions) })
}
export function replaceAllData(d: AppData, b: Backup): AppData {
  check(!d.activeTimer, 'Stop or discard the running timer before replacing data.')
  return limit({ ...d, preferences: b.preferences ?? {}, routines: b.routines, sessions: b.sessions, logs: [], activeTimer: null })
}
