-- deploy-gate: tolerant الدوال تتسامح مع غيابه: تعذّر إدراج سطر السجل بعمود النوع يعيده بلاه وبعمودي مركز البريد كما كانا،
-- وإدراج طابور البريد يعاد بلا عمود النوع، و«رحلة البريد» تقول إن العدّ ينتظر الترحيل وتعرض الباقي
-- ════════════════════════════════════════════════════════════════
-- نوع الرسالة في سجل البريد (تصور طابور القرار، اعتمده المالك 2026-12-04، المرحلة ج «رحلة البريد»)
-- ════════════════════════════════════════════════════════════════
-- mail_events.mail_type: نوع الرسالة من فهرس أنواع البريد الواحد (leaders-api/mail-catalog.js)، يصنّف به sendMail كل رسالة
-- عند إرسالها، ومنه عدّ آخر سبعة أيام لكل نوع في «رحلة البريد». مفتاح ثابت قصير وحده: لا عنوان ولا متن ولا بيان شخصي.
-- يُحذف مع سطره بمدة حفظ السجل نفسها. ما سبق الترحيل بلا نوع، فيُعدّ «غير مصنّف».
-- mail_queue.mail_type: النوع نفسه يُحفظ مع الرسالة المؤجلة (عند السقف أو الإرسال لاحقًا)، فيُعدّ بنوعه الصحيح حين تخرج،
-- إذ لا يحفظ الطابور التصنيف ولا الموضوع اللذين يُستنتج منهما النوع. يُحذف مع سطره بمدة حفظ الطابور نفسها.
-- لا فهرس جديد: العدّ بنافذة سبعة أيام على الفهرس الزمني القائم (mail_events_window). الدوال وحدها تقرأ وتكتب (service_role) كبقية جداول leaders. آمن لإعادة التشغيل.

alter table leaders.mail_events add column if not exists mail_type text;
do $$ begin
  alter table leaders.mail_events add constraint mail_events_mail_type_len check (char_length(mail_type) <= 40);
exception when duplicate_object then null; end $$;

alter table leaders.mail_queue add column if not exists mail_type text;
do $$ begin
  alter table leaders.mail_queue add constraint mail_queue_mail_type_len check (char_length(mail_type) <= 40);
exception when duplicate_object then null; end $$;

insert into leaders.schema_migrations (name) values ('20261204160100_leaders_mail_type') on conflict do nothing;
