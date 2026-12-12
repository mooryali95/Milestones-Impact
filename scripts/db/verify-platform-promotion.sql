-- الترقية من المنصة العامة إلى دفعة الجهة (ترحيل 20261212160000_leaders_platform_promotion): معاينة المعالجة لمرة واحدة قبل التطبيق
-- وفحصها بعده. قراءة فقط: لا يكتب شيئًا. يُشغَّل بسير migrate.yml في الوضع verify.
-- كل فحص يرجع صفًا واحدًا (ok، detail) كما يقرؤه scripts/db/apply-migration.mjs --verify.
-- المرشح هنا هو مرشح الترحيل (pg_temp.candidates) بحرفه واستثناءاته، والحكم حكم promote_from_platform، فالفحص 2 صحيح بعد تشغيل سليم.
-- is_intake يُقرأ من to_jsonb(c) فلا يُفشل غيابُه الاستعلام.
-- المتسع بالمقعد الواحد (قرار المالك 2026-12-12): مقاعد الجهة لا سعة الدفعة. holders هنا هو leaders.org_seat_holders بحرفه مكتوبًا
-- بلا الدالة، فيصح الفحص قبل الترحيل وبعده: من له إعفاء راعٍ حي من الجهة أو إلحاق غير منسحب في دفعة لها غير مغلقة، بلا تجريبي
-- ولا اختبار ولا مدموج. ويُقبل من يشغل مقعدًا سلفًا، أو حين المشغول أقل من المقاعد، أو بلا حد.

-- 1) الترحيل: هل دالته وعموده موجودان (معلومة)
select true as ok,
       'promote_from_platform=' || exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'leaders' and p.proname = 'promote_from_platform')
       || ' · from_cohort_id=' || exists (select 1 from information_schema.columns where table_schema = 'leaders' and table_name = 'cohort_placements' and column_name = 'from_cohort_id')
       || ' · 20261212160000=' || exists (select 1 from leaders.schema_migrations where name = '20261212160000_leaders_platform_promotion') as detail;

-- 2) العدد: المرشحون ومن سيُنقل ومن يبقى بسببه، والمستثنون بأسبابهم. ok = لا أحد سيُنقل (صحيح بعد الترحيل)
with pool as (
  -- في المنصة العامة بجهة، غير تجريبي ولا موقوف ولا منسحب، وجهته لها دفعة مفتوحة أو جارية غير المنصة: من يمكن أن يرشَّح
  select pa.id, pa.full_name, pa.organization_id, pa.is_test, e.status as enr_status, c.program_id as platform_program,
         md5(regexp_replace(coalesce(pa.full_name, ''), '^[\s ]+|[\s ]+$', '', 'g')) in ('fabd495fc8a7654531ea1b20e4260a4a', '95f8958a8fbcda02de1a8a5cf8f4f3a9', '34bba4869d4a4a9b23ca3d3b021ffa9b', '406c5913519e5427b9a6717e29cf2f12', 'a3b0d8be3bc69a1c348a6f2ec974a3eb') as named_test
    from leaders.participants pa
    join leaders.enrollments e on e.participant_id = pa.id and e.status <> 'withdrawn'
    join leaders.cohorts c on c.id = e.cohort_id and c.is_default
   where not pa.is_demo and pa.status not in ('suspended', 'withdrawn') and pa.organization_id is not null
     and exists (select 1 from leaders.cohorts t where t.organization_id = pa.organization_id and not t.is_default and t.status in ('open', 'running'))),
