import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { inApp, load } from './device.js'
import './index.css'

document.documentElement.classList.toggle('app', inApp)
const root = createRoot(document.getElementById('root'))
load().then(
  (saved) => root.render(<App saved={saved} />),
  // Never treat an unreadable vault as no vault: making a new one would replace it.
  () => root.render(<main className="gate"><h1>Vault Key</h1><p className="error" role="alert">Your vault couldn't be read. Nothing has been changed. Close the app and open it again.</p></main>),
)
