export const INTERESTS: Record<string, string[]> = {
  'Coding & Development': ['Problem Solving', 'Learning a Programming Language', 'Building Projects'],
  'Education & Learning': ['Study Session', 'Revision', 'Reading Notes'],
  'Fitness & Health': ['Exercise', 'Walking', 'Stretching'],
  Reading: ['Daily Reading', 'Book Study'],
  'Creative Work': ['Design Practice', 'Writing', 'Creative Projects'],
  'Personal Growth': [], Other: [],
}
export const STYLES = { consistency: 'Tracking consistency', 'daily-targets': 'Achieving daily targets', 'personal-records': 'Breaking personal records', 'long-term-progress': 'Seeing long-term progress', simplicity: 'Keeping things simple' }
export interface Onboarding { interests: string[]; dailyAvailableMinutes: number | null; motivationStyle: keyof typeof STYLES | null; completedAt: string | null }
/** Completion itself stays in AppData.onboarded, so existing users never repeat it. */
export function readOnboarding(p: Record<string, unknown> = {}): Onboarding {
  const o = (p.onboarding ?? {}) as Partial<Onboarding>, m = o.dailyAvailableMinutes
  return { interests: Array.isArray(o.interests) ? o.interests.filter(i => i in INTERESTS) : [],
    dailyAvailableMinutes: Number.isInteger(m) && m! > 0 && m! <= 1440 ? m! : null,
    motivationStyle: o.motivationStyle && o.motivationStyle in STYLES ? o.motivationStyle : null,
    completedAt: typeof o.completedAt === 'string' ? o.completedAt : null }
}
/** Templates for the chosen interests, minus names already used by an active routine. */
export function suggestions(interests: string[], routines: { name: string; isArchived: boolean }[]) {
  const used = new Set(routines.filter(r => !r.isArchived).map(r => r.name.trim().toLowerCase()))
  return interests.flatMap(i => INTERESTS[i] ?? []).filter(n => !used.has(n.toLowerCase()))
}
