-- ════════════════════════════════════════════════════════════════
-- الرأي الثاني على وثيقة المبادرة عند الاستثناء (الوثيقة الحية، المرحلة الرابعة، قرار المالك 2026-12-04)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الطلب يُكتب ويُقرأ بكتابة متسامحة (capstone-second.ts)، والمفتاح مطفأ افتراضيًا لكل برنامج، فالقبول والاعتماد يمضيان قبله كما كانا
-- المحفزات: اختلاف الخبير والرأي الآلي بمستويين أو أكثر، ودرجة على حافة العتبة، وتظلم مفتوح. المحفز يُبقي الاعتماد ولا يقرر شيئًا
-- (علامته في capstones.doc_options.review.second بلا عمود جديد).
-- الإدارة تسند الرأي الثاني إلى خبير غير المراجع الأول (صف هنا)، والخبير يقيّم مستقلًا فيُكتب صف في capstone_assessments بنوع second
-- وقرار opinion على النسخة نفسها، ثم تقرر الإدارة: تثبيت (final_keep) أو تعديل (final_adjust)، أو قرار التظلم إن كان مفتوحًا.
-- لا يراه المشارك. الطلب يُحذف مع المشارك ومع نسخته، والخبير المحذوف يُفرَّغ مكانه ولا يُحذف الطلب. لا نقل ولا حذف لأي بيانات قائمة.
-- التراجع: drop table leaders.capstone_second_opinions; ثم القيدان بأسمائهما أدناه إلى ما قبلهما
--   (لا يُكتب صف second أو final_* قبل هذا الترحيل، فلا بيانات تضيع بالتراجع غير ما كُتب بعده)

alter table leaders.capstone_assessments drop constraint if exists capstone_assessments_decision_check;
alter table leaders.capstone_assessments add constraint capstone_assessments_decision_check
  check (decision in ('accept', 'return', 'rescore', 'uphold', 'update_accept', 'update_keep', 'baseline', 'request', 'suggest', 'opinion', 'final_keep', 'final_adjust'));
-- الرأي الثاني رأي وحده: قراره opinion لا غير، ولا قرار opinion لغيره
alter table leaders.capstone_assessments drop constraint if exists capstone_assessments_second_opinion_only;
alter table leaders.capstone_assessments add constraint capstone_assessments_second_opinion_only
  check ((kind = 'second') = (decision = 'opinion'));

create table if not exists leaders.capstone_second_opinions (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid not null references leaders.participants(id) on delete cascade,
  version_id     uuid references leaders.capstone_versions(id) on delete cascade,
  first_id       uuid references leaders.capstone_assessments(id) on delete set null,
  triggers       text[] not null check (cardinality(triggers) >= 1 and triggers <@ array['ai_gap', 'borderline', 'appeal']::text[]),
  expert_id      uuid references leaders.experts(id) on delete set null,
  status         text not null default 'open' check (status in ('open', 'submitted', 'decided', 'cancelled')),
  due_date       date,
  opinion_id     uuid references leaders.capstone_assessments(id) on delete set null,
  outcome        text check (outcome is null or outcome in ('keep', 'adjust')),
  requested_by   text,
  created_at     timestamptz not null default now(),
  submitted_at   timestamptz,
  closed_by      text,
  closed_at      timestamptz
);
-- طلب قائم واحد لكل مشارك (مفتوح أو وصل رأيه ولم يُقرر)، فلا يُسند رأيان متزامنان
create unique index if not exists capstone_second_opinions_one_live
  on leaders.capstone_second_opinions (participant_id) where status in ('open', 'submitted');
create index if not exists capstone_second_opinions_expert_idx on leaders.capstone_second_opinions (expert_id, status);
create index if not exists capstone_second_opinions_participant_idx on leaders.capstone_second_opinions (participant_id, created_at desc);

alter table leaders.capstone_second_opinions enable row level security;
revoke all on leaders.capstone_second_opinions from anon, authenticated;
grant select, insert, update, delete on leaders.capstone_second_opinions to service_role;

comment on table leaders.capstone_second_opinions is 'إسناد الرأي الثاني على وثيقة المبادرة إلى خبير غير المراجع الأول عند الاستثناء (الوثيقة الحية، المرحلة الرابعة). الرأي نفسه في capstone_assessments. لا يراه المشارك';

insert into leaders.schema_migrations (name) values ('20261204120100_leaders_capstone_second_opinion') on conflict do nothing;
