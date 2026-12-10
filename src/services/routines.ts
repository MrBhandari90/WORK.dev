import { load, save, MAX_ROUTINES } from './storage'
import { sessionService } from './sessions'
import type { AppData, Routine, RoutineInput } from '../types'

export const MAX_TARGET = 16 * 60
export const PRESET_DAYS = { daily: [0, 1, 2, 3, 4, 5, 6], weekdays: [1, 2, 3, 4, 5], weekends: [0, 6] }
export const LIMIT_MESSAGE = 'WORK.dev currently supports up to 20 active routines. Archive or remove an existing routine to create another.'
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const active = (d: AppData) => d.routines.filter(r => !r.isArchived)

export function validate(i: RoutineInput, all: Routine[], id?: string) {
  const e: Partial<Record<'name' | 'description' | 'target' | 'schedule' | 'reminder', string>> = {}
  const name = i.name.trim()
  if (!name) e.name = 'Enter a routine name.'
  else if (name.length > 40) e.name = 'Use 40 characters or fewer.'
  else if (all.some(r => !r.isArchived && r.id !== id && same(r.name, name))) e.name = 'You already have an active routine with this name.'
  if (i.description.length > 200) e.description = 'Use 200 characters or fewer.'
  const t = i.dailyTargetMinutes
  if (!Number.isInteger(t) || t < 1 || t > MAX_TARGET) e.target = 'Set a target from 1 minute to 16 hours.'
  if (i.schedule.type === 'custom' && !i.schedule.days.length) e.schedule = 'Select at least one day.'
  if (i.reminder.enabled && !/^([01]\d|2[0-3]):[0-5]\d$/.test(i.reminder.time ?? '')) e.reminder = 'Choose a reminder time.'
  return e
}
function clean(i: RoutineInput, all: Routine[], id?: string): RoutineInput {
  const error = Object.values(validate(i, all, id))[0]
  if (error) throw new Error(error)
  const { type } = i.schedule
  return {
    name: i.name.trim(), icon: i.icon, description: i.description.trim(), dailyTargetMinutes: i.dailyTargetMinutes, accentColor: i.accentColor,
    schedule: { type, days: type === 'custom' ? [...new Set(i.schedule.days)].sort() : PRESET_DAYS[type] },
    reminder: { enabled: i.reminder.enabled, time: i.reminder.time },
  }
}
// Writes run one at a time, so a double tap cannot overwrite or duplicate a record.
let queue: Promise<unknown> = Promise.resolve()
export function mutate(change: (d: AppData) => AppData): Promise<AppData> {
  const run = queue.then(async () => { const next = change(await load()); await save(next); return next })
  queue = run.catch(() => {})
  return run
}
const patch = (id: string, change: (r: Routine, d: AppData) => Partial<Routine>) => mutate(d => {
  const r = d.routines.find(x => x.id === id)
  if (!r) throw new Error('Routine not found.')
  const next = { ...r, ...change(r, d), updatedAt: new Date().toISOString() }
  return { ...d, routines: d.routines.map(x => x.id === id ? next : x) }
})

export const getAllRoutines = async () => (await load()).routines
export const getActiveRoutines = async () => active(await load())
export const getRoutineById = async (id: string) => (await load()).routines.find(r => r.id === id)
export const createRoutine = (i: RoutineInput) => mutate(d => {
  if (active(d).length >= MAX_ROUTINES) throw new Error(LIMIT_MESSAGE)
  const now = new Date().toISOString()
  // History lives in d.logs keyed by routine id; a new id starts with none.
  return { ...d, routines: [...d.routines, { ...clean(i, d.routines), id: crypto.randomUUID(), createdAt: now, updatedAt: now, isArchived: false, archivedAt: null }] }
})
export const updateRoutine = (id: string, i: RoutineInput) => patch(id, (_, d) => clean(i, d.routines, id))
export const archiveRoutine = (id: string) => patch(id, (r, d) => {
  if (d.activeTimer?.routineId === id) throw new Error('Stop or discard the running timer before archiving this routine.')
  return { isArchived: true, archivedAt: r.archivedAt ?? new Date().toISOString() }
})
export const restoreRoutine = (id: string) => patch(id, (r, d) => {
  if (!r.isArchived) return {}
  if (active(d).length >= MAX_ROUTINES) throw new Error(LIMIT_MESSAGE)
  if (active(d).some(x => same(x.name, r.name))) throw new Error('An active routine already uses this name. Rename it first.')
  return { isArchived: false, archivedAt: null }
})
export const deleteRoutine = (id: string) => mutate(d => ({ ...d, routines: d.routines.filter(r => r.id !== id), logs: d.logs.filter(l => l.routineId !== id),
  sessions: d.sessions.filter(x => x.routineId !== id), activeTimer: d.activeTimer?.routineId === id ? null : d.activeTimer }))
  // Tracking sessions live in their own service; remove them too so no history is orphaned.
  .then(async d => { await sessionService.removeForRoutine(id).catch(e => console.warn('Could not remove sessions', e)); return d })
