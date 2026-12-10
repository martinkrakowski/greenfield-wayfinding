// Shared helpers for the vendored SDK scripts. Pure functions, so src/venue/vendor.test.ts can import them.
import { createHash } from 'node:crypto'

export const SDK_SCOPE = '@wayfind-sdk/'
export const VENDOR_PREFIX = 'file:vendor/wayfind-sdk/'

export function sha256Of(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

/** The lock entries (path and entry) that belong to an `@wayfind-sdk/*` package. */
export function sdkLockEntries(lock) {
  return Object.entries(lock.packages ?? {}).filter(([path]) => path.includes(`node_modules/${SDK_SCOPE}`))
}

/** Problems with the lockfile: every SDK entry must resolve from `file:vendor/wayfind-sdk/`. */
export function lockProblems(lock) {
  const entries = sdkLockEntries(lock)
  if (entries.length === 0) return ['the lockfile has no @wayfind-sdk entries']
  return entries
    .filter(([, entry]) => typeof entry.resolved !== 'string' || !entry.resolved.startsWith(VENDOR_PREFIX))
    .map(([path, entry]) => `${path} resolves from ${entry.resolved ?? 'nowhere'}, not ${VENDOR_PREFIX}`)
}

/** Problems with tarball bytes against VENDOR.json: `readTarball(file)` returns a Buffer. */
export function manifestProblems(manifest, readTarball) {
  if (manifest.dirty === true) return ['VENDOR.json was built from a dirty SDK tree']
  return manifest.packages.flatMap(({ name, file, sha256 }) => {
    let bytes
    try {
      bytes = readTarball(file)
    } catch {
      return [`${name}: ${file} is missing`]
    }
    return sha256Of(bytes) === sha256 ? [] : [`${name}: sha256 of ${file} differs from VENDOR.json`]
  })
}
