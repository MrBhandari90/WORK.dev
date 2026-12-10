import type { ActiveTimer, Routine, TrackingSession } from '../types'

/**
 * Timer and manual-entry rules. PURE: no storage, no React, no clock (callers pass `now`).
 * tracking.ts runs these inside the single serialized write queue, so each call is one atomic transition.
 *
 * Elapsed time is derived from stored timestamps, never counted:
 *   elapsed = (end - startTime) - totalPausedSeconds,  end = pausedAt (paused) or now (running)
 * so it stays correct while Android suspends or kills the app. Wall-clock caveat: it uses the device
 * clock. Moving the clock backwards clamps elapsed at 0 (never negative); moving it forwards or
 * backwards while running makes the session longer or shorter than real time. Sessions are checked
 * against the limits below, so an absurd jump cannot be saved silently.
 */
export const MIN_SAVE_SECONDS = 60
export const MAX_SESSION_SECONDS = 16 * 3600
export const MAX_NOTES = 200

export type TrackState = { routines: Routine[]; sessions: TrackingSession[]; activeTimer: ActiveTimer | null }
export type TrackingErrorCode = 'active-timer' | 'no-timer' | 'no-routine' | 'too-short' | 'too-long' | 'invalid' | 'conflict' | 'not-found'
export class TrackingError extends Error {
  code: TrackingErrorCode; routineId?: string
  constructor(message: string, code: TrackingErrorCode, routineId?: string) { super(message); this.code = code; this.routineId = routineId }
}
const uuid = () => crypto.randomUUID()

// ---------- timer ----------
export function elapsedSeconds(t: ActiveTimer, nowMs: number): number {
  const start = Date.parse(t.startTime)
  const end = t.status === 'paused' ? Date.parse(t.pausedAt ?? '') : nowMs
  if (isNaN(start) || isNaN(end)) return 0
  return Math.max(0, Math.floor((end - start) / 1000) - Math.max(0, t.totalPausedSeconds || 0))
}

/** Validates a persisted timer. Anything unreadable returns null (the caller keeps a raw copy; no session is invented). */
export function sanitizeTimer(raw: unknown): ActiveTimer | null {
  const t = raw as Partial<ActiveTimer> | null
  if (!t || typeof t !== 'object') return null
  if (typeof t.id !== 'string' || !t.id || typeof t.routineId !== 'string' || !t.routineId) return null
  if (t.status !== 'running' && t.status !== 'paused') return null
  if (typeof t.startTime !== 'string') return null
  const start = Date.parse(t.startTime)
  const paused = Number(t.totalPausedSeconds ?? 0)
  if (isNaN(start) || !Number.isFinite(paused) || paused < 0) return null
  let pausedAt: string | null = null
  if (t.status === 'paused') {
    const p = typeof t.pausedAt === 'string' ? Date.parse(t.pausedAt) : NaN
    if (isNaN(p) || p < start) return null
    pausedAt = t.pausedAt as string
  }
  return { id: t.id, routineId: t.routineId, startTime: t.startTime, status: t.status, pausedAt, totalPausedSeconds: Math.floor(paused),
    createdAt: typeof t.createdAt === 'string' ? t.createdAt : t.startTime, updatedAt: typeof t.updatedAt === 'string' ? t.updatedAt : t.startTime }
}

