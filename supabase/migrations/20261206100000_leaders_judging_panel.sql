-- ════════════════════════════════════════════════════════════════
-- لجنة التحكيم الديناميكية لوثيقة المبادرة (التصور المعتمد 2026-12-06، المرحلة الأولى: النواة)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الجداول الثلاثة جديدة وغياب صف الدفعة في cohort_panels يعني اللجنة مطفأة، والدوال (panel.ts) تقرأ بتسامح:
-- غياب الجدول يُعامل كلجنة مطفأة فيمضي مسار المقرّر الواحد القائم كما هو، وربط التقييم بالإسناد يُتجاوز بلا خطأ
-- cohort_panels: إعدادات اللجنة لكل دفعة. panel_members: عضوية الخبير في لجنة الدفعة وحالتها.
-- panel_assignments: إسناد نسخة الوثيقة إلى محكّم (على نمط capstone_second_opinions)، بلقطة الإعدادات وبصمة المعيار وقت الإسناد.
-- capstone_assessments: نوع panel وقراران panel_close وoverride، وعمود meta لخلاصة التجميع، وفهرس فريد يضمن تجميعًا واحدًا لكل نسخة.
-- audit_log: الخبير فاعلًا (expert). لا نقل ولا حذف لأي بيانات قائمة.
-- الحد الأدنى: لا عنوان ولا جهاز ولا قوائم تضارب؛ أول فتح وإقرار عدم التضارب وإقرار الموجز وحدها.
-- الإسناد يُحذف مع المشارك ونسخته، والخبير المحذوف يُفرَّغ مكانه ليبقى تاريخ التحكيم، والعضوية تُحذف معه.
-- التراجع: drop table leaders.panel_assignments, leaders.panel_members, leaders.cohort_panels;
--   ثم القيود بأسمائها أدناه إلى ما قبلها، وdrop index capstone_assessments_panel_close_once، وdrop column meta
--   (لا يُكتب صف panel قبل هذا الترحيل، فلا بيانات تضيع بالتراجع غير ما كُتب بعده)

create table if not exists leaders.cohort_panels (
  cohort_id         uuid primary key references leaders.cohorts(id) on delete cascade,
  enabled           boolean not null default false,
  seats             smallint not null default 3 check (seats between 1 and 6),
  per_initiative    smallint not null default 2 check (per_initiative between 1 and 6),
  review_days       int not null default 7 check (review_days between 1 and 60),
  grace_days        int not null default 2 check (grace_days between 0 and 30),
  spread_threshold  numeric(4, 1) not null default 20 check (spread_threshold >= 0 and spread_threshold <= 100),
  call_closes_at    timestamptz,
  call_closed       boolean not null default false,
  call_announced_at timestamptz,
  chair_expert_id   uuid references leaders.experts(id) on delete set null,
  brief_note        text check (brief_note is null or char_length(brief_note) <= 2000),
  updated_by        text,
  updated_at        timestamptz not null default now()
);

create table if not exists leaders.panel_members (
  cohort_id    uuid not null references leaders.cohorts(id) on delete cascade,
  expert_id    uuid not null references leaders.experts(id) on delete cascade,
  status       text not null check (status in ('invited', 'volunteered', 'accepted', 'declined')),
  brief_ack_at timestamptz,
  decided_by   text,
  decided_at   timestamptz,
  created_at   timestamptz not null default now(),
  primary key (cohort_id, expert_id)
);
create index if not exists panel_members_expert_idx on leaders.panel_members (expert_id);

