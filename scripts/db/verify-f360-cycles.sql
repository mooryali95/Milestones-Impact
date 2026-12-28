-- قراءة فقط: دورات تقييم 360 القائمة، وقياسات بعدية بقي فيها تقدير «قبل» لعبارة أُجيبت «لا ينطبق». أعداد وحدها بلا معرّفات.
-- 1) دورات 360 بحالتها، وكم منها سبق تثبيت القواعد (ترحيل 20261226100000): هذه وحدها تُحسب بإعدادات اليوم في كل فتح
select true as ok,
  'دورات=' || count(*) || ' · بلا قواعد=' || count(*) filter (where rules is null)
  || ' · منها مغلقة أو مُسلَّمة=' || count(*) filter (where rules is null and status in ('closed', 'released'))
  || ' · تقارير محفوظة=' || count(*) filter (where report is not null) as detail
from leaders.feedback_cycles;
-- 2) قياسات بعدية مُرسَلة فيها تقدير «قبل» يتيم، ومنها لمشاركي الجهات، وعدد العبارات
select true as ok,
  'قياسات=' || count(distinct a.id) || ' · لمشاركي الجهات=' || count(distinct a.id) filter (where p.organization_id is not null) || ' · عبارات=' || count(*) as detail
from leaders.assessment_answers x
join leaders.assessments a on a.id = x.assessment_id
join leaders.questions q on q.id = x.question_id
join leaders.participants p on p.id = a.participant_id
where a.status = 'submitted' and q.retro and x.score < 0 and x.value->>'before' is not null and not coalesce(p.is_demo, false);
