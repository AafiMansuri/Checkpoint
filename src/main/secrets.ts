// The Steam API key is stored only encrypted, using the OS credential store via Electron's
// safeStorage (DPAPI on Windows, Keychain on macOS). It never leaves the main process except
// in requests to api.steampowered.com (see steam.ts).
import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const file = () => join(app.getPath('userData'), 'steam-key.bin')
let cached: string | null = null

export function encryptionAvailable(): boolean {
  return safeStorage.isEncryptionAvailable()
}

export function saveKey(key: string): void {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Secure storage is not available on this system, so the key cannot be saved safely.')
  }
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(file(), safeStorage.encryptString(key))
  cached = key
}

export function loadKey(): string | null {
  if (cached) return cached
  try {
    if (!existsSync(file())) return null
    cached = safeStorage.decryptString(readFileSync(file()))
    return cached
  } catch (e) {
    console.error('Could not decrypt the stored key', e)
    return null
  }
}

export function hasKey(): boolean {
  return loadKey() !== null
}

export function removeKey(): void {
  cached = null
  rmSync(file(), { force: true })
}
