-- deploy-gate: tolerant كل قارئ للأعمدة الجديدة متسامح (missingColumn): قبله كل الدفعات بلا فريق مفعّل وكل الأعضاء عضو اطلاع، ومسارات الأدوار ترد migration_pending
-- ════════════════════════════════════════════════════════════════
-- فرق الخبراء للدفعة، المرحلة 1 (قرار المالك 2026-12-05): نائب واحد لقائد الفريق، وأعضاء اطلاع
-- ════════════════════════════════════════════════════════════════
-- المصدر الواحد: صف cohorts (القائد advisor_expert_id، ومفتاح team_enabled) مع صفوف cohort_experts (team_role).
--   team_role: deputy | reviewer (الافتراضي، فكل صف قائم عضو اطلاع). لا عمود للقائد.
--   deputy_assigned_by/deputy_approved_by: بريد المُسنِد والمعتمِد، وdeputy_approved_at وقت الاعتماد. السبب في التدقيق وحده.
--   role_changed_at: آخر تغيير دور، لمهل العضو في المرحلة 2.
--   team_enabled: مفتاح لكل دفعة، مطفأ افتراضيًا، فلا تتغير رؤية أي دفعة قائمة عند النشر.
--   capstones.approved_role يقبل deputy (اعتماد النائب المعتمد).
-- لا بيانات قائمة تتغير: أعمدة بقيم افتراضية وقيود. ذري: التطبيق يلف الترحيل في معاملة واحدة.
-- restore (بقرار المالك وبعد نسخة احتياطية):
--   update leaders.capstones set approved_role = 'advisor' where approved_role = 'deputy';
--   alter table leaders.capstones drop constraint capstones_approved_role_check;
--   alter table leaders.capstones add constraint capstones_approved_role_check check (approved_role is null or approved_role in ('admin','advisor','supervisor','sponsor','system'));
--   drop index if exists leaders.cohort_experts_one_deputy;
--   alter table leaders.cohort_experts drop column team_role, drop column deputy_assigned_by, drop column deputy_approved_by, drop column deputy_approved_at, drop column role_changed_at;
--   alter table leaders.cohorts drop column team_enabled;

alter table leaders.cohort_experts
  add column if not exists team_role text not null default 'reviewer',
  add column if not exists deputy_assigned_by text,
  add column if not exists deputy_approved_by text,
  add column if not exists deputy_approved_at timestamptz,
  add column if not exists role_changed_at timestamptz;

alter table leaders.cohort_experts drop constraint if exists cohort_experts_team_role_check;
alter table leaders.cohort_experts add constraint cohort_experts_team_role_check
  check (team_role in ('deputy', 'reviewer'));
alter table leaders.cohort_experts drop constraint if exists cohort_experts_deputy_approval_check;
alter table leaders.cohort_experts add constraint cohort_experts_deputy_approval_check
  check ((deputy_approved_at is null) = (deputy_approved_by is null)
     and (team_role = 'deputy' or (deputy_approved_at is null and deputy_assigned_by is null)));
alter table leaders.cohort_experts drop constraint if exists cohort_experts_deputy_text_check;
alter table leaders.cohort_experts add constraint cohort_experts_deputy_text_check
  check ((deputy_approved_by is null or char_length(deputy_approved_by) <= 200)
     and (deputy_assigned_by is null or char_length(deputy_assigned_by) <= 200));

-- نائب واحد لكل دفعة. والمفتاح الأساسي (cohort_id, expert_id) قائم فلا فهرس فريد ثانٍ
create unique index if not exists cohort_experts_one_deputy
  on leaders.cohort_experts (cohort_id) where team_role = 'deputy';

alter table leaders.cohorts
  add column if not exists team_enabled boolean not null default false;

alter table leaders.capstones drop constraint if exists capstones_approved_role_check;
alter table leaders.capstones add constraint capstones_approved_role_check
  check (approved_role is null or approved_role in ('admin', 'advisor', 'supervisor', 'sponsor', 'system', 'deputy'));

insert into leaders.schema_migrations (name) values ('20261205130000_leaders_cohort_team_roles') on conflict do nothing;
