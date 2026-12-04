// ASTRA DRIFT — screenshot tool (development only, never handed in).
// Serves game/ on localhost, opens each ?shot= scene in headless Chromium,
// waits for window.__shotReady, and writes a real render of the game's own
// code to screenshots/ as a JPEG. Fails loudly on console errors, page
// errors, or any request that is not to localhost.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/token-radar-01/shot-tools/node_modules/playwright-core');

const here = fileURLToPath(new URL('.', import.meta.url));
const gameRoot = resolve(join(here, 'game'));
const shotsDir = join(here, 'screenshots');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  let pathname = url.pathname;
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400).end('bad request');
    return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(gameRoot, normalize(pathname)));
  if (file !== gameRoot && !file.startsWith(gameRoot + sep)) {
    response.writeHead(403).end('forbidden');
    return;
  }
  let size;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error('not a file');
    size = stats.size;
  } catch {
    response.writeHead(404).end('not found');
    return;
  }
  response.writeHead(200, {
    'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': size,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
});

await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
const port = server.address().port;
console.log(`serving game/ on http://127.0.0.1:${port}`);

const browser = await chromium.launch({
  executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: ['--no-sandbox', '--disable-gpu'],
});

const SHOTS = [
  { name: '1-start.jpg', query: '?shot=start&seed=20261204' },
  { name: '2-play.jpg', query: '?shot=play&seed=20261204' },
  { name: '3-deep.jpg', query: '?shot=play2&seed=20261204' },
  { name: '4-end.jpg', query: '?shot=end&seed=20261204' },
];

let failed = false;
for (const shot of SHOTS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const problems = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`page error: ${err.message}`));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(`http://127.0.0.1:${port}`) && !url.startsWith('data:')) {
      problems.push(`network request outside game/: ${url}`);
    }
  });
  await page.goto(`http://127.0.0.1:${port}/${shot.query}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 120000 });
  } catch {
    problems.push('timed out waiting for __shotReady');
  }
  const info = await page.evaluate(() => {
    const canvas = document.getElementById('game');
    return { canvas: canvas ? `${canvas.width}x${canvas.height}` : 'missing' };
  });
  let quality = 85;
  let path = join(shotsDir, shot.name);
  await page.screenshot({ path, type: 'jpeg', quality });
  let bytes = statSync(path).size;
  if (bytes > 262144) {
    quality = 70;
    await page.screenshot({ path, type: 'jpeg', quality });
    bytes = statSync(path).size;
  }
  console.log(`${shot.name}: ${bytes} bytes (quality ${quality}), canvas ${info.canvas}${problems.length ? ` — PROBLEMS: ${problems.join(' | ')}` : ''}`);
  if (problems.length > 0 || bytes > 262144) failed = true;
  await page.close();
}

await browser.close();
server.close();
if (failed) {
  console.error('shots: FAILED — see problems above');
  process.exitCode = 1;
} else {
  console.log('shots: all 4 screenshots written, no console errors, no outside requests');
}
