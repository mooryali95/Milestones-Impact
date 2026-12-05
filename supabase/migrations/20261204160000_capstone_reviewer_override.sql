-- deploy-gate: tolerant عمود جديد اختياري. القراءة (initiativeReviewerOf) تعامل غيابه قبل الترحيل كـ«لا إسناد» (missingColumn)، فيبقى المراجع الافتراضي
-- ════════════════════════════════════════════════════════════════
-- مراجع المبادرة المُسنَد (قرار المالك 2026-12-04): المستوى الرابع والأعلى لمراجعة وثيقة المبادرة وحدها
-- ════════════════════════════════════════════════════════════════
-- reviewer_expert_id: الخبير المُسنَد صراحة لمراجعة هذه المبادرة. فارغ = المراجع الافتراضي (خبير المجموعة ثم مستشار الدفعة
-- ثم المشرف الافتراضي). يغلب إن كان الخبير معتمدًا للرحلة، وإلا يُرجع إلى الافتراضي. الإرشاد والرحلة لا يقرآنه.
-- حذف الخبير يفرغه (on delete set null) فتعود المبادرة إلى مراجعها الافتراضي. إضافة فقط: لا يمس صفًا ولا عمودًا قائمًا.
-- restore: alter table leaders.capstones drop column if exists reviewer_expert_id
alter table leaders.capstones
  add column if not exists reviewer_expert_id uuid;

do $$ begin
  alter table leaders.capstones add constraint capstones_reviewer_expert_id_fkey
    foreign key (reviewer_expert_id) references leaders.experts(id) on delete set null;
exception when duplicate_object then null; end $$;

create index if not exists capstones_reviewer_expert_id_idx
  on leaders.capstones (reviewer_expert_id) where reviewer_expert_id is not null;

insert into leaders.schema_migrations (name) values ('20261204160000_capstone_reviewer_override') on conflict do nothing;
