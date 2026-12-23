-- deploy-gate: tolerant قبله تقول بطاقة «تقويمي» في إعدادات الحساب إنها غير مفعّلة بعد، ولا رابط يُصدر، وكل ما عداها يعمل كما كان
-- ════════════════════════════════════════════════════════════════
-- رابط تقويم الإدارة (اعتماد المالك 2026-12-22): اشتراك في Google أو Apple أو Outlook يتحدث بنفسه
-- ════════════════════════════════════════════════════════════════
-- صف لكل مدير طلب رابطًا. لا يُخزَّن الرابط ولا الرمز: الرابط توقيع بسر المنصة على المعرّف ورقم النسخة (calendar-feed.ts)،
-- وزيادة النسخة تُبطل ما قبلها. last_read_at آخر مرة قرأه تقويم، بلا عنوان شبكة ولا نوع جهاز.
-- المفتاح بلا مرجع أجنبي لأن admin_users في مخطط public؛ وحساب حُذف أو أُوقف لا يفتح رابطه (يُفحص في كل قراءة).
-- التراجع: drop table leaders.admin_calendar_links;

create table if not exists leaders.admin_calendar_links (
  admin_id     uuid primary key,
  version      integer not null default 1 check (version > 0),
  active       boolean not null default true,
  last_read_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table leaders.admin_calendar_links enable row level security;
revoke all on leaders.admin_calendar_links from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant all on leaders.admin_calendar_links to service_role;
end if; end $$;

comment on table leaders.admin_calendar_links is 'رابط تقويم كل مدير: رقم نسخته وهل هو مفعّل وآخر قراءة، بلا الرابط نفسه';

insert into leaders.schema_migrations (name) values ('20261222130000_leaders_admin_calendar') on conflict do nothing;
