-- ════════════════════════════════════════════════════════════════
-- «يحتاج تعديلًا»: تعليق الاحتساب أو إبقاؤه باختيار الخبير (H9 في مقترح إصلاح لوحة الخبير، قرار المالك 2026-11-29)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الدالة تكتب return_counts بمحاولة ثانية بدونه وتقرأ التسليم بـ*، وغياب القيمة محتسب كما كان (returnSuspended)
-- الكتابة في admin.ts reviewSubmissionBy، والقراءة في modelStatus (logic.js) والتقييم المستمر (continuous.js).
-- return_counts: false علّق الخبير احتسابه حتى يعيد المشارك التسليم (الافتراضي في الإعادة)، true أبقاه محتسبًا،
-- null إعادة قبل هذا الترحيل أو تسليم لم يُعد: محتسب كما كان. لا يُغيَّر صف قائم. آمن لإعادة التشغيل.
alter table leaders.model_submissions add column if not exists return_counts boolean;
comment on column leaders.model_submissions.return_counts is 'H9: عند الإعادة (returned) false يعلّق احتسابه في الرحلة والتقييم المستمر حتى يُعاد التسليم، true يبقيه محتسبًا، null محتسب (ما قبل القرار)';

insert into leaders.schema_migrations (name) values ('20261130120000_leaders_model_return_counts') on conflict do nothing;
