import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as N from '../src/services/reminders.ts'
const r = { id: 'r', name: 'R', dailyTargetMinutes: 60, schedule: { type: 'custom', days: [5] }, reminder: { enabled: true, time: '23:00' }, createdAt: new Date(2026, 11, 1).toISOString(), isArchived: false }
const now = new Date(2026, 11, 11, 8)
const data = (notify: object, routine = r): any => ({ preferences: { notify }, routines: [routine], sessions: [] })
test('plans scheduled weekdays only and honours global, archive and quiet settings', () => {
  assert.equal(N.planScheduled(data({ on: true }), now).length, 2)
  assert.equal(N.planScheduled(data({ on: false, daily: true }), now).length, 0)
  assert.equal(N.planScheduled(data({ on: true }, { ...r, isArchived: true }), now).length, 0)
  assert.equal(N.planScheduled(data({ on: true, quiet: true }), now).length, 0)
})
