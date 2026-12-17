// Only upload the two Worker secrets, even if other settings share the .env file.
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, unlink, writeFile, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const { MONGODB_URI, RESEND_API_KEY } = parseEnv(await readFile('.env', 'utf8'));
if (!MONGODB_URI?.startsWith('mongodb+srv://') || MONGODB_URI.includes('CLUSTER.mongodb.net')) {
  throw new Error('Set MONGODB_URI to the Atlas connection string in the root .env file.');
}
if (!/^re_\S+$/.test(RESEND_API_KEY) || RESEND_API_KEY === 're_REPLACE_ME') {
  throw new Error('Set RESEND_API_KEY in the root .env file before deploying notifications.');
}

const directory = await mkdtemp(join(tmpdir(), 'portfolio-'));
const file = join(directory, 'secret.json');
try {
  await writeFile(file, JSON.stringify({ MONGODB_URI, RESEND_API_KEY }), { mode: 0o600 });
  const result = spawnSync('wrangler', ['deploy', '--secrets-file', file, ...process.argv.slice(2)], {
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await unlink(file);
  await rmdir(directory);
}
