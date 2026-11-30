-- ════════════════════════════════════════════════════════════════
-- المحكّم الافتراضي للجهة (الميزة 2، الخيار ج، قرار المالك 2026-11-30: «يسري على الدفعات الحالية والمستقبلية»)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الدالة تقرأ الجهة بـ'*' فغياب العمود يعني «لا محكّم افتراضي للجهة»، والحفظ قبل الترحيل يرد برسالة واضحة (team.ts)
-- الدفعات الحالية تُكتب من team.ts (orgAssign) بمعاينة وتأكيد وسجل لكل دفعة. وهنا المستقبلية وحدها: كل دفعة جديدة للجهة
-- بلا مستشار تأخذ محكّم جهتها عند الإنشاء (ensure_intake_cohort صراحة، وأي إنشاء آخر عبر المشغّل). نسخة عند الإنشاء
-- لا مصدر ثانٍ: المستشار يبقى cohorts.advisor_expert_id وحده (effectiveAdvisorId). عمود جديد ودالة: لا تغيير بيانات قائمة فلا نسخة احتياطية.
alter table leaders.organizations add column if not exists default_advisor_expert_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'organizations_default_advisor_expert_id_fkey') then
    alter table leaders.organizations add constraint organizations_default_advisor_expert_id_fkey
      foreign key (default_advisor_expert_id) references leaders.experts(id) on delete set null;
  end if;
end $$;
comment on column leaders.organizations.default_advisor_expert_id is 'محكّم الجهة الافتراضي: يُنسخ مستشارًا لكل دفعة جديدة للجهة عند إنشائها (ensure_intake_cohort والمشغّل cohorts_org_default_advisor). يُضبط من صفحة الجهة (team.ts: orgAssign)';

create or replace function leaders.ensure_intake_cohort(p_org uuid)
returns uuid
language plpgsql
set search_path = leaders, public
as $$
declare
  cid uuid; o record; pid uuid; vid uuid;
begin
  select id into cid from leaders.cohorts where organization_id = p_org and is_intake;
  if cid is not null then return cid; end if;
  select id, name, status, default_advisor_expert_id into o from leaders.organizations where id = p_org;
  if not found or o.status = 'inactive' then return null; end if;
  select c.program_id into pid from leaders.cohorts c join leaders.programs pr on pr.id = c.program_id and pr.archived_at is null
   where c.organization_id = p_org and not c.is_default
   order by coalesce(c.starts_on::timestamptz, c.created_at) desc limit 1;
  if pid is null then select id into pid from leaders.programs where is_default limit 1; end if;
  if pid is null then return null; end if;
  select id into vid from leaders.program_versions where program_id = pid order by number desc limit 1;
  if vid is null then return null; end if;
  insert into leaders.cohorts (name, track, organization_id, program_id, program_version_id, status, is_intake, advisor_expert_id)
  values (left(o.name, 140) || ' · الاستقبال', 'institutional', p_org, pid, vid, 'open', true, o.default_advisor_expert_id)
  on conflict do nothing;
  select id into cid from leaders.cohorts where organization_id = p_org and is_intake;
  return cid;
end;
$$;
revoke all on function leaders.ensure_intake_cohort(uuid) from public, anon, authenticated;

-- أي دفعة جديدة لجهة (من اللوحة أو المعالج) بلا مستشار: تأخذ محكّم جهتها. التعيين الصريح يغلب، والمفتوحة بلا جهة لا تتأثر
create or replace function leaders.cohorts_org_default_advisor()
returns trigger
language plpgsql
set search_path = leaders, public
as $$
begin
  if new.advisor_expert_id is null and new.organization_id is not null then
    select default_advisor_expert_id into new.advisor_expert_id from leaders.organizations where id = new.organization_id;
  end if;
  return new;
end;
$$;
revoke all on function leaders.cohorts_org_default_advisor() from public, anon, authenticated;
drop trigger if exists cohorts_org_default_advisor on leaders.cohorts;
create trigger cohorts_org_default_advisor before insert on leaders.cohorts
  for each row execute function leaders.cohorts_org_default_advisor();

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function leaders.ensure_intake_cohort(uuid) to service_role;
  end if;
end $$;

insert into leaders.schema_migrations (name) values ('20261130170000_leaders_org_default_advisor') on conflict do nothing;
