-- deploy-gate: tolerant قبله لا ترى الجهة متوسطات 360، وتبقى الأعداد ونسبة الاستجابة كما هي (و360 مطفأ أصلًا)
-- ════════════════════════════════════════════════════════════════
-- متوسطات الجهة في تقييم 360 تُحفظ بين تحديث وآخر (المرحلة 3 من تصور حد الإخفاء، اعتمده المالك 2026-12-28)
-- ════════════════════════════════════════════════════════════════
-- كانت تُحسب في كل فتح، فمن قارن متوسط الجهة قبل تقرير جديد وبعده استخرج تقدير صاحبه تقريبًا. الآن يُعرض المحفوظ،
-- ولا يتغير رقم إلا بتقارير جديدة من خمسة أشخاص (orgAverages في feedback360.js).
-- averages: لكل إطار رقمان { v المتوسط، n عدد الأشخاص، at وقت أحدث تقرير دخله }. لا معرّف شخص ولا تقرير.
-- revision: شرط الكتابة، فقارئان معًا يريان المحفوظ نفسه. يقرؤه ويكتبه feedback360.ts وحده.
-- التراجع: drop table leaders.feedback_org_averages;

create table if not exists leaders.feedback_org_averages (
  organization_id uuid primary key references leaders.organizations(id) on delete cascade,
  averages        jsonb not null check (jsonb_typeof(averages) = 'object'),
  revision        integer not null default 1 check (revision > 0),
  updated_at      timestamptz not null default now()
);

alter table leaders.feedback_org_averages enable row level security;
revoke all on leaders.feedback_org_averages from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant all on leaders.feedback_org_averages to service_role;
end if; end $$;
comment on table leaders.feedback_org_averages is 'متوسطات الجهة المحفوظة في تقييم 360: أرقام مجمّعة بلا معرّف شخص.';

insert into leaders.schema_migrations (name) values ('20261228120000_leaders_f360_org_averages') on conflict do nothing;
