-- ════════════════════════════════════════════════════════════════
-- اتفاق التعلم مع مديرك، المرحلة 1 (تصور L-13، اعتمده المالك 2026-12-03)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant محتوى نموذج وبند رحلة فقط: الدوال الأقدم تقرأ الحقلين المربوطين اختياريين نصًا كما كانا،
-- وتعرض موعد المراجعة نصًا، والبند يكتمل بالتسليم قبله وبعده، فلا يتغير مطلوب ولا جاهزية ولا نقاط مُنحت.
-- 1) اسم واحد للبطاقة وبند الرحلة: «اتفاق التعلم مع مديرك».
-- 2) المشروع والراعي يُقرآن من بطاقة المبادرة (bind)، فلا يُطلبان مرتين. الإجابات القديمة تبقى كما هي (keep) وتُعرض.
-- 3) موعد المراجعة تاريخ قادم (type date، future)، والمطلوب: السلوكان وما يقدمه المدير والموعد.
-- 4) المرجع المنهجي، و10 نقاط عند التسليم (و10 عند تأكيد المدير في المرحلة 2). ما مُنح قبلها لا يُمس (سجل النقاط).
-- كل تعديل مشروط بالنص أو الشكل الأصلي، فما حرّرته الإدارة لا يُمس. آمن لإعادة التشغيل.
-- restore: update leaders.learning_models m set title_ar = b.title_ar, summary_ar = b.summary_ar, when_ar = b.when_ar, steps_ar = b.steps_ar, source_ar = b.source_ar, points = b.points, fields = b.fields from leaders.backup_20261203_learning_agreement b where m.id = b.id; update leaders.stage_requirements r set title_ar = b.title_ar, help_ar = b.help_ar from leaders.backup_20261203_learning_agreement_req b where r.id = b.id; update leaders.program_versions v set data = b.data from leaders.backup_20261203_learning_agreement_versions b where v.id = b.version_id

create table if not exists leaders.backup_20261203_learning_agreement as
  select id, title_ar, summary_ar, when_ar, steps_ar, source_ar, points, fields from leaders.learning_models where key = 'learning-agreement';
alter table leaders.backup_20261203_learning_agreement enable row level security;
revoke all on leaders.backup_20261203_learning_agreement from anon, authenticated;
create table if not exists leaders.backup_20261203_learning_agreement_req as
  select id, title_ar, help_ar from leaders.stage_requirements where code = 'T-AGREE';
alter table leaders.backup_20261203_learning_agreement_req enable row level security;
revoke all on leaders.backup_20261203_learning_agreement_req from anon, authenticated;
create table if not exists leaders.backup_20261203_learning_agreement_versions (version_id uuid primary key, data jsonb not null);
alter table leaders.backup_20261203_learning_agreement_versions enable row level security;
revoke all on leaders.backup_20261203_learning_agreement_versions from anon, authenticated;

-- ════════════ النموذج ════════════
update leaders.learning_models set title_ar = 'اتفاق التعلم مع مديرك'
 where key = 'learning-agreement' and title_ar = 'اتفاق التعلم الثلاثي';
update leaders.learning_models
   set summary_ar = 'اتفاق قصير بينك وبين مديرك على سلوكين تطبقهما في عملك، وما يقدمه لك، وموعد تراجعان فيه ما تغير.'
 where key = 'learning-agreement' and summary_ar = 'اتفاق قصير بينك وبين مديرك وراعي مبادرتك على ما ستطبقه وما يقدمه كل منهم، قبل أن يبدأ التدريب.';
update leaders.learning_models set when_ar = 'في أول التدريب، أو الآن إن كان تدريبك قد بدأ.'
 where key = 'learning-agreement' and when_ar = 'في أول التدريب، بعد اعتماد مستواك.';
update leaders.learning_models
   set steps_ar = E'اجلس مع مديرك نصف ساعة\nاتفقا على سلوكين ستغيرهما في عملك\nحدد ما يقدمه لك مديرك\nحددا موعد مراجعة قادمًا'
 where key = 'learning-agreement'
   and steps_ar = E'اجلس مع مديرك نصف ساعة\nاتفقا على سلوكين ستغيرهما في عملك\nحدد ما يقدمه المدير والراعي لك\nحدد موعد مراجعة في منتصف الرحلة';
update leaders.learning_models set source_ar = 'Broad & Newstrom (1992)؛ Brinkerhoff؛ Kirkpatrick المستوى الثالث'
 where key = 'learning-agreement' and coalesce(source_ar, '') = '';
update leaders.learning_models set points = 10 where key = 'learning-agreement' and points = 20;

