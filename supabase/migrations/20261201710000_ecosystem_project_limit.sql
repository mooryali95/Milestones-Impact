-- ════════════════════════════════════════════════════════════════
-- المنظومة، المرحلة 2 (د1): حد المشاريع في المخطِّط وSSPDF، وطلب الترقية (قرار المالك 2026-12-01)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant admin-api (eco-upgrades) يتحمل غياب الجدولين والدوال فلا يظهر قسم طلبات الترقية، والأداتان تعملان قبله بلا حد كما كانتا
-- خمسة مشاريع يملكها الحساب مجانًا في كل أداة، وما فوقها بقرار المالك من الإدارة لكل حساب.
--   eco_quotas            حد حساب في أداة حين يُرفع عن الافتراضي. غياب الصف يعني الافتراضي (5)
--   eco_upgrade_requests  طلب ترقية من صاحب الحساب، يقرره المالك من تبويب «المنظومة»
-- الحد يُفرض في القاعدة عند الإنشاء (زناد)، فلا يُتجاوز من المتصفح. لا يمس مشروعًا قائمًا: من تجاوز الحد اليوم يحتفظ
-- بمشاريعه كلها ويعدّلها، ولا ينشئ جديدًا حتى يُرفع حده. دور المالك في المخطِّط خارج الحد، وكذلك حسابات اللوحة ومشاريعها.
-- البريد مفتاح الحساب بين الأداتين (بحروف صغيرة)، كما في باقي جداول المنظومة.

create table if not exists public.eco_quotas (
  email text not null,
  app text not null references public.eco_apps(key),
  project_limit integer not null,
  granted_by text,
  granted_at timestamptz not null default now(),
  constraint eco_quotas_pkey primary key (email, app),
  constraint eco_quotas_email_lower_chk check (email = lower(email)),
  constraint eco_quotas_limit_chk check (project_limit between 1 and 1000)
);
comment on table public.eco_quotas is 'حد مشاريع حساب في أداة حين يُرفع عن الافتراضي (5). يكتبه المالك من الإدارة';

create table if not exists public.eco_upgrade_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  app text not null references public.eco_apps(key),
  used integer not null default 0,
  status text not null default 'pending',
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text,
  constraint eco_upgrade_requests_email_lower_chk check (email = lower(email)),
  constraint eco_upgrade_requests_status_chk check (status in ('pending', 'granted', 'declined'))
);
create unique index if not exists eco_upgrade_requests_one_pending on public.eco_upgrade_requests (email, app) where status = 'pending';
comment on table public.eco_upgrade_requests is 'طلبات ترقية حد المشاريع: طلب معلّق واحد لكل حساب في كل أداة';

alter table public.eco_quotas enable row level security;
alter table public.eco_upgrade_requests enable row level security;
revoke all on public.eco_quotas from anon, authenticated;
revoke all on public.eco_upgrade_requests from anon, authenticated;

-- الحد الساري لحساب في أداة
create or replace function public.eco_project_limit(p_email text, p_app text)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select coalesce((select q.project_limit from public.eco_quotas q where q.email = lower(btrim(coalesce(p_email, ''))) and q.app = p_app), 5);
$function$;

-- عدد ما يملكه الحساب في أداة. المخطِّط: مشاريعه الأصلية (لا ما أتى من اللوحة). SSPDF: المشاريع التي هو مديرها
create or replace function public.eco_projects_used(p_email text, p_app text)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_n integer := 0;
begin
  if p_app = 'planner' then
    select count(*) into v_n from public.planner_projects pp join public.planner_profiles pr on pr.id = pp.owner
    where lower(pr.email) = v_e and pp.origin = 'native';
  elsif p_app = 'sspdf' and to_regclass('sspdf.project_members') is not null then
    execute 'select count(distinct project_id) from sspdf.project_members where role = ''admin'' and lower(email) = $1' into v_n using v_e;
  end if;
  return coalesce(v_n, 0);
end
$function$;

