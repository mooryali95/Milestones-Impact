-- deploy-gate: tolerant الكود لا يعتمد على إدراج anon بعد أن صار analytics.js يرسل إلى الجامع وحده، والنسخ القديمة المخبأة في المتصفحات يُرفض إدراجها فتسقط صامتة
-- ════════════════════════════════════════════════════════════════
-- إغلاق الإدراج المباشر القديم في page_views بالمفتاح العام (الخطة المعتمدة من المالك، موعدها 2026-12-13)
-- ════════════════════════════════════════════════════════════════
-- منذ 20261130100000_site_analytics_edge تُرسل المواقع الثلاثة (mi وleaders وmatrix) زياراتها إلى جامع الحافة
-- workers/collect على المسار /_mi/c، وهو يدرج بمفتاح الخادم. وبقي إدراج anon طريق رجوع في shared/js/analytics.js إذا
-- فشل الجامع، فصار بابًا مفتوحًا يكتب فيه أي حامل للمفتاح العام صفوفًا بلا تصنيف ولا حد لكل مصدر.
-- الآن: سُحب طريق الرجوع من السكربت (الفشل يسقط صامتًا)، ويُغلق هنا في القاعدة: تُحذف سياسة الإدراج للعموم، وتُسحب منحة
-- الإدراج (كل الأعمدة) من anon وauthenticated. service_role والجامع لا يُمسّان، وRLS يبقى مفعّلًا، والحارس page_views_guard
-- يبقى كما هو (لا يمر به بعدها إلا إدراج الخادم). لا بيانات تتغير. آمن لإعادة التشغيل.
-- الإرجاع: grant insert (site, path, title, referrer, visit_id, device, lang) on public.page_views to anon;
--          create policy "anon can insert page views" on public.page_views for insert to anon with check (
--            char_length(site) <= 40 and char_length(path) <= 512 and coalesce(char_length(title), 0) <= 300
--            and coalesce(char_length(referrer), 0) <= 512 and char_length(visit_id) <= 64);

do $$ begin
  if to_regclass('public.page_views') is null then raise notice 'skipped (missing): public.page_views'; return; end if;
  drop policy if exists "anon can insert page views" on public.page_views;
  revoke insert on public.page_views from anon, authenticated;
end $$;

insert into leaders.schema_migrations (name) values ('20261212150000_page_views_close_anon_insert') on conflict do nothing;
