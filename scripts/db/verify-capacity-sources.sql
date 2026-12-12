-- قراءة فقط: مصادر «السعة» لكل جهة ودفعتها، لتوحيدها (بلاغ المالك 2026-12-12: رُفعت سعة سفراء وظهرت 50). لا يكتب شيئًا.
-- مصدران مستقلان اليوم: organizations.seats (مقاعد الرعاية التي يعتمدها راعي الجهة) وcohorts.capacity (سعة الدفعة التي يحترمها الإلحاق الآلي).

-- 1) لكل جهة لها دفعة جارية أو مفتوحة: مقاعد الجهة، وسعة كل دفعة، والمسجلون فيها، ومقاعد الرعاية المستعملة
select true as ok, coalesce(string_agg(
         o.name || ': مقاعد الجهة=' || coalesce(o.seats::text, 'بلا حد')
         || ' · مقاعد رعاية مستعملة=' || (select count(*) from leaders.entitlements e where e.organization_id = o.id and e.source = 'sponsor' and e.revoked_at is null)
         || ' · دفعة «' || c.name || '» ' || c.status || ' سعتها=' || coalesce(c.capacity::text, 'بلا حد')
         || ' مسجلون=' || (select count(*) from leaders.enrollments n where n.cohort_id = c.id and n.status <> 'withdrawn')
         || ' · عُدّلت ' || to_char(c.updated_at, 'MM-DD HH24:MI'),
       ' | ' order by o.name, c.name), 'لا شيء') as detail
  from leaders.organizations o join leaders.cohorts c on c.organization_id = o.id
 where c.status in ('open', 'running') and coalesce(c.is_default, false) = false;

-- 2) آخر تعديلات السعة والمقاعد في السجل (من عدّل ماذا ومتى)
select true as ok, coalesce(string_agg(to_char(created_at, 'MM-DD HH24:MI') || ' ' || action || ' ' || coalesce(entity, '') || ' ' || left(coalesce(detail::text, ''), 120), ' | ' order by created_at desc), 'لا سجل') as detail
  from (select * from leaders.audit_log
         where (action ilike '%seat%' or action ilike '%capacity%' or action ilike '%cohort.update%' or action ilike '%cohort.save%' or action ilike '%org.update%' or action ilike '%org.save%')
           and created_at > now() - interval '30 days'
         order by created_at desc limit 15) a;
