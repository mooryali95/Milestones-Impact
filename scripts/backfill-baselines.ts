// ════════════════════════════════════════════════════════════════
// التعبئة الأولى لخط أساس المبادرة التلقائي (قرار المالك 2026-12-06). يشغّلها المالك مرة بعد نشر الدالة، ومسح الساعة يكمل بعدها.
// لكل من سلّم وثيقته ولا خط له: «معاد بناؤه» من أقدم نسخة محفوظة بتاريخها الأصلي (capstone.ts ensureBaselines). لا يجمّد النص الحي.
// التشغيل (بأسرار البيئة المستهدفة، لا تُكتب في الأمر ولا في المستودع):
//   cd supabase/functions && DENO_NO_PACKAGE_JSON=1 deno run --allow-env --allow-net --allow-read ../../scripts/backfill-baselines.ts --dry-run
//   cd supabase/functions && DENO_NO_PACKAGE_JSON=1 deno run --allow-env --allow-net --allow-read ../../scripts/backfill-baselines.ts --confirm
// يلزم: SUPABASE_URL وSUPABASE_SERVICE_ROLE_KEY وLEADERS_TOKEN_PEPPER.
// ════════════════════════════════════════════════════════════════
const args = new Set(Deno.args);
const dry = args.has('--dry-run');
if (!dry && !args.has('--confirm')) {
  console.error('استعمل --dry-run للعدّ وعرض المصدر وتاريخه، أو --confirm للتجميد الفعلي');
  Deno.exit(2);
}
const X = await import('../supabase/functions/leaders-api/capstone.ts');
try {
  const r = await X.ensureBaselines({ dry, limit: 500, log: (s: string) => console.log(s) });
  console.log(JSON.stringify(r, null, 2));
  Deno.exit(0);
} catch (e) {
  console.error('فشلت التعبئة:', (e as Error)?.message || e);
  Deno.exit(1);
}
