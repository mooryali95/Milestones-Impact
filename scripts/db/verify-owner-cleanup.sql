-- قراءة فقط: ما يلزم قبل ترحيل بيانات التنظيف بعد تقرير تقييم لوحة الخبير (المشرف الاحتياطي، الحسابات التجريبية، «مستاشر»، بوابة البطاقة). لا يكتب شيئًا.
-- الحساب التجريبي يُعرف بوسم الاختبار (is_test)، لا باسم ولا بريد. والأشخاص والجهات والدفعات في الناتج بمعرّفاتهم المختصرة: السجل علني.
-- 1) المشرف الاحتياطي المضبوط في fallback_advisor: صف خبيره وأدواره، وهل له حساب مشارك بالبريد نفسه ووسمه
select true as ok,
  'fallback_advisor=' || coalesce((select value->>'expert_id' from leaders.app_settings where key = 'fallback_advisor'), 'غير مضبوط')
  || ' || expert=' || coalesce((select string_agg(e.status || ' · roles=' || array_to_string(e.roles, ','), ' | ') from leaders.experts e
       where e.id::text = (select value->>'expert_id' from leaders.app_settings where key = 'fallback_advisor')), 'لا صف خبير')
  || ' || participant=' || coalesce((select string_agg(left(p.id::text, 8) || ' · test=' || p.is_test::text, ' | ') from leaders.participants p join leaders.experts e on lower(e.email) = lower(p.email)
       where e.id::text = (select value->>'expert_id' from leaders.app_settings where key = 'fallback_advisor')), 'لا') as detail;
-- 2) خبراء مسجلون مشاركين بالبريد نفسه (C4): المشارك ووسمه
select true as ok, coalesce(string_agg(left(p.id::text, 8) || ' · expert=' || left(e.id::text, 8) || ' · test=' || p.is_test::text || ' · demo=' || p.is_demo::text, ' | '), 'لا أحد') as detail
from leaders.participants p join leaders.experts e on lower(e.email) = lower(p.email);
-- 3) الحسابات التجريبية: الوسم والحالة
select true as ok, coalesce(string_agg(left(p.id::text, 8) || ' · demo=' || p.is_demo::text || ' · status=' || p.status, ' | '), 'لا أحد') as detail
from leaders.participants p where p.is_test;
-- 4) معالم الحسابات التجريبية المعتمدة قبل موعدها (C3/جولة 2): المعلم وتاريخ الاعتماد وهل له معتمد مسجل
select true as ok, coalesce(string_agg(left(pm.participant_id::text, 8) || ' · ' || m.title_ar || ' · done=' || to_char(pm.done_at, 'YYYY-MM-DD') || ' · معتمد مسجل=' || case when pm.by_email is null then 'لا' else 'نعم' end || ' · fixed=' || coalesce(m.fixed_date::text, '-') || ' · offset=' || coalesce(m.offset_days::text, '-'), ' | ' order by pm.done_at), 'لا شيء') as detail
from leaders.participant_milestones pm join leaders.program_milestones m on m.id = pm.milestone_id
join leaders.participants p on p.id = pm.participant_id
where pm.done_at is not null and p.is_test;
-- 5) أثر الجولات على الحسابات التجريبية: الملاحظات والإشعارات المفتوحة والتقييم الختامي
select true as ok,
  'observations=' || (select count(*) from leaders.participant_observations o join leaders.participants p on p.id = o.participant_id where p.is_test)::text
  || ' · open_notifications=' || (select count(*) from leaders.participant_notifications n join leaders.participants p on p.id = coalesce(n.about_participant_id, n.participant_id) where p.is_test and n.resolved_at is null)::text
  || ' · final_evaluations=' || (select count(*) from leaders.final_evaluations f join leaders.participants p on p.id = f.participant_id where p.is_test)::text as detail;
-- 6) مواضع «مستاشر» في كل عمود نصي في مخطط leaders: الجدول والعمود وعدد الصفوف
with cols as (
  select c.table_name, c.column_name from information_schema.columns c join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
  where c.table_schema = 'leaders' and t.table_type = 'BASE TABLE' and c.data_type in ('text', 'character varying', 'jsonb', 'json')
), hits as (
  select table_name, column_name, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from leaders.%I where %I::text like %L', table_name, column_name, '%مستاشر%'), false, true, '')))[1]::text::int as n from cols
)
select true as ok, coalesce(string_agg(table_name || '.' || column_name || '=' || n::text, ' | '), 'لا مواضع') as detail from hits where n > 0;
-- 7) الدفعات: الحالة والجهة الراعية وبوابة البطاقة والمستشار
select true as ok, coalesce(string_agg(left(c.id::text, 8) || ' · ' || c.status || ' · org=' || coalesce(left(c.organization_id::text, 8), '-') || ' · card_gate=' || coalesce(c.card_gate, 'null') || ' · advisor=' || coalesce(left(c.advisor_expert_id::text, 8), '-'), ' | ' order by c.starts_on nulls last), 'لا دفعات') as detail
from leaders.cohorts c where c.status <> 'archived';
-- 8) الجهات: المستشار الافتراضي للجهة
select true as ok, coalesce(string_agg(left(o.id::text, 8) || ' · default_advisor=' || coalesce(left(o.default_advisor_expert_id::text, 8), '-'), ' | '), 'لا جهات') as detail from leaders.organizations o;