export function startTimer<T extends TrackState>(d: T, routineId: string, now: Date, uid: () => string = uuid): T {
  const r = d.routines.find(x => x.id === routineId)
  if (!r || r.isArchived) throw new TrackingError('Routine not found.', 'no-routine')
  if (d.activeTimer) { // enforced here, so no screen can bypass it
    throw new TrackingError(d.activeTimer.routineId === routineId ? 'This routine already has an active timer.' : 'Another routine already has an active timer.', 'active-timer', d.activeTimer.routineId)
  }
  const at = now.toISOString()
  return { ...d, activeTimer: { id: uid(), routineId, startTime: at, status: 'running', pausedAt: null, totalPausedSeconds: 0, createdAt: at, updatedAt: at } }
}
export function pauseTimer<T extends TrackState>(d: T, now: Date): T {
  const t = d.activeTimer
  if (!t) throw new TrackingError('There is no active timer.', 'no-timer')
  if (t.status === 'paused') return d // repeated tap: already paused
  const ms = Math.max(now.getTime(), Date.parse(t.startTime)) // never before the start, even if the clock moved back
  return { ...d, activeTimer: { ...t, status: 'paused', pausedAt: new Date(ms).toISOString(), updatedAt: now.toISOString() } }
}
export function resumeTimer<T extends TrackState>(d: T, now: Date): T {
  const t = d.activeTimer
  if (!t) throw new TrackingError('There is no active timer.', 'no-timer')
  if (t.status === 'running') return d
  const gap = Math.max(0, Math.round((now.getTime() - Date.parse(t.pausedAt ?? '')) / 1000)) || 0
  return { ...d, activeTimer: { ...t, status: 'running', pausedAt: null, totalPausedSeconds: t.totalPausedSeconds + gap, updatedAt: now.toISOString() } }
}
/** Saves the timer as a completed session and clears it, in one step. A paused timer ends at its pause time. */
export function stopTimer<T extends TrackState>(d: T, now: Date): T {
  const t = d.activeTimer
  if (!t) throw new TrackingError('There is no active timer to save.', 'no-timer')
  const seconds = elapsedSeconds(t, now.getTime())
  if (seconds < MIN_SAVE_SECONDS) throw new TrackingError('Sessions shorter than 1 minute can’t be saved. Keep going or discard this timer.', 'too-short')
  if (seconds > MAX_SESSION_SECONDS) throw new TrackingError('This timer ran longer than 16 hours, so it can’t be saved as one session. Discard it and add the time manually.', 'too-long')
  const end = t.status === 'paused' ? Date.parse(t.pausedAt!) : Math.max(now.getTime(), Date.parse(t.startTime))
  const at = now.toISOString()
  const session: TrackingSession = { id: t.id, routineId: t.routineId, startTime: t.startTime, endTime: new Date(end).toISOString(),
    durationSeconds: seconds, durationMinutes: Math.round(seconds / 60), totalPausedSeconds: t.totalPausedSeconds,
    source: 'timer', status: 'completed', createdAt: at, updatedAt: at }
  return { ...d, activeTimer: null, sessions: d.sessions.some(s => s.id === session.id) ? d.sessions : [...d.sessions, session] }
}
/** Drops the timer. Nothing is saved. Idempotent. */
export const discardTimer = <T extends TrackState>(d: T): T => d.activeTimer ? { ...d, activeTimer: null } : d

/** A display-only stand-in for the in-progress timer so today's numbers move live. Never stored. */
export function liveSession(t: ActiveTimer, nowMs: number): TrackingSession | null {
  const minutes = Math.floor(elapsedSeconds(t, nowMs) / 60)
  if (minutes < 1) return null
  const start = Date.parse(t.startTime), end = t.status === 'paused' ? Date.parse(t.pausedAt ?? '') : Math.max(nowMs, start)
  return { id: 'live-' + t.id, routineId: t.routineId, startTime: t.startTime, endTime: new Date(end).toISOString(), durationMinutes: minutes, createdAt: t.createdAt, status: 'completed' }
}

// ---------- manual sessions ----------
export type ManualInput = { date: string; start: string; end: string; notes?: string }
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/
const bad = (m: string) => new TrackingError(m, 'invalid')

/**
 * Local date + start + end (HH:MM). An end time earlier than the start means the session ended the NEXT
 * day (overnight); the start stays on the chosen date, the end gets the next local date.
 */
