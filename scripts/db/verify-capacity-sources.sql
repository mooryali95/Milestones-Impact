-- قراءة فقط: مصادر «السعة» لكل جهة ودفعتها، لتوحيدها (بلاغ المالك 2026-12-12: رُفعت سعة سفراء وظهرت 50). لا يكتب شيئًا.
-- مصدران مستقلان اليوم: organizations.seats (مقاعد الرعاية التي يعتمدها راعي الجهة) وcohorts.capacity (سعة الدفعة التي يحترمها الإلحاق الآلي).

-- 1) لكل جهة (معرّفها المختصر) لها دفعة جارية أو مفتوحة: مقاعد الجهة، وسعة كل دفعة، والمسجلون فيها، ومقاعد الرعاية المستعملة
select true as ok, coalesce(string_agg(
         'جهة ' || left(o.id::text, 8) || ': مقاعد الجهة=' || coalesce(o.seats::text, 'بلا حد')
         || ' · مقاعد رعاية مستعملة=' || (select count(*) from leaders.entitlements e where e.organization_id = o.id and e.source = 'sponsor' and e.revoked_at is null)
         || ' · دفعة ' || left(c.id::text, 8) || ' ' || c.status || ' سعتها=' || coalesce(c.capacity::text, 'بلا حد')
         || ' مسجلون=' || (select count(*) from leaders.enrollments n where n.cohort_id = c.id and n.status <> 'withdrawn')
         || ' · عُدّلت ' || to_char(c.updated_at, 'MM-DD HH24:MI'),
       ' | ' order by o.id, c.id), 'لا شيء') as detail
  from leaders.organizations o join leaders.cohorts c on c.organization_id = o.id
 where c.status in ('open', 'running') and coalesce(c.is_default, false) = false;

-- 2) آخر تعديلات السعة والمقاعد في السجل (ماذا ومتى): الفعل ورقما المقاعد والسعة قبل وبعد، بلا نص السجل ولا فاعله
select true as ok, coalesce(string_agg(to_char(created_at, 'MM-DD HH24:MI') || ' ' || action || ' ' || coalesce(entity, '')
           || ' · المقاعد ' || coalesce(before->>'seats', '-') || '→' || coalesce(after->>'seats', '-') || ' · السعة ' || coalesce(before->>'capacity', '-') || '→' || coalesce(after->>'capacity', '-'), ' | ' order by created_at desc), 'لا سجل') as detail
  from (select * from leaders.audit_log
         where (action ilike '%seat%' or action ilike '%capacity%' or action ilike 'cohort.%' or action ilike 'org.%')
           and created_at > now() - interval '30 days'
         order by created_at desc limit 15) a;

-- 3) أرقام صفحة الجهة لكل جهة بمصدرها وتعريفها (بلاغ المالك 2026-12-12: «52 من 60» و«سجّل 51 من 51» و«51 مسجلًا: 51 بمقعد»
--    و«43 اعتُمد مساره» والإجمالي «55 من 110» و«56 مشاركين»). holders هو leaders.org_seat_holders بحرفه، فيصح قبل الترحيل وبعده.
--    مقاعد=org_seats_used (بطاقة الجهة ورأسها والإجمالي ولوحة المنسق والإلحاق) · صفوف_إعفاء=صفوف entitlements الحية (بندان لكل شخص)
--    · أشخاص_بإعفاء=مميزون بإعفاء حي (العدّ السابق للمقاعد) · ملحقون=إلحاق غير منسحب في دفعة للجهة غير مغلقة
--    · منتسبون=مشاركو الجهة الظاهرون (orgVisible: لا عرض ولا اختبار ولا مدموج)، وهم «سجّل» في القمع و«مسجلًا» في سطر السجل
--    · اعتُمد=منتسبون حالتهم placed أو enrolled أو completed (مرحلة القمع) · يشغل_ولا_ينتسب وينتسب_ولا_يشغل يفسّران الفرق بين المقاعد والمنتسبين
--    · اختبار_بإعفاء=حسابات اختبار لها إعفاء حي (كانت تُعدّ في العدّ السابق وحده)
with holders as (
  select distinct x.org, x.pid from (
    select e.organization_id as org, e.participant_id as pid from leaders.entitlements e
     where e.source = 'sponsor' and e.revoked_at is null and e.organization_id is not null
    union
    select c.organization_id, n.participant_id from leaders.enrollments n join leaders.cohorts c on c.id = n.cohort_id
     where c.organization_id is not null and not c.is_default and c.status <> 'closed' and n.status <> 'withdrawn'
  ) x join leaders.participants pa on pa.id = x.pid
  where not pa.is_demo and not pa.is_test and pa.merged_into is null),
members as (
  select pa.organization_id as org, pa.id as pid, pa.status from leaders.participants pa
   where pa.organization_id is not null and not pa.is_demo and not pa.is_test and pa.merged_into is null),
per as (
  select left(o.id::text, 8) as org, o.seats,
         (select count(*) from holders h where h.org = o.id) as used,
         (select count(*) from leaders.entitlements e where e.organization_id = o.id and e.source = 'sponsor' and e.revoked_at is null) as ent_rows,
         (select count(distinct e.participant_id) from leaders.entitlements e where e.organization_id = o.id and e.source = 'sponsor' and e.revoked_at is null) as ent_people,
         (select count(distinct n.participant_id) from leaders.enrollments n join leaders.cohorts c on c.id = n.cohort_id
           where c.organization_id = o.id and not c.is_default and c.status <> 'closed' and n.status <> 'withdrawn') as enrolled,
         (select count(*) from members m where m.org = o.id) as mem,
         (select count(*) from members m where m.org = o.id and m.status in ('placed', 'enrolled', 'completed')) as approved,
         (select count(*) from holders h where h.org = o.id and not exists (select 1 from members m where m.org = o.id and m.pid = h.pid)) as hold_not_member,
         (select count(*) from members m where m.org = o.id and not exists (select 1 from holders h where h.org = o.id and h.pid = m.pid)) as member_not_hold,
         (select count(distinct e.participant_id) from leaders.entitlements e join leaders.participants pa on pa.id = e.participant_id
           where e.organization_id = o.id and e.source = 'sponsor' and e.revoked_at is null and pa.is_test) as test_ent
    from leaders.organizations o)
select true as ok, coalesce(string_agg(
         org || ': مقاعد=' || used || ' من ' || coalesce(seats::text, 'بلا حد') || ' · صفوف_إعفاء=' || ent_rows || ' · أشخاص_بإعفاء=' || ent_people
         || ' · ملحقون=' || enrolled || ' · منتسبون=' || mem || ' · اعتُمد=' || approved
         || ' · يشغل_ولا_ينتسب=' || hold_not_member || ' · ينتسب_ولا_يشغل=' || member_not_hold || ' · اختبار_بإعفاء=' || test_ent,
         ' | ' order by org), 'لا جهات')
       || ' || الإجمالي: مقاعد=' || coalesce((select sum(used) from per where seats is not null), 0) || ' من ' || coalesce((select sum(seats) from per), 0)
       || ' · منتسبون=' || (select count(*) from members)
       || ' · بلا جهة=' || (select count(*) from leaders.participants pa where pa.organization_id is null and not pa.is_demo and not pa.is_test and pa.merged_into is null) as detail
  from per;
