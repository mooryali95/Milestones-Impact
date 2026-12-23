#!/usr/bin/env node
// إصدار الكتاب من المقترحات المعتمدة (المرحلة 4، الخطوة 2 من «الكتاب الأم»، اعتمدها المالك 2026-11-15)
//   node scripts/handbook/release.mjs --live [--to=v3.2]          يقرأ المعتمد من الإنتاج (قراءة فقط) ويبني الإصدار
//   node scripts/handbook/release.mjs --file=approved.json [--to=]   من ملف (للتجربة المحلية)
//   أضف --dry لعرض ما سيُطبَّق دون كتابة شيء.
// ما يفعله، بالمسار نفسه الذي يسلكه المنفذ يدويًا (docs/content/ملكية-المحتوى-ودليل-التحرير-v1.md):
//   1. ينسخ الإصدار الحالي إلى التالي، ويستبدل في كل باب القسم المعتمد بنصه المقترح.
//      يُطبَّق المقترح إن طابق أصله (base_md) القسم في المستودع حرفًا بحرف، وإلا يُتخطى ويُذكر السبب:
//      لا يُكتب مقترح فوق نص تغيّر بعده، ولا مقترحان على القسم نفسه في إصدار واحد.
//   2. يحدّث سجل هويات الأقسام: العنوان المغيّر يبقى بهويته (aliases)، والعنوان الجديد يأخذ هوية، والمزال يُلغى.
//   3. build-version.mjs: الترحيل وVERSION.json وتقرير الأثر IMPACT.md، ويرفض ما يكسر إحالة.
//   4. PROPOSALS.md بجانب الإصدار: ما دخله ولماذا ومن كتبه واعتمده، وما تُخطّي.
//   5. ترحيل صغير يعلّم المقترحات الداخلة released بإصدارها، بحارس status = 'approved'.
// لا يكتب في القاعدة شيئًا: الترحيلان يطبقهما المالك بسير migrate بعد دمج طلب الإصدار.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { headingsOf } from '../../supabase/functions/leaders-api/master-book.js';
import { applyProposals, nextVersion, releaseSql, renderProposals } from '../../supabase/functions/leaders-api/book-release.js';
import { dirOf, loadChapters, REPORTS, ROOT, VERSION } from './content.mjs';
import { LOCK, moduleJs, OUT, readLock, REG, sync, withGates } from './sections.mjs';

export { applyProposals, nextVersion, releaseSql, renderProposals };

// إعادة كتابة متن الباب في ملفه مع إبقاء الترويسة والاختبار والتأمل كما هي حرفًا
export function rewriteBody(text, oldBody, newBody) {
  const at = text.indexOf('\n---QUIZ---');
  const head = text.slice(0, at), tail = text.slice(at);
  if (!head.includes(oldBody)) throw new Error('متن الباب لم يوجد في ملفه');
  return head.replace(oldBody, () => newBody) + tail;
}
// وسؤال التأمل (ما بعد ---REFLECTION---) بالطريقة نفسها
export function rewriteReflection(text, oldR, newR) {
  const at = text.indexOf('---REFLECTION---');
  const head = text.slice(0, at), tail = text.slice(at);
  if (!oldR) return `${head}---REFLECTION---\n${newR}\n`;
  if (!tail.includes(oldR)) throw new Error('سؤال التأمل لم يوجد في ملفه');
  return head + tail.replace(oldR, () => newR);
}

const SQL = `select p.id, p.module_id, p.section, p.section_id, p.base_md, p.proposed_md, p.reason, p.author_name, p.decided_by, p.decided_at,
  m.dimension, m.chapter_key from leaders.book_proposals p join leaders.handbook_modules m on m.id = p.module_id
  where p.status = 'approved' order by p.decided_at, p.id`;
async function live() {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  const ref = process.env.SUPABASE_PROJECT_REF || 'eormhcupwgwpllhrfxxg';
  if (!token) throw new Error('SUPABASE_ACCESS_TOKEN مطلوب للقراءة من الإنتاج');
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `set transaction read only; ${SQL}` }),
  });
  if (!r.ok) throw new Error(`تعذّرت القراءة من الإنتاج: ${r.status} ${await r.text()}`);
  return r.json();
}

