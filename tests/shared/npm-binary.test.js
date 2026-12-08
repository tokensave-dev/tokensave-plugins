'use strict';

// Tests for shared/npm-binary: the packaging script and the launcher.
// Run with `node --test tests/shared/npm-binary.test.js`. Needs only Node.js.

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, describe, before, after } = require('node:test');

const SHARED_DIR = path.join(__dirname, '..', '..', 'shared', 'npm-binary');
const { PLATFORMS, findPlatform, executableName, platformPackageName } = require(path.join(SHARED_DIR, 'platforms'));
const { pack, readCargoVersion, PackError, MAIN_PACKAGE_DIR } = require(path.join(SHARED_DIR, 'pack'));
const { resolveBinary, LauncherError, EXIT_LAUNCHER_FAILURE } = require(path.join(SHARED_DIR, 'launcher'));

const REPO_ROOT = path.join(__dirname, '..', '..');
const CLAUDE_NPM_CONFIG = path.join(REPO_ROOT, 'claude-code', 'native', 'npm.json');
const CLAUDE_CARGO_TOML = path.join(REPO_ROOT, 'claude-code', 'native', 'Cargo.toml');

const CONFIG = Object.freeze({
  name: '@example/tool-native',
  binary: 'tool',
  description: 'Example tool',
  license: 'MIT',
  repository: { type: 'git', url: 'git+https://example.invalid/tool.git' },
});
const CARGO_TOML = '[package]\nname = "tool"\nversion = "1.2.3"\n\n[dependencies]\nversion = "9.9.9"\n';

// Paths with spaces and non-ASCII characters, as plugin caches can have.
function makeTempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokensave npm-binary ü '));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeFakeBinaries(dir, binary) {
  for (const platform of PLATFORMS) {
    const platformDir = path.join(dir, platform.key);
    fs.mkdirSync(platformDir, { recursive: true });
    fs.writeFileSync(path.join(platformDir, executableName(binary, platform.os)), `binary for ${platform.key}`);
  }
}

