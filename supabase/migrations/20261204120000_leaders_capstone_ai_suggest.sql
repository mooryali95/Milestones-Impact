-- ════════════════════════════════════════════════════════════════
-- الرأي الآلي المقترح على وثيقة المبادرة للمراجع (الوثيقة الحية، المرحلة الثالثة، قرار المالك 2026-12-04)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الرأي يُكتب ويُقرأ بكتابة متسامحة (capstone-ai.ts)، والمفتاح مطفأ افتراضيًا لكل برنامج، فالتقديم والقرار يمضيان قبله كما كانا
-- مقترح لا حاكم: صف في سجل التقييمات بنوع ai وقرار suggest، لكل بُعد مستوى مقترح وشواهد مقتبسة وفجوات ودرجة ثقة (detail)،
-- بلا درجة كلية أبدًا (قيد)، وصف واحد لكل نسخة (فهرس فريد جزئي يمنع رأيين متزامنين). لا يراه المشارك.
-- قرار الخبير يحمل ai_review: الرأي الذي قُورن به، وما اختلف فيه بمستويين أو أكثر بسبب الخبير، وأهلية الرأي الثاني.
-- اختبار التوافق قبل التفعيل (أداة الإدارة): تشغيل على وثائق قيّمها خبراء سابقًا، وبنوده المستويات وحدها بلا نص.
-- البنود تشير إلى التقييم والنسخة، فتُحذف معهما (ومع المشارك بالتبعية). لا نقل ولا حذف لأي بيانات قائمة.
-- التراجع: drop table leaders.capstone_ai_eval_items; drop table leaders.capstone_ai_evals;
--   drop index leaders.capstone_assessments_one_ai; alter table leaders.capstone_assessments drop column detail, drop column model, drop column ai_review;
--   (والقيود بالأسماء أدناه). لا يُكتب صف ai قبل هذا الترحيل، فلا بيانات تضيع بالتراجع غير ما كُتب بعده

alter table leaders.capstone_assessments add column if not exists detail jsonb check (detail is null or jsonb_typeof(detail) = 'object');
alter table leaders.capstone_assessments add column if not exists model text check (model is null or char_length(model) <= 80);
alter table leaders.capstone_assessments add column if not exists ai_review jsonb check (ai_review is null or jsonb_typeof(ai_review) = 'object');

alter table leaders.capstone_assessments drop constraint if exists capstone_assessments_decision_check;
alter table leaders.capstone_assessments add constraint capstone_assessments_decision_check
  check (decision in ('accept', 'return', 'rescore', 'uphold', 'update_accept', 'update_keep', 'baseline', 'request', 'suggest'));
-- الرأي الآلي اقتراح وحده: قراره suggest لا غير، ولا درجة كلية له، ولا قرار suggest لغيره
alter table leaders.capstone_assessments drop constraint if exists capstone_assessments_ai_suggest_only;
alter table leaders.capstone_assessments add constraint capstone_assessments_ai_suggest_only
  check ((kind = 'ai') = (decision = 'suggest') and (kind <> 'ai' or score is null));
create unique index if not exists capstone_assessments_one_ai
  on leaders.capstone_assessments (version_id) where kind = 'ai';

create table if not exists leaders.capstone_ai_evals (
  id             uuid primary key default gen_random_uuid(),
  status         text not null default 'running' check (status in ('running', 'done', 'failed', 'cancelled')),
  model          text not null check (char_length(model) <= 80),
  prompt_version text not null check (char_length(prompt_version) <= 80),
  sample         int not null check (sample between 1 and 100),
  compared       int not null default 0,
  pairs          int not null default 0,
  agreement      numeric(4, 1) check (agreement is null or (agreement >= 0 and agreement <= 100)),
  exact          numeric(4, 1) check (exact is null or (exact >= 0 and exact <= 100)),
  by_criterion   jsonb not null default '{}'::jsonb check (jsonb_typeof(by_criterion) = 'object'),
  error          text check (error is null or char_length(error) <= 300),
  created_by     text,
  created_at     timestamptz not null default now(),
  finished_at    timestamptz
);
create index if not exists capstone_ai_evals_created_idx on leaders.capstone_ai_evals (created_at desc);

create table if not exists leaders.capstone_ai_eval_items (
  id             uuid primary key default gen_random_uuid(),
  eval_id        uuid not null references leaders.capstone_ai_evals(id) on delete cascade,
  assessment_id  uuid not null references leaders.capstone_assessments(id) on delete cascade,
  version_id     uuid not null references leaders.capstone_versions(id) on delete cascade,
  status         text not null default 'pending' check (status in ('pending', 'running', 'done', 'failed')),
  ai             jsonb check (ai is null or jsonb_typeof(ai) = 'object'),
  error          text check (error is null or char_length(error) <= 300),
  started_at     timestamptz,
  finished_at    timestamptz,
  unique (eval_id, version_id)
);
create index if not exists capstone_ai_eval_items_eval_idx on leaders.capstone_ai_eval_items (eval_id, status);

alter table leaders.capstone_ai_evals enable row level security;
alter table leaders.capstone_ai_eval_items enable row level security;
revoke all on leaders.capstone_ai_evals from anon, authenticated;
revoke all on leaders.capstone_ai_eval_items from anon, authenticated;
grant select, insert, update, delete on leaders.capstone_ai_evals to service_role;
grant select, insert, update, delete on leaders.capstone_ai_eval_items to service_role;

comment on table leaders.capstone_ai_evals is 'اختبار توافق الرأي الآلي مع تقييمات الخبراء السابقة قبل تفعيله (الوثيقة الحية، المرحلة الثالثة). أداة إدارية بلا نص';
comment on table leaders.capstone_ai_eval_items is 'بنود اختبار التوافق: مستويات الرأي الآلي لكل بُعد على نسخة قيّمها خبير، بلا نص';

insert into leaders.schema_migrations (name) values ('20261204120000_leaders_capstone_ai_suggest') on conflict do nothing;
