export const SDK_SCOPE: string
export const VENDOR_PREFIX: string
export interface LockEntry {
  readonly resolved?: string
}
export interface LockFile {
  readonly packages?: Readonly<Record<string, LockEntry>>
}
export interface VendorManifest {
  readonly commit: string
  readonly dirty: boolean
  readonly packages: readonly { readonly name: string; readonly file: string; readonly sha256: string }[]
}
export function sha256Of(bytes: Uint8Array): string
export function sdkLockEntries(lock: LockFile): [string, LockEntry][]
export function lockProblems(lock: LockFile): string[]
export function manifestProblems(manifest: VendorManifest, readTarball: (file: string) => Uint8Array): string[]
