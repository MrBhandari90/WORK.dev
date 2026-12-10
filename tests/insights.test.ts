import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as I from '../src/services/insights.ts'
import type { Routine, TrackingSession } from '../src/types'
const now = new Date(2026, 11, 11, 12)
const r = { id: 'r', name: 'R', dailyTargetMinutes: 60, schedule: { type: 'custom', days: [1, 3, 5] }, createdAt: new Date(2026, 11, 1).toISOString(), isArchived: false } as Routine
const s = (day: number, h = 10, status: 'completed' | 'cancelled' = 'completed'): TrackingSession => ({ id: `${day}-${h}`, routineId: 'r', startTime: new Date(2026, 11, day, h).toISOString(), endTime: new Date(2026, 11, day, h + 1).toISOString(), durationMinutes: 60, createdAt: '', status })
test('streak skips unscheduled days and leaves today open', () => {
  assert.equal(I.getStreaks([s(4), s(7), s(9)], r, now).current, 3)
})
test('report excludes cancelled time and counts a midnight session once', () => {
  const rep = I.getReport([r], [s(7, 23), s(9, 10, 'cancelled')], { from: '2026-12-05', to: '2026-12-11' }, now)
  assert.equal(rep.total, 60)
  assert.equal(rep.days.find(d => d.key === '2026-12-07')!.minutes, 60)
  assert.equal(rep.missed, 1)
})
test('no data gives no rates or claims', () => {
  const rep = I.getReport([], [], { from: '2026-12-05', to: '2026-12-11' }, now)
  assert.equal(rep.accuracy, null)
  assert.equal(I.getInsights([], [], { from: '2026-12-05', to: '2026-12-11' }, now).length, 1)
})
