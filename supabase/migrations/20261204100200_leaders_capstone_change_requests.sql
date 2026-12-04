-- ════════════════════════════════════════════════════════════════
-- طلب التعديل على وثيقة المبادرة (الوثيقة الحية، المرحلة الثانية، قرار المالك 2026-12-03)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الطلب يُكتب ويُقرأ بكتابة متسامحة (capstone.ts changeRequestOf وopenRequestFor)، فالإعادة والتقديم تمضي قبله كما كانت
-- القرار الثالث في لوحة القرار بعد القبول والإعادة: إعادة لها نطاق (فصول محددة أو الوثيقة كلها)، وسبب، وموعد، وحالة،
-- ومصدر (الخبير أو الإدارة). الوثيقة تُعاد بالمسار القائم نفسه (capstones.status = returned)، ويُحسب من جولات
-- التحسين نفسها (max_revisions لكل برنامج)، فلا يتغير حق إعادة التقديم ولا التظلم. والفرق أن ما خارج النطاق يبقى مقفلًا.
-- الحالة: open حتى يرسل المشارك التعديل فيُغلق closed وتُربط به نسخة التسليم (close_version_id)،
-- أو cancelled إن حلّ محله طلب أحدث. لا يُعدَّل من الصف بعد إنشائه إلا حالته وإغلاقه (محفز يرد غير ذلك).
-- لا يراه إلا الخادم: RLS مفعّل بلا سياسات للعملاء. يُحذف مع المشارك بمفتاحه الأجنبي، وتصفير المبادرة يؤرشفه قبل حذفه.
-- لا نقل ولا حذف لأي بيانات قائمة. قيد قرار سجل التقييمات يُوسَّع بقيمة request ويبقى كل ما كان مقبولًا.
-- التراجع: drop table leaders.capstone_change_requests; (جدول جديد لا يعتمد عليه غيره)

create table if not exists leaders.capstone_change_requests (
  id                uuid primary key default gen_random_uuid(),
  participant_id    uuid not null references leaders.participants(id) on delete cascade,
  scope             text not null check (scope in ('chapters', 'whole')),
  chapters          text[] not null default '{}',
  reason            text not null check (char_length(btrim(reason)) between 1 and 3000),
  notes             jsonb not null default '{}'::jsonb check (jsonb_typeof(notes) = 'object'),
  due_date          date not null,
  status            text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  source            text not null check (source in ('expert', 'admin')),
  created_by        text,
  created_at        timestamptz not null default now(),
  version_id        uuid references leaders.capstone_versions(id) on delete set null,
  closed_at         timestamptz,
  closed_by         text,
  close_version_id  uuid references leaders.capstone_versions(id) on delete set null,
  check (scope = 'whole' or cardinality(chapters) between 1 and 40),
  check ((status = 'open') = (closed_at is null))
);
-- طلب مفتوح واحد لكل مشارك: قراران متزامنان لا يفتحان طلبين
create unique index if not exists capstone_change_requests_one_open
  on leaders.capstone_change_requests (participant_id) where status = 'open';
create index if not exists capstone_change_requests_participant_idx on leaders.capstone_change_requests (participant_id, created_at);
alter table leaders.capstone_change_requests enable row level security;
revoke all on leaders.capstone_change_requests from anon, authenticated;
revoke all on leaders.capstone_change_requests from service_role;
grant select, insert, update, delete on leaders.capstone_change_requests to service_role;

-- الطلب سجل: نطاقه وسببه وموعده ومصدره لا تتغير بعد إنشائه، والحالة تمضي من open إلى closed أو cancelled وحده.
-- يمر بلا رد: نقل الطلب إلى حساب آخر (participant_id، به يدمج merge_participants الحسابين ويفكهما unmerge_participants)،
-- وإفراغ رابط النسخة إذا حُذفت النسخة (on delete set null في version_id وclose_version_id)
create or replace function leaders.capstone_change_requests_guard() returns trigger
  language plpgsql set search_path = leaders, pg_temp as $$
begin
  if new.scope is distinct from old.scope
     or new.chapters is distinct from old.chapters or new.reason is distinct from old.reason
     or new.notes is distinct from old.notes or new.due_date is distinct from old.due_date
     or new.source is distinct from old.source or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
     or (new.version_id is distinct from old.version_id and new.version_id is not null) then
    raise exception 'capstone_change_requests: الطلب لا يُعدَّل بعد إنشائه' using errcode = '55000';
  end if;
  if old.status <> 'open' and (new.status is distinct from old.status or new.closed_at is distinct from old.closed_at
     or new.closed_by is distinct from old.closed_by
     or (new.close_version_id is distinct from old.close_version_id and new.close_version_id is not null)) then
    raise exception 'capstone_change_requests: الطلب المغلق لا يُعاد فتحه' using errcode = '55000';
  end if;
  return new;
end $$;
drop trigger if exists capstone_change_requests_guard on leaders.capstone_change_requests;
create trigger capstone_change_requests_guard before update on leaders.capstone_change_requests
  for each row execute function leaders.capstone_change_requests_guard();

comment on table leaders.capstone_change_requests is 'طلبات تعديل وثيقة المبادرة: نطاق وسبب وموعد وحالة ومصدر (الوثيقة الحية، المرحلة الثانية)';

alter table leaders.capstone_assessments drop constraint if exists capstone_assessments_decision_check;
alter table leaders.capstone_assessments add constraint capstone_assessments_decision_check
  check (decision in ('accept', 'return', 'rescore', 'uphold', 'update_accept', 'update_keep', 'baseline', 'request'));

insert into leaders.schema_migrations (name) values ('20261204100200_leaders_capstone_change_requests') on conflict do nothing;
