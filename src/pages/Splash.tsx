import { motion } from 'motion/react'
import { Logo, Button } from '../components/ui'
const rise = (delay: number) => ({ initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.3 } })
export default function Splash({ error, retry, onShown }: { error: boolean; retry: () => void; onShown: () => void }) {
  return <motion.div exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black grid place-content-center justify-items-center gap-3">
    <Logo size={72} animate />
    <motion.h1 {...rise(0.4)} className="text-2xl font-semibold">WORK.dev</motion.h1>
    <motion.p {...rise(0.55)} className="text-muted text-sm">Track. Improve. Repeat.</motion.p>
    <motion.div {...rise(0.7)} onAnimationComplete={onShown} className="absolute bottom-16 inset-x-10 justify-items-center grid">
      {error ? <><p className="text-sm mb-3">Your data could not be loaded.</p><Button onClick={retry}>Try again</Button></>
        : <motion.span role="status" aria-label="Loading" className="size-5 rounded-full border-2 border-line border-t-neon" animate={{ rotate: 360 }} transition={{ repeat: Infinity, ease: 'linear', duration: 0.8 }} />}
    </motion.div>
  </motion.div>
}