export function parseManual(i: ManualInput, now: Date): { start: Date; end: Date; minutes: number; notes?: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(i.date ?? '')
  if (!m) throw bad('Choose a date.')
  const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])], day = new Date(y, mo - 1, da)
  if (day.getMonth() !== mo - 1 || day.getDate() !== da) throw bad('Choose a valid date.')
  if (+day > +new Date(now.getFullYear(), now.getMonth(), now.getDate())) throw bad('The date can’t be in the future.')
  const a = HHMM.exec(i.start ?? ''), b = HHMM.exec(i.end ?? '')
  if (!a) throw bad('Enter a start time.')
  if (!b) throw bad('Enter an end time.')
  const start = new Date(y, mo - 1, da, Number(a[1]), Number(a[2]))
  let end = new Date(y, mo - 1, da, Number(b[1]), Number(b[2]))
  if (+end === +start) throw bad('End time must be different from the start time.')
  if (end < start) end = new Date(y, mo - 1, da + 1, Number(b[1]), Number(b[2]))
  if (+end > now.getTime()) throw bad('The session can’t end in the future.')
  const minutes = Math.round((+end - +start) / 60000)
  if (minutes < 1) throw bad('The session must last at least 1 minute.')
  if (minutes * 60 > MAX_SESSION_SECONDS) throw bad('A session can last at most 16 hours.')
  const notes = (i.notes ?? '').trim()
  if (notes.length > MAX_NOTES) throw bad(`Use ${MAX_NOTES} characters or fewer for notes.`)
  return { start, end, minutes, notes: notes || undefined }
}

function checkConflicts(d: TrackState, routineId: string, start: Date, end: Date, ignoreId?: string) {
  for (const s of d.sessions) {
    if (s.routineId !== routineId || s.id === ignoreId || s.status !== 'completed') continue
    const a = Date.parse(s.startTime), b = Date.parse(s.endTime)
    if (isNaN(a) || isNaN(b)) continue
    if (a === +start && b === +end) throw new TrackingError('This session already exists.', 'conflict')
    if (a < +end && +start < b) throw new TrackingError('This overlaps another session for this routine.', 'conflict')
  }
  const t = d.activeTimer // an open timer runs from its start until now, so anything ending after its start overlaps
  if (t && t.routineId === routineId && Date.parse(t.startTime) < +end) throw new TrackingError('This overlaps the timer running for this routine.', 'conflict')
}

export function createManualSession<T extends TrackState>(d: T, routineId: string, input: ManualInput, now: Date, uid: () => string = uuid): T {
  const r = d.routines.find(x => x.id === routineId)
  if (!r || r.isArchived) throw new TrackingError('Routine not found.', 'no-routine')
  const p = parseManual(input, now)
  checkConflicts(d, routineId, p.start, p.end)
  const at = now.toISOString()
  const session: TrackingSession = { id: uid(), routineId, startTime: p.start.toISOString(), endTime: p.end.toISOString(), durationMinutes: p.minutes, durationSeconds: p.minutes * 60,
    totalPausedSeconds: 0, source: 'manual', status: 'completed', createdAt: at, updatedAt: at, ...(p.notes ? { notes: p.notes } : {}) }
  return { ...d, sessions: [...d.sessions, session] }
}
export function updateManualSession<T extends TrackState>(d: T, id: string, input: ManualInput, now: Date): T {
  const old = d.sessions.find(s => s.id === id)
  if (!old) throw new TrackingError('Session not found.', 'not-found')
  if (old.source !== 'manual') throw new TrackingError('Only manual sessions can be edited.', 'invalid')
  const p = parseManual(input, now)
  checkConflicts(d, old.routineId, p.start, p.end, id)
  const next: TrackingSession = { id: old.id, routineId: old.routineId, source: 'manual', status: 'completed', createdAt: old.createdAt, startTime: p.start.toISOString(), endTime: p.end.toISOString(),
    durationMinutes: p.minutes, durationSeconds: p.minutes * 60, totalPausedSeconds: 0, updatedAt: now.toISOString(), ...(p.notes ? { notes: p.notes } : {}) }
  return { ...d, sessions: d.sessions.map(s => s.id === id ? next : s) }
}
export function deleteSession<T extends TrackState>(d: T, id: string): T {
  if (!d.sessions.some(s => s.id === id)) throw new TrackingError('Session not found.', 'not-found')
  return { ...d, sessions: d.sessions.filter(s => s.id !== id) }
}

const pad = (n: number) => String(n).padStart(2, '0')
/** Form values for editing an existing session (local date and HH:MM). */
export const toManualInput = (start: Date, end: Date, notes?: string): ManualInput => ({
  date: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
  start: `${pad(start.getHours())}:${pad(start.getMinutes())}`, end: `${pad(end.getHours())}:${pad(end.getMinutes())}`, notes: notes ?? '' })
export const clockText = (sec: number) => `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`
