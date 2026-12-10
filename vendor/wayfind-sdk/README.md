# Vendored SDK packages

Packed tarballs of the four consumer packages (core, fixtures, maplibre, react), built from a clean
checkout of the SDK's main branch. `VENDOR.json` is the SDK's own `artifacts/manifest.json`: the commit
they were built from and each tarball's sha256. The code is MIT; the Greenfield Commons venue data in the
fixtures package is CC0.

The packages are referenced from `package.json` with `file:` specs, pinned in `package-lock.json` by
integrity hash, and installed offline by `npm ci --ignore-scripts`. `npm run check:vendor` (run in CI)
fails if a lock entry resolves anywhere but this folder, or a tarball no longer matches `VENDOR.json`.

## Refresh

1. Check out the SDK's main branch cleanly (no local changes).
2. `npm run vendor-sdk` (the SDK is read from `WAYFIND_SDK_DIR`, default `../wayfind-sdk`) runs the SDK's `npm run pack`, copies the tarballs and manifest
   here and verifies each hash. It refuses a manifest with `dirty: true`.
3. `npm install --ignore-scripts` to update the lockfile, then `npm run check:vendor` and the usual checks.

When the SDK is published, replace the four `file:` specs with versions and delete this folder.
