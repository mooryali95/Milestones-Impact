-- deploy-gate: tolerant عمود جديد اختياري. completeApproval يكتبه مع اللقطة، وإن غاب (قبل الترحيل) أعاد الكتابة بدونه (missingColumn)، ولا قارئ له قبل المرحلة 2
-- ════════════════════════════════════════════════════════════════
-- خط أساس المنافع المثبت عند اعتماد وثيقة المبادرة (قرار المالك 2026-12-06)
-- ════════════════════════════════════════════════════════════════
-- المتابعة كانت تقرأ خط الأساس والمستهدف من اللقطة الحية، وقبول تحديث بعد الاعتماد يستبدلها فيتغيران بصمت.
-- benefit_plan: { v, origin: approval | rebuilt, pinned_at, benefits: [{ key, title, indicator, baseline, target, owner, numeric }] }
-- يُكتب مرة مع لقطة الاعتماد، ولا يمسه قبول التحديث. التعبئة لما اعتُمد قبله: scripts/backfill-benefit-plan.ts (--dry-run ثم --confirm).
-- لا فئة بيانات جديدة: نسخة من محتوى الوثيقة المعتمدة نفسها.
-- restore: alter table leaders.capstones drop column if exists benefit_plan
alter table leaders.capstones add column if not exists benefit_plan jsonb;
comment on column leaders.capstones.benefit_plan is 'خط أساس المنافع المثبت عند الاعتماد (tracking.js pinBenefitPlan)';

insert into leaders.schema_migrations (name) values ('20261206140000_leaders_capstone_benefit_plan') on conflict do nothing;
