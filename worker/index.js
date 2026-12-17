import { MongoClient } from 'mongodb';
import { notifyOwner } from './notify.js';

const maxBytes = 16384;
const localHosts = ['localhost', '127.0.0.1'];

async function saveMessage(uri, message) {
  // Workers cannot reuse TCP connections across separate requests.
  const client = new MongoClient(uri, {
    maxPoolSize: 1,
    serverSelectionTimeoutMS: 6000,
    timeoutMS: 10000,
  });
  try {
    const collection = client.db('portfolio').collection('messages');
    const result = await collection.insertOne({ ...message, createdAt: new Date() });
    if (!result.acknowledged) throw new Error('Unconfirmed write');
    return result.insertedId.toHexString();
  } finally {
    await client.close().catch(() => console.error('Failed to close MongoDB connection'));
  }
}

async function readMessage(request) {
  // Count streamed bytes as well as Content-Length to handle chunked requests.
  if (Number(request.headers.get('content-length')) > maxBytes) return 413;
  if (!request.body) return 400;
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  for await (const chunk of request.body) {
    bytes += chunk.length;
    if (bytes > maxBytes) return 413;
    text += decoder.decode(chunk, { stream: true });
  }
  const data = JSON.parse(text + decoder.decode());
  if (!data || typeof data !== 'object' || data.website) return 400;
  const fields = {};
  for (const [field, limit] of Object.entries({ name: 100, email: 254, message: 3000 })) {
    const value = data[field];
    if (typeof value !== 'string' || !value.trim() || value.length > limit) return 400;
    fields[field] = value.trim();
  }
  // Reply-To must contain one mailbox, without display names or extra recipients.
  if (/[\x00-\x1f\x7f\u2028\u2029]/.test(fields.name) ||
      !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(fields.email)) return 400;
  return fields;
}

export async function handleContact(request, env, save = saveMessage, ctx) {
  const url = new URL(request.url);
  if (url.pathname !== '/api/contact') return new Response(null, { status: 404 });
  const origin = request.headers.get('Origin');
  const local = localHosts.includes(url.hostname) &&
    localHosts.some(host => origin === 'http://' + host + ':4173');
  if (!origin || (!local && origin !== env.SITE_ORIGIN)) {
    return new Response(null, { status: 403 });
  }
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  const reply = (status, error) => Response.json(error ? { error } : { ok: true }, { status, headers });

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, 'Use POST.');
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply(415, 'Expected JSON.');
  }

  const data = await readMessage(request).catch(() => 400);
  if (data === 413) return reply(413, 'Message too large.');
  if (data === 400) return reply(400, 'Check your name, email and message.');
  if (!env.MONGODB_URI) return reply(503, 'Contact form unavailable.');
  let messageId;
  try {
    const key = request.headers.get('CF-Connecting-IP') || 'local';
    const { success } = await env.CONTACT_LIMIT.limit({ key });
    if (!success) return reply(429, 'Please wait a minute before trying again.');
    messageId = await save(env.MONGODB_URI, data);
  } catch (error) {
    // Database errors can include credentials or message content.
    console.error('Contact submission failed', error.name);
    return reply(503, 'Could not save your message.');
  }

  // Once saved, a notification failure must never prompt a duplicate submission.
  const notification = notifyOwner(env, data, messageId);
  if (ctx) ctx.waitUntil(notification);
  else await notification;
  return reply(201);
}

export default { fetch: (request, env, ctx) => handleContact(request, env, saveMessage, ctx) };
