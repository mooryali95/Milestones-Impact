-- deploy-gate: tolerant قبله لا يعمل «أرسل تنبيهًا» في مركز البريد (يقول إن سجله ينتظر ترحيله ولا يرسل)، وكل ما عداه كما كان
-- المرحلة ب من تصور التنبيهات: تنبيه تكتبه الإدارة لشخص أو دفعة أو مجموعة أو جهة، وسجله الواحد: من أرسل، ولمن، وبأي قناة.
-- لا اسم ولا بريد مستلم في السجل: معرّفه وحده، ويُحذف بحذف حسابه. ويُحذف السجل كله مع سجل البريد (system.ts purge).

create table if not exists leaders.admin_broadcasts (
  id             uuid primary key default gen_random_uuid(),
  request_id     uuid not null unique,
  sent_by        text not null,
  audience_kind  text not null check (audience_kind in ('people', 'cohort', 'group', 'org')),
  audience_label text check (char_length(audience_label) <= 200),
  channel        text not null check (channel in ('both', 'platform', 'email')),
  title          text not null check (char_length(title) between 1 and 100),
  body           text not null check (char_length(body) between 1 and 500),
  target         text check (char_length(target) <= 40),
  recipients     integer not null default 0 check (recipients >= 0),
  created_at     timestamptz not null default now(),
  finished_at    timestamptz
);
create index if not exists admin_broadcasts_recent on leaders.admin_broadcasts (created_at desc);

create table if not exists leaders.admin_broadcast_recipients (
  broadcast_id   uuid not null references leaders.admin_broadcasts(id) on delete cascade,
  participant_id uuid not null references leaders.participants(id) on delete cascade,
  result         text check (result in ('sent', 'queued', 'platform', 'muted', 'failed')),
  primary key (broadcast_id, participant_id)
);
create index if not exists admin_broadcast_recipients_person on leaders.admin_broadcast_recipients (participant_id);

alter table leaders.admin_broadcasts enable row level security;
alter table leaders.admin_broadcast_recipients enable row level security;
revoke all on leaders.admin_broadcasts, leaders.admin_broadcast_recipients from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant all on leaders.admin_broadcasts, leaders.admin_broadcast_recipients to service_role; end if; end $$;
comment on table leaders.admin_broadcasts is 'سجل التنبيهات التي كتبتها الإدارة: المرسل والجمهور والقناة والنص. finished_at فارغ: ما زال يُرسل';
comment on table leaders.admin_broadcast_recipients is 'مستلمو كل تنبيه ونتيجة كل منهم. result فارغ: لم يصل دوره';

insert into leaders.schema_migrations (name) values ('20261224100000_leaders_admin_broadcasts') on conflict do nothing;
