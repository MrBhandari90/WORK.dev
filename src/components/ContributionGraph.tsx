import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Chip } from './ui'
import { addDays, describeDay, fromKey, getContributionLevels, toKey, weekdayOf, type DateRange, type Level } from '../services/analytics'
import * as fmt from '../services/format'
import type { Routine, TrackingSession } from '../types'

/** Blue scale, darker/dimmer → brighter/more prominent. Neon is reserved for selection and the record day. */
const COLORS = [0, 1, 2, 3, 4, 5].map(n => `var(--level-${n})`)
const NEON = '#DFFF00', CELL = 12, PITCH = 16, HEAD = 18
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

type View = 'last12' | number
export default function ContributionGraph({ routine, sessions, now, recordKey }: { routine: Routine; sessions: TrackingSession[]; now: Date; recordKey: string | null }) {
  const today = toKey(now), reduce = useReducedMotion()
  const [view, setView] = useState<View>('last12')
  const [picked, setPicked] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null)

  const range: DateRange = useMemo(() => view === 'last12' ? { from: addDays(today, -364), to: today }
    : { from: `${view}-01-01`, to: `${view}-12-31` < today ? `${view}-12-31` : today }, [view, today])
  const selected = picked && picked >= range.from! && picked <= range.to ? picked : null

  const { cells, labels, byKey } = useMemo(() => {
    const start = addDays(range.from!, -weekdayOf(range.from!)), end = addDays(range.to, 6 - weekdayOf(range.to))
    const cells: string[] = []
    for (let k = start; k <= end; k = addDays(k, 1)) cells.push(k)
    const byKey = new Map(getContributionLevels(sessions, routine, range, now).map(d => [d.key, d]))
    // Month label at the column containing the 1st; drop labels that would collide with the next one.
    const found: [number, string][] = []
    for (let c = 0; c * 7 < cells.length; c++) {
      const week = cells.slice(c * 7, c * 7 + 7).filter(k => k >= range.from! && k <= range.to)
      const first = week.find(k => k.endsWith('-01')) ?? (c === 0 ? week[0] : undefined)
      if (first) found.push([c, MONTHS[Number(first.slice(5, 7)) - 1]])
    }
    return { cells, byKey, labels: found.filter(([c], i) => i === found.length - 1 || found[i + 1][0] - c >= 3) }
  }, [sessions, routine, range, now])

  const years = useMemo(() => { const y0 = (new Date(routine.createdAt).getFullYear() || now.getFullYear()), out: number[] = []
    for (let y = now.getFullYear(); y >= Math.min(y0, now.getFullYear()); y--) out.push(y); return out }, [routine.createdAt, now])

  // Start at the most recent weeks; keep a navigated date on screen.
  useEffect(() => { const el = scroller.current; if (el) el.scrollLeft = el.scrollWidth }, [view])
  useEffect(() => {
    const el = scroller.current; if (!el || !selected) return
    const x = Math.floor(cells.indexOf(selected) / 7) * PITCH
    if (x < el.scrollLeft) el.scrollTo({ left: x - PITCH, behavior: 'smooth' })
    else if (x + PITCH > el.scrollLeft + el.clientWidth) el.scrollTo({ left: x - el.clientWidth + PITCH * 2, behavior: 'smooth' })
  }, [selected, cells])

  // One handler for the whole grid; the full 16px pitch is tappable, which is easier than 12px squares.
  const tap = (e: MouseEvent) => {
    const r = grid.current!.getBoundingClientRect()
    const col = Math.floor((e.clientX - r.left) / PITCH), row = Math.floor((e.clientY - r.top) / PITCH)
    const k = row >= 0 && row < 7 ? cells[col * 7 + row] : undefined
    if (k && k >= range.from! && k <= range.to) setPicked(k)
  }
  const step = (n: number) => { if (selected) setPicked(addDays(selected, n)) }
  const total = selected ? (byKey.get(selected) ?? { key: selected, minutes: 0, sessions: 0 }) : null
  const info = total && describeDay(routine, total, now)
  const active = [...byKey.values()].filter(d => d.sessions).length

  return <section aria-label="Consistency history">
    <h2 className="font-semibold">Consistency History</h2>
    <p className="text-sm text-muted">Every minute invested contributes to your progress.</p>
    <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Date range">
      <Chip on={view === 'last12'} onClick={() => setView('last12')}>Last 12 months</Chip>
      {years.map(y => <Chip key={y} on={view === y} onClick={() => setView(y)}>{y}</Chip>)}
    </div>

    <motion.div key={String(view)} initial={reduce ? false : { opacity: 0, clipPath: 'inset(0 0 100% 0)' }} animate={{ opacity: 1, clipPath: 'inset(0 0 0% 0)' }} transition={{ duration: 0.5, ease: 'easeOut' }}
      className="mt-3 rounded-2xl border border-line bg-panel p-3 min-w-0">
      <div className="flex">
        <div aria-hidden className="shrink-0 pr-2 font-mono text-[10px] leading-none text-muted" style={{ paddingTop: HEAD }}>
          {['', 'Mon', '', 'Wed', '', 'Fri', ''].map((d, i) => <div key={i} style={{ height: PITCH, lineHeight: CELL + 'px' }}>{d}</div>)}
        </div>
        <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto pb-2" style={{ overscrollBehaviorX: 'contain' }}>
          <div style={{ width: (cells.length / 7) * PITCH }}>
            <div aria-hidden className="relative font-mono text-[10px] text-muted" style={{ height: HEAD }}>
              {labels.map(([c, m]) => <span key={c} className="absolute" style={{ left: c * PITCH }}>{m}</span>)}
            </div>
            <div ref={grid} onClick={tap} role="img" aria-label={`${active} active days in this range. Tap a day for details.`}
              className="grid grid-flow-col cursor-pointer" style={{ gridTemplateRows: `repeat(7, ${CELL}px)`, gridAutoColumns: CELL + 'px', gap: PITCH - CELL }}>
              {cells.map(k => {
                const d = byKey.get(k)
                if (!d) return <span key={k} style={{ visibility: 'hidden' }} /> // padding or future: nothing to show, never "missed"
                const isRecord = k === recordKey, isSel = k === selected
                return <span key={k} className="rounded-[3px]" style={{ background: isRecord ? NEON : COLORS[d.level as Level],
                  boxShadow: d.level === 0 && !isRecord ? 'inset 0 0 0 1px var(--color-line)' : undefined, outline: isSel ? `2px solid var(--color-select)` : undefined, outlineOffset: 1 }} />
              })}
            </div>
          </div>
        </div>
      </div>
      <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-muted">
        <span>{active} active {active === 1 ? 'day' : 'days'}</span>
        <span className="flex items-center gap-1" aria-hidden>Less {COLORS.map(c => <span key={c} className="size-2.5 rounded-[3px]" style={{ background: c, boxShadow: c === COLORS[0] ? 'inset 0 0 0 1px var(--color-line)' : undefined }} />)} More
          <span className="ml-2 size-2.5 rounded-[3px]" style={{ background: NEON }} /> Record</span>
      </div>
    </motion.div>

    <div aria-live="polite" className="mt-3">
      <AnimatePresence mode="wait" initial={false}>
        {total && info ? <motion.div key={selected} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
          className="rounded-2xl border border-line bg-panel p-4" style={{ borderColor: NEON + '66' }}>
          <div className="flex items-center justify-between gap-2">
            <button aria-label="Previous day" disabled={selected! <= range.from!} onClick={() => step(-1)} className="grid place-items-center text-muted disabled:opacity-30"><ChevronLeft size={20} /></button>
            <h3 className="font-mono text-sm text-center">{fmt.longDate(total.key)}</h3>
            <button aria-label="Next day" disabled={selected! >= range.to} onClick={() => step(1)} className="grid place-items-center text-muted disabled:opacity-30"><ChevronRight size={20} /></button>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            {[['Time invested', fmt.duration(total.minutes)], ['Target', fmt.duration(routine.dailyTargetMinutes)], ['Achieved', info.percent + '%'], ['Sessions', String(total.sessions)]].map(([k, v]) =>
              <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="font-mono">{v}</dd></div>)}
          </dl>
          <p className="mt-2 text-sm"><span className="text-muted">Status: </span>{info.status}</p>
          <p className="text-xs text-muted">{info.scheduled ? 'Scheduled day' : 'Unscheduled day'}</p>
        </motion.div> : <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center text-sm text-muted">Tap a day to see its details.</motion.p>}
      </AnimatePresence>
    </div>
  </section>
}
