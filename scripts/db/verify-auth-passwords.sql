-- هل في حسابات المصادقة حساب له كلمة سر؟ التطبيقات كلها تدخل بالرمز أو بالعبور، والحسابات يُنشئها الخادم بلا كلمة سر،
-- فأي حساب له كلمة سر أُنشئ من خارج التطبيقات عبر التسجيل العام. قراءة فقط: لا يكتب شيئًا، ويُرجع أعدادًا بلا أي بريد.
-- يُشغَّل بسير migrate.yml في الوضع verify. كل فحص يرجع صفًا واحدًا (ok، detail) كما يقرؤه scripts/db/apply-migration.mjs --verify.

-- 1) حسابات لها كلمة سر. ok = لا حساب
select count(*) filter (where coalesce(u.encrypted_password, '') <> '') = 0 as ok,
       'المجموع=' || count(*) || ' · بكلمة سر=' || count(*) filter (where coalesce(u.encrypted_password, '') <> '')
       || ' · منها دخل فعلًا=' || count(*) filter (where coalesce(u.encrypted_password, '') <> '' and u.last_sign_in_at is not null)
       || ' · أحدثها=' || coalesce(to_char(max(u.created_at) filter (where coalesce(u.encrypted_password, '') <> ''), 'YYYY-MM-DD'), 'لا شيء') as detail
  from auth.users u;

-- 2) حسابات بكلمة سر ولها بيانات في أداة (الأثر الفعلي). ok = لا حساب
select count(*) = 0 as ok,
       'بكلمة سر ولها ملف في المخطِّط أو عضوية في المنظومة=' || count(*) as detail
  from auth.users u
 where coalesce(u.encrypted_password, '') <> ''
   and (exists (select 1 from public.planner_profiles p where p.id = u.id)
        or exists (select 1 from public.eco_members m where m.left_at is null and lower(m.email) = lower(u.email)));
