import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LEGACY_PACKAGES } from './legacy/packages'

const SRC = join(__dirname, '..')
const LEGACY_DIR = join('map', 'legacy')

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
  it('seam: only src/map/legacy imports the old SDK packages', () => {
    const offenders: string[] = []
    for (const file of sourceFiles(SRC)) {
      const rel = relative(SRC, file)
      if (rel.startsWith(LEGACY_DIR + sep)) continue
      const bad = importsOf(readFileSync(file, 'utf8')).filter((spec) => LEGACY_PACKAGES.some((p) => spec === p || spec.startsWith(`${p}/`)))
      if (bad.length > 0) offenders.push(`${rel}: ${bad.join(', ')}`)
    }
    expect(offenders).toEqual([])
  })

  it('the seam types import no SDK', () => {
    expect(importsOf(readFileSync(join(SRC, 'map', 'types.ts'), 'utf8')).filter((s) => s.startsWith('@'))).toEqual([])
  })
})
