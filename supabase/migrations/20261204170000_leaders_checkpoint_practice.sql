-- deploy-gate: tolerant الدوال تتسامح مع غيابه: tracking.ts يقرأ المتابعة بلا العمود إن غاب (missingColumn)، ويعيد كتابة المراجعة بلاه
-- ════════════════════════════════════════════════════════════════
-- ممارسة خطة التطوير في نقطتي المتابعة (تقرير خبراء الوثيقة، المرحلة 5، اعتمده المالك 2026-12-05)
-- ════════════════════════════════════════════════════════════════
-- capstone_updates.practice: سطر اختياري يكتبه القائد في مراجعة اليوم 90 واليوم 180 وحدهما: «هل مارست السلوك الذي اخترته في
-- خطة تطويرك؟ مثال واحد». يصل خطة التطوير بالمتابعة دون نموذج جديد. نص قصير وحده (600 حرف): لا درجة ولا اسم غيره.
-- ملك للقائد: يُصدَّر مع صف المتابعة في نسخة بياناته (privacy.js EXPORT_TABLES.capstone_updates)، ويُحذف مع صفه
-- ومع حذف المشارك بالمفتاح الأجنبي القائم، ومع تصفير المبادرة (CAPSTONE_RESET_PARTS). آمن لإعادة التشغيل.

alter table leaders.capstone_updates add column if not exists practice text;
do $$ begin
  alter table leaders.capstone_updates add constraint capstone_updates_practice_len check (char_length(practice) <= 600);
exception when duplicate_object then null; end $$;

insert into leaders.schema_migrations (name) values ('20261204170000_leaders_checkpoint_practice') on conflict do nothing;
