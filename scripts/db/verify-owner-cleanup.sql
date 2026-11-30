-- قراءة فقط: ما يلزم قبل ترحيل بيانات التنظيف بعد تقرير تقييم لوحة الخبير (المشرف الاحتياطي، الحسابات التجريبية، «مستاشر»، بوابة البطاقة). لا يكتب شيئًا.
-- 1) صف الخبير لحساب المالك المرشح مشرفًا احتياطيًا، وإعداد fallback_advisor الحالي
select true as ok,
  'expert=' || coalesce((select string_agg(e.id::text || ' · ' || e.status || ' · roles=' || array_to_string(e.roles, ','), ' | ') from leaders.experts e where lower(e.email) = 'omar@sunkvalue.com'), 'لا صف خبير')
  || ' || participant=' || coalesce((select string_agg(p.id::text || ' · test=' || p.is_test::text, ' | ') from leaders.participants p where lower(p.email) = 'omar@sunkvalue.com'), 'لا')
  || ' || fallback_advisor=' || coalesce((select value::text from leaders.app_settings where key = 'fallback_advisor'), 'غير مضبوط') as detail;
-- 2) خبراء مسجلون مشاركين بالبريد نفسه (C4): المشارك ووسمه ودفعته
select true as ok, coalesce(string_agg(p.id::text || ' · expert=' || e.id::text || ' · ' || coalesce(p.full_name, '-') || ' · test=' || p.is_test::text || ' · demo=' || p.is_demo::text, ' | '), 'لا أحد') as detail
from leaders.participants p join leaders.experts e on lower(e.email) = lower(p.email);
-- 3) الحساب التجريبي (Omar Abdelhamid) ومن يحمل الاسم نفسه: الوسم ودفعته ومستشارها
select true as ok, coalesce(string_agg(p.id::text || ' · ' || p.full_name || ' · test=' || p.is_test::text || ' · demo=' || p.is_demo::text || ' · status=' || p.status, ' | '), 'لا أحد') as detail
from leaders.participants p where p.full_name ilike '%abdelhamid%' or p.full_name ilike '%عبدالحميد%' or p.full_name ilike '%عبد الحميد%';
-- 4) معالم الحساب التجريبي المعتمدة قبل موعدها (C3/جولة 2): المعلم وتاريخ الاعتماد ومن اعتمد
select true as ok, coalesce(string_agg(pm.participant_id::text || ' · ' || m.title_ar || ' · done=' || to_char(pm.done_at, 'YYYY-MM-DD') || ' · by=' || coalesce(pm.by_email, '-') || ' · fixed=' || coalesce(m.fixed_date::text, '-') || ' · offset=' || coalesce(m.offset_days::text, '-'), ' | ' order by pm.done_at), 'لا شيء') as detail
from leaders.participant_milestones pm join leaders.program_milestones m on m.id = pm.milestone_id
join leaders.participants p on p.id = pm.participant_id
where pm.done_at is not null and (p.full_name ilike '%abdelhamid%' or p.full_name ilike '%عبدالحميد%' or p.full_name ilike '%عبد الحميد%');
-- 5) أثر الجولات على الحساب التجريبي: الملاحظات والإشعارات المفتوحة والتقييم الختامي
select true as ok,
  'observations=' || (select count(*) from leaders.participant_observations o join leaders.participants p on p.id = o.participant_id where p.full_name ilike '%abdelhamid%')::text
  || ' · open_notifications=' || (select count(*) from leaders.participant_notifications n join leaders.participants p on p.id = coalesce(n.about_participant_id, n.participant_id) where p.full_name ilike '%abdelhamid%' and n.resolved_at is null)::text
  || ' · final_evaluations=' || (select count(*) from leaders.final_evaluations f join leaders.participants p on p.id = f.participant_id where p.full_name ilike '%abdelhamid%')::text as detail;
-- 6) مواضع «مستاشر» في كل عمود نصي في مخطط leaders: الجدول والعمود وعدد الصفوف
with cols as (
  select c.table_name, c.column_name from information_schema.columns c join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
  where c.table_schema = 'leaders' and t.table_type = 'BASE TABLE' and c.data_type in ('text', 'character varying', 'jsonb', 'json')
), hits as (
  select table_name, column_name, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from leaders.%I where %I::text like %L', table_name, column_name, '%مستاشر%'), false, true, '')))[1]::text::int as n from cols
)
select true as ok, coalesce(string_agg(table_name || '.' || column_name || '=' || n::text, ' | '), 'لا مواضع') as detail from hits where n > 0;
-- 7) الدفعات: الاسم والحالة والجهة الراعية وبوابة البطاقة والمستشار
select true as ok, coalesce(string_agg(c.id::text || ' · ' || c.name || ' · ' || c.status || ' · org=' || coalesce(o.name, '-') || ' · card_gate=' || coalesce(c.card_gate, 'null') || ' · advisor=' || coalesce(c.advisor_expert_id::text, '-'), ' | ' order by c.starts_on nulls last), 'لا دفعات') as detail
from leaders.cohorts c left join leaders.organizations o on o.id = c.organization_id where c.status <> 'archived';
-- 8) الجهات: المستشار الافتراضي للجهة
select true as ok, coalesce(string_agg(o.name || ' · default_advisor=' || coalesce(o.default_advisor_expert_id::text, '-'), ' | '), 'لا جهات') as detail from leaders.organizations o;
