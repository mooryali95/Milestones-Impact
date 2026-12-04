-- ════════════════════════════════════════════════════════════════
-- سجل تقييمات وثيقة المبادرة (الوثيقة الحية، المرحلة صفر، قرار المالك 2026-12-03)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant جدول جديد فارغ يُضاف إليه بعد كل مراجعة أو قرار، والكتابة متسامحة (capstone.ts recordAssessment) فلا يتوقف قرار قبله
-- كل مراجعة أو قرار على الوثيقة صف جديد لا يُعدَّل: نوعه (expert, ai, second, appeal)، وقراره، ودرجات كل بُعد وملاحظاته،
-- وخلاصة المراجع، والدرجة الكلية، والمعيار المطبَّق ببصمته وسلّمه، وصاحب الفعل وصفته، مربوطًا بالنسخة التي قُيّمت.
-- capstones.scores وnotes وscore تبقى الحكم الحالي كما هي ولا يتغير مسار قائم. لا نقل ولا حذف لأي بيانات قائمة.
-- لا يراه إلا الخادم: RLS مفعّل بلا سياسات للعملاء. يُحذف مع المشارك بمفتاحه الأجنبي (الحد الأدنى في البيانات)،
-- ومع نسخته إن حُذفت، وتصفير المبادرة (admin.capstone-reset) يؤرشفه في capstone_resets قبل حذفه.
-- لا تعديل: محفز يرد أي update، وصلاحية الكتابة للخادم إضافة وقراءة وحذف وحدها.
-- التراجع: drop table leaders.capstone_assessments; (جدول جديد لا يعتمد عليه غيره)

create table if not exists leaders.capstone_assessments (
  id                 uuid primary key default gen_random_uuid(),
  participant_id     uuid not null references leaders.participants(id) on delete cascade,
  version_id         uuid references leaders.capstone_versions(id) on delete cascade,
  kind               text not null check (kind in ('expert', 'ai', 'second', 'appeal')),
  decision           text not null check (decision in ('accept', 'return', 'rescore', 'uphold', 'update_accept', 'update_keep')),
  scores             jsonb check (scores is null or jsonb_typeof(scores) = 'object'),
  notes              jsonb check (notes is null or jsonb_typeof(notes) = 'object'),
  note               text check (note is null or char_length(note) <= 3000),
  score              numeric(4, 1) check (score is null or (score >= 0 and score <= 100)),
  rubric             jsonb not null default '[]'::jsonb check (jsonb_typeof(rubric) = 'array'),
  rubric_fingerprint text not null,
  scale              text not null,
  author             text,
  author_role        text,
  created_at         timestamptz not null default now()
);
create index if not exists capstone_assessments_participant_idx on leaders.capstone_assessments (participant_id, created_at);
create index if not exists capstone_assessments_version_idx on leaders.capstone_assessments (version_id);
alter table leaders.capstone_assessments enable row level security;
revoke all on leaders.capstone_assessments from anon, authenticated;
revoke all on leaders.capstone_assessments from service_role;
grant select, insert, delete on leaders.capstone_assessments to service_role;

-- سجل يُضاف إليه ولا يُستبدل منه شيء: أي تعديل لصف قائم يُرد، أيًّا كان صاحبه.
-- إلا نقل الصف كما هو إلى حساب آخر (participant_id وحده)، وبه يدمج merge_participants الحسابين ويفكهما unmerge_participants
create or replace function leaders.capstone_assessments_append_only() returns trigger
  language plpgsql set search_path = leaders, pg_temp as $$
begin
  if (to_jsonb(new) - 'participant_id') = (to_jsonb(old) - 'participant_id') then return new; end if;
  raise exception 'capstone_assessments: السجل يُضاف إليه ولا يُعدَّل' using errcode = '55000';
end $$;
drop trigger if exists capstone_assessments_append_only on leaders.capstone_assessments;
create trigger capstone_assessments_append_only before update on leaders.capstone_assessments
  for each row execute function leaders.capstone_assessments_append_only();

comment on table leaders.capstone_assessments is 'سجل تقييمات الوثيقة: صف لكل مراجعة أو قرار، يُضاف ولا يُعدَّل (الوثيقة الحية، المرحلة صفر). الحكم الحالي في capstones';

insert into leaders.schema_migrations (name) values ('20261204100000_leaders_capstone_assessments') on conflict do nothing;
