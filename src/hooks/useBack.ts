import { useEffect, useRef } from 'react'

/**
 * Android back layers. Anything that overlays a screen (menu, dialog, sheet) registers while open;
 * the screen's back handler calls runTopBack() first and only leaves the screen when no layer is open.
 */
const stack: (() => void)[] = []
export const runTopBack = () => { const top = stack[stack.length - 1]; if (top) top(); return !!top }
export function useBackLayer(open: boolean, close: () => void) {
  const latest = useRef(close); latest.current = close
  useEffect(() => {
    if (!open) return
    const h = () => latest.current()
    stack.push(h)
    return () => { const i = stack.lastIndexOf(h); if (i >= 0) stack.splice(i, 1) }
  }, [open])
}
