-- deploy-gate: tolerant قبله تعمل الدوال كما كانت: الدالة القديمة تتجاهل حقول العدّ الزائدة، فيُسجَّل الزمن بلا عدد الاستعلامات
-- المرحلة أ من تصور السرعة: عدد استعلامات القاعدة لكل فعل ومجموع زمنها وأكثر ما بلغه طلب واحد.
-- أعداد وأزمنة وحدها: لا نص استعلام ولا جدول ولا مستخدم.

alter table leaders.action_timings
  add column if not exists db_n   bigint not null default 0,
  add column if not exists db_ms  bigint not null default 0,
  add column if not exists db_max integer not null default 0;
comment on column leaders.action_timings.db_n is 'مجموع استعلامات القاعدة في طلبات هذا الفعل في هذه الساعة';
comment on column leaders.action_timings.db_ms is 'مجموع زمن تلك الاستعلامات (قد يفوق زمن الطلب حين تجري معًا)';
comment on column leaders.action_timings.db_max is 'أكثر ما بلغه طلب واحد من الاستعلامات';

create or replace function leaders.action_timings_add(p_rows jsonb) returns void
  language sql set search_path to '' as $$
  insert into leaders.action_timings as t (hour, action, n, errors, sum_ms, max_ms, over_800, over_1500, over_3000, cold, cold_ms, db_n, db_ms, db_max)
  select date_trunc('hour', r.hour), left(r.action, 80), greatest(r.n, 0), greatest(r.errors, 0), greatest(r.sum_ms, 0), greatest(r.max_ms, 0),
         greatest(r.over_800, 0), greatest(r.over_1500, 0), greatest(r.over_3000, 0), greatest(r.cold, 0), greatest(r.cold_ms, 0),
         greatest(r.db_n, 0), greatest(r.db_ms, 0), greatest(r.db_max, 0)
  from jsonb_to_recordset(p_rows) as r(hour timestamptz, action text, n integer, errors integer, sum_ms bigint, max_ms integer,
                                       over_800 integer, over_1500 integer, over_3000 integer, cold integer, cold_ms bigint,
                                       db_n bigint, db_ms bigint, db_max integer)
  where r.action is not null and r.action <> '' and r.hour is not null
  on conflict (hour, action) do update set
    n = t.n + excluded.n, errors = t.errors + excluded.errors, sum_ms = t.sum_ms + excluded.sum_ms,
    max_ms = greatest(t.max_ms, excluded.max_ms), over_800 = t.over_800 + excluded.over_800,
    over_1500 = t.over_1500 + excluded.over_1500, over_3000 = t.over_3000 + excluded.over_3000,
    cold = t.cold + excluded.cold, cold_ms = t.cold_ms + excluded.cold_ms,
    db_n = t.db_n + excluded.db_n, db_ms = t.db_ms + excluded.db_ms, db_max = greatest(t.db_max, excluded.db_max);
$$;
revoke all on function leaders.action_timings_add(jsonb) from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function leaders.action_timings_add(jsonb) to service_role; end if; end $$;

insert into leaders.schema_migrations (name) values ('20261222120000_leaders_action_timings_db') on conflict do nothing;
