-- ════════════════════════════════════════════════════════════════
-- طلب تعديل بطاقة المبادرة المعتمدة (طلبات إعادة الفتح، المرحلة ب، قرار المالك 2026-12-12)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الطلب يُقرأ ويُكتب بكتابة متسامحة (card-reopen.ts)، فالبطاقة ومراجعتها تمضيان قبله كما كانتا
-- البطاقة المعتمدة لا تُعاد إلا بطلب: يطلبه المشارك بسبب ما دامت وثيقته لم تُقدَّم، ويقرّر فيه الخبير الحاكم أو نائبه المعتمد
-- (decisionGate)، وللإدارة أن تتجاوز بسبب مكتوب. القبول يعيد البطاقة إلى «معادة» بعد حفظ إجاباتها المعتمدة في الطلب (snapshot)،
-- فلا يضيع النص المعتمد. الحالة: pending حتى القرار فـapproved أو rejected، أو cancelled إن سحبه المشارك.
-- لا يُعدَّل من الصف بعد إنشائه إلا حالته وقراره (محفز يرد غير ذلك)، ولا يُعاد فتح المقرَّر.
-- لا يراه إلا الخادم: RLS مفعّل بلا سياسات للعملاء. يُحذف مع المشارك بمفتاحه الأجنبي، وتصفير المبادرة يحذفه معها.
-- لا نقل ولا حذف لأي بيانات قائمة.
-- التراجع: drop table leaders.card_reopen_requests; (جدول جديد لا يعتمد عليه غيره)

create table if not exists leaders.card_reopen_requests (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references leaders.participants(id) on delete cascade,
  submission_id   uuid references leaders.model_submissions(id) on delete set null,
  reason          text not null check (char_length(btrim(reason)) between 1 and 2000),
  status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  created_at      timestamptz not null default now(),
  decided_at      timestamptz,
  decided_by      text,
  decided_as      text check (decided_as is null or decided_as in ('advisor', 'deputy', 'admin', 'participant')),
  decision_note   text check (decision_note is null or char_length(decision_note) <= 2000),
  snapshot        jsonb check (snapshot is null or jsonb_typeof(snapshot) = 'object'),
  check ((status = 'pending') = (decided_at is null))
);
-- طلب معلّق واحد لكل مشارك: طلبان متزامنان لا يفتحان طلبين
create unique index if not exists card_reopen_requests_one_pending
  on leaders.card_reopen_requests (participant_id) where status = 'pending';
create index if not exists card_reopen_requests_participant_idx on leaders.card_reopen_requests (participant_id, created_at);
alter table leaders.card_reopen_requests enable row level security;
revoke all on leaders.card_reopen_requests from anon, authenticated;
revoke all on leaders.card_reopen_requests from service_role;
grant select, insert, update, delete on leaders.card_reopen_requests to service_role;

-- الطلب سجل: سببه ووقته وتسليمه لا تتغير بعد إنشائه، والحالة تمضي من pending إلى قرار واحد ولا تعود.
-- يمر بلا رد: نقل الطلب إلى حساب آخر (participant_id، به يدمج merge_participants الحسابين ويفكهما)، وإفراغ رابط التسليم إذا حُذف
create or replace function leaders.card_reopen_requests_guard() returns trigger
  language plpgsql set search_path = leaders, pg_temp as $$
begin
  if new.reason is distinct from old.reason or new.created_at is distinct from old.created_at
     or (new.submission_id is distinct from old.submission_id and new.submission_id is not null) then
    raise exception 'card_reopen_requests: الطلب لا يُعدَّل بعد إنشائه' using errcode = '55000';
  end if;
  if old.status <> 'pending' and (new.status is distinct from old.status or new.decided_at is distinct from old.decided_at
     or new.decided_by is distinct from old.decided_by or new.decided_as is distinct from old.decided_as
     or new.decision_note is distinct from old.decision_note or new.snapshot is distinct from old.snapshot) then
    raise exception 'card_reopen_requests: الطلب المقرَّر لا يُعاد فتحه' using errcode = '55000';
  end if;
  return new;
end $$;
drop trigger if exists card_reopen_requests_guard on leaders.card_reopen_requests;
create trigger card_reopen_requests_guard before update on leaders.card_reopen_requests
  for each row execute function leaders.card_reopen_requests_guard();

comment on table leaders.card_reopen_requests is 'طلبات تعديل بطاقة المبادرة المعتمدة: سبب وقرار ونسخة البطاقة قبل فتحها (طلبات إعادة الفتح، المرحلة ب)';

insert into leaders.schema_migrations (name) values ('20261212170000_leaders_card_reopen_requests') on conflict do nothing;
