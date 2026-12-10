import { useEffect, useState } from 'react'
import type { AppData } from '../types'
import { mutate } from '../services/routines'
import { notifyPrefs, type NotifyPrefs } from '../services/reminders'
import { permissionStatus, requestPermission } from '../services/notifications'
import { Dialog } from './ui'

export default function NotificationSettings({ data, onChange }: { data: AppData; onChange: (d: AppData) => void }) {
  const p = notifyPrefs(data)
  const [status, setStatus] = useState('')
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    const run = () => { permissionStatus().then(setStatus) }
    run(); document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [])
  const set = (c: Partial<NotifyPrefs>) => mutate(d => ({ ...d, preferences: { ...d.preferences, notify: { ...notifyPrefs(d), ...c } } })).then(onChange).catch(() => setStatus('error'))
  const toggle = (label: string, k: 'routines' | 'daily' | 'evening' | 'goals' | 'streaks' | 'names' | 'quiet') =>
    <label className="flex min-h-11 items-center justify-between border-b border-line">{label}<input type="checkbox" className="size-5 accent-blue" checked={p[k]} onChange={e => set({ [k]: e.target.checked })} /></label>
  const time = (label: string, k: 'dailyAt' | 'eveningAt' | 'quietFrom' | 'quietTo') =>
    <label className="flex items-center justify-between border-b border-line py-1">{label}<input type="time" className="field !w-36" value={p[k]} onChange={e => e.target.value && set({ [k]: e.target.value })} /></label>
  return <>
    <h2 className="mt-8 mb-2 text-lg font-semibold">Notifications</h2>
    <label className="flex min-h-11 items-center justify-between border-b border-line">Allow notifications<input type="checkbox" className="size-5 accent-blue" checked={p.on} onChange={e => e.target.checked ? setAsking(true) : set({ on: false })} /></label>
    {status === 'unsupported' && <p className="text-sm text-muted">Notifications work only in the Android app.</p>}
    {p.on && status === 'denied' && <p role="alert" className="text-sm text-orange-500">Android is blocking notifications. Enable them in Android Settings, Apps, WORK.dev, Notifications.</p>}
    {p.on && <>
      {toggle('Routine reminders', 'routines')}
      {toggle('Daily reminder', 'daily')}{p.daily && time('Daily reminder time', 'dailyAt')}
      {toggle('Evening summary', 'evening')}{p.evening && time('Summary time', 'eveningAt')}
      {toggle('Goal achievements', 'goals')}{toggle('Streak milestones', 'streaks')}{toggle('Show routine names', 'names')}
      {toggle('Quiet hours', 'quiet')}{p.quiet && <>{time('Quiet from', 'quietFrom')}{time('Quiet until', 'quietTo')}</>}
      <p className="mt-2 text-sm text-muted">Reminders due in quiet hours are skipped. Android may deliver others late. Change sound and vibration in Android’s notification settings.</p>
    </>}
    {asking && <Dialog title="Allow reminders?" text="WORK.dev needs Android’s permission to show the reminders you choose. Everything is scheduled on this device." confirm="Continue" onCancel={() => setAsking(false)}
      onConfirm={() => { setAsking(false); requestPermission().then(s => { setStatus(s); return set({ on: true }) }).catch(() => setStatus('error')) }} />}
    {status === 'error' && <p role="alert" className="text-sm text-orange-500">Could not update notifications. Try again.</p>}
  </>
}
