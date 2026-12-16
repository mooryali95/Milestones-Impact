-- deploy-gate: tolerant غياب الجدول يُقرأ «ملاحظة الفصل الواحدة» من feedback_ar كما كانت (chapter-threads.js fallbackThread)، ورد المشارك وحالة «تمت» يُخفيان
-- ════════════════════════════════════════════════════════════════
-- سلسلة ملاحظات لكل فصل من وثيقة المبادرة (صفحة المبادرة، المرحلة 7، بموافقة المالك 2026-12-15): المشارك يرد
-- ════════════════════════════════════════════════════════════════
-- الجذر ملاحظة من الفريق (الإدارة أو المستشار) على تسليم الفصل، مفتوحة أو تمت، وتحتها ردود الفريق والمشارك بالوقت.
-- feedback_ar يبقى كما هو ويُكتب مع كل رسالة من الفريق (آخرها)، فما يقرؤه اليوم لا يتغير.
-- الحد الأدنى: لا اسم ولا بريد للمشارك (author_ref فارغ له)، وبريد الفريق داخلي لا يخرج في حمولة المشارك ولا في نسخة بياناته.
-- الحذف: بمفتاحي المشارك والتسليم (on delete cascade)، والدمج عام بالمفاتيح الأجنبية (merge_participants) فلا تعديل عليه.
-- التعبئة: كل ملاحظة فصل قائمة (feedback_ar) تصير أول رسالة في سلسلتها، مرة واحدة، والنص الكامل يبقى في feedback_ar.
-- التراجع: drop table leaders.chapter_notes;

create table if not exists leaders.chapter_notes (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid not null references leaders.participants(id) on delete cascade,
  submission_id  uuid not null references leaders.model_submissions(id) on delete cascade,
  parent_id      uuid references leaders.chapter_notes(id) on delete cascade,
  author_kind    text not null check (author_kind in ('staff', 'participant')),
  -- بريد الكاتب من الفريق، داخلي لا يُعرض للمشارك؛ فارغ لرد المشارك
  author_ref     text,
  -- الصفة المعروضة للمشارك بدل الاسم
  author_as      text check (author_as in ('admin', 'expert')),
  -- رسالة الفريق بسقف feedback_ar نفسه (4000) فلا تُقص، ورد المشارك حتى 2000
  body           text not null check (char_length(btrim(body)) between 1 and 4000),
  status         text not null default 'open' check (status in ('open', 'resolved')),
  created_at     timestamptz not null default now(),
  resolved_at    timestamptz,
  resolved_by    text,
  constraint chapter_notes_author_ref check ((author_kind = 'participant') = (author_ref is null)),
  constraint chapter_notes_author_as check ((author_kind = 'staff') = (author_as is not null)),
  constraint chapter_notes_participant_len check (author_kind = 'staff' or char_length(btrim(body)) <= 2000),
  constraint chapter_notes_reply_open check (parent_id is null or (status = 'open' and resolved_at is null))
);

create index if not exists chapter_notes_submission_idx on leaders.chapter_notes (submission_id, created_at);
create index if not exists chapter_notes_participant_idx on leaders.chapter_notes (participant_id);
create index if not exists chapter_notes_parent_idx on leaders.chapter_notes (parent_id);

alter table leaders.chapter_notes enable row level security;
revoke all on leaders.chapter_notes from public, anon, authenticated;
grant all on leaders.chapter_notes to service_role;

comment on table leaders.chapter_notes is 'سلسلة ملاحظات فصل وثيقة المبادرة: ملاحظة الفريق (مفتوحة أو تمت) وردود الفريق والمشارك';

-- تعبئة مرة واحدة لفصول الوثيقة غير البطاقة (chapterNoteOnly): الكاتب من آخر submission.review كتب ملاحظة، وإلا reviewed_by.
-- الصفة من السجل، وبلا سجل: خبير إن كان reviewed_by بريد خبير، وإلا فريق البرنامج. و'unknown' علامة داخلية لملاحظة قديمة
-- لا يُعرف كاتبها (لا سجل ولا reviewed_by)، لا تُعرض لأحد (author_ref لا يخرج من الخادم)
-- النص كاملًا (حتى 4000 كسقف feedback_ar)، فلا يُقص شيء من الملاحظة القائمة
insert into leaders.chapter_notes (participant_id, submission_id, author_kind, author_ref, author_as, body, created_at)
select s.participant_id, s.id, 'staff',
       coalesce(ev.actor, s.reviewed_by, 'unknown'),
       case when ev.after is not null then (case when ev.after->>'as' = 'admin' then 'admin' else 'expert' end)
            when exists (select 1 from leaders.experts x where lower(x.email) = lower(s.reviewed_by)) then 'expert'
            else 'admin' end,
       left(btrim(s.feedback_ar), 4000),
       coalesce(ev.created_at, s.reviewed_at, now())
from leaders.model_submissions s
join leaders.learning_models m on m.id = s.model_id
left join lateral (
  select a.actor, a.after, a.created_at from leaders.audit_log a
  where a.entity_id = s.id::text and a.action = 'submission.review'
    and coalesce(a.after->>'has_note', 'true') <> 'false' and coalesce(a.after->>'read_only', 'false') <> 'true'
  order by a.created_at desc limit 1
) ev on true
where s.feedback_ar is not null and btrim(s.feedback_ar) <> ''
  and m.capstone_sort is not null and m.key <> 'initiative-charter'
  and not exists (select 1 from leaders.chapter_notes n where n.submission_id = s.id);

insert into leaders.schema_migrations (name) values ('20261216100000_leaders_chapter_threads') on conflict do nothing;
