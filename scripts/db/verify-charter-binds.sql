-- تقييم سفراء T2 (2026-11-30): حقول «المشروع» و«البرنامج» المربوطة ببطاقة المبادرة ظهرت «—» لمشارك قدّم بطاقته باسم.
-- قراءة فقط. لكل مشارك قدّم البطاقة: هل في إجاباتها title (مصدر الاسم الوحيد، initiativeOf في capstone.js)؟
-- ومفاتيح إجاباتها، فيُعرف إن حُفظ الاسم تحت مفتاح آخر. بلا أي بيانات شخصية غير المعرّف.
select s.participant_id, s.status, s.updated_at,
       nullif(btrim(s.answers->>'title'), '') is not null as has_title,
       (select array_agg(k order by k) from jsonb_object_keys(s.answers) k) as answer_keys
  from leaders.model_submissions s
  join leaders.learning_models m on m.id = s.model_id and m.key = 'initiative-charter'
 where s.status in ('submitted', 'reviewed', 'returned')
 order by has_title, s.updated_at desc
 limit 50;
