import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, ArrowLeft, EllipsisVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { Dialog } from '../components/ui'
import { iconFor } from '../components/icons'
import SpotlightCard from '../components/SpotlightCard'
import ContributionGraph from '../components/ContributionGraph'
import TimerCard from '../components/TimerCard'
import ManualSessionSheet from '../components/ManualSessionSheet'
import SessionDetail from '../components/SessionDetail'
import { useNow } from '../hooks/useApp'
import { useSessions } from '../hooks/useSessions'
import { useActiveTimer, useTick } from '../hooks/useTimer'
import { runTopBack, useBackLayer } from '../hooks/useBack'
import * as api from '../services/routines'
import * as an from '../services/analytics'
import * as core from '../services/timer'
import * as fmt from '../services/format'
import type { AppData, Routine } from '../types'

const RANGES = [['7d', '7d', '7 days'], ['30d', '30d', '30 days'], ['90d', '90d', '90 days'], ['1y', '1y', '1 year'], ['all', 'All', 'All time']] as const
const NEON = '#DFFF00'
const rise = (i: number) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.05 * i, duration: 0.25 } })
const Mono = ({ children }: { children: ReactNode }) => <span className="font-mono tabular-nums">{children}</span>

export default function RoutineDashboard({ routine, routines, back, onBack, onEdit, onOpenRoutine, onChanged, onToast }: {
  routine: Routine; routines: Routine[]; back: RefObject<(() => void) | null>; onBack: () => void; onEdit: () => void
  onOpenRoutine: (id: string) => void; onChanged: (d: AppData, msg: string) => void; onToast: (msg: string) => void
}) {
  const now = useNow(), { sessions, error, retry } = useSessions(routine.id)
  const [menu, setMenu] = useState(false)
  const [dialog, setDialog] = useState<'archive' | 'delete' | null>(null)
  const [failure, setFailure] = useState('')
  const [rangeId, setRangeId] = useState<an.RangeId>('30d')
  const [shown, setShown] = useState(5)
  const busy = useRef(false)
  const Icon = iconFor(routine.icon), accent = routine.accentColor

  const { timer, loaded } = useActiveTimer()
  const [sheet, setSheet] = useState<{ id: string; input: core.ManualInput } | 'add' | null>(null)
  const [detail, setDetail] = useState<an.ValidSession | null>(null)
  // Android back closes the topmost layer (sheet, dialog, menu, timer dialogs) before leaving the dashboard.
  useBackLayer(menu, () => setMenu(false))
  useBackLayer(dialog !== null, () => setDialog(null))
  useEffect(() => {
    const mine = () => { if (!runTopBack()) onBack() }
    back.current = mine
    return () => { if (back.current === mine) back.current = null }
  }, [onBack, back])

  const list = sessions ?? []
  const mineTimer = timer && timer.routineId === routine.id ? timer : null
  const tickMs = useTick(mineTimer?.status === 'running')
  const clock = mineTimer?.status === 'running' ? new Date(tickMs) : now
  // A running timer moves today's numbers live through a display-only stand-in session; nothing extra is stored.
  const live = mineTimer ? core.liveSession(mineTimer, clock.getTime()) : null
  const perf = useMemo(() => an.getTodayPerformance(live ? [...list, live] : list, routine, clock), [sessions, routine, live?.durationMinutes, clock.getTime()]) // eslint-disable-line react-hooks/exhaustive-deps
  const todayBase = useMemo(() => an.getDailyTotal(list, routine, an.toKey(now)).minutes, [sessions, routine, now.getTime()]) // eslint-disable-line react-hooks/exhaustive-deps
  const view = useMemo(() => ({
    stats: an.getStats(list, routine, an.rangeFor(rangeId, now), now),
    record: an.getHardestWorkedDay(list, routine),
    recent: an.getRecentSessions(list, routine.id),
  }), [sessions, routine, rangeId, now.getTime()]) // eslint-disable-line react-hooks/exhaustive-deps
  const { stats, record, recent } = view

  const act = async (job: () => Promise<AppData>, msg: string) => {
    if (busy.current) return
    busy.current = true
    try { onChanged(await job(), msg) } catch (e) { setFailure((e as Error).message); setDialog(null) } finally { busy.current = false }
  }
  const few = stats.eligibleDays < an.MIN_ELIGIBLE_DAYS
  const cards: [string, string, string][] = [
    ['Accuracy', fmt.percent(stats.accuracy), 'Scheduled days you reached your daily target.'],
    ['Consistency', fmt.percent(stats.consistency), 'Scheduled days with at least one session.'],
    ['Completed days', String(stats.completedDays), 'Scheduled days with the target achieved.'],
    ['Missed days', String(stats.missedDays), 'Scheduled days with no activity.'],
    ['Total hours', fmt.hm(stats.totalMinutes), 'Time invested in this routine.'],
    ['Total sessions', String(stats.totalSessions), 'Completed sessions recorded.'],
    ['Average daily time', stats.averageDailyMinutes === null ? '—' : fmt.duration(stats.averageDailyMinutes), 'Average across scheduled days.'],
  ]
  const MenuItem = ({ icon: I, label, danger, run }: { icon: typeof Pencil; label: string; danger?: boolean; run: () => void }) =>
    <button role="menuitem" onClick={() => { setMenu(false); run() }} className={`w-full flex items-center gap-3 rounded-lg px-3 text-left ${danger ? 'text-orange-400' : ''}`}><I size={18} />{label}</button>

  return <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="min-w-0 space-y-6">
    <header className="flex items-center gap-2">
      <button aria-label="Back" onClick={onBack} className="grid place-items-center -ml-3"><ArrowLeft /></button>
      <span className="size-10 shrink-0 grid place-items-center rounded-lg" style={{ background: accent + '26', color: accent }}><Icon size={20} /></span>
      <h1 className="flex-1 min-w-0 truncate text-xl font-semibold uppercase tracking-wide">{routine.name}</h1>
      <div className="relative">
        <button aria-label="Routine actions" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(m => !m)} className="grid place-items-center -mr-3 text-muted"><EllipsisVertical /></button>
        <AnimatePresence>{menu && <>
          <div className="fixed inset-0 z-20" onClick={() => setMenu(false)} />
          <motion.div role="menu" initial={{ opacity: 0, scale: 0.95, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.12 }}
            className="absolute right-0 top-11 z-30 w-52 origin-top-right rounded-xl border border-line bg-raise p-1">
            <MenuItem icon={Pencil} label="Edit Routine" run={onEdit} />
            <MenuItem icon={Archive} label="Archive Routine" run={() => setDialog('archive')} />
            <MenuItem icon={Trash2} label="Delete Routine" danger run={() => setDialog('delete')} />
          </motion.div></>}
        </AnimatePresence>
      </div>
    </header>
    {failure && <p role="alert" className="text-orange-400">{failure}</p>}

    <motion.section {...rise(0)} className="-mt-2 border-l-2 pl-3" style={{ borderColor: accent }}>
      {routine.description && <p className="text-ink">“{routine.description}”</p>}
      <dl className="mt-2 space-y-0.5 text-sm">
        {[['Daily target', fmt.duration(routine.dailyTargetMinutes)], ['Schedule', fmt.scheduleLabel(routine)], ['Created', fmt.createdDate(routine.createdAt)]].map(([k, v]) =>
          <div key={k} className="flex gap-2"><dt className="text-muted">{k}:</dt><dd className="font-mono">{v}</dd></div>)}
      </dl>
    </motion.section>

    {error ? <div role="alert" className="rounded-2xl border border-line bg-panel p-4 text-center"><p className="text-muted">Couldn’t load tracking history.</p>
      <button onClick={retry} className="mt-1 text-neon">Try again</button></div>
    : !sessions || !loaded ? <p className="text-center text-muted">Loading…</p> : <>
    <motion.div {...rise(0)}>
      <TimerCard routine={routine} timer={mineTimer} nowMs={tickMs} invested={perf.invested} todayBase={todayBase}
        otherName={timer && !mineTimer ? routines.find(r => r.id === timer.routineId)?.name ?? 'another routine' : undefined} onOpenOther={() => timer && onOpenRoutine(timer.routineId)} />
      <button onClick={() => setSheet('add')} className="mt-3 w-full h-12 rounded-xl border border-line flex items-center justify-center gap-2"><Plus size={18} />Add Time Manually</button>
    </motion.div>
    <motion.div {...rise(1)}><SpotlightCard className="p-5">
      <h2 className="font-semibold">Today’s Performance</h2>
      {!perf.scheduledToday && <p className="text-xs text-muted">Not a scheduled day for this routine.</p>}
      <dl className="mt-3 grid grid-cols-2 gap-y-3">
        {[['Time invested', fmt.duration(perf.invested)], ['Daily target', fmt.duration(perf.target)], ['Remaining', fmt.duration(perf.remaining)], ['Progress', perf.percent + '%']].map(([k, v]) =>
          <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-mono text-xl tabular-nums">{v}</dd></div>)}
      </dl>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={perf.percent} aria-label="Today’s target progress" className="mt-4 h-2 overflow-hidden rounded bg-deep">
        <motion.div className="h-full rounded" style={{ background: accent }} initial={{ width: 0 }} animate={{ width: perf.percent + '%' }} transition={{ duration: 0.5, ease: 'easeOut' }} /></div>
      {perf.exceeded && <p className="mt-2 font-mono text-sm" style={{ color: NEON }}>+{fmt.duration(perf.extra)} beyond target</p>}
    </SpotlightCard></motion.div>

    <motion.div {...rise(2)}><ContributionGraph routine={routine} sessions={list} now={now} recordKey={record?.key ?? null} /></motion.div>

    <motion.section {...rise(3)} aria-label="Your statistics">
      <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Your Statistics</h2>
        <div role="group" aria-label="Statistics period" className="relative grid grid-cols-5 rounded-lg border border-line text-xs">
          {RANGES.map(([id, short, full]) => <button key={id} aria-label={full} aria-pressed={rangeId === id} onClick={() => setRangeId(id)} className={`relative px-2 font-mono ${rangeId === id ? 'text-black' : 'text-muted'}`}>
            {rangeId === id && <motion.span layoutId="range" className="absolute inset-0.5 rounded-md bg-neon" transition={{ duration: 0.2 }} />}<span className="relative">{short}</span></button>)}
        </div></div>
      {few && <p className="mt-2 text-sm text-muted">{stats.eligibleDays === 0 ? 'No completed scheduled days in this period yet.' : `Only ${stats.eligibleDays} completed scheduled ${stats.eligibleDays === 1 ? 'day' : 'days'} so far.`} Accuracy, consistency and average time appear after {an.MIN_ELIGIBLE_DAYS} scheduled days.</p>}
      <motion.dl key={rangeId} initial={{ opacity: 0.3 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line">
        {cards.map(([k, v, hint], i) => <motion.div key={k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * i }} className={`bg-panel p-4 ${i === cards.length - 1 ? 'col-span-2' : ''}`}>
          <dt className="text-xs text-muted">{k}</dt><dd className="font-mono text-2xl tabular-nums">{v}</dd><p className="mt-1 text-xs text-muted">{hint}</p></motion.div>)}
      </motion.dl>
      {!few && <p className="mt-2 font-mono text-xs text-muted">Based on {stats.eligibleDays} completed scheduled days. Today is not counted until it ends.</p>}
    </motion.section>

    <motion.div {...rise(4)}><SpotlightCard className="p-5" style={{ borderColor: record ? NEON + '55' : undefined }}>
      <h2 className="font-semibold" style={record ? { color: NEON } : undefined}>Personal Record</h2>
      <p className="text-sm text-muted">Your strongest day.</p>
      {record ? <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2 }} className="mt-3">
        <p className="font-mono text-sm">{fmt.longDate(record.key)}</p>
        <p className="font-mono text-4xl tabular-nums" style={{ color: NEON }}>{fmt.hm(record.minutes)}</p>
        <p className="mt-1 font-mono text-sm text-muted">{record.sessions} {record.sessions === 1 ? 'session' : 'sessions'} · {record.percentOfTarget}% of daily target</p>
      </motion.div> : <div className="mt-3"><p>No personal record yet.</p><p className="text-sm text-muted">Start tracking your time to create your first record.</p></div>}
    </SpotlightCard></motion.div>

    <motion.section {...rise(5)} aria-label="Recent activity">
      <h2 className="mb-3 font-semibold">Recent Activity</h2>
      {!recent.length ? <p className="rounded-2xl border border-line bg-panel p-4 text-center text-muted">No sessions yet. Start the timer or add time manually.</p> : <>
        <ul className="space-y-2">{recent.slice(0, shown).map((s, i) => <motion.li key={s.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 5) * 0.04 }}>
          <button onClick={() => setDetail(s)} aria-label={`Session details, ${fmt.shortDate(s.start)}`} className="w-full rounded-xl border border-line bg-panel p-3 text-left">
            <div className="flex items-center justify-between gap-2"><span className="truncate">{routine.name} Session</span>
              <span className={`shrink-0 text-xs ${s.status === 'completed' ? 'text-muted' : 'text-orange-400'}`}>{s.source === 'manual' ? 'Manual' : 'Timer'} · {s.status === 'completed' ? 'Completed' : 'Cancelled'}</span></div>
            <p className="font-mono text-xs text-muted">{fmt.shortDate(s.start)}</p>
            <div className="flex justify-between font-mono text-sm"><Mono>{fmt.clock(s.start)} – {fmt.clock(s.end)}</Mono><Mono>{fmt.duration(s.minutes)}</Mono></div>
          </button></motion.li>)}</ul>
        {recent.length > shown && <button onClick={() => setShown(n => n === 5 ? 30 : n + 30)} className="mt-2 w-full text-neon">{shown === 5 ? 'View all activity' : 'Show more'}</button>}
        {shown > 5 && recent.length <= shown && <button onClick={() => setShown(5)} className="mt-2 w-full text-muted">Show less</button>}
      </>}
    </motion.section></>}

    {sheet && <ManualSessionSheet routine={routine} edit={sheet === 'add' ? undefined : sheet} onClose={() => setSheet(null)} onSaved={m => { setSheet(null); setDetail(null); onToast(m) }} />}
    {detail && <SessionDetail routineName={routine.name} session={detail} onClose={() => setDetail(null)}
      onEdit={() => { setSheet({ id: detail.id, input: core.toManualInput(detail.start, detail.end, detail.notes) }); setDetail(null) }}
      onDeleted={() => { setDetail(null); onToast('Session deleted') }} />}
    {dialog === 'archive' && <Dialog title="Archive this routine?" text="Archiving hides this routine from your active Home dashboard but preserves its tracking history. You can restore it later from Settings."
      confirm="Archive" onCancel={() => setDialog(null)} onConfirm={() => { setDialog(null); act(() => api.archiveRoutine(routine.id), 'Routine archived') }} />}
    {dialog === 'delete' && <Dialog title="Delete this routine?" text="This will permanently delete the routine and its associated tracking history. This action cannot be undone."
      confirm="Delete permanently" onCancel={() => setDialog(null)} onConfirm={() => { setDialog(null); act(() => api.deleteRoutine(routine.id), 'Routine deleted') }} />}
  </motion.div>
}
