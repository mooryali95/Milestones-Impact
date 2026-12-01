-- ════════════════════════════════════════════════════════════════
-- المنظومة، المرحلة 1 (تتمة): بوابة العضو من تطبيقه، وصورة كل أداة للإدارة (قرار المالك 2026-12-01)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant leaders-api (eco.state) وadmin-api (eco-tool) يتحملان غياب الدوال: قبلها لا يظهر معيّن البوابة للمشارك، ويعرض تبويب الأداة أن القاعدة لم تُحدَّث بعد
-- لا جدول جديد ولا عمود: الدوال تقرأ جداول كل تطبيق وتكتب في eco_members وeco_links وحدهما (ترحيل 20261201320000).
--   eco_member_state  حال بريد واحد: عضو أم لا، وأين وُجد حسابه بين الأدوات، وما رُبط منها
--   eco_join          انضمام باختيار صاحب البريد من تطبيقه، وربط ما أكّده من حساباته
--   eco_leave         خروج: تُفك الروابط ويبقى سطر العضوية بتاريخ الخروج، وبياناته في تطبيقاتها كما هي
--   eco_admin_tool    صورة أداة واحدة للإدارة: أعداد وحالات، بلا اسم مشروع ولا محتوى خطة
-- البريد يصل من جلسة التطبيق التي أثبتت ملكيته، لا من المتصفح. والدوال لـ service_role وحده.

-- معرّف حساب البريد في أداة، نصًا، أو null إن لم يكن له حساب فيها
create or replace function public.eco_ref(p_email text, p_app text)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_ref text;
begin
  if v_e = '' then return null; end if;
  if p_app = 'leaders' then
    select id::text into v_ref from leaders.participants where lower(email) = v_e and not is_demo order by created_at limit 1;
  elsif p_app = 'matrix' then
    select id::text into v_ref from public.registrations where lower(email) = v_e and not is_test order by "registeredAt" limit 1;
  elsif p_app = 'planner' then
    select id::text into v_ref from public.planner_profiles where lower(email) = v_e order by created_at limit 1;
  elsif p_app = 'sspdf' and to_regclass('sspdf.project_members') is not null then
    -- عضو SSPDF قد يكون في أكثر من مشروع: معرّف دخوله هناك إن ارتبط، وإلا بريده
    execute 'select coalesce(min(user_id::text), $1) from sspdf.project_members where lower(email) = $1 having count(*) > 0' into v_ref using v_e;
  end if;
  return v_ref;
end
$function$;

