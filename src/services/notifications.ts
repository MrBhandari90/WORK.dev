import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { LocalNotifications } from '@capacitor/local-notifications'
import { load } from './storage'
import { planEarned, planScheduled, type Note } from './reminders'

export const supported = () => Capacitor.isNativePlatform()
export const permissionStatus = async () => supported() ? (await LocalNotifications.checkPermissions()).display : 'unsupported'
/** Prompts only if Android has not already refused. */
export async function requestPermission() {
  const now = await permissionStatus()
  return now.startsWith('prompt') ? (await LocalNotifications.requestPermissions()).display : now
}
const LEDGER = 'workdev.notified'
const native = (n: Note, id: number) => ({ id, title: n.title, body: n.body, channelId: n.channel, extra: n.extra, isExactNotification: false, ...(n.at && { schedule: { at: n.at, allowWhileIdle: true } }) })

async function reconcile() {
  if (!supported()) return
  const data = await load(), now = new Date()
  const { notifications } = await LocalNotifications.getPending()
  if (notifications.length) await LocalNotifications.cancel({ notifications })
  const granted = await permissionStatus() === 'granted'
  const sent = new Set<string>(JSON.parse((await Preferences.get({ key: LEDGER })).value ?? '[]'))
  const earned = planEarned(data, now).filter(n => !sent.has(n.key))
  if (granted) {
    for (const [id, name, importance] of [['reminders', 'Routine Reminders', 4], ['daily', 'Daily Progress', 3], ['achievements', 'Achievements', 3]] as const)
      await LocalNotifications.createChannel({ id, name, importance, visibility: 0 })
    const list = [...planScheduled(data, now).map((n, i) => native(n, i + 1)), ...earned.filter(n => n.enabled).map((n, i) => native(n, 100000 + (sent.size + i)))]
    if (list.length) await LocalNotifications.schedule({ notifications: list })
  }
  // Marked even when muted, so turning a setting on later does not cause a burst.
  if (earned.length) await Preferences.set({ key: LEDGER, value: JSON.stringify([...sent, ...earned.map(n => n.key)].slice(-1000)) })
}
let queue: Promise<void> = Promise.resolve()
/** Serialized so overlapping changes never create duplicates. */
export const rescheduleAll = () => (queue = queue.then(reconcile).catch(() => console.warn('Notification scheduling failed')))
