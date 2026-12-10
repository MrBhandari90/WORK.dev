import { motion } from 'motion/react'
import type { ReactNode } from 'react'
const strokes = ['#DFFF00', '#F5F7FA', '#2563EB']
export const Logo = ({ size = 28, animate = false }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
    {strokes.map((c, i) => <motion.path key={c} d={`M${6 + i * 12} 40 L${18 + i * 12} 8`} stroke={c} strokeWidth="6" strokeLinecap="round"
      initial={animate ? { pathLength: 0, opacity: 0 } : false} animate={{ pathLength: 1, opacity: 1 }} transition={{ delay: i * 0.1, duration: 0.4 }} />)}
  </svg>
)
export const Brand = () => <div className="flex items-center gap-2 font-semibold text-lg"><Logo />WORK.dev</div>
export const Button = ({ children, onClick }: { children: ReactNode; onClick: () => void }) =>
  <motion.button whileTap={{ scale: 0.97 }} onClick={onClick} className="w-full rounded-xl bg-neon text-black font-semibold py-3.5 px-5">{children}</motion.button>
/** Decorative pattern by default; pass levels (0–4) to show real activity. */
export const Grid = ({ levels, art = false }: { levels?: number[]; art?: boolean }) => {
  const cells = levels ?? Array.from({ length: 98 }, (_, i) => art ? (i % 23 === 9 ? 4 : (i * 7 + (i >> 3)) % 11 % 3) : 0)
  const color = [0, 1, 3, 5].map(n => `var(--level-${n})`).concat('var(--color-select)')
  return <motion.div aria-hidden={!levels} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
    className="grid grid-flow-col grid-rows-7 gap-1 w-full" style={{ gridAutoColumns: '1fr' }}>
    {cells.map((v, i) => <span key={i} className="aspect-square rounded-[3px]" style={{ background: color[v] }} />)}
  </motion.div>
}
export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) =>
  <motion.button whileTap={{ scale: 0.94 }} aria-pressed={on} onClick={onClick} className={`shrink-0 rounded-lg border px-3 text-sm ${on ? 'border-neon bg-neon/10 text-ink' : 'border-line text-muted'}`}>{children}</motion.button>
export const Dialog = ({ title, text, confirm, cancel = 'Cancel', onConfirm, onCancel }: { title: string; text: string; confirm: string; cancel?: string; onConfirm: () => void; onCancel: () => void }) =>
  <div className="fixed inset-0 z-40 bg-black/80 grid place-items-center p-6">
    <motion.div role="alertdialog" aria-modal aria-label={title} initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-full max-w-sm rounded-2xl border border-line bg-raise p-5">
      <h2 className="text-lg font-semibold">{title}</h2><p className="my-3 text-muted">{text}</p>
      <div className="grid grid-cols-2 gap-3"><button className="rounded-xl border border-line" onClick={onCancel}>{cancel}</button><button className="rounded-xl border border-orange-500 text-orange-400" onClick={onConfirm}>{confirm}</button></div>
    </motion.div>
  </div>
