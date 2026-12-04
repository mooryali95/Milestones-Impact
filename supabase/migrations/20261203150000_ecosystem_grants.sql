-- ════════════════════════════════════════════════════════════════
-- المنظومة، المرحلة 6أ: سجل منح الأدوات (قرار المالك 2026-12-03)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant leaders-api (eco.ts) وadmin-api (eco-grants) يتحملان غياب الجدول والدوال: الاستحقاق يبقى من البرنامج وحده ولا يظهر قسم المنح
-- استحقاق أداة = اعتماد المسار في البرنامج (يُشتق ولا يُخزَّن، كما كان) أو منحة سارية من هذا السجل.
--   eco_grants  صف واحد لكل حساب في كل أداة. source: grant بقرار المالك من الإدارة، paid لاشتراك مدفوع (المرحلة 6ب، بلا ترحيل ثانٍ).
-- لا يُنسخ من بيانات صاحب الحساب شيء: البريد مفتاح الحساب بحروف صغيرة كما في باقي جداول المنظومة.
-- المنح لأداة يُعبر إليها بتذكرة وحدها (sso)، فالاستحقاق يُفرض حيث نملك فرضه. السحب حذف الصف، وأثره في سجل التدقيق.
-- السحب لا يحذف حسابًا قائمًا في الأداة ولا مشروعًا: من عبر وصار له حساب يبقى حسابه، كما في فصل المنصة.

create table if not exists public.eco_grants (
  email text not null,
  app text not null references public.eco_apps(key),
  source text not null default 'grant',
  granted_by text,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  constraint eco_grants_pkey primary key (email, app),
  constraint eco_grants_email_lower_chk check (email = lower(email)),
  constraint eco_grants_email_shape_chk check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and length(email) <= 254),
  constraint eco_grants_source_chk check (source in ('grant', 'paid'))
);
comment on table public.eco_grants is 'منح الأدوات: حساب مُنح أداة بقرار المالك أو باشتراك مدفوع. غياب الصف يعني أن الاستحقاق من البرنامج وحده';

alter table public.eco_grants enable row level security;
revoke all on public.eco_grants from anon, authenticated;

-- الأدوات الممنوحة لحساب الآن: السارية وحدها، ولأداة موصولة
create or replace function public.eco_granted(p_email text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select coalesce(jsonb_agg(g.app order by g.app), '[]'::jsonb)
  from public.eco_grants g join public.eco_apps a on a.key = g.app and a.connected
  where g.email = lower(btrim(coalesce(p_email, ''))) and (g.expires_at is null or g.expires_at > now());
$function$;

-- للإدارة: المنح كلها، الساري أولًا ثم الأحدث
create or replace function public.eco_grants_admin()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select coalesce(jsonb_agg(jsonb_build_object('email', g.email, 'app', g.app, 'source', g.source, 'granted_by', g.granted_by, 'granted_at', g.granted_at,
      'expires_at', g.expires_at, 'active', (g.expires_at is null or g.expires_at > now()))
    order by (g.expires_at is null or g.expires_at > now()) desc, g.granted_at desc), '[]'::jsonb)
  from (select * from public.eco_grants order by granted_at desc limit 500) g;
$function$;

-- منح أداة لحساب، أو تجديد منحته. لأداة موصولة يُعبر إليها بتذكرة وليست مجانية للجميع ولا مصدر الهوية
create or replace function public.eco_grant_set(p_email text, p_app text, p_by text, p_expires timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_app public.eco_apps;
begin
  select * into v_app from public.eco_apps where key = p_app;
  if v_app.key is null or not v_app.connected or not v_app.sso or v_app.gate in ('home', 'free') then
    raise exception 'eco_grant_set: أداة لا تُمنح' using errcode = '22023';
  end if;
  if p_expires is not null and p_expires <= now() then raise exception 'eco_grant_set: تاريخ انتهاء مضى' using errcode = '22023'; end if;
  insert into public.eco_grants (email, app, source, granted_by, expires_at) values (v_e, p_app, 'grant', p_by, p_expires)
  on conflict (email, app) do update set source = 'grant', granted_by = excluded.granted_by, granted_at = now(), expires_at = excluded.expires_at;
  return public.eco_grants_admin();
end
$function$;

-- سحب منحة: حذف صفها. لا يمس حسابًا ولا مشروعًا في الأداة
create or replace function public.eco_grant_revoke(p_email text, p_app text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  delete from public.eco_grants where email = lower(btrim(coalesce(p_email, ''))) and app = p_app;
  if not found then raise exception 'eco_grant_revoke: لا منحة بهذا الحساب والأداة' using errcode = '22023'; end if;
  return public.eco_grants_admin();
end
$function$;

comment on function public.eco_granted(text) is 'الأدوات الممنوحة لحساب الآن (leaders-api: eco.ts)';
comment on function public.eco_grants_admin() is 'منح الأدوات للإدارة (admin-api: eco-grants)';
comment on function public.eco_grant_set(text, text, text, timestamptz) is 'منح أداة لحساب بقرار المالك (admin-api: eco-grant-set)';
comment on function public.eco_grant_revoke(text, text) is 'سحب منحة أداة (admin-api: eco-grant-revoke)';

revoke all on function public.eco_granted(text) from public, anon, authenticated;
revoke all on function public.eco_grants_admin() from public, anon, authenticated;
revoke all on function public.eco_grant_set(text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.eco_grant_revoke(text, text) from public, anon, authenticated;
grant execute on function public.eco_granted(text) to service_role;
grant execute on function public.eco_grants_admin() to service_role;
grant execute on function public.eco_grant_set(text, text, text, timestamptz) to service_role;
grant execute on function public.eco_grant_revoke(text, text) to service_role;

insert into leaders.schema_migrations (name) values ('20261203150000_ecosystem_grants') on conflict do nothing;
