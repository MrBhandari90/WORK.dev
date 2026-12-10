import { prefs } from './preferences.ts'
import type { Routine } from '../types'

/** 85 → "1h 25m", 120 → "2h", 35 → "35m", 0 → "0m". */
export const duration = (min: number) => { const h = Math.floor(min / 60), m = min % 60; return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m` }
/** Always hours and minutes: 7715 → "128h 35m". */
export const hm = (min: number) => `${Math.floor(min / 60)}h ${min % 60}m`
export const percent = (n: number | null) => n === null ? '—' : n + '%'
export const shortDate = (d: Date) => {
  const dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0'), y = d.getFullYear()
  return prefs.dateFormat === 'YMD' ? `${y}-${mm}-${dd}` : prefs.dateFormat === 'MDY' ? `${mm}/${dd}/${y}` : `${dd}/${mm}/${y}`
}
export const longDate = (key: string) => { const [y, m, d] = key.split('-').map(Number), x = new Date(y, m - 1, d); return `${x.toLocaleDateString('en-GB', { weekday: 'long' })}, ${shortDate(x)}` }
export const createdDate = (iso: string) => { const d = new Date(iso); return isNaN(+d) ? '—' : shortDate(d) }
export const clock = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: prefs.hour12 })
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const scheduleLabel = (r: Routine) => r.schedule.type === 'daily' ? 'Every day' : r.schedule.type === 'weekdays' ? 'Weekdays' : r.schedule.type === 'weekends' ? 'Weekends'
  : [...r.schedule.days].sort((a, b) => (a + 6) % 7 - (b + 6) % 7).map(d => NAMES[d]).join(', ')
