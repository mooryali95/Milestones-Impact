// ════════════════════════════════════════════════════════════════
// التعبئة الأولى للجاهزية المحفوظة (تصور صفحة المبادرات، المرحلة 1ب). يشغّلها المالك أو خطوة النشر مرة واحدة بعد نشر الدالة.
// ════════════════════════════════════════════════════════════════
// تحدّث capstones.readiness لكل صف قائم بحالة LIVE_READINESS (مسودة أو معادة) من نقطة التحديث الواحدة refreshReadiness،
// بدفعات من 6، ولا تنشئ صفًا ولا تمس ما سُلّم. ثم تكتب app_settings.capstone_readiness_backfilled فيظهر فلتر الجاهزية وترتيبها
// في قائمة المبادرات (حتى دقيقة بعدها، مدة ذاكرة الدالة). إعادة تشغيلها آمنة: تكتب القيم نفسها.
//
// التشغيل (بأسرار البيئة المستهدفة، لا تُكتب في الأمر ولا في المستودع):
//   cd supabase/functions && DENO_NO_PACKAGE_JSON=1 deno run --allow-env --allow-net --allow-read ../../scripts/backfill-readiness.ts --dry-run
//   cd supabase/functions && DENO_NO_PACKAGE_JSON=1 deno run --allow-env --allow-net --allow-read ../../scripts/backfill-readiness.ts --confirm
// يلزم: SUPABASE_URL وSUPABASE_SERVICE_ROLE_KEY وLEADERS_TOKEN_PEPPER (core.ts يرفض الإقلاع بدونها).
const args = new Set(Deno.args);
const dry = args.has('--dry-run');
if (!dry && !args.has('--confirm')) {
  console.error('استعمل --dry-run للعدّ وحده، أو --confirm للتعبئة الفعلية');
  Deno.exit(2);
}
const X = await import('../supabase/functions/leaders-api/capstone.ts');
// --allow-partial: يكتب المفتاح رغم تعذّر بعض الصفوف (قرار صريح؛ بدونه يبقى الفلتر مخفيًا حتى تُعاد التعبئة بنجاح)
const allowPartial = args.has('--allow-partial');
try {
  const r = await X.backfillReadiness({ dry, allowPartial, log: (s: string) => console.log(s) });
  console.log(JSON.stringify(r));
  if (!r.success) {
    console.error(`تعذّرت ${r.failed} من ${r.rows} صفًا؛ ${r.flag ? 'كُتب المفتاح (--allow-partial)' : 'لم يُكتب المفتاح، أعد التشغيل'}`);
    Deno.exit(1);
  }
  Deno.exit(0);
} catch (e) {
  console.error('فشلت التعبئة:', (e as Error)?.message || e);
  Deno.exit(1);
}
