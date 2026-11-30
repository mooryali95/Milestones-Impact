-- ════════════════════════════════════════════════════════════════
-- طلب تحديث الجوهر بعد الاعتماد (تصور تعديل الوثيقة بعد التقديم، المرحلة 4، قرار المالك 2026-11-30)
-- ════════════════════════════════════════════════════════════════
-- عمود لا حالة جديدة، فلا تنكسر الشروط المبنية على approved. null: لا طلب معلق.
-- محتواه: السبب والتاريخ وصاحب الطلب ({reason, at, by})، وأساس إجابات فصول الجوهر المعتمدة (base) ليُعاد إليه إن أُبقيت المعتمدة،
-- ووقت إرساله للمراجعة (sent_at): قبله يعدّل المشارك وحده، وبعده تُقفل الفصول ويقرر المستشار. طلب واحد معلق في كل مرة.
-- ما دام معلقًا تبقى اللقطة المعتمدة هي المنشورة والمحتسبة، ويعدّل المشارك على إجاباته الحية نسخةَ عمل.
-- قرار المستشار أو الإدارة يفرغه: اعتماد يصدر نسخة update ببصمة جديدة في capstone_versions، أو إبقاء المعتمدة.
-- لا بيانات تُنقل ولا تُحذف: العمود جديد وفارغ.

alter table leaders.capstones add column if not exists pending_update jsonb
  check (pending_update is null or jsonb_typeof(pending_update) = 'object');

-- المقترح الذي أُبقيت المعتمدة دونه يُحفظ نسخة update بسببه ونتيجته kept، بلا بصمة، ولا يُحسب من التحديثات ولا من النسخ المعتمدة.
alter table leaders.capstone_versions add column if not exists outcome text
  check (outcome is null or outcome = 'kept');

insert into leaders.schema_migrations (name) values ('20261130700000_leaders_capstone_pending_update') on conflict do nothing;
