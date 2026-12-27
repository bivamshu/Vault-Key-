// Making passwords, and spotting weak ones.

const SETS = {
  lower: 'abcdefghijkmnopqrstuvwxyz', // No l, I, O, 0 or 1: they are easy to misread.
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  digits: '23456789',
  symbols: '!@#$%^&*-_=+?',
}

/** A fair random whole number below n. Taking a plain remainder would favour small numbers. */
export function below(n) {
  const limit = Math.floor(2 ** 32 / n) * n, box = new Uint32Array(1)
  do crypto.getRandomValues(box); while (box[0] >= limit)
  return box[0] % n
}

export function generate({ length = 20, upper = true, digits = true, symbols = true } = {}) {
  const sets = [SETS.lower, upper && SETS.upper, digits && SETS.digits, symbols && SETS.symbols].filter(Boolean)
  const all = sets.join('')
  // Sites often insist on one of each kind. Trying again until there is one keeps every such password equally likely.
  while (true) {
    const password = Array.from({ length }, () => all[below(all.length)]).join('')
    if (sets.every((set) => [...password].some((c) => set.includes(c)))) return password
  }
}

const COMMON = ['password', 'qwerty', 'letmein', 'welcome', 'admin', 'iloveyou', 'abc123', '123456', 'nepal', 'kathmandu']

/** A reason the password is weak, or null. A rough check: it catches bad passwords, and doesn't prove good ones. */
export function weakness(password) {
  if (password.length < 12) return 'Short: use 12 characters or more'
  if (new Set(password).size < 6) return 'Too few different characters'
  if (/^\d+$/.test(password)) return 'Only numbers'
  const plain = password.toLowerCase()
  if (COMMON.some((word) => plain.includes(word)) && password.length < 20) return 'Contains a very common password'
  return null
}

/** What needs attention, by entry id: weak passwords, and ones used more than once. */
export function problems(entries) {
  const uses = new Map()
  for (const e of entries) if (e.password) uses.set(e.password, (uses.get(e.password) ?? 0) + 1)
  const found = {}
  for (const e of entries) {
    if (!e.password) continue
    const reason = uses.get(e.password) > 1 ? 'Used for more than one login' : weakness(e.password)
    if (reason) found[e.id] = reason
  }
  return found
}
