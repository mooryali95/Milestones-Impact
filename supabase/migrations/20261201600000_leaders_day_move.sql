-- ════════════════════════════════════════════════════════════════
-- نقل يوم التدريب وإلغاؤه (باني الرحلة v4، المرحلة د): الموعد الذي نُقل منه اليوم، ليرى المشارك «نُقل إلى …»
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant قبله لا يُقرأ العمود (nadwa-days.ts: movedReady يسأل عنه مرة)، فيُنقل اليوم ويُلغى ويُبلَّغ كما بعده،
-- ولا يُكتب الموعد السابق، ويرى المشارك اليوم المنقول «قادم» بموعده الجديد بلا «نُقل إلى». والدالة القديمة تتجاهل المفتاح الجديد.
-- 1. workshop_sessions.day_moved_from: موعد البدء قبل آخر نقل لليوم. فارغ = لم يُنقل. يكتبه تحرير اليوم وحده عبر workshop_days_apply.
-- 2. leaders.workshop_days_apply: الدالة نفسها، وتكتب day_moved_from حين يُمرر. لا حذف، ولا يتغير شيء آخر فيها.
-- عمود فارغ بلا قيمة افتراضية على جدول قائم: لا إعادة كتابة ولا يتغير عدّ أحد. آمن لإعادة التشغيل.
-- الرجوع: لا يقرأ العمود إلا ما يسأل عنه أولًا، فتركه فارغًا يعيد السلوك السابق بلا حذف.

alter table leaders.workshop_sessions add column if not exists day_moved_from timestamptz;

create or replace function leaders.workshop_days_apply(p_cohort uuid, p_requirement uuid, p_group uuid, p_ops jsonb)
returns integer language plpgsql as $$
declare
  o jsonb;
  d jsonb;
  k text;
  n integer := 0;
begin
  if p_cohort is null or jsonb_typeof(coalesce(p_ops, 'null'::jsonb)) <> 'array' then
    raise exception 'workshop_days_apply: cohort and ops array required' using errcode = '22023';
  end if;
  for o in select * from jsonb_array_elements(p_ops) loop
    k := o->>'op';
    d := coalesce(o->'day', '{}'::jsonb);
    if k = 'create' then
      if p_requirement is null or coalesce(d->>'day_key', '') = '' or coalesce(o->>'secret', '') = '' then
        raise exception 'workshop_days_apply: create needs requirement, day_key and secret' using errcode = '22023';
      end if;
      insert into leaders.workshop_sessions (requirement_id, cohort_id, group_id, active, secret, title_ar, starts_at, ends_at, mode, join_url,
        location_ar, capacity, expert_id, day_key, day_goal_ar)
      values (p_requirement, p_cohort, p_group, true, o->>'secret', d->>'title_ar', (d->>'starts_at')::timestamptz, (d->>'ends_at')::timestamptz,
        coalesce(d->>'mode', 'in_person'), d->>'join_url', d->>'location_ar', (d->>'capacity')::integer, (d->>'expert_id')::uuid, d->>'day_key', d->>'day_goal_ar');
    elsif k in ('update', 'cancel') then
      update leaders.workshop_sessions s set
        title_ar = case when d ? 'title_ar' then d->>'title_ar' else s.title_ar end,
        starts_at = case when d ? 'starts_at' then (d->>'starts_at')::timestamptz else s.starts_at end,
        ends_at = case when d ? 'ends_at' then (d->>'ends_at')::timestamptz else s.ends_at end,
        mode = case when d ? 'mode' then d->>'mode' else s.mode end,
        join_url = case when d ? 'join_url' then d->>'join_url' else s.join_url end,
        location_ar = case when d ? 'location_ar' then d->>'location_ar' else s.location_ar end,
        capacity = case when d ? 'capacity' then (d->>'capacity')::integer else s.capacity end,
        expert_id = case when d ? 'expert_id' then (d->>'expert_id')::uuid else s.expert_id end,
        day_goal_ar = case when d ? 'day_goal_ar' then d->>'day_goal_ar' else s.day_goal_ar end,
        day_moved_from = case when d ? 'day_moved_from' then (d->>'day_moved_from')::timestamptz else s.day_moved_from end,
        active = case when k = 'cancel' then false when d ? 'active' then (d->>'active')::boolean else s.active end
       where s.id = (o->>'id')::uuid and s.cohort_id = p_cohort and s.day_key is not null
         and (p_requirement is null or s.requirement_id = p_requirement)
         and (p_group is null or s.group_id = p_group);
      if not found then
        raise exception 'workshop_days_apply: day % outside cohort', o->>'id' using errcode = 'P0002';
      end if;
    elsif k = 'keep' then
      continue;
    else
      raise exception 'workshop_days_apply: bad op %', k using errcode = '22023';
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

alter function leaders.workshop_days_apply(uuid, uuid, uuid, jsonb) set search_path = leaders, public;
revoke all on function leaders.workshop_days_apply(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function leaders.workshop_days_apply(uuid, uuid, uuid, jsonb) to service_role;
  end if;
end $$;

insert into leaders.schema_migrations (name) values ('20261201600000_leaders_day_move') on conflict do nothing;
