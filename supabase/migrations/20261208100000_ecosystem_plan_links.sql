-- ════════════════════════════════════════════════════════════════
-- المنظومة، الاستمرارية 1: ربط المبادرة بخطتها في المخطِّط (اعتماد المالك 2026-12-08)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant leaders-api (eco-plan.ts) يتحمل غياب الجدول: الحال «غير جاهز» فلا يظهر الزر ولا تُسلَّم بذرة، والمفتاح ECO_PLAN مغلق
-- «حوّل مبادرتك إلى خطة»: المخطِّط يبني الخطة بنفسه من بذرة يحسبها خادم القادة عند الطلب ولا تُخزَّن.
-- لا يُحفظ هنا إلا الرابط: صف واحد لكل مبادرة (وثيقة واحدة لكل مشارك)، فيه رقم الخطة ووقت إنشائها. لا محتوى ولا بريد.
-- حذف المشارك يحذف رابطه. حذف الخطة في المخطِّط لا يُتابع هنا: الخادم يرى غيابها عند الطلب التالي فيسمح بإعادة الإنشاء.

create table if not exists public.eco_plan_links (
  participant_id uuid not null references leaders.participants(id) on delete cascade,
  project_id text not null,
  created_at timestamptz not null default now(),
  constraint eco_plan_links_pkey primary key (participant_id),
  constraint eco_plan_links_project_key unique (project_id),
  constraint eco_plan_links_project_chk check (length(project_id) between 1 and 100)
);
comment on table public.eco_plan_links is 'ربط مبادرة المشارك في القادة بخطتها في المخطِّط: صف لكل مبادرة، بلا محتوى (leaders-api: eco-plan.ts)';

alter table public.eco_plan_links enable row level security;
revoke all on public.eco_plan_links from public, anon, authenticated;
grant select, insert, update, delete on public.eco_plan_links to service_role;

insert into leaders.schema_migrations (name) values ('20261208100000_ecosystem_plan_links') on conflict do nothing;
