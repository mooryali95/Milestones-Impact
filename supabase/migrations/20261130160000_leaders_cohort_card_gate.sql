-- ════════════════════════════════════════════════════════════════
-- بوابة بطاقة المبادرة لكل دفعة (تصور «تنطلق الدفعة بعد تسليم البطاقة»، قرار المالك 2026-11-30: «تنطلق، مع إعداد لكل دفعة»)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الدالة تقرأ الدفعة بـ'*' فغياب العمود يعني provisional (cardGateOf في logic.js)، وحفظ الإعداد قبل الترحيل يفشل برسالة القاعدة
-- provisional (الأصل): الرحلة تمضي بعد تسليم البطاقة والمستشار يراجعها خلال يومي عمل. approval: الرحلة تنتظر اعتمادها.
-- يُحسم في acceptOf وحدها ويُلغي config.accept للبطاقة. عمود بقيمة افتراضية: لا تغيير بيانات قائمة فلا نسخة احتياطية.
alter table leaders.cohorts add column if not exists card_gate text not null default 'provisional';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cohorts_card_gate_chk') then
    alter table leaders.cohorts add constraint cohorts_card_gate_chk check (card_gate in ('provisional', 'approval'));
  end if;
end $$;
comment on column leaders.cohorts.card_gate is 'بوابة بطاقة المبادرة في الرحلة (cardGateOf في logic.js): provisional تنطلق الرحلة بعد التسليم، approval تنتظر الاعتماد. اعتماد البطاقة شرط تسليم الوثيقة في الحالين';

insert into leaders.schema_migrations (name) values ('20261130160000_leaders_cohort_card_gate') on conflict do nothing;
