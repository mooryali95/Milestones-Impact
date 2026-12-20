-- deploy-gate: tolerant قبله تعمل الدوال كما كانت: كتابة زمن الأفعال تُهمل بصمت، والمهمة الساعية تجري بلا سجل ولا قفل (action-timing.ts، cron-run.ts)
-- المرحلة 0 (أرضية القياس): زمن كل فعل مجمّعًا بالساعة، وسجل تشغيل المهمة الساعية وقفلها.
-- أعداد وأزمنة وأسماء أفعال وحدها: لا مستخدم ولا عنوان ولا جسم طلب.

create table if not exists leaders.action_timings (
  hour       timestamptz not null,
  action     text not null check (char_length(action) between 1 and 80),
  n          integer not null default 0,
  errors     integer not null default 0,
  sum_ms     bigint not null default 0,
  max_ms     integer not null default 0,
  over_800   integer not null default 0,
  over_1500  integer not null default 0,
  over_3000  integer not null default 0,
  -- أول طلب تخدمه نسخة جديدة من الدالة (إقلاع بارد): عدده ومجموع زمنه
  cold       integer not null default 0,
  cold_ms    bigint not null default 0,
  primary key (hour, action)
);
alter table leaders.action_timings enable row level security;
revoke all on leaders.action_timings from public, anon, authenticated;
grant all on leaders.action_timings to service_role;
comment on table leaders.action_timings is 'زمن أفعال leaders-api مجمّعًا بالساعة والفعل: أعداد وأزمنة وحدها، ويُحذف ما مضى عليه 90 يومًا';

create or replace function leaders.action_timings_add(p_rows jsonb) returns void
  language sql set search_path to '' as $$
  insert into leaders.action_timings as t (hour, action, n, errors, sum_ms, max_ms, over_800, over_1500, over_3000, cold, cold_ms)
  select date_trunc('hour', r.hour), left(r.action, 80), greatest(r.n, 0), greatest(r.errors, 0), greatest(r.sum_ms, 0), greatest(r.max_ms, 0),
         greatest(r.over_800, 0), greatest(r.over_1500, 0), greatest(r.over_3000, 0), greatest(r.cold, 0), greatest(r.cold_ms, 0)
  from jsonb_to_recordset(p_rows) as r(hour timestamptz, action text, n integer, errors integer, sum_ms bigint, max_ms integer,
                                       over_800 integer, over_1500 integer, over_3000 integer, cold integer, cold_ms bigint)
  where r.action is not null and r.action <> '' and r.hour is not null
  on conflict (hour, action) do update set
    n = t.n + excluded.n, errors = t.errors + excluded.errors, sum_ms = t.sum_ms + excluded.sum_ms,
    max_ms = greatest(t.max_ms, excluded.max_ms), over_800 = t.over_800 + excluded.over_800,
    over_1500 = t.over_1500 + excluded.over_1500, over_3000 = t.over_3000 + excluded.over_3000,
    cold = t.cold + excluded.cold, cold_ms = t.cold_ms + excluded.cold_ms;
$$;
revoke all on function leaders.action_timings_add(jsonb) from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function leaders.action_timings_add(jsonb) to service_role; end if; end $$;

create table if not exists leaders.cron_runs (
  id          bigint generated always as identity primary key,
  job         text not null check (char_length(job) between 1 and 60),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  lease_until timestamptz not null,
  ms          integer,
  -- أسماء الخطوات التي أعادت خطأ في هذا التشغيل
  failed      text[] not null default '{}',
  -- نص خطأ كل خطوة فاشلة، مقصوصًا
  errors      jsonb not null default '{}'::jsonb
);
create index if not exists cron_runs_job_idx on leaders.cron_runs (job, started_at desc);
alter table leaders.cron_runs enable row level security;
revoke all on leaders.cron_runs from public, anon, authenticated;
grant all on leaders.cron_runs to service_role;
comment on table leaders.cron_runs is 'سجل تشغيل المهام الدورية: متى بدأت وانتهت وأي خطواتها فشل. يُحذف ما مضى عليه 30 يومًا';

-- بدء تشغيل: يعيد رقمه، أو NULL إن كان تشغيل سابق للمهمة نفسها ما زال جاريًا ضمن مهلته (فلا يتداخل تشغيلان)
create or replace function leaders.cron_run_begin(p_job text, p_lease_seconds integer) returns bigint
  language plpgsql set search_path to '' as $$
declare
  v_id bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('leaders.cron_run:' || p_job));
  if exists (select 1 from leaders.cron_runs where job = p_job and finished_at is null and lease_until > now()) then
    return null;
  end if;
  insert into leaders.cron_runs (job, lease_until)
    values (p_job, now() + make_interval(secs => least(greatest(p_lease_seconds, 60), 3600)))
    returning id into v_id;
  return v_id;
end $$;
revoke all on function leaders.cron_run_begin(text, integer) from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function leaders.cron_run_begin(text, integer) to service_role; end if; end $$;

-- نهاية تشغيل: يسجّل الفاشل، ويعيد الخطوات التي فشلت في هذا التشغيل والذي قبله ولم تفشل في الذي قبلهما
-- (أي بلغت فشلين متتاليين الآن)، فيُنبَّه لها مرة لا كل ساعة. ويحذف ما انتهت مدة حفظه من الجدولين
create or replace function leaders.cron_run_end(p_id bigint, p_failed text[], p_errors jsonb) returns text[]
  language plpgsql set search_path to '' as $$
declare
  v_job text;
  v_one text[] := '{}';
  v_two text[] := '{}';
begin
  update leaders.cron_runs
     set finished_at = now(), ms = least((extract(epoch from now() - started_at) * 1000)::bigint, 2147483647)::integer,
         failed = coalesce(p_failed, '{}'), errors = coalesce(p_errors, '{}'::jsonb)
   where id = p_id and finished_at is null
   returning job into v_job;
  if v_job is null then return '{}'; end if;
  select coalesce(failed, '{}') into v_one from leaders.cron_runs
   where job = v_job and finished_at is not null and id < p_id order by id desc limit 1;
  select coalesce(failed, '{}') into v_two from leaders.cron_runs
   where job = v_job and finished_at is not null and id < p_id order by id desc offset 1 limit 1;
  delete from leaders.cron_runs where started_at < now() - interval '30 days';
  delete from leaders.action_timings where hour < now() - interval '90 days';
  return array(select s from unnest(coalesce(p_failed, '{}')) as s
               where s = any(coalesce(v_one, '{}')) and not s = any(coalesce(v_two, '{}')));
end $$;
revoke all on function leaders.cron_run_end(bigint, text[], jsonb) from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function leaders.cron_run_end(bigint, text[], jsonb) to service_role; end if; end $$;

insert into leaders.schema_migrations (name) values ('20261220100000_leaders_action_timings_cron_runs') on conflict do nothing;
