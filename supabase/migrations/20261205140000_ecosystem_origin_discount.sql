-- ════════════════════════════════════════════════════════════════
-- المنظومة، المرحلة ج1: خصم القادم من أداة على رسم البرنامج (قرار المالك 2026-12-05)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant leaders-api (payments.ts) يتحمل غياب العمود والدالة: بلا خصم، والسعر سعر الإعداد كما كان
-- من دخل المنظومة أول مرة من أداة (المخطِّط، SSPDF، المصفوفة) وعضويته قائمة يدفع رسم البرنامج مخصومًا بالنسبة.
-- النسبة في إعداد الدفع وحده (مصدر السعر الواحد)، وصفر يطفئ الخصم. القياس خارج الخصم: سعره عند الحد الأدنى لبوابة الدفع.
-- لا يُخزَّن عن العضو شيء جديد: المنشأ مسجل في eco_members.origin_app منذ انضمامه.
-- النسبة المعتمدة 20 تأتي من افتراضي العمود عند إضافته، فلا يُعدَّل صف قائم. الإطفاء: صفر من إعداد الدفع في الإدارة.

alter table leaders.payment_settings add column if not exists eco_discount_pct integer not null default 20;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'payment_settings_eco_discount_pct_check') then
    alter table leaders.payment_settings add constraint payment_settings_eco_discount_pct_check check (eco_discount_pct between 0 and 90);
  end if;
end $$;
comment on column leaders.payment_settings.eco_discount_pct is 'نسبة خصم رسم البرنامج لمن دخل المنظومة من أداة. صفر: لا خصم';

-- منشأ عضو قائم العضوية، أو null
create or replace function public.eco_origin(p_email text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select m.origin_app from public.eco_members m
  where m.email = lower(btrim(coalesce(p_email, ''))) and m.left_at is null;
$function$;
comment on function public.eco_origin(text) is 'التطبيق الذي دخل منه عضو قائم المنظومة أول مرة (leaders-api: payments.ts)';
revoke all on function public.eco_origin(text) from public, anon, authenticated;
grant execute on function public.eco_origin(text) to service_role;

insert into leaders.schema_migrations (name) values ('20261205140000_ecosystem_origin_discount') on conflict do nothing;
