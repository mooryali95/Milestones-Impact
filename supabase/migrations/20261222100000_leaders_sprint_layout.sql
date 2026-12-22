-- deploy-gate: tolerant قبله تفتح لوحة السبرنتات للقراءة وحدها (sprints.ts: ready=false)، ويرد حفظها وإنشاؤها وتعديل عدد سبرنتات مشارك بـnot_migrated بلا أثر، وكل ما سواها كما كان
-- ════════════════════════════════════════════════════════════════
-- لوحة السبرنتات (تصور 2026-12-22 v2): حفظ التوزيع كله وإنشاء برنامج من قالب، كل منهما في معاملة واحدة
-- ════════════════════════════════════════════════════════════════
-- السبرنت مرحلة عادية في journey_stages وبنوده صفوف في stage_requirements، فلا جدول جديد ولا عمود. ثلاث دوال:
-- 1) sprint_stamp: بصمة مراحل البرنامج وبنوده بمحتواها. تأخذها اللوحة عند الفتح وتعيدها مع الحفظ، فلا يُكتب فوق تعديل لم تره.
--    تُستثنى الأختام (updated_at وupdated_by) وتوفر الاتصال الفوري (config.instant_until): لا يغيّران التوزيع.
-- 2) apply_sprint_layout: يقفل البرنامج وصفوفه، ويقارن البصمة (اختلافها يرمي P0006)، ثم يكتب المراحل والبنود ومراجع المعالم.
--    لا يحذف صفًا: ما خرج من التوزيع يصل بـactive = false. أي صف يفشل يلغي الكل. يعيد البصمة الجديدة.
-- 3) create_sprint_program: صف البرنامج ومراحله وبنوده ومعالمه معًا، فلا يبقى برنامج بنصف رحلة.
-- والقيد الموسّع: include وexclude في participant_stage_overrides لزيادة سبرنت لمشارك بعينه أو إنقاصه. القيم الثلاث القائمة كما هي.
-- آمن لإعادة التشغيل. التراجع: drop function للثلاث، وإعادة القيد بقيمه الثلاث بعد حذف صفوف include وexclude

