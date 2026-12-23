-- deploy-gate: tolerant قبله لا تظهر بطاقة «تقويم رحلتي» ولا سؤالا ما بعد السبرنت، ولا خلاصتهما على اللوحة، وكل ما عداها يعمل كما كان
-- ════════════════════════════════════════════════════════════════
-- تقويم المشارك، ورأيه بنقرتين بعد كل سبرنت (دفعات الرحلة الثلاث، اعتماد المالك 2026-12-23)
-- ════════════════════════════════════════════════════════════════
-- participant_calendar_links: كجدول المدير (20261222130000). لا يُخزَّن الرابط ولا الرمز، بل رقم نسخته وهل هو مفعّل وآخر قراءة.
-- sprint_pulse: هل سيستعمل ما بناه (1 نعم، 2 بعضه، 3 لا)، وكم أخذ منه (1 أقل من ساعتين، 2 إلى أربع، 3 إلى ست، 4 أكثر).
-- program_version_id نسخة البرنامج التي أجاب عنها: يبقى مفتاح السبرنت ويتبدل محتواه، فلا يُنسب رأي قديم إلى محتوى جديد.
-- كلاهما اختياري، ولا نص حرًا، ولا يُقرأ إلا مجمَّعًا على لوحة البناء من خمسة فأكثر.
-- التراجع: drop table leaders.sprint_pulse; drop table leaders.participant_calendar_links;

create table if not exists leaders.participant_calendar_links (
  participant_id uuid primary key references leaders.participants(id) on delete cascade,
  version        integer not null default 1 check (version > 0),
  active         boolean not null default true,
  last_read_at   timestamptz,
  updated_at     timestamptz not null default now()
);

create table if not exists leaders.sprint_pulse (
  participant_id uuid not null references leaders.participants(id) on delete cascade,
  program_id     uuid not null references leaders.programs(id) on delete cascade,
  stage_key      text not null,
  useful         smallint check (useful between 1 and 3),
  hours          smallint check (hours between 1 and 4),
  program_version_id uuid references leaders.program_versions(id) on delete set null,
  updated_at     timestamptz not null default now(),
  primary key (participant_id, program_id, stage_key)
);
create index if not exists sprint_pulse_program_idx on leaders.sprint_pulse (program_id, stage_key);

alter table leaders.participant_calendar_links enable row level security;
alter table leaders.sprint_pulse enable row level security;
revoke all on leaders.participant_calendar_links, leaders.sprint_pulse from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant all on leaders.participant_calendar_links, leaders.sprint_pulse to service_role;
end if; end $$;

comment on table leaders.participant_calendar_links is 'رابط تقويم كل مشارك: رقم نسخته وهل هو مفعّل وآخر قراءة، بلا الرابط نفسه';
comment on table leaders.sprint_pulse is 'رأي المشارك الاختياري بعد السبرنت: يُقرأ مجمَّعًا وحده، ولا يدخل تقييمه ولا يصل جهته ولا مستشاره';

insert into leaders.schema_migrations (name) values ('20261223100000_leaders_my_calendar_sprint_pulse') on conflict do nothing;
