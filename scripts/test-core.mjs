/**
 * Compiles the framework-free TypeScript core to CommonJS in a temp folder,
 * then runs every unit suite in tests/unit with the built-in Node test runner.
 *
 * Usage: node scripts/test-core.mjs [--coverage]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const outDir = mkdtempSync(join(tmpdir(), 'aeropulse-'));
const isWindows = process.platform === 'win32';
const coverage = process.argv.includes('--coverage');

try {
  execFileSync(isWindows ? 'tsc.cmd' : 'tsc', ['-p', 'tsconfig.test.json', '--outDir', outDir], {
    stdio: 'inherit',
    shell: isWindows,
  });

  const suites = readdirSync('tests/unit')
    .filter((f) => f.endsWith('.test.cjs'))
    .map((f) => join('tests/unit', f));

  execFileSync(
    process.execPath,
    ['--test', ...(coverage ? ['--experimental-test-coverage'] : []), ...suites],
    { stdio: 'inherit', env: { ...process.env, AEROPULSE_BUILD: outDir, TZ: 'UTC' } },
  );
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
