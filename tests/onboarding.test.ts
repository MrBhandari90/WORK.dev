import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readOnboarding, suggestions } from '../src/services/onboarding.ts'
test('older or bad records get defaults', () => {
  assert.deepEqual(readOnboarding({}), { interests: [], dailyAvailableMinutes: null, motivationStyle: null, completedAt: null })
  assert.equal(readOnboarding({ onboarding: { dailyAvailableMinutes: -5 } }).dailyAvailableMinutes, null)
})
test('suggestions skip names already in use', () => {
  assert.deepEqual(suggestions(['Reading'], [{ name: 'daily reading', isArchived: false }]), ['Book Study'])
})
