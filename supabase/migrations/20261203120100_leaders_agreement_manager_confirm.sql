-- ════════════════════════════════════════════════════════════════
-- اتفاق التعلم مع مديرك، المرحلة 2: تأكيد المدير الاختياري (تصور L-13، اعتمده المالك 2026-12-03)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant جدول جديد وحده، لا يقرؤه إلا الكود الجديد. لا يمس النموذج ولا البند ولا ما مُنح من نقاط.
-- المدير اختياري: البند يكتمل بالتسليم وحده، وهذا الجدول لا يدخل في أي بوابة.
-- الحد الأدنى: اسم المدير وبريده للإرسال وحده، وبصمة الرمز (لا الرمز)، ووقت التأكيد. البريد والبصمة يُمحيان عند التأكيد
-- وعند انقضاء الرابط وعند تعذّر الإرسال الأول، ويُمحى الاسم معهما عند الانقضاء. بعد التأكيد يبقى العلم ووقته واسم المدير وحده،
-- لأن بطاقة المشارك تعرضه «أكّده مديرك (الاسم)».
-- restore: drop table if exists leaders.agreement_confirmations

create table if not exists leaders.agreement_confirmations (
  participant_id uuid primary key references leaders.participants(id) on delete cascade,
  submission_id  uuid not null references leaders.model_submissions(id) on delete cascade,
  manager_name   text check (manager_name is null or char_length(manager_name) <= 120),
  manager_email  text check (manager_email is null or char_length(manager_email) <= 254),
  token_hash     text unique,
  sent_count     smallint not null default 0 check (sent_count between 0 and 2),
  sent_at        timestamptz,
  expires_at     timestamptz,
  confirmed_at   timestamptz,
  created_at     timestamptz not null default now()
);
alter table leaders.agreement_confirmations enable row level security;
revoke all on leaders.agreement_confirmations from anon, authenticated;

insert into leaders.schema_migrations (name) values ('20261203120100_leaders_agreement_manager_confirm') on conflict do nothing;
