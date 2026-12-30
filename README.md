# Vault Key

A password manager that stays on your device. One master password opens the rest, and there is no account and no server.

![The vault, with example logins](docs/vault.png)

- Save logins with a username, password, website and notes, and search them
- Generate strong passwords, and see which of yours are weak or reused
- Copy a password; the clipboard is cleared after 30 seconds
- Locks itself after five minutes without use
- Download an encrypted backup, and restore it in any browser

## Run it

Needs Node 20.19 or later.

```
npm install
npm start
```

This opens http://localhost:4180. Always use that address, because a browser keeps each site's data separate.

### In its own window (Windows)

```
npm run app
```

This opens the vault in its own Chrome or Edge window with a separate profile in `%LOCALAPPDATA%\VaultKey`. Clearing your normal browser's data doesn't touch it, and your normal browser's extensions can't read it. It's a different vault from the one at port 4180; to move logins across, download a backup in one and restore it in the other.

**Keep a backup.** The vault is stored in the browser profile, so deleting that profile or clearing its data deletes the vault. **Don't forget the master password.** Nobody can reset it.

## How your passwords are protected

- The master password is turned into a key with PBKDF2 (SHA-256, 600,000 rounds, random salt), which makes guessing slow.
- The whole vault, names included, is encrypted with AES-256-GCM. If the file is changed in any way, it won't open.
- All of this uses the browser's built-in Web Crypto. React is the only library in the app.
- The built page has a security policy that stops it making requests to any server.

## What it can't protect against

- Malware or a browser extension that can read your pages, while the vault is open
- A weak master password, if someone gets a copy of the vault
- Clipboard history, such as Windows + V, which can keep copied passwords after they're cleared

It's a personal project and hasn't had an independent security review.

## Code

`src/crypto.js` has the encryption, `src/passwords.js` the generator and checks, and `src/entries.js` the list of logins. Run the tests with `npm test`.
