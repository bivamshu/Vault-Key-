import { useEffect, useState } from 'react'
import { clearCopied, copy as copyText, here, inApp, onBack, saveBackup } from './device.js'
import { link, remove, save, search } from './entries.js'
import { generate, problems, weakness } from './passwords.js'

export default function Vault({ entries, backup, onChange, onLock, onChangePassword }) {
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState(null)
  const [mode, setMode] = useState('view') // view, edit or settings
  const [message, setMessage] = useState('')
  const issues = problems(entries)
  const [onlyIssues, setOnlyIssues] = useState(false)
  const shown = search(entries, query).filter((e) => !onlyIssues || issues[e.id])
  const entry = entries.find((e) => e.id === chosen)

  const say = (text) => setMessage(text)
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => setMessage(''), 4000)
    return () => clearTimeout(t)
  }, [message])

  useEffect(() => clearCopied, [])

  const copy = async (text, what) => {
    const secret = what === 'Password'
    try { await copyText(text, secret) } catch { return say(`Copying isn't allowed ${here}.`) }
    say(secret ? 'Password copied. The clipboard is cleared in 30 seconds.' : `${what} copied.`)
  }

  const store = async (values) => {
    const next = save(entries, values)
    await onChange(next)
    setChosen(values.id ?? next.find((e) => !entries.some((old) => old.id === e.id)).id)
    setMode('view'); say('Saved.')
  }

  const erase = async () => {
    if (!confirm(`Delete ${entry.name}? This can't be undone.`)) return
    try { await onChange(remove(entries, entry.id)); setChosen(null); say('Deleted.') } catch (e) { say(e.message) }
  }

  const go = (id, next) => { setChosen(id); setMode(next) }
  const count = Object.keys(issues).length
  const panel = mode !== 'view' || Boolean(entry)

  // The phone's Back leaves the open page first, and the app only from the list.
  useEffect(() => {
    if (!panel) return
    return onBack(() => {
      if (mode === 'edit' && !confirm('Leave without saving?')) return
      if (mode !== 'edit') setChosen(null)
      setMode('view')
    })
  }, [panel, mode])

  return (
    <div className={`vault ${panel ? 'open' : ''}`}>
      <nav>
        <header><h1>Vault Key</h1><button onClick={() => go(null, 'settings')}>Settings</button><button onClick={onLock}>Lock</button></header>
        <div className="tools">
          <input type="search" aria-label="Search logins" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button className="main" onClick={() => go(null, 'edit')}>Add login</button>
        </div>
        {(count > 0 || onlyIssues) && <button className="issues" aria-pressed={onlyIssues} onClick={() => setOnlyIssues(!onlyIssues)}>
          {onlyIssues ? 'Show all logins' : `${count} ${count === 1 ? 'password needs' : 'passwords need'} attention`}</button>}
        <ul>{shown.map((e) => (
          <li key={e.id}><button aria-current={e.id === chosen} onClick={() => go(e.id, 'view')}>
            <span className="badge" aria-hidden="true">{[...e.name][0].toUpperCase()}</span>
            <span className="who"><b>{e.name}</b><small>{e.username || 'No username'}</small></span>
            {issues[e.id] && <span className="dot" title={issues[e.id]} />}
          </button></li>
        ))}</ul>
        {!shown.length && <p className="empty">{entries.length ? 'Nothing matches.' : 'No logins yet. Add your first one.'}</p>}
      </nav>
      <section>
        {panel && <button className="plain back" onClick={() => go(null, 'view')}>Back to the list</button>}
        {mode === 'settings' ? <Settings backup={backup} count={entries.length} onChangePassword={onChangePassword} say={say} />
          : mode === 'edit' ? <Edit key={chosen} entry={entry} onSave={store} onCancel={() => setMode('view')} />
          : entry ? <View key={entry.id} entry={entry} issue={issues[entry.id]} copy={copy} onEdit={() => setMode('edit')} onDelete={erase} />
          : <p className="empty">Choose a login to see it.</p>}
      </section>
      <p className="toast" role="status">{message}</p>
    </div>
  )
}

