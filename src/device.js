// What differs between the browser and the Android app: where the vault is kept, the clipboard, and saving a backup.
// The Android side is android/app/src/main/java/com/vaultkey/app/DevicePlugin.java.

import { Capacitor, registerPlugin } from '@capacitor/core'

export const STORE = 'vault-key'
export const inApp = Capacitor.isNativePlatform()
export const here = inApp ? 'on this phone' : 'in this browser'

const CLEAR_AFTER = 30_000
const phone = registerPlugin('Device')

/** The encrypted vault, or null if there isn't one. Throws if there is one that can't be read. */
export const load = async () => inApp ? (await phone.read()).text ?? null : localStorage.getItem(STORE)

/** Keeps the encrypted vault. Throws if it couldn't be saved, and then the old one is still there. */
export async function keep(text) {
  if (inApp) await phone.save({ text })
  else localStorage.setItem(STORE, text)
}

let timer = null

/** Copies text. A secret is cleared again after 30 seconds. */
export async function copy(text, secret) {
  // The app times this in Android, because a page's timers can stop when you switch to another app.
  if (inApp) return phone.copy({ text, clearAfter: secret ? CLEAR_AFTER : 0 })
  await navigator.clipboard.writeText(text)
  clearTimeout(timer)
  timer = secret ? setTimeout(clearCopied, CLEAR_AFTER) : null
}

/** Clears the clipboard now, if a secret is waiting to be cleared. */
export function clearCopied() {
  if (inApp) return void phone.clearCopied().catch(() => {})
  if (timer === null) return
  clearTimeout(timer)
  timer = null
  // Browsers only let a page change the clipboard while it's in front, so this can fail if you've switched away.
  navigator.clipboard.writeText('').catch(() => {})
}

/** Saves a backup file. Gives back a message, or an empty one if the person cancelled. */
export async function saveBackup(name, text) {
  if (inApp) return (await phone.saveBackup({ name, text })).saved ? 'Backup saved.' : ''
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'Backup saved to your downloads.'
}

/** Runs `action` when the phone's Back is used, instead of leaving the app. Gives back a function that stops this. */
export function onBack(action) {
  if (!inApp) return () => {}
  const listening = phone.addListener('back', action)
  phone.catchBack({ on: true })
  return () => { phone.catchBack({ on: false }); listening.then((l) => l.remove()) }
}