// Not fs.cpSync: on Windows, Node.js 22 aborts the whole process when it
// copies a path with non-ASCII characters (seen on 22.23.5).
function copyDir(source, target) {
  fs.mkdirSync(target, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

describe('platforms', () => {
  test('keys are unique and match os-cpu', () => {
    const keys = PLATFORMS.map((platform) => platform.key);
    assert.equal(new Set(keys).size, keys.length);
    for (const platform of PLATFORMS) assert.equal(platform.key, `${platform.os}-${platform.cpu}`);
  });

  test('findPlatform returns null for an unsupported platform', () => {
    assert.equal(findPlatform('freebsd', 'x64'), null);
    assert.equal(findPlatform('linux', 'ia32'), null);
    assert.equal(findPlatform('linux', 'x64').rustTarget, 'x86_64-unknown-linux-gnu');
  });

  test('executableName adds .exe only on Windows', () => {
    assert.equal(executableName('tool', 'win32'), 'tool.exe');
    assert.equal(executableName('tool', 'linux'), 'tool');
    assert.equal(executableName('tool', 'darwin'), 'tool');
  });
});

describe('pack', () => {
  test('readCargoVersion reads only the [package] version', () => {
    assert.equal(readCargoVersion(CARGO_TOML), '1.2.3');
    assert.equal(readCargoVersion('[package]\r\nversion = "0.1.0"\r\n'), '0.1.0');
    assert.throws(() => readCargoVersion('[dependencies]\nversion = "1"\n'), PackError);
  });

  test('writes platform packages and a main package with pinned optional dependencies', (t) => {
    const dir = makeTempDir(t);
    const binaries = path.join(dir, 'binaries');
    const out = path.join(dir, 'out');
    writeFakeBinaries(binaries, CONFIG.binary);

    const result = pack({ config: CONFIG, cargoToml: CARGO_TOML, binariesDir: binaries, outDir: out });

    assert.equal(result.version, '1.2.3');
    assert.equal(result.packages.at(-1), CONFIG.name, 'main package is published last');
    for (const platform of PLATFORMS) {
      const manifest = readJson(path.join(out, platform.key, 'package.json'));
      assert.equal(manifest.name, platformPackageName(CONFIG.name, platform.key));
      assert.equal(manifest.version, '1.2.3');
      assert.deepEqual(manifest.os, [platform.os]);
      assert.deepEqual(manifest.cpu, [platform.cpu]);
      const binaryPath = path.join(out, platform.key, 'bin', executableName(CONFIG.binary, platform.os));
      assert.equal(fs.readFileSync(binaryPath, 'utf8'), `binary for ${platform.key}`);
    }
    const main = readJson(path.join(out, MAIN_PACKAGE_DIR, 'package.json'));
    assert.equal(main.name, CONFIG.name);
    assert.deepEqual(main.tokensaveNative, { binary: CONFIG.binary });
    assert.deepEqual(
      main.optionalDependencies,
      Object.fromEntries(PLATFORMS.map((platform) => [platformPackageName(CONFIG.name, platform.key), '1.2.3'])),
    );
    for (const file of main.files) assert.ok(fs.existsSync(path.join(out, MAIN_PACKAGE_DIR, file)), file);
  });

  test('fails when a platform binary is missing', (t) => {
    const dir = makeTempDir(t);
    const binaries = path.join(dir, 'binaries');
    writeFakeBinaries(binaries, CONFIG.binary);
    fs.rmSync(path.join(binaries, 'win32-x64'), { recursive: true });
    assert.throws(
      () => pack({ config: CONFIG, cargoToml: CARGO_TOML, binariesDir: binaries, outDir: path.join(dir, 'out') }),
      /missing binary for win32-x64/,
    );
  });

  test('fails when the release tag version does not match Cargo.toml', (t) => {
    const dir = makeTempDir(t);
    const binaries = path.join(dir, 'binaries');
    writeFakeBinaries(binaries, CONFIG.binary);
    assert.throws(
      () =>
        pack({
          config: CONFIG,
          cargoToml: CARGO_TOML,
          binariesDir: binaries,
          outDir: path.join(dir, 'out'),
          expectVersion: '1.2.4',
        }),
      /expected version 1.2.4/,
    );
  });

  test('refuses a non-empty output directory and invalid config', (t) => {
    const dir = makeTempDir(t);
    const out = path.join(dir, 'out');
    fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, 'keep'), '');
    assert.throws(() => pack({ config: CONFIG, cargoToml: CARGO_TOML, binariesDir: dir, outDir: out }), /not empty/);
    assert.throws(
      () => pack({ config: { ...CONFIG, binary: '../tool' }, cargoToml: CARGO_TOML, binariesDir: dir, outDir: out }),
      /plain file name/,
    );
    assert.throws(
      () => pack({ config: { ...CONFIG, name: 'Bad Name' }, cargoToml: CARGO_TOML, binariesDir: dir, outDir: out }),
      /valid npm package name/,
    );
  });

  test('the Claude Code npm config is valid and versioned by its Cargo.toml', (t) => {
    const dir = makeTempDir(t);
    const config = readJson(CLAUDE_NPM_CONFIG);
    const binaries = path.join(dir, 'binaries');
    writeFakeBinaries(binaries, config.binary);
    const cargoToml = fs.readFileSync(CLAUDE_CARGO_TOML, 'utf8');
    const result = pack({ config, cargoToml, binariesDir: binaries, outDir: path.join(dir, 'out') });
    assert.equal(result.version, readCargoVersion(cargoToml));
    assert.equal(config.binary, 'tokensave-claude-code', 'must match the [[bin]] name in Cargo.toml');
  });
});

