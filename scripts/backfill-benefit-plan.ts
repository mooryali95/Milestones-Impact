// ════════════════════════════════════════════════════════════════
// تعبئة خط أساس المنافع المثبت للمبادرات المعتمدة قبل التثبيت (قرار المالك 2026-12-06). يشغّلها المالك مرة بعد تطبيق
// الترحيل 20261206140000 ونشر الدالة. المصدر: نسخة الاعتماد الأولى، وإلا اللقطة الحالية (tracking.ts pinBenefitPlans).
// --dry-run يطبع لكل مبادرة الفرق بين اللقطة الحالية والمعتمد الأول (ما سيتغير على الشاشة بعد التبديل في المرحلة 2)، ولا يكتب.
// التشغيل (بأسرار البيئة المستهدفة، لا تُكتب في الأمر ولا في المستودع):
//   cd supabase/functions && DENO_NO_PACKAGE_JSON=1 deno run --allow-env --allow-net --allow-read ../../scripts/backfill-benefit-plan.ts --dry-run
//   cd supabase/functions && DENO_NO_PACKAGE_JSON=1 deno run --allow-env --allow-net --allow-read ../../scripts/backfill-benefit-plan.ts --confirm
// --quiet (مع --dry-run وحده): أعداد وحدها بلا معرّفات ولا عناوين ولا قيم ولا نص خطأ، لسجل السير اليدوي backfill-benefit-plan-dry-run.yml.
// يلزم: SUPABASE_URL وSUPABASE_SERVICE_ROLE_KEY وLEADERS_TOKEN_PEPPER.
// ════════════════════════════════════════════════════════════════
const args = new Set(Deno.args);
const dry = args.has('--dry-run');
const quiet = args.has('--quiet');
if (quiet && (!dry || args.has('--confirm'))) {
  console.error('--quiet مع --dry-run وحده، لا مع --confirm');
  Deno.exit(2);
}
if (!dry && !args.has('--confirm')) {
  console.error('استعمل --dry-run للعدّ وعرض الفرق، أو --confirm للتثبيت الفعلي');
  Deno.exit(2);
}
const LIMIT = 500;
if (quiet) {
  // السجل علني: يُكتم كل ما يطبعه ما يُحمَّل بعدها (must() في core.ts يطبع كائن خطأ القاعدة قبل الرمي)،
  // ولا يُطبع إلا بالمرجعين المحفوظين هنا
  const out = console.log.bind(console), err = console.error.bind(console);
  const mute = () => {};
  Object.assign(console, { log: mute, info: mute, warn: mute, error: mute, debug: mute, trace: mute });
  try {
    const T = await import('../supabase/functions/leaders-api/tracking.ts');
    const { quietReport } = await import('./backfill-benefit-plan-output.js');
    const r: any = await T.pinBenefitPlans({ dry: true, limit: LIMIT });
    for (const line of quietReport(r, LIMIT)) out(line);
    Deno.exit(0);
  } catch {
    err('فشلت التعبئة');
    Deno.exit(1);
  }
}
const T = await import('../supabase/functions/leaders-api/tracking.ts');
try {
  const r: any = await T.pinBenefitPlans({ dry, limit: LIMIT, log: (s: string) => console.log(s) });
  console.log(JSON.stringify(r, null, 2));
  console.log(`الفئات: مطابقة ${r.kinds.match} · قيم وحدها ${r.kinds.values} (منها ${r.valuesConfirmed} أكّد راعيها مراجعة بعد التحديث) · بنية ${r.kinds.structure} · تعذرت قراءتها ${r.failed}`);
  if (r.failed) console.log(`${r.failed} مبادرة لم يُثبّت لها شيء لعطل في القراءة: أعد التشغيل بعد زواله`);
  if (!dry && r.candidates > r.pinned) console.log(`بقي ${r.candidates - r.pinned} مرشحًا: أعد التشغيل بـ --confirm حتى يصير العدد صفرًا`);
  Deno.exit(0);
} catch (e) {
  console.error('فشلت التعبئة:', (e as Error)?.message || e);
  Deno.exit(1);
}
