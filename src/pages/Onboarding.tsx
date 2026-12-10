import { useEffect, useState, type RefObject } from 'react'
import { motion } from 'motion/react'
import type { AppData } from '../types'
import { mutate } from '../services/routines'
import { readOnboarding, suggestions } from '../services/onboarding'
import { Brand, Button, Chip, Grid } from '../components/ui'
import Personalize from '../components/Personalize'

const card = 'rounded-xl border border-line bg-panel p-3'
const slides = [
  ['Make time for what matters.', 'Create routines around the things you want to improve. Set daily targets and build your own schedule.',
    <div className="space-y-2">{['</> Coding', '▤ Reading', '◎ Exercise'].map(t => <p key={t} className={`${card} border-l-blue border-l-4`}>{t}</p>)}</div>],
  ['Every minute counts.', 'Use the timer or add time manually. Keep track of the effort you invest in each routine.',
    <div className={`${card} text-center`}><p className="font-mono text-5xl">00:25:00</p><p className="mt-3 text-blue">❚❚ Pause&emsp;▶ Resume</p></div>],
  ['Progress you can actually see.', 'Explore contribution charts, consistency streaks, productivity trends, and personal records.',
    <><Grid art /><div className="mt-3 flex h-16 items-end gap-2">{[30, 55, 40, 70, 100].map((h, i) => <span key={h} className={`flex-1 rounded ${i === 4 ? 'bg-neon' : 'bg-blue'}`} style={{ height: h + '%' }} />)}</div></>],
] as const

/** Steps: 0 welcome, 1–3 slides, 4 personalize, 5 first routine, 6 done. */
export default function Onboarding({ data, step, replay, back, setStep, onData, onCreate, onFinish }: { data: AppData; step: number; replay: boolean; back: RefObject<(() => void) | null>; setStep: (n: number) => void; onData: (d: AppData) => void; onCreate: (name?: string) => void; onFinish: () => void }) {
  const [answers, setAnswers] = useState(() => readOnboarding(data.preferences))
  const [error, setError] = useState('')
  useEffect(() => {
    back.current = step > 0 ? () => setStep(step === 6 && replay ? 4 : step - 1) : replay ? onFinish : null
    return () => { back.current = null }
  })
  const save = (next: () => void, done: boolean) => mutate(d => ({ ...d, onboarded: d.onboarded || done, preferences: { ...d.preferences, onboarding: { ...answers, completedAt: done ? new Date().toISOString() : answers.completedAt } } }))
    .then(d => { onData(d); next() }).catch(() => setError('Could not save. Please try again.'))
  const skip = () => save(onFinish, true)
  const slide = step >= 1 && step <= 3 ? slides[step - 1] : null
  const ideas = suggestions(answers.interests, data.routines).slice(0, 6)
  return <main className="safe-t safe-b min-h-dvh max-w-md mx-auto px-6 flex flex-col">
    <div className="flex items-center justify-between"><Brand />{step < 6 && <button className="text-sm text-muted" onClick={skip}>{step >= 1 && step <= 3 ? 'Skip introduction' : 'Skip'}</button>}</div>
    <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} className="flex-1 flex flex-col justify-center py-6">
      {step === 0 && <><h1 className="text-4xl font-semibold">WORK.dev</h1><p className="mt-2 text-neon">Track. Improve. Repeat.</p><p className="mt-4 text-muted">Your time is valuable. Build better routines, track your effort, and see how far you can go.</p></>}
      {slide && <><div className="mb-8" aria-hidden>{slide[2]}</div><h1 className="text-3xl font-semibold">{slide[0]}</h1><p className="mt-3 text-muted">{slide[1]}</p>
        <p className="mt-5 text-center text-blue" aria-label={`Page ${step} of 3`}>{[1, 2, 3].map(n => n === step ? '●' : '○').join(' ')}</p></>}
      {step === 4 && <><h1 className="text-2xl font-semibold">Make it yours</h1><p className="text-sm text-muted">Every question is optional.</p><Personalize value={answers} onChange={setAnswers} /></>}
      {step === 5 && <><h1 className="text-3xl font-semibold">Let’s create your first routine.</h1>{ideas.length > 0 && <><p className="mt-4 text-muted">Start from a suggestion. You can edit it before saving.</p><div className="mt-2 flex flex-wrap gap-2">{ideas.map(n => <Chip key={n} on={false} onClick={() => onCreate(n)}>{n}</Chip>)}</div></>}</>}
      {step === 6 && <><h1 className="text-3xl font-semibold">Your journey starts here.</h1><p className="mt-3 text-muted">Build consistency one session at a time.</p></>}
      {error && <p role="alert" className="mt-3 text-orange-500">{error}</p>}
    </motion.div>
    <div className="pb-5 space-y-2">
      <Button onClick={() => step === 4 ? save(() => setStep(replay || data.routines.some(r => !r.isArchived) ? 6 : 5), false) : step === 5 ? onCreate() : step === 6 ? save(onFinish, true) : setStep(step + 1)}>
        {step === 0 || step === 3 ? 'Get Started' : step === 5 ? 'Create My First Routine' : step === 6 ? 'Go to Dashboard' : 'Next'}</Button>
      {step === 5 && <button className="w-full text-muted" onClick={() => setStep(6)}>I’ll Do This Later</button>}
      {step > 0 && step < 5 && <button className="w-full text-muted" onClick={() => setStep(step - 1)}>Back</button>}
    </div>
  </main>
}
