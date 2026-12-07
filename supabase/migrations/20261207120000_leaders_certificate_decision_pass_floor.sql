-- deploy-gate: tolerant لا شفرة تقرأ العمود ولا تكتبه في هذا الطلب؛ وطلب الشفرة اللاحق (P-04) يكتبه متحملًا غيابه (إعادة الإدراج بدونه)
-- restore: alter table leaders.certificate_decision_log drop column if exists pass_floor
-- ════════════════════════════════════════════════════════════════
-- حد المعيار في لقطة قرار الشهادة (P-04، 2026-12-07)
-- ════════════════════════════════════════════════════════════════
-- قاعدة «لا اجتياز بالوثيقة مع معيار في المستوى الأول» تُجمَّد في سطر القرار كما كانت يوم القرار (قرار اللجنة م8):
-- true: القاعدة مفعّلة للدفعة، false: مطفأة، null: سطر قبل P-04 أو قرار لا يمر بالوثيقة.
-- عمود جديد فارغ، بلا قيمة افتراضية ولا ملء لأي سطر قائم، فلا تتغير بيانات قائمة. آمن لإعادة التشغيل.
-- مسار T-31: يُدمج هذا الطلب وحده، ثم يطبّقه المالك بسير migrate.yml، ثم يُسجَّل في طلب الشفرة.

alter table leaders.certificate_decision_log add column if not exists pass_floor boolean;

comment on column leaders.certificate_decision_log.pass_floor is
  'P-04: هل كانت قاعدة حد المعيار (لا اجتياز بالوثيقة مع معيار في المستوى 1) مفعّلة للدفعة يوم القرار؛ null قبل P-04';

insert into leaders.schema_migrations (name) values ('20261207120000_leaders_certificate_decision_pass_floor') on conflict do nothing;
