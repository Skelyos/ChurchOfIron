import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const cli = fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url));
const result = spawnSync(process.execPath, [
  cli, 'build', '--configuration', 'production',
  `--define=__APP_VERSION__=${JSON.stringify(version)}`,
  `--define=__BUILD_ID__=${JSON.stringify(randomUUID())}`,
], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
