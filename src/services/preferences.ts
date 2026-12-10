export interface Prefs { theme: 'dark' | 'light' | 'system'; weekStart: 0 | 1; hour12: boolean; dateFormat: 'DMY' | 'MDY' | 'YMD'; motion: boolean; lastBackup?: string }
const defaults: Prefs = { theme: 'dark', weekStart: 1, hour12: true, dateFormat: 'DMY', motion: true }
/** Invalid or missing stored values fall back to defaults. */
export function readPrefs(p: Record<string, unknown> = {}): Prefs {
  const pick = <T,>(v: unknown, ok: T[], d: T) => ok.includes(v as T) ? v as T : d
  return { theme: pick(p.theme, ['dark', 'light', 'system'], defaults.theme), weekStart: pick(p.weekStart, [0, 1], defaults.weekStart),
    hour12: pick(p.hour12, [true, false], true), dateFormat: pick(p.dateFormat, ['DMY', 'MDY', 'YMD'], defaults.dateFormat),
    motion: pick(p.motion, [true, false], true), lastBackup: typeof p.lastBackup === 'string' ? p.lastBackup : undefined }
}
/** Current preferences, read by the pure formatters. */
export let prefs = defaults
export const setPrefs = (p: Record<string, unknown>) => (prefs = readPrefs(p))
export function applyTheme() {
  const light = prefs.theme === 'light' || (prefs.theme === 'system' && matchMedia('(prefers-color-scheme: light)').matches)
  document.documentElement.dataset.theme = light ? 'light' : 'dark'
  try { localStorage.setItem('workdev.theme', prefs.theme) } catch { /* only used to avoid a startup flash */ }
}
