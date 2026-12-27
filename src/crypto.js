// Encryption, using only the browser's own Web Crypto.
// The master password becomes a key with PBKDF2, and the key encrypts the vault with AES-256-GCM.

export const ITERATIONS = 600_000 // OWASP's figure for PBKDF2 with SHA-256.
const MIN_ITERATIONS = 600_000, MAX_ITERATIONS = 10_000_000

export class WrongPassword extends Error {}
export class BadFile extends Error {}

const utf8 = new TextEncoder()
const toBase64 = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

/** Turns a master password into a key. The key can't be read back out, even by this page. */
export async function makeKey(password, salt = crypto.getRandomValues(new Uint8Array(16)), iterations = ITERATIONS) {
  // The same accented letter can be typed as different bytes on different devices. NFKC makes them match.
  const raw = await crypto.subtle.importKey('raw', utf8.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  return { key, salt: toBase64(salt), iterations }
}

// The settings are authenticated along with the vault, so changing them is noticed.
const header = ({ version, salt, iterations }) => utf8.encode(JSON.stringify(['vault-key', version, salt, iterations]))

export async function seal({ key, salt, iterations }, value) {
  const box = { app: 'vault-key', version: 1, salt, iterations }
  // A nonce must never be used twice with one key, so every save makes a new one.
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header(box) }, key, utf8.encode(JSON.stringify(value)))
  return JSON.stringify({ ...box, iv: toBase64(iv), data: toBase64(new Uint8Array(data)) })
}

/** Opens a sealed vault. Gives back what was in it, and the key to save it again. */
export async function open(password, text) {
  let box, salt, iv, data
  try {
    box = JSON.parse(text)
    if (box.app !== 'vault-key' || box.version !== 1) throw 0
    if (!Number.isInteger(box.iterations) || box.iterations < MIN_ITERATIONS || box.iterations > MAX_ITERATIONS) throw 0
    salt = fromBase64(box.salt); iv = fromBase64(box.iv); data = fromBase64(box.data)
    if (salt.length !== 16 || iv.length !== 12) throw 0
  } catch {
    throw new BadFile('This is not a Vault Key file, or it is damaged.')
  }
  const secret = await makeKey(password, salt, box.iterations)
  let plain
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: header(box) }, secret.key, data)
  } catch {
    throw new WrongPassword('That password does not open this vault.')
  }
  return { secret, value: JSON.parse(new TextDecoder().decode(plain)) }
}
