#!/usr/bin/env node
// Dev-only script: run by hand to refresh vendor/wayfind-sdk/ from a clean SDK checkout.
// The SDK directory is WAYFIND_SDK_DIR, or ../wayfind-sdk next to this repository. There are no arguments.
// Runs the SDK's `npm run pack`, copies the tarballs and manifest and verifies each sha256. Publishes nothing.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { manifestProblems } from './vendor-lib.mjs'

const SDK_ROOT_NAME = 'wayfind-sdk'
const root = fileURLToPath(new URL('..', import.meta.url))
const target = join(root, 'vendor', 'wayfind-sdk')

function fail(message) {
  console.error(message)
  process.exit(1)
}

/** The SDK directory, accepted only if it holds the SDK's root package.json. */
function sdkDirectory() {
  const dir = resolve(root, process.env.WAYFIND_SDK_DIR ?? '../wayfind-sdk')
  const packageJson = join(dir, 'package.json')
  if (!existsSync(dir) || !statSync(dir).isDirectory() || !existsSync(packageJson)) {
    fail('the SDK directory is missing or has no package.json; set WAYFIND_SDK_DIR')
  }
  if (JSON.parse(readFileSync(packageJson, 'utf8')).name !== SDK_ROOT_NAME) {
    fail(`the SDK directory's package.json is not named ${SDK_ROOT_NAME}`)
  }
  return dir
}

const sdk = sdkDirectory()
// Dev-only script: npm is looked up on PATH on the developer's own machine.
const pack = spawnSync('npm', ['run', 'pack'], { cwd: sdk, stdio: 'ignore' }) // NOSONAR
if (pack.status !== 0) fail('npm run pack failed in the SDK; run it there to see why')

const artifacts = join(sdk, 'artifacts')
const manifest = JSON.parse(readFileSync(join(artifacts, 'manifest.json'), 'utf8'))
if (manifest.dirty === true) fail('refusing a manifest with dirty: true; pack from a clean checkout')

mkdirSync(target, { recursive: true })
for (const { file } of manifest.packages) copyFileSync(join(artifacts, file), join(target, file))
writeFileSync(join(target, 'VENDOR.json'), `${JSON.stringify(manifest, null, 2)}\n`)

const problems = manifestProblems(manifest, (file) => readFileSync(join(target, file)))
if (problems.length > 0) fail(`${problems.length} tarball(s) do not match the manifest`)
for (const { name, file, sha256 } of manifest.packages) console.log(`${name} ${file} sha256:${sha256}`)
console.log(`vendored ${manifest.packages.length} packages`)
