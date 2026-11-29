-- ════════════════════════════════════════════════════════════════
-- محور الدفعة: «ركّز على المبادرة» (تصور الدفعة المركزة، اعتمده المالك 2026-11-29)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الدالة تقرأ الدفعة بـ'*' فغياب العمود يعني بلا محور (focusOf في focus.js)، وحفظ المفتاح قبل الترحيل يفشل برسالة القاعدة
-- قيمة واحدة معروفة أو فارغ. الفارغ: الرحلة كما في البرنامج حرفًا. لا نسخ محتوى ولا كتابة في journey_stages.
alter table leaders.cohorts add column if not exists focus text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cohorts_focus_chk') then
    alter table leaders.cohorts add constraint cohorts_focus_chk check (focus is null or focus in ('initiative'));
  end if;
end $$;
comment on column leaders.cohorts.focus is 'محور الدفعة (focus.js): initiative يوجه الرحلة نحو وثيقة المبادرة وتبقى البقية «متاح لك أيضًا»؛ الفارغ بلا محور';

insert into leaders.schema_migrations (name) values ('20261130080000_leaders_cohort_focus') on conflict do nothing;
