/**
 * Secure storage for sensitive values (API keys etc.)
 *
 * Storage: chrome.storage.local (NOT synced, NOT in localStorage)
 * Obfuscation: simple XOR + base64 — NOT real encryption, only prevents
 *   accidental disclosure when inspecting storage in DevTools.
 *
 * IMPORTANT: never write secrets into localStorage; always go through this
 * module. The obfuscation is intentionally weak and should not be relied on
 * for protection against a determined attacker.
 */

const STORAGE_KEY = 'pm_agent_secure'
// Static "salt" XOR-ed against each character. Length 16, arbitrary bytes.
// Not a secret — just so the stored bytes don't look like base64 of the raw key.
const SALT = 'pm.k3y/2026.xor!'

function xorString(input: string, key: string): string {
  let out = ''
  for (let i = 0; i < input.length; i++) {
    out += String.fromCharCode(input.charCodeAt(i) ^ key.charCodeAt(i % key.length))
  }
  return out
}

function encodeUtf8ToBase64(text: string): string {
  // Handles non-ASCII characters safely.
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

function decodeBase64ToUtf8(b64: string): string {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

function obfuscate(plain: string): string {
  if (!plain) return ''
  const xored = xorString(plain, SALT)
  return encodeUtf8ToBase64(xored)
}

function deobfuscate(blob: string): string {
  if (!blob) return ''
  try {
    const xored = decodeBase64ToUtf8(blob)
    return xorString(xored, SALT)
  } catch {
    return ''
  }
}

type SecureBag = Record<string, string>

async function readBag(): Promise<SecureBag> {
  return new Promise(resolve => {
    try {
      chrome.storage.local.get([STORAGE_KEY], result => {
        const raw = result?.[STORAGE_KEY]
        if (raw && typeof raw === 'object') resolve(raw as SecureBag)
        else resolve({})
      })
    } catch {
      resolve({})
    }
  })
}

async function writeBag(bag: SecureBag): Promise<void> {
  return new Promise(resolve => {
    try {
      chrome.storage.local.set({ [STORAGE_KEY]: bag }, () => resolve())
    } catch {
      resolve()
    }
  })
}

/** Read & deobfuscate a secret by key. Returns '' if missing. */
export async function getSecure(key: string): Promise<string> {
  const bag = await readBag()
  const blob = bag[key]
  if (!blob) return ''
  return deobfuscate(blob)
}

/** Obfuscate & write a secret by key. Empty value removes the entry. */
export async function setSecure(key: string, value: string): Promise<void> {
  const bag = await readBag()
  if (!value) {
    delete bag[key]
  } else {
    bag[key] = obfuscate(value)
  }
  await writeBag(bag)
}

/** Bulk read multiple keys. */
export async function getSecureMany(keys: string[]): Promise<Record<string, string>> {
  const bag = await readBag()
  const out: Record<string, string> = {}
  for (const k of keys) out[k] = bag[k] ? deobfuscate(bag[k]) : ''
  return out
}

/** Bulk write multiple keys. Empty values remove their entries. */
export async function setSecureMany(values: Record<string, string>): Promise<void> {
  const bag = await readBag()
  for (const [k, v] of Object.entries(values)) {
    if (!v) delete bag[k]
    else bag[k] = obfuscate(v)
  }
  await writeBag(bag)
}

/** Remove all secrets (useful for "reset settings"). */
export async function clearSecure(): Promise<void> {
  await writeBag({})
}
