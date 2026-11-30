-- ════════════════════════════════════════════════════════════════
-- أرشيف «تصفير المبادرة» (قرار المالك 2026-11-30: الخيار ب، أرشفة لا حذف)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant جدول جديد فارغ يكتبه إجراء admin.capstone-reset وحده. قبل الترحيل يرد الإجراء «غير متاح الآن».
-- كل تصفير يحفظ هنا قبل أي حذف نسخة كاملة من مبادرة المشارك: صف الوثيقة، وتسليمات البطاقة وفصول الوثيقة، وروابط المشاركة
-- وملاحظاتها، وتحديثات التنفيذ، ونسخ الوثيقة. النقاط المكتسبة وبقية الرحلة لا تُمس.
-- الاسترجاع (لصف أرشيف بعينه، بعد التأكد أن المشارك لم يبدأ مبادرة جديدة أو بعد أرشفة الجديدة):
--   insert into leaders.capstones select * from jsonb_populate_record(null::leaders.capstones, (select archived->'capstone' from leaders.capstone_resets where id = '<id>'));
--   insert into leaders.model_submissions select * from jsonb_populate_recordset(null::leaders.model_submissions, (select archived->'submissions' from leaders.capstone_resets where id = '<id>'));
--   والمثل لـ capstone_shares وcapstone_share_notes وcapstone_updates وcapstone_versions من مفاتيحها في archived
create table if not exists leaders.capstone_resets (
  id uuid primary key default gen_random_uuid(),
  -- يُحذف الأرشيف مع المشارك عند طلب الحذف (الحد الأدنى في البيانات)
  participant_id uuid not null references leaders.participants(id) on delete cascade,
  archived jsonb not null,
  counts jsonb not null default '{}'::jsonb,
  reset_by text not null,
  created_at timestamptz not null default now()
);
create index if not exists capstone_resets_participant_idx on leaders.capstone_resets (participant_id, created_at desc);
alter table leaders.capstone_resets enable row level security;
comment on table leaders.capstone_resets is 'أرشيف تصفير المبادرة: نسخة كاملة قبل الحذف (admin.capstone-reset، للمدير العام وحده). الاسترجاع في رأس ترحيل 20261201100000';

insert into leaders.schema_migrations (name) values ('20261201100000_leaders_capstone_resets') on conflict do nothing;
