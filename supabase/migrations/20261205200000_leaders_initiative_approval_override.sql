-- deploy-gate: tolerant الوثيقة تُقرأ بأعمدة مسماة بلا الجديد، والاستثناء يُقرأ في استعلام مستقل متسامح (missingColumn): قبله لا استثناء لأي مبادرة فتحكمها الدفعة أو البرنامج كما كانت، ومسار الحفظ يرد migration_pending
-- ════════════════════════════════════════════════════════════════
-- استثناء المبادرة من سياسة اعتماد قرار الشهادة (تصور قرار الشهادة، المرحلة 2هـ، القسم د)
-- ════════════════════════════════════════════════════════════════
-- approval_policy_override: فارغ = لا استثناء (تحكم سياسة الدفعة ثم البرنامج). وإلا كائن بمفاتيح سياسة الدفعة نفسها وقيدها
--   (signers any|lead|all، min_evaluations 0..5، separation warn|block)، ويغلب الدفعة في resolvePolicy (المصدر initiative).
-- السبب المكتوب إلزامي في الشفرة ويُكتب في التدقيق وحده (لا عمود له: حد أدنى للبيانات، كما في #718).
-- يُثبَّت بعد أول توقيع (تفرضه الشفرة: 409). لا تعديل لقيم قائمة: عمود جديد فارغ بقيد. ذري: التطبيق يلف الترحيل في معاملة واحدة.
-- لا صلاحية ولا سياسة RLS جديدة: الجدول بصلاحياته القائمة (الخادم وحده بمفتاح الخدمة).
-- restore (بقرار المالك وبعد نسخة احتياطية):
--   alter table leaders.capstones drop constraint if exists capstones_approval_policy_override_check;
--   alter table leaders.capstones drop column if exists approval_policy_override;

alter table leaders.capstones
  add column if not exists approval_policy_override jsonb;

alter table leaders.capstones drop constraint if exists capstones_approval_policy_override_check;
alter table leaders.capstones add constraint capstones_approval_policy_override_check check (
  approval_policy_override is null or (
    jsonb_typeof(approval_policy_override) = 'object'
    and approval_policy_override->>'signers' in ('any', 'lead', 'all')
    and (approval_policy_override - array['signers', 'min_evaluations', 'separation']) = '{}'::jsonb
    and (not (approval_policy_override ? 'min_evaluations') or approval_policy_override->'min_evaluations' in ('0'::jsonb, '1'::jsonb, '2'::jsonb, '3'::jsonb, '4'::jsonb, '5'::jsonb))
    and (not (approval_policy_override ? 'separation') or approval_policy_override->>'separation' in ('warn', 'block'))
  )
);

insert into leaders.schema_migrations (name) values ('20261205200000_leaders_initiative_approval_override') on conflict do nothing;
