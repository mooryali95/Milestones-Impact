# دليل بناء الرحلة

دليل لمن يبني البرنامج في الإدارة: أربع صفحات بمثال واحد كامل، من «برنامج جديد» إلى نسخة منشورة ودفعة تبدأ عليها.

- `program-guide.pdf`: الدليل.
- `guide.html`: نصه وتصميمه. اللقطات تُنتج ولا تُودع.

ما يقوله من أعداد ونصوص يتحقق منه `e2e/admin-program-guide.spec.js` على الشاشات نفسها. إن سقط بعد تغيير في الشاشة، عُدّل النص وأُعيد الدليل:

```bash
PROGRAM_GUIDE_SHOTS=/tmp/program-guide E2E_SERVERS=admin npx playwright test e2e/admin-program-guide.spec.js
node scripts/content/program-guide.mjs /tmp/program-guide
```
