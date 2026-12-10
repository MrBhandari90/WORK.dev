import { useEffect, useMemo, useState } from 'react'
import type { AppData, Routine, TrackingSession } from '../types'
import * as A from '../services/analytics'
import * as I from '../services/insights'
import { load } from '../services/storage'
import { subscribe } from '../services/tracking'
import { clock, duration, hm, longDate, percent } from '../services/format'
import { prefs } from '../services/preferences'
import { useNow } from '../hooks/useApp'
import { Chip } from '../components/ui'

const short = (k: string) => A.fromKey(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const card = 'rounded-xl border border-line bg-panel p-3'
const Title = ({ children }: { children: string }) => <h2 className="mt-8 mb-3 text-lg font-semibold">{children}</h2>

type Point = { key: string; minutes: number; sessions: number }
function Chart({ points, line, label }: { points: Point[]; line?: boolean; label: (k: string) => string }) {
  const [pick, setPick] = useState<string | null>(null)
  const max = Math.max(1, ...points.map(p => p.minutes)), step = Math.max(10, 320 / points.length), w = step * points.length
  const y = (m: number) => 110 - m / max * 100, sel = points.find(p => p.key === pick)
  return <div className={card}>
    <p className="font-mono text-xs text-muted min-h-8" aria-live="polite">{sel ? `${label(sel.key)}: ${hm(sel.minutes)}, ${sel.sessions} sessions` : `Peak ${hm(Math.max(0, ...points.map(p => p.minutes)))}. Tap to inspect.`}</p>
    <div className="overflow-x-auto" dir="rtl"><svg style={{ direction: "ltr" }} width={w} height="116" className="block">
      {line && <polyline fill="none" stroke="#2563EB" strokeWidth="2" points={points.map((p, i) => `${i * step + step / 2},${y(p.minutes)}`).join(' ')} />}
      {points.map((p, i) => <g key={p.key} onClick={() => setPick(p.key)}>
        <rect x={i * step} width={step} height="116" fill="transparent" />
        {line ? <circle cx={i * step + step / 2} cy={y(p.minutes)} r={p.key === pick ? 4 : 2} fill={p.key === pick ? '#DFFF00' : '#2563EB'} />
          : <rect x={i * step + 1} y={y(p.minutes)} width={step - 2} height={110 - y(p.minutes)} rx="2" fill={p.key === pick || p.minutes === max ? '#DFFF00' : '#2563EB'} />}
      </g>)}
    </svg></div>
    <div className="flex justify-between font-mono text-xs text-muted"><span>{points[0] && label(points[0].key)}</span><span>{points.length > 1 && label(points[points.length - 1].key)}</span></div>
  </div>
}

function Calendar({ routines, sessions, now }: { routines: Routine[]; sessions: TrackingSession[]; now: Date }) {
  const today = A.toKey(now)
  const [day, setDay] = useState(today)
  const [month, setMonth] = useState(today.slice(0, 7))
  const all = useMemo(() => routines.flatMap(r => A.normalizeSessions(sessions, r.id).filter(v => v.status === 'completed').map(v => ({ ...v, r }))), [routines, sessions])
  const totals = useMemo(() => { const m = new Map<string, number>(); all.forEach(v => m.set(v.day, (m.get(v.day) ?? 0) + v.minutes)); return m }, [all])
  const record = Math.max(0, ...totals.values())
  const info = (k: string) => {
    const list = all.filter(v => v.day === k).sort((a, b) => +a.start - +b.start)
    const rows = routines.map(r => {
      const mine = list.filter(v => v.r.id === r.id), minutes = mine.reduce((n, v) => n + v.minutes, 0)
      const live = k >= A.toKey(new Date(r.createdAt)) && k <= today && (!r.isArchived || !r.archivedAt || k < A.toKey(new Date(r.archivedAt)))
      return { r, minutes, count: mine.length, scheduled: live && A.isScheduled(r, k) }
    }).filter(x => x.scheduled || x.count)
    const planned = rows.filter(x => x.scheduled)
    const target = (planned.length ? planned : rows).reduce((n, x) => n + x.r.dailyTargetMinutes, 0)
    const counted = (planned.length ? planned : rows).reduce((n, x) => n + x.minutes, 0)
    return { list, rows, target, counted, total: totals.get(k) ?? 0 }
  }
  const first = month + '-01', start = A.fromKey(first)
  const length = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()
  const move = (n: number) => setMonth(A.toKey(new Date(start.getFullYear(), start.getMonth() + n, 1)).slice(0, 7))
  const shade = [0, 1, 2, 3, 4, 5].map(n => `var(--level-${n})`)
  const sel = info(day)
  return <>
    <div className="mt-5 flex items-center justify-between">
      <button aria-label="Previous month" onClick={() => move(-1)}>‹</button>
      <h2 className="font-mono">{start.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2>
      <button aria-label="Next month" onClick={() => move(1)}>›</button>
    </div>
    <button className="text-sm text-neon" onClick={() => { setMonth(today.slice(0, 7)); setDay(today) }}>Today</button>
    <div className="grid grid-cols-7 gap-1 text-center font-mono text-sm">
      {(prefs.weekStart ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] : ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']).map(d => <span key={d} className="text-xs text-muted">{d}</span>)}
      {Array.from({ length: (start.getDay() - prefs.weekStart + 7) % 7 }, (_, i) => <span key={'b' + i} />)}
      {Array.from({ length }, (_, i) => {
        const k = A.addDays(first, i), x = info(k)
        return <button key={k} disabled={k > today} onClick={() => setDay(k)} aria-label={`${longDate(k)}, ${hm(x.total)}`} aria-pressed={k === day}
          className={`!min-w-0 rounded-lg border-2 disabled:opacity-30 ${k === day ? 'border-neon' : 'border-transparent'}`} style={{ background: shade[A.levelFor(x.counted || x.total, x.target)] }}>
          {i + 1}{record > 0 && x.total === record && <span className="block mx-auto size-1.5 rounded-full bg-neon" />}</button>
      })}
    </div>
    <Title>{longDate(day)}</Title>
    {!sel.list.length && <p className="text-muted">No tracked activity on this date.</p>}
    {sel.list.length > 0 && <p className="font-mono">{hm(sel.total)} in {sel.list.length} sessions, {new Set(sel.list.map(v => v.r.id)).size} routines, {percent(sel.target ? Math.floor(sel.counted * 100 / sel.target) : null)} of target</p>}
    {sel.rows.map(x => <div key={x.r.id} className={`${card} mt-2`}>
      <p style={{ color: x.r.accentColor }}>{x.r.name}</p>
      <p className="font-mono text-sm">{duration(x.minutes)} of {duration(x.r.dailyTargetMinutes)} ({A.percentOfTarget(x.minutes, x.r.dailyTargetMinutes)}%), {x.count} sessions</p>
      <p className="text-xs text-muted">{!x.scheduled ? 'Unscheduled' : !x.count && day < today ? 'Scheduled, missed' : 'Scheduled'}</p>
    </div>)}
    {sel.list.map(v => <p key={v.r.id + v.id} className="mt-2 font-mono text-sm text-muted">{clock(v.start)} to {clock(v.end)}, {duration(v.minutes)}, {v.source}, {v.r.name}</p>)}
  </>
}

const sorts = { Time: 'minutes', Consistency: 'consistency', Accuracy: 'accuracy', 'Completed days': 'completed' } as const

export default function Analytics({ initial, calendar }: { initial: AppData; calendar?: boolean }) {
  const [data, setData] = useState(initial)
  const [view, setView] = useState<'Dashboard' | 'Calendar'>(calendar ? 'Calendar' : 'Dashboard')
  const [range, setRange] = useState<I.Range>('30d')
  const [archived, setArchived] = useState(false)
  const [sort, setSort] = useState<keyof typeof sorts>('Time')
  const now = useNow(), today = A.toKey(now)
  useEffect(() => { const run = () => { load().then(setData).catch(() => {}) }; run(); return subscribe(run) }, [])
  const routines = useMemo(() => data.routines.filter(r => archived || !r.isArchived), [data, archived])
  const { rep, insights } = useMemo(() => {
    const b = I.boundsFor(range, routines, data.sessions, now)
    return { rep: I.getReport(routines, data.sessions, b, now), insights: I.getInsights(routines, data.sessions, b, now) }
  }, [data, routines, range, today])
  const rows = [...rep.rows].sort((a, b) => (b[sorts[sort]] ?? -1) - (a[sorts[sort]] ?? -1))
  let offset = 25
  return <div>
    <h1 className="text-2xl font-semibold">Your Progress</h1>
    <p className="font-mono text-sm text-muted">{longDate(today)}</p>
    <div className="mt-4 flex gap-2">{(['Dashboard', 'Calendar'] as const).map(v => <Chip key={v} on={view === v} onClick={() => setView(v)}>{v}</Chip>)}<Chip on={archived} onClick={() => setArchived(!archived)}>Archived</Chip></div>
    {view === 'Calendar' ? <Calendar routines={routines} sessions={data.sessions} now={now} /> : <>
      <select className="field mt-3" aria-label="Date range" value={range} onChange={e => setRange(e.target.value as I.Range)}>{Object.entries(I.RANGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <p className="mt-3">{insights[0]}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">{[['Tracked', hm(rep.total)], ['Sessions', rep.sessions], ['Daily average', hm(rep.average)], ['Active routines', data.routines.filter(r => !r.isArchived).length], ['Completed routine-days', rep.completed], ['Missed routine-days', rep.missed], ['Consistency', percent(rep.consistency)], ['Accuracy', percent(rep.accuracy)]].map(([k, v]) =>
        <div key={k} className={card}><p className="text-xs text-muted">{k}</p><p className="font-mono text-xl">{v}</p></div>)}</div>
      {!rep.total ? <p className="mt-8 text-muted">No tracked time in this period. Start a timer or add a session to see charts.</p> : <>
        <Title>Daily time</Title><Chart key={'d' + range} points={rep.days} label={short} />
        <Title>Weekly time</Title><Chart key={'w' + range} points={rep.weeks} label={k => 'Week of ' + short(k)} />
        <Title>Trend</Title><Chart key={'t' + range} line points={rep.days} label={short} />
        <Title>Routine distribution</Title>
        <svg viewBox="0 0 42 42" className="w-40 mx-auto" role="img" aria-label="Time share by routine">{rep.rows.filter(x => x.minutes).map(x => {
          const share = x.minutes * 100 / rep.total, at = offset; offset -= share
          return <circle key={x.r.id} cx="21" cy="21" r="15.915" fill="none" stroke={x.r.accentColor} strokeWidth="6" strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={at} />
        })}</svg>
        {rep.rows.filter(x => x.minutes).map(x => <p key={x.r.id} className="flex justify-between gap-3 text-sm"><span style={{ color: x.r.accentColor }}>{x.r.name}</span><span className="font-mono">{hm(x.minutes)}, {(x.minutes * 100 / rep.total).toFixed(1)}%</span></p>)}
      </>}
      <Title>Routine Performance</Title>
      <div className="flex gap-2 overflow-x-auto">{(Object.keys(sorts) as (keyof typeof sorts)[]).map(k => <Chip key={k} on={sort === k} onClick={() => setSort(k)}>{k}</Chip>)}</div>
      {!rows.length && <p className="mt-2 text-muted">No routines yet.</p>}
      {rows.map(x => <div key={x.r.id} className={`${card} mt-2 text-sm`}>
        <p style={{ color: x.r.accentColor }}>{x.r.name}{x.r.isArchived && ' (archived)'}</p>
        <p className="font-mono">{hm(x.minutes)} total, {x.average === null ? '—' : duration(x.average)} per scheduled day</p>
        <p className="font-mono">Target met {percent(x.accuracy)}, consistency {percent(x.consistency)}</p>
        <p className="font-mono">{x.completed} completed, {x.missed} missed</p>
        <p className="text-muted">Streak {x.streak.current}, longest {x.streak.best.length}{x.streak.best.length > 0 && ` (${short(x.streak.best.from)} ${x.streak.best.from.slice(0, 4)} to ${short(x.streak.best.to)} ${x.streak.best.to.slice(0, 4)})`}</p>
      </div>)}
      {insights.length > 1 && <><Title>Insights</Title>{insights.slice(1).map(t => <p key={t} className="mb-2">{t}</p>)}</>}
    </>}
  </div>
}
