-- ════════════════════════════════════════════════════════════════
-- سحب صلاحيات زائدة لـ anon وauthenticated على سبعة تسلسلات وجدولي رموز دخول المخطِّط (عيب قاعدة البيانات 6، اعتمده المالك 2026-12-05)
-- ════════════════════════════════════════════════════════════════
-- فحص RLS الليلي (scripts/db/rls-audit.mjs في schema-check.yml، تشغيل 47260360138) وجد على القاعدة الحية 11 مخالفة كلها
-- من منح Supabase الافتراضي في مخطط public:
--   sequence-grant: USAGE وUPDATE لـ anon وauthenticated على admin_audit_log_id_seq وadmin_role_permissions_id_seq
--     وemail_otps_id_seq وmail_log_id_seq وpage_views_id_seq وprocess_details_id_seq وreports_id_seq، فيُقدَّم أي منها
--     أو يُعاد ضبطه بمفتاح anon (setval) فتتصادم المعرّفات.
--   grant-no-policy: SELECT وINSERT وUPDATE وDELETE لـ anon وauthenticated على planner_login_otps وplanner_otp_attempts،
--     ولا سياسة RLS عليهما لأي منهما.
-- لا مسار حقيقي يحتاجها (فُحص الكود): جداول السبعة تُكتب بمفتاح الخدمة، أو بلا سياسة كتابة لـ anon وauthenticated فـ RLS
-- يرفض قبل أن يُطلب التسلسل. الاستثناء الوحيد page_views (يدرج فيها analytics.js بمفتاح anon بسياسة مقصودة)، وعمودها
-- identity، وتوليد identity لا يفحص صلاحية التسلسل، فالإدراج يبقى. process_details قراءة عامة وحدها، ولا تحتاج التسلسل.
-- وجدولا رموز الدخول لا يمسهما إلا خادم المخطِّط بمفتاح الخدمة ودالتاه SECURITY DEFINER (planner_log_otp_attempt
-- وplanner_check_otp_rate)، وRLS بلا سياسة يرفض أصلًا، فالسحب تنظيف بلا أثر وظيفي ويمنع رجوعه لو عُطّلت RLS يومًا.
-- service_role وpostgres لا يُمسّان. كل كائن مشروط بوجوده (تطبيقات مشاركة قد لا تكون في القاعدة الهدف). آمن لإعادة التشغيل،
-- ولا بيانات تتغير.
-- الإرجاع: grant usage, select, update on sequence public.<الاسم> to anon, authenticated;
--          grant select, insert, update, delete on public.planner_login_otps, public.planner_otp_attempts to anon, authenticated;

do $$
declare o text;
begin
  foreach o in array array['admin_audit_log_id_seq', 'admin_role_permissions_id_seq', 'email_otps_id_seq', 'mail_log_id_seq',
                           'page_views_id_seq', 'process_details_id_seq', 'reports_id_seq'] loop
    if to_regclass('public.' || o) is null then raise notice 'skipped (missing): public.%', o; continue; end if;
    execute format('revoke all on sequence public.%I from anon, authenticated', o);
  end loop;
  foreach o in array array['planner_login_otps', 'planner_otp_attempts'] loop
    if to_regclass('public.' || o) is null then raise notice 'skipped (missing): public.%', o; continue; end if;
    execute format('revoke all on table public.%I from anon, authenticated', o);
  end loop;
end $$;

insert into leaders.schema_migrations (name) values ('20261205110100_revoke_excess_grants') on conflict do nothing;
