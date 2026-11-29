-- deploy-gate: tolerant قبله يرد public.get «غير متاحة» ويرد public.state «لم تُفعَّل بعد» (public-profile.ts يلتقط غياب الجدول)، ويرفض القيد نوعي public_on/public_off فيفشل النشر برسالة ولا يُفتح شيء
-- ════════════════════════════════════════════════════════════════
-- «صفحة القائد» العامة (تصور صفحة القائد، م1 إلى م3، اعتمده المالك 2026-11-29)
-- ════════════════════════════════════════════════════════════════
-- صفحة لكل قائد برابط بمعرّف عشوائي /p/<المعرّف>، مغلقة افتراضيًا، يفتحها القائد بنفسه بعد اعتماد وثيقة مبادرته
-- ويختار ما يظهر فيها ويوقفها متى شاء. لا تُنسخ هنا بيانات: الاسم من الملف أو لقطة الشهادة، والمبادرة من الوثيقة المعتمدة،
-- والأثر من capstone_updates المؤكدة. هذا الجدول يحمل القرار وحده: التفعيل والحقول المختارة والإيقاف الإداري.
-- الفهرسة ممنوعة افتراضيًا (indexable=false)، والخيار للقائد مرحلة لاحقة (م4) لأن تطبيق المشارك كله noindex (R14).
-- المخطط مغلق: لا صلاحية لـanon ولا authenticated، والقراءة العامة عبر فعل public.get في leaders-api بقائمة حقول بيضاء.
-- لا صفوف تتغير، فلا نسخة احتياطية. آمن لإعادة التشغيل.

create table if not exists leaders.public_profiles (
  participant_id  uuid primary key references leaders.participants(id) on delete cascade,
  slug            text not null unique check (slug ~ '^[a-z0-9]{16}$'),
  enabled         boolean not null default false,
  -- الحقول المختارة: { bio, linkedin, certificate, competencies, initiative, initiative_summary, impact, org }
  fields          jsonb not null default '{}',
  indexable       boolean not null default false,
  enabled_at      timestamptz,
  disabled_at     timestamptz,
  -- إيقاف الإدارة (بعد مراجعة النبذة بعد النشر): لا تنشر الإدارة نيابة عن القائد، توقف فقط وتسجل السبب
  hidden_at       timestamptz,
  hidden_by       text,
  hidden_reason   text check (hidden_reason is null or char_length(hidden_reason) <= 500),
  reviewed_at     timestamptz,
  reviewed_by     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
alter table leaders.public_profiles enable row level security;
revoke all on leaders.public_profiles from anon, authenticated;
grant all on leaders.public_profiles to service_role;

-- سجل الاطلاع للحد من الطلبات: بصمة العنوان لا العنوان، ويُحذف بعد يوم (purge)
create table if not exists leaders.public_profile_checks (
  id          bigserial primary key,
  ip_hash     text,
  found       boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists public_profile_checks_ip on leaders.public_profile_checks (ip_hash, created_at);
alter table leaders.public_profile_checks enable row level security;
revoke all on leaders.public_profile_checks from anon, authenticated;
grant all on leaders.public_profile_checks to service_role;
grant usage, select on sequence leaders.public_profile_checks_id_seq to service_role;

-- موافقة فتح الصفحة وإيقافها في سجل الموافقات: مستقلة عن موافقة السياسة
alter table leaders.consent_events drop constraint if exists consent_events_kind_check;
alter table leaders.consent_events add constraint consent_events_kind_check
  check (kind in ('accept', 'renew', 'org_share_on', 'org_share_off', 'public_on', 'public_off'));

insert into leaders.schema_migrations (name) values ('20261130090000_leaders_public_profiles') on conflict do nothing;