create or replace function public.eco_member_state(p_email text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_m public.eco_members;
begin
  select * into v_m from public.eco_members where email = v_e;
  return jsonb_build_object(
    'member', (v_m.id is not null and v_m.left_at is null),
    'joined_at', case when v_m.id is not null and v_m.left_at is null then v_m.joined_at end,
    'found', jsonb_build_object(
      'matrix', public.eco_ref(v_e, 'matrix') is not null,
      'planner', public.eco_ref(v_e, 'planner') is not null,
      'sspdf', public.eco_ref(v_e, 'sspdf') is not null),
    'links', coalesce((select jsonb_agg(l.app order by l.app) from public.eco_links l where l.member_id = v_m.id and v_m.left_at is null), '[]'::jsonb));
end
$function$;

-- p_app وp_ref: التطبيق الذي دخل منه وحسابه فيه. p_links: الأدوات الأخرى التي أكّد ربطها؛ يُربط منها ما له فيه حساب بالبريد نفسه
create or replace function public.eco_join(p_email text, p_app text, p_ref text, p_links text[] default '{}')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
  v_app text;
  v_ref text;
begin
  if v_e = '' or p_app is null or coalesce(p_ref, '') = '' then raise exception 'eco_join: بريد وتطبيق وحساب مطلوبة' using errcode = '22023'; end if;
  insert into public.eco_members (email, origin_app, origin_via) values (v_e, p_app, 'self')
  on conflict (email) do update
    set joined_at = case when public.eco_members.left_at is null then public.eco_members.joined_at else now() end, left_at = null
  returning id into v_id;
  foreach v_app in array array_prepend(p_app, coalesce(p_links, '{}')) loop
    if v_app not in ('leaders', 'matrix', 'planner', 'sspdf') then continue; end if;
    v_ref := case when v_app = p_app then p_ref else public.eco_ref(v_e, v_app) end;
    if v_ref is null then continue; end if;
    begin
      insert into public.eco_links (member_id, app, ref) values (v_id, v_app, v_ref)
      on conflict (member_id, app) do update set ref = excluded.ref;
    exception when unique_violation then
      -- الحساب مربوط بعضو آخر: لا يُنتزع منه، ويبقى هذا بلا ربط لتلك الأداة
      null;
    end;
  end loop;
  return public.eco_member_state(v_e);
end
$function$;

create or replace function public.eco_leave(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
begin
  update public.eco_members set left_at = now() where email = v_e and left_at is null returning id into v_id;
  if v_id is not null then delete from public.eco_links where member_id = v_id; end if;
  return public.eco_member_state(v_e);
end
$function$;

-- صورة أداة واحدة للإدارة. المخطِّط: صف لكل حساب بحالته وعدد مشاريعه. SSPDF: صف لكل عضو بعدد مشاريعه، وصف لكل مشروع بحالته وعدد أعضائه.
create or replace function public.eco_admin_tool(p_app text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v jsonb;
begin
  if p_app = 'planner' then
    select jsonb_build_object(
      'people', coalesce((select jsonb_agg(jsonb_build_object(
          'email', lower(pr.email), 'status', pr.status, 'role', pr.role, 'at', pr.created_at, 'approved_at', pr.approved_at,
          'projects', (select count(*) from public.planner_projects pp where pp.owner = pr.id),
          'shared', (select count(*) from public.planner_project_shares sh where sh.shared_with = pr.id),
          'last_at', (select max(pp.updated_at) from public.planner_projects pp where pp.owner = pr.id),
          'member', exists (select 1 from public.eco_members em where em.email = lower(pr.email) and em.left_at is null)
        ) order by pr.created_at desc) from public.planner_profiles pr), '[]'::jsonb),
      'totals', jsonb_build_object(
        'accounts', (select count(*) from public.planner_profiles),
        'approved', (select count(*) from public.planner_profiles where status = 'approved'),
        'pending', (select count(*) from public.planner_profiles where status = 'pending'),
        'projects', (select count(*) from public.planner_projects),
        'shares', (select count(*) from public.planner_project_shares)))
    into v;
    return v;
  elsif p_app = 'sspdf' then
    if to_regclass('sspdf.project_members') is null or to_regclass('sspdf.projects') is null then
      return jsonb_build_object('people', '[]'::jsonb, 'projects', '[]'::jsonb,
        'totals', jsonb_build_object('accounts', 0, 'projects', 0, 'memberships', 0, 'linked', 0));
    end if;
    execute $q$
      select jsonb_build_object(
        'people', coalesce((select jsonb_agg(jsonb_build_object('email', s.e, 'projects', s.n, 'admin_of', s.a, 'at', s.f, 'linked', s.l,
              'member', exists (select 1 from public.eco_members em where em.email = s.e and em.left_at is null)) order by s.f desc)
            from (select lower(email) as e, count(distinct project_id) as n, count(distinct project_id) filter (where role = 'admin') as a,
                         min(created_at) as f, bool_or(user_id is not null) as l
                  from sspdf.project_members where email is not null group by 1) s), '[]'::jsonb),
        'projects', coalesce((select jsonb_agg(jsonb_build_object('status', p.status, 'at', p.created_at, 'updated_at', p.updated_at,
              'members', (select count(*) from sspdf.project_members m where m.project_id = p.id)) order by p.created_at desc)
            from sspdf.projects p), '[]'::jsonb),
        'totals', jsonb_build_object(
          'accounts', (select count(distinct lower(email)) from sspdf.project_members where email is not null),
          'projects', (select count(*) from sspdf.projects),
          'memberships', (select count(*) from sspdf.project_members),
          'linked', (select count(distinct user_id) from sspdf.project_members where user_id is not null)))
    $q$ into v;
    return v;
  end if;
  raise exception 'eco_admin_tool: أداة غير معروفة' using errcode = '22023';
end
$function$;

comment on function public.eco_ref(text, text) is 'معرّف حساب بريد في أداة، نصًا. للدوال وحدها';
comment on function public.eco_member_state(text) is 'حال بريد في المنظومة (leaders-api: eco.state): عضو أم لا، وأين وُجد حسابه، وما رُبط';
comment on function public.eco_join(text, text, text, text[]) is 'انضمام إلى المنظومة باختيار صاحب البريد من تطبيقه (leaders-api: eco.join)، وربط ما أكّده';
comment on function public.eco_leave(text) is 'خروج من المنظومة (leaders-api: eco.leave): تُفك الروابط وتبقى بيانات كل تطبيق فيه';
comment on function public.eco_admin_tool(text) is 'صورة أداة واحدة للإدارة (admin-api: eco-tool): أعداد وحالات، بلا محتوى. قراءة فقط';

revoke all on function public.eco_ref(text, text) from public, anon, authenticated;
revoke all on function public.eco_member_state(text) from public, anon, authenticated;
revoke all on function public.eco_join(text, text, text, text[]) from public, anon, authenticated;
revoke all on function public.eco_leave(text) from public, anon, authenticated;
revoke all on function public.eco_admin_tool(text) from public, anon, authenticated;
grant execute on function public.eco_ref(text, text) to service_role;
grant execute on function public.eco_member_state(text) to service_role;
grant execute on function public.eco_join(text, text, text, text[]) to service_role;
grant execute on function public.eco_leave(text) to service_role;
grant execute on function public.eco_admin_tool(text) to service_role;

insert into leaders.schema_migrations (name) values ('20261201510000_ecosystem_gateway') on conflict do nothing;
