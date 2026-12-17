import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';

export async function build(workerUrl) {
  const api = workerUrl ? new URL(workerUrl) : null;
  if (api && (api.href !== api.origin + '/' ||
      (api.protocol !== 'https:' && api.origin !== 'http://127.0.0.1:8787'))) {
    throw new Error('WORKER_URL must be an HTTPS origin without a path.');
  }
  await mkdir('dist/assets', { recursive: true });
  for (const file of ['script.js', 'style.css', 'thankyou.html']) {
    await copyFile('site/' + file, 'dist/' + file);
  }
  for (const asset of await readdir('site/assets', { withFileTypes: true })) {
    if (asset.isFile() && /\.(jpg|svg|png|webp|pdf)$/.test(asset.name)) {
      await copyFile('site/assets/' + asset.name, 'dist/assets/' + asset.name);
    }
  }
  const page = await readFile('site/index.html', 'utf8');
  await writeFile('dist/index.html', page.replace('data-api=""', 'data-api="' + (api?.origin ?? '') + '"'));
  for (const font of ['inter', 'manrope']) {
    const dir = 'node_modules/@fontsource-variable/' + font;
    await copyFile(dir + '/files/' + font + '-latin-wght-normal.woff2', 'dist/assets/' + font + '.woff2');
    await copyFile(dir + '/LICENSE', 'dist/assets/' + font + '-license.txt');
  }
}

if (import.meta.main) {
  if (!process.env.WORKER_URL) console.warn('WORKER_URL is unset. Visitors can contact you by email.');
  await build(process.env.WORKER_URL);
}
