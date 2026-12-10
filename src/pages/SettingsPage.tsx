import { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import type { AppData } from '../types'
import * as B from '../services/backup'
import { mutate } from '../services/routines'
import { emptyData } from '../services/storage'
import { readPrefs, type Prefs } from '../services/preferences'
import { hm, shortDate } from '../services/format'
import { Dialog } from '../components/ui'
import NotificationSettings from '../components/NotificationSettings'
import Personalize from '../components/Personalize'
import { readOnboarding } from '../services/onboarding'
import Archived from './Archived'

const RECOVERY = 'workdev.recovery'
const total = (list: { durationMinutes: number; status: string }[]) => hm(list.reduce((n, s) => n + (s.status === 'completed' ? s.durationMinutes : 0), 0))
const Row = ({ k, v }: { k: string; v: string | number }) => <p className="flex justify-between gap-3 border-b border-line py-2 text-sm"><span className="text-muted">{k}</span><span className="font-mono text-right">{v}</span></p>
const Title = ({ children }: { children: string }) => <h2 className="mt-8 mb-2 text-lg font-semibold">{children}</h2>
const Action = ({ onClick, children }: { onClick: () => void; children: string }) => <button className="w-full border-b border-line py-3 text-left" onClick={onClick}>{children}</button>

export default function SettingsPage({ data, onChange, onCleared, onReplay }: { onReplay: () => void; data: AppData; onChange: (d: AppData) => void; onCleared: (d: AppData) => void }) {
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<B.Backup | null>(null)
  const [confirm, setConfirm] = useState<'replace' | 'clear' | null>(null)
  const p = readPrefs(data.preferences)
  const run = (job: () => Promise<unknown>) => { setMessage(''); job().catch(e => setMessage(/cancel/i.test(e.message) ? 'Cancelled. Nothing changed.' : 'Failed: ' + e.message)) }
  const update = (change: Partial<Prefs>) => run(async () => onChange(await mutate(d => ({ ...d, preferences: { ...d.preferences, ...change } }))))
  const backup = () => run(async () => {
    const fresh = await mutate(d => d)
    const { json, skipped } = B.exportAllData(fresh)
    const name = `workdev-backup-${new Date().toLocaleDateString('en-CA')}.json`
    if (Capacitor.isNativePlatform()) {
      const { uri } = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 })
      await Share.share({ title: name, files: [uri] })
    } else {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name; a.click()
    }
    onChange(await mutate(d => ({ ...d, preferences: { ...d.preferences, lastBackup: new Date().toISOString() } })))
    setMessage(`Backup handed off. Check that it was saved.${skipped ? ` ${skipped} unreadable sessions were left out.` : ''}`)
  })
  const apply = (mode: 'merge' | 'replace') => run(async () => {
    const b = pending!
    if (mode === 'replace') await Preferences.set({ key: RECOVERY, value: B.exportAllData(await mutate(d => d)).json })
    onChange(await mutate(d => mode === 'merge' ? B.mergeBackup(d, b) : B.replaceAllData(d, b)))
    setPending(null); setMessage(mode === 'merge' ? 'Backup merged.' : 'Data replaced.')
  })
  const clear = () => run(async () => {
    const d = await mutate(() => ({ ...emptyData, onboarded: true }))
    for (const key of [RECOVERY, 'workdev.corrupt', 'workdev.corrupt-timer', 'workdev.notified']) await Preferences.remove({ key })
    if (Capacitor.isNativePlatform()) for (const f of (await Filesystem.readdir({ path: '', directory: Directory.Cache })).files)
      if (f.name.startsWith('workdev-backup-')) await Filesystem.deleteFile({ path: f.name, directory: Directory.Cache })
    onCleared(d)
  })
  const select = <K extends keyof Prefs>(label: string, key: K, options: [Prefs[K], string][]) =>
    <label className="flex items-center justify-between gap-3 border-b border-line py-2">{label}
      <select className="field !w-40" value={String(p[key])} onChange={e => update({ [key]: options.find(o => String(o[0]) === e.target.value)![0] })}>
        {options.map(([v, t]) => <option key={String(v)} value={String(v)}>{t}</option>)}</select></label>
  const archived = data.routines.filter(r => r.isArchived).length
  return <>
    <h1 className="text-2xl font-semibold">Settings</h1>
    <p className="text-muted">WORK.dev. Track. Improve. Repeat.</p>
    <Row k="Version" v={B.APP_VERSION} /><Row k="Storage" v="On this device" /><Row k="Theme" v={p.theme} />
    {message && <p role="status" className="mt-3 rounded-xl border border-blue p-3 text-sm">{message}</p>}
    <Title>Preferences</Title>
    {select('Theme', 'theme', [['dark', 'Dark'], ['light', 'Light'], ['system', 'System']])}
    {select('Week starts', 'weekStart', [[1, 'Monday'], [0, 'Sunday']])}
    {select('Time format', 'hour12', [[true, '12-hour'], [false, '24-hour']])}
    {select('Date format', 'dateFormat', [['DMY', 'DD/MM/YYYY'], ['MDY', 'MM/DD/YYYY'], ['YMD', 'YYYY-MM-DD']])}
    {select('Motion effects', 'motion', [[true, 'On'], [false, 'Off']])}
    <NotificationSettings data={data} onChange={onChange} />
    <Title>Personalization</Title>
    <Personalize value={readOnboarding(data.preferences)} onChange={v => run(async () => onChange(await mutate(d => ({ ...d, preferences: { ...d.preferences, onboarding: v } }))))} />
    <Action onClick={onReplay}>Replay introduction</Action>
    <Title>Data management</Title>
    <Row k="Active routines" v={data.routines.length - archived} /><Row k="Archived routines" v={archived} />
    <Row k="Completed sessions" v={data.sessions.filter(s => s.status === 'completed').length} /><Row k="Tracked time" v={total(data.sessions)} />
    <Row k="Data size" v={(new Blob([JSON.stringify(data)]).size / 1024).toFixed(1) + ' KB'} />
    <Row k="Last backup" v={p.lastBackup ? shortDate(new Date(p.lastBackup)) : 'Never'} />
    <Action onClick={backup}>Export or back up data</Action>
    <label className="block border-b border-line py-3">Import or restore backup
      <input type="file" accept=".json,application/json" className="mt-2 block w-full text-sm" onChange={e => { const input = e.target, file = input.files?.[0]; if (file) run(async () => { setPending(null); setPending(B.validateBackup(await file.text())); input.value = '' }) }} /></label>
    <Action onClick={() => run(async () => { const { value } = await Preferences.get({ key: RECOVERY }); if (!value) throw new Error('No recovery copy yet. One is made before replacing data.'); setPending(B.validateBackup(value)) })}>Open recovery copy</Action>
    {pending && <div className="mt-3 rounded-xl border border-line bg-panel p-3">
      <h3 className="font-semibold">Import preview</h3>
      <Row k="Routines" v={pending.routines.length} /><Row k="Archived" v={pending.routines.filter(r => r.isArchived).length} />
      <Row k="Sessions" v={pending.sessions.length} /><Row k="Tracked time" v={total(pending.sessions)} />
      <Row k="Exported" v={isNaN(Date.parse(pending.exportedAt)) ? 'Unknown' : shortDate(new Date(pending.exportedAt))} />
      <p className="mt-2 text-sm text-muted">Merge adds new records. Records already on this device are kept unchanged.</p>
      <Action onClick={() => apply('merge')}>Merge data</Action><Action onClick={() => setConfirm('replace')}>Replace all data</Action><Action onClick={() => setPending(null)}>Cancel</Action>
    </div>}
    <button className="w-full py-3 text-left text-orange-500" onClick={() => setConfirm('clear')}>Clear all data</button>
    <Title>Privacy</Title>
    <p className="text-sm text-muted">Routines and sessions are stored in this app on your device. WORK.dev sends them to no server. Android’s own device backup may copy app data, depending on your phone settings. Export saves a readable, unencrypted file wherever you send it. Clear all data removes records from the app, but not files you exported.</p>
    <div className="mt-8"><Archived data={data} onChange={onChange} /></div>
    {confirm === 'replace' && <Dialog title="Replace all data?" text="Your current routines, sessions and preferences will be replaced by the backup. A recovery copy is saved first." confirm="Replace" onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); apply('replace') }} />}
    {confirm === 'clear' && <Dialog title="Clear all data?" text="This permanently deletes all routines, sessions, any running timer, preferences and the recovery copy. To export first, press Cancel and choose Export." confirm="Delete everything" onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); clear() }} />}
  </>
}
