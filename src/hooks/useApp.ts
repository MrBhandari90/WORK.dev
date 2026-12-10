import { useEffect, useState } from 'react'
import { load } from '../services/storage'
import type { AppData } from '../types'
export function useApp() {
  const [data, setData] = useState<AppData | null>(null)
  const [error, setError] = useState(false)
  const init = () => { setError(false); load().then(setData).catch(() => setError(true)) }
  useEffect(init, [])
  return { data, setData, error, init }
}
/** Current time, refreshed each minute and on resume, so greeting and date stay right. */
export function useNow() {
  const [now, set] = useState(new Date())
  useEffect(() => {
    const tick = () => set(new Date())
    const t = setInterval(tick, 60000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [])
  return now
}
