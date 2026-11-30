-- ════════════════════════════════════════════════════════════════
-- جهة العمل الفعلية ودولة المشارك (H4/H5/R6، تصور المرحلة 4)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الدوال تقرأ المشارك بـ'*' فغياب العمودين يعني «لم يُكتب»، وحفظ المشارك قبل الترحيل يُعاد بدونهما (participant.ts) وحفظ الإدارة يرد برسالة واضحة (admin.ts)
-- organization_name يُستبدل باسم الجهة الراعية بالمشغّل participants_org_name (الترحيل 20261029120000)، فضاعت جهة العمل التي
-- كتبها المشارك («سفراء» بدل جمعية السعادة للتربية والتنمية). العمودان هنا خارج المشغّل: لا يذكرهما ولا يكتبهما.
-- عمودان جديدان بلا تعبئة: الجهات الحقيقية لا تُسترجع آليًا (إجراء مالك: تُجمع من المشاركين، تقرير «بيانات الجهة الناقصة»)
-- فلا تغيير بيانات قائمة ولا نسخة احتياطية.
alter table leaders.participants add column if not exists employer_name text;
alter table leaders.participants add column if not exists country text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'participants_employer_name_len') then
    alter table leaders.participants add constraint participants_employer_name_len check (employer_name is null or char_length(employer_name) <= 200);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'participants_country_iso2') then
    alter table leaders.participants add constraint participants_country_iso2 check (country is null or country ~ '^[A-Z]{2}$');
  end if;
end $$;
comment on column leaders.participants.employer_name is 'جهة العمل الفعلية كما يكتبها المشارك أو الإدارة. لا يمسها المشغّل participants_org_name (organization_name نسخة اسم الجهة الراعية)';
comment on column leaders.participants.country is 'دولة المشارك: رمز ISO 3166-1 alpha-2 (countries.js)، والاسم العربي يُشتق عند العرض';

insert into leaders.schema_migrations (name) values ('20261130300000_leaders_participant_employer_country') on conflict do nothing;
