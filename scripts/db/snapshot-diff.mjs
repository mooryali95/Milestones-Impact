// مقارن لقطة البنية (OPS-04): يحوّل الفرق بين اللقطة المودعة وما بُني من الحية أو المحلي إلى كتل مسماة،
// فيطبع فحص schema-check.yml ما انحرف بعينه بدل «تختلف» وحدها (كان الأحمر 7 ليالٍ بلا سبب مقروء).
// الكتل مفصولة بسطر فارغ كما يكتبها snapshot.mjs (كل أمر DDL كتلة)، وسطر as-of يُستبعد.
import { AS_OF_RE } from './local-db.mjs';

const blocks = (s) => s.replace(AS_OF_RE, '').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
// اسم الكتلة: أول سطر منها مختصرًا، يكفي لمعرفة الكائن (جدول، دالة، سياسة، منحة)
const head = (b) => b.split('\n')[0].slice(0, 160);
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
