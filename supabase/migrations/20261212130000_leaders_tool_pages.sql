-- deploy-gate: tolerant الفعل tools.get خلف features.tools المطفأ، وتفعيله يُرفض ما لم توجد أداة منشورة في هذا الجدول
-- ════════════════════════════════════════════════════════════════
-- صفحات الأدوات (تصور استقبال الأدوات v2، المرحلة T2، اعتمده المالك 2026-12-12)
-- ════════════════════════════════════════════════════════════════
-- التصور: docs/content/2026-12-11-تصور-استقبال-المنصة-لصفحات-الأدوات-v2.md (§2.3)
-- النص مصدره المستودع الخاص، وتُدرجه أداة التحميل هناك بعد الفحص (scripts/tools/validate.mjs). لا يدخل المستودع العام.
-- إضافة فقط: كل تعديل نسخة جديدة برقم أعلى، ولا تحديث ولا حذف لنسخة مسجلة. والنافذة أعلى نسخة منشورة.
-- RLS مفعّل بلا سياسة، ولا منحة للزائر ولا للمستخدم: يقرؤه الخادم بمفتاح الخدمة وحده، ويرشّحه بمستوى المشارك قبل الإرسال.
-- آمن لإعادة التشغيل.

create table if not exists leaders.tool_pages (
  tool_id text not null check (tool_id ~ '^[MIL]-T-[a-z][a-z0-9-]*$'),
  version integer not null check (version >= 1),
  meta jsonb not null check (jsonb_typeof(meta) = 'object'),
  body text not null check (char_length(body) between 1 and 200000),
  checksum text not null check (checksum ~ '^[0-9a-f]{64}$'),
  -- شروط النشر الثلاثة مكتملة في meta.release (مراجعة خبير، ومطابقة المصادر، والمراجعة القانونية)، بحكم أداة التحميل
  published boolean not null default false,
  loaded_at timestamptz not null default now(),
  primary key (tool_id, version)
);

create or replace function leaders.tool_pages_frozen() returns trigger language plpgsql as $$
begin
  raise exception 'نسخ صفحات الأدوات لا تُعدَّل ولا تُحذف: أدرج نسخة جديدة' using errcode = '42501';
end $$;
drop trigger if exists tool_pages_frozen on leaders.tool_pages;
create trigger tool_pages_frozen before update or delete on leaders.tool_pages for each row execute function leaders.tool_pages_frozen();

alter table leaders.tool_pages enable row level security;
revoke all on leaders.tool_pages from anon, authenticated;
-- مشغّل الصف لا يعمل مع TRUNCATE، فيُسحب من مفتاح الخدمة كذلك: لا يُفرَّغ الجدول إلا بترحيل صريح
revoke truncate on leaders.tool_pages from service_role;

insert into leaders.schema_migrations (name) values ('20261212130000_leaders_tool_pages') on conflict do nothing;
