-- الترقية من المنصة العامة إلى دفعة الجهة (ترحيل 20261212110000_leaders_platform_promotion): معاينة المعالجة لمرة واحدة قبل التطبيق
-- وفحصها بعده. قراءة فقط: لا يكتب شيئًا. يُشغَّل بسير migrate.yml في الوضع verify.
-- كل فحص يرجع صفًا واحدًا (ok، detail) كما يقرؤه scripts/db/apply-migration.mjs --verify.
-- «مرشح» = إلحاقه القائم في المنصة العامة (is_default)، وله جهة لها دفعة مفتوحة أو جارية غير المنصة، وغير تجريبي ولا موقوف ولا منسحب.
-- الدفعة الهدف بترتيب place_participant: أحدث مفتوحة أو جارية للجهة غير الاستقبال، وإلا استقبالها. is_intake يُقرأ من to_jsonb(c).
-- (الحسابات الخمسة التي سماها المالك يستثنيها الترحيل ببصمة الاسم ولا يميزها هذا العد.)

-- 1) الترحيل: هل دالته ونتيجته موجودتان (معلومة)
select true as ok,
       'promote_from_platform=' || exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'leaders' and p.proname = 'promote_from_platform')
       || ' · from_cohort_id=' || exists (select 1 from information_schema.columns where table_schema = 'leaders' and table_name = 'cohort_placements' and column_name = 'from_cohort_id')
       || ' · 20261212110000=' || exists (select 1 from leaders.schema_migrations where name = '20261212110000_leaders_platform_promotion') as detail;

-- 2) العدد: من في المنصة العامة بجهة، ومنهم المرشحون، ومن سيُنقل ومن يبقى لامتلاء الدفعة أو إغلاقها
-- ok = لا أحد سيُنقل (صحيح بعد الترحيل؛ قبله يعني لا شيء يفعله)
with cand as (
  select pa.id, pa.organization_id from leaders.participants pa
    join leaders.enrollments e on e.participant_id = pa.id and e.status <> 'withdrawn'
    join leaders.cohorts c on c.id = e.cohort_id and c.is_default
   where pa.organization_id is not null and not pa.is_demo and pa.status not in ('suspended', 'withdrawn')),
target as (
  select o.organization_id, coalesce(
           (select t.id from leaders.cohorts t where t.organization_id = o.organization_id and not t.is_default
              and not coalesce((to_jsonb(t)->>'is_intake')::boolean, false) and t.status in ('open', 'running')
            order by coalesce(t.starts_on::timestamptz, t.created_at) desc limit 1),
           (select t.id from leaders.cohorts t where t.organization_id = o.organization_id and coalesce((to_jsonb(t)->>'is_intake')::boolean, false)
              and t.status in ('open', 'running') limit 1)) as id
    from (select distinct organization_id from cand) o),
judged as (
  select k.id, t.id as target_id, c.status, c.capacity,
         (select count(*) from leaders.enrollments e where e.cohort_id = c.id and e.status <> 'withdrawn') as members
    from cand k left join target t on t.organization_id = k.organization_id left join leaders.cohorts c on c.id = t.id)
select count(*) filter (where target_id is not null and (capacity is null or members < capacity)) = 0 as ok,
       'في المنصة بجهة=' || count(*)
       || ' · جهتهم بلا دفعة مفتوحة أو جارية=' || count(*) filter (where target_id is null)
       || ' · سيُنقلون (حد أعلى قبل السعة الكلية)=' || count(*) filter (where target_id is not null and (capacity is null or members < capacity))
       || ' · دفعتهم ممتلئة=' || count(*) filter (where target_id is not null and capacity is not null and members >= capacity) as detail
  from judged;

-- 3) المعاينة: كل مرشح ودفعته الهدف ومتسعها
with cand as (
  select pa.id, pa.full_name, pa.organization_id from leaders.participants pa
    join leaders.enrollments e on e.participant_id = pa.id and e.status <> 'withdrawn'
    join leaders.cohorts c on c.id = e.cohort_id and c.is_default
   where pa.organization_id is not null and not pa.is_demo and pa.status not in ('suspended', 'withdrawn')),
target as (
  select o.organization_id, coalesce(
           (select t.id from leaders.cohorts t where t.organization_id = o.organization_id and not t.is_default
              and not coalesce((to_jsonb(t)->>'is_intake')::boolean, false) and t.status in ('open', 'running')
            order by coalesce(t.starts_on::timestamptz, t.created_at) desc limit 1),
           (select t.id from leaders.cohorts t where t.organization_id = o.organization_id and coalesce((to_jsonb(t)->>'is_intake')::boolean, false)
              and t.status in ('open', 'running') limit 1)) as id
    from (select distinct organization_id from cand) o)
select true as ok, coalesce(string_agg(
         coalesce(k.full_name, '') || ' → ' || coalesce(c.name || ' (' || (select count(*) from leaders.enrollments e where e.cohort_id = c.id and e.status <> 'withdrawn')
           || '/' || coalesce(c.capacity::text, '∞') || ')', 'يبقى: لا دفعة مفتوحة أو جارية'),
         ' · ' order by k.full_name), 'لا مرشحين') as detail
  from cand k left join target t on t.organization_id = k.organization_id left join leaders.cohorts c on c.id = t.id;

-- 4) بعد الترحيل: لا إلحاق مزدوج
select count(*) = 0 as ok, 'مشاركون بأكثر من إلحاق قائم=' || count(*) as detail
  from (select participant_id from leaders.enrollments where status <> 'withdrawn' group by 1 having count(*) > 1) x;
