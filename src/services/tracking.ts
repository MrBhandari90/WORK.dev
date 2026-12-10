import { mutate } from './routines'
import { load } from './storage'
import { setSessionService, type SessionService } from './sessions'
import * as core from './timer'
import type { ActiveTimer, AppData, TrackingSession } from '../types'

/**
 * Persistent tracking service (Part 4). Every state change is one atomic write through the existing
 * serialized mutate() queue, so rapid taps cannot interleave and the timer is saved the instant it changes.
 * Rules live in timer.ts (pure and tested); this file only persists them and notifies listeners.
 * Importing this module installs it as the app's SessionService.
 */
const listeners = new Set<() => void>()
export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const notify = () => listeners.forEach(l => l())
const run = async (change: (d: AppData, now: Date) => AppData) => {
  const d = await mutate(x => change(x, new Date()))
  notify()
  return d
}

export const startTimer = (routineId: string) => run((d, now) => core.startTimer(d, routineId, now))
export const pauseTimer = () => run((d, now) => core.pauseTimer(d, now))
export const resumeTimer = () => run((d, now) => core.resumeTimer(d, now))
export const stopTimer = () => run((d, now) => core.stopTimer(d, now))
export const discardTimer = () => run(d => core.discardTimer(d))

export const getActiveTimer = async (): Promise<ActiveTimer | null> => (await load()).activeTimer
export const getElapsedSeconds = (t: ActiveTimer | null, nowMs = Date.now()) => t ? core.elapsedSeconds(t, nowMs) : 0

export const createManualSession = (routineId: string, input: core.ManualInput) => run((d, now) => core.createManualSession(d, routineId, input, now))
export const updateManualSession = (id: string, input: core.ManualInput) => run((d, now) => core.updateManualSession(d, id, input, now))
export const deleteSession = (id: string) => run(d => core.deleteSession(d, id))
export const getSessionsByRoutine = async (routineId: string): Promise<TrackingSession[]> => (await load()).sessions.filter(s => s.routineId === routineId)

const service: SessionService = {
  getSessions: getSessionsByRoutine,
  removeForRoutine: async id => { await run(d => ({ ...d, sessions: d.sessions.filter(s => s.routineId !== id), activeTimer: d.activeTimer?.routineId === id ? null : d.activeTimer })) },
  subscribe,
}
setSessionService(service)
