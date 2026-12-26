// ════════════════════════════════════════════════════════════════
// التحقق بعد الترقية (تصور تحديث المنصة، المرحلة 5 البند 8، ش8): الإنتاج يقدّم الإصدار الجديد، وملفاته كلها بنوعها
// ════════════════════════════════════════════════════════════════
// بعد دفع release تبني Cloudflare Pages الموقعين دون أن ينتظرها CI. هذا السكربت (خطوة في وظيفة deploy):
// 1) ينتظر حتى يقدّم كل موقع /version.json بالبصمة التي في الناتج المودع (leaders/version.json وadmin/version.json)، حتى 15 دقيقة.
// 2) ثم يطلب كل ملف JS وCSS في assets/ (الأقسام الكسولة كلها، وملفات الإصدارات السابقة المحتفظ بها في releases/، ش2)
//    ويتحقق أنه 200 بنوع JavaScript أو CSS، لا صفحة HTML.
// 3) وينظر في ملف غائب: 404 لا صفحة التطبيق (المرحلة 1 البند 2). تحذير لا فشل، حتى يُتحقق منه على رابط معاينة.
// جدار الحماية يحجب مشغّلات GitHub أحيانًا (403 مع server: cloudflare): يُفحص النشر نفسه على pages.dev كما في probe.yml.
// 4) الموقع الأم (home/) ثابت بلا version.json: يُنتظر حتى تُخدم ملفاته النصية (CSS وJS وXML وTXT) بمحتواها المودع حرفًا،
//    وكل صفحة HTML فيه 200. أُضيف في 2026-12-07 بعد أن تأخر بناء mi-home ربع ساعة عن الترقية ولم يره فحص (صفحة جديدة بقيت 404).
//    والصفحات تُقارن بعد نزع وسوم script من الطرفين: Cloudflare تحقن نصًا برمجيًا فيها على النطاق.
//    والانتظار يطلب كل ملف برابط فريد (probe=): طلب رابط الصفحة قبل وصول البناء يثبّت النسخة السابقة في الحافة سنة تحت immutable
//    (حدث في 2026-12-26). ورابط الصفحة نفسه يُطلب بعد أن يطابق الموقع كله، فإن قدّم غيرَ المودع فنسخة عالقة تُسمّى باسمها.
// 5) المنصات التي تبنيها Cloudflare من مصدرها أو من مستودع آخر (SSPDF والمخطِّط والمصفوفة) لا بصمة لها هنا: يُفحص اتساقها،
//    أي أن كل ملف JS وCSS تشير إليه صفحتها الحية يُخدم 200 بنوعه. تُطلب بالاسم (--site=sspdf,planner,matrix) من المسبار الدوري
//    (probe.yml) لا من وظيفة النشر، فنشرها لا يمر بها. ملف سليم بعلامة استعلام وفاسد بدونها نسخة عالقة في الحافة: تحذير لا فشل.
// عند الفشل: الوظيفة تحمرّ برسالة تراجع الواجهة (RUNBOOK §2). الدوال نُشرت ودُخّنت قبلها، فالفشل هنا في الواجهة وحدها.
//
//   node scripts/ops/verify-live.mjs [--wait=900] [--site=leaders,admin] [--tree=<مجلد>]
//   --tree: شجرة الإيداع المرقّى إن لم تكن المجلد الحالي (سير التراجع الموحد). شجرة أقدم من هذه المرحلة بلا version.json
//   لا تُفحص (تحذير)، فالتراجع إليها لا يحمرّ وهو سليم.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const SITES = {
  leaders: { out: 'leaders', origin: 'https://leaders.sunkvalue.com', fallback: 'https://mi-leaders.pages.dev' },
  admin: { out: 'admin', origin: 'https://admin.sunkvalue.com', fallback: 'https://mi-admin.pages.dev' },
};
// الموقع الأم: مجلده يُنشر كما هو. اسم مشروعه على pages.dev من تعليق Cloudflare على طلبات الدمج (mi-home.pages.dev موقع شركة أخرى)
export const HOME = { out: 'home', origin: 'https://mi.sunkvalue.com', fallback: 'https://mi-home-eft.pages.dev' };
export const HOME_EXACT = /\.(?:css|m?js|xml|txt|webmanifest)$/;
export const SHELLS = {
  sspdf: { origin: 'https://sspdf.sunkvalue.com', fallback: 'https://milestones-impact.pages.dev' },
  planner: { origin: 'https://planner.sunkvalue.com' },
  matrix: { origin: 'https://matrix.sunkvalue.com' },
};
const UA = 'MilestoneImpactProbe/1.0 (+https://mi.sunkvalue.com)';
export const JS_CSS = /\.(?:m?js|css)$/;
const TYPE_OF = { js: /^(?:application|text)\/(?:x-)?javascript\b/i, css: /^text\/css\b/i };

