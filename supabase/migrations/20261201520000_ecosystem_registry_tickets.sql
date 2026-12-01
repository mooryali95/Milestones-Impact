-- ════════════════════════════════════════════════════════════════
-- المنظومة، المرحلة 2 (الجزء أ): سجل المنتجات، وتذكرة العبور بين الأدوات (قرار المالك 2026-12-01)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant leaders-api (eco.state وeco.ticket وeco.redeem) وadmin-api (eco-apps) تتحمل غياب الجدولين والدوال: قبلها تعرض صفحة المنظومة أدواتها الأربع كما كانت بلا عبور، ولا يظهر قسم المنصات في الإدارة
--   eco_apps     سجل منتجات المنظومة: المصدر الواحد لأسمائها وعناوينها وبوابة كل منها (مجاني، مع البرنامج، باشتراك) وهل هي موصولة.
--                منتج جديد = صف جديد هنا، وفرع له في eco_ref. الفصل من الإدارة يوقف ظهوره وعبوره ولا يحذف شيئًا.
--   eco_tickets  تذاكر العبور: بصمة التذكرة وحدها (لا نصها)، لعضو واحد وأداة واحدة، عمرها 60 ثانية وتُحرق عند أول استعمال.
-- المدفوع يبقى مدفوعًا والمجاني مجانيًا: التذكرة تثبت الهوية فقط، واستحقاق الأداة يُفحص عند الإصدار ويُحمل معها.
-- الجدولان للدوال وحدها (service_role): RLS مفعّلة بلا سياسات، ولا منح لـ anon ولا authenticated.

create table if not exists public.eco_apps (
  key text primary key,
  name_ar text not null,
  about_ar text not null default '',
  url text not null,
  gate text not null,
  sso boolean not null default false,
  latin boolean not null default false,
  connected boolean not null default true,
  sort integer not null default 100,
  changed_at timestamptz,
  changed_by text,
  constraint eco_apps_key_chk check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  constraint eco_apps_gate_chk check (gate in ('home', 'free', 'program', 'subscription')),
  constraint eco_apps_url_chk check (url ~ '^https://')
);
comment on table public.eco_apps is 'سجل منتجات المنظومة: الاسم والعنوان والبوابة وحال الوصل. منتج جديد صف جديد';
comment on column public.eco_apps.gate is 'home مصدر الهوية، free مفتوح لكل عضو، program مجانًا لمن في البرنامج أو أنهاه، subscription باشتراك';
comment on column public.eco_apps.sso is 'الأداة تستقبل تذكرة العبور. قبله تُفتح بدخولها المعتاد';
comment on column public.eco_apps.connected is 'موصول بالمنظومة. الفصل يوقف ظهوره وعبوره، ولا يمس حساباته ولا بياناته ولا روابط أعضائه';

insert into public.eco_apps (key, name_ar, about_ar, url, gate, sso, latin, sort) values
  ('leaders', 'القادة', 'برنامجك ومبادرتك وشهادتك.', 'https://leaders.sunkvalue.com', 'home', false, false, 10),
  ('planner', 'المخطِّط', 'جدولة المشروع والمسار الحرج والموارد.', 'https://planner.sunkvalue.com', 'program', false, false, 20),
  ('sspdf', 'SSPDF', 'قرار محفظة الخدمات بالمعايير والمخاطر.', 'https://sspdf.sunkvalue.com', 'program', false, true, 30),
  ('matrix', 'مصفوفة التأثير', 'من الهوية الحالية إلى الهوية الاعتبارية الجديدة، في أربع مراحل.', 'https://matrix.sunkvalue.com', 'subscription', false, false, 40)
on conflict (key) do nothing;

