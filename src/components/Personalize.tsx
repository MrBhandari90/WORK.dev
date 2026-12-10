import { useState } from 'react'
import { INTERESTS, STYLES, type Onboarding } from '../services/onboarding'
import { Chip } from './ui'

export default function Personalize({ value: v, onChange }: { value: Onboarding; onChange: (v: Onboarding) => void }) {
  const times = [30, 60, 120, 180, 240]
  const [custom, setCustom] = useState(v.dailyAvailableMinutes !== null && !times.includes(v.dailyAvailableMinutes))
  const [text, setText] = useState(String(v.dailyAvailableMinutes ?? ''))
  const set = (c: Partial<Onboarding>) => onChange({ ...v, ...c })
  const row = 'flex flex-wrap gap-2 mt-2'
  return <>
    <h3 className="mt-5 font-semibold">What would you like to work on?</h3>
    <div className={row}>{Object.keys(INTERESTS).map(i => <Chip key={i} on={v.interests.includes(i)} onClick={() => set({ interests: v.interests.includes(i) ? v.interests.filter(x => x !== i) : [...v.interests, i] })}>{i}</Chip>)}</div>
    <h3 className="mt-5 font-semibold">How much time can you realistically invest each day?</h3>
    <div className={row}>{times.map(m => <Chip key={m} on={!custom && v.dailyAvailableMinutes === m} onClick={() => { setCustom(false); set({ dailyAvailableMinutes: v.dailyAvailableMinutes === m ? null : m }) }}>{m === 30 ? '30 min' : `${m / 60}h`}</Chip>)}
      <Chip on={custom} onClick={() => { setText(''); setCustom(!custom); set({ dailyAvailableMinutes: null }) }}>Custom</Chip></div>
    {custom && <input className="field mt-2" type="number" inputMode="numeric" min="1" max="1440" aria-label="Minutes per day" placeholder="Minutes per day" value={text} onChange={e => { setText(e.target.value); const n = Math.floor(+e.target.value); set({ dailyAvailableMinutes: n > 0 && n <= 1440 ? n : null }) }} />}
    <h3 className="mt-5 font-semibold">What keeps you motivated?</h3>
    <div className={row}>{Object.entries(STYLES).map(([k, t]) => <Chip key={k} on={v.motivationStyle === k} onClick={() => set({ motivationStyle: v.motivationStyle === k ? null : k as Onboarding['motivationStyle'] })}>{t}</Chip>)}</div>
  </>
}
