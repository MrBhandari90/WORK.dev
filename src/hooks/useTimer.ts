import { useEffect, useState } from 'react'
import { App as Native } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { getActiveTimer, subscribe } from '../services/tracking'
import type { ActiveTimer } from '../types'

/** The one app-wide active timer, reloaded on every tracking change and when the app returns to the foreground. */
export function useActiveTimer() {
  const [state, set] = useState<{ timer: ActiveTimer | null } | null>(null)
  useEffect(() => {
    let live = true
    const run = () => getActiveTimer().then(timer => { if (live) set({ timer }) }).catch(() => { if (live) set(s => s ?? { timer: null }) })
    run()
    const off = subscribe(run), resume = () => { if (!document.hidden) run() }
    document.addEventListener('visibilitychange', resume)
    return () => { live = false; off(); document.removeEventListener('visibilitychange', resume) }
  }, [])
  return { loaded: state !== null, timer: state?.timer ?? null }
}

/**
 * Wall-clock "now" (ms) that refreshes every second while `active`. It only drives what is drawn:
 * the elapsed value is always recomputed from stored timestamps, so a suspended or killed WebView
 * loses nothing, and the display catches up immediately on resume.
 */
export function useTick(active: boolean) {
  const [ms, set] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => set(Date.now())
    tick()
    if (!active) return
    const id = setInterval(tick, 1000), vis = () => { if (!document.hidden) tick() }
    document.addEventListener('visibilitychange', vis); window.addEventListener('focus', tick)
    const sub = Capacitor.isNativePlatform() ? Native.addListener('resume', tick) : null
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', tick); sub?.then(s => s.remove()) }
  }, [active])
  return ms
}
