import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The built page may only load its own files and may not contact any server, so even a bad package couldn't send
// passwords out with a request. Left off in development, where Vite needs a connection of its own.
const policy = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'"
const lockDown = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }],
}

// The browser keeps a vault for one exact address, so the port must never change by itself.
export default defineConfig({ base: './', plugins: [react(), lockDown], preview: { port: 4180, strictPort: true } })
