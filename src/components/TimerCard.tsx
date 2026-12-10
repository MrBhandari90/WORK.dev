import { useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Pause, Play, Square } from 'lucide-react'
import { Dialog } from './ui'
import { iconFor } from './icons'
import { useBackLayer } from '../hooks/useBack'
import * as tracking from '../services/tracking'
import * as core from '../services/timer'
import * as an from '../services/analytics'
import * as fmt from '../services/format'
import type { ActiveTimer, Routine } from '../types'

const NEON = '#DFFF00'
const msg = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong. Try again.'
const Btn = ({ children, onClick, kind = 'plain', label }: { children: ReactNode; onClick: () => void; kind?: 'blue' | 'plain'; label: string }) =>
  <motion.button whileTap={{ scale: 0.97 }} aria-label={label} onClick={onClick}
    className={`flex-1 h-14 rounded-xl font-semibold flex items-center justify-center gap-2 ${kind === 'blue' ? 'bg-blue text-white' : 'border border-line text-ink'}`}>{children}</motion.button>

export default function TimerCard({ routine, timer, otherName, nowMs, invested, todayBase, onOpenOther }: {
  routine: Routine; timer: ActiveTimer | null; otherName?: string
  nowMs: number; invested: number; todayBase: number; onOpenOther: () => void
}) {
  const Icon = iconFor(routine.icon), reduce = useReducedMotion()
  const [dialog, setDialog] = useState<'stop' | 'discard' | null>(null)
  const [error, setError] = useState('')
  const [flash, setFlash] = useState<'completed' | 'cancelled' | null>(null)
  const busy = useRef(false), resumeAfter = useRef(false), fromSummary = useRef(false), flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useBackLayer(dialog !== null, () => { if (dialog === 'stop') keepGoing(); else cancelDiscard() })

  // One action at a time: a second tap while a write is in flight is ignored.
  const act = async (job: () => Promise<unknown>) => {
    if (busy.current) return false
    busy.current = true; setError('')
    try { await job(); return true } catch (e) { setError(msg(e)); return false } finally { busy.current = false }
  }
  const showFlash = (f: 'completed' | 'cancelled') => { setFlash(f); clearTimeout(flashTimer.current); flashTimer.current = setTimeout(() => setFlash(null), 3000) }

  const sec = timer ? core.elapsedSeconds(timer, nowMs) : 0
  const status = timer ? timer.status : flash ?? 'idle'
  const pct = an.percentOfTarget(invested, routine.dailyTargetMinutes), done = an.achieved(invested, routine.dailyTargetMinutes)

  const stop = async () => {
    const wasRunning = timer!.status === 'running'
    // Pressing Stop freezes the clock first, so the summary and the saved session agree exactly.
    if (await act(async () => { if (wasRunning) await tracking.pauseTimer() })) { resumeAfter.current = wasRunning; setDialog('stop') }
  }
  const keepGoing = async () => { setDialog(null); if (resumeAfter.current) await act(() => tracking.resumeTimer()) }
  const save = async () => { if (await act(() => tracking.stopTimer())) { setDialog(null); showFlash('completed') } }
  const cancelDiscard = () => setDialog(fromSummary.current ? 'stop' : null)
  const discard = async () => { if (await act(() => tracking.discardTimer())) { setDialog(null); showFlash('cancelled') } }

  const label = { idle: 'IDLE', running: 'RUNNING', paused: 'PAUSED', completed: 'COMPLETED', cancelled: 'CANCELLED' }[status]
  const dot = status === 'running' || status === 'completed' ? NEON : status === 'paused' ? '#F97316' : '#9299A5'
  const summary = timer && dialog === 'stop' ? (() => {
    const s = core.elapsedSeconds(timer, nowMs), end = timer.pausedAt ?? new Date(nowMs).toISOString()
    return { s, start: new Date(timer.startTime), end: new Date(end), paused: timer.totalPausedSeconds, after: todayBase + Math.round(s / 60) }
  })() : null

  return <section aria-label="Timer" className="rounded-2xl border border-line bg-panel p-5">
    <div className="flex items-center gap-3">
      <span className="size-9 shrink-0 grid place-items-center rounded-lg" style={{ background: routine.accentColor + '26', color: routine.accentColor }}><Icon size={18} /></span>
      <h2 className="flex-1 min-w-0 truncate font-semibold">{routine.name}</h2>
      <span role="status" className="flex items-center gap-2 font-mono text-xs text-muted">
        <motion.span className="size-2 rounded-full" style={{ background: dot }} animate={status === 'running' && !reduce ? { opacity: [1, 0.3, 1] } : { opacity: 1 }} transition={{ repeat: Infinity, duration: 1.6 }} />{label}</span>
    </div>

    {otherName ? <div className="mt-5 text-center">
      <p className="text-muted">A timer is active for <span className="text-ink">{otherName}</span>. Only one timer can run at a time.</p>
      <button onClick={onOpenOther} className="mt-3 w-full h-12 rounded-xl border border-line text-neon">Open {otherName}’s timer</button>
    </div> : <>
      <p aria-live="off" aria-label={`Elapsed ${fmt.duration(Math.floor(sec / 60))}`} className="mt-5 text-center font-mono text-6xl tabular-nums tracking-tight" style={{ color: status === 'paused' ? '#9299A5' : undefined }}>{core.clockText(sec)}</p>
      <div className="mt-5 flex gap-3">
        <AnimatePresence mode="popLayout" initial={false}>
          {!timer && <motion.div key="idle" className="flex flex-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Btn kind="blue" label="Start timer" onClick={() => act(() => tracking.startTimer(routine.id))}><Play size={20} />Start</Btn></motion.div>}
          {timer?.status === 'running' && <motion.div key="run" className="flex flex-1 gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Btn label="Pause timer" onClick={() => act(() => tracking.pauseTimer())}><Pause size={20} />Pause</Btn>
            <Btn label="Stop and save" onClick={stop}><Square size={18} />Stop</Btn></motion.div>}
          {timer?.status === 'paused' && <motion.div key="pause" className="flex flex-1 gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Btn kind="blue" label="Resume timer" onClick={() => act(() => tracking.resumeTimer())}><Play size={20} />Resume</Btn>
            <Btn label="Stop and save" onClick={stop}><Square size={18} />Stop</Btn></motion.div>}
        </AnimatePresence>
      </div>
      {timer && <button onClick={() => { fromSummary.current = false; setDialog('discard') }} className="mt-2 w-full text-sm text-orange-400">Discard timer</button>}
    </>}
    {error && !dialog && <p role="alert" className="mt-3 text-center text-sm text-orange-400">{error}</p>}

    <div className="mt-4 border-t border-line pt-3">
      <div className="flex justify-between font-mono text-sm"><span className="text-muted font-sans">Today</span>
        <span style={done ? { color: NEON } : undefined}>{fmt.duration(invested)} / {fmt.duration(routine.dailyTargetMinutes)} · {Math.min(pct, 999)}%</span></div>
      <div className="mt-2 h-1.5 overflow-hidden rounded bg-deep"><div className="h-full rounded transition-[width] duration-500" style={{ width: Math.min(100, pct) + '%', background: done ? NEON : routine.accentColor }} /></div>
    </div>

    {summary && <div className="fixed inset-0 z-40 bg-black/80 grid place-items-center p-6">
      <motion.div role="alertdialog" aria-modal aria-label="Session summary" initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-full max-w-sm rounded-2xl border border-line bg-raise p-5">
        <h2 className="text-lg font-semibold">Save this session?</h2>
        <p className="text-sm text-muted">{routine.name}</p>
        <dl className="mt-3 space-y-1 text-sm">{[['Started', fmt.clock(summary.start)], ['Ended', fmt.clock(summary.end)], ['Tracked', fmt.hm(Math.floor(summary.s / 60)) + ' ' + (summary.s % 60) + 's'],
          ['Paused', fmt.duration(Math.floor(summary.paused / 60)) + ' ' + (summary.paused % 60) + 's'], ['Today after saving', `${fmt.duration(summary.after)} of ${fmt.duration(routine.dailyTargetMinutes)} (${an.percentOfTarget(summary.after, routine.dailyTargetMinutes)}%)`]].map(([k, v]) =>
          <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="font-mono text-right">{v}</dd></div>)}</dl>
        {summary.s < core.MIN_SAVE_SECONDS && <p className="mt-3 text-sm text-muted">Sessions under 1 minute can’t be saved.</p>}
        {error && <p role="alert" className="mt-3 text-sm text-orange-400">{error}</p>}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button className="rounded-xl border border-line" onClick={keepGoing}>{resumeAfter.current ? 'Keep going' : 'Close'}</button>
          <button className="rounded-xl bg-blue font-semibold text-white" onClick={save}>Save session</button></div>
        <button className="mt-2 w-full text-sm text-orange-400" onClick={() => { setError(''); fromSummary.current = true; setDialog('discard') }}>Discard instead</button>
      </motion.div></div>}
    {dialog === 'discard' && <Dialog title="Discard this timer?" text="The time tracked in this session won’t be saved, and nothing is added to your history."
      confirm="Discard" cancel="Keep timer" onCancel={cancelDiscard} onConfirm={discard} />}
  </section>
}
