-- ════════════════════════════════════════════════════════════════
-- حماية الدفعة: المعالم وقواعد التقييم داخل نسخة البرنامج، وخيار «ثبّت هذه الدفعة»
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الدالة الأقدم لا تقرأ الحقلين ولا العمود. والدالة الجديدة قبله تقرأ المعالم والقواعد من البرنامج الحي لنسخة
-- لا تحملهما كما كانت، ويرد حفظ التثبيت برسالة بلا أثر.
-- 1) cohorts.version_locked: دفعة ثبّتها المدير لا تنتقل إلى نسخة أحدث عند النشر. الأصل كما كان: التحديث الآمن تلقائي.
-- 2) النسخ التي تعمل بها دفعة، وأحدث نسخة لكل برنامج، تأخذ معالمها وقواعد تقييمها كما هي الآن: وهو ما يقرؤه أعضاؤها اليوم
--    بالضبط، فلا يتغير موعد ولا وزن ولا درجة. وما يُعدَّل بعده في البرنامج مسودة حتى تُنشر نسخة.
--    من يعتمد التقييم (approval وcommittee وcommittee_size) لا يُجمَّد (version-rules.js APPROVAL_KEYS).
-- لا يمس مرحلة ولا بندًا ولا مشاركًا ولا تقييمًا. آمن لإعادة التشغيل: نسخة تحمل الحقلين لا تُمس.
-- restore: في معاملة واحدة: set_config('leaders.program_version_fix','on',true) ثم
--          update leaders.program_versions v set data = b.data from leaders.backup_20261223_version_rules b where b.id = v.id

alter table leaders.cohorts add column if not exists version_locked boolean default false not null;
comment on column leaders.cohorts.version_locked is 'ثبّتها المدير على نسختها: النشر لا ينقلها، والترقية من ملفها وحدها';

create table if not exists leaders.backup_20261223_version_rules as
  select v.id, v.program_id, v.number, v.data from leaders.program_versions v
   where not (v.data ? 'milestones' and v.data ? 'final_eval')
     and (exists (select 1 from leaders.cohorts c where c.program_version_id = v.id)
       or v.number = (select max(x.number) from leaders.program_versions x where x.program_id = v.program_id));
alter table leaders.backup_20261223_version_rules enable row level security;
revoke all on leaders.backup_20261223_version_rules from public;
do $$ declare r text; begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then execute format('revoke all on leaders.backup_20261223_version_rules from %I', r); end if;
  end loop;
end $$;

do $vr$
declare n int;
begin
  -- تكملة صريحة للقطة بالمنفذ الذي يسمح به program_version_frozen، محصورة في هذه المعاملة
  perform set_config('leaders.program_version_fix', 'on', true);
  update leaders.program_versions v set data = v.data
      || case when v.data ? 'milestones' then '{}'::jsonb else jsonb_build_object('milestones', coalesce((
           select jsonb_agg(
             (to_jsonb(m) - 'program_id' - 'created_at' - 'updated_at')
             -- موضع المعلم كما جمّدته نسخة السبرنتات، لا كما نُقل في المسودة بعدها
             || case when v.data->'milestone_stages' ? m.id::text then jsonb_build_object('stage_key', v.data->'milestone_stages'->(m.id::text)) else '{}'::jsonb end
             order by m.sort, m.id::text)
             from leaders.program_milestones m where m.program_id = v.program_id and m.active), '[]'::jsonb)) end
      || case when v.data ? 'final_eval' then '{}'::jsonb else jsonb_build_object('final_eval',
           coalesce(case when jsonb_typeof(p.final_eval) = 'object' then p.final_eval end, '{}'::jsonb) - 'approval' - 'committee' - 'committee_size') end
    from leaders.programs p
   where p.id = v.program_id
     and not (v.data ? 'milestones' and v.data ? 'final_eval')
     and (exists (select 1 from leaders.cohorts c where c.program_version_id = v.id)
       or v.number = (select max(x.number) from leaders.program_versions x where x.program_id = v.program_id));
  get diagnostics n = row_count;
  perform set_config('leaders.program_version_fix', '', true);
  raise notice 'version rules: program_versions %', n;
end $vr$;

insert into leaders.schema_migrations (name) values ('20261223130000_leaders_version_rules_and_lock') on conflict do nothing;
