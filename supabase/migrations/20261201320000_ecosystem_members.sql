-- ════════════════════════════════════════════════════════════════
-- المنظومة، المرحلة 1: عضوية المنظومة وروابطها، والصورة الشاملة للإدارة (قرار المالك 2026-12-01)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant admin-api (eco-overview) يتحمل غياب الدالة والجدولين: قبله يعرض تبويب «المنظومة» أن القاعدة لم تُحدَّث بعد
-- المصدر الواحد: بيانات كل تطبيق تبقى في جداوله. هنا معرّفات فقط:
--   eco_members  من انضم إلى المنظومة باختياره، ومن أي تطبيق أتى وكيف. البريد مفتاح الهوية الجامع بين التطبيقات، لا نسخة من ملف
--   eco_links    ربط العضو بحسابه في كل تطبيق (معرّف الحساب هناك نصًا)، يُكتب بعد تأكيد العضو
-- الاستحقاق لا يُخزَّن: يُشتق من حالة المشارك في القادة وقت السؤال، فلا نسختان تتباعدان.
-- الجدولان للدوال وحدها (service_role): RLS مفعّلة بلا سياسات، ولا منح لـ anon ولا authenticated.
create table if not exists public.eco_members (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  origin_app text not null,
  origin_via text not null default 'self',
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  constraint eco_members_email_key unique (email),
  constraint eco_members_email_lower_chk check (email = lower(email)),
  constraint eco_members_origin_app_chk check (origin_app in ('leaders', 'matrix', 'planner', 'sspdf')),
  constraint eco_members_origin_via_chk check (origin_via in ('self', 'invite'))
);
comment on table public.eco_members is 'عضوية المنظومة: من انضم باختياره، ومن أي تطبيق وكيف. معرّفات فقط، وبيانات كل تطبيق في جداوله';
comment on column public.eco_members.origin_app is 'التطبيق الذي دخل منه المنظومة أول مرة';
comment on column public.eco_members.origin_via is 'self دخل بنفسه من بوابة التطبيق، invite بدعوة';
comment on column public.eco_members.left_at is 'خرج من المنظومة: تُفك الروابط وتبقى بياناته في تطبيقاتها';

create table if not exists public.eco_links (
  member_id uuid not null references public.eco_members(id) on delete cascade,
  app text not null,
  ref text not null,
  linked_at timestamptz not null default now(),
  constraint eco_links_pkey primary key (member_id, app),
  constraint eco_links_app_ref_key unique (app, ref),
  constraint eco_links_app_chk check (app in ('leaders', 'matrix', 'planner', 'sspdf'))
);
comment on table public.eco_links is 'ربط عضو المنظومة بحسابه في تطبيق: معرّف الحساب هناك نصًا، بلا نسخ لبياناته';

alter table public.eco_members enable row level security;
alter table public.eco_links enable row level security;
revoke all on public.eco_members from anon, authenticated;
revoke all on public.eco_links from anon, authenticated;

-- الصورة الشاملة للإدارة: صف لكل بريد موجود في تطبيق واحد على الأقل، وأين هو، ومتى ظهر في كل تطبيق، وعضويته إن وُجدت.
-- تقرأ من جداول التطبيقات مباشرة ولا تكتب شيئًا. الحسابات التجريبية وحسابات الاختبار خارجها.
-- مخطط sspdf ليس في ترحيلات المستودع (طُبّق يدويًا)، فيُقرأ بـ execute بعد التأكد من وجوده.
create or replace function public.eco_admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_sspdf_people jsonb := '[]'::jsonb;
  v_sspdf jsonb := jsonb_build_object('projects', 0, 'members', 0, 'linked', 0);
  v_people jsonb;
begin
  if to_regclass('sspdf.project_members') is not null and to_regclass('sspdf.projects') is not null then
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('email', e, 'projects', n, 'first_at', f)), '[]'::jsonb)
      from (select lower(email) as e, count(distinct project_id) as n, min(created_at) as f
            from sspdf.project_members where email is not null group by 1) s
    $q$ into v_sspdf_people;
    execute $q$
      select jsonb_build_object(
        'projects', (select count(*) from sspdf.projects),
        'members', (select count(*) from sspdf.project_members),
        'linked', (select count(distinct user_id) from sspdf.project_members where user_id is not null))
    $q$ into v_sspdf;
  end if;

  with l as (
    select lower(email) as e, max(full_name) as name, (array_agg(status::text order by created_at desc))[1] as status, min(created_at) as f
    from leaders.participants where not is_demo and email is not null group by 1
  ), m as (
    select lower(email) as e, min("registeredAt") as f
    from public.registrations where not is_test and email is not null group by 1
  ), p as (
    select lower(email) as e, (array_agg(status order by created_at desc))[1] as status, min(created_at) as f
    from public.planner_profiles where email is not null group by 1
  ), s as (
    select x->>'email' as e, (x->>'projects')::int as n, (x->>'first_at')::timestamptz as f
    from jsonb_array_elements(v_sspdf_people) x
  ), k as (
    select e from l union select e from m union select e from p union select e from s union select email from public.eco_members
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'email', k.e, 'name', l.name,
      'leaders', l.status, 'leaders_at', l.f,
      'matrix', (m.e is not null), 'matrix_at', m.f,
      'planner', p.status, 'planner_at', p.f,
      'sspdf', coalesce(s.n, 0), 'sspdf_at', s.f,
      'member', case when em.id is null then null else jsonb_build_object(
        'origin_app', em.origin_app, 'origin_via', em.origin_via, 'joined_at', em.joined_at, 'left_at', em.left_at,
        'links', (select coalesce(jsonb_agg(el.app order by el.app), '[]'::jsonb) from public.eco_links el where el.member_id = em.id)) end
    ) order by k.e), '[]'::jsonb)
  into v_people
  from k
    left join l on l.e = k.e left join m on m.e = k.e left join p on p.e = k.e left join s on s.e = k.e
    left join public.eco_members em on em.email = k.e;

  return jsonb_build_object('people', v_people, 'sspdf', v_sspdf);
end
$function$;
comment on function public.eco_admin_overview() is 'الصورة الشاملة للإدارة (admin-api: eco-overview): صف لكل بريد وأين هو بين التطبيقات. قراءة فقط، لـ service_role وحده';
revoke all on function public.eco_admin_overview() from public, anon, authenticated;
grant execute on function public.eco_admin_overview() to service_role;

-- صلاحية القراءة المستقلة لتبويب «المنظومة» (admin_role_permissions): المدير العام يملكها ضمنًا، وتُمنح لغيره بصف
insert into public.admin_role_permissions (role_id, system, permission)
select 'super_admin', 'ECO', 'read' where exists (select 1 from public.admin_roles where id = 'super_admin')
on conflict do nothing;

insert into leaders.schema_migrations (name) values ('20261201320000_ecosystem_members') on conflict do nothing;