-- قائمة التطبيقات كانت قيدًا حرفيًا في جدولي العضوية والروابط: تصير مرجعًا إلى السجل، فلا يُعدَّل قيد عند كل منتج جديد
alter table public.eco_members drop constraint if exists eco_members_origin_app_chk;
alter table public.eco_links drop constraint if exists eco_links_app_chk;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'eco_members_origin_app_fkey') then
    alter table public.eco_members add constraint eco_members_origin_app_fkey foreign key (origin_app) references public.eco_apps(key);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'eco_links_app_fkey') then
    alter table public.eco_links add constraint eco_links_app_fkey foreign key (app) references public.eco_apps(key);
  end if;
end $$;

create table if not exists public.eco_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_hash text not null,
  member_id uuid not null references public.eco_members(id) on delete cascade,
  app text not null references public.eco_apps(key),
  entitled boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  constraint eco_tickets_hash_key unique (ticket_hash)
);
create index if not exists eco_tickets_member_idx on public.eco_tickets (member_id, created_at desc);
comment on table public.eco_tickets is 'تذاكر العبور بين الأدوات: بصمة فقط، لمرة واحدة، قصيرة العمر';
comment on column public.eco_tickets.entitled is 'استحقاق الأداة لحظة الإصدار (من حالة العضو في البرنامج): يُحمل إلى الاستبدال فلا يُسأل عنه المتصفح';

alter table public.eco_apps enable row level security;
alter table public.eco_tickets enable row level security;
revoke all on public.eco_apps from anon, authenticated;
revoke all on public.eco_tickets from anon, authenticated;

-- الانضمام يقبل أي تطبيق في السجل (كان قائمة حرفية)، والمفصول لا يُربط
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
  if not exists (select 1 from public.eco_apps a where a.key = p_app and a.connected) then raise exception 'eco_join: تطبيق غير موصول' using errcode = '22023'; end if;
  insert into public.eco_members (email, origin_app, origin_via) values (v_e, p_app, 'self')
  on conflict (email) do update
    set joined_at = case when public.eco_members.left_at is null then public.eco_members.joined_at else now() end, left_at = null
  returning id into v_id;
  foreach v_app in array array_prepend(p_app, coalesce(p_links, '{}')) loop
    if not exists (select 1 from public.eco_apps a where a.key = v_app and a.connected) then continue; end if;
    v_ref := case when v_app = p_app then p_ref else public.eco_ref(v_e, v_app) end;
    if v_ref is null then continue; end if;
    begin
      insert into public.eco_links (member_id, app, ref) values (v_id, v_app, v_ref)
      on conflict (member_id, app) do update set ref = excluded.ref;
    exception when unique_violation then
      null;
    end;
  end loop;
  return public.eco_member_state(v_e);
end
$function$;

-- حال العضو ومعه أدوات المنظومة الموصولة من السجل، وأين وُجد حسابه في كل منها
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
    'found', coalesce((select jsonb_object_agg(a.key, public.eco_ref(v_e, a.key) is not null) from public.eco_apps a where a.connected and a.gate <> 'home'), '{}'::jsonb),
    'links', coalesce((select jsonb_agg(l.app order by l.app) from public.eco_links l join public.eco_apps a on a.key = l.app and a.connected
                       where l.member_id = v_m.id and v_m.left_at is null), '[]'::jsonb),
    'apps', coalesce((select jsonb_agg(jsonb_build_object('key', a.key, 'name', a.name_ar, 'about', a.about_ar, 'url', a.url, 'gate', a.gate, 'sso', a.sso, 'latin', a.latin) order by a.sort, a.key)
                      from public.eco_apps a where a.connected), '[]'::jsonb));
end
$function$;

-- السجل كاملًا للإدارة: الموصول والمفصول، وعدد الأعضاء المربوطين بكل منتج
create or replace function public.eco_apps_admin()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select coalesce(jsonb_agg(jsonb_build_object('key', a.key, 'name', a.name_ar, 'url', a.url, 'gate', a.gate, 'sso', a.sso, 'latin', a.latin, 'connected', a.connected,
      'changed_at', a.changed_at, 'changed_by', a.changed_by,
      'links', (select count(*) from public.eco_links l join public.eco_members m on m.id = l.member_id and m.left_at is null where l.app = a.key)) order by a.sort, a.key), '[]'::jsonb)
  from public.eco_apps a;
