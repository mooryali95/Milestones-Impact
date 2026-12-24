// قائمة «تنزيل ▾» في صفحة المبادرة ومؤشر التقدم الواحد والبديل المصور (2026-12-15). الخلفية مُحاكاة، والخادم بلا تذكرة (pdf: null)
// فيُبنى الملف في المتصفح: لا حبر على أي حد صفحة (من صور الملف نفسه)، وكل عنوان باب في صفحة واحدة يبدأ بها، والمؤشر يبلغ 100
// ويبقى بعد إغلاق القائمة، وسطر البديل المصور ظاهر. والقائمة تحت الزر داخل الشاشة على الحاسوب وعلى 390.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { EXPORT_PROGRESS_AR } from '../supabase/functions/leaders-api/labels.js';
import { capLinks } from './support/cap-tabs.js';

const ADMIN = 'http://localhost:4303/';
const FULL = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
// مبادرة طويلة: كل حقل نصي يُضاعف، فتمتد الأبواب على صفحات وتقع حدود كثيرة داخل نص وعناوين
const LONG = (() => {
  const d = structuredClone(FULL);
  const grow = (v) => (typeof v === 'string' && v.length > 40 ? `${v} ${v} ${v}` : Array.isArray(v) ? v.map(grow) : v);
  d.sections = d.sections.map((s) => ({ ...s, fields: s.fields.map((f) => ({ ...f, value: grow(f.value) })) }));
  return d;
})();
const PATH = [
  { key: 'card', label: 'بطاقة المبادرة', state: 'done', at: '2026-10-20T08:00:00Z', by: 'د. نورة', by_role: 'المستشار' },
  { key: 'chapters', label: 'الفصول', state: 'current', at: null, by: null, by_role: null, note: 'الجاهزية 60٪' },
];
const detail = { success: true, doc: LONG, readiness: 60, ready_min: 85, checks: [], max_revisions: 2, returns_left: null, priority: null, qr_state: null, sections: [],
  return_kind: null, sponsor_email: null, changes: null, rubric: [], capstone: { status: 'draft', revisions: 0 }, path: PATH, leader: null, decision_state: null, pdf: null };

async function boot(page) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const out = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.capstones': { success: true, rows: [], capstones: [], total: 0, page: 1, per: 50, pages: 1, counts: { stages: {}, flags: {} }, facets: {}, ids: [] },
      'admin.capstone': detail,
      'admin.doc-export': { success: true, doc: LONG, fingerprint: null, stage: null, clean: false, pdf: null },
    }[b.action] ?? { success: true };
    await route.fulfill({ json: out });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p01'; });
  await expect(page.getByTestId('cap-decision')).toBeVisible();
  await capLinks(page);
  await expect(page.getByTestId('cps-download-btn')).toBeVisible();
}

async function menuUnderButton(page) {
  const btn = page.getByTestId('cps-download-btn');
  await btn.click();
  const menu = page.getByTestId('cps-download-menu');
  await expect(menu).toBeVisible();
  await page.waitForTimeout(100);
  const b = await btn.boundingBox();
  const m = await menu.boundingBox();
  const vw = page.viewportSize().width;
  // تحت الزر مباشرة، وداخل الشاشة كلها، ومتداخل أفقيًا مع الزر (لا في زاوية بعيدة)
  expect(m.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
  expect(m.y).toBeLessThanOrEqual(b.y + b.height + 12);
  expect(m.x).toBeGreaterThanOrEqual(0);
  expect(m.x + m.width).toBeLessThanOrEqual(vw);
  expect(Math.min(m.x + m.width, b.x + b.width) - Math.max(m.x, b.x)).toBeGreaterThan(0);
  // خيارات الوثيقة النهائية داخل القائمة نفسها، لا لوح عائم فوقها
  await page.getByTestId('final-export-toggle').click();
  const panel = page.getByTestId('final-export-panel');
  await expect(panel).toBeVisible();
  expect(await panel.evaluate((el) => getComputedStyle(el).position)).toBe('static');
  expect(await menu.evaluate((el, p) => el.contains(p), await panel.elementHandle())).toBe(true);
  const p = await panel.boundingBox();
  expect(p.x).toBeGreaterThanOrEqual(0);
  expect(p.x + p.width).toBeLessThanOrEqual(vw);
}

test('القائمة تحت الزر داخل الشاشة على الحاسوب', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await boot(page);
  await menuUnderButton(page);
});

