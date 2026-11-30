-- ════════════════════════════════════════════════════════════════
-- تنظيف بيانات ما بعد تقرير تقييم لوحة الخبير (باعتماد المالك 2026-11-30، بعد فحص verify-owner-cleanup.sql على الإنتاج)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant بيانات فقط، لا عمود ولا قيد. الدوال المنشورة تقرأ كل ما يُكتب هنا بشكله الحالي
-- بلا حذف لأي صف (قرار المالك الدائم 2026-11-29). كل صف يُغيَّر يُنسخ قبله إلى جدول نسخة، والإرجاع سطر restore أدناه.
-- المعرّفات من مخرجات الفحص نفسه، ولا بريد في الترحيل (fallback-advisor.ts)، وكل تحديث مقيّد بحالته المتوقعة فلا يمس غيرها:
-- 1) المشرف الاحتياطي: fallback_advisor = صف خبير المالك النشط (لم يكن مضبوطًا)
-- 2) حساب خبير مسجّل مشاركًا بالبريد نفسه (C4) والحساب التجريبي لجولات التقييم: is_test، فيخرجان من القوائم والإحصاءات
-- 3) معلم «نهاية التقرير النهائي» اعتُمد للحساب التجريبي قبل موعده أثناء التقييم (C3): يُلغى اعتماده
-- 4) إشعارات الحساب التجريبي المفتوحة: تُغلق (resolved_at)
-- 5) «مستاشر» في مسمى خبير: «مستشار». سجل التدقيق وذاكرة الطلبات المكررة سجلات لما جرى فلا تُمس
-- restore:
--   update leaders.participants p set is_test = b.is_test from leaders.backup_20261130_owner_cleanup_participants b where p.id = b.id;
--   update leaders.participant_milestones m set done_at = b.done_at, by_email = b.by_email from leaders.backup_20261130_owner_cleanup_milestones b where m.participant_id = b.participant_id and m.milestone_id = b.milestone_id;
--   update leaders.participant_notifications n set resolved_at = b.resolved_at from leaders.backup_20261130_owner_cleanup_notifications b where n.id = b.id;
--   update leaders.experts e set title = b.title from leaders.backup_20261130_owner_cleanup_experts b where e.id = b.id;
--   delete from leaders.app_settings where key = 'fallback_advisor' and not exists (select 1 from leaders.backup_20261130_owner_cleanup_settings);
--   insert into leaders.app_settings (key, value) select key, value from leaders.backup_20261130_owner_cleanup_settings on conflict (key) do update set value = excluded.value;

-- النسخ
create table if not exists leaders.backup_20261130_owner_cleanup_settings as
  select key, value from leaders.app_settings where key = 'fallback_advisor';
create table if not exists leaders.backup_20261130_owner_cleanup_participants as
  select id, is_test from leaders.participants
   where id in ('95d1da28-768e-43b9-b8c4-dc9d15890d02', '5a18541f-00a9-4dd4-8811-a2239bb6759b');
create table if not exists leaders.backup_20261130_owner_cleanup_milestones as
  select pm.participant_id, pm.milestone_id, pm.done_at, pm.by_email from leaders.participant_milestones pm
    join leaders.program_milestones m on m.id = pm.milestone_id
   where pm.participant_id = '5a18541f-00a9-4dd4-8811-a2239bb6759b' and pm.done_at is not null and m.title_ar = 'نهاية التقرير النهائي';
create table if not exists leaders.backup_20261130_owner_cleanup_notifications as
  select id, resolved_at from leaders.participant_notifications
   where resolved_at is null
     and (participant_id = '5a18541f-00a9-4dd4-8811-a2239bb6759b' or about_participant_id = '5a18541f-00a9-4dd4-8811-a2239bb6759b');
create table if not exists leaders.backup_20261130_owner_cleanup_experts as
  select id, title from leaders.experts where title like '%مستاشر%';
alter table leaders.backup_20261130_owner_cleanup_settings enable row level security;
alter table leaders.backup_20261130_owner_cleanup_participants enable row level security;
alter table leaders.backup_20261130_owner_cleanup_milestones enable row level security;
alter table leaders.backup_20261130_owner_cleanup_notifications enable row level security;
alter table leaders.backup_20261130_owner_cleanup_experts enable row level security;

-- 1) المشرف الاحتياطي: يُضبط إن لم يكن مضبوطًا وكان الخبير نشطًا
insert into leaders.app_settings (key, value)
select 'fallback_advisor', jsonb_build_object('expert_id', e.id)
  from leaders.experts e where e.id = 'aa74f6ff-8fc7-4cb7-b788-b8f0f424f7f7' and e.status = 'active'
on conflict (key) do nothing;

-- 2) الحسابان خارج القوائم والإحصاءات
update leaders.participants set is_test = true
 where id in ('95d1da28-768e-43b9-b8c4-dc9d15890d02', '5a18541f-00a9-4dd4-8811-a2239bb6759b') and is_test = false;

-- 3) الاعتماد المبكر يُلغى
update leaders.participant_milestones pm set done_at = null, by_email = null
  from leaders.backup_20261130_owner_cleanup_milestones b
 where pm.participant_id = b.participant_id and pm.milestone_id = b.milestone_id;

-- 4) الإشعارات المفتوحة تُغلق
update leaders.participant_notifications n set resolved_at = now()
  from leaders.backup_20261130_owner_cleanup_notifications b where n.id = b.id and n.resolved_at is null;

-- 5) المسمى
update leaders.experts set title = replace(title, 'مستاشر', 'مستشار') where title like '%مستاشر%';

-- أثر في سجل التدقيق: ما غُيّر ولماذا
insert into leaders.audit_log (actor_type, actor, action, entity, entity_id, after)
values ('system', 'migration:20261130310000', 'owner-cleanup', 'participants', null,
  jsonb_build_object('reason', 'تنظيف ما بعد تقرير تقييم لوحة الخبير باعتماد المالك',
    'is_test', (select count(*) from leaders.backup_20261130_owner_cleanup_participants where not is_test),
    'milestones_unapproved', (select count(*) from leaders.backup_20261130_owner_cleanup_milestones),
    'notifications_resolved', (select count(*) from leaders.backup_20261130_owner_cleanup_notifications),
    'expert_titles', (select count(*) from leaders.backup_20261130_owner_cleanup_experts),
    'fallback_advisor_set', not exists (select 1 from leaders.backup_20261130_owner_cleanup_settings)));

insert into leaders.schema_migrations (name) values ('20261130310000_leaders_owner_cleanup') on conflict do nothing;
