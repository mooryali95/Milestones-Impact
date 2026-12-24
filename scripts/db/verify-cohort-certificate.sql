-- «حماية الدفعة والشهادة» (979): أثر 20261223120000 و20261223130000. قراءة فقط: لا يكتب شيئًا. يُشغَّل بسير migrate.yml في الوضع verify.
-- كل فحص يرجع صفًا واحدًا (ok، detail) كما يقرؤه scripts/db/apply-migration.mjs --verify. أعداد وحدها، بلا أسماء.

-- 1) الترحيلان مسجلان في القاعدة
select count(*) = 2 as ok, 'مسجّل من الترحيلين=' || count(*) as detail
  from leaders.schema_migrations
 where name in ('20261223120000_leaders_certificate_per_program', '20261223130000_leaders_version_rules_and_lock');

-- 2) الشهادة السارية واحدة لكل مشارك في كل برنامج: الفهرس يحتفظ باسمه القديم ومفتاحه المشارك والبرنامج
select count(*) = 1 and bool_and(indexdef ilike 'create unique index%' and indexdef like '%program_id%') as ok,
       'الفهرس=' || count(*) || ' · مفتاحه يشمل البرنامج=' || coalesce(bool_and(indexdef like '%program_id%')::text, 'لا فهرس') as detail
  from pg_indexes where schemaname = 'leaders' and indexname = 'certificates_one_valid';

-- 3) كل نسخة برنامج تحمل معالمها وقواعد تقييمها
select count(*) filter (where not (data ? 'milestones' and data ? 'final_eval')) = 0 as ok,
       'النسخ=' || count(*) || ' · بلا معالم أو قواعد=' || count(*) filter (where not (data ? 'milestones' and data ? 'final_eval')) as detail
  from leaders.program_versions;

-- 4) النسخ المكمَّلة لم يتغير فيها غير الحقلين المضافين
select count(*) filter (where (v.data - 'milestones' - 'final_eval') is distinct from (b.data - 'milestones' - 'final_eval')) = 0 as ok,
       'نسخ في النسخة الاحتياطية=' || count(*) || ' · تغيّر فيها غير الحقلين=' || count(*) filter (where (v.data - 'milestones' - 'final_eval') is distinct from (b.data - 'milestones' - 'final_eval')) as detail
  from leaders.backup_20261223_version_rules b join leaders.program_versions v on v.id = b.id;

-- 5) عمود التثبيت قائم، ولا دفعة ثُبّتت بالترحيل نفسه
select count(*) filter (where version_locked is null) = 0 as ok, 'الدفعات=' || count(*) || ' · المثبّتة=' || count(*) filter (where version_locked) as detail
  from leaders.cohorts;

-- 6) النسخة الاحتياطية مغلقة على الزائر والمسجّل
select not has_table_privilege('anon', 'leaders.backup_20261223_version_rules', 'select')
   and not has_table_privilege('authenticated', 'leaders.backup_20261223_version_rules', 'select') as ok,
       'صلاحية القراءة: anon=' || has_table_privilege('anon', 'leaders.backup_20261223_version_rules', 'select')
       || ' · authenticated=' || has_table_privilege('authenticated', 'leaders.backup_20261223_version_rules', 'select') as detail;