describe('launcher resolveBinary', () => {
  const manifest = { name: CONFIG.name, tokensaveNative: { binary: CONFIG.binary } };

  test('resolves the binary of the current platform package', (t) => {
    const dir = makeTempDir(t);
    fs.mkdirSync(path.join(dir, 'bin'));
    fs.writeFileSync(path.join(dir, 'bin', 'tool.exe'), '');
    const resolved = [];
    const binaryPath = resolveBinary({
      manifest,
      os: 'win32',
      cpu: 'x64',
      resolvePackageDir: (name) => {
        resolved.push(name);
        return dir;
      },
    });
    assert.deepEqual(resolved, ['@example/tool-native-win32-x64']);
    assert.equal(binaryPath, path.join(dir, 'bin', 'tool.exe'));
  });

  test('reports an unsupported platform', () => {
    assert.throws(
      () => resolveBinary({ manifest, os: 'freebsd', cpu: 'x64', resolvePackageDir: () => '' }),
      (error) => error instanceof LauncherError && /freebsd-x64 is not supported/.test(error.message),
    );
  });

  test('reports a missing platform package with a fix', () => {
    assert.throws(
      () =>
        resolveBinary({
          manifest,
          os: 'linux',
          cpu: 'x64',
          resolvePackageDir: () => {
            throw new Error('not found');
          },
        }),
      (error) => error instanceof LauncherError && /tool-native-linux-x64 is not installed.*npm on PATH/.test(error.message),
    );
  });

  test('reports a package without the binary or a manifest without tokensaveNative', (t) => {
    const dir = makeTempDir(t);
    assert.throws(
      () => resolveBinary({ manifest, os: 'linux', cpu: 'x64', resolvePackageDir: () => dir }),
      /does not contain tool/,
    );
    assert.throws(
      () => resolveBinary({ manifest: { name: CONFIG.name }, os: 'linux', cpu: 'x64', resolvePackageDir: () => dir }),
      /no tokensaveNative.binary/,
    );
  });
});

// Runs the packed launcher from a real node_modules layout. The "native
// binary" is a copy of the running Node.js executable, so the test needs no
// Rust build and works on every platform.
describe('launcher end to end', () => {
  const platform = findPlatform(process.platform, process.arch);
  let root;
  let launcher;

  before(() => {
    if (!platform) return;
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'tokensave launcher ü '));
    const binaries = path.join(root, 'binaries');
    const out = path.join(root, 'out');
    writeFakeBinaries(binaries, CONFIG.binary);
    fs.copyFileSync(process.execPath, path.join(binaries, platform.key, executableName(CONFIG.binary, platform.os)));
    pack({ config: CONFIG, cargoToml: CARGO_TOML, binariesDir: binaries, outDir: out });

    const modules = path.join(root, 'plugin dir', 'node_modules');
    const mainDir = path.join(modules, ...CONFIG.name.split('/'));
    fs.mkdirSync(path.dirname(mainDir), { recursive: true });
    copyDir(path.join(out, MAIN_PACKAGE_DIR), mainDir);
    // Only the current platform's package is installed, as npm would do.
    const platformDir = path.join(modules, ...platformPackageName(CONFIG.name, platform.key).split('/'));
    copyDir(path.join(out, platform.key), platformDir);
    if (process.platform !== 'win32') {
      // Simulate npm dropping the executable bit.
      fs.chmodSync(path.join(platformDir, 'bin', CONFIG.binary), 0o644);
    }
    launcher = path.join(mainDir, 'launcher.js');
  });

  after(() => {
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  const run = (args, input) => spawnSync(process.execPath, [launcher, ...args], { input, encoding: 'utf8' });

  test('passes arguments, stdin, stdout and the exit status through', { skip: !platform }, () => {
    const script =
      "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{process.stdout.write(s+'|'+process.argv.slice(1).join(','));process.exit(7)})";
    const result = run(['-e', script, 'a b', 'ü'], '{"hook":"input"}');
    assert.equal(result.stdout, '{"hook":"input"}|a b,ü');
    assert.equal(result.stderr, '');
    assert.equal(result.status, 7);
  });

  test('fails with exit status 1, a message on stderr and nothing on stdout when the binary is missing', { skip: !platform }, (t) => {
    const binary = path.join(
      root,
      'plugin dir',
      'node_modules',
      ...platformPackageName(CONFIG.name, platform.key).split('/'),
      'bin',
      executableName(CONFIG.binary, platform.os),
    );
    const moved = `${binary}.moved`;
    fs.renameSync(binary, moved);
    t.after(() => fs.renameSync(moved, binary));
    const result = run(['--version']);
    assert.equal(result.status, EXIT_LAUNCHER_FAILURE);
    assert.notEqual(result.status, 2, 'exit status 2 would block the tool call in Claude Code');
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /^\[tokensave-native\] .*does not contain/);
  });
});
