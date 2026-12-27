import assert from 'node:assert/strict'
import test from 'node:test'
import { BadFile, WrongPassword, makeKey, open, seal } from '../src/crypto.js'
import { link, remove, save, search } from '../src/entries.js'
import { below, generate, problems, weakness } from '../src/passwords.js'

const PASSWORD = 'correct horse battery staple'
const VALUE = { entries: [{ name: 'Gmail', password: 'पासवर्ड-secret-123' }] }
const sealed = await seal(await makeKey(PASSWORD), VALUE)
const edit = (change) => JSON.stringify({ ...JSON.parse(sealed), ...change })

test('opens with the right password, and only that one', async () => {
  const { value, secret } = await open(PASSWORD, sealed)
  assert.deepEqual(value, VALUE)
  assert.equal(secret.key.extractable, false)
  await assert.rejects(open(PASSWORD + ' ', sealed), WrongPassword)
  await assert.rejects(open('', sealed), WrongPassword)
})

test('nothing readable is stored', () => {
  for (const word of ['Gmail', 'secret', 'entries', PASSWORD]) assert.ok(!sealed.includes(word) && !atob(JSON.parse(sealed).data).includes(word))
})

test('every save uses a new nonce, and every vault a new salt', async () => {
  const key = await makeKey(PASSWORD)
  const [a, b] = (await Promise.all([seal(key, VALUE), seal(key, VALUE)])).map((t) => JSON.parse(t))
  assert.notEqual(a.iv, b.iv)
  assert.notEqual(a.data, b.data)
  assert.notEqual(a.salt, JSON.parse(sealed).salt)
})

test('any change to the file is noticed', async () => {
  const box = JSON.parse(sealed)
  const flip = (text) => (text[5] === 'A' ? text.slice(0, 5) + 'B' + text.slice(6) : text.slice(0, 5) + 'A' + text.slice(6))
  for (const key of ['data', 'iv', 'salt']) await assert.rejects(open(PASSWORD, edit({ [key]: flip(box[key]) })), WrongPassword)
  await assert.rejects(open(PASSWORD, edit({ iterations: 600_001 })), WrongPassword)
})

test('damaged files, and weakened or absurd settings, are refused', async () => {
  for (const bad of ['', 'null', '{}', '[]', 'hello', edit({ version: 2 }), edit({ iterations: 1 }), edit({ iterations: 1e12 }), edit({ iterations: '600000' }), edit({ iv: 'AA==' }), edit({ data: '***' })])
    await assert.rejects(open(PASSWORD, bad), BadFile, bad.slice(0, 40))
})

test('the same letters typed on different devices make the same password', async () => {
  const text = await seal(await makeKey('caf\u00e9 momo pokhara trek'), VALUE)
  assert.deepEqual((await open('cafe\u0301 momo pokhara trek', text)).value, VALUE)
})

test('random numbers are fair', () => {
  const counts = Array(7).fill(0)
  for (let i = 0; i < 70_000; i++) counts[below(7)]++
  // Chi-squared with 6 degrees of freedom: above 40 happens less than once in a million runs.
  assert.ok(counts.reduce((s, c) => s + (c - 10_000) ** 2 / 10_000, 0) < 40, String(counts))
})

test('generated passwords have what was asked for', () => {
  const seen = new Set()
  for (let i = 0; i < 500; i++) {
    const p = generate({ length: 16 })
    assert.match(p, /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d]).{16}$/)
    assert.equal(weakness(p), null)
    seen.add(p)
  }
  assert.equal(seen.size, 500)
  assert.match(generate({ length: 30, upper: false, digits: false, symbols: false }), /^[a-z]{30}$/)
})

test('weak and repeated passwords are found', () => {
  const good = 'vK7#mQ2x!pLz9RtW'
  for (const bad of ['short', '123456789012345', 'aaaaaaaaaaaaaaaa', 'Password12345!']) assert.ok(weakness(bad), bad)
  assert.deepEqual(problems([{ id: 1, password: good }, { id: 2, password: good }, { id: 3, password: 'short' }, { id: 4, password: '' }, { id: 5, password: good + 'x' }]),
    { 1: 'Used for more than one login', 2: 'Used for more than one login', 3: 'Short: use 12 characters or more' })
})

test('only web addresses become links', () => {
  assert.equal(link('mail.google.com'), 'https://mail.google.com/')
  assert.equal(link('http://ku.edu.np/x'), 'http://ku.edu.np/x')
  assert.equal(link('example.com:8080'), 'https://example.com:8080/')
  for (const bad of ['', 'javascript:alert(1)', ' JavaScript:alert(1)//a.b', 'data:text/html,x.y', 'file:///c:/a.b', 'my bank']) assert.equal(link(bad), null, bad)
})

test('logins can be added, changed, searched and deleted', () => {
  const blank = { username: '', password: 'p', site: '', notes: '' }
  let list = save(save([], { ...blank, name: ' Zoom ' }), { ...blank, name: 'Bank', username: 'asha' })
  assert.deepEqual(list.map((e) => e.name), ['Bank', 'Zoom'])
  list = save(list, { ...list[0], name: 'Nabil Bank' })
  assert.equal(list.length, 2)
  assert.deepEqual(search(list, 'ASHA bank').map((e) => e.name), ['Nabil Bank'])
  assert.equal(remove(list, list[0].id).length, 1)
  assert.throws(() => save(list, { ...blank, name: '  ' }))
})
