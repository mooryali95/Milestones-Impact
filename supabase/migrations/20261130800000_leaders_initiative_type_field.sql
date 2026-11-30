-- deploy-gate: tolerant محتوى نماذج فقط. حقل اختياري جديد في البطاقة وخاصية only_beginner لا تقرؤها الدوال الأقدم فتعرضه للمستويات كلها اختياريًا، ولا يتغير به مطلوب ولا جاهزية
-- ════════════════════════════════════════════════════════════════
-- نوع المبادرة، المرحلة 6.1 (تصور م6، الخيار أ، اعتمده المالك 2026-11-30)
-- ════════════════════════════════════════════════════════════════
-- حقل اختيار اختياري «ما نوع مبادرتك؟» في بطاقة المبادرة بعد «أين تُنفَّذ مبادرتك؟»، للتأسيسي أولًا (only_beginner).
-- النوع يغيّر الأمثلة وحدها (examples_by_type على حقول الكتيب)، ولا يغيّر إلزامًا ولا فحصًا ولا درجة.
-- «أخرى» يرجع صاحبها إلى الأمثلة العامة. لا جدول ولا عمود: الإجابة بين إجابات البطاقة نفسها.
-- إضافة وحدها، لا تقع إلا إن غاب الحقل، فلا يُمس ما حرّرته الإدارة. آمن لإعادة التشغيل، ولا بيانات تُنقل ولا تُحذف.
-- restore: update leaders.learning_models m set fields = b.b::jsonb from leaders.backup_20261130_initiative_type b where m.key = b.ref
create table if not exists leaders.backup_20261130_initiative_type as
  select key ref, fields::text b from leaders.learning_models where key = 'initiative-charter';
alter table leaders.backup_20261130_initiative_type enable row level security;
revoke all on leaders.backup_20261130_initiative_type from anon, authenticated;

create or replace function pg_temp.add_after(mkey text, after_key text, field jsonb)
returns void language sql as $f$
  update leaders.learning_models m
     set fields = (select jsonb_agg(x.f order by x.ord) from (
                     select f, ord * 10 ord from jsonb_array_elements(m.fields) with ordinality as e(f, ord)
                     union all
                     select field, coalesce((select ord * 10 + 5 from jsonb_array_elements(m.fields) with ordinality as e2(f2, ord) where f2->>'key' = after_key), 100000)) x)
   where m.key = mkey and not m.fields @> jsonb_build_array(jsonb_build_object('key', field->>'key'));
$f$;

select pg_temp.add_after('initiative-charter', 'context', $j${"key": "initiative_type", "label": "ما نوع مبادرتك؟", "type": "select", "options": ["مجتمعية أو تطوعية", "تحسين داخلي", "تحول رقمي", "أخرى"], "hint": "اختيارك يقرّب الأمثلة من مبادرتك، ولا يغيّر المطلوب منك", "required": false, "only_beginner": true}$j$::jsonb);

insert into leaders.schema_migrations (name) values ('20261130800000_leaders_initiative_type_field') on conflict do nothing;
