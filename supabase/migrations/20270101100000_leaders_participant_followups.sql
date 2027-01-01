-- deploy-gate: tolerant قبله لا يظهر «موعد متابعة» في ملف المشارك ولا في الرئيسية (ready=false)، وحفظه يرد بأنه غير متاح بعد، وكل ما عداه كما هو
-- ════════════════════════════════════════════════════════════════
-- «موعد متابعة» على مشارك بعينه (اعتماد المالك 2026-12-31): سطر ويوم، يراه كاتبه في رئيسيته يوم موعده
-- ════════════════════════════════════════════════════════════════
-- الصف عمل قائم لا سجل: يُحذف حين يُنجز، وما نُسي يُحذف بعد 30 يومًا من موعده (purge في system.ts)، ويُحذف مع المشارك.
-- author: بريد حساب الإدارة مصغّرًا. بلا مرجع أجنبي لأن admin_users في مخطط public.
-- بلا قيد فريد على (المشارك، الكاتب): دمج حسابين لشخص واحد ينقل الموعدين معًا ولا يُسقط أحدهما (merge_participants).
-- التراجع: drop table leaders.participant_followups;

create table if not exists leaders.participant_followups (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references leaders.participants(id) on delete cascade,
  author          text not null check (author = lower(author) and char_length(author) between 3 and 254),
  body            text not null check (char_length(btrim(body)) between 3 and 200),
  due_on          date not null,
  created_at      timestamptz not null default now()
);
create index if not exists participant_followups_author_idx on leaders.participant_followups (author, due_on);
create index if not exists participant_followups_participant_idx on leaders.participant_followups (participant_id);

alter table leaders.participant_followups enable row level security;
revoke all on leaders.participant_followups from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant all on leaders.participant_followups to service_role;
end if; end $$;

comment on table leaders.participant_followups is 'موعد متابعة كتبه مدير على مشارك: للإدارة وحدها، ويُحذف حين يُنجز أو بعد 30 يومًا من موعده';

insert into leaders.schema_migrations (name) values ('20270101100000_leaders_participant_followups') on conflict do nothing;
