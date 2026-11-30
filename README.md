# منصة SSPDF

**Strategic Service Portfolio Decision Framework**: إطار قرار محفظة الخدمات الاستراتيجية. تطبيق React (Vite) يقرأ ويكتب في مخطط `sspdf` على Supabase.

هذا الفرع (`claude/sspdf-standalone`) نسخة مستقلة بذاتها من مجلد `SSPDF/` في مستودع Milestone Impact، مع تاريخه، والتطبيق في جذر المستودع. لا يعتمد على أي ملف خارج جذره.

## متغيرات البيئة

| المتغير | الغرض |
|---|---|
| `VITE_SUPABASE_URL` | عنوان مشروع Supabase |
| `VITE_SUPABASE_ANON_KEY` | مفتاح anon العام |

لا متغيرات أخرى في `src`. دونهما تظهر رسالة «التطبيق غير مُهيَّأ».

## البناء

```bash
npm ci && npm run build
```

الناتج في `dist`.

## النشر على Cloudflare Pages

- المصدر: هذا الفرع، أو مستودع مستقل لاحقًا.
- Root directory: `/`
- Production branch: `claude/sspdf-standalone` (أو `main` في المستودع الجديد).
- Build command: `npm ci && npm run build`، وOutput directory: `dist`.
- أضيفوا المتغيرين أعلاه في إعدادات المشروع.
- `public/_headers` يضبط CSP، ويسمح بالاتصال بمضيف Supabase الحالي `eormhcupwgwpllhrfxxg.supabase.co`. عند نقل القاعدة لمشروع جديد يُحدَّث `connect-src` بالمضيف الجديد.

## الشيفرة المنسوخة

`src/vendor/brand/` نسخة من مولد الوثائق في Milestone Impact (`src/lib/brand/`) وجزء من `labels.js` وشعار المنصة، كما كانت عند الإيداع `27d81572` من `main`. تقارير القرار تحمل هوية Milestone Impact كما كانت قبل الفصل دون تغيير. كل ملف يذكر مصدره في رأسه.

## قاعدة البيانات الآن

- القاعدة ما زالت مشتركة: مخطط `sspdf` داخل مشروع Supabase الخاص بـ Milestone Impact، ومستخدمو الدخول هم مستخدمو Auth في ذلك المشروع.
- ترحيل إلغاء التجميد `20261130140000_sspdf_unfreeze` مطبق، ويعيد صلاحيات authenticated مع بقاء RLS.
- يجب أن تبقى `sspdf` ضمن Exposed schemas (Settings ← API)، وإلا انقطع التطبيق.

## مراحل الفصل المتبقية

1. مستودع مستقل يُنقل إليه هذا الفرع.
2. مشروع Cloudflare Pages خاص به يُبنى من المستودع الجديد، ويُتحقق منه قبل المساس بمشروع `mi-sspdf` القائم.
3. مشروع Supabase خاص: نقل المخطط والبيانات والمستخدمين، ثم تحديث المتغيرين و`_headers`.
4. التنظيف في Milestone Impact (مجلد `SSPDF/` والمخطط القديم) بعد أن يعمل الجديد ويُتحقق منه، وبقرار المالك وحده.

انظر `FROZEN.md` لقرار «فصل لا تجميد» وخطوات الاستعادة.
