-- قراءة فقط: أعداد سجل المتعلم قبل المرحلة 3ب (التسجيل سجلٌّ يُختم). أعداد وحدها بلا أسماء ولا معرّفات، فالناتج في سجل عام.
-- 1) الإلحاقات بحالاتها، ومن له أكثر من إلحاق، ومن له إلحاقان على البرنامج نفسه وعلى برنامجين
with e as (select e.*, c.program_id from leaders.enrollments e join leaders.cohorts c on c.id = e.cohort_id join leaders.participants p on p.id = e.participant_id where not p.is_demo and not p.is_test),
     per as (select participant_id, count(*) n, count(distinct program_id) programs from e group by 1)
select true as ok, 'حالات: ' || coalesce((select string_agg(status || '=' || n, '، ' order by status) from (select status, count(*) n from e group by 1) s), 'لا شيء')
  || ' · لهم أكثر من إلحاق=' || (select count(*) from per where n > 1) || ' · على البرنامج نفسه=' || (select count(*) from per where n > programs)
  || ' · على برنامجين فأكثر=' || (select count(*) from per where programs > 1) as detail;
-- 2) من اعتُمد ختاميه: كم منهم كُتب إلحاقه في ذلك البرنامج «منسحب» بعد انتقاله
select true as ok, 'ختامي معتمد=' || count(*) || ' · إلحاقه فيه «منسحب» وحده=' || count(*) filter (where exists (select 1 from leaders.enrollments e join leaders.cohorts c on c.id = e.cohort_id
    where e.participant_id = f.participant_id and c.program_id = f.program_id) and not exists (select 1 from leaders.enrollments e join leaders.cohorts c on c.id = e.cohort_id
    where e.participant_id = f.participant_id and c.program_id = f.program_id and e.status <> 'withdrawn')) as detail
  from leaders.final_evaluations f join leaders.participants p on p.id = f.participant_id where f.status = 'approved' and not p.is_demo and not p.is_test;
-- 3) أرشيف المبادرات: بسببه، وما توقفت أرشفته في منتصفها (سجل التقييمات المؤرشف ما زال قائمًا)، وما فيه رأي ثانٍ بلا طلبه في الأرشيف
with r as (select r.* from leaders.capstone_resets r join leaders.participants p on p.id = r.participant_id where not p.is_demo and not p.is_test),
     half as (select distinct r.id from r cross join lateral jsonb_array_elements(coalesce(r.archived->'capstone_assessments', '[]'::jsonb)) x join leaders.capstone_assessments a on a.id = (x->>'id')::uuid)
select (select count(*) from half) = 0 as ok, 'انتقال=' || count(*) filter (where archived->'context'->>'reason' = 'new_program') || ' · تصفير=' || count(*) filter (where archived->'context'->>'reason' is distinct from 'new_program')
  || ' · توقفت في منتصفها=' || (select count(*) from half)
  || ' · فيها رأي ثانٍ بلا طلبه=' || count(*) filter (where archived->'capstone_assessments' @> '[{"kind":"second"}]' and not archived ? 'capstone_second_opinions') as detail from r;
-- 4) المعرَّضون للتوقف نفسه اليوم: لمبادرتهم القائمة صف لجنة تحكيم، ومنهم من اعتُمد ختاميه
select true as ok, 'لهم صف لجنة=' || count(distinct a.participant_id) || ' · منهم بختامي معتمد=' || count(distinct a.participant_id) filter (where exists (select 1 from leaders.final_evaluations f where f.participant_id = a.participant_id and f.status = 'approved')) as detail
  from leaders.capstone_assessments a join leaders.participants p on p.id = a.participant_id where a.kind = 'panel' and not p.is_demo and not p.is_test;
-- 5) قياس بعدي أُرسل قبل الإلحاق القائم (يُحسب اليوم في ختامي البرنامج الجاري)، ومن أكمل موجتي 360
select true as ok, 'بعدي أقدم من إلحاقه القائم=' || (select count(distinct a.participant_id) from leaders.assessments a join leaders.instruments i on i.id = a.instrument_id and i.kind = 'post'
    join leaders.enrollments e on e.participant_id = a.participant_id and e.status <> 'withdrawn' join leaders.participants p on p.id = a.participant_id
    where a.status = 'submitted' and a.submitted_at < e.created_at and not p.is_demo and not p.is_test)
  || ' · بعدي مُرسل=' || (select count(distinct a.participant_id) from leaders.assessments a join leaders.instruments i on i.id = a.instrument_id and i.kind = 'post' where a.status = 'submitted')
  || ' · أكملوا موجتي 360=' || (select count(*) from (select participant_id from leaders.feedback_cycles where status <> 'cancelled' group by 1 having count(distinct wave) = 2) w) as detail;
-- 6) مستوى تغيّر بعد اعتماد الختامي، فما كان عليه عند الإتمام ليس إلا في لقطته
select true as ok, 'مشاركون=' || count(distinct pl.participant_id) as detail from leaders.placements pl join leaders.final_evaluations f on f.participant_id = pl.participant_id
  join leaders.participants p on p.id = pl.participant_id where f.status = 'approved' and pl.decided_at > f.decided_at and not p.is_demo and not p.is_test;
-- 7) ختم التسجيل (20270102100000): المختوم بأسبابه، وما يجب أن يكون صفرًا: خارج بلا سبب، ومعتمد الختامي بلا خلاصة
with e as (select n.*, leaders.enrollment_summary(n.participant_id, n.cohort_id) as s from leaders.enrollments n)
select count(*) filter (where (status = 'withdrawn' and closed_reason is null) or (s is not null and summary is null)) = 0 as ok,
  'أنهى=' || count(*) filter (where closed_reason = 'completed') || ' · انتقل=' || count(*) filter (where closed_reason = 'transferred')
  || ' · انسحب=' || count(*) filter (where closed_reason = 'withdrawn')
  || ' · خارج بلا سبب=' || count(*) filter (where status = 'withdrawn' and closed_reason is null)
  || ' · معتمد الختامي بلا خلاصة=' || count(*) filter (where s is not null and summary is null) as detail from e;