/** نوع الرد يطابق امتداد الملف؟ */
export function typeOk(name, contentType) {
  const ext = /\.css$/.test(name) ? 'css' : 'js';
  return TYPE_OF[ext].test(String(contentType || '').trim());
}

/** رد حجبه جدار الحماية لعنوان المشغّل لا تعطل */
export const blocked = (r) => r && r.status === 403 && /cloudflare/i.test(r.headers?.get?.('server') || '');

/** يطلب من الأصل، فإن حُجب فمن pages.dev، ويتذكر الأصل الذي أجاب. يعيد { r, base } */
export async function fetchSite(site, path, { fetchImpl = fetch, state = {} } = {}) {
  const opts = { headers: { 'user-agent': UA }, redirect: 'follow', cache: 'no-store' };
  if (!state.useFallback) {
    const r = await fetchImpl(`${site.origin}${path}`, opts);
    if (!blocked(r)) return { r, base: site.origin };
    state.useFallback = true;
  }
  return { r: await fetchImpl(`${site.fallback}${path}`, opts), base: site.fallback };
}

/** ينتظر حتى يقدّم الموقع version.json بالبصمة المتوقعة. يعيد { ok, seen, base } */
export async function waitForBuild(site, expected, { fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now(), waitMs = 900_000, everyMs = 30_000, state = {} } = {}) {
  const t0 = now();
  let seen = null, base = site.origin;
  for (;;) {
    try {
      const res = await fetchSite(site, `/version.json?t=${now()}`, { fetchImpl, state });
      base = res.base;
      if (res.r.ok) { seen = (await res.r.json().catch(() => null))?.build || null; if (seen === expected) return { ok: true, seen, base }; }
      else seen = `HTTP ${res.r.status}`;
    } catch (e) { seen = String(e?.message || e); }
    if (now() - t0 + everyMs > waitMs) return { ok: false, seen, base };
    await sleep(everyMs);
  }
}

/** يطلب كل ملف بتوازٍ محدود ويعيد قائمة المشكلات */
export async function checkFiles(site, names, { fetchImpl = fetch, state = {}, parallel = 6 } = {}) {
  const problems = [];
  const queue = [...names];
  const worker = async () => {
    for (let n = queue.shift(); n; n = queue.shift()) {
      try {
        const { r } = await fetchSite(site, `/assets/${n}`, { fetchImpl, state });
        const ct = r.headers?.get?.('content-type') || '';
        if (r.status !== 200) problems.push(`${n}: HTTP ${r.status}`);
        else if (!typeOk(n, ct)) problems.push(`${n}: نوعه ${ct || 'بلا نوع'} لا ${/\.css$/.test(n) ? 'CSS' : 'JavaScript'}`);
        await r.arrayBuffer?.().catch(() => {});
      } catch (e) { problems.push(`${n}: ${e?.message || e}`); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, names.length || 1) }, worker));
  return problems.sort();
}

/** فحص الملفات مع مهلة للتوزيع: بعد الترقية يظهر version.json على الحافة قبل بعض الملفات بلحظات (حدث في 2026-11-19: خمسة ملفات 404
 *  ثم نجحت كلها بعد دقائق). فما فشل يُعاد طلبه وحده حتى `rounds` جولات بينها `everyMs`، وما بقي فاشلًا بعدها مشكلة حقيقية. */
