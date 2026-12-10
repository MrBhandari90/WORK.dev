import { useCallback, useEffect, useState } from 'react'
import { sessionService } from '../services/sessions'
import type { TrackingSession } from '../types'

/** Loads one routine's sessions by its id and refreshes on service changes and when the app resumes. */
export function useSessions(routineId: string) {
  const [state, set] = useState<{ id: string; list: TrackingSession[] } | null>(null)
  const [error, setError] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let live = true
    const run = () => sessionService.getSessions(routineId).then(list => { if (live) { setError(false); set({ id: routineId, list }) } }).catch(() => { if (live) setError(true) })
    run()
    const off = sessionService.subscribe(run), resume = () => { if (!document.hidden) run() }
    document.addEventListener('visibilitychange', resume)
    return () => { live = false; off(); document.removeEventListener('visibilitychange', resume) }
  }, [routineId, tries])
  const retry = useCallback(() => setTries(n => n + 1), [])
  return { sessions: state && state.id === routineId ? state.list : null, error, retry }
}
