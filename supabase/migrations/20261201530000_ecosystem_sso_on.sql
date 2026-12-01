-- ════════════════════════════════════════════════════════════════
-- المنظومة، المرحلة 2: تفعيل العبور بلا دخول ثانٍ إلى المخطِّط وSSPDF (قرار المالك 2026-12-01)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant قبله تفتح بطاقة الأداة في صفحة المنظومة الأداة بدخولها المعتاد، وبعده تصدر لها تذكرة عبور. لا شفرة تعتمد على القيمة
-- الأداتان صارتا تستقبلان تذكرة العبور (Planner#100، وSSPDF في #634)، فيُعلَّم ذلك في سجل المنتجات.
-- لا بنية تتغير: عمود sso في صفين، وقيمتاهما قبل التغيير محفوظتان في جدول النسخة.
-- والإدارة تفصل أي منصة من تبويب «المنظومة» متى شاءت، فيتوقف العبور إليها فورًا.
-- restore: update public.eco_apps a set sso = b.sso from public.backup_20261201_eco_apps_sso b where a.key = b.key
create table if not exists public.backup_20261201_eco_apps_sso as select key, sso from public.eco_apps where key in ('planner', 'sspdf');
alter table public.backup_20261201_eco_apps_sso enable row level security;
revoke all on public.backup_20261201_eco_apps_sso from anon, authenticated;

update public.eco_apps set sso = true where key in ('planner', 'sspdf') and not sso;

insert into leaders.schema_migrations (name) values ('20261201530000_ecosystem_sso_on') on conflict do nothing;
