import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const minor = Number(version.split('.')[1]);
const channel = minor % 2 === 1 ? ['--pre-release'] : [];
const vsce = fileURLToPath(import.meta.resolve('@vscode/vsce/vsce'));
const result = spawnSync(process.execPath, [vsce, 'package', ...channel, ...process.argv.slice(2)], {
    stdio: 'inherit'
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
