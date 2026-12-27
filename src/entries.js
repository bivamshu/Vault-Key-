// The list of logins.

/** The address as a safe link, or null. Only web addresses: a javascript: link could run code in the open vault. */
export function link(site) {
  const text = site.trim()
  if (!text || /\s/.test(text)) return null
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/]+:\d/.test(text) ? text : `https://${text}`)
    return ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.') ? url.href : null
  } catch {
    return null
  }
}

export function save(entries, entry, now = Date.now()) {
  const clean = { id: entry.id ?? crypto.randomUUID(), name: entry.name.trim(), username: entry.username.trim(), password: entry.password, site: entry.site.trim(), notes: entry.notes, changed: now }
  if (!clean.name) throw new Error('Give this login a name.')
  return [...entries.filter((e) => e.id !== clean.id), clean].sort((a, b) => a.name.localeCompare(b.name))
}

export const remove = (entries, id) => entries.filter((e) => e.id !== id)

/** Searches names, usernames, sites and notes, but not passwords. */
export function search(entries, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return entries.filter((e) => words.every((w) => `${e.name} ${e.username} ${e.site} ${e.notes}`.toLowerCase().includes(w)))
}
