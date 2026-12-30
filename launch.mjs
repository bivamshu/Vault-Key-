// Opens Vault Key in its own window. Run it with: npm run app
// The app is served to this computer only. The window uses its own browser profile, so clearing your
// normal browser's data doesn't delete the vault, and your normal browser's extensions can't read it.

import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('./dist/', import.meta.url))
const PORT = 47821 // Never change this: the browser stores the vault under the address, port included.
const HOST = `localhost:${PORT}`
const PROFILE = process.env.VAULT_KEY_PROFILE ?? join(process.env.LOCALAPPDATA, 'VaultKey', 'profile')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }

// The desktop shortcut has no console, so problems are shown in a box as well.
const fail = (why) => {
  console.error(why)
  if (!process.stdout.isTTY && !process.env.VAULT_KEY_PROFILE) spawnSync('powershell', ['-NoProfile', '-Command',
    'Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.MessageBox]::Show($env:WHY, "Vault Key")'], { env: { ...process.env, WHY: why }, windowsHide: true })
  process.exit(1)
}

const browser = [
  ['ProgramFiles', 'Google/Chrome/Application/chrome.exe'],
  ['ProgramFiles(x86)', 'Google/Chrome/Application/chrome.exe'],
  ['ProgramFiles(x86)', 'Microsoft/Edge/Application/msedge.exe'],
].map(([root, path]) => join(process.env[root] ?? '', path)).find(existsSync)

if (!browser) fail('Chrome or Edge is needed.')
if (!existsSync(join(DIST, 'index.html'))) fail('Run "npm run build" first.')

const server = createServer((req, res) => {
  const refuse = (code) => res.writeHead(code).end()
  if (req.headers.host !== HOST) return refuse(403)
  if (req.method !== 'GET') return refuse(405)
  try {
    const path = decodeURIComponent(new URL(req.url, `http://${HOST}`).pathname)
    const file = resolve(DIST, '.' + (path === '/' ? '/index.html' : path))
    if (!file.startsWith(resolve(DIST) + sep)) return refuse(404)
    const body = readFileSync(file)
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    }).end(body)
  } catch {
    refuse(404)
  }
})

// This profile's browser must not offer to save the master password.
const preferences = join(PROFILE, 'Default', 'Preferences')
if (!existsSync(preferences)) {
  mkdirSync(join(PROFILE, 'Default'), { recursive: true })
  writeFileSync(preferences, JSON.stringify({ credentials_enable_service: false, profile: { password_manager_enabled: false } }))
}

const show = () => spawn(browser, [
  `--app=http://${HOST}/`, `--user-data-dir=${PROFILE}`, '--window-size=1000,720',
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
  ...(process.env.VAULT_KEY_FLAGS?.split(' ') ?? []),
], { stdio: 'ignore' })

server.on('error', async (error) => {
  if (error.code !== 'EADDRINUSE') fail(error.message)
  // Usually the app is already open. Make sure it isn't some other program before showing it.
  const page = await fetch(`http://${HOST}/`).then((r) => r.text()).catch(() => '')
  if (page !== readFileSync(join(DIST, 'index.html'), 'utf8')) fail(`Another program is using port ${PORT}. Close it and try again.`)
  show().on('exit', () => process.exit())
})
server.listen(PORT, 'localhost', () => {
  show().on('error', (e) => fail(e.message)).on('exit', () => { server.close(); server.closeAllConnections() })
})
