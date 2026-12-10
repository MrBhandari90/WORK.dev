import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { App as Native } from '@capacitor/app'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { House, ChartNoAxesColumn, Settings } from 'lucide-react'
import ShapeWaves from './components/ShapeWaves'
import { Button } from './components/ui'
import Splash from './pages/Splash'
import Home from './pages/Home'
import RoutineForm from './pages/RoutineForm'
import { LocalNotifications } from '@capacitor/local-notifications'
import { rescheduleAll } from './services/notifications'
import { subscribe } from './services/tracking'
import { load } from './services/storage'
import { applyTheme, setPrefs } from './services/preferences'
import { MotionConfig } from 'motion/react'
import RoutineDashboard from './pages/RoutineDashboard'
import { LIMIT_MESSAGE } from './services/routines'
import { MAX_ROUTINES } from './services/storage'
import { useApp } from './hooks/useApp'
const Analytics = lazy(() => import('./pages/Analytics'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const Onboarding = lazy(() => import('./pages/Onboarding'))
const tabs = [['Home', House], ['Analytics', ChartNoAxesColumn], ['Settings', Settings]] as const
type Tab = typeof tabs[number][0]
export default function App() {
  const { data, setData, error, init } = useApp()
  const [shown, setShown] = useState(false)
  const [tab, setTab] = useState<Tab>('Home')
  const [notice, setNotice] = useState<string | null>(null)
  const [form, setForm] = useState<{ id?: string; name?: string } | null>(null)
  const [step, setStep] = useState(0)
  const [replay, setReplay] = useState(false)
  const [dash, setDash] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const back = useRef<(() => void) | null>(null)
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2500); return () => clearTimeout(t) }, [toast])
  const add = () => data!.routines.filter(r => !r.isArchived).length >= MAX_ROUTINES ? setNotice('Routine limit reached. ' + LIMIT_MESSAGE) : setForm({})
  const state = useRef({ tab, notice }); state.current = { tab, notice }
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const sub = Native.addListener('backButton', () => {
      if (back.current) back.current()
      else if (state.current.notice) setNotice(null)
      else if (state.current.tab !== 'Home') setTab('Home')
      else Native.exitApp()
    })
    return () => { sub.then(s => s.remove()) }
  }, [])
  const ready = data && shown
  const [calendar, setCalendar] = useState(false)
  // Timer and session writes refresh app data, which also replans notifications.
  useEffect(() => subscribe(() => { load().then(setData).catch(() => {}) }), [])
  useEffect(() => {
    if (!data) return
    const run = () => { if (!document.hidden) rescheduleAll() }
    rescheduleAll(); document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [data])
  useEffect(() => {
    if (!ready || !Capacitor.isNativePlatform()) return
    const sub = LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
      const { routineId, open } = notification.extra ?? {}
      load().then(d => {
        setData(d); setForm(null); setDash(null); setCalendar(open === 'summary')
        if (open === 'summary') setTab('Analytics')
        else { setTab('Home'); if (d.routines.some(r => r.id === routineId && !r.isArchived)) setDash(routineId) }
      }).catch(() => {})
    })
    return () => { sub.then(s => s.remove()) }
  }, [!!ready])
  const p = setPrefs(data?.preferences ?? {})
  useEffect(() => {
    if (!data) return
    const system = matchMedia('(prefers-color-scheme: light)')
    document.documentElement.classList.toggle('no-motion', !p.motion)
    const paint = () => {
      applyTheme()
      if (Capacitor.isNativePlatform()) SystemBars.setStyle({ style: document.documentElement.dataset.theme === 'light' ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {})
    }
    paint(); system.addEventListener('change', paint)
    return () => system.removeEventListener('change', paint)
  }, [data, p.theme, p.motion])
  // After a restart, reopen the routine that still has a running or paused timer.
  const restored = useRef(false)
  useEffect(() => {
    if (restored.current || !data || !shown || !data.onboarded) return
    restored.current = true
    const t = data.activeTimer
    if (t && data.routines.some(r => r.id === t.routineId && !r.isArchived)) setDash(t.routineId)
  }, [data, shown])
  // The dashboard shows only while its routine exists and is active (edit/archive/delete can change that).
  const dashRoutine = data && dash ? data.routines.find(r => r.id === dash && !r.isArchived) : undefined
  useEffect(() => { if (dash && data && !dashRoutine) setDash(null) }, [dash, data, dashRoutine])
  return <MotionConfig reducedMotion={p.motion ? 'user' : 'always'} transition={{ duration: 0.2, ease: 'easeOut' }}>
    <ShapeWaves calm={!p.motion} />
    <AnimatePresence>{!ready && <Splash error={error} retry={init} onShown={() => setShown(true)} />}</AnimatePresence>
    <Suspense fallback={<p role="status" className="safe-t text-center text-muted">Loading…</p>}>{ready && (form ?
      <RoutineForm preset={form.name ? { name: form.name } : undefined} routine={data.routines.find(r => r.id === form.id)} all={data.routines} back={back}
        onDone={(d, msg) => { back.current = null; if (d) setData(d); if (msg) setToast(msg); setForm(null); if (d && step === 5) setStep(6) }} /> : !data.onboarded || replay ?
      <Onboarding data={data} step={step} replay={replay} back={back} setStep={setStep} onData={setData} onCreate={name => setForm({ name })}
        onFinish={() => { back.current = null; setReplay(false); setStep(0); setTab('Home') }} /> : <>
      <motion.main key={tab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="safe-t max-w-md mx-auto px-5 pb-44">
        {dashRoutine ? <RoutineDashboard key={dashRoutine.id} routine={dashRoutine} routines={data.routines} back={back} onOpenRoutine={setDash} onToast={setToast} onBack={() => setDash(null)} onEdit={() => setForm({ id: dashRoutine.id })}
          onChanged={(d, msg) => { setData(d); setDash(null); setToast(msg) }} />
          : tab === 'Home' ? <Home data={data} onSettings={() => setTab('Settings')}
          onAdd={add} onOpen={setDash} onSuggest={name => data.routines.filter(r => !r.isArchived).length >= MAX_ROUTINES ? add() : setForm({ name })} />
          : tab === 'Settings' ? <SettingsPage onReplay={() => { setStep(0); setReplay(true) }} data={data} onChange={setData} onCleared={d => { setData(d); setTab('Home'); setToast('All data cleared') }} />
          : tab === 'Analytics' ? <Analytics key={String(calendar)} initial={data} calendar={calendar} />
          : <div className="pt-24 text-center"><h1 className="text-2xl font-semibold">{tab}</h1><p className="mt-2 text-muted">Not built yet. It is planned for a future part.</p></div>}
      </motion.main>
      <nav className="safe-b fixed bottom-0 inset-x-0 bg-black border-t border-line">
        <div className="max-w-md mx-auto grid grid-cols-3">{tabs.map(([name, Icon]) =>
          <button key={name} onClick={() => { setTab(name); setDash(null); setCalendar(false) }} aria-current={tab === name ? 'page' : undefined} className={`relative h-16 grid place-content-center justify-items-center gap-1 text-xs ${tab === name ? 'text-neon' : 'text-muted'}`}>
            {tab === name && <motion.span layoutId="nav" className="absolute top-0 inset-x-10 h-0.5 bg-neon" />}<Icon size={20} />{name}</button>)}</div>
      </nav>
    </>)}</Suspense>
    {toast && <motion.p role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed bottom-40 inset-x-6 mx-auto max-w-sm z-30 rounded-xl border border-neon bg-raise p-3 text-center">{toast}</motion.p>}
    {notice && <div className="fixed inset-0 z-40 bg-black/80 grid place-items-center p-6" onClick={() => setNotice(null)}>
      <div role="dialog" aria-modal className="w-full max-w-sm rounded-2xl border border-line bg-raise p-5"><p className="mb-4">{notice}</p><Button onClick={() => { setNotice(null); setTab('Home') }}>Return to Home</Button></div></div>}
  </MotionConfig>
}
