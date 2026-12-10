import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Dialog } from './ui'
import { useBackLayer } from '../hooks/useBack'
import * as tracking from '../services/tracking'
import * as fmt from '../services/format'
import type { ValidSession } from '../services/analytics'

/** Details for one saved session, with edit (manual only) and delete (always confirmed). */
export default function SessionDetail({ routineName, session: s, onClose, onEdit, onDeleted }: {
  routineName: string; session: ValidSession; onClose: () => void; onEdit: () => void; onDeleted: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)
  useBackLayer(true, () => { if (confirm) setConfirm(false); else onClose() })
  const remove = async () => {
    if (busy.current) return
    busy.current = true
    try { await tracking.deleteSession(s.id); onDeleted() } catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t delete this session.'); setConfirm(false) } finally { busy.current = false }
  }
  const manual = s.source === 'manual'
  const rows: [string, string][] = [['Date', fmt.shortDate(s.start)], ['Started', fmt.clock(s.start)], ['Ended', fmt.clock(s.end) + (s.end.getDate() !== s.start.getDate() ? ' (next day)' : '')],
    ['Duration', fmt.duration(s.minutes)], ['Paused', fmt.duration(Math.floor(s.pausedSeconds / 60)) || '0m'], ['Type', manual ? 'Manual' : 'Timer'], ['Status', s.status === 'completed' ? 'Completed' : 'Cancelled']]
  return <>
  <div className="fixed inset-0 z-40 bg-black/80 grid place-items-center p-6" onClick={onClose}>
    <motion.div role="dialog" aria-modal aria-label="Session details" initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={e => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-line bg-raise p-5">
      <h2 className="text-lg font-semibold">{routineName} session</h2>
      <dl className="mt-3 space-y-1 text-sm">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="font-mono text-right">{v}</dd></div>)}</dl>
      {s.notes && <p className="mt-3 text-sm"><span className="text-muted">Notes: </span>{s.notes}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-orange-400">{error}</p>}
      <div className={`mt-4 grid gap-3 ${manual ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {manual && <button className="rounded-xl border border-line" onClick={onEdit}>Edit</button>}
        <button className="rounded-xl border border-orange-500 text-orange-400" onClick={() => setConfirm(true)}>Delete</button></div>
      <button className="mt-2 w-full text-sm text-muted" onClick={onClose}>Close</button>
    </motion.div>
  </div>
  {confirm && <Dialog title="Delete this session?" text="This removes the session from your history and updates your statistics, streaks and contribution graph. This action cannot be undone."
      confirm="Delete session" onCancel={() => setConfirm(false)} onConfirm={remove} />}
  </>
}
