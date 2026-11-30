-- ════════════════════════════════════════════════════════════════
-- المساعد يجيب مما نعرفه، المرحلة 3 (تصور 2026-11-30، قرار المالك): بطاقات الإجابة المؤشرة إلى قسم في الكتاب ونسخها
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant guide.ts يقرأ البطاقات المنشورة ويتخطاها حين يغيب الجدول (cardsNow)، ولوحة الإدارة تعرض «لم يُرحَّل بعد»
-- لا نص من الكتاب في الجدولين: البطاقة صيغ سؤال وكلمات لازمة ومرجع (الباب ومفتاح القسم بقاعدة headingsOf)، وسطر خلاصة
-- اختياري يكتبه المدير. الجواب يُبنى من القسم حيًا وقت السؤال. لا عمود يربط البطاقة أو نسختها بمشارك.
-- النسخة لقطة ما اعتُمد مع بصمة القسم (source_hash) ومن اعتمد ومتى، ولا تُعدَّل بعد إنشائها. الرد يسجل معرّف النسخة (answer_id).
create table if not exists leaders.guide_answers (
  id bigint generated always as identity primary key,
  status text not null default 'draft' check (status in ('draft', 'published', 'paused')),
  title_ar text not null check (char_length(title_ar) between 4 and 140),
  phrasings text[] not null default '{}',
  must_terms text[] not null default '{}',
  module_id uuid references leaders.handbook_modules(id) on delete set null,
  -- مفتاح القسم في الباب. ما يبدأ بـ @ ليس قسمًا من المتن (سؤال التأمل)، والاختبار (quiz_md) لا يكون مرجعًا أبدًا
  section text check (section is null or (section !~ '^@' and section !~* 'quiz')),
  summary_ar text check (summary_ar is null or char_length(summary_ar) <= 2000),
  -- حالة التقييم التي بُذرت منها المسودة، فلا تُبذر مرتين
  seed text unique,
  published_version_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);
create table if not exists leaders.guide_answer_versions (
  id bigint generated always as identity primary key,
  answer_id bigint not null references leaders.guide_answers(id) on delete cascade,
  version integer not null,
  title_ar text not null,
  phrasings text[] not null default '{}',
  must_terms text[] not null default '{}',
  module_id uuid not null,
  section text not null check (section !~ '^@' and section !~* 'quiz'),
  summary_ar text check (summary_ar is null or char_length(summary_ar) <= 300),
  source_hash text not null,
  approved_by text not null,
  approved_at timestamptz not null default now(),
  unique (answer_id, version)
);
alter table leaders.guide_answers drop constraint if exists guide_answers_published_version_fkey;
alter table leaders.guide_answers add constraint guide_answers_published_version_fkey
  foreign key (published_version_id) references leaders.guide_answer_versions(id) on delete set null;
create index if not exists guide_answers_status_idx on leaders.guide_answers (status);
create index if not exists guide_answer_versions_answer_idx on leaders.guide_answer_versions (answer_id);

-- الخادم وحده بمفتاح الخدمة، ولا قراءة من المتصفح
alter table leaders.guide_answers enable row level security;
alter table leaders.guide_answer_versions enable row level security;
revoke all on leaders.guide_answers from anon, authenticated;
revoke all on leaders.guide_answer_versions from anon, authenticated;

insert into leaders.schema_migrations (name) values ('20261130500000_leaders_guide_answers') on conflict do nothing;