flagged as (
  select k.*,
         coalesce((select l.source = 'manual' and coalesce(l.actor, '') not like 'migration:%' from leaders.cohort_placements l
                    where l.participant_id = k.id order by l.created_at desc, l.id desc limit 1), false) as admin_placed,
         -- قرار الإدارة في رعاية الجهة (sponsorDecision في entitlements.ts، وpg_temp.sponsor_decided في الترحيل بحرفه)
         case when d.created_at is not null and d.aorg is distinct from k.organization_id::text then 'cancelled'
              when exists (select 1 from leaders.entitlements x where x.participant_id = k.id and x.organization_id = k.organization_id and x.source = 'sponsor'
                            and x.revoked_at is not null and x.revoked_by is distinct from 'seat-return' and x.revoked_at > coalesce(d.created_at, s0.since0)) then 'cancelled'
              when exists (select 1 from leaders.sponsor_requests q where q.participant_id = k.id and q.organization_id = k.organization_id and q.status = 'rejected'
                            and q.kind in ('seats', 'contract') and coalesce(q.decided_at, q.created_at) > coalesce(d.created_at, s0.since0)) then 'rejected' end as decided
    from pool k
    cross join lateral (select coalesce(max(x.created_at), '-infinity'::timestamptz) as since0 from leaders.entitlements x
                         where x.participant_id = k.id and x.organization_id = k.organization_id and x.source = 'sponsor') s0
    left join lateral (select a.after->>'org' as aorg, a.created_at from leaders.audit_log a
                        where a.entity = 'participants' and a.entity_id = k.id::text and a.action in ('participant.org', 'sponsor.approve') and a.created_at > s0.since0
                          and (a.after->>'org' = k.organization_id::text or a.before->>'org' = k.organization_id::text)
                        order by a.created_at desc limit 1) d on true),
cand as (
  -- المرشح نفسه في الترحيل (pg_temp.candidates)
  select f.* from flagged f
   where f.enr_status in ('active', 'nominated', 'accepted') and not f.is_test and not f.named_test and not f.admin_placed and f.decided is null),
holders as (
  -- leaders.org_seat_holders بحرفه
  select distinct x.org, x.pid from (
    select e.organization_id as org, e.participant_id as pid from leaders.entitlements e
     where e.source = 'sponsor' and e.revoked_at is null and e.organization_id is not null
    union
    select c.organization_id, n.participant_id from leaders.enrollments n join leaders.cohorts c on c.id = n.cohort_id
     where c.organization_id is not null and not c.is_default and c.status <> 'closed' and n.status <> 'withdrawn'
  ) x join leaders.participants pa on pa.id = x.pid
  where not pa.is_demo and not pa.is_test and pa.merged_into is null),
judged as (
  -- الدفعة الهدف كما في org_target_cohort: أحدث مفتوحة أو جارية غير الاستقبال، وإلا الاستقبال بأي حال
  select k.id, k.full_name, t.id as target_id, t.name as target_name, t.status, o.seats,
         (select count(*) from leaders.enrollments e where e.cohort_id = t.id and e.status <> 'withdrawn') as members,
         (select count(*) from holders h where h.org = k.organization_id) as used,
         exists (select 1 from holders h where h.org = k.organization_id and h.pid = k.id) as holds,
         t.program_id is distinct from k.platform_program
           and (exists (select 1 from leaders.participant_requirements r where r.participant_id = k.id)
                or exists (select 1 from leaders.capstones x where x.participant_id = k.id)) as program_differs
    from cand k
    left join leaders.cohorts t on t.id = coalesce(
           (select t2.id from leaders.cohorts t2 where t2.organization_id = k.organization_id and not t2.is_default
              and not coalesce((to_jsonb(t2)->>'is_intake')::boolean, false) and t2.status in ('open', 'running')
            order by coalesce(t2.starts_on::timestamptz, t2.created_at) desc limit 1),
           (select t2.id from leaders.cohorts t2 where t2.organization_id = k.organization_id and coalesce((to_jsonb(t2)->>'is_intake')::boolean, false) limit 1))
    left join leaders.organizations o on o.id = k.organization_id),
verdict as (
  select j.*, case when target_id is null then 'no_intake' when status = 'closed' then 'closed'
                   when seats is not null and not holds and used >= seats then 'full' when program_differs then 'program_differs' end as why
    from judged j)
