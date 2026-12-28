// صور العلامة الفرعية من ملفاتها المتجهة: png/ بضعف قياس SVG، وأيقونات icon/، ثم أيقونات المنصة التي تستعملها.
// التشغيل بعد build-sub-brands.py: node scripts/brand/render-sub-brands.mjs
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const SUBS = ['project-planner', 'sspdf'];
// SSPDF تأخذ أيقوناتها من هنا (الرمز داخل منطقة الأمان 80٪ فالقابلة للقص مثلها). والمخطِّط في مستودعه، وينسخ منه بيده
const APP = { sspdf: { 'SSPDF/apple-touch-icon.png': 180, 'SSPDF/public/icon-192.png': 192, 'SSPDF/public/icon-512.png': 512, 'SSPDF/public/icon-maskable-512.png': 512 } };

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage();
const shoot = async (svg, w, h, transparent) => {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${w}px;height:${h}px}</style>${svg}`);
  return page.screenshot({ omitBackground: transparent });
};
// ICO بصورة PNG لكل مقاس: ترويسة ثم فهرس ثم الصور
const ico = (images) => {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let at = head.length;
  images.forEach(({ size, png }, i) => {
    const o = 6 + 16 * i;
    head[o] = size; head[o + 1] = size; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(png.length, o + 8); head.writeUInt32LE(at, o + 12);
    at += png.length;
  });
  return Buffer.concat([head, ...images.map((x) => x.png)]);
};
for (const sub of SUBS) {
  const dir = `brand/sub-brands/${sub}`;
  for (const f of readdirSync(`${dir}/svg`)) {
    const svg = readFileSync(`${dir}/svg/${f}`, 'utf8'), [, w, h] = svg.match(/ width="(\d+)" height="(\d+)"/);
    writeFileSync(`${dir}/png/${f.replace('.svg', '.png')}`, await shoot(svg, w * 2, h * 2, !svg.includes('<rect')));
  }
  const small = readFileSync(`${dir}/icon/favicon.svg`, 'utf8'), big = small.replaceAll('stroke-width="2.4"', 'stroke-width="1.4"');
  const icon = (n) => shoot(n > 64 ? big : small, n, n, false);
  for (const n of [512, 1024]) writeFileSync(`${dir}/icon/app-icon-${n}.png`, await icon(n));
  for (const n of [16, 32]) writeFileSync(`${dir}/icon/favicon-${n}.png`, await icon(n));
  for (const [f, n] of Object.entries(APP[sub] || {})) writeFileSync(f, await icon(n));
  if (sub === 'sspdf') {
    writeFileSync('SSPDF/favicon.svg', small);
    const images = [];
    for (const size of [16, 32, 48]) images.push({ size, png: await icon(size) });
    writeFileSync('SSPDF/favicon.ico', ico(images));
    // نسختا الواجهة داخل SSPDF/ لأن مجلدها يُنسخ وحده إلى مرآته (sync-from-mi.mjs)، ويحرس تطابقهما tests/brand
    mkdirSync('SSPDF/src/assets/brand', { recursive: true });
    for (const f of ['sspdf-symbol-light.svg', 'sspdf-vertical-light.svg']) writeFileSync(`SSPDF/src/assets/brand/${f}`, readFileSync(`${dir}/svg/${f}`));
  }
  console.log('✓', sub);
}
await browser.close();
