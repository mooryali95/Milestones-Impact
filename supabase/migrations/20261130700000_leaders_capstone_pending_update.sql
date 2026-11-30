-- ════════════════════════════════════════════════════════════════
-- طلب تحديث الجوهر بعد الاعتماد (تصور تعديل الوثيقة بعد التقديم، المرحلة 4، قرار المالك 2026-11-30)
-- ════════════════════════════════════════════════════════════════
-- عمود لا حالة جديدة، فلا تنكسر الشروط المبنية على approved. null: لا طلب معلق.
-- محتواه: السبب والتاريخ وصاحب الطلب ({reason, at, by})، وطلب واحد معلق في كل مرة.
-- ما دام معلقًا تبقى اللقطة المعتمدة هي المنشورة والمحتسبة، ويعدّل المشارك على إجاباته الحية نسخةَ عمل.
-- قرار المستشار أو الإدارة يفرغه: اعتماد يصدر نسخة update ببصمة جديدة في capstone_versions، أو إبقاء المعتمدة.
-- لا بيانات تُنقل ولا تُحذف: العمود جديد وفارغ.

alter table leaders.capstones add column if not exists pending_update jsonb
  check (pending_update is null or jsonb_typeof(pending_update) = 'object');

insert into leaders.schema_migrations (name) values ('20261130700000_leaders_capstone_pending_update') on conflict do nothing;