test('القائمة تحت الزر داخل الشاشة على 390', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await menuUnderButton(page);
});

// ── صور صفحات الملف (jsPDF: صورة JPEG لكل صفحة) ──
function pageJpegs(buf) {
  const s = buf.toString('latin1');
  const objs = new Map();
  for (const m of s.matchAll(/(\d+) 0 obj\s*([\s\S]*?)endobj/g)) {
    const body = m[2];
    const at = body.indexOf('stream');
    if (at < 0) { objs.set(Number(m[1]), { dict: body }); continue; }
    const dict = body.slice(0, at);
    const len = Number(dict.match(/\/Length (\d+)/)?.[1] || 0);
    const start = m.index + m[0].indexOf(body) + at + 'stream'.length + (body[at + 6] === '\r' ? 2 : 1);
    objs.set(Number(m[1]), { dict, data: buf.subarray(start, start + len) });
  }
  const content = (o) => (/FlateDecode/.test(o.dict) ? inflateSync(o.data) : o.data).toString('latin1');
  const xo = new Map();
  for (const o of objs.values()) { const x = o.dict.match(/\/XObject\s*<<([\s\S]*?)>>/); if (x) for (const m of x[1].matchAll(/\/(\S+) (\d+) 0 R/g)) xo.set(m[1], Number(m[2])); }
  // ترتيب الصفحات من شجرة /Kids
  const kids = [...objs.values()].find((o) => /\/Type \/Pages/.test(o.dict))?.dict.match(/\/Kids\s*\[([^\]]*)\]/)?.[1] || '';
  return [...kids.matchAll(/(\d+) 0 R/g)].map((k) => {
    const o = objs.get(Number(k[1]));
    const ids = [...(o.dict.match(/\/Contents\s*(\[[^\]]*\]|\d+ 0 R)/)?.[1] || '').matchAll(/(\d+) 0 R/g)].map((x) => Number(x[1]));
    const c = ids.map((id) => content(objs.get(id))).join('\n');
    const name = [...c.matchAll(/\/(\S+) Do/g)].map((m) => m[1]).find((n) => /DCTDecode/.test(objs.get(xo.get(n))?.dict || ''));
    return objs.get(xo.get(name)).data.toString('base64');
  });
}

test.describe.configure({ timeout: 300000 });
test.use({ launchOptions: { ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } } });

