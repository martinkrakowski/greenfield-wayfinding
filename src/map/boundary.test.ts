import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const SRC = join(ROOT, 'src')

const RUNTIME_DEPENDENCIES = [
  '@wayfind-sdk/core',
  '@wayfind-sdk/fixtures',
  '@wayfind-sdk/maplibre',
  '@wayfind-sdk/react',
  'clsx',
  'maplibre-gl',
  'react',
  'react-dom',
  'tailwind-merge',
]

type Manifest = { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }
type Lock = { packages: Record<string, Manifest & { resolved?: string }> }

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(ROOT, name), 'utf8')) as T
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(e.name) ? [path] : []
  })
}

function importsOf(text: string): string[] {
  return [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1])
}

describe('seam', () => {
  it('no old-SDK package in package.json or the lockfile', () => {
    const manifest = readJson<Manifest>('package.json')
    expect(Object.keys(manifest.dependencies ?? {}).sort()).toEqual(RUNTIME_DEPENDENCIES)
    const lock = readJson<Lock>('package-lock.json')
    expect(lock.packages[''].dependencies).toEqual(manifest.dependencies)
    expect(lock.packages[''].devDependencies).toEqual(manifest.devDependencies)
  })

  it('every vendored SDK lock entry resolves from the repository, not a registry', () => {
    const lock = readJson<Lock>('package-lock.json')
    const entries = Object.entries(lock.packages).filter(([key]) => key.includes('node_modules/@wayfind-sdk/'))
    expect(entries.length).toBeGreaterThan(0)
    for (const [, entry] of entries) expect(entry.resolved ?? '').toMatch(/^file:|^$/)
  })

  it('the seam types import no SDK', () => {
    expect(importsOf(readFileSync(join(SRC, 'map', 'types.ts'), 'utf8')).filter((s) => s.startsWith('@'))).toEqual([])
  })

  it('only the map and venue modules import a map package', () => {
    const offenders = sourceFiles(SRC).filter((file) => {
      const rel = file.slice(SRC.length + 1)
      if (rel.startsWith('map/') || rel.startsWith('venue/') || rel.startsWith('venues/') || rel.endsWith('.test.ts')) return false
      return importsOf(readFileSync(file, 'utf8')).some((s) => s.startsWith('maplibre-gl') || s.startsWith('@wayfind-sdk/maplibre') || s.startsWith('@wayfind-sdk/react'))
    })
    expect(offenders).toEqual([])
  })
})
