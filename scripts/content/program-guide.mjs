#!/usr/bin/env node
// دليل بناء الرحلة (PDF) من docs/journey/program-guide/guide.html ولقطات رحلته الحقيقية (e2e/admin-program-guide.spec.js):
//   PROGRAM_GUIDE_SHOTS=<مجلد> E2E_SERVERS=admin npx playwright test e2e/admin-program-guide.spec.js
//   node scripts/content/program-guide.mjs <مجلد>
// اللقطات داخل الملف وحده ولا تُودع. الخطوط من admin-app/public/fonts
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const DIR = 'docs/journey/program-guide';
const shots = process.argv[2];
if (!shots) { console.error('حدد مجلد اللقطات'); process.exit(1); }
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const root = (p) => (p.startsWith('/shots/') ? join(shots, p.slice(7)) : p.startsWith('/fonts/') || p.startsWith('/assets/') ? join('admin-app/public', p) : join(DIR, p));
const server = createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url || '/', 'http://x').pathname));
  try { const body = await readFile(root(p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => { server.listen(0, '127.0.0.1', () => ok(null)); });
const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
try {
  const page = await browser.newPage();
  const missing = [];
  page.on('response', (r) => { if (r.status() >= 400) missing.push(r.url()); });
  await page.goto(`http://127.0.0.1:${port}/guide.html`, { waitUntil: 'networkidle' });
  // العلامات على لقطة اللوحة من مواضع أجزائها لحظة التصوير، لا من أرقام مكتوبة باليد
  const boxes = JSON.parse(await readFile(join(shots, 'boxes.json'), 'utf8'));
  const over = await page.evaluate(async (b) => {
    for (const m of document.querySelectorAll('[data-at]')) {
      const x = b[m.dataset.at];
      m.style.right = `${((b.self.x + b.self.width - x.x - x.width) / b.self.width) * 100}%`;
      m.style.top = `${((x.y - b.self.y) / b.self.width) * m.parentElement.clientWidth}px`;
    }
    await document.fonts.ready;
    return [...document.querySelectorAll('.page')].map((p, i) => ({ i: i + 1, over: p.scrollHeight - p.clientHeight })).filter((x) => x.over > 1);
  }, boxes);
  if (missing.length || over.length) throw new Error(`ناقص: ${missing.join(' ') || 'لا شيء'}. صفحات تجاوزت: ${JSON.stringify(over)}`);
  await page.pdf({ path: `${DIR}/program-guide.pdf`, preferCSSPageSize: true, printBackground: true, tagged: true, outline: true });
  console.log(`${DIR}/program-guide.pdf`);
} finally { await browser.close(); server.close(); }
