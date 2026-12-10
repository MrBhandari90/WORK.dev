import { longDate } from '../services/format'
import { toKey } from '../services/analytics'
import { motion } from 'motion/react'
import { ChevronRight, Plus, Settings, CircleCheck, Circle } from 'lucide-react'
import { Brand, Button, Grid } from '../components/ui'
import { useNow } from '../hooks/useApp'
import { iconFor } from '../components/icons'
import { normalizeSessions } from '../services/analytics'
import { isQuiet, notifyPrefs } from '../services/reminders'
import { readOnboarding, suggestions } from '../services/onboarding'
import { getStreaks } from '../services/insights'
import { dayKey } from '../services/storage'
import type { AppData } from '../types'
const mins = (s: number) => `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m`
export default function Home({ data, onAdd, onSettings, onOpen, onSuggest }: { onSuggest: (name: string) => void; data: AppData; onAdd: () => void; onSettings: () => void; onOpen: (id: string) => void }) {
  const now = useNow(), today = dayKey(now), h = now.getHours()
  const active = data.routines.filter(r => !r.isArchived)
  // Daily totals come from real sessions.
  const logs0 = data.routines.flatMap(r => {
    const m = new Map<string, number>()
    normalizeSessions(data.sessions, r.id).filter(s => s.status === 'completed').forEach(s => m.set(dayKey(s.start), (m.get(dayKey(s.start)) ?? 0) + s.seconds))
    return [...m].map(([date, seconds]) => ({ routineId: r.id, date, seconds, completed: seconds >= r.dailyTargetMinutes * 60 }))
  })
  const logsOn = (key: string) => logs0.filter(l => l.date === key && active.some(r => r.id === l.routineId))
  const logs = logsOn(today), logOf = (id: string) => logs.find(l => l.routineId === id)
  const due = active.filter(r => r.schedule.days.includes(now.getDay()))
  const done = due.filter(r => logOf(r.id)?.completed).length
  const pct = due.length ? Math.round(done / due.length * 100) : 0
  const total = logs.reduce((a, l) => a + l.seconds, 0)
  // 14 weeks, columns start on Sunday; level = one step per 30 tracked minutes
  const span = 92 + now.getDay()
  const levels: number[] = Array.from({ length: span }, (_, i) => {
    const d = new Date(now); d.setDate(d.getDate() - (span - 1 - i))
    const s = logs0.filter(l => l.date === dayKey(d)).reduce((n, l) => n + l.seconds, 0)
    return s ? Math.min(4, Math.ceil(s / 1800)) : 0
  })
  const add = onAdd
  const me = readOnboarding(data.preferences), style = me.motivationStyle
  const streak = Math.max(0, ...active.map(r => getStreaks(data.sessions, r, now).current))
  const record = Math.max(0, ...logs0.filter(l => active.some(r => r.id === l.routineId)).map(l => l.seconds))
  const focus = style === 'consistency' ? ['Best current streak', `${streak} scheduled days`]
    : style === 'daily-targets' ? ['Today’s targets', `${done} of ${due.length} complete`]
    : style === 'personal-records' ? ['Longest day on one routine', mins(record)]
    : style === 'long-term-progress' ? ['All-time tracked', mins(logs0.reduce((n, l) => n + l.seconds, 0))] : null
  const ideas = suggestions(me.interests, data.routines).slice(0, 3)
  const n = notifyPrefs(data)
  const upcoming = n.on && n.routines ? due.filter(r => { const t = r.reminder.time; if (!r.reminder.enabled || !t) return false; const at = new Date(now); at.setHours(+t.slice(0, 2), +t.slice(3), 0, 0); return at > now && !isQuiet(n, at) && !logOf(r.id)?.completed }) : []
  return <>
    <header className="flex justify-between items-center"><Brand /><button aria-label="Settings" onClick={onSettings} className="grid place-items-center text-muted"><Settings size={22} /></button></header>
    <h1 className="mt-6 text-2xl font-semibold">Good {h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : 'evening'}, Developer.</h1>
    <p className="text-muted">Track. Improve. Repeat.</p>
    <p className="mt-1 font-mono text-sm text-muted">{longDate(toKey(now))}</p>
    {!active.length ? <section className="mt-8 rounded-2xl border border-line bg-panel p-5 text-center">
      <Grid art />
      <h2 className="mt-6 text-xl font-semibold">No routines yet.</h2>
      <p className="my-3 text-muted">Your journey starts with one small commitment. Create your first routine and begin tracking your progress.</p>
      <Button onClick={add}>+ Create your first routine</Button>
    </section> : <>
      {focus && <div className="mt-6 rounded-2xl border border-neon bg-panel p-4"><p className="text-sm text-muted">{focus[0]}</p><p className="font-mono text-3xl">{focus[1]}</p></div>}
      {me.dailyAvailableMinutes && <p className="mt-3 text-sm text-muted">{mins(total)} tracked today. You said you can usually spare {mins(me.dailyAvailableMinutes * 60)}.</p>}
      <dl className="mt-6 grid grid-cols-2 gap-px bg-line border border-line rounded-2xl overflow-hidden">
        {[['Active routines', active.length], ['Completed today', done], ['Time today', mins(total)], ['Completion', pct + '%']].map(([k, v]) =>
          <div key={k} className="bg-panel p-4"><dt className="text-xs text-muted">{k}</dt><dd className="font-mono text-2xl tabular-nums">{v}</dd></div>)}
      </dl>
      {style !== 'simplicity' && <><h2 className="mt-6 mb-3 font-semibold">Activity</h2><Grid levels={levels} /></>}
      <h2 className="mt-6 font-semibold">Today’s Progress</h2>
      <p className="font-mono text-sm text-muted">{done} of {due.length} scheduled, {pct}%</p>
      <div role="progressbar" aria-valuenow={pct} className="mt-2 h-2 rounded bg-deep"><div className="h-full rounded bg-neon" style={{ width: pct + '%' }} /></div>
      <p className="mt-2 text-sm">{due.length && done === due.length ? 'All of today’s scheduled goals are complete.' : total ? 'You’ve made progress today.' : due.length ? 'A short session is a good start.' : 'Nothing scheduled today.'}</p>
      {data.activeTimer && <button className="text-sm text-neon" onClick={() => onOpen(data.activeTimer!.routineId)}>Timer {data.activeTimer.status}: {active.find(r => r.id === data.activeTimer!.routineId)?.name}</button>}
      {upcoming.length > 0 && <p className="text-sm text-muted">Reminders later today: {upcoming.map(r => `${r.name} at ${r.reminder.time}`).join(', ')}</p>}
      <ul className="mt-5 space-y-2">{active.map(r => {
        const l = logOf(r.id), p = l?.completed ? 100 : Math.min(100, (l?.seconds ?? 0) / (r.dailyTargetMinutes * 60) * 100)
        const Icon = iconFor(r.icon)
        const days = r.schedule.type === 'daily' ? 'Every day' : r.schedule.type === 'weekdays' ? 'Weekdays' : r.schedule.type === 'weekends' ? 'Weekends' : r.schedule.days.map(d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ')
        return <motion.li key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <button onClick={() => onOpen(r.id)} className="w-full flex items-center gap-3 rounded-xl border border-line bg-panel p-3 text-left">
            <span className="size-10 shrink-0 grid place-items-center rounded-lg" style={{ background: r.accentColor + '26', color: r.accentColor }}><Icon size={20} /></span>
            <span className="flex-1 min-w-0"><span className="block truncate">{r.name}</span>
              <span className="font-mono text-xs text-muted">{mins(l?.seconds ?? 0)} / {mins(r.dailyTargetMinutes * 60)}</span>
              <span className="block text-xs text-muted">{days}</span>
              <span className="block mt-1 h-1 bg-deep rounded"><span className="block h-full rounded" style={{ width: p + '%', background: r.accentColor }} /></span></span>
            {l?.completed ? <CircleCheck aria-label="Completed" className="text-neon" size={18} /> : <Circle aria-label="Not completed" className="text-muted" size={18} />}
            <ChevronRight size={18} className="text-muted" />
          </button></motion.li>
      })}</ul>
    </>}
    {ideas.length > 0 && style !== 'simplicity' && <><h2 className="mt-6 mb-2 font-semibold">Suggested routines</h2><div className="flex flex-wrap gap-2">{ideas.map(n => <button key={n} className="rounded-lg border border-line px-3 text-sm" onClick={() => onSuggest(n)}>+ {n}</button>)}</div></>}
    <motion.button aria-label="Add routine" onClick={add} whileTap={{ scale: 0.9 }} initial={{ scale: 0 }} animate={{ scale: 1 }}
      className="fixed right-5 size-14 grid place-items-center rounded-full bg-neon text-black" style={{ bottom: 'calc(var(--safe-area-inset-bottom, env(safe-area-inset-bottom,0px)) + 80px)' }}><Plus /></motion.button>
  </>
}