export async function checkFilesSettled(site, names, { fetchImpl = fetch, state = {}, parallel = 6, rounds = 5, everyMs = 30_000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = () => {} } = {}) {
  let problems = await checkFiles(site, names, { fetchImpl, state, parallel });
  for (let i = 1; problems.length && i < rounds; i++) {
    log(`${problems.length} ملف لم يصل بعد، يُعاد طلبه بعد ${everyMs / 1000} ثانية (جولة ${i + 1} من ${rounds})`);
    await sleep(everyMs);
    problems = await checkFiles(site, problems.map((p) => p.slice(0, p.indexOf(': '))), { fetchImpl, state, parallel });
  }
  return problems;
}

/** ملف غائب: 404 لا صفحة التطبيق برمز 200. يعيد نص تحذير أو null */
export async function missingIs404(site, { fetchImpl = fetch, state = {}, rand = () => Math.random().toString(36).slice(2, 10) } = {}) {
  try {
    const { r } = await fetchSite(site, `/assets/does-not-exist-${rand()}.js`, { fetchImpl, state });
    if (r.status === 404) return null;
    return `الملف الغائب يُرد ${r.status} بنوع ${r.headers?.get?.('content-type') || 'بلا نوع'} لا 404 (المرحلة 1 البند 2)`;
  } catch (e) { return `تعذّر فحص الملف الغائب: ${e?.message || e}`; }
}

/** الصفحة بلا وسوم script ولا عناوين بريد ولا فراغ بين الوسوم: ما يبقى هو ما كتبناه نحن */
export const pageText = (html) => String(html)
  .replace(/<script\b[\s\S]*?<\/script>/gi, '')
  // حماية البريد في Cloudflare تبدّل كل عنوان بريد ورابطه برمز يتغير مع كل طلب: يُسوّى الطرفان إلى علامة واحدة
  .replace(/<a\b[^>]*href="(?:mailto:|\/cdn-cgi\/l\/email-protection)[^"]*"[^>]*>[\s\S]*?<\/a>/gi, '@')
  .replace(/<(span|a)\b[^>]*class="__cf_email__"[^>]*>[\s\S]*?<\/\1>/gi, '@')
  .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '@')
  .replace(/\s+/g, ' ').replace(/> </g, '><').trim();
const shaOf = (x) => createHash('sha256').update(x).digest('hex');

/** ملفات الموقع الأم المودعة: exact تُقارن حرفًا (المسار وبصمته)، وpages بعنوانها العام وبصمة نصها */
export function homeFiles(dir) {
  const exact = [], pages = [];
  const walk = (rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(p);
      else if (p === 'robots.txt') continue;   // Cloudflare تضيف إليه على النطاق
      else if (HOME_EXACT.test(e.name)) exact.push({ path: `/${p}`, sha: shaOf(readFileSync(join(dir, p))) });
      else if (/\.html$/.test(e.name) && e.name !== '404.html') pages.push({ path: `/${p}`.replace(/\/index\.html$/, '/'), sha: shaOf(pageText(readFileSync(join(dir, p), 'utf8'))) });
    }
  };
  walk('');
  return { exact: exact.sort((a, b) => a.path.localeCompare(b.path)), pages: pages.sort((a, b) => a.path.localeCompare(b.path)) };
}

/** روابط CSS/JS المحلية في صفحات الموقع الأم المودعة: المسار ← استعلامات النسخة التي تطلبه بها الصفحات ('' بلا نسخة) */
export function homeRefs(dir) {
  const refs = new Map();
  const walk = (rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.html$/.test(e.name)) continue;
      const html = readFileSync(join(dir, p), 'utf8');
      for (const m of html.matchAll(/(?:href|src)="(\/[^"?#]+\.(?:css|m?js))(\?[^"#]*)?"/g)) {
        if (!refs.has(m[1])) refs.set(m[1], new Set());
        refs.get(m[1]).add(m[2] || '');
      }
    }
  };
  walk('');
  return refs;
}