create table if not exists leaders.panel_assignments (
  id                 uuid primary key default gen_random_uuid(),
  participant_id     uuid not null references leaders.participants(id) on delete cascade,
  version_id         uuid not null references leaders.capstone_versions(id) on delete cascade,
  cohort_id          uuid references leaders.cohorts(id) on delete set null,
  expert_id          uuid references leaders.experts(id) on delete set null,
  status             text not null default 'assigned' check (status in ('assigned', 'submitted', 'released')),
  release_reason     text check (release_reason is null or release_reason in ('cannot', 'conflict', 'admin', 'expired', 'panel_off', 'removed')),
  due_date           timestamptz not null,
  assessment_id      uuid references leaders.capstone_assessments(id) on delete set null,
  opened_at          timestamptz,
  no_conflict_at     timestamptz,
  settings_snapshot  jsonb not null check (jsonb_typeof(settings_snapshot) = 'object'),
  rubric_fingerprint text,
  assigned_by        text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
-- محكّم واحد مرة واحدة لكل نسخة ما دام إسناده قائمًا أو سلّمه
create unique index if not exists panel_assignments_one_live
  on leaders.panel_assignments (version_id, expert_id) where status in ('assigned', 'submitted');
create index if not exists panel_assignments_expert_idx on leaders.panel_assignments (expert_id, status);
create index if not exists panel_assignments_version_idx on leaders.panel_assignments (version_id);
create index if not exists panel_assignments_participant_idx on leaders.panel_assignments (participant_id);
create index if not exists panel_assignments_due_idx on leaders.panel_assignments (due_date) where status = 'assigned';

-- سجل التقييمات: نتيجة اللجنة صف panel بقرار panel_close، وتجاوز الإدارة صف panel بقرار override، لا يدخل في المتوسط،
-- وملخص رئيس اللجنة للمشارك صف panel بقرار panel_summary (الأحدث يغلب، فالسجل يبقى إضافة وحدها)
alter table leaders.capstone_assessments drop constraint if exists capstone_assessments_kind_check;
alter table leaders.capstone_assessments add constraint capstone_assessments_kind_check
  check (kind in ('expert', 'ai', 'second', 'appeal', 'panel'));
alter table leaders.capstone_assessments drop constraint if exists capstone_assessments_decision_check;
alter table leaders.capstone_assessments add constraint capstone_assessments_decision_check
  check (decision in ('accept', 'return', 'rescore', 'uphold', 'update_accept', 'update_keep', 'baseline', 'request', 'suggest', 'opinion', 'final_keep', 'final_adjust', 'panel_close', 'override', 'panel_summary'));
-- محفز الإضافة وحدها (capstone_assessments_append_only) يقبل الإدراج كما هو، فالعمود الجديد يُكتب مع الصف ولا يُعدَّل بعده
alter table leaders.capstone_assessments add column if not exists meta jsonb check (meta is null or jsonb_typeof(meta) = 'object');
-- التجميع مرة واحدة لكل نسخة
create unique index if not exists capstone_assessments_panel_close_once
  on leaders.capstone_assessments (version_id) where kind = 'panel' and decision = 'panel_close';

-- السجل يقبل الخبير فاعلًا (أفعال المحكّم في اللجنة)
alter table leaders.audit_log drop constraint if exists audit_log_actor_type_check;
alter table leaders.audit_log add constraint audit_log_actor_type_check
  check (actor_type in ('admin', 'participant', 'system', 'coordinator', 'expert'));

-- مغلقة تمامًا: لا وصول إلا لـ service_role عبر leaders-api
alter table leaders.cohort_panels enable row level security;
alter table leaders.panel_members enable row level security;
alter table leaders.panel_assignments enable row level security;
revoke all on leaders.cohort_panels from anon, authenticated;
revoke all on leaders.panel_members from anon, authenticated;
revoke all on leaders.panel_assignments from anon, authenticated;
grant select, insert, update, delete on leaders.cohort_panels to service_role;
grant select, insert, update, delete on leaders.panel_members to service_role;
grant select, insert, update, delete on leaders.panel_assignments to service_role;

comment on table leaders.cohort_panels is 'إعدادات لجنة التحكيم لكل دفعة. غياب الصف يعني اللجنة مطفأة';
comment on table leaders.panel_members is 'عضوية الخبير في لجنة تحكيم الدفعة وحالتها. لا يراها المشارك';
comment on table leaders.panel_assignments is 'إسناد نسخة وثيقة المبادرة إلى محكّم في اللجنة. التقييم نفسه في capstone_assessments. لا يراه المشارك';

insert into leaders.schema_migrations (name) values ('20261206100000_leaders_judging_panel') on conflict do nothing;