const stamp = (d = new Date()) => d.toISOString().replace(/\D/g, '').slice(0, 14);
const plus = (s, sec) => stamp(new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12), +s.slice(12, 14) + sec)));
const run = (args) => execFileSync('node', args, { cwd: ROOT, stdio: 'inherit' });

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (k) => (process.argv.find((x) => x.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=');
  const dry = process.argv.includes('--dry');
  const from = VERSION;
  const to = arg('to') || nextVersion(from);
  const rows = process.argv.includes('--live') ? await live() : arg('file') ? JSON.parse(readFileSync(arg('file'), 'utf8')) : null;
  if (!rows) { console.error('--live أو --file=<json>'); process.exit(2); }
  const summary = (o) => { if (process.env.RELEASE_SUMMARY) writeFileSync(process.env.RELEASE_SUMMARY, JSON.stringify(o, null, 2)); };
  if (!rows.length) { console.log('لا مقترحات معتمدة تنتظر الإصدار.'); summary({ from, to, applied: 0, skipped: 0 }); process.exit(0); }
  if (!/^v\d+(\.\d+)*$/.test(to) || existsSync(dirOf(to))) { console.error(`الإصدار ${to} غير صالح أو موجود`); process.exit(2); }
  const chapters = loadChapters(from);
  const registry = JSON.parse(readFileSync(REG, 'utf8'));
  const r = applyProposals(chapters, rows, registry);
  // السجل علني: بلا اسم الكاتب ولا المعتمد ولا نص السبب
  const bare = (l) => l.map((p) => ({ ...p, author_name: '', decided_by: '', reason: '' }));
  console.log(renderProposals({ from, to, ...r, applied: bare(r.applied), skipped: bare(r.skipped) }));
  if (!r.applied.length) { console.error('لا مقترح ينطبق على الإصدار الحالي، فلم يُبنَ إصدار.'); summary({ from, to, applied: 0, skipped: r.skipped.length }); process.exit(1); }
  if (dry) process.exit(0);

  // 1. الإصدار الجديد: نسخة من الحالي بلا تقاريره، ثم متن كل باب تغيّر
  mkdirSync(dirOf(to));
  for (const f of readdirSync(dirOf(from))) if (f.endsWith('.md') && !REPORTS.includes(f)) cpSync(join(dirOf(from), f), join(dirOf(to), f));
  const before = Object.fromEntries(chapters.map((c) => [c.file, c]));
  for (const c of r.chapters) {
    const o = before[c.file];
    if (o.body_md === c.body_md && o.reflection_ar === c.reflection_ar) continue;
    const p = join(dirOf(to), c.file);
    let text = readFileSync(p, 'utf8');
    if (o.body_md !== c.body_md) text = rewriteBody(text, o.body_md, c.body_md);
    if (o.reflection_ar !== c.reflection_ar) text = rewriteReflection(text, o.reflection_ar, c.reflection_ar);
    writeFileSync(p, text);
  }
  // 2. سجل الهويات: التغييرات أعلاه، ثم هوية لكل عنوان جديد
  const heads = loadChapters(to).flatMap((c) => headingsOf(c.body_md).map((h) => ({ dim: c.dimension, chapter: c.chapter_key, level: h.level, key: h.key, tier: h.tier || null })));
  const s = sync(r.registry, heads, readLock());
  s.reg.version = to;
  writeFileSync(REG, `${JSON.stringify(s.reg, null, 2)}\n`);
  writeFileSync(LOCK, `${s.lock.join('\n')}\n`);
  writeFileSync(OUT, moduleJs(withGates(s.reg, heads)));
  // 3. الترحيل وتقرير الأثر (يرفض ما يكسر إحالة)
  // الطابع بعد آخر ترحيل في المستودع وإن سبقته الساعة، فيبقى ترتيب الترحيلات ترتيب تطبيقها
  const last = readdirSync(join(ROOT, 'supabase/migrations')).filter((f) => /^\d{14}_/.test(f)).sort().at(-1)?.slice(0, 14) || '0';
  const t = stamp() > last ? stamp() : plus(last, 60);
  const name = `${t}_leaders_handbook_${to.replace(/\W/g, '_')}`;
  run(['scripts/handbook/build-version.mjs', `--from=${from}`, `--to=${to}`, `--name=${name}`]);
  // 4. سجل المقترحات، و5. ترحيل تعليمها
  writeFileSync(join(dirOf(to), 'PROPOSALS.md'), renderProposals({ from, to, ...r }));
  const rel = `${plus(t, 1)}_leaders_book_proposals_${to.replace(/\W/g, '_')}`;
  writeFileSync(join(ROOT, 'supabase/migrations', `${rel}.sql`), releaseSql(rel, to, r.applied.map((p) => p.id)));
  run(['scripts/db/migrations-list.mjs']);
  run(['scripts/db/snapshot.mjs', '--from-migrations']);
  summary({ from, to, applied: r.applied.length, skipped: r.skipped.length, migrations: [name, rel] });
  console.log(`\nالإصدار ${to}: ${r.applied.length} مقترحًا، وترحيلان ${name} و${rel}. ثم: npm run sections:check إن وُجد، وطلب دمج، وبعد الدمج يطبقهما migrate.`);
}
