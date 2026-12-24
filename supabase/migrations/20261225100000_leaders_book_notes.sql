-- deploy-gate: tolerant قبله لا تظهر في الكتاب أدوات التمييز والملاحظة والسؤال (ready=false)، والقراءة والعلامات كما هي
-- ════════════════════════════════════════════════════════════════
-- الكتاب التفاعلي، المرحلتان 2 و3 (اعتماد المالك 2026-12-24): تمييز وملاحظات خاصة، وسؤال الخبير من موضعه في الكتاب
-- ════════════════════════════════════════════════════════════════
-- book_marks: ما ميّزه المشارك وما كتبه لنفسه. خاص به، ولا مسار يقرؤه لغيره.
-- book_questions: سؤاله لخبيره على مقطع، وردوده. الجذر يحمل موضع المقطع وحالته، والردود تحته بلا موضع.
-- الموضع: بصمة الفقرة ونص المقطع وما قبله وبعده ومفتاح القسم، فيبقى بعد تعديل الباب، وما تعذّر موضعه يبقى بنصه.
-- الباب يُحذف أو يُستبدل فتبقى الملاحظة باسمه (on delete set null).
-- التراجع: drop table leaders.book_questions, leaders.book_marks;

create table if not exists leaders.book_marks (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references leaders.participants(id) on delete cascade,
  module_id       uuid references leaders.handbook_modules(id) on delete set null,
  chapter_title   text not null check (char_length(chapter_title) between 1 and 300),
  section_key     text not null default '' check (char_length(section_key) <= 300),
  block_hash      text not null check (char_length(block_hash) between 1 and 32),
  quote           text not null check (char_length(quote) between 1 and 600),
  prefix          text not null default '' check (char_length(prefix) <= 64),
  suffix          text not null default '' check (char_length(suffix) <= 64),
  note            text check (note is null or char_length(btrim(note)) between 1 and 2000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists book_marks_participant_idx on leaders.book_marks (participant_id, created_at);
create index if not exists book_marks_module_idx on leaders.book_marks (module_id);

create table if not exists leaders.book_questions (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references leaders.participants(id) on delete cascade,
  parent_id       uuid references leaders.book_questions(id) on delete cascade,
  module_id       uuid references leaders.handbook_modules(id) on delete set null,
  chapter_title   text check (chapter_title is null or char_length(chapter_title) between 1 and 300),
  section_key     text check (section_key is null or char_length(section_key) <= 300),
  block_hash      text check (block_hash is null or char_length(block_hash) between 1 and 32),
  quote           text check (quote is null or char_length(quote) between 1 and 600),
  prefix          text check (prefix is null or char_length(prefix) <= 64),
  suffix          text check (suffix is null or char_length(suffix) <= 64),
  author_kind     text not null check (author_kind in ('participant', 'staff')),
  author_ref      text check (author_ref is null or char_length(author_ref) between 1 and 254),
  body            text not null check (char_length(btrim(body)) between 1 and 4000),
  status          text not null default 'open' check (status in ('open', 'answered', 'closed')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  seen_at         timestamptz,
  constraint book_questions_author check ((author_kind = 'participant' and author_ref is null and char_length(body) <= 2000)
    or (author_kind = 'staff' and author_ref is not null and parent_id is not null)),
  constraint book_questions_root check ((parent_id is null and author_kind = 'participant' and chapter_title is not null and block_hash is not null and quote is not null)
    or (parent_id is not null and status = 'open' and chapter_title is null and quote is null and seen_at is null))
);
create index if not exists book_questions_participant_idx on leaders.book_questions (participant_id, created_at);
create index if not exists book_questions_parent_idx on leaders.book_questions (parent_id) where parent_id is not null;
create index if not exists book_questions_module_idx on leaders.book_questions (module_id) where module_id is not null;
create index if not exists book_questions_waiting_idx on leaders.book_questions (status, updated_at) where parent_id is null;

alter table leaders.book_marks enable row level security;
alter table leaders.book_questions enable row level security;
revoke all on leaders.book_marks, leaders.book_questions from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant all on leaders.book_marks, leaders.book_questions to service_role;
end if; end $$;
comment on table leaders.book_marks is 'تمييز المشارك وملاحظاته في كتابه: خاصة به، لا يقرؤها خبير ولا جهة ولا إدارة.';
comment on table leaders.book_questions is 'سؤال المشارك لخبيره على مقطع من الكتاب، وردودهما. لا يصل جهته.';

insert into leaders.schema_migrations (name) values ('20261225100000_leaders_book_notes') on conflict do nothing;
