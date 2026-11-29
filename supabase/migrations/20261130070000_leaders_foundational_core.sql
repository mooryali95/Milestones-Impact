-- deploy-gate: tolerant محتوى نماذج فقط. الخاصيات الجديدة (deepen_after وbind_beginner وbind_after وhide_beginner_after) لا تقرؤها الدوال الأقدم فتعرض الحقول كما كانت، والمستفيدون required: false مع required_after فيقرؤه الأقدم اختياريًا
-- ════════════════════════════════════════════════════════════════
-- نواة وثيقة المبادرة للتأسيسي (تصور الوثيقة الموحد 4.2، المرحلة م3، اعتمده المالك 2026-11-29)
-- ════════════════════════════════════════════════════════════════
-- ست فصول إجبارية للتأسيسي، والوقت المستهدف 120 دقيقة أو أقل (docMinutes، يختبره CI):
--   البطاقة (اسم، مشكلة برقم، مستفيدون وعددهم، حل، نتيجة ومتى)، المبرر وخيار عدم التدخل، الخطة بالمعالم،
--   الموارد والمبلغ المتاح، المخاطر (خطر أبرز واستجابته)، القياس والمنافع وسلسلة التغيير.
-- ما ليس نواة للتأسيسي يبقى ظاهرًا تحت «تعمّق إن شئت» غير مطلوب (deepen_after)، ولا يُحذف حقل ولا فصل.
-- لا انخفاض في جاهزية أحد ولا في حالة إرساله:
--   deepen_after وbind_after وrequired_after بوقت تطبيق الترحيل: لمن اعتُمد مساره بعده وحده (fieldsFor بـsince)،
--   ومن بدأ قبله يرى وثيقته كما كانت.
--   min_rows_beginner أقل: يخفف الإلزام وحده (الفصل يكتمل أسرع)، فلا ينقص اكتمال أحد.
--   المستفيدون وعددهم مطلوبون لمن اعتُمد بعد الترحيل بأي مستوى (قرار المالك: «تقدير أولي» مقبول)، اختياريون لمن قبله.
-- المتوسط والاحترافي: لا يتغير لهما حقل ولا إلزام إلا المستفيدين للجدد. مشغّل الحل يُخفى من بطاقة التأسيسي
-- (hide_beginner_after، للجديد وحده)، ومصدره فصل التغيير والاستدامة (handover)، وما كتبه فيه أحد يبقى ظاهرًا بقاعدة «لا فقد».
-- الهدف في سجل المعالم يُقرأ للتأسيسي الجديد من «الهدف الأكبر» في البطاقة (bind_beginner: objective).
-- لا دمج للجداول الزمنية (المعالم والجدول) في هذه النسخة: الجدول الزمني خارج النواة للتأسيسي وحده.
-- آمن لإعادة التشغيل: كل خاصية تُكتب مرة واحدة ولا يُعاد وقتها.

-- restore: update leaders.learning_models m set fields = b.b::jsonb from leaders.backup_20261130_foundational_core b where m.key = b.ref
create table if not exists leaders.backup_20261130_foundational_core as
  select key ref, fields::text b from leaders.learning_models
   where key in ('initiative-charter', 'options-analysis', 'milestone-register', 'schedule', 'cost-plan', 'raid',
                 'stakeholder-map', 'theory-of-change', 'evidence-plan', 'change-sustain');
alter table leaders.backup_20261130_foundational_core enable row level security;

-- خاصية على حقل واحد، مرة واحدة (لا تُكتب إن وُجدت الخاصية)
create or replace function pg_temp.fc_set(mkey text, fkey text, prop text, val jsonb)
returns void language sql as $f$
  update leaders.learning_models m
     set fields = (select jsonb_agg(case when f->>'key' = fkey then f || jsonb_build_object(prop, val) else f end order by ord)
                     from jsonb_array_elements(m.fields) with ordinality as e(f, ord))
   where m.key = mkey and exists (select 1 from jsonb_array_elements(m.fields) f where f->>'key' = fkey and not f ? prop);
