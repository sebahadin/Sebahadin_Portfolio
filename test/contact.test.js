import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleContact } from '../worker/index.js';

const origin = 'https://sebahadin.github.io';
const env = {
  SITE_ORIGIN: origin,
  MONGODB_URI: 'test-only',
  CONTACT_LIMIT: { limit: async () => ({ success: true }) },
};
const message = { name: 'Seb', email: 'hello@example.com', message: 'Hello!' };
function request(body = message, options = {}) {
  const { method = 'POST', source = origin, type = 'application/json', path = '/api/contact' } = options;
  return new Request('https://example.workers.dev' + path, {
    method, headers: { Origin: source, 'Content-Type': type },
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
}

test('supports preflight and only accepts the configured browser origin', async () => {
  const res = await handleContact(request(null, { method: 'OPTIONS' }), env);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin);
  for (const source of ['https://sebahadin.github.io.example.com', 'http://localhost:4173', 'null']) {
    const blocked = await handleContact(request(message, { source }), env);
    assert.equal(blocked.status, 403);
    assert.equal(blocked.headers.has('Access-Control-Allow-Origin'), false);
  }
});

test('does not expose messages or allow unsupported routes and formats', async () => {
  for (const [option, status] of [[{ method: 'GET' }, 405], [{ path: '/' }, 404], [{ type: 'text/plain' }, 415]]) {
    assert.equal((await handleContact(request(null, option), env)).status, status);
  }
});

test('trims input and sends only the three approved string fields to the database', async () => {
  let saved;
  const res = await handleContact(request({ ...message, name: ' Seb ', _id: 'bad', createdAt: 'bad' }),
    env, async (uri, fields) => { saved = { uri, fields }; });
  assert.deepEqual(saved, { uri: env.MONGODB_URI, fields: message });
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { ok: true });
});

test('rejects invalid and oversized input before writing', async () => {
  let writes = 0;
  const invalid = ['{', null, {}, { ...message, website: 'bot' }, { ...message, email: 'invalid' },
    { ...message, message: '  ' }, { ...message, name: { $gt: '' } }, { ...message, name: 'a'.repeat(101) },
    { ...message, message: 'a'.repeat(3001) }];
  for (const body of invalid) {
    assert.equal((await handleContact(request(body), env, () => writes++)).status, 400);
  }
  assert.equal((await handleContact(request('a'.repeat(16385)), env, () => writes++)).status, 413);
  assert.equal(writes, 0);
});

test('rate limit and missing configuration prevent writes', async () => {
  let writes = 0;
  const blocked = { ...env, CONTACT_LIMIT: { limit: async () => ({ success: false }) } };
  assert.equal((await handleContact(request(), blocked, () => writes++)).status, 429);
  assert.equal((await handleContact(request(), { ...env, MONGODB_URI: '' }, () => writes++)).status, 503);
  assert.equal(writes, 0);
});

test('a rejected database write cannot trigger success or leak the error', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const res = await handleContact(request(), env, async () => { throw new Error('secret'); });
  assert.equal(res.status, 503);
  assert.doesNotMatch(await res.text(), /secret/);
  assert.doesNotMatch(JSON.stringify(log.mock.calls[0].arguments), /secret/);
});
