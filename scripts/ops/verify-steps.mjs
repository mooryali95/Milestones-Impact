// خطوات التحقق المحلي الكامل، بالترتيب نفسه الذي تجريه وظيفتا checks وweb في ci.yml (هناك بانتقاء ما تغيّر، وهنا كلها).
// المصدر الواحد لأمر npm run verify (scripts/ops/verify.mjs)، ويحرس verify-parity.test.js
// أن كل أمر في checks وweb موجود هنا بنصه، فلا يمر طلب دمج بفحص ناقص ما دامت Actions موقوفة (D16).
//
// الحقل ci: الأمر موجود في ci.yml بنصه (e2e: تغطيه مجموعات e2e-groups.mjs الأربع). الخطوات بلا ci إضافات D16 لا تجريها checks بعد
// (الأسرار في الملفات، وثغرات حزم الإنتاج)، أو خطوات تحتاج سرًا لا يوجد محليًا.
export const STEPS = [
  { id: 'generated', title: 'الملفات المولّدة تطابق مصادرها', ci: true, cmds: [
    'python3 shared/build-css.py > /dev/null',
    'git diff --exit-code -- home public src/styles src/assets',
    'node scripts/db/migrations-list.mjs --check',
    'node scripts/db/snapshot.mjs --from-migrations --check',
    'node scripts/db/rls-audit.mjs --from-migrations',
    'node scripts/questions/build-v5.mjs > /dev/null && node scripts/questions/build-v5_1.mjs > /dev/null && node scripts/questions/build-v5_2.mjs > /dev/null',
    'git diff --exit-code --stat -- supabase/content/questions/v5 supabase/content/questions/v5.1 supabase/content/questions/v5.2 supabase/migrations/20261102100000_leaders_instruments_v5.sql supabase/migrations/20261102100100_leaders_activate_v5.sql supabase/migrations/20261105150000_leaders_v5_1_pre_activation.sql supabase/migrations/20261107190000_leaders_v5_2_balance.sql',
    'node scripts/questions/verify-v5.mjs > /dev/null && node scripts/questions/verify-v5_1.mjs > /dev/null',
    'node scripts/questions/verify-v6.mjs > /dev/null',
    'node scripts/katon/build-cbm-migration.mjs > /tmp/katon_cbm.sql && diff -q /tmp/katon_cbm.sql supabase/migrations/20261105160000_leaders_katon_cbm.sql',
    'node scripts/katon/verify.mjs > /dev/null 2>&1',
    'node scripts/handbook/build-migration.mjs > /dev/null && git diff --exit-code --stat -- supabase/migrations/20261102110000_leaders_handbook_v3.sql',
    'node scripts/handbook/verify.mjs > /dev/null',
    'node scripts/handbook/build-version.mjs --check',
    'node scripts/concepts/registry.mjs --check',
  ] },
  // المرحلة 6 من تصور تحديث المنصة بلا أثر: فاحص الترحيلات الجديدة، وعقد الإجراءات مع آخر ما وصل الإنتاج (فرع release)
  { id: 'contracts', title: 'فاحص الترحيلات وعقد الإجراءات مع release', ci: true, cmds: [
    'node scripts/db/migration-lint.mjs',
    'node scripts/ops/action-contract.mjs --fetch --against=origin/release',
  ] },
  { id: 'secrets', title: 'لا أسرار في الملفات المودعة', ci: true, cmds: ['node scripts/ops/secrets-scan.mjs'] },
  { id: 'quarantine', title: 'لا اختبار محجور بلا قرار المالك أو بعد أجله', ci: true, cmds: ['node scripts/ops/quarantine-guard.mjs'] },
  { id: 'manifest-guard', title: 'لا يُسجَّل ترحيل مطبقًا في الطلب الذي يضيفه (يتخطى خارج طلب الدمج)', ci: true, cmds: ['node scripts/db/manifest-guard.mjs'] },
  { id: 'audit', title: 'لا ثغرة عالية في حزم الإنتاج', ci: true, cmds: ['npm audit --omit=dev --audit-level=high'] },
  { id: 'lint', title: 'Lint', ci: true, cmds: ['npm run lint'] },
  { id: 'deno-check', title: 'أنواع الدوال كلها', ci: true, cmds: ['DENO_NO_PACKAGE_JSON=1 deno check --lock=supabase/functions/deno.lock --frozen --node-modules-dir=none supabase/functions/*/index.ts'] },
  { id: 'deno-test', title: 'اختبارات Deno', ci: true, cmds: [
    'DENO_NO_PACKAGE_JSON=1 deno test --lock=supabase/functions/deno.lock --frozen --node-modules-dir=none --allow-env --allow-read --allow-net=127.0.0.1 --coverage=.deno-cov supabase/functions/leaders-api/ supabase/functions/agent-chat/ supabase/functions/admin-api/ supabase/functions/_shared/ supabase/functions/creem-webhook/ supabase/functions/send-otp/ supabase/functions/user-api/ supabase/functions/leaders-hooks/',
    'DENO_NO_PACKAGE_JSON=1 deno coverage --lcov --output=.deno-cov/lcov.info .deno-cov && node scripts/ops/deno-coverage.mjs .deno-cov/lcov.info',
  ] },
  { id: 'vitest', title: 'اختبارات الوحدات', ci: true, cmds: ['npm test'] },
  { id: 'build', title: 'البناء، والمبني المودع يطابق مصدره', ci: true, cmds: [
    'npm run build',
    'npm run leaders:build',
    'git add -N leaders && git diff --exit-code --stat -- leaders',
    'npm run admin:build',
    'git add -N admin && git diff --exit-code --stat -- admin',
    'node scripts/ops/retain-assets.mjs check',
  ] },
  // في CI تُشغَّل بمجموعاتها (scripts/ops/e2e-groups.mjs run <group>) بحسب ما تغيّر، والمجموعات الأربع تغطي كل ملف
  { id: 'e2e', title: 'رحلات المتصفح', ci: true, ciVia: 'node scripts/ops/e2e-groups.mjs run', cmds: ['npm run e2e'] },
  // يحتاج SUPABASE_ACCESS_TOKEN، فيُجرى في وظيفة deploy قبل النشر. محليًا يُذكر مُتخطّى بسببه.
  { id: 'function-secrets', title: 'أسرار الدخول مضبوطة على المشروع (أسماء فقط)', needsToken: true, cmds: ['node scripts/ops/function-secrets.mjs --require=signin'] },
];

// أوامر build-and-test التي لا تفحص شيئًا: تثبيت الحزم والمتصفح
// وأسطر نقل المخرجات بين الخطوات (>> "$GITHUB_OUTPUT")
// وتثبيت أدوات النظام (gpg وage، أ6) وملخص الرحلات المتذبذبة من تقرير JSON لا يكتبه التشغيل المحلي
export const CI_SETUP = [/^npm ci\b/, /^npx playwright install\b/, />> "\$GITHUB_OUTPUT"$/, /sudo apt-get install\b/, /^node scripts\/ops\/e2e-flaky\.mjs\b/];