$f$;
create or replace function pg_temp.fc_now() returns jsonb language sql as $f$
  select to_jsonb(to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'));
$f$;

-- ════════════ 1) خارج النواة للتأسيسي الجديد: «تعمّق إن شئت» ════════════
select pg_temp.fc_set(x.m, x.f, 'deepen_after', pg_temp.fc_now()) from (values
  ('initiative-charter', 'out_scope'), ('initiative-charter', 'deliverables'),
  ('options-analysis', 'evidence'),
  ('schedule', 'activities'),
  ('cost-plan', 'funding'),
  ('stakeholder-map', 'project'), ('stakeholder-map', 'stakeholders'),
  ('theory-of-change', 'impact'),
  ('evidence-plan', 'success_signal'),
  ('change-sustain', 'handover'), ('change-sustain', 'sustain')
) as x(m, f);

-- ════════════ 2) المستفيدون وعددهم: مطلوبون للجدد، بتقدير أولي ════════════
select pg_temp.fc_set('initiative-charter', 'beneficiaries', 'required_after', pg_temp.fc_now());
-- يُنقل من «تعمّق إن شئت» إلى بعد المشكلة مرة واحدة، والعنوان يبقى على أول حقل اختياري بعده
update leaders.learning_models m
   set fields = (
     select jsonb_agg(f order by o)
       from (select e.f, case when e.f->>'key' = 'beneficiaries'
                         then (select p.ord from jsonb_array_elements(m.fields) with ordinality as p(f, ord) where p.f->>'key' = 'problem') + 0.5
                         else e.ord end as o
               from jsonb_array_elements(m.fields) with ordinality as e(f, ord)) s
   )
 where m.key = 'initiative-charter'
   and m.fields @> '[{"key": "problem"}]'::jsonb
   and (select p.ord from jsonb_array_elements(m.fields) with ordinality as p(f, ord) where p.f->>'key' = 'beneficiaries')
     > (select p.ord from jsonb_array_elements(m.fields) with ordinality as p(f, ord) where p.f->>'key' = 'problem') + 1;
-- إن حمل المستفيدون عنوان المجموعة «تعمّق إن شئت» حُذف عنه وحده (لا يُنقل إلى غيره): لا يحدث في الإنتاج (20261128130000
-- لا يضع العنوان عليهم)، والشرط حارس فقط
update leaders.learning_models m
   set fields = (select jsonb_agg(case when f->>'key' = 'beneficiaries' then f - 'group' else f end order by ord)
                   from jsonb_array_elements(m.fields) with ordinality as e(f, ord))
 where m.key = 'initiative-charter' and m.fields @> '[{"key": "beneficiaries", "group": "تعمّق إن شئت"}]'::jsonb;

-- ════════════ 3) مشغّل الحل: يُخفى من بطاقة التأسيسي، ويبقى في الاستدامة ════════════
-- بوقت تطبيق الترحيل كبقية النواة: التأسيسي القائم يرى بطاقته كما كانت، والجديد لا يراه إلا إن كتب فيه («لا فقد»)
select pg_temp.fc_set('initiative-charter', 'operator', 'hide_beginner_after', pg_temp.fc_now());

-- ════════════ 4) الهدف يُقرأ من البطاقة للتأسيسي الجديد ════════════
select pg_temp.fc_set('milestone-register', 'goal', 'bind_after', pg_temp.fc_now());
select pg_temp.fc_set('milestone-register', 'goal', 'bind_beginner', '"objective"'::jsonb);

-- ════════════ 5) صفوف أقل للتأسيسي: ثلاثة معالم، وخطر أبرز واحد ════════════
update leaders.learning_models m
   set fields = (select jsonb_agg(case when f->>'key' = x.f and coalesce((f->>'min_rows_beginner')::int, 99) > x.n
                                  then f || jsonb_build_object('min_rows_beginner', x.n) else f end order by ord)
                   from jsonb_array_elements(m.fields) with ordinality as e(f, ord))
  from (values ('milestone-register', 'milestones', 3), ('raid', 'items', 1)) as x(m, f, n)
 where m.key = x.m;

insert into leaders.schema_migrations (name) values ('20261130070000_leaders_foundational_core') on conflict do nothing;