-- زناد المخطِّط: قبل إدراج مشروع جديد. الحفظ المتكرر لمشروع قائم (upsert) ليس إنشاءً فيمر
create or replace function public.eco_planner_project_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_role text;
  v_email text;
  v_limit integer;
begin
  if new.origin is distinct from 'native' then return new; end if;
  if exists (select 1 from public.planner_projects p where p.id = new.id) then return new; end if;
  select role, lower(email) into v_role, v_email from public.planner_profiles where id = new.owner;
  if v_role is distinct from 'member' then return new; end if;
  v_limit := public.eco_project_limit(v_email, 'planner');
  if public.eco_projects_used(v_email, 'planner') >= v_limit then
    raise exception 'ECO_PROJECT_LIMIT: بلغت حد المشاريع في حسابك (%). اطلب ترقية لتنشئ مشروعًا جديدًا.', v_limit
      using errcode = 'P0001', hint = 'eco_request_upgrade';
  end if;
  return new;
end
$function$;

drop trigger if exists eco_planner_project_limit on public.planner_projects;
create trigger eco_planner_project_limit before insert on public.planner_projects
  for each row execute function public.eco_planner_project_limit();

-- زناد SSPDF: منشئ المشروع هو أول عضو فيه بدور مدير (create_project_with_admin). من يُدعى مديرًا إلى مشروع قائم لا يُحسب عليه إنشاء
create or replace function public.eco_sspdf_project_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_email text := lower(btrim(coalesce(new.email, '')));
  v_first boolean;
  v_limit integer;
begin
  if new.role is distinct from 'admin' or v_email = '' then return new; end if;
  execute 'select not exists (select 1 from sspdf.project_members where project_id = $1)' into v_first using new.project_id;
  if not v_first then return new; end if;
  v_limit := public.eco_project_limit(v_email, 'sspdf');
  if public.eco_projects_used(v_email, 'sspdf') >= v_limit then
    raise exception 'ECO_PROJECT_LIMIT: بلغت حد المشاريع في حسابك (%). اطلب ترقية لتنشئ مشروعًا جديدًا.', v_limit
      using errcode = 'P0001', hint = 'eco_request_upgrade';
  end if;
  return new;
end
$function$;

-- مخطط sspdf ليس في ترحيلات المستودع (طُبّق يدويًا): الزناد يُنشأ حيث يوجد الجدول
do $$ begin
  if to_regclass('sspdf.project_members') is not null then
    execute 'drop trigger if exists eco_sspdf_project_limit on sspdf.project_members';
    execute 'create trigger eco_sspdf_project_limit before insert on sspdf.project_members for each row execute function public.eco_sspdf_project_limit()';
  end if;
end $$;

-- لصاحب الحساب من داخل أداته (بجلسته في Supabase): حده وما استعمله وهل له طلب معلّق. البريد من جلسته لا من الطلب
create or replace function public.eco_my_quota(p_app text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_e text;
begin
  select lower(email) into v_e from auth.users where id = auth.uid();
  if v_e is null or p_app not in ('planner', 'sspdf') then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'limit', public.eco_project_limit(v_e, p_app), 'used', public.eco_projects_used(v_e, p_app),
    'pending', exists (select 1 from public.eco_upgrade_requests r where r.email = v_e and r.app = p_app and r.status = 'pending'));
end
$function$;

