-- ════════════════════════════════════════════════════════════════
-- أيام التدريب بالمجموعات (باني الرحلة v4، المرحلة 1 «الندوة»): مجموعة الجلسة ومفتاح يومها وهدفه، وكتابة الأيام في معاملة واحدة،
-- وربط الجلسة الجماعية مع المستشار بمجموعة الدفعة
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant قبله لا تُقرأ الأعمدة الجديدة (nadwa-days.ts: daysReady يسأل عنها مرة)، فتقول شبكة الأيام «غير مفعّلة بعد» وتُرفض كتاباتها بـnot_migrated،
-- والعد والرحلة والحضور كما كانت حرفيًا لكل دفعة، والجلسة الجماعية تُحفظ بلا ربط المجموعة
-- 1. workshop_sessions.group_id: مجموعة الدفعة التي يخصها اليوم. فارغ = الجلسة لكل أعضاء دفعتها كما كانت كل جلسة قائمة.
--    حذف المجموعة يفرغه ولا يحذف الجلسة ولا حضورها.
-- 2. workshop_sessions.day_key: مفتاح اليوم («يوم 1»...). نسخ اليوم لمجموعة أخرى يحمل المفتاح نفسه، فيُعد حضور المشارك
--    بعدد المفاتيح المختلفة. فارغ = السلوك القديم حرفيًا. فريد مع الدفعة ونشاط الحضور والمجموعة، واليوم بلا مجموعة محمي
--    أيضًا (المجموعة الفارغة تُقرأ في الفهرس معرّفًا صفريًا واحدًا). العد بالأيام يُشتق من وجود المفاتيح في جلسات النشاط، بلا علَم مخزّن.
-- 3. workshop_sessions.day_goal_ar: هدف تعلم واحد لليوم يراه المشارك والمدرب.
-- 4. leaders.workshop_days_apply: الطريق الوحيد لكتابة الأيام (المولّد، «كرّر لمجموعة»، «أضف يومًا»، تحرير اليوم): خطة
--    إنشاء وتحديث وإلغاء في معاملة الدالة الواحدة، فإن فشلت خطوة لم يبق شيء نصف مكتوب. لا حذف. التحديث والإلغاء لأيام الدفعة
--    (والنشاط والمجموعة حين تُمرر) وحدها، ويوم خارجها يرمي P0002 فيُلغى الاستدعاء كله.
-- 5. coaching_groups.cohort_group_id: ربط اختياري للجلسة الجماعية بمجموعة الدفعة.
-- أعمدة فارغة بلا قيمة افتراضية على جداول قائمة: لا إعادة كتابة، ولا يتغير عدّ أحد بتطبيقه. آمن لإعادة التشغيل.
-- الرجوع: الأعمدة لا يقرؤها إلا ما يسأل عنها أولًا، فتركها فارغة يعيد السلوك القديم كاملًا بلا حذف، والدالة لا يستدعيها إلا ما بعد الترحيل.

alter table leaders.workshop_sessions add column if not exists group_id uuid references leaders.cohort_groups (id) on delete set null;
alter table leaders.workshop_sessions add column if not exists day_key text;
alter table leaders.workshop_sessions add column if not exists day_goal_ar text;
alter table leaders.workshop_sessions drop constraint if exists workshop_sessions_day_key_check;
alter table leaders.workshop_sessions add constraint workshop_sessions_day_key_check check (day_key is null or char_length(day_key) between 1 and 40);
alter table leaders.workshop_sessions drop constraint if exists workshop_sessions_day_goal_check;
alter table leaders.workshop_sessions add constraint workshop_sessions_day_goal_check check (day_goal_ar is null or char_length(day_goal_ar) <= 300);
drop index if exists leaders.workshop_sessions_day_uidx;
create unique index if not exists workshop_sessions_day_uidx on leaders.workshop_sessions
  (cohort_id, requirement_id, coalesce(group_id, '00000000-0000-0000-0000-000000000000'::uuid), day_key)
  where day_key is not null;
create index if not exists workshop_sessions_group_idx on leaders.workshop_sessions (group_id) where group_id is not null;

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

alter table leaders.coaching_groups add column if not exists cohort_group_id uuid references leaders.cohort_groups (id) on delete set null;
create index if not exists coaching_groups_cohort_group_idx on leaders.coaching_groups (cohort_group_id) where cohort_group_id is not null;

alter function leaders.workshop_days_apply(uuid, uuid, uuid, jsonb) set search_path = leaders, public;
revoke all on function leaders.workshop_days_apply(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function leaders.workshop_days_apply(uuid, uuid, uuid, jsonb) to service_role;
  end if;
end $$;

-- الجدولان مقفلان أصلًا (RLS مفعّل، والوصول لـservice_role وحده): لا سياسة جديدة، والأعمدة ترث ذلك
alter table leaders.workshop_sessions enable row level security;
alter table leaders.coaching_groups enable row level security;

insert into leaders.schema_migrations (name) values ('20261201500000_leaders_nadwa_days') on conflict do nothing;
