-- ════════════════════════════════════════════════════════════════
-- إلغاء تجميد SSPDF: قرار المالك 2026-11-29 «فصل لا تجميد» (يلغي D13). SSPDF تطبيق قائم يجب أن يعمل، لا حذف ولا إيقاف
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant دوال leaders-api وadmin-api لا تقرأ مخطط sspdf، فهو يعيد صلاحيات تطبيق SSPDF وحده
-- يعيد ما سحبه 20261107110000_sspdf_freeze لدور authenticated وحده (التطبيق لا يعمل إلا بعد الدخول):
-- usage على المخطط، وقراءة الجداول وكتابتها، واستعمال التسلسلات، وتنفيذ الدوال، والصلاحيات الافتراضية نفسها لما يُنشأ لاحقًا.
-- لا يعيد شيئًا لـ anon ولا لـ public: الترحيل الوحيد في المستودع الذي منح صلاحية في sspdf قبل التجميد
-- (20261021130000_definer_functions) منح authenticated تنفيذ bootstrap_admin وسحبه صراحة من public وanon.
-- RLS على جداول sspdf لا يُمس (التجميد لم يمسها)، وينبّه الترحيل على أي جدول بلا RLS. لا يمس مخططًا غير sspdf.
-- الخطة: docs/ops/2026-11-29-فصل-sspdf-v1.md (المرحلة م0). آمن لإعادة التشغيل، ولا يفعل شيئًا إن لم يوجد المخطط أو الدور.

do $$
declare t text;
begin
  if to_regnamespace('sspdf') is null then
    raise notice 'sspdf: المخطط غير موجود، لا شيء يُعاد';
    return;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    raise notice 'sspdf: الدور authenticated غير موجود، لا شيء يُعاد';
    return;
  end if;
  grant usage on schema sspdf to authenticated;
  grant select, insert, update, delete on all tables in schema sspdf to authenticated;
  grant usage, select on all sequences in schema sspdf to authenticated;
  grant execute on all functions in schema sspdf to authenticated;
  alter default privileges in schema sspdf grant select, insert, update, delete on tables to authenticated;
  alter default privileges in schema sspdf grant usage, select on sequences to authenticated;
  alter default privileges in schema sspdf grant execute on functions to authenticated;
  for t in select c.relname from pg_class c where c.relnamespace = 'sspdf'::regnamespace
             and c.relkind in ('r', 'p') and not c.relrowsecurity loop
    raise warning 'sspdf.%: جدول بلا RLS صار مقروءًا لـ authenticated، فعّل RLS عليه', t;
  end loop;
end $$;

insert into leaders.schema_migrations (name) values ('20261130140000_sspdf_unfreeze') on conflict do nothing;
