'use strict';

// Platforms the native plugin binaries are built and published for. This is
// the single source of truth: the launcher, the packaging script and the
// release workflow's build matrix all read it.
//
// `os` and `cpu` use Node.js names (`process.platform`, `process.arch`), the
// same values npm matches against a package's `os` and `cpu` fields.
// `runner` is the GitHub Actions runner that builds `rustTarget`.
const PLATFORMS = Object.freeze([
  Object.freeze({ key: 'linux-x64', os: 'linux', cpu: 'x64', rustTarget: 'x86_64-unknown-linux-gnu', runner: 'ubuntu-22.04' }),
  Object.freeze({ key: 'linux-arm64', os: 'linux', cpu: 'arm64', rustTarget: 'aarch64-unknown-linux-gnu', runner: 'ubuntu-22.04-arm' }),
  Object.freeze({ key: 'darwin-x64', os: 'darwin', cpu: 'x64', rustTarget: 'x86_64-apple-darwin', runner: 'macos-latest' }),
  Object.freeze({ key: 'darwin-arm64', os: 'darwin', cpu: 'arm64', rustTarget: 'aarch64-apple-darwin', runner: 'macos-latest' }),
  Object.freeze({ key: 'win32-x64', os: 'win32', cpu: 'x64', rustTarget: 'x86_64-pc-windows-msvc', runner: 'windows-latest' }),
]);

const WINDOWS_OS = 'win32';
const WINDOWS_EXECUTABLE_SUFFIX = '.exe';

/** Returns the platform entry for a Node.js platform and architecture, or null. */
function findPlatform(os, cpu) {
  return PLATFORMS.find((platform) => platform.os === os && platform.cpu === cpu) || null;
}

/** File name of `binary` on `os`: Windows executables need the `.exe` suffix. */
function executableName(binary, os) {
  return os === WINDOWS_OS ? `${binary}${WINDOWS_EXECUTABLE_SUFFIX}` : binary;
}

/** Name of the npm package that carries the binary of `mainPackage` for one platform. */
function platformPackageName(mainPackage, platformKey) {
  return `${mainPackage}-${platformKey}`;
}

module.exports = { PLATFORMS, findPlatform, executableName, platformPackageName };
