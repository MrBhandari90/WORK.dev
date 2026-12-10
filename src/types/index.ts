export type ScheduleType = 'daily' | 'weekdays' | 'weekends' | 'custom'
export interface Routine {
  id: string; name: string; icon: string; description: string; dailyTargetMinutes: number
  schedule: { type: ScheduleType; days: number[] }
  reminder: { enabled: boolean; time: string | null }
  accentColor: string; createdAt: string; updatedAt: string; isArchived: boolean; archivedAt: string | null
}
export type RoutineInput = Pick<Routine, 'name' | 'icon' | 'description' | 'dailyTargetMinutes' | 'schedule' | 'reminder' | 'accentColor'>
/** Part 4 compatible. ISO timestamps; duration is whole minutes (never floating-point hours). */
export interface TrackingSession {
  id: string; routineId: string
  startTime: string; endTime: string
  durationMinutes: number
  createdAt: string
  status: 'completed' | 'cancelled'
  // Added in Part 4. All optional so Part 3 records stay valid; absent source means 'timer'.
  durationSeconds?: number; totalPausedSeconds?: number
  source?: 'timer' | 'manual'; notes?: string; updatedAt?: string
}
/** The single in-progress timer. Elapsed time is always derived from these timestamps, never counted. */
export interface ActiveTimer {
  id: string; routineId: string
  startTime: string
  status: 'running' | 'paused'
  pausedAt: string | null
  totalPausedSeconds: number // completed pauses only; the open pause runs from pausedAt
  createdAt: string; updatedAt: string
}
export interface Log { routineId: string; date: string; seconds: number; completed: boolean }
export interface AppData { version: 1; onboarded: boolean; preferences: Record<string, unknown>; routines: Routine[]; logs: Log[]; sessions: TrackingSession[]; activeTimer: ActiveTimer | null }