test('البديل المصور لمبادرة طويلة: لا حبر على حد، وكل باب في صفحة واحدة يبدأ بها، والمؤشر يبلغ 100 ويبقى بعد إغلاق القائمة', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const warns = [];
  page.on('console', (m) => { if (m.type() === 'warning') warns.push(m.text()); });
  await boot(page);
  await page.getByTestId('cps-download-btn').click();
  await page.getByTestId('final-export-toggle').click();
  const dl = page.waitForEvent('download', { timeout: 280000 });
  await page.getByTestId('final-export-go').click();
  // القائمة أُغلقت والمؤشر الواحد ظاهر يعمل
  await expect(page.getByTestId('cps-download')).not.toHaveAttribute('open', '');
  const bar = page.getByTestId('export-progress');
  await expect(bar).toBeVisible();
  await expect(bar).toHaveAttribute('data-phase', 'run');
  const pcts = new Set();
  const seen = setInterval(() => { bar.getAttribute('data-pct').then((v) => v && pcts.add(Number(v))).catch(() => {}); }, 150);
  const d = await dl;
  clearInterval(seen);
  await expect(bar).toHaveAttribute('data-phase', 'done');
  await expect(bar).toHaveAttribute('data-pct', '100');
  await expect(page.getByTestId('export-progress-pct')).toHaveText('100٪');
  // البديل المصور ظاهر دائمًا بسببه، وسبب تعذر الخادم في السجل
  await expect(page.getByTestId('export-progress-note')).toHaveText(EXPORT_PROGRESS_AR.fallbackOff);
  expect(warns.some((w) => /server pdf unavailable \(unconfigured/.test(w))).toBe(true);
  expect([...pcts].some((x) => x > 0 && x < 100), `نسب وسيطة: ${[...pcts]}`).toBe(true);

  const info = await page.evaluate(() => window.__pdfPlan);
  const { plan, doors, page: P } = info;
  if (process.env.PDF_CUTS) console.log(`CUTS ${JSON.stringify(info.cuts)}`);
  expect(plan.length).toBeGreaterThan(8);
  // كل باب يبدأ صفحة جديدة (قرار المالك 2026-12-12): كسر إجباري قبل كل باب
  const forcedCuts = info.cuts.filter((c) => c.forced);
  expect(forcedCuts.length).toBeGreaterThanOrEqual(doors.length - 2);
  // الحدود المسجلة بلا حبر بعد التصحيح
  expect(info.cuts.filter((c) => c.ink)).toEqual([]);

  // ومن صور الملف نفسه: أسفل المحتوى المرسوم في كل صفحة وأعلى التالية بيض عند الحد
  const buf = readFileSync(await d.path());
  const jpegs = pageJpegs(buf);
  expect(jpegs.length).toBe(plan.length);
  const bad = await page.evaluate(async ({ jpegs, plan, P, forced }) => {
    const load = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
    const out = [];
    // كاشف مستقل عن inkRows/tintRows في pdf.js: أي لون غير أبيض في عرض الصفحة كله (الخط الذهبي والأشرطة الملونة والصور إلى
    // الحافة، لا الحبر الداكن بين الهامشين وحده). ما يمتد عموديًا بلونه نفسه (حد جدول أو خلفية صندوق يتصل بالصفحة التالية) ليس
    // قطعًا لشيء: يُقارن صف الحد بصف على بعد 6 بكسل داخل الصفحة، فيُعد قطعًا كل لون في الحد يختلف عن نظيره هناك
    const NW = (px, i) => px[i] < 225 || px[i + 1] < 225 || px[i + 2] < 225;
    // خلفية فاتحة (كل قناة 200 فأكثر: صندوق أو خلية تتصل بالصفحة التالية، وحافتها المستديرة) ليست قطعًا؛ والخط الذهبي والحبر والصور أدكن
    const STROKE = (px, i) => Math.min(px[i], px[i + 1], px[i + 2]) < 200;
    const rowsInk = async (b64, ycss, away) => {
      const im = await load(`data:image/jpeg;base64,${b64}`);
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const s = im.width / P.w;
      const a = x.getImageData(0, Math.round(ycss * s), im.width, 1).data;
      const b = x.getImageData(0, Math.round((ycss + away) * s), im.width, 1).data;
      const cols = [];
      for (let i = 0; i < a.length; i += 4) if (STROKE(a, i) && Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 40) cols.push(i / 4);
      const cut = cols.length;
      return cut > 3 ? new Set(cols) : null;
    };
    // الصفحة بعد كل كسر إجباري تبدأ بالباب: أول حبر فيها قريب من أعلى المتن (لا سطر مُرحَّل من الباب السابق فوقه)
    const firstInk = async (b64, from, to) => {
      const im = await load(`data:image/jpeg;base64,${b64}`);
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const s = im.width / P.w;
      const w = Math.round((P.w - 2 * P.side) * s);
      for (let y = Math.round(from * s); y < Math.round(to * s); y++) {
        const px = x.getImageData(Math.round(P.side * s), y, w, 1).data;
        for (let i = 0; i < px.length; i += 4) if (NW(px, i)) return y / s - from;
      }
      return Infinity;
    };
    for (const k of forced) {
      const q = plan[k];
      const off = await firstInk(jpegs[k], P.top + q.head, P.top + q.head + 80);
      if (!(off <= 12)) out.push(`الصفحة ${k + 1} لا تبدأ بالباب (أول حبر بعد ${off})`);
    }
    for (let k = 1; k < plan.length - 1; k++) {
      const p = plan[k];
      if (p.back || plan[k + 1].back) continue;
      const bottom = P.top + p.head + (p.end - p.start);
      // القطع شيء واحد على جانبي الحد: لون في أسفل الصفحة وفي أعلى التالية في الأعمدة نفسها. صندوق يبدأ عند الحد تمامًا
      // (وأسفل الصفحة قبله أبيض) ليس قطعًا
      const lo = await rowsInk(jpegs[k], bottom - 1, -6);
      const q = plan[k + 1];
      const hi = await rowsInk(jpegs[k + 1], P.top + q.head + 0.5, 6);
      if (lo && hi && [...hi].filter((c) => lo.has(c)).length > 3) out.push(`الحد بين الصفحتين ${k + 1} و${k + 2}`);
      else if (lo && !hi && lo.size > 40) out.push(`أسفل الصفحة ${k + 1}`);
    }
    return out;
  }, { jpegs, plan, P, forced: forcedCuts.map((c) => c.page) });
  expect(bad).toEqual([]);
});
