import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleContact } from '../worker/index.js';

const origin = 'https://sebahadin.github.io';
const env = {
  SITE_ORIGIN: origin,
  MONGODB_URI: 'test-only',
  RESEND_API_KEY: 're_test',
  RESEND_FROM_EMAIL: 'portfolio@example.org',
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

test('saves only approved fields, then emails the owner with the visitor as Reply-To', async t => {
  let saved;
  const events = [];
  const email = t.mock.method(globalThis, 'fetch', async () => {
    events.push('email');
    return Response.json({ id: 'test-email' });
  });
  const tasks = [];
  const visitor = { ...message, email: 'hello+job@example.com', message: 'Hello!\n<some text>' };
  const res = await handleContact(request({
    ...visitor, name: ' Seb ', _id: 'bad', createdAt: 'bad', to: 'third@example.org', reply_to: 'bad',
  }), env, async (uri, fields) => {
    await Promise.resolve();
    saved = { uri, fields };
    events.push('saved');
    return '01234';
  }, { waitUntil: task => tasks.push(task) });
  assert.equal(tasks.length, 1);
  await Promise.all(tasks);
  assert.deepEqual(saved, { uri: env.MONGODB_URI, fields: visitor });
  assert.deepEqual(events, ['saved', 'email']);
  const [url, options] = email.mock.calls[0].arguments;
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers.Authorization, 'Bearer re_test');
  assert.equal(options.headers['Idempotency-Key'], 'portfolio-contact/01234');
  const payload = JSON.parse(options.body);
  assert.deepEqual(payload.to, ['sad9798@nyu.edu']);
  assert.ok(payload.from.endsWith('<portfolio@example.org>'));
  assert.equal(payload.reply_to, visitor.email);
  assert.equal(payload.html, undefined);
  assert.ok(payload.text.includes(visitor.name) && payload.text.includes(visitor.message));
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { ok: true });
});

test('rejects invalid and oversized input before writing', async () => {
  let writes = 0;
  const invalid = ['{', null, {}, { ...message, website: 'bot' }, { ...message, email: 'invalid' },
    { ...message, email: 'other@example.org,hello@example.org' },
    { ...message, email: 'visitor@example.org\r\nBcc:another@example.org' },
    { ...message, name: 'Visitor\nBcc: someone@example.org' },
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
  const email = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const log = t.mock.method(console, 'error', () => {});
  const res = await handleContact(request(), env, async () => { throw new Error('secret'); });
  assert.equal(res.status, 503);
  assert.equal(email.mock.callCount(), 0);
  assert.doesNotMatch(await res.text(), /secret/);
  assert.doesNotMatch(JSON.stringify(log.mock.calls[0].arguments), /secret/);
});

test('a permanent email error keeps the successful insert and logs no visitor data', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const email = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ message: 'secret error' }, { status: 403 }));
  const save = t.mock.fn(async () => 'saved-id');
  const res = await handleContact(request(), env, save);
  assert.equal(res.status, 201);
  assert.equal(save.mock.callCount(), 1);
  assert.equal(email.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, ['Portfolio notification failed', 'saved-id', 403]);
});

test('transient email failures retry with the same key and no second database write', async t => {
  const email = t.mock.method(globalThis, 'fetch', async () => Response.json({ id: 'email' }));
  email.mock.mockImplementationOnce(async () => { throw new Error('timeout'); });
  const save = t.mock.fn(async () => 'saved-id');
  const res = await handleContact(request(), env, save);
  assert.equal(res.status, 201);
  assert.equal(save.mock.callCount(), 1);
  assert.equal(email.mock.callCount(), 2);
  const [first, second] = email.mock.calls.map(call => call.arguments[1]);
  assert.equal(first.headers['Idempotency-Key'], 'portfolio-contact/saved-id');
  assert.deepEqual(first.headers, second.headers);
  assert.equal(first.body, second.body);
});

test('missing email credentials leave database submissions working locally', async t => {
  t.mock.method(console, 'error', () => {});
  const email = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const save = t.mock.fn(async () => 'saved-id');
  const res = await handleContact(request(), { ...env, RESEND_API_KEY: '' }, save);
  assert.equal(res.status, 201);
  assert.equal(save.mock.callCount(), 1);
  assert.equal(email.mock.callCount(), 0);
});
