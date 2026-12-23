// مقارن لقطة البنية (OPS-04): يحوّل الفرق بين اللقطة المودعة وما بُني من الحية أو المحلي إلى كتل مسماة،
// فيطبع فحص schema-check.yml ما انحرف بعينه بدل «تختلف» وحدها (كان الأحمر 7 ليالٍ بلا سبب مقروء).
// الكتل مفصولة بسطر فارغ كما يكتبها snapshot.mjs (كل أمر DDL كتلة)، وسطر as-of يُستبعد. وجسم الدالة كتلة واحدة ولو حمل
// أسطرًا فارغة، فلا تُقرأ قطعة منه كائنًا بلا صاحب ولا تُطبع في السجل العلني.
import { AS_OF_RE } from './local-db.mjs';
import { plannerBlocks } from './planner-owned.mjs';

// الجسم يُعرف من سطر AS $function$ الذي يكتبه pg_get_functiondef داخل كتلة دالة وحدها، وينتهي بالعلامة نفسها
function rawBlocks(s) {
  const out = [];
  let cur = [], tag = null;
  for (const line of s.replace(AS_OF_RE, '').split('\n')) {
    if (!tag && line === '') { out.push(cur.join('\n')); cur = []; continue; }
    cur.push(line);
    let rest = line;
    if (!tag && cur[0].startsWith('CREATE OR REPLACE FUNCTION ')) {
      tag = line.match(/^AS (\$\w*\$)/)?.[1] || null;
      if (tag) rest = line.slice(3 + tag.length);
    }
    if (tag && rest.includes(tag)) tag = null;
  }
  out.push(cur.join('\n'));
  return out;
}
const blocks = (s) => rawBlocks(s).map((b) => b.trim()).filter(Boolean);
// اسم الكتلة: أول سطر منها مختصرًا، يكفي لمعرفة الكائن (جدول، دالة، سياسة، منحة)
// والمفتاح الخارجي والسياسة يبدآن بـ do $$ begin، فاسمهما في السطر الثاني (والسياسة بلا شرطها)
const head = (b) => { const l = b.split('\n'); return (l[0] === 'do $$ begin' && l[1] ? l[1].trim().replace(/ (?:using|with check) \([\s\S]*$/, '') : l[0]).slice(0, 160); };
// كتلة الصلاحيات (منح كائن أو صلاحياته الافتراضية) تُطبع بأسطرها: قيمتها في سطور grant بعد الأول، ولم يُعرف من سجل الوظيفة
// ما تمنحه الحية فعلًا حين طُبع أول سطر وحده (أحمر 2026-11-27 إلى 2026-12-07). وما سواها (أجسام الدوال والجداول والسياسات)
// يبقى أول سطر وحده: سجلات Actions علنية والمستودع عام، وجسم دالة كُتبت يدويًا في الحية قد يحمل سرًا.
const GRANT_BLOCK = /^(revoke all on (function|table|sequence) |alter default privileges )/;
const GRANT_LINE = /^(revoke|grant|alter default privileges) [^\n]*;$/;
const LINES = 12;
const show = (b) => {
  if (!GRANT_BLOCK.test(b)) return head(b);
  const l = b.split('\n').map((x) => x.slice(0, 240));
  if (!l.every((x) => GRANT_LINE.test(x))) return head(b);
  return [...l.slice(0, LINES), ...(l.length > LINES ? [`… و${l.length - LINES} سطرًا غيرها`] : [])].join('\n      ');
};

export function diffSnapshots(committedSql, liveSql) {
  const a = blocks(committedSql), b = blocks(liveSql);
  const inA = new Set(a), inB = new Set(b);
  return { onlyCommitted: a.filter((x) => !inB.has(x)), onlyLive: b.filter((x) => !inA.has(x)) };
}

/**
 * الفرق مقسومًا بصاحبه (planner-owned.mjs): ours.same مقارنة حرفية بترتيبها بعد إخراج كتل المخطِّط من الطرفين، وهي وحدها
 * حكم الفحص الليلي؛ وفرق المخطِّط يُعرض في قسمه ولا يُفشل. فحص CI (--from-migrations --check) لا يستعمل هذا، ويبقى حرفيًا على الكل
 */
export function splitDiff(committedSql, liveSql) {
  const a = rawBlocks(committedSql), b = rawBlocks(liveSql);
  const theirs = plannerBlocks([...a, ...b]);
  const { onlyCommitted, onlyLive } = diffSnapshots(committedSql, liveSql);
  const ours = (xs) => xs.filter((x) => !theirs(x));
  return {
    ours: { same: ours(a).join('\n\n') === ours(b).join('\n\n'), onlyCommitted: ours(onlyCommitted), onlyLive: ours(onlyLive) },
    planner: { onlyCommitted: onlyCommitted.filter(theirs), onlyLive: onlyLive.filter(theirs) },
  };
}

export function formatDiff({ onlyCommitted, onlyLive }, { live = 'الحية', max = 40 } = {}) {
  const out = [];
  const list = (title, xs) => {
    if (!xs.length) return;
    out.push(`${title} (${xs.length}):`);
    for (const x of xs.slice(0, max)) out.push(`  - ${show(x)}`);
    if (xs.length > max) out.push(`  … و${xs.length - max} غيرها`);
  };
  list('في اللقطة المودعة وحدها (ترحيل لم يصل أو حُذف يدويًا)', onlyCommitted);
  list(`في ${live} وحدها (تعديل لم يُودع)`, onlyLive);
  return out.join('\n');
}

/** حكم البناء المحلي (CI): حرفي على الكل ومنه كتل المخطِّط، بلا سطر as-of لأن نقطة المحلي محسوبة */
export function strictVerdict(committedSql, builtSql) {
  const strip = (s) => s.replace(AS_OF_RE, '');
  if (strip(committedSql) === strip(builtSql)) return { ok: true, text: 'اللقطة المودعة تساوي اللقطة + ترحيلاتها' };
  return { ok: false, text: 'اللقطة المودعة لا تساوي اللقطة + ترحيلاتها: شغّل node scripts/db/snapshot.mjs --from-migrations وأودع الناتج\n'
    + formatDiff(diffSnapshots(committedSql, builtSql), { live: 'البناء المحلي' }) };
}

/** حكم الفحص الليلي ونصه: { ok, text, planner } */
export function liveVerdict(committedSql, liveSql) {
  const { ours, planner } = splitDiff(committedSql, liveSql);
  const n = planner.onlyCommitted.length + planner.onlyLive.length;
  const out = [];
  if (!ours.same) {
    out.push('القاعدة الحية تختلف عن اللقطة المودعة: شغّل السكربت دون --check وراجع الفرق');
    // فرق في الترتيب أو التكرار وحده لا كتلة له، فيُقال صراحةً
    out.push(formatDiff(ours) || 'الكتل نفسها بترتيب أو تكرار مختلف');
  } else out.push(n ? 'اللقطة مطابقة للقاعدة الحية في كل ما ليس للمخطِّط' : 'اللقطة مطابقة للقاعدة الحية');
  if (n) {
    out.push(`── قسم المخطِّط (public.planner_*، مستودع آخر): ${n} كتلة تختلف عن اللقطة، للعلم ولا تُفشل الفحص ──`);
    out.push(formatDiff(planner));
  }
  return { ok: ours.same, text: out.join('\n'), planner: n };
}