-- الحقول: كل حقل يُرقَّع بشكله الأصلي وحده (بلا bind، أو بنوعه النصي)، وما بعده كما هو
update leaders.learning_models m
   set fields = (select jsonb_agg(case
       when f->>'key' = 'project' and not f ? 'bind' then f || $j${"label": "مبادرتك", "required": false, "bind": "initiative", "keep": true}$j$::jsonb
       when f->>'key' = 'sponsor' and not f ? 'bind' then (f - 'help') || $j${"label": "راعي مبادرتك", "required": false, "bind": "sponsor", "keep": true}$j$::jsonb
       when f->>'key' = 'review' and f->>'type' = 'text' then f || $j${"type": "date", "future": true, "label": "موعد مراجعتك القادمة مع مديرك", "hint": "تاريخ بعد اليوم، أو أسبوع من رحلتك"}$j$::jsonb
       else f end order by ord)
     from jsonb_array_elements(m.fields) with ordinality as e(f, ord))
 where m.key = 'learning-agreement' and jsonb_typeof(m.fields) = 'array';

-- ════════════ بند الرحلة ════════════
update leaders.stage_requirements set title_ar = 'اتفاق التعلم مع مديرك'
 where code = 'T-AGREE' and title_ar in ('اتفاق التعلم: أنت ومديرك (وراعي مبادرتك إن وُجد)', 'اتفاق التعلم الثلاثي: أنت ومديرك وراعي مبادرتك');
update leaders.stage_requirements set help_ar = 'سلوكان تطبقهما في عملك، وما يقدمه لك مديرك، وموعد مراجعة قادم. يكتمل بتسليمه.'
 where code = 'T-AGREE' and help_ar in ('قبل اليوم الأول من التدريب.', 'من نموذج «اتفاق التعلم الثلاثي» في مكتبة النماذج، قبل اليوم الأول من التدريب.');

-- ونسخ البرامج المجمدة: اسم عرض ومساعدة وحدهما، بالشرط نفسه (كترحيل 20261116100000_leaders_t360_rename)
do $la$
declare
  n int;
begin
  if to_regclass('leaders.program_versions') is null then return; end if;
  drop table if exists pg_temp.la_hit;
  create temp table la_hit on commit drop as
    select v.id from leaders.program_versions v
     where jsonb_typeof(v.data->'requirements') = 'array' and exists (select 1 from jsonb_array_elements(v.data->'requirements') r
       where r->>'code' = 'T-AGREE' and (r->>'title_ar' in ('اتفاق التعلم: أنت ومديرك (وراعي مبادرتك إن وُجد)', 'اتفاق التعلم الثلاثي: أنت ومديرك وراعي مبادرتك')
         or r->>'help_ar' in ('قبل اليوم الأول من التدريب.', 'من نموذج «اتفاق التعلم الثلاثي» في مكتبة النماذج، قبل اليوم الأول من التدريب.')));
  insert into leaders.backup_20261203_learning_agreement_versions (version_id, data)
    select v.id, v.data from leaders.program_versions v join la_hit h on h.id = v.id on conflict do nothing;
  perform set_config('leaders.program_version_fix', 'on', true);
  update leaders.program_versions v set data = jsonb_set(v.data, '{requirements}', (
      select coalesce(jsonb_agg(case
        when r->>'code' = 'T-AGREE' then r
          || case when r->>'title_ar' in ('اتفاق التعلم: أنت ومديرك (وراعي مبادرتك إن وُجد)', 'اتفاق التعلم الثلاثي: أنت ومديرك وراعي مبادرتك')
               then jsonb_build_object('title_ar', 'اتفاق التعلم مع مديرك') else '{}'::jsonb end
          || case when r->>'help_ar' in ('قبل اليوم الأول من التدريب.', 'من نموذج «اتفاق التعلم الثلاثي» في مكتبة النماذج، قبل اليوم الأول من التدريب.')
               then jsonb_build_object('help_ar', 'سلوكان تطبقهما في عملك، وما يقدمه لك مديرك، وموعد مراجعة قادم. يكتمل بتسليمه.') else '{}'::jsonb end
        else r end order by o), '[]'::jsonb)
      from jsonb_array_elements(v.data->'requirements') with ordinality e(r, o)))
   where v.id in (select id from la_hit);
  select count(*) into n from la_hit;
  if n > 0 then raise notice 'learning agreement: program_versions %', n; end if;
end $la$;

insert into leaders.schema_migrations (name) values ('20261203120000_leaders_learning_agreement_manager') on conflict do nothing;
