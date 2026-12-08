#!/usr/bin/env node
'use strict';

// Starts the native binary that npm installed for this platform and passes
// arguments, stdin, stdout, stderr, the exit status and termination signals
// through unchanged. stdout carries MCP JSON-RPC or a hook response, so the
// launcher never writes to it: diagnostics go to stderr only.
//
// Plugins call it in exec form, with no shell, for example
// `node <plugin root>/node_modules/<package>/launcher.js serve`. The main
// package names the binary in the `tokensaveNative.binary` field of its
// package.json; the binary itself comes from the matching optional
// dependency, which npm installs only on the platform it was built for.

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { PLATFORMS, findPlatform, executableName, platformPackageName } = require('./platforms');

const LOG_PREFIX = '[tokensave-native]';
// Exit status when the launcher itself fails. Never 2: Claude Code reads a
// hook's exit status 2 as "block this tool call", and a missing binary must
// not block the agent.
const EXIT_LAUNCHER_FAILURE = 1;
const FORWARDED_SIGNALS = Object.freeze(['SIGINT', 'SIGTERM', 'SIGHUP']);
const EXECUTABLE_MODE = 0o755;

class LauncherError extends Error {}

/**
 * Finds the binary for `os`/`cpu`. `resolvePackageDir(name)` returns the
 * directory of an installed package or throws if it is not installed.
 */
function resolveBinary({ manifest, os, cpu, resolvePackageDir }) {
  const binary = manifest.tokensaveNative && manifest.tokensaveNative.binary;
  if (typeof binary !== 'string' || binary === '') {
    throw new LauncherError(`${manifest.name}: package.json has no tokensaveNative.binary field. Reinstall the plugin.`);
  }
  const platform = findPlatform(os, cpu);
  if (!platform) {
    const supported = PLATFORMS.map((entry) => entry.key).join(', ');
    throw new LauncherError(`${os}-${cpu} is not supported. Supported platforms: ${supported}.`);
  }
  const packageName = platformPackageName(manifest.name, platform.key);
  let packageDir;
  try {
    packageDir = resolvePackageDir(packageName);
  } catch {
    throw new LauncherError(
      `${packageName} is not installed. The agent installs it with the plugin's npm dependencies, ` +
        'which needs npm on PATH. Reinstall or update the plugin, then start a new session.',
    );
  }
  const binaryPath = path.join(packageDir, 'bin', executableName(binary, os));
  if (!fs.existsSync(binaryPath)) {
    throw new LauncherError(`${packageName} does not contain ${path.basename(binaryPath)}. Reinstall the plugin.`);
  }
  return binaryPath;
}

function resolveInstalledPackageDir(name) {
  return path.dirname(require.resolve(`${name}/package.json`, { paths: [__dirname] }));
}

// npm can drop the executable bit when it packs or unpacks a file, and the
// agent installs dependencies with lifecycle scripts disabled, so no
// postinstall step can restore it. The file is in the user's own
// node_modules, so setting it here needs no extra privilege.
function ensureExecutable(binaryPath) {
  if (process.platform === 'win32') return;
  try {
    fs.accessSync(binaryPath, fs.constants.X_OK);
  } catch {
    fs.chmodSync(binaryPath, EXECUTABLE_MODE);
  }
}

function fail(message) {
  process.stderr.write(`${LOG_PREFIX} ${message}\n`);
  process.exit(EXIT_LAUNCHER_FAILURE);
}

function main() {
  let binaryPath;
  try {
    binaryPath = resolveBinary({
      manifest: require('./package.json'),
      os: process.platform,
      cpu: process.arch,
      resolvePackageDir: resolveInstalledPackageDir,
    });
    ensureExecutable(binaryPath);
  } catch (error) {
    fail(error instanceof LauncherError ? error.message : `cannot prepare the native binary: ${error.message}`);
    return;
  }

  const child = spawn(binaryPath, process.argv.slice(2), { stdio: 'inherit', windowsHide: true });
  const forward = (signal) => {
    if (child.exitCode === null && child.signalCode === null) child.kill(signal);
  };
  for (const signal of FORWARDED_SIGNALS) process.on(signal, forward);

  child.on('error', (error) => fail(`cannot start ${binaryPath}: ${error.message}`));
  child.on('exit', (code, signal) => {
    for (const forwarded of FORWARDED_SIGNALS) process.removeListener(forwarded, forward);
    if (signal) {
      // End the same way the binary did, so the agent sees the signal.
      try {
        process.kill(process.pid, signal);
        return;
      } catch {
        // Windows cannot raise every POSIX signal on itself.
      }
      process.exit(EXIT_LAUNCHER_FAILURE);
      return;
    }
    process.exit(code === null ? EXIT_LAUNCHER_FAILURE : code);
  });
}

if (require.main === module) main();

module.exports = { resolveBinary, LauncherError, EXIT_LAUNCHER_FAILURE };
