-- deploy-gate: tolerant قبله يرد توليد أيام السبرنتات معًا بـnot_migrated بلا كتابة، ويبقى توليد أيام مجموعة واحدة ونشاط واحد كما كان
-- ════════════════════════════════════════════════════════════════
-- أيام السبرنتات في طلب واحد (تصور 2026-12-22 v2): كل نشاط حضور وكل مجموعة في معاملة واحدة، كلها أو لا شيء
-- ════════════════════════════════════════════════════════════════
-- workshop_days_apply (20261201500000) هي الكاتب الوحيد لأيام التدريب، لنشاط ومجموعة واحدة في كل نداء. وهذه تناديها لكل
-- عنصر من p_sets [{ requirement, group, ops }] بلا نسخة ثانية من منطقها: أي عنصر يفشل يلغي ما قبله. تعيد عدد ما كُتب.
-- آمن لإعادة التشغيل. التراجع: drop function leaders.workshop_days_apply_many(uuid, jsonb);

create or replace function leaders.workshop_days_apply_many(p_cohort uuid, p_sets jsonb) returns integer
  language plpgsql set search_path to '' as $$
declare
  s jsonb;
  n integer := 0;
begin
  if p_cohort is null or jsonb_typeof(coalesce(p_sets, 'null'::jsonb)) <> 'array' then
    raise exception 'workshop_days_apply_many: cohort and sets array required' using errcode = '22023';
  end if;
  for s in select * from pg_catalog.jsonb_array_elements(p_sets) loop
    -- النشاط والمجموعة مطلوبان لكل عنصر: بلاهما يقبل الكاتب تحديث أي يوم في الدفعة
    if coalesce(s->>'requirement', '') = '' or coalesce(s->>'group', '') = '' then
      raise exception 'workshop_days_apply_many: requirement and group required' using errcode = '22023';
    end if;
    n := n + leaders.workshop_days_apply(p_cohort, (s->>'requirement')::uuid, (s->>'group')::uuid, s->'ops');
  end loop;
  return n;
end;
$$;

revoke all on function leaders.workshop_days_apply_many(uuid, jsonb) from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function leaders.workshop_days_apply_many(uuid, jsonb) to service_role;
end if; end $$;

insert into leaders.schema_migrations (name) values ('20261222110000_leaders_sprint_days') on conflict do nothing;
