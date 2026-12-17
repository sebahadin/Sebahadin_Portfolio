// Upload only the Atlas secret, even if other local settings share the .env file.
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, unlink, writeFile, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const { MONGODB_URI } = parseEnv(await readFile('.env', 'utf8'));
if (!MONGODB_URI?.startsWith('mongodb+srv://') || MONGODB_URI.includes('CLUSTER.mongodb.net')) {
  throw new Error('Set MONGODB_URI to the Atlas connection string in the root .env file.');
}

const directory = await mkdtemp(join(tmpdir(), 'portfolio-'));
const file = join(directory, 'secret.json');
try {
  await writeFile(file, JSON.stringify({ MONGODB_URI }), { mode: 0o600 });
  const result = spawnSync('wrangler', ['deploy', '--secrets-file', file, ...process.argv.slice(2)], {
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await unlink(file);
  await rmdir(directory);
}
