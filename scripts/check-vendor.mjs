#!/usr/bin/env node
// Fails unless every @wayfind-sdk/* lock entry resolves from vendor/ and each tarball matches VENDOR.json.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lockProblems, manifestProblems } from './vendor-lib.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const vendorDir = join(root, 'vendor', 'wayfind-sdk')
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'))
const manifest = JSON.parse(readFileSync(join(vendorDir, 'VENDOR.json'), 'utf8'))

const problems = [...lockProblems(lock), ...manifestProblems(manifest, (file) => readFileSync(join(vendorDir, file)))]
if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`vendor ok: ${manifest.packages.length} packages from SDK commit ${manifest.commit.slice(0, 12)}`)
