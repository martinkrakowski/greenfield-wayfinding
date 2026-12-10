#!/usr/bin/env node
// Usage: node scripts/vendor-sdk.mjs <path-to-sdk-checkout>
// Runs the SDK's `npm run pack`, copies the tarballs and manifest into vendor/wayfind-sdk/ and verifies
// each sha256. Refuses a dirty build. Publishes nothing.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { manifestProblems } from './vendor-lib.mjs'

const sdkArg = process.argv[2]
if (sdkArg === undefined) {
  console.error('usage: node scripts/vendor-sdk.mjs <path-to-sdk>')
  process.exit(2)
}
const sdk = resolve(sdkArg)
const root = fileURLToPath(new URL('..', import.meta.url))
const target = join(root, 'vendor', 'wayfind-sdk')

const pack = spawnSync('npm', ['run', 'pack'], { cwd: sdk, stdio: 'inherit' })
if (pack.status !== 0) process.exit(pack.status ?? 1)

const artifacts = join(sdk, 'artifacts')
const manifest = JSON.parse(readFileSync(join(artifacts, 'manifest.json'), 'utf8'))
if (manifest.dirty === true) {
  console.error('refusing a manifest with dirty: true; pack from a clean checkout')
  process.exit(1)
}

mkdirSync(target, { recursive: true })
for (const { file } of manifest.packages) copyFileSync(join(artifacts, file), join(target, file))
writeFileSync(join(target, 'VENDOR.json'), `${JSON.stringify(manifest, null, 2)}\n`)

const problems = manifestProblems(manifest, (file) => readFileSync(join(target, file)))
if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`vendored ${manifest.packages.length} packages from SDK commit ${manifest.commit.slice(0, 12)}`)
