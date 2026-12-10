import { useState } from 'react'
import { Dialog } from '../components/ui'
import { deleteRoutine, restoreRoutine } from '../services/routines'
import type { AppData } from '../types'
export default function Archived({ data, onChange }: { data: AppData; onChange: (d: AppData) => void }) {
  const [doomed, setDoomed] = useState<string | null>(null)
  const [error, setError] = useState('')
  const run = (job: Promise<AppData>) => job.then(d => { setError(''); onChange(d) }).catch(e => setError(e.message))
  const list = data.routines.filter(r => r.isArchived)
  return <>
    <h2 className="mt-6 font-semibold">Archived routines</h2>
    {!list.length && <p className="text-muted">Nothing archived.</p>}
    {error && <p role="alert" className="text-orange-400">{error}</p>}
    <ul className="mt-3 space-y-2">{list.map(r => <li key={r.id} className="flex items-center gap-2 rounded-xl border border-line bg-panel p-3">
      <span className="flex-1 truncate">{r.name}</span>
      <button className="text-sm" onClick={() => run(restoreRoutine(r.id))}>Restore</button>
      <button className="text-sm text-orange-400" onClick={() => setDoomed(r.id)}>Delete</button></li>)}</ul>
    {doomed && <Dialog title="Delete this routine?" text="This will permanently delete the routine and its associated tracking history. This action cannot be undone." confirm="Delete permanently" onCancel={() => setDoomed(null)} onConfirm={() => { run(deleteRoutine(doomed)); setDoomed(null) }} />}
  </>
}
