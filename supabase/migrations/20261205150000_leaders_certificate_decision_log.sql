-- ════════════════════════════════════════════════════════════════
-- سجل قرار الشهادة (تصور قرار الشهادة، المرحلة 1، قرار المالك 2026-12-05)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant جدول جديد فارغ، والكتابة متسامحة (final.ts logDecision): قبله يمضي الاعتماد والإعادة وإعادة الفتح كما كانت بلا سطر
-- صف لكل قرار على التقييم الختامي (اعتماد، إعادة، إعادة فتح): من قيّم، ومن اعتمد، وبأي طريقة، وبأي صيغة وعتبة،
-- وهل اجتمع التقييم والاعتماد في شخص، وصفة من قرّر (admin، advisor، ومن المرحلة 2 lead وdeputy وmember). بالمعرّفات وحدها (معرّف المشارك والبرنامج، وبريد الحساب الذي يُعرف به الخبير والمدير
-- في التقييم نفسه)، بلا اسم ولا حقل جديد عن المشارك (الحد الأدنى في البيانات).
-- لا يراه إلا الخادم: RLS مفعّل بلا سياسات للعملاء. يُحذف مع المشارك أو البرنامج بمفتاحه الأجنبي.
-- للإضافة وحدها: لا صلاحية تعديل للخادم إلا عمود participant_id وحده، ومحفز يرد أي تعديل إلا نقل الصف كما هو إلى حساب آخر.
-- السبب: merge_participants تعمل بصلاحية المستدعي (service_role) وتنقل كل جدول يشير إلى المشارك بأمر update (كما في 20261204140000)،
-- فبلا هذه الصلاحية يتعذر دمج حساب مكرر له سطر قرار.
-- الحذف للخادم كسائر جداول المشارك (المحو، وإعادة الحساب التجريبي من البداية)، ولا يُحذف سطر بغير حذف صاحبه.
-- لا نقل ولا حذف لأي بيانات قائمة.
-- التراجع: drop table leaders.certificate_decision_log; drop function leaders.certificate_decision_log_append_only();

create table if not exists leaders.certificate_decision_log (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references leaders.participants(id) on delete cascade,
  program_id      uuid not null references leaders.programs(id) on delete cascade,
  kind            text not null check (kind in ('approve', 'return', 'reopen')),
  decision        text check (decision is null or decision in ('pass', 'pass_notes', 'extend', 'fail')),
  score           smallint check (score is null or (score >= 0 and score <= 100)),
  method          text not null check (char_length(method) <= 40),
  formula_version integer,
  pass_formula    smallint check (pass_formula is null or pass_formula in (1, 2)),
  threshold       numeric(5, 2) check (threshold is null or (threshold >= 0 and threshold <= 100)),
  evaluated_by    text check (evaluated_by is null or char_length(evaluated_by) <= 200),
  approved_by     text[] not null default '{}',
  self_approved   boolean not null default false,
  decided_by      text not null check (char_length(decided_by) <= 200),
  decided_as      text not null default 'admin' check (decided_as in ('admin', 'advisor', 'lead', 'deputy', 'member')),
  created_at      timestamptz not null default now()
);
create index if not exists certificate_decision_log_participant_idx on leaders.certificate_decision_log (participant_id, created_at);
alter table leaders.certificate_decision_log enable row level security;
revoke all on leaders.certificate_decision_log from anon, authenticated;
revoke all on leaders.certificate_decision_log from service_role;
grant select, insert, delete on leaders.certificate_decision_log to service_role;
grant update (participant_id) on leaders.certificate_decision_log to service_role;

create or replace function leaders.certificate_decision_log_append_only() returns trigger
  language plpgsql set search_path = leaders, pg_temp as $$
begin
  if (to_jsonb(new) - 'participant_id') = (to_jsonb(old) - 'participant_id') then return new; end if;
  raise exception 'certificate_decision_log: السجل يُضاف إليه ولا يُعدَّل' using errcode = '55000';
end $$;
drop trigger if exists certificate_decision_log_append_only on leaders.certificate_decision_log;
create trigger certificate_decision_log_append_only before update on leaders.certificate_decision_log
  for each row execute function leaders.certificate_decision_log_append_only();

comment on table leaders.certificate_decision_log is 'سجل قرار الشهادة: صف لكل اعتماد أو إعادة أو إعادة فتح للتقييم الختامي، يُضاف ولا يُعدَّل (تصور قرار الشهادة، المرحلة 1)';

insert into leaders.schema_migrations (name) values ('20261205150000_leaders_certificate_decision_log') on conflict do nothing;
