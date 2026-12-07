#!/usr/bin/env node
// ألا يُنسى ترحيل بعد T-31 (شرط ب0 الأول): بوابة التسجيل لم تعد تُسقط النشر على الترحيل الموسوم، فلم يعد شيء يفرض تطبيقه
// وتسجيله سريعًا أثرًا جانبيًا. هذا الفحص يحرس الوجهين بقراءة سجل الإنتاج (leaders.schema_migrations) والبيان المودع:
//   مطبّق حيًا وغير مسجل في applied-manifest.json أكثر من RECORD_HOURS   → متأخر (سجّله: applied-manifest.mjs --add)
//   tolerant غير مطبّق أكثر من TOLERANT_DAYS منذ تاريخ اسمه              → متأخر (طبّقه بسير migrate.yml)
//   deferred غير مطبّق                                                     → معفى بقراره المسمّى في سطره، ويُطبع
//   حاجب غير مطبّق                                                         → يُطبع، والبوابة الحية تحجب النشر عليه
// القائمة تُطبع كلها بصنفها دائمًا ولو لم يتأخر شيء (شرط ب0 الثالث).
//   SUPABASE_ACCESS_TOKEN=... node scripts/ops/migration-watch.mjs            فحص: رمز 1 إن تأخر شيء (schema-check.yml)
//   SUPABASE_ACCESS_TOKEN=... node scripts/ops/migration-watch.mjs --report   تنبيه وملخص فقط، رمز 0 (كل تشغيل نشر في ci.yml)
// الحدان مقترحان محجوزان للمالك (تصميم T-31 §8). عمر الترحيل غير المطبّق من الطابع الزمني في اسمه: النشر يجلب الشجرة بعمق 1
// فلا تاريخ دمج، والاسم يُكتب يوم التأليف فالعمر أطول قليلًا من عمره في main، لا أقصر. قراءة فقط.
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { MIGRATIONS, readManifest } from '../db/applied-manifest.mjs';
import { gateOf } from './pending-migrations.mjs';

export const RECORD_HOURS = 72;
export const TOLERANT_DAYS = 7;
const H = 3600e3;

// 20261207110000_x → تاريخ UTC
export function nameTime(name) {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})_/.exec(name);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

// خالصة: repo = [{name, gate}] لكل ترحيلات المستودع، recorded = أسماء البيان، live = [{name, applied_at}]
export function watch({ repo, recorded, live, now, recordHours = RECORD_HOURS, tolerantDays = TOLERANT_DAYS }) {
  const rec = new Set(recorded);
  const liveAt = new Map(live.map((l) => [l.name, Date.parse(l.applied_at)]));
  const rows = [];
  for (const { name, gate } of repo) {
    if (liveAt.has(name)) {
      if (rec.has(name)) continue;
      const hours = (now - liveAt.get(name)) / H;
      rows.push({ name, kind: 'applied_unrecorded', gate, hours: Math.floor(hours), late: hours > recordHours });
    } else if (gate === 'deferred') {
      rows.push({ name, kind: 'deferred', gate, late: false });
    } else if (gate === 'tolerant') {
      const t = nameTime(name);
      const days = t === null ? 0 : (now - t) / (24 * H);
      rows.push({ name, kind: 'tolerant_unapplied', gate, days: Math.floor(days), late: days > tolerantDays });
    } else {
      rows.push({ name, kind: 'blocking_unapplied', gate, late: false });
    }
  }
  return rows;
}

const LABEL = {
  applied_unrecorded: (r) => `مطبّق منذ ${r.hours} ساعة وغير مسجل: node scripts/db/applied-manifest.mjs --add ${r.name}`,
  tolerant_unapplied: (r) => `tolerant غير مطبّق منذ ${r.days} يومًا: طبّقه بسير migrate.yml`,
  deferred: () => 'deferred غير مطبّق، معفى بقراره المسمّى',
  blocking_unapplied: () => 'حاجب غير مطبّق: البوابة الحية تحجب النشر عليه',
};
export const lineOf = (r) => `${r.late ? '✗' : '•'} ${r.name}: ${LABEL[r.kind](r)}`;

if (import.meta.url === `file://${process.argv[1]}`) {
  const REPORT = process.argv.includes('--report');
  const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
  const REF = process.env.SUPABASE_PROJECT_REF || 'eormhcupwgwpllhrfxxg';
  if (!TOKEN) { console.error('SUPABASE_ACCESS_TOKEN مطلوب للقراءة من سجل الإنتاج'); process.exit(REPORT ? 0 : 2); }
  // قراءة السجل الحي: في --report (خطوة النشر) أي تعذر قراءة أو تحليل تنبيه برمز 0، فلا يوقف النشر؛
  // وفي الفحص الليلي (بلا --report) يبقى فشلًا.
  const fail = (msg) => {
    console.error(msg);
    if (REPORT) { console.log(`::warning::${msg}`); process.exit(0); }
    process.exit(1);
  };
  let live;
  try {
    const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
      method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'select name, applied_at from leaders.schema_migrations order by name' }),
    });
    if (!r.ok) fail(`تعذرت قراءة السجل: ${r.status} ${(await r.text()).slice(0, 400)}`);
    live = await r.json();
    if (!Array.isArray(live)) fail('تعذر تحليل سجل الإنتاج: الرد ليس قائمة');
  } catch (e) {
    fail(`تعذرت قراءة سجل الإنتاج: ${e?.message || e}`);
  }
  const names = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).map((f) => f.slice(0, -4)).sort();
  const repo = names.map((n) => ({ name: n, gate: gateOf(readFileSync(`${MIGRATIONS}/${n}.sql`, 'utf8'), n).gate }));
  const rows = watch({ repo, recorded: Object.keys(readManifest().migrations), live, now: Date.now() });
  const late = rows.filter((x) => x.late);
  for (const x of rows) console.log(lineOf(x));
  console.log(rows.length ? `قائمة الترحيلات المعلقة: ${rows.length}، منها ${late.length} متأخر` : 'لا ترحيل معلق: كل مطبّق مسجل، وكل ترحيل مطبّق');
  for (const x of late) console.log(`::warning::${lineOf(x).slice(2)}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### الترحيلات المعلقة (T-31)\n\n${rows.length ? rows.map((x) => `- ${lineOf(x)}`).join('\n') : 'لا شيء معلق.'}\n\n`);
  }
  if (late.length && !REPORT) process.exit(1);
}
