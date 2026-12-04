-- deploy-gate: tolerant عمودان جديدان اختياريان. approve() يكتبهما، وإن غابا (قبل الترحيل) أعاد الكتابة بدونهما (missingColumn)، والمسار يقرأ سجل التدقيق احتياطًا
-- ════════════════════════════════════════════════════════════════
-- مصدر الاعتماد (تصور صفحة المبادرات، المرحلة 5، قرار المالك 4): من اعتمد الوثيقة بأي صفة وبأي طريقة
-- ════════════════════════════════════════════════════════════════
-- approved_by القائم يبقى المصدر الواحد لمن اعتمد (بريد، أو sponsor:<بريد>، أو system) ولا يُعاد كتابته.
-- approved_role: صفة المعتمد (admin | advisor | supervisor | sponsor | system)
-- approval_method: الطريقة (single فردي | bulk ضمن دفعة | auto تلقائي بعد المهلة | sponsor بتأييد الراعي)
-- التعبئة لما اعتُمد قبله، حيث العمودان فارغان وحدهما، استنتاجًا من approved_by: system ← تلقائي، sponsor: ← الراعي، وغيره فردي
-- بصفة من قبلها (سطر capstone.accept)، وما اعتمده زر «المقبولة المعلقة» (capstone.approve-pending) ضمن دفعة للإدارة.
-- آمن لإعادة التشغيل: لا يمس صفًا عُبّئ، ولا approved_by.
-- restore: update leaders.capstones c set approved_role = null, approval_method = null from leaders.backup_20261203_approval_provenance b where c.participant_id = b.participant_id
alter table leaders.capstones
  add column if not exists approved_role text,
  add column if not exists approval_method text;

do $$ begin
  alter table leaders.capstones add constraint capstones_approved_role_check
    check (approved_role is null or approved_role in ('admin', 'advisor', 'supervisor', 'sponsor', 'system'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table leaders.capstones add constraint capstones_approval_method_check
    check (approval_method is null or approval_method in ('single', 'bulk', 'auto', 'sponsor'));
exception when duplicate_object then null; end $$;

create table if not exists leaders.backup_20261203_approval_provenance as
  select participant_id from leaders.capstones
   where status = 'approved' and (approved_role is null or approval_method is null);
alter table leaders.backup_20261203_approval_provenance enable row level security;
revoke all on leaders.backup_20261203_approval_provenance from anon, authenticated;

update leaders.capstones c
   set approved_role = coalesce(c.approved_role, case
         when c.approved_by = 'system' then 'system'
         when c.approved_by like 'sponsor:%' then 'sponsor'
         when exists (select 1 from leaders.audit_log a where a.entity_id = c.participant_id::text and a.action in ('capstone.approve-pending', 'capstone.approve-waived')) then 'admin'
         else coalesce((select case when a.after->>'as' in ('advisor', 'supervisor', 'admin') then a.after->>'as' when a.actor_type = 'admin' then 'admin' else 'advisor' end
                          from leaders.audit_log a where a.entity_id = c.participant_id::text and a.action = 'capstone.accept' order by a.created_at desc limit 1), 'admin') end),
       approval_method = coalesce(c.approval_method, case
         when c.approved_by = 'system' then 'auto'
         when c.approved_by like 'sponsor:%' then 'sponsor'
         when exists (select 1 from leaders.audit_log a where a.entity_id = c.participant_id::text and a.action = 'capstone.approve-pending') then 'bulk'
         else 'single' end)
 where c.status = 'approved' and c.approved_by is not null and (c.approved_role is null or c.approval_method is null);

insert into leaders.schema_migrations (name) values ('20261204150000_capstone_approval_provenance') on conflict do nothing;