/** مسارات home/_headers التي تحمل immutable (أنماطها كما كُتبت: /assets/x/* أو مسار تام) */
export function immutableRules(headersText) {
  const out = [];
  let path = null;
  for (const line of String(headersText).split('\n')) {
    if (/^\S/.test(line) && !line.startsWith('#')) path = line.trim();
    else if (path && /immutable/i.test(line)) out.push(path);
  }
  const toRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
  return out.map((g) => ({ glob: g, re: toRe(g) }));
}

/** ملف CSS/JS تربطه صفحة بلا رقم نسخة وهو تحت immutable: ذاكرة Cloudflare والمتصفح تبقيه قديمًا سنة بعد أي تعديل */
export function unversionedImmutable(refs, rules) {
  const problems = [];
  for (const [path, qs] of refs) {
    const rule = rules.find((r) => r.re.test(path));
    if (rule && qs.has('')) problems.push(`${path}: تربطه صفحة بلا رقم نسخة وهو تحت ${rule.glob} (immutable)`);
  }
  return problems.sort();
}

/** لكل ملف exact روابطه كما تطلبه الصفحات (urls: كل نسخة مربوطة). ما لا تربطه صفحة بلا روابط: يُفحص محتواه وحده */
export function withVersions(files, refs) {
  return { ...files, exact: files.exact.map((f) => ({ ...f, urls: [...(refs.get(f.path) || [])].sort().map((q) => f.path + q) })) };
}

/** جولة واحدة على الموقع الأم: يعيد قائمة ما لم يطابق بعد. رابط الصفحة لا يُطلب قبل أن يطابق كل شيء برابط فريد */
export async function checkHome(site, files, { fetchImpl = fetch, state = {}, parallel = 6, rand = () => Math.random().toString(36).slice(2, 10) } = {}) {
  const run = async (list) => {
    const problems = [], queue = [...list];
    const worker = async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        try {
          const { r } = await fetchSite(site, f.url || f.path, { fetchImpl, state });
          if (r.status !== 200) { problems.push(`${f.path}: HTTP ${r.status}`); await r.arrayBuffer?.().catch(() => {}); continue; }
          const body = Buffer.from(await r.arrayBuffer());
          if (f.exact) { if (shaOf(body) !== f.sha) problems.push(`${f.path}: ${f.why}`); }
          else if (!/^text\/html\b/i.test(r.headers?.get?.('content-type') || '')) problems.push(`${f.path}: ليس صفحة HTML`);
          else if (shaOf(pageText(body.toString('utf8'))) !== f.sha) problems.push(`${f.path}: محتواها غير المودع`);
        } catch (e) { problems.push(`${f.path}: ${e?.message || e}`); }
      }
    };
    await Promise.all(Array.from({ length: Math.min(parallel, queue.length || 1) }, worker));
    return problems.sort();
  };
  const early = await run([...files.exact.map((f) => ({ path: f.path, sha: f.sha, url: `${f.path}?probe=${rand()}`, exact: true, why: 'محتواه غير المودع' })), ...files.pages]);
  if (early.length) return early;
  return run(files.exact.flatMap((f) => (f.urls || []).map((u) => ({ path: u, sha: f.sha, exact: true, why: 'نسخة سابقة عالقة في ذاكرة الحافة والملف نفسه سليم؛ نظّف عنوانه من Cloudflare (Caching ثم Purge)' }))));
}

/** ينتظر حتى يطابق الموقع الأم المودع. يعيد { ok, problems, base } */
export async function waitForHome(site, files, { fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now(), waitMs = 900_000, everyMs = 30_000, state = {} } = {}) {
  const t0 = now();
  for (;;) {
    const problems = await checkHome(site, files, { fetchImpl, state });
    const base = state.useFallback ? site.fallback : site.origin;
    if (!problems.length) return { ok: true, problems, base };
    if (now() - t0 + everyMs > waitMs) return { ok: false, problems, base };
    await sleep(everyMs);
  }
}

