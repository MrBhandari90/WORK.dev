import type { TrackingSession } from '../types'

/**
 * Tracking-history integration point (Part 3 reads, Part 4 writes).
 *
 * Part 4 should implement this interface (storing TrackingSession records) and call
 * setSessionService() once at startup, before the first screen renders. Nothing else changes.
 * Until then the empty implementation returns no sessions, so no activity is ever fabricated.
 */
export interface SessionService {
  /** All stored sessions of ONE routine. Never returns another routine's sessions. */
  getSessions(routineId: string): Promise<TrackingSession[]>
  /** Removes every session of a routine. Called by deleteRoutine(). */
  removeForRoutine(routineId: string): Promise<void>
  /** Notifies when sessions change so open dashboards refresh. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void
}

export const emptySessionService: SessionService = {
  getSessions: async () => [],
  removeForRoutine: async () => {},
  subscribe: () => () => {},
}

let current: SessionService = emptySessionService
export const setSessionService = (s: SessionService) => { current = s }
/** Stable facade used by the app; delegates to whichever implementation is installed. */
export const sessionService: SessionService = {
  getSessions: id => current.getSessions(id),
  removeForRoutine: id => current.removeForRoutine(id),
  subscribe: l => current.subscribe(l),
}
