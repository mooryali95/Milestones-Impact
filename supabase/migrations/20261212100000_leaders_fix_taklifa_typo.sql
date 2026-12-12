-- ════════════════════════════════════════════════════════════════
-- تصحيح الخطأ الإملائي «التتكلفة» إلى «التكلفة» في نصوص المحتوى الحي (قرار المالك 2026-12-11)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant محتوى فقط: استبدال نصي في صفوف قائمة، والدوال تقرأ النص كما هو قبل الترحيل وبعده.
-- جاء الخطأ من 20261129110000_leaders_track_cards (بند O-COST، ونموذج value-for-money، وحقل cba في cost-plan). ذلك الترحيل مطبّق
-- ومجمّد ببصمته فلا يُعدَّل؛ صُحّح المصدر (slices.json) وأُعلن التصحيح في FROZEN_CORRECTIONS في scripts/tracks/build-cards.mjs.
-- الصيغ: «تتكلفة» إلى «تكلفة» (ومعها التتكلفة ووتتكلفة)، و«تتكلفته» إلى «تكلفته». الفعل «تتكلّف» صحيح ولا يُمس.
-- النطاق: الصفوف التي فيها الخطأ حرفيًا وحدها في leaders.stage_requirements وleaders.learning_models؛ ما عدّله المشرف
-- فزال منه الخطأ لا يُمس، وإن لم يوجد الخطأ فلا أثر. نسخ البرنامج المجمّدة (program_versions) لا تُمس: هي لقطة دفعة مجمّدة.
-- restore: update leaders.stage_requirements t set title_ar = b.title_ar, help_ar = b.help_ar from leaders.backup_20261212_taklifa_requirements b where t.id = b.id; update leaders.learning_models t set summary_ar = b.summary_ar, steps_ar = b.steps_ar, fields = b.fields from leaders.backup_20261212_taklifa_models b where t.id = b.id

create table if not exists leaders.backup_20261212_taklifa_requirements as
  select id, title_ar, help_ar from leaders.stage_requirements where title_ar ~ 'تتكلف(ة|ته)' or help_ar ~ 'تتكلف(ة|ته)';
create table if not exists leaders.backup_20261212_taklifa_models as
  select id, summary_ar, steps_ar, fields from leaders.learning_models where summary_ar ~ 'تتكلف(ة|ته)' or steps_ar ~ 'تتكلف(ة|ته)' or fields::text ~ 'تتكلف(ة|ته)';
alter table leaders.backup_20261212_taklifa_requirements enable row level security;
alter table leaders.backup_20261212_taklifa_models enable row level security;

update leaders.stage_requirements set
  title_ar = replace(replace(title_ar, 'تتكلفته', 'تكلفته'), 'تتكلفة', 'تكلفة'),
  help_ar = replace(replace(help_ar, 'تتكلفته', 'تكلفته'), 'تتكلفة', 'تكلفة')
 where title_ar ~ 'تتكلف(ة|ته)' or help_ar ~ 'تتكلف(ة|ته)';

update leaders.learning_models set
  summary_ar = replace(replace(summary_ar, 'تتكلفته', 'تكلفته'), 'تتكلفة', 'تكلفة'),
  steps_ar = replace(replace(steps_ar, 'تتكلفته', 'تكلفته'), 'تتكلفة', 'تكلفة'),
  fields = replace(replace(fields::text, 'تتكلفته', 'تكلفته'), 'تتكلفة', 'تكلفة')::jsonb
 where summary_ar ~ 'تتكلف(ة|ته)' or steps_ar ~ 'تتكلف(ة|ته)' or fields::text ~ 'تتكلف(ة|ته)';

insert into leaders.schema_migrations (name) values ('20261212100000_leaders_fix_taklifa_typo') on conflict do nothing;
