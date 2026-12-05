-- ════════════════════════════════════════════════════════════════
-- المنظومة: الهوية المفتوحة والخطة المجانية (قرار المالك 2026-12-05)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant لا شفرة تعتمد على القيمة: قبله يبقى المخطِّط وSSPDF لمن اعتُمد مساره أو مُنح، وحساب المخطِّط الجديد ينتظر الاعتماد، كما كان
-- الهوية واحدة ومفتوحة، والاشتراك لكل منصة: من دخل أداة جرّبها وصارت له بقية الأدوات.
--   1. المخطِّط وSSPDF يصيران مفتوحين لكل عضو في المنظومة (gate = free). الخطة المجانية حدها خمسة مشاريع،
--      مفروض في القاعدة من ترحيل 20261201710000، وما فوقه بقرار المالك أو باشتراك.
--   2. حساب المخطِّط الجديد يُعتمد عند إنشائه، فيجرّب صاحبه الأداة بلا انتظار. المرفوض يبقى مرفوضًا،
--      والحسابات المعلّقة قبل هذا الترحيل تبقى لقرار المالك من لوحة المخطِّط.
-- لا بنية تتغير: عمود gate في صفين، وقيمتاهما قبل التغيير محفوظتان في جدول النسخة.
-- restore: update public.eco_apps a set gate = b.gate from public.backup_20261205_eco_apps_gate b where a.key = b.key;
--          drop trigger if exists eco_planner_trial_approve on public.planner_profiles;
create table if not exists public.backup_20261205_eco_apps_gate as select key, gate from public.eco_apps where key in ('planner', 'sspdf');
alter table public.backup_20261205_eco_apps_gate enable row level security;
revoke all on public.backup_20261205_eco_apps_gate from anon, authenticated;

update public.eco_apps set gate = 'free', changed_at = now(), changed_by = 'migration:20261205100000' where key in ('planner', 'sspdf') and gate = 'program';

-- اعتماد حساب المخطِّط الجديد عند إنشائه. بعد الإدراج لا قبله: سياسة الصفوف تشترط أن يُدرج العضو صفه معلّقًا بدور عضو،
-- فيبقى شرطها كما هو (لا يمنح أحد نفسه دورًا)، ثم يعتمده الزناد بصلاحية القاعدة
create or replace function public.eco_planner_trial_approve()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  update public.planner_profiles set status = 'approved', approved_at = now()
  where id = new.id and status = 'pending' and role = 'member';
  return null;
end
$function$;
comment on function public.eco_planner_trial_approve() is 'اعتماد حساب المخطِّط الجديد عند إنشائه (الخطة المجانية: خمسة مشاريع)';
revoke all on function public.eco_planner_trial_approve() from public, anon, authenticated;

drop trigger if exists eco_planner_trial_approve on public.planner_profiles;
create trigger eco_planner_trial_approve after insert on public.planner_profiles
  for each row when (new.status = 'pending' and new.role = 'member') execute function public.eco_planner_trial_approve();

insert into leaders.schema_migrations (name) values ('20261205100000_ecosystem_open_identity') on conflict do nothing;