-- طلب ترقية من صاحب الحساب: طلب معلّق واحد، وتكراره بلا أثر
create or replace function public.eco_request_upgrade(p_app text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_e text;
begin
  select lower(email) into v_e from auth.users where id = auth.uid();
  if v_e is null or p_app not in ('planner', 'sspdf') then return jsonb_build_object('ok', false); end if;
  insert into public.eco_upgrade_requests (email, app, used) values (v_e, p_app, public.eco_projects_used(v_e, p_app))
  on conflict (email, app) where status = 'pending' do nothing;
  return public.eco_my_quota(p_app);
end
$function$;

-- للإدارة: الطلبات (المعلّق أولًا) بحد كل حساب وما يستعمله الآن
create or replace function public.eco_upgrades_admin()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'email', r.email, 'app', r.app, 'status', r.status, 'requested_at', r.requested_at,
      'decided_at', r.decided_at, 'decided_by', r.decided_by,
      'used', public.eco_projects_used(r.email, r.app), 'limit', public.eco_project_limit(r.email, r.app))
    order by (r.status = 'pending') desc, r.requested_at desc), '[]'::jsonb)
  from (select * from public.eco_upgrade_requests order by requested_at desc limit 200) r;
$function$;

-- قرار المالك في طلب: منح بحد جديد، أو رفض. المنح يكتب الحد ويغلق الطلب في معاملة واحدة
create or replace function public.eco_upgrade_decide(p_id uuid, p_limit integer, p_by text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_r public.eco_upgrade_requests;
begin
  select * into v_r from public.eco_upgrade_requests where id = p_id and status = 'pending' for update;
  if v_r.id is null then raise exception 'eco_upgrade_decide: لا طلب معلّق بهذا المعرّف' using errcode = '22023'; end if;
  if p_limit is null then
    update public.eco_upgrade_requests set status = 'declined', decided_at = now(), decided_by = p_by where id = p_id;
  else
    if p_limit not between 1 and 1000 then raise exception 'eco_upgrade_decide: حد غير صحيح' using errcode = '22023'; end if;
    insert into public.eco_quotas (email, app, project_limit, granted_by) values (v_r.email, v_r.app, p_limit, p_by)
    on conflict (email, app) do update set project_limit = excluded.project_limit, granted_by = excluded.granted_by, granted_at = now();
    update public.eco_upgrade_requests set status = 'granted', decided_at = now(), decided_by = p_by where id = p_id;
  end if;
  return public.eco_upgrades_admin();
end
$function$;

comment on function public.eco_project_limit(text, text) is 'الحد الساري لمشاريع حساب في أداة (الافتراضي 5)';
comment on function public.eco_projects_used(text, text) is 'عدد المشاريع التي يملكها حساب في أداة';
comment on function public.eco_my_quota(text) is 'حد صاحب الجلسة في أداته وما استعمله (يستدعيها عميل المخطِّط وSSPDF)';
comment on function public.eco_request_upgrade(text) is 'طلب ترقية حد المشاريع من صاحب الجلسة (يستدعيها عميل المخطِّط وSSPDF)';
comment on function public.eco_upgrades_admin() is 'طلبات الترقية للإدارة (admin-api: eco-upgrades)';
comment on function public.eco_upgrade_decide(uuid, integer, text) is 'قرار المالك في طلب ترقية (admin-api: eco-upgrade-decide)';

revoke all on function public.eco_project_limit(text, text) from public, anon, authenticated;
revoke all on function public.eco_projects_used(text, text) from public, anon, authenticated;
revoke all on function public.eco_planner_project_limit() from public, anon, authenticated;
revoke all on function public.eco_sspdf_project_limit() from public, anon, authenticated;
revoke all on function public.eco_upgrades_admin() from public, anon, authenticated;
revoke all on function public.eco_upgrade_decide(uuid, integer, text) from public, anon, authenticated;
revoke all on function public.eco_my_quota(text) from public, anon;
revoke all on function public.eco_request_upgrade(text) from public, anon;
grant execute on function public.eco_project_limit(text, text) to service_role;
grant execute on function public.eco_projects_used(text, text) to service_role;
grant execute on function public.eco_upgrades_admin() to service_role;
grant execute on function public.eco_upgrade_decide(uuid, integer, text) to service_role;
grant execute on function public.eco_my_quota(text) to authenticated, service_role;
grant execute on function public.eco_request_upgrade(text) to authenticated, service_role;

insert into leaders.schema_migrations (name) values ('20261201710000_ecosystem_project_limit') on conflict do nothing;