select count(*) filter (where why is null) = 0 as ok,
       'مرشحون=' || count(*) || ' · سيُنقلون (حد أعلى قبل السعة الكلية)=' || count(*) filter (where why is null)
       || ' · دفعتهم ممتلئة=' || count(*) filter (where why = 'full') || ' · مغلقة=' || count(*) filter (where why = 'closed')
       || ' · برنامج مختلف=' || count(*) filter (where why = 'program_differs') || ' · بلا دفعة=' || count(*) filter (where why = 'no_intake')
       || ' · مستثنون: اختبار=' || (select count(*) from flagged where is_test or named_test)
       || ' · إلحاق مكتمل=' || (select count(*) from flagged where enr_status not in ('active', 'nominated', 'accepted'))
       || ' · وضعته الإدارة=' || (select count(*) from flagged where admin_placed)
       || ' · قرار رعاية=' || (select count(*) from flagged where decided is not null) as detail
  from verdict;

-- 3) المعاينة: كل مرشح ودفعته الهدف ومتسعها، أو سبب بقائه
with pool as (
  -- في المنصة العامة بجهة، غير تجريبي ولا موقوف ولا منسحب، وجهته لها دفعة مفتوحة أو جارية غير المنصة: من يمكن أن يرشَّح
  select pa.id, pa.full_name, pa.organization_id, pa.is_test, e.status as enr_status, c.program_id as platform_program,
         md5(regexp_replace(coalesce(pa.full_name, ''), '^[\s ]+|[\s ]+$', '', 'g')) in ('fabd495fc8a7654531ea1b20e4260a4a', '95f8958a8fbcda02de1a8a5cf8f4f3a9', '34bba4869d4a4a9b23ca3d3b021ffa9b', '406c5913519e5427b9a6717e29cf2f12', 'a3b0d8be3bc69a1c348a6f2ec974a3eb') as named_test
    from leaders.participants pa
    join leaders.enrollments e on e.participant_id = pa.id and e.status <> 'withdrawn'
    join leaders.cohorts c on c.id = e.cohort_id and c.is_default
   where not pa.is_demo and pa.status not in ('suspended', 'withdrawn') and pa.organization_id is not null
     and exists (select 1 from leaders.cohorts t where t.organization_id = pa.organization_id and not t.is_default and t.status in ('open', 'running'))),
flagged as (
  select k.*,
         coalesce((select l.source = 'manual' and coalesce(l.actor, '') not like 'migration:%' from leaders.cohort_placements l
                    where l.participant_id = k.id order by l.created_at desc, l.id desc limit 1), false) as admin_placed,
         -- قرار الإدارة في رعاية الجهة (sponsorDecision في entitlements.ts، وpg_temp.sponsor_decided في الترحيل بحرفه)
         case when d.created_at is not null and d.aorg is distinct from k.organization_id::text then 'cancelled'
              when exists (select 1 from leaders.entitlements x where x.participant_id = k.id and x.organization_id = k.organization_id and x.source = 'sponsor'
                            and x.revoked_at is not null and x.revoked_by is distinct from 'seat-return' and x.revoked_at > coalesce(d.created_at, s0.since0)) then 'cancelled'
              when exists (select 1 from leaders.sponsor_requests q where q.participant_id = k.id and q.organization_id = k.organization_id and q.status = 'rejected'
                            and q.kind in ('seats', 'contract') and coalesce(q.decided_at, q.created_at) > coalesce(d.created_at, s0.since0)) then 'rejected' end as decided
    from pool k
    cross join lateral (select coalesce(max(x.created_at), '-infinity'::timestamptz) as since0 from leaders.entitlements x
                         where x.participant_id = k.id and x.organization_id = k.organization_id and x.source = 'sponsor') s0
    left join lateral (select a.after->>'org' as aorg, a.created_at from leaders.audit_log a
                        where a.entity = 'participants' and a.entity_id = k.id::text and a.action in ('participant.org', 'sponsor.approve') and a.created_at > s0.since0
                          and (a.after->>'org' = k.organization_id::text or a.before->>'org' = k.organization_id::text)
                        order by a.created_at desc limit 1) d on true),