$function$;

-- وصل منتج أو فصله. مصدر الهوية لا يُفصل. الفصل لا يحذف رابطًا ولا حسابًا: يوقف الظهور والعبور، ويحرق ما لم يُستعمل من تذاكره
create or replace function public.eco_app_set(p_key text, p_connected boolean, p_by text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_gate text;
begin
  select gate into v_gate from public.eco_apps where key = p_key;
  if v_gate is null then raise exception 'eco_app_set: منتج غير معروف' using errcode = '22023'; end if;
  if v_gate = 'home' and not p_connected then raise exception 'eco_app_set: مصدر الهوية لا يُفصل' using errcode = '22023'; end if;
  update public.eco_apps set connected = p_connected, changed_at = now(), changed_by = p_by where key = p_key and connected is distinct from p_connected;
  if not p_connected then update public.eco_tickets set used_at = now() where app = p_key and used_at is null; end if;
  return public.eco_apps_admin();
end
$function$;

-- إصدار تذكرة: لعضو قائم، ولأداة موصولة تستقبل التذاكر. لا أكثر من 10 تذاكر للعضو في 10 دقائق. يعيد سبب الرفض لا استثناء
create or replace function public.eco_ticket_issue(p_email text, p_app text, p_hash text, p_entitled boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
  v_app public.eco_apps;
begin
  if coalesce(p_hash, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  select id into v_id from public.eco_members where email = v_e and left_at is null;
  if v_id is null then return jsonb_build_object('ok', false, 'reason', 'not_member'); end if;
  select * into v_app from public.eco_apps where key = p_app;
  if v_app.key is null or not v_app.connected then return jsonb_build_object('ok', false, 'reason', 'disconnected'); end if;
  if not v_app.sso then return jsonb_build_object('ok', false, 'reason', 'no_sso', 'url', v_app.url); end if;
  -- بلا استحقاق لا يعبر إلا من له حساب قائم في الأداة (يعبر بحسابه كما هو)
  if not coalesce(p_entitled, false) and public.eco_ref(v_e, p_app) is null then return jsonb_build_object('ok', false, 'reason', 'not_entitled', 'url', v_app.url); end if;
  if (select count(*) from public.eco_tickets where member_id = v_id and created_at > now() - interval '10 minutes') >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'rate');
  end if;
  delete from public.eco_tickets where expires_at < now() - interval '1 day';
  insert into public.eco_tickets (ticket_hash, member_id, app, entitled, expires_at) values (p_hash, v_id, p_app, coalesce(p_entitled, false), now() + interval '60 seconds');
  return jsonb_build_object('ok', true, 'url', v_app.url);
end
$function$;

-- استبدال تذكرة: تُحرق ذرّيًا في جملة واحدة، فلا يستبدلها طلبان. تعيد بريد صاحبها واستحقاقه لحظة الإصدار
create or replace function public.eco_ticket_redeem(p_hash text, p_app text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_member uuid;
  v_entitled boolean;
  v_email text;
begin
  update public.eco_tickets t set used_at = now()
  where t.ticket_hash = p_hash and t.app = p_app and t.used_at is null and t.expires_at > now()
    and exists (select 1 from public.eco_apps a where a.key = t.app and a.connected and a.sso)
  returning t.member_id, t.entitled into v_member, v_entitled;
  if v_member is null then return jsonb_build_object('ok', false); end if;
  select email into v_email from public.eco_members where id = v_member and left_at is null;
  if v_email is null then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'email', v_email, 'entitled', v_entitled);
end
$function$;

-- حساب المخطِّط للعابر: المستحق بلا حساب معتمد يُعتمد حسابه (قرار المالك)، وغير المستحق يعبر بحسابه المعتمد وحده.
-- تعيد: approved يعبر، create لا حساب دخول له بعد والمستحق يُنشأ له، denied لا يعبر
create or replace function public.eco_planner_account(p_email text, p_entitled boolean)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_uid uuid;
  v_status text;
begin
  select id into v_uid from auth.users where lower(email) = v_e order by created_at limit 1;
  if v_uid is null then return case when coalesce(p_entitled, false) then 'create' else 'denied' end; end if;
  select status into v_status from public.planner_profiles where id = v_uid;
  if v_status = 'approved' then return 'approved'; end if;
  if not coalesce(p_entitled, false) or v_status = 'rejected' then return 'denied'; end if;
  insert into public.planner_profiles (id, email, status, role, approved_at) values (v_uid, v_e, 'approved', 'member', now())
  on conflict (id) do update set status = 'approved', approved_at = now() where public.planner_profiles.status = 'pending';
  return 'approved';
end
$function$;

-- حساب الدخول للعابر إلى أداة بلا اعتماد حسابات (SSPDF: صاحب الحساب ينشئ مشروعه ويدعو من يشاء).
-- تعيد: exists له حساب دخول فيعبر به، create لا حساب له والمستحق يُنشأ له، denied لا يعبر
create or replace function public.eco_auth_account(p_email text, p_entitled boolean)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select case
    when btrim(coalesce(p_email, '')) = '' then 'denied'
    when exists (select 1 from auth.users u where lower(u.email) = lower(btrim(p_email))) then 'exists'
    when coalesce(p_entitled, false) then 'create'
    else 'denied' end;
$function$;

comment on function public.eco_apps_admin() is 'سجل منتجات المنظومة للإدارة (admin-api: eco-apps)';
comment on function public.eco_app_set(text, boolean, text) is 'وصل منتج بالمنظومة أو فصله (admin-api: eco-app-set). لا يحذف شيئًا';
comment on function public.eco_ticket_issue(text, text, text, boolean) is 'إصدار تذكرة عبور لعضو (leaders-api: eco.ticket)';
comment on function public.eco_ticket_redeem(text, text) is 'استبدال تذكرة عبور مرة واحدة (leaders-api: eco.redeem)';
comment on function public.eco_planner_account(text, boolean) is 'حال حساب المخطِّط للعابر، واعتماد حساب المستحق (leaders-api: eco.redeem)';
comment on function public.eco_auth_account(text, boolean) is 'حال حساب الدخول للعابر إلى أداة بلا اعتماد حسابات (leaders-api: eco.redeem)';

revoke all on function public.eco_apps_admin() from public, anon, authenticated;
revoke all on function public.eco_app_set(text, boolean, text) from public, anon, authenticated;
revoke all on function public.eco_ticket_issue(text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.eco_ticket_redeem(text, text) from public, anon, authenticated;
revoke all on function public.eco_planner_account(text, boolean) from public, anon, authenticated;
revoke all on function public.eco_auth_account(text, boolean) from public, anon, authenticated;
grant execute on function public.eco_apps_admin() to service_role;
grant execute on function public.eco_app_set(text, boolean, text) to service_role;
grant execute on function public.eco_ticket_issue(text, text, text, boolean) to service_role;
grant execute on function public.eco_ticket_redeem(text, text) to service_role;
grant execute on function public.eco_planner_account(text, boolean) to service_role;
grant execute on function public.eco_auth_account(text, boolean) to service_role;

-- إدارة الوصل والفصل للمدير العام (ECO:manage): يملكها ضمنًا، ويُسجَّل الصف ليُمنح لغيره بمثله
insert into public.admin_role_permissions (role_id, system, permission)
select 'super_admin', 'ECO', 'manage' where exists (select 1 from public.admin_roles where id = 'super_admin')
on conflict do nothing;

insert into leaders.schema_migrations (name) values ('20261201520000_ecosystem_registry_tickets') on conflict do nothing;
