import { useState } from 'react'
import { here, inApp } from './device.js'
import { weakness } from './passwords.js'

/** Everything before the vault is open: make one, unlock it, or restore a backup. */
export default function Gate({ exists, notice, onCreate, onUnlock, onRestore }) {
  const [backup, setBackup] = useState(null)
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const making = !exists && !backup

  const submit = async (e) => {
    e.preventDefault()
    if (making && weakness(password)) return setError(weakness(password) + '.')
    if (making && password !== again) return setError('The two passwords are different.')
    if (backup && exists && !confirm(`Replace the vault ${here} with the backup? Logins that are only ${here} will be lost.`)) return
    setBusy(true); setError('')
    try {
      await (backup ? onRestore(password, backup.text) : making ? onCreate(password) : onUnlock(password))
    } catch (problem) {
      setError(problem.message); setBusy(false); setPassword('')
    }
  }

  const choose = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (file) { setBackup({ name: file.name, text: await file.text() }); setPassword(''); setError('') }
  }

  return (
    <main className="gate">
      <h1>Vault Key</h1>
      {notice && <p className="notice" role="status">{notice}</p>}
      <p>{backup ? `Enter the master password for ${backup.name}.`
        : making ? 'Choose a master password. It opens all the others, so make it long: four or five random words work well.'
        : 'Enter your master password.'}</p>
      <form onSubmit={submit}>
        <label>Master password
          <input type="password" autoFocus required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={making ? 'new-password' : 'current-password'} />
        </label>
        {making && <label>Type it again
          <input type="password" required value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
        </label>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="main" disabled={busy}>{busy ? 'Working…' : backup ? 'Restore' : making ? 'Create vault' : 'Unlock'}</button>
      </form>
      {making && <p className="small">If you forget it, nobody can get your passwords back. There is no reset.</p>}
      {backup ? <button className="plain" onClick={() => { setBackup(null); setError('') }}>Cancel</button>
        : <label className="plain file">Restore a backup<input type="file" accept={inApp ? undefined : '.json,application/json'} onChange={choose} /></label>}
    </main>
  )
}