create or replace function leaders.sprint_stamp(p_program uuid) returns text
  language sql stable set search_path to '' as $$
  select pg_catalog.md5(
    coalesce((select string_agg((to_jsonb(s) - 'updated_at' - 'updated_by')::text, '|' order by s.key)
                from leaders.journey_stages s where s.program_id = p_program), '')
    || '#' ||
    coalesce((select string_agg(((to_jsonb(r) - 'updated_at' - 'updated_by') #- '{config,instant_until}')::text, '|' order by r.id)
                from leaders.stage_requirements r where r.program_id = p_program), ''));
$$;

create or replace function leaders.apply_sprint_layout(p_program uuid, p_stamp text, p_stages jsonb, p_requirements jsonb, p_milestones jsonb, p_by text)
  returns text language plpgsql set search_path to '' as $$
declare
  r record;
begin
  if jsonb_typeof(coalesce(p_stages, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_requirements, '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p_milestones, '[]'::jsonb)) <> 'array' then
    raise exception 'apply_sprint_layout: stages, requirements and milestones must be arrays' using errcode = '22023';
  end if;
  -- قفل صف البرنامج يوقف كل إدراج لمرحلة أو بند فيه حتى تنتهي المعاملة (المرجع يقرؤه)، وقفل الصفوف يوقف تعديل القائم
  perform 1 from leaders.programs p where p.id = p_program for update;
  if not found then
    raise exception 'apply_sprint_layout: program not found' using errcode = 'P0002';
  end if;
  perform 1 from leaders.journey_stages s where s.program_id = p_program for update;
  perform 1 from leaders.stage_requirements q where q.program_id = p_program for update;
  if p_stamp is distinct from leaders.sprint_stamp(p_program) then
    raise exception 'apply_sprint_layout: layout changed since it was read' using errcode = 'P0006';
  end if;

  insert into leaders.journey_stages as t (program_id, key, sort, title_ar, duration_label, duration_days, description_ar, active,
      activities_ar, outcome_ar, phase, mode, mode_note_ar, builds_on_ar, rules, updated_at, updated_by)
  select p_program, x.key, x.sort, x.title_ar, coalesce(x.duration_label, ''), x.duration_days, x.description_ar, coalesce(x.active, true),
         x.activities_ar, x.outcome_ar, x.phase, x.mode, x.mode_note_ar, x.builds_on_ar, coalesce(x.rules, '{}'::jsonb), now(), p_by
    from jsonb_to_recordset(coalesce(p_stages, '[]'::jsonb)) as x(key text, sort smallint, title_ar text, duration_label text, duration_days smallint,
         description_ar text, active boolean, activities_ar text, outcome_ar text, phase text, mode text, mode_note_ar text, builds_on_ar text, rules jsonb)
  on conflict (program_id, key) do update set
    sort = excluded.sort, title_ar = excluded.title_ar, duration_label = excluded.duration_label, duration_days = excluded.duration_days,
    description_ar = excluded.description_ar, active = excluded.active, activities_ar = excluded.activities_ar, outcome_ar = excluded.outcome_ar,
    phase = excluded.phase, mode = excluded.mode, mode_note_ar = excluded.mode_note_ar, builds_on_ar = excluded.builds_on_ar,
    rules = excluded.rules, updated_at = excluded.updated_at, updated_by = excluded.updated_by;

  for r in
    select * from jsonb_to_recordset(coalesce(p_requirements, '[]'::jsonb)) as x(id uuid, stage_key text, dimension text, level text, code text, sort smallint,
      title_ar text, help_ar text, kind text, required boolean, needs_review boolean, active boolean, config jsonb)
  loop
    if r.id is null then
      insert into leaders.stage_requirements (program_id, stage_key, dimension, level, code, sort, title_ar, help_ar, kind, required, needs_review, active, config, updated_at, updated_by)
      values (p_program, r.stage_key, r.dimension, r.level, r.code, coalesce(r.sort, 0), r.title_ar, r.help_ar, r.kind, coalesce(r.required, true),
              coalesce(r.needs_review, false), coalesce(r.active, true), coalesce(r.config, '{}'::jsonb), now(), p_by);
    else
      -- رمز البند ونوعه ثابتان بعد إنشائه، فلا يُكتبان هنا
      update leaders.stage_requirements q set stage_key = r.stage_key, dimension = r.dimension, level = r.level, sort = coalesce(r.sort, 0),
             title_ar = r.title_ar, help_ar = r.help_ar, required = coalesce(r.required, true), needs_review = coalesce(r.needs_review, false),
             active = coalesce(r.active, true), config = coalesce(r.config, '{}'::jsonb), updated_at = now(), updated_by = p_by
       where q.id = r.id and q.program_id = p_program;
      if not found then
        raise exception 'apply_sprint_layout: requirement % is not in this program', r.id using errcode = 'P0002';
      end if;
    end if;
  end loop;

  for r in select * from jsonb_to_recordset(coalesce(p_milestones, '[]'::jsonb)) as x(id uuid, stage_key text) loop
    update leaders.program_milestones m set stage_key = r.stage_key, updated_at = now() where m.id = r.id and m.program_id = p_program;
    if not found then
      raise exception 'apply_sprint_layout: milestone % is not in this program', r.id using errcode = 'P0002';
    end if;
  end loop;

  return leaders.sprint_stamp(p_program);
end $$;

create or replace function leaders.create_sprint_program(p_program jsonb, p_stages jsonb, p_requirements jsonb, p_milestones jsonb, p_by text)
  returns uuid language plpgsql set search_path to '' as $$
declare
  v_id uuid;
begin
  insert into leaders.programs (name, description_ar, cert, final_eval, katon_points, capstone_settings, created_by)
  values (p_program->>'name', nullif(p_program->>'description_ar', ''), coalesce(p_program->'cert', '{}'::jsonb), coalesce(p_program->'final_eval', '{}'::jsonb),
          coalesce(p_program->'katon_points', '{}'::jsonb), coalesce(p_program->'capstone_settings', '{}'::jsonb), p_by)
  returning id into v_id;
  perform leaders.apply_sprint_layout(v_id, leaders.sprint_stamp(v_id), p_stages, p_requirements, '[]'::jsonb, p_by);
  insert into leaders.program_milestones (program_id, stage_key, title_ar, description_ar, anchor, offset_days, fixed_date, complete, weight, active, sort)
  select v_id, x.stage_key, x.title_ar, x.description_ar, coalesce(x.anchor, 'stage_end'), coalesce(x.offset_days, 0::smallint), x.fixed_date,
         coalesce(x.complete, 'stage'), x.weight, coalesce(x.active, true), coalesce(x.sort, 0::smallint)
    from jsonb_to_recordset(coalesce(p_milestones, '[]'::jsonb)) as x(stage_key text, title_ar text, description_ar text, anchor text, offset_days smallint,
         fixed_date date, complete text, weight smallint, active boolean, sort smallint);
  return v_id;
end $$;

revoke all on function leaders.sprint_stamp(uuid) from public, anon, authenticated;
revoke all on function leaders.apply_sprint_layout(uuid, text, jsonb, jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function leaders.create_sprint_program(jsonb, jsonb, jsonb, jsonb, text) from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function leaders.sprint_stamp(uuid) to service_role;
  grant execute on function leaders.apply_sprint_layout(uuid, text, jsonb, jsonb, jsonb, text) to service_role;
  grant execute on function leaders.create_sprint_program(jsonb, jsonb, jsonb, jsonb, text) to service_role;
end if; end $$;

alter table leaders.participant_stage_overrides drop constraint if exists participant_stage_overrides_action_check;
alter table leaders.participant_stage_overrides add constraint participant_stage_overrides_action_check
  check (action in ('open', 'complete', 'skip', 'include', 'exclude'));

insert into leaders.schema_migrations (name) values ('20261222100000_leaders_sprint_layout') on conflict do nothing;
