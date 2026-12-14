-- deploy-gate: tolerant الحفظ يكتب النسخة السابقة ويعيد الحفظ بدونها إن غاب العمود، والقراءة تعود إلى ما كان (ملاحظة الإعادة وحدها)
-- ════════════════════════════════════════════════════════════════
-- النسخة السابقة من بطاقة المبادرة عند إعادة تسليمها (قرار المالك 2026-12-14)
-- ════════════════════════════════════════════════════════════════
-- كانت إعادة تسليم البطاقة المعادة تكتب فوق إجاباتها، فلا يرى الخبير «ما تغيّر» كما يراه في الوثيقة. صار الخادم (modelSave)
-- ينسخ إجابات البطاقة المعادة قبل الكتابة فوقها إلى previous_answers ووقتها في previous_at، عند إرسالها للاعتماد وحده،
-- ولبطاقة المبادرة وحدها. الحد الأدنى: نسخة واحدة لا سجل، تُمحى عند اعتماد البطاقة (المحفز أدناه)، فلا تبقى بعد أن يُستغنى عنها.
-- لا تعبئة لما مضى. لا يراه إلا الخادم (صلاحيات الجدول كما هي). لا نقل ولا حذف لأي بيانات قائمة.
-- التراجع: drop trigger model_submissions_previous_clear on leaders.model_submissions;
--   drop function leaders.model_submissions_previous_clear();
--   alter table leaders.model_submissions drop column previous_answers, drop column previous_at;

do $$
begin
  if to_regclass('leaders.model_submissions') is null then
    raise notice 'leaders.model_submissions غير موجود، تخطٍّ';
    return;
  end if;
  alter table leaders.model_submissions add column if not exists previous_answers jsonb;
  alter table leaders.model_submissions add column if not exists previous_at timestamptz;
  if not exists (select 1 from pg_constraint where conname = 'model_submissions_previous_answers_object') then
    alter table leaders.model_submissions add constraint model_submissions_previous_answers_object
      check (previous_answers is null or jsonb_typeof(previous_answers) = 'object');
  end if;
end $$;

-- الاعتماد يمحو النسخة السابقة أيًّا كان مساره (الخبير، والإدارة، والاعتماد الجماعي، واعتماد الوثيقة)
create or replace function leaders.model_submissions_previous_clear() returns trigger
  language plpgsql set search_path = leaders, pg_temp as $$
begin
  if new.status = 'reviewed' and (new.previous_answers is not null or new.previous_at is not null) then
    new.previous_answers := null;
    new.previous_at := null;
  end if;
  return new;
end $$;

do $$
begin
  if to_regclass('leaders.model_submissions') is null then return; end if;
  drop trigger if exists model_submissions_previous_clear on leaders.model_submissions;
  create trigger model_submissions_previous_clear before insert or update on leaders.model_submissions
    for each row execute function leaders.model_submissions_previous_clear();
end $$;

revoke all on function leaders.model_submissions_previous_clear() from public, anon, authenticated;

comment on column leaders.model_submissions.previous_answers is 'إجابات بطاقة المبادرة المعادة قبل إعادة تسليمها، لعرض «ما تغيّر» للخبير؛ تُمحى عند الاعتماد';

insert into leaders.schema_migrations (name) values ('20261214090000_leaders_card_previous_answers') on conflict do nothing;
