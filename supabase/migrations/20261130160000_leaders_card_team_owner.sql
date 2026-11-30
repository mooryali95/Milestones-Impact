-- ════════════════════════════════════════════════════════════════
-- «أعد الإسناد إلى الفريق» إسناد فعلي (مراجعة ميزة بوابة البطاقة 2026-11-30)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant قبله يرد «أعد الإسناد» برسالة «غير متاح الآن» (missingColumn في admin.ts)، وقوائم المستشار تقرأ العمود بقراءة مستقلة تعامل غيابه كلا إسناد
-- review_owner = 'team': البطاقة المسلّمة خرجت من قائمة المستشار إلى الفريق، فلا يراها في «للقراءة» ولا يقرر فيها،
-- ولا يتكرر عنها سطر «تأخرت عند المستشار» في الملخص. يُفرَّغ بأي قرار عليها فيعود التسليم التالي إلى المستشار.
-- عمود جديد فارغ: لا تغيير بيانات قائمة فلا نسخة احتياطية.
alter table leaders.model_submissions add column if not exists review_owner text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'model_submissions_review_owner_chk') then
    alter table leaders.model_submissions add constraint model_submissions_review_owner_chk check (review_owner is null or review_owner = 'team');
  end if;
end $$;
comment on column leaders.model_submissions.review_owner is 'team: أُسندت مراجعة البطاقة إلى الفريق بإجراء «أعد الإسناد» (cardAction في admin.ts)، فتخرج من قائمة المستشار. يُفرَّغ بالقرار';

insert into leaders.schema_migrations (name) values ('20261130160000_leaders_card_team_owner') on conflict do nothing;
