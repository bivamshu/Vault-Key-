import { useCallback, useEffect, useRef, useState } from 'react'
import { makeKey, open, seal } from './crypto.js'
import { STORE, inApp, keep } from './device.js'
import Gate from './Gate.jsx'
import Vault from './Vault.jsx'

const LOCK_AFTER = 5 * 60_000

export default function App({ saved }) {
  const [stored, setStored] = useState(saved) // the encrypted vault, or null
  const [session, setSession] = useState(null) // { secret, entries } while unlocked
  const [notice, setNotice] = useState('')

  const lock = useCallback((why = '') => { setSession(null); setNotice(why) }, [])

  const write = async (secret, entries) => {
    const text = await seal(secret, { entries })
    await keep(text) // Throws if there is no space, before anything on screen changes.
    setStored(text)
    setSession({ secret, entries })
  }

  const create = async (password) => {
    await write(await makeKey(password), [])
    setNotice('')
    // Ask the browser not to clear the vault when the disk gets full.
    if (!inApp) navigator.storage?.persist?.()
  }

  const unlock = async (password) => {
    const { secret, value } = await open(password, stored)
    setSession({ secret, entries: value.entries })
    setNotice('')
  }

  const restore = async (password, text) => {
    const { secret, value } = await open(password, text)
    await write(secret, value.entries)
    setNotice('')
  }

  const changePassword = async (current, next) => {
    await open(current, stored)
    await write(await makeKey(next), session.entries)
  }

  // Lock after five minutes without use. Comparing times, because timers stop while a laptop sleeps.
  const used = useRef(0)
  const unlocked = session !== null
  useEffect(() => {
    if (!unlocked) return
    used.current = Date.now()
    const check = () => { if (Date.now() - used.current >= LOCK_AFTER) lock('Locked after five minutes without use.') }
    const touch = () => { check(); used.current = Date.now() }
    const timer = setInterval(check, 5000)
    const events = ['pointerdown', 'keydown', 'wheel']
    events.forEach((e) => addEventListener(e, touch))
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      events.forEach((e) => removeEventListener(e, touch))
      document.removeEventListener('visibilitychange', check)
    }
  }, [unlocked, lock])

  // If another tab saves, this one is out of date and would overwrite it.
  useEffect(() => {
    if (inApp) return
    const changed = (e) => {
      if (e.key !== STORE && e.key !== null) return
      setStored(localStorage.getItem(STORE))
      lock('The vault was changed in another tab. Unlock it to see the latest.')
    }
    addEventListener('storage', changed)
    return () => removeEventListener('storage', changed)
  }, [lock])

  if (!globalThis.crypto?.subtle) return <main className="gate"><h1>Vault Key</h1><p>Encryption only works on a secure address. Open this page with https, or on localhost.</p></main>
  if (!session) return <Gate exists={stored !== null} notice={notice} onCreate={create} onUnlock={unlock} onRestore={restore} />
  return <Vault entries={session.entries} backup={stored} onChange={(entries) => write(session.secret, entries)} onLock={() => lock()} onChangePassword={changePassword} />
}
