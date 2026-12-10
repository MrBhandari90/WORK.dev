import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { motion } from 'motion/react'
import { Preferences } from '@capacitor/preferences'
import { ArrowLeft } from 'lucide-react'
import { Button, Chip, Dialog } from '../components/ui'
import { CATEGORIES, iconFor } from '../components/icons'
import * as api from '../services/routines'
import type { AppData, Routine, RoutineInput } from '../types'

const DRAFT = 'workdev.draft'
const COLORS = { 'Electric blue': '#2563EB', 'Neon yellow': '#DFFF00', Green: '#22C55E', Cyan: '#22D3EE', Orange: '#F97316', White: '#F5F7FA' }
const SCHEDULES = { daily: 'Every day', weekdays: 'Weekdays', weekends: 'Weekends', custom: 'Custom days' } as const
const DAYS = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']] as const
const blank: RoutineInput = { name: '', icon: 'Target', description: '', dailyTargetMinutes: 60, schedule: { type: 'daily', days: api.PRESET_DAYS.daily }, reminder: { enabled: false, time: null }, accentColor: '#2563EB' }

const Section = ({ title, hint, error, children }: { title: string; hint?: string; error?: string; children: ReactNode }) =>
  <section className="rounded-2xl border border-line bg-panel p-4">
    <h2 className="font-semibold">{title}</h2>{hint && <p className="text-sm text-muted">{hint}</p>}
    <div className="mt-3">{children}</div>{error && <p role="alert" className="mt-2 text-sm text-orange-400">{error}</p>}
  </section>

