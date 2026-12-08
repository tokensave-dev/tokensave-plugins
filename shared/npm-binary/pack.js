#!/usr/bin/env node
'use strict';

// Builds the npm packages that distribute a plugin's native binary:
//
// - one package per platform (`<name>-<platform>`), holding only the binary,
//   with npm `os` and `cpu` fields so npm installs it only where it runs;
// - the main package (`<name>`), holding the launcher and listing every
//   platform package as an exact-version optional dependency.
//
// The version comes from the binary's Cargo.toml, so it is written in one
// place only. The script writes package directories; publishing them is a
// separate, explicit step (see the release workflow).
//
// Usage:
//   node pack.js --config <npm.json> --cargo-toml <Cargo.toml>
//                --binaries <dir> --out <dir> [--expect-version <x.y.z>]
//
// <binaries>/<platform key>/<binary>[.exe] must exist for every platform in
// platforms.js.

const fs = require('node:fs');
const path = require('node:path');
const { PLATFORMS, executableName, platformPackageName } = require('./platforms');

const MAIN_PACKAGE_DIR = 'main';
const LAUNCHER_FILES = Object.freeze(['launcher.js', 'platforms.js']);
const MIN_NODE_VERSION = '>=18';
const EXECUTABLE_MODE = 0o755;
const REQUIRED_CONFIG_FIELDS = Object.freeze(['name', 'binary', 'description', 'license', 'repository']);
const OPTIONS = Object.freeze(['--config', '--cargo-toml', '--binaries', '--out', '--expect-version']);
const REQUIRED_OPTIONS = Object.freeze(['--config', '--cargo-toml', '--binaries', '--out']);

class PackError extends Error {}

/** Reads `version` from the `[package]` table of a Cargo.toml. */
function readCargoVersion(cargoToml) {
  let inPackage = false;
  for (const rawLine of cargoToml.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('[')) {
      inPackage = line === '[package]';
      continue;
    }
    const match = inPackage && /^version\s*=\s*"([^"]+)"/.exec(line);
    if (match) return match[1];
  }
  throw new PackError('Cargo.toml has no [package] version');
}

function validateConfig(config) {
  const missing = REQUIRED_CONFIG_FIELDS.filter((field) => !config[field]);
  if (missing.length > 0) throw new PackError(`npm config is missing: ${missing.join(', ')}`);
  if (!/^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/.test(config.name)) {
    throw new PackError(`npm config name is not a valid npm package name: ${config.name}`);
  }
  if (!/^[A-Za-z0-9._-]+$/.test(config.binary)) {
    throw new PackError(`npm config binary must be a plain file name: ${config.binary}`);
  }
}

function writeJson(file, value) {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function commonFields(config, version) {
  return { version, license: config.license, repository: config.repository };
}

function writePlatformPackage({ config, version, platform, binariesDir, outDir }) {
  const fileName = executableName(config.binary, platform.os);
  const source = path.join(binariesDir, platform.key, fileName);
  if (!fs.existsSync(source)) throw new PackError(`missing binary for ${platform.key}: ${source}`);

  const name = platformPackageName(config.name, platform.key);
  const dir = path.join(outDir, platform.key);
  fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
  const target = path.join(dir, 'bin', fileName);
  fs.copyFileSync(source, target);
  fs.chmodSync(target, EXECUTABLE_MODE);
  writeJson(path.join(dir, 'package.json'), {
    name,
    ...commonFields(config, version),
    description: `${config.description} (${platform.key} binary)`,
    os: [platform.os],
    cpu: [platform.cpu],
    files: ['bin/'],
  });
  fs.writeFileSync(
    path.join(dir, 'README.md'),
    `# ${name}\n\nThe ${platform.key} binary of [\`${config.name}\`](https://www.npmjs.com/package/${config.name}). Install that package instead.\n`,
  );
  return name;
}

function writeMainPackage({ config, version, platformNames, outDir }) {
  const dir = path.join(outDir, MAIN_PACKAGE_DIR);
  fs.mkdirSync(dir, { recursive: true });
  for (const file of LAUNCHER_FILES) fs.copyFileSync(path.join(__dirname, file), path.join(dir, file));
  writeJson(path.join(dir, 'package.json'), {
    name: config.name,
    ...commonFields(config, version),
    description: config.description,
    main: 'launcher.js',
    bin: { [config.binary]: 'launcher.js' },
    files: [...LAUNCHER_FILES],
    engines: { node: MIN_NODE_VERSION },
    optionalDependencies: Object.fromEntries(platformNames.map((name) => [name, version])),
    tokensaveNative: { binary: config.binary },
  });
  fs.writeFileSync(
    path.join(dir, 'README.md'),
    `# ${config.name}\n\n${config.description}.\n\nRun \`node node_modules/${config.name}/launcher.js <arguments>\`. ` +
      'npm installs the binary for your platform as an optional dependency, and the launcher starts it.\n',
  );
}

/** Writes every package under `outDir` and returns their names, platform packages first. */
function pack({ config, cargoToml, binariesDir, outDir, expectVersion }) {
  validateConfig(config);
  const version = readCargoVersion(cargoToml);
  if (expectVersion !== undefined && expectVersion !== version) {
    throw new PackError(`expected version ${expectVersion}, but Cargo.toml has ${version}`);
  }
  if (fs.existsSync(outDir) && fs.readdirSync(outDir).length > 0) {
    throw new PackError(`output directory is not empty: ${outDir}`);
  }
  const platformNames = PLATFORMS.map((platform) =>
    writePlatformPackage({ config, version, platform, binariesDir, outDir }),
  );
  writeMainPackage({ config, version, platformNames, outDir });
  return { version, packages: [...platformNames, config.name] };
}

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 2) {
    const [option, value] = [argv[index], argv[index + 1]];
    if (!OPTIONS.includes(option) || value === undefined) throw new PackError(`invalid argument: ${option}`);
    options[option] = value;
  }
  const missing = REQUIRED_OPTIONS.filter((option) => options[option] === undefined);
  if (missing.length > 0) throw new PackError(`missing ${missing.join(', ')}`);
  return options;
}

function main() {
  try {
    const options = parseArgs(process.argv.slice(2));
    const result = pack({
      config: JSON.parse(fs.readFileSync(options['--config'], 'utf8')),
      cargoToml: fs.readFileSync(options['--cargo-toml'], 'utf8'),
      binariesDir: options['--binaries'],
      outDir: options['--out'],
      expectVersion: options['--expect-version'],
    });
    process.stdout.write(`${result.packages.map((name) => `${name}@${result.version}`).join('\n')}\n`);
  } catch (error) {
    process.stderr.write(`pack: ${error.message}\n`);
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = { pack, readCargoVersion, PackError, MAIN_PACKAGE_DIR };