function View({ entry, issue, copy, onEdit, onDelete }) {
  const [visible, setVisible] = useState(false)
  const href = link(entry.site)
  return (
    <article>
      <h2>{entry.name}</h2>
      {issue && <p className="warning">{issue}.</p>}
      <dl>
        <dt>Username</dt>
        <dd><span>{entry.username || '–'}</span>{entry.username && <button onClick={() => copy(entry.username, 'Username')}>Copy</button>}</dd>
        <dt>Password</dt>
        <dd><code>{!entry.password ? '–' : visible ? entry.password : '••••••••••••'}</code>
          {entry.password && <><button onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button><button onClick={() => copy(entry.password, 'Password')}>Copy</button></>}</dd>
        <dt>Website</dt>
        <dd>{href ? <a href={href} target="_blank" rel="noreferrer">{entry.site}</a> : <span>{entry.site || '–'}</span>}</dd>
        {entry.notes && <><dt>Notes</dt><dd className="notes">{entry.notes}</dd></>}
      </dl>
      <p className="small">Last changed {new Date(entry.changed).toLocaleDateString()}</p>
      <div className="row"><button className="main" onClick={onEdit}>Edit</button><button className="danger" onClick={onDelete}>Delete</button></div>
    </article>
  )
}

function Edit({ entry, onSave, onCancel }) {
  const [values, setValues] = useState(entry ?? { name: '', username: '', password: '', site: '', notes: '' })
  const [options, setOptions] = useState({ length: 20, upper: true, digits: true, symbols: true })
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value })
  const make = (next = options) => { setOptions(next); setValues((v) => ({ ...v, password: generate(next) })); setVisible(true) }
  const submit = async (e) => {
    e.preventDefault()
    try { await onSave(values) } catch (problem) { setError(problem.message) }
  }
  const weak = values.password && weakness(values.password)
  return (
    <form onSubmit={submit} autoComplete="off">
      <h2>{entry ? `Edit ${entry.name}` : 'Add a login'}</h2>
      <label>Name<input autoFocus required value={values.name} onChange={set('name')} placeholder="Gmail" /></label>
      <label>Username or email<input autoCapitalize="none" autoCorrect="off" spellCheck="false" value={values.username} onChange={set('username')} /></label>
      <label>Password<input className="mono" type={visible ? 'text' : 'password'} value={values.password} onChange={set('password')} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck="false" /></label>
      {weak && <p className="warning">{weak}.</p>}
      <fieldset>
        <div className="row"><button type="button" onClick={() => make()}>Generate</button><button type="button" onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button></div>
        <label>Length: {options.length}<input type="range" min="12" max="64" value={options.length} onChange={(e) => make({ ...options, length: Number(e.target.value) })} /></label>
        <div className="row">{[['upper', 'Capitals'], ['digits', 'Numbers'], ['symbols', 'Symbols']].map(([key, label]) => (
          <label key={key} className="check"><input type="checkbox" checked={options[key]} onChange={(e) => make({ ...options, [key]: e.target.checked })} />{label}</label>))}</div>
      </fieldset>
      <label>Website<input inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck="false" value={values.site} onChange={set('site')} placeholder="mail.google.com" /></label>
      <label>Notes<textarea rows="3" value={values.notes} onChange={set('notes')} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row"><button className="main">Save</button><button type="button" onClick={onCancel}>Cancel</button></div>
    </form>
  )
}

function Settings({ backup, count, onChangePassword, say }) {
  const [form, setForm] = useState({ current: '', next: '', again: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const download = async () => {
    try { say(await saveBackup(`vault-key-${new Date().toISOString().slice(0, 10)}.json`, backup)) } catch (problem) { say(problem.message) }
  }
  const submit = async (e) => {
    e.preventDefault()
    if (weakness(form.next)) return setError(weakness(form.next) + '.')
    if (form.next !== form.again) return setError('The two new passwords are different.')
    setBusy(true); setError('')
    try { await onChangePassword(form.current, form.next); setForm({ current: '', next: '', again: '' }); say('Master password changed. Make a new backup.') } catch (problem) { setError(problem.message) }
    setBusy(false)
  }
  const field = (key, label, complete) => <label>{label}<input type="password" required value={form[key]} autoComplete={complete} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>
  return (
    <article>
      <h2>Settings</h2>
      <h3>Backup</h3>
      <p>Your vault is only {here}. {inApp ? 'Losing the phone or uninstalling the app loses it' : "Clearing the browser's data deletes it"}, so keep a backup somewhere else. The file is encrypted, and opens with your master password.</p>
      <button className="main" onClick={download}>{inApp ? 'Save' : 'Download'} backup ({count} {count === 1 ? 'login' : 'logins'})</button>
      <h3>Change master password</h3>
      <p>Old backups still open with the old password.</p>
      <form onSubmit={submit}>
        {field('current', 'Current password', 'current-password')}{field('next', 'New password', 'new-password')}{field('again', 'New password again', 'new-password')}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="main" disabled={busy}>{busy ? 'Working…' : 'Change password'}</button>
      </form>
    </article>
  )
}