/** ملفات JS وCSS التي تشير إليها الصفحة من موقعها نفسه (لا مواقع أخرى ولا ما تحقنه Cloudflare) */
export function shellRefs(html) {
  const out = new Set();
  for (const m of String(html).matchAll(/<(?:script\b[^>]*\bsrc|link\b[^>]*\bhref)="([^"]+)"/gi)) {
    const u = m[1];
    if (/^(?:[a-z]+:)?\/\//i.test(u) || u.startsWith('/cdn-cgi/') || !JS_CSS.test(u.split(/[?#]/)[0])) continue;
    out.add(u.startsWith('/') ? u : `/${u.replace(/^\.\//, '')}`);
  }
  return [...out].sort();
}

/** اتساق منصة حية: صفحتها 200 وكل ما تشير إليه يُخدم بنوعه. يعيد { problems, warnings, count } */
export async function checkShell(site, { fetchImpl = fetch, rand = () => Math.random().toString(36).slice(2, 10) } = {}) {
  const problems = [], warnings = [];
  const opts = { headers: { 'user-agent': UA }, redirect: 'follow', cache: 'no-store' };
  let base = site.origin, r = await fetchImpl(`${base}/?t=${rand()}`, opts);
  if (blocked(r)) {
    if (!site.fallback) return { problems, warnings: [`${site.origin} حُجب بـ403 من Cloudflare لعنوان المشغّل ولا بديل له؛ لم يُفحص`], count: 0 };
    base = site.fallback; r = await fetchImpl(`${base}/?t=${rand()}`, opts);
    warnings.push(`${site.origin} حُجب بـ403 من Cloudflare لعنوان المشغّل (ليس تعطلًا)؛ فُحص ${base}`);
  }
  if (r.status !== 200) return { problems: [`/: HTTP ${r.status}`], warnings, count: 0 };
  const refs = shellRefs(await r.text());
  if (!refs.length) problems.push('/: الصفحة لا تشير إلى أي ملف JS أو CSS');
  const bad = (name, res) => (res.status !== 200 ? `HTTP ${res.status}` : typeOk(name, res.headers?.get?.('content-type')) ? null : `نوعه ${res.headers?.get?.('content-type') || 'بلا نوع'}`);
  for (const ref of refs) {
    const name = ref.split(/[?#]/)[0];
    try {
      const a = await fetchImpl(`${base}${ref}`, opts); const why = bad(name, a); await a.arrayBuffer?.().catch(() => {});
      if (!why) continue;
      const b = await fetchImpl(`${base}${ref}${ref.includes('?') ? '&' : '?'}probe=${rand()}`, opts); const still = bad(name, b); await b.arrayBuffer?.().catch(() => {});
      if (still) problems.push(`${ref}: ${still}`);
      else warnings.push(`${ref}: ${why} من ذاكرة الحافة والملف نفسه سليم؛ نظّف عنوانه من Cloudflare (Caching ثم Purge)`);
    } catch (e) { problems.push(`${ref}: ${e?.message || e}`); }
  }
  return { problems: problems.sort(), warnings, count: refs.length };
}

function expectedOf(tree, out) {
  const f = join(tree, out, 'version.json');
  if (!existsSync(f)) return null;
  return JSON.parse(readFileSync(f, 'utf8')).build;
}
const assetsOf = (tree, out) => readdirSync(join(tree, out, 'assets')).filter((n) => JS_CSS.test(n)).sort();

async function main() {
  const argv = process.argv.slice(2);
  const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
  const waitMs = Number(opt('wait', '900')) * 1000;
  const sites = opt('site', 'leaders,admin,home').split(',').map((s) => s.trim()).filter(Boolean);
  const treeArg = opt('tree', null);
  const tree = treeArg || ROOT;
  let failed = false;
  for (const key of sites) {
    if (key === 'home') {
      if (!existsSync(join(tree, HOME.out))) { console.log('::warning::home: شجرة الهدف بلا مجلد الموقع الأم، فلا تحقق منه'); continue; }
      const refs = homeRefs(join(tree, HOME.out));
      const stale = unversionedImmutable(refs, immutableRules(readFileSync(join(tree, HOME.out, '_headers'), 'utf8')));
      for (const p of stale) console.log(`::error::home: ${p}`);
      if (stale.length) failed = true;
      // الصفحات تطلب ملفاتها برقم نسخة؛ الرابط المجرد الذي لا تربطه صفحة قد تخدمه ذاكرة immutable بنسخة سابقة ولا يراه زائر
      const files = withVersions(homeFiles(join(tree, HOME.out)), refs), state = {};
      console.log(`home: ينتظر ${files.exact.length} ملفًا بمحتواه و${files.pages.length} صفحة`);
      const w = await waitForHome(HOME, files, { waitMs, state });
      if (state.useFallback) console.log(`::warning::home: ${HOME.origin} حُجب بـ403 من Cloudflare لعنوان المشغّل (ليس تعطلًا)؛ فُحص النشر على ${w.base}`);
      if (w.ok) console.log(`home: الموقع الأم يطابق المودع من ${w.base}`);
      else { for (const p of w.problems) console.log(`::error::home: ${p}`); if (!w.problems.every((p) => p.includes('ذاكرة الحافة'))) console.log(`::error::home: لم يقدّم الموقع الأم الإصدار الجديد خلال ${waitMs / 60000} دقيقة. هل تأخر أو فشل بناء mi-home في Cloudflare Pages؟`); failed = true; }
      continue;
    }
    if (SHELLS[key]) {
      const c = await checkShell(SHELLS[key]);
      for (const w of c.warnings) console.log(`::warning::${key}: ${w}`);
      for (const p of c.problems) console.log(`::error::${key}: ${p}`);
      if (c.problems.length) failed = true;
      else console.log(`${key}: الصفحة الحية و${c.count} ملف تشير إليه تُخدم بنوعها`);
      continue;
    }
    const site = SITES[key];
    if (!site) throw new Error(`موقع غير معروف: ${key}`);
    const state = {};
    const expected = expectedOf(tree, site.out);
    if (!expected) {
      if (treeArg) { console.log(`::warning::${key}: شجرة الهدف بلا ${site.out}/version.json (أقدم من المرحلة 5)، فلا تحقق من الإصدار المنشور`); continue; }
      throw new Error(`${site.out}/version.json غير موجود في الناتج المودع`);
    }
    console.log(`${key}: ينتظر version.json = ${expected}`);
    const w = await waitForBuild(site, expected, { waitMs, state });
    if (!w.ok) {
      console.log(`::error::${key}: لم يقدّم الإنتاج الإصدار الجديد خلال ${waitMs / 60000} دقيقة (آخر ما رُئي: ${w.seen}، من ${w.base}). هل فشل بناء Cloudflare Pages؟`);
      failed = true;
      continue;
    }
    if (state.useFallback) console.log(`::warning::${key}: ${site.origin} حُجب بـ403 من Cloudflare لعنوان المشغّل (ليس تعطلًا)؛ فُحص النشر على ${w.base}`);
    const names = assetsOf(tree, site.out);
    const problems = await checkFilesSettled(site, names, { state, log: (m) => console.log(`${key}: ${m}`) });
    for (const p of problems) console.log(`::error::${key}: ${p}`);
    if (problems.length) failed = true;
    else console.log(`${key}: الإصدار ${expected} منشور، و${names.length} ملف JS وCSS (منها ملفات الإصدارات السابقة) تُخدم بنوعها من ${w.base}`);
    const warn = await missingIs404(site, { state });
    if (warn) console.log(`::warning::${key}: ${warn}`);
  }
  if (failed) {
    console.log('::error::الواجهة المنشورة لا تطابق الإصدار المرقّى. التراجع: سير «Deploy or roll back (manual)» إلى آخر SHA سليم، أو لوحة Cloudflare Pages ثم Deployments ثم Rollback للمشروعين (RUNBOOK §2).');
    process.exit(1);
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) main().catch((e) => { console.error(`::error::${e.message}`); process.exit(1); });
