import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as B from '../src/services/backup.ts'
const at = '2026-12-01T10:00:00.000Z'
const r = { id: 'r', name: 'R', icon: 'Code', description: '', dailyTargetMinutes: 60, schedule: { type: 'daily', days: [1] }, reminder: { enabled: false, time: null }, accentColor: '#2563EB', createdAt: at, isArchived: true }
const s = { id: 's', routineId: 'r', startTime: at, endTime: at, durationMinutes: 1, status: 'completed' }
const data: any = { version: 1, onboarded: true, preferences: {}, routines: [r], sessions: [s], logs: [], activeTimer: null }
test('round trip, merge without duplicates, no timer exported', () => {
  const { json } = B.exportAllData({ ...data, activeTimer: { id: 't' } })
  assert.ok(!json.includes('activeTimer'))
  const b = B.validateBackup(json)
  assert.equal(B.mergeBackup(data, b).sessions.length, 1)
  assert.equal(B.replaceAllData({ ...data, routines: [], sessions: [] }, b).routines.length, 1)
})
test('rejects bad files', () => {
  const good = JSON.parse(B.exportAllData(data).json)
  for (const bad of [{ schemaVersion: 2 }, { sessions: [s, s] }, { routines: [] }, { sessions: [{ ...s, durationMinutes: -1 }] }])
    assert.throws(() => B.validateBackup(JSON.stringify({ ...good, ...bad })))
  assert.throws(() => B.validateBackup('{'))
})
