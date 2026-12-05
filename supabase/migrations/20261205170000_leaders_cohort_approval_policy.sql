-- deploy-gate: tolerant الدفعة تُقرأ كاملة (select *)، فقبله لا سياسة لأي دفعة ولا إلزام: كلها ترث من البرنامج كما كانت، ومسار الحفظ يرد migration_pending
-- ════════════════════════════════════════════════════════════════
-- سياسة اعتماد قرار الشهادة في الدفعة (تصور قرار الشهادة، المرحلة 2ج، قرارات المالك 2026-12-05)
-- ════════════════════════════════════════════════════════════════
-- approval_policy: فارغ = يرث إعداد البرنامج حرفيًا (الترجمة الآلية للدفعات القائمة، قرار 2: لا يتغير سلوكها).
--   وإلا كائن {"signers": any|lead|all} (قرار 10: الثلاث وحدها؛ الأغلبية للبرامج القائمة وحدها)، ويقبل القيد مفتاحي
--   min_evaluations (0..5) وseparation (warn|block) للمرحلة 2د، ولا مفتاح غيرها.
-- approval_policy_pending: الدفعة الجديدة يلزم المدير فيها الاختيار الصريح قبل رفع أي تقييم ختامي (قرار 2).
--   القائمة false (تُضاف بافتراض false)، ثم يصير الافتراض true للدفعات التي تُنشأ بعده. يُطفأ بأي اختيار من «الفريق».
-- لا تعديل لقيم قائمة: عمودان جديدان بقيد. ذري: التطبيق يلف الترحيل في معاملة واحدة.
-- restore (بقرار المالك وبعد نسخة احتياطية):
--   alter table leaders.cohorts drop constraint if exists cohorts_approval_policy_check;
--   alter table leaders.cohorts drop column if exists approval_policy, drop column if exists approval_policy_pending;

alter table leaders.cohorts
  add column if not exists approval_policy jsonb,
  add column if not exists approval_policy_pending boolean not null default false;

alter table leaders.cohorts alter column approval_policy_pending set default true;

alter table leaders.cohorts drop constraint if exists cohorts_approval_policy_check;
alter table leaders.cohorts add constraint cohorts_approval_policy_check check (
  approval_policy is null or (
    jsonb_typeof(approval_policy) = 'object'
    and approval_policy->>'signers' in ('any', 'lead', 'all')
    and (approval_policy - array['signers', 'min_evaluations', 'separation']) = '{}'::jsonb
    and (not (approval_policy ? 'min_evaluations') or approval_policy->'min_evaluations' in ('0'::jsonb, '1'::jsonb, '2'::jsonb, '3'::jsonb, '4'::jsonb, '5'::jsonb))
    and (not (approval_policy ? 'separation') or approval_policy->>'separation' in ('warn', 'block'))
  )
);

insert into leaders.schema_migrations (name) values ('20261205170000_leaders_cohort_approval_policy') on conflict do nothing;