export default function RoutineForm({ routine, preset, all, back, onDone }: { preset?: Partial<RoutineInput>; routine?: Routine; all: Routine[]; back: RefObject<(() => void) | null>; onDone: (d: AppData | null, msg?: string) => void }) {
  const initial: RoutineInput = routine ?? { ...blank, ...preset }, key = routine?.id ?? 'new'
  const [f, setF] = useState(initial)
  const [category, setCategory] = useState(() => (Object.keys(CATEGORIES) as (keyof typeof CATEGORIES)[]).find(c => f.icon in CATEGORIES[c]) ?? 'Personal')
  const [custom, setCustom] = useState(false)
  const [tried, setTried] = useState(false)
  const [dialog, setDialog] = useState<'discard' | 'delete' | null>(null)
  const [failure, setFailure] = useState('')
  const busy = useRef(false), touched = useRef(false)
  const set = (p: Partial<RoutineInput>) => { touched.current = true; setF(x => ({ ...x, ...p })) }
  const errors = api.validate(f, all, routine?.id), shown = tried ? errors : {}
  const dirty = (Object.keys(blank) as (keyof RoutineInput)[]).some(k => JSON.stringify(f[k]) !== JSON.stringify(initial[k]))

  // The draft survives Android killing the app; it is cleared on save or discard.
  useEffect(() => { Preferences.get({ key: DRAFT }).then(({ value }) => {
    try { const d = JSON.parse(value ?? 'null'); if (d?.key === key && !touched.current) setF({ ...blank, ...d.input }) } catch { /* ignore a bad draft */ }
  }) }, [key])
  useEffect(() => { if (touched.current) Preferences.set({ key: DRAFT, value: JSON.stringify({ key, input: f }) }) }, [f, key])

  const leave = (d: AppData | null, msg?: string) => { touched.current = false; Preferences.remove({ key: DRAFT }); onDone(d, msg) }
  const goBack = () => dialog ? setDialog(null) : dirty ? setDialog('discard') : leave(null)
  back.current = goBack
  const run = async (job: () => Promise<AppData>, msg: string) => {
    if (busy.current) return
    busy.current = true
    try { leave(await job(), msg) } catch (e) { setFailure((e as Error).message); setDialog(null) } finally { busy.current = false }
  }
  const submit = () => {
    setTried(true); setFailure('')
    if (Object.keys(errors).length) return setFailure('Check the highlighted fields.')
    run(() => routine ? api.updateRoutine(routine.id, f) : api.createRoutine(f), routine ? 'Changes saved' : 'Routine created')
  }
  const h = Math.floor(f.dailyTargetMinutes / 60), m = f.dailyTargetMinutes % 60
  const num = (v: string, max: number) => Math.min(max, Number(v.replace(/\D/g, '')))

  return <motion.main initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} className="min-h-dvh bg-black">
    <div className="safe-t safe-b max-w-md mx-auto px-5 space-y-3">
      <button aria-label="Back" onClick={goBack} className="grid place-items-center -ml-3"><ArrowLeft /></button>
      <header><h1 className="text-2xl font-semibold">{routine ? 'Edit Routine' : 'Create Routine'}</h1><p className="text-muted">Build a routine. Invest your time. Track your progress.</p></header>

      <Section title="Routine Name" error={shown.name}>
        <input className="field" aria-label="Routine name" placeholder="What do you want to work on?" maxLength={40} autoCapitalize="words" enterKeyHint="next" value={f.name} onChange={e => set({ name: e.target.value })} />
      </Section>

      <Section title="Choose an Icon" hint="Select an icon that represents your routine.">
        <div className="flex gap-2 overflow-x-auto pb-2">{(Object.keys(CATEGORIES) as (keyof typeof CATEGORIES)[]).map(c => <Chip key={c} on={c === category} onClick={() => setCategory(c)}>{c}</Chip>)}</div>
        <div className="grid grid-cols-5 gap-2">{Object.keys(CATEGORIES[category]).map(n => { const Icon = iconFor(n), on = f.icon === n
          return <motion.button key={n} whileTap={{ scale: 0.9 }} aria-label={n} aria-pressed={on} onClick={() => set({ icon: n })} className={`aspect-square grid place-items-center rounded-xl border ${on ? 'border-neon bg-neon/10 text-ink' : 'border-line text-muted'}`}><Icon size={22} /></motion.button> })}</div>
      </Section>

      <Section title="Description" error={shown.description}>
        <textarea className="field" aria-label="Description" rows={3} maxLength={200} placeholder="What is your goal for this routine?" value={f.description} onChange={e => set({ description: e.target.value })} />
        <p className="text-right text-xs text-muted">{f.description.length}/200</p>
      </Section>

      <Section title="Daily Time Target" hint="How much time do you want to invest in this routine each day?" error={shown.target}>
        <div className="flex flex-wrap gap-2">{[15, 30, 45, 60, 90, 120].map(v => <Chip key={v} on={!custom && f.dailyTargetMinutes === v} onClick={() => { setCustom(false); set({ dailyTargetMinutes: v }) }}>{v < 60 ? `${v}m` : `${v / 60 | 0}h${v % 60 ? ' 30m' : ''}`}</Chip>)}
          <Chip on={custom || ![15, 30, 45, 60, 90, 120].includes(f.dailyTargetMinutes)} onClick={() => setCustom(true)}>Custom</Chip></div>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm text-muted">
          <label>Hours<input className="field" inputMode="numeric" value={h} onFocus={e => e.target.select()} onChange={e => set({ dailyTargetMinutes: num(e.target.value, 16) * 60 + m })} /></label>
          <label>Minutes<input className="field" inputMode="numeric" value={m} onFocus={e => e.target.select()} onChange={e => set({ dailyTargetMinutes: h * 60 + num(e.target.value, 59) })} /></label>
        </div>
      </Section>

      <Section title="Schedule" hint="When do you want to work on this routine?" error={shown.schedule}>
        <div className="flex flex-wrap gap-2">{(Object.keys(SCHEDULES) as (keyof typeof SCHEDULES)[]).map(t => <Chip key={t} on={f.schedule.type === t} onClick={() => set({ schedule: { type: t, days: t === 'custom' ? f.schedule.days : api.PRESET_DAYS[t] } })}>{SCHEDULES[t]}</Chip>)}</div>
        <div className="mt-3 flex flex-wrap gap-2">{DAYS.map(([n, label]) => { const on = f.schedule.days.includes(n)
          return f.schedule.type === 'custom'
            ? <Chip key={n} on={on} onClick={() => set({ schedule: { type: 'custom', days: on ? f.schedule.days.filter(d => d !== n) : [...f.schedule.days, n] } })}>{label}</Chip>
            : <span key={n} className={`text-xs ${on ? 'text-neon' : 'text-muted opacity-50'}`}>{label.slice(0, 3)}</span> })}</div>
      </Section>

      <details className="rounded-2xl border border-line bg-panel p-4">
        <summary className="font-semibold min-h-11 content-center">Daily Reminder</summary>
        <p className="text-sm text-muted">Get a reminder to work on this routine. Your choice is saved, but notifications are not sent yet.</p>
        <label className="flex items-center justify-between min-h-11">Enable reminder<input type="checkbox" className="size-5 accent-neon" checked={f.reminder.enabled} onChange={e => set({ reminder: { enabled: e.target.checked, time: f.reminder.time ?? '09:00' } })} /></label>
        {f.reminder.enabled && <input type="time" aria-label="Reminder time" className="field" value={f.reminder.time ?? ''} onChange={e => set({ reminder: { enabled: true, time: e.target.value || null } })} />}
        {shown.reminder && <p role="alert" className="text-sm text-orange-400">{shown.reminder}</p>}
      </details>

      <Section title="Accent Color">
        <div className="flex justify-between">{Object.entries(COLORS).map(([n, c]) => <button key={c} aria-label={n} aria-pressed={f.accentColor === c} onClick={() => set({ accentColor: c })} className={`grid place-items-center rounded-full border-2 ${f.accentColor === c ? 'border-neon' : 'border-transparent'}`}><span className="size-7 rounded-full" style={{ background: c }} /></button>)}</div>
      </Section>

      {failure && <p role="alert" className="text-orange-400">{failure}</p>}
      <Button onClick={submit}>{routine ? 'Save changes' : 'Create Routine'}</Button>
      {routine && <div className="grid grid-cols-2 gap-3">
        <button className="rounded-xl border border-line" onClick={() => dirty ? setFailure('Save or discard your changes before archiving.') : run(() => api.archiveRoutine(routine.id), 'Routine archived')}>Archive</button>
        <button className="rounded-xl border border-orange-500 text-orange-400" onClick={() => setDialog('delete')}>Delete Routine</button></div>}
      <div className="h-6" />
    </div>
    {dialog === 'discard' && <Dialog title="Discard changes?" text="Your unsaved changes will be lost." cancel="Keep editing" confirm="Discard" onCancel={() => setDialog(null)} onConfirm={() => leave(null)} />}
    {dialog === 'delete' && routine && <Dialog title="Delete this routine?" text="This will permanently delete the routine and its associated tracking history. This action cannot be undone." confirm="Delete permanently" onCancel={() => setDialog(null)} onConfirm={() => run(() => api.deleteRoutine(routine.id), 'Routine deleted')} />}
  </motion.main>
}
