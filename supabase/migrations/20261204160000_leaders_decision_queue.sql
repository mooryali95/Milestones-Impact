-- deploy-gate: tolerant الدوال تتسامح مع غيابه: تعذّر قراءة عمود delivery يقرأ muted وحده بالقيم الافتراضية، وتعذّر إدراج
-- الإشعار بعلامة الإمساك (mail_held_at) يعيده بلاها ويُرسل البريد الفوري كما كان، ومسح الطابور المجمّع يتوقف بسبب واضح
-- ════════════════════════════════════════════════════════════════
-- البريد المجمّع لما ينتظر القرار (تصور طابور القرار، اعتمده المالك 2026-12-04، المرحلة أ)
-- ════════════════════════════════════════════════════════════════
-- المصدر الواحد صندوق «ينتظرك» نفسه (participant_notifications)، والبريد مشتق منه بالعدد: لا جدول موازٍ.
-- 1) participant_notifications:
--    mail_held_at: أُمسك العنصر لبريد مجمّع بدل البريد الفوري (الخبير المفعّل له الطابور وتفضيله «مجمّع» أو «مرة يوميًا»).
--    mail_done_at: فرغ منه الطابور، أُرسل في بريد مجمّع (emailed يصير true) أو أُسقط لأن الخبير أنجزه أو قرأه قبل الإرسال.
--    فهرس جزئي على المنتظر وحده، فيبقى صغيرًا.
-- 2) participant_mail_prefs.delivery: تفضيل الخبير في التسليم (mode وquiet_from وquiet_to وdigest)، وفراغه يعني افتراضي
--    الإدارة من «التوجيه» (app_settings.decision_queue). لا بيان شخصي جديد: أوقات واختيارات وحدها.
-- لا بيانات تتغير: الأعمدة الجديدة فارغة. الدوال وحدها تقرأ وتكتب (service_role) كبقية جداول leaders. آمن لإعادة التشغيل.

alter table leaders.participant_notifications add column if not exists mail_held_at timestamptz;
alter table leaders.participant_notifications add column if not exists mail_done_at timestamptz;
create index if not exists participant_notifications_mail_held on leaders.participant_notifications (expert_id, created_at)
  where mail_held_at is not null and mail_done_at is null;

alter table leaders.participant_mail_prefs add column if not exists delivery jsonb;

insert into leaders.schema_migrations (name) values ('20261204160000_leaders_decision_queue') on conflict do nothing;
