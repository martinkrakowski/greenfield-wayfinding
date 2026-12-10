/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { lockProblems, manifestProblems, sha256Of, type LockFile, type VendorManifest } from '../../scripts/vendor-lib.mjs'

const read = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

const GOOD_LOCK: LockFile = {
  packages: { 'node_modules/@wayfind-sdk/core': { resolved: 'file:vendor/wayfind-sdk/wayfind-sdk-core-0.0.0.tgz' } },
}
const REGISTRY_LOCK: LockFile = {
  packages: { 'node_modules/@wayfind-sdk/core': { resolved: 'https://registry.npmjs.org/@wayfind-sdk/core/-/core-0.0.0.tgz' } },
}

describe('vendor', () => {
  it('vendor: lockfile resolves every SDK package from vendor/', () => {
    const lock = JSON.parse(read('package-lock.json')) as LockFile
    expect(lockProblems(lock)).toEqual([])
    const names = Object.keys(lock.packages ?? {}).filter((path) => path.includes('node_modules/@wayfind-sdk/'))
    expect(names).toHaveLength(4)
  })

  it('vendor: the committed tarballs match VENDOR.json', () => {
    const manifest = JSON.parse(read('vendor/wayfind-sdk/VENDOR.json')) as VendorManifest
    const readTarball = (file: string): Uint8Array => readFileSync(new URL(`../../vendor/wayfind-sdk/${file}`, import.meta.url))
    expect(manifestProblems(manifest, readTarball)).toEqual([])
  })

  it('vendor: a registry resolution is reported', () => {
    expect(lockProblems(GOOD_LOCK)).toEqual([])
    expect(lockProblems(REGISTRY_LOCK)).toHaveLength(1)
    expect(lockProblems({ packages: {} })).toHaveLength(1)
  })

  it('vendor: a dirty manifest or a changed tarball is reported', () => {
    const bytes = new TextEncoder().encode('tarball')
    const manifest: VendorManifest = {
      commit: 'abc',
      dirty: false,
      packages: [{ name: '@wayfind-sdk/core', file: 'core.tgz', sha256: sha256Of(bytes) }],
    }
    expect(manifestProblems(manifest, () => bytes)).toEqual([])
    expect(manifestProblems(manifest, () => new TextEncoder().encode('changed'))).toHaveLength(1)
    expect(manifestProblems(manifest, () => { throw new Error('missing') })).toHaveLength(1)
    expect(manifestProblems({ ...manifest, dirty: true }, () => bytes)).toHaveLength(1)
  })
})
