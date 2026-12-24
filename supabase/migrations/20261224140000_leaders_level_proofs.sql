-- deploy-gate: tolerant قبله لا يُفتح مفتاح «ابدأ بمستوى مبدئي» فيبقى الاعتماد أولًا كما كان، وكل ما عداه يعمل
-- ════════════════════════════════════════════════════════════════
-- إثبات المستوى من عمل المشارك (تصور إثبات المستوى، المرحلة أ2، اعتماد المالك 2026-12-24)
-- ════════════════════════════════════════════════════════════════
-- placements.source: قيمة ثالثة provisional لمستوى فتح الرحلة ولم يثبت بعد (approved_at فارغ). لا صف قائم يتغير.
-- level_proofs: صف لكل إطار: مستوى القياس، وإجابة المشارك، وقراءة إنسان، والحديث، والقرار، والاعتراض الواحد.
-- لا يفتح الترحيل شيئًا وحده: المفتاح level_opening في app_settings يبقى على الاعتماد حتى تغيّره الإدارة.
-- التراجع: drop table leaders.level_proofs; ثم إعادة قيد المصدر إلى قيمتيه بعد التحقق أن لا صف مبدئيًا.

alter table leaders.placements drop constraint if exists placements_source_check;
alter table leaders.placements add constraint placements_source_check check (source in ('assessment', 'admin', 'provisional')) not valid;
alter table leaders.placements validate constraint placements_source_check;

create table if not exists leaders.level_proofs (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references leaders.participants(id) on delete cascade,
  dimension       text not null references leaders.dimensions(key),
  assessment_id   uuid references leaders.assessments(id) on delete set null,
  exam_level      text not null references leaders.levels(key),
  sampled         boolean not null default false,
  status          text not null default 'open' check (status in ('open', 'submitted', 'offer', 'talk', 'confirmed')),
  variant         text not null default 'own' check (variant in ('own', 'case')),
  answer          text check (answer is null or char_length(answer) <= 2000),
  submitted_at    timestamptz,
  read_level      text references leaders.levels(key),
  read_note       text check (read_note is null or char_length(read_note) <= 1000),
  read_by         text check (read_by is null or char_length(read_by) <= 254),
  read_at         timestamptz,
  offer_level     text references leaders.levels(key),
  talk_reason     text check (talk_reason is null or talk_reason in ('advanced', 'below', 'sample', 'no_proof')),
  talk_level      text references leaders.levels(key),
  talk_note       text check (talk_note is null or char_length(talk_note) <= 1000),
  talk_by         text check (talk_by is null or char_length(talk_by) <= 254),
  talk_at         timestamptz,
  final_level     text references leaders.levels(key),
  decided_by      text check (decided_by is null or char_length(decided_by) <= 254),
  decided_at      timestamptz,
  objection       text check (objection is null or char_length(objection) <= 1000),
  objected_at     timestamptz,
  objection_note  text check (objection_note is null or char_length(objection_note) <= 1000),
  objection_by    text check (objection_by is null or char_length(objection_by) <= 254),
  objection_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (participant_id, dimension)
);
create index if not exists level_proofs_waiting_idx on leaders.level_proofs (status, submitted_at) where status <> 'confirmed' or objected_at is not null;
create index if not exists level_proofs_assessment_idx on leaders.level_proofs (assessment_id);

alter table leaders.level_proofs enable row level security;
revoke all on leaders.level_proofs from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant all on leaders.level_proofs to service_role;
end if; end $$;
comment on table leaders.level_proofs is 'إثبات المستوى: دليل المشارك لكل إطار وقراءته وقراره. لا يصل جهته، ولا يرى القارئ نتيجة القياس قبل حفظ قراءته';

-- دمج حسابين للشخص نفسه: المثبت قبل غيره، ثم الأحدث قرارًا، ثم الأبعد في مراحل الإثبات، كما يفوز التسكين المعتمد.
-- والتسكين المبدئي يسبق ما ينتظر الاعتماد، فلا تُغلق رحلة فُتحت. وبقية الحالات كما هي حرفيًا
CREATE OR REPLACE FUNCTION leaders.merge_rank(p_tbl text, r jsonb)
 RETURNS numeric[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'leaders', 'public'
AS $function$
  select case split_part(p_tbl, '.', 2)
    when 'final_evaluations' then array[coalesce(array_position(array['draft', 'returned', 'pending', 'approved'], r ->> 'status'), 0), leaders.merge_epoch(r ->> 'decided_at'), leaders.merge_epoch(r ->> 'updated_at')]
    when 'handbook_progress' then array[coalesce((r ->> 'quiz_score')::numeric, 0), leaders.merge_epoch(r ->> 'completed_at')]
    when 'reading_progress' then array[coalesce((r ->> 'active_seconds')::numeric, 0), coalesce((r ->> 'words')::numeric, 0)]
    when 'video_progress' then array[(r ->> 'completed_at' is not null)::int, coalesce((r ->> 'watched_seconds')::numeric, 0), leaders.merge_epoch(r ->> 'completed_at')]
    when 'content_progress' then array[(r ->> 'completed_at' is not null)::int, coalesce((r ->> 'watched_seconds')::numeric, 0), leaders.merge_epoch(r ->> 'completed_at')]
    when 'participant_requirements' then array[coalesce(array_position(array['pending', 'returned', 'submitted', 'done'], r ->> 'status'), 0), leaders.merge_epoch(r ->> 'completed_at'), leaders.merge_epoch(r ->> 'submitted_at')]
    when 'placements' then array[(r ->> 'approved_at' is not null)::int, leaders.merge_epoch(r ->> 'approved_at'), (r ->> 'source' = 'provisional')::int, leaders.merge_epoch(r ->> 'decided_at')]
    when 'participant_milestones' then array[(r ->> 'done_at' is not null)::int, leaders.merge_epoch(r ->> 'done_at'), leaders.merge_epoch(r ->> 'updated_at')]
    when 'assessments' then array[(r ->> 'status' = 'submitted')::int, leaders.merge_epoch(r ->> 'submitted_at'), leaders.merge_epoch(r ->> 'started_at')]
    when 'level_proofs' then array[(r ->> 'status' = 'confirmed')::int, leaders.merge_epoch(r ->> 'decided_at'), coalesce(array_position(array['open', 'submitted', 'offer', 'talk'], r ->> 'status'), 0), leaders.merge_epoch(r ->> 'submitted_at')]
    else null end
$function$;

insert into leaders.schema_migrations (name) values ('20261224140000_leaders_level_proofs') on conflict do nothing;
