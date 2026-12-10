import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowLeft } from 'lucide-react'
import { Button } from './ui'
import { useBackLayer } from '../hooks/useBack'
import * as tracking from '../services/tracking'
import * as core from '../services/timer'
import * as fmt from '../services/format'
import type { Routine } from '../types'

const pad = (n: number) => String(n).padStart(2, '0')
const todayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Full-screen form for adding or editing a manual session. All rules live in services/timer.ts. */
export default function ManualSessionSheet({ routine, edit, onClose, onSaved }: {
  routine: Routine; edit?: { id: string; input: core.ManualInput }; onClose: () => void; onSaved: (msg: string) => void
}) {
  const now = new Date()
  const [f, setF] = useState<core.ManualInput>(edit?.input ?? { date: todayKey(now), start: '', end: '', notes: '' })
  const [error, setError] = useState('')
  const busy = useRef(false)
  useBackLayer(true, onClose)
  const set = (p: Partial<core.ManualInput>) => { setError(''); setF(x => ({ ...x, ...p })) }

  // Live preview of the duration, using the same parser that will validate on save.
  let preview = '', overnight = false
  try { const p = core.parseManual(f, new Date()); preview = fmt.duration(p.minutes); overnight = p.end.getDate() !== p.start.getDate() } catch { /* shown on save */ }

  const submit = async () => {
    if (busy.current) return
    busy.current = true; setError('')
    try {
      if (edit) await tracking.updateManualSession(edit.id, f); else await tracking.createManualSession(routine.id, f)
      onSaved(edit ? 'Session updated' : 'Session added')
    } catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t save this session.') } finally { busy.current = false }
  }
  return <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="fixed inset-0 z-40 overflow-y-auto bg-black">
    <div className="safe-t safe-b max-w-md mx-auto px-5 pb-10 space-y-4">
      <button aria-label="Back" onClick={onClose} className="grid place-items-center -ml-3"><ArrowLeft /></button>
      <header><h1 className="text-2xl font-semibold">{edit ? 'Edit session' : 'Add time manually'}</h1><p className="text-muted">{routine.name}</p></header>
      <label className="block text-sm text-muted">Date
        <input type="date" className="field mt-1 font-mono" max={todayKey(now)} value={f.date} onChange={e => set({ date: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm text-muted">Start time<input type="time" className="field mt-1 font-mono" value={f.start} onChange={e => set({ start: e.target.value })} /></label>
        <label className="block text-sm text-muted">End time<input type="time" className="field mt-1 font-mono" value={f.end} onChange={e => set({ end: e.target.value })} /></label>
      </div>
      <p className="font-mono text-sm text-muted min-h-5">{preview && `Duration: ${preview}`}{overnight && ' · ends the next day'}</p>
      <label className="block text-sm text-muted">Notes (optional)
        <textarea className="field mt-1" rows={3} maxLength={core.MAX_NOTES} enterKeyHint="done" placeholder="What did you work on?" value={f.notes ?? ''} onChange={e => set({ notes: e.target.value })} />
        <span className="block text-right text-xs">{(f.notes ?? '').length}/{core.MAX_NOTES}</span></label>
      {error && <p role="alert" className="text-orange-400">{error}</p>}
      <Button onClick={submit}>{edit ? 'Save changes' : 'Save session'}</Button>
    </div>
  </motion.div>
}
