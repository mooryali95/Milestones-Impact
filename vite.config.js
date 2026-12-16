import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// ════════════════════════════════════════════════════════════════
// إعداد Vite
// ════════════════════════════════════════════════════════════════
// outDir = 'build' لا 'dist' الافتراضي. مشروع mi-matrix على Cloudflare
// مضبوط على مجلد إخراج اسمه build (راجع docs/archive/DEPLOY-MATRIX.md)، وتغيير
// الاسم هنا يعني تغييراً يدوياً في لوحة Cloudflare — والبناء يسقط
// صامتاً بينهما. المجلد يبقى build فلا يُمَسّ إعداد النشر.

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'build',
    // لا هدف صريح: افتراضي Vite 7 هو baseline-widely-available
    // (‏Chrome 107 · Edge 107 · Firefox 104 · Safari 16). كان
    // browserslist في package.json يقول "آخر إصدارين" من المتصفحات
    // الأربعة، وهذا أوسع منه — فلا انحسار في الدعم.
    // ('modules' كان صالحاً في Vite 5 ويرفضه Vite 7 لأهداف CSS.)
    // CRA كان يحذف المجلد قبل كل بناء؛ نُبقي السلوك نفسه.
    emptyOutDir: true,
    sourcemap: false,
  },
  server: { port: 3000 },
  test: {
    // describe/it/expect بلا استيراد — كما كانت مع Jest، فلا تتغيّر الاختبارات.
    globals: true,
    environment: 'jsdom',
    // 21 ملف اختبار تبني قاعدة PGlite (WASM) كاملة داخل الاختبار، وتهيئتها على عدّاء CI المزدحم تتجاوز مهلة vitest
    // الافتراضية (5 ث) فتفشل بالتناوب ملفات لا علاقة لها بالتغيير. 20 ث مهلة واحدة للجميع بدل مهلة لكل ملف
    testTimeout: 20_000,
    // ذاكرة قراءة المبادرات (admin-app/src/query-cache.js) تُفرَّغ بعد كل اختبار فلا يتسرب رد محفوظ بين الاختبارات
    setupFiles: ['admin-app/src/query-cache.setup.js'],
    include: ['src/**/*.test.{js,jsx}', 'leaders-app/src/**/*.test.{js,jsx}', 'admin-app/src/**/*.test.{js,jsx}',
      // اختبارات سكربتات الموقع الثابت home/: خارج home/ لأن المجلد يُنشر كما هو
      'tests/home/**/*.test.js',
      // حارس مجلد الهوية brand/ (الملفات، والـSVG، وتطابق brand.css مع brand.json)
      'tests/brand/**/*.test.js',
      // منطق سكربتات التشغيل النقي (الدخان ش6، ونافذة النشر ش13، وحراس التراجع والفحوص الليلية)
      'scripts/ops/**/*.test.js',
      // قواعد فحص صفحات الأدوات وحارس علنيتها (تصور استقبال الأدوات v2، T1)
      'scripts/tools/**/*.test.js'],
  },
});
