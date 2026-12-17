import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { build } from './build.js';

await build('http://127.0.0.1:8787');
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.pdf': 'application/pdf',
};
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = path === '/' ? '/index.html' : path;
    if (!/^\/(assets\/)?[\w.-]+$/.test(file) || !types[extname(file)]) throw new Error();
    const body = await readFile('dist' + file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(4173, '127.0.0.1', () => console.log('Portfolio at http://127.0.0.1:4173'));
const api = spawn('wrangler', ['dev', '--port', '8787', '--ip', '127.0.0.1'], { stdio: 'inherit' });
api.on('exit', code => {
  server.close();
  process.exitCode = code ?? 0;
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => api.kill(signal));
