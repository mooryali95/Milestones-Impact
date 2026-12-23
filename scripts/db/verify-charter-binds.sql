-- تقييم سفراء T2 (2026-11-30): حقول «المشروع» و«البرنامج» المربوطة ببطاقة المبادرة ظهرت «—» لمشارك قدّم بطاقته باسم.
-- قراءة فقط: هل في إجابات من قدّم البطاقة title (مصدر الاسم الوحيد، initiativeOf في capstone.js)؟ أعداد ومعرّفات وأسماء حقول
-- البطاقة وحدها، بلا أي قيمة كتبها المشارك.

-- 1) من قدّم البطاقة بلا اسم للمبادرة: العدد من كم، ومعرّفاتهم المختصرة. ok = لا أحد
select count(*) filter (where nullif(btrim(s.answers->>'title'), '') is null) = 0 as ok,
       'بطاقات مقدَّمة=' || count(*) || ' · بلا اسم=' || count(*) filter (where nullif(btrim(s.answers->>'title'), '') is null)
       || coalesce(': ' || string_agg(left(s.participant_id::text, 8) || ' (' || s.status || ')', '، ' order by s.updated_at desc)
                     filter (where nullif(btrim(s.answers->>'title'), '') is null), '') as detail
  from leaders.model_submissions s
  join leaders.learning_models m on m.id = s.model_id and m.key = 'initiative-charter'
 where s.status in ('submitted', 'reviewed', 'returned');

-- 2) حقول البطاقة المعرّفة وكم مجيبًا لكل منها في البطاقات بلا اسم، فيُعرف إن حُفظ الاسم تحت مفتاح آخر، وعدد المفاتيح خارج التعريف
with bad as (
  select s.answers from leaders.model_submissions s join leaders.learning_models m on m.id = s.model_id and m.key = 'initiative-charter'
   where s.status in ('submitted', 'reviewed', 'returned') and nullif(btrim(s.answers->>'title'), '') is null),
f as (
  select x->>'key' as k from leaders.learning_models m, jsonb_array_elements(m.fields) x where m.key = 'initiative-charter')
select true as ok,
       coalesce((select string_agg(f.k || '=' || (select count(*) from bad where nullif(btrim(bad.answers->>f.k), '') is not null), '، ' order by f.k)
                   from f where exists (select 1 from bad where nullif(btrim(bad.answers->>f.k), '') is not null)), 'لا بطاقة بلا اسم')
       || ' · مفاتيح خارج التعريف=' || (select count(*) from bad, jsonb_object_keys(bad.answers) k where k not in (select f.k from f)) as detail;