cand as (
  -- المرشح نفسه في الترحيل (pg_temp.candidates)
  select f.* from flagged f
   where f.enr_status in ('active', 'nominated', 'accepted') and not f.is_test and not f.named_test and not f.admin_placed and f.decided is null),
holders as (
  -- leaders.org_seat_holders بحرفه
  select distinct x.org, x.pid from (
    select e.organization_id as org, e.participant_id as pid from leaders.entitlements e
     where e.source = 'sponsor' and e.revoked_at is null and e.organization_id is not null
    union
    select c.organization_id, n.participant_id from leaders.enrollments n join leaders.cohorts c on c.id = n.cohort_id
     where c.organization_id is not null and not c.is_default and c.status <> 'closed' and n.status <> 'withdrawn'
  ) x join leaders.participants pa on pa.id = x.pid
  where not pa.is_demo and not pa.is_test and pa.merged_into is null),
judged as (
  -- الدفعة الهدف كما في org_target_cohort: أحدث مفتوحة أو جارية غير الاستقبال، وإلا الاستقبال بأي حال
  select k.id, k.full_name, t.id as target_id, t.name as target_name, t.status, o.seats,
         (select count(*) from leaders.enrollments e where e.cohort_id = t.id and e.status <> 'withdrawn') as members,
         (select count(*) from holders h where h.org = k.organization_id) as used,
         exists (select 1 from holders h where h.org = k.organization_id and h.pid = k.id) as holds,
         t.program_id is distinct from k.platform_program
           and (exists (select 1 from leaders.participant_requirements r where r.participant_id = k.id)
                or exists (select 1 from leaders.capstones x where x.participant_id = k.id)) as program_differs
    from cand k
    left join leaders.cohorts t on t.id = coalesce(
           (select t2.id from leaders.cohorts t2 where t2.organization_id = k.organization_id and not t2.is_default
              and not coalesce((to_jsonb(t2)->>'is_intake')::boolean, false) and t2.status in ('open', 'running')
            order by coalesce(t2.starts_on::timestamptz, t2.created_at) desc limit 1),
           (select t2.id from leaders.cohorts t2 where t2.organization_id = k.organization_id and coalesce((to_jsonb(t2)->>'is_intake')::boolean, false) limit 1))
    left join leaders.organizations o on o.id = k.organization_id),
verdict as (
  select j.*, case when target_id is null then 'no_intake' when status = 'closed' then 'closed'
                   when seats is not null and not holds and used >= seats then 'full' when program_differs then 'program_differs' end as why
    from judged j)
select true as ok, coalesce(string_agg(
         coalesce(full_name, '') || ' → ' || coalesce(target_name || ' (مسجلون ' || members || ' · مقاعد الجهة ' || used || '/' || coalesce(seats::text, '∞')
           || case when holds then ' · يشغل مقعدًا' else '' end || ')', 'لا دفعة')
         || case why when 'full' then ' · يبقى: مقاعد الجهة ممتلئة' when 'closed' then ' · يبقى: مغلقة' when 'program_differs' then ' · يبقى: برنامج مختلف' when 'no_intake' then ' · يبقى' else '' end,
         ' · ' order by full_name), 'لا مرشحين') as detail
  from verdict;

-- 4) بعد الترحيل: لا إلحاق مزدوج
select count(*) = 0 as ok, 'مشاركون بأكثر من إلحاق قائم=' || count(*) as detail
  from (select participant_id from leaders.enrollments where status <> 'withdrawn' group by 1 having count(*) > 1) x;
