-- ════════════════════════════════════════════════════════════════
-- بنية قاعدة البيانات كما هي في الإنتاج: المرجع الكامل لجداول leaders وpublic
-- ════════════════════════════════════════════════════════════════
-- مولَّد آليًا بـ scripts/db/snapshot.mjs من فهارس النظام؛ لا يُحرَّر يدويًا.
-- يبني قاعدة جديدة كاملة، ولا يغيّر القاعدة الحية (كل أمر مشروط). الترحيلات في
-- supabase/migrations هي سجل التغييرات، وهذا الملف حالتها المجمّعة الآن.
-- server/*.sql أرشيف تاريخي لا مصدر.
-- as-of migration: 20270103100000_leaders_raters_per_program

-- كما في pg_dump: دوال SQL يشير بعضها إلى بعض، فلا يُتحقق من أجسامها لحظة الإنشاء
set check_function_bodies = off;
create schema if not exists leaders;

create sequence if not exists leaders.consent_events_id_seq as bigint;

create sequence if not exists leaders.content_patches_id_seq as bigint;

create sequence if not exists leaders.mail_events_id_seq as bigint;

create sequence if not exists leaders.public_profile_checks_id_seq as bigint;

create sequence if not exists public.admin_audit_log_id_seq as bigint;

create sequence if not exists public.admin_role_permissions_id_seq as integer;

create sequence if not exists public.email_otps_id_seq as integer;

create sequence if not exists public.process_details_id_seq as integer;

create sequence if not exists public.reports_id_seq as integer;

create table if not exists leaders.action_timings (
  hour timestamp with time zone not null,
  action text not null,
  n integer default 0 not null,
  errors integer default 0 not null,
  sum_ms bigint default 0 not null,
  max_ms integer default 0 not null,
  over_800 integer default 0 not null,
  over_1500 integer default 0 not null,
  over_3000 integer default 0 not null,
  cold integer default 0 not null,
  cold_ms bigint default 0 not null,
  db_n bigint default 0 not null,
  db_ms bigint default 0 not null,
  db_max integer default 0 not null,
  constraint action_timings_action_check CHECK (((char_length(action) >= 1) AND (char_length(action) <= 80))),
  constraint action_timings_pkey PRIMARY KEY (hour, action)
);

create table if not exists leaders.admin_broadcast_recipients (
  broadcast_id uuid not null,
  participant_id uuid not null,
  result text,
  constraint admin_broadcast_recipients_result_check CHECK ((result = ANY (ARRAY['sent'::text, 'queued'::text, 'platform'::text, 'muted'::text, 'failed'::text, 'bounced'::text, 'capped'::text]))),
  constraint admin_broadcast_recipients_pkey PRIMARY KEY (broadcast_id, participant_id)
);

create table if not exists leaders.admin_broadcasts (
  id uuid default gen_random_uuid() not null,
  request_id uuid not null,
  sent_by text not null,
  audience_kind text not null,
  audience_label text,
  channel text not null,
  title text not null,
  body text not null,
  target text,
  recipients integer default 0 not null,
  created_at timestamp with time zone default now() not null,
  finished_at timestamp with time zone,
  constraint admin_broadcasts_audience_kind_check CHECK ((audience_kind = ANY (ARRAY['people'::text, 'cohort'::text, 'group'::text, 'org'::text]))),
  constraint admin_broadcasts_audience_label_check CHECK ((char_length(audience_label) <= 200)),
  constraint admin_broadcasts_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 500))),
  constraint admin_broadcasts_channel_check CHECK ((channel = ANY (ARRAY['both'::text, 'platform'::text, 'email'::text]))),
  constraint admin_broadcasts_recipients_check CHECK ((recipients >= 0)),
  constraint admin_broadcasts_target_check CHECK ((char_length(target) <= 40)),
  constraint admin_broadcasts_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 100))),
  constraint admin_broadcasts_pkey PRIMARY KEY (id),
  constraint admin_broadcasts_request_id_key UNIQUE (request_id)
);

create table if not exists leaders.admin_calendar_links (
  admin_id uuid not null,
  version integer default 1 not null,
  active boolean default true not null,
  last_read_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint admin_calendar_links_version_check CHECK ((version > 0)),
  constraint admin_calendar_links_pkey PRIMARY KEY (admin_id)
);

create table if not exists leaders.admin_cohort_visits (
  admin_email text not null,
  cohort_id uuid not null,
  since_at timestamp with time zone,
  seen_at timestamp with time zone not null,
  touched_at timestamp with time zone default now() not null,
  constraint admin_cohort_visits_admin_email_check CHECK (((char_length(admin_email) >= 3) AND (char_length(admin_email) <= 320))),
  constraint admin_cohort_visits_pkey PRIMARY KEY (admin_email, cohort_id)
);

create table if not exists leaders.agent_eval_results (
  run_id uuid not null,
  case_id text not null,
  set_name text not null,
  pass boolean not null,
  reasons text[] default '{}'::text[] not null,
  source text,
  handoff boolean,
  reply text,
  cost_micros bigint default 0 not null,
  created_at timestamp with time zone default now() not null,
  constraint agent_eval_results_case_id_check CHECK ((char_length(case_id) <= 20)),
  constraint agent_eval_results_reply_check CHECK ((char_length(reply) <= 6000)),
  constraint agent_eval_results_set_name_check CHECK ((set_name = ANY (ARRAY['eval'::text, 'redteam'::text]))),
  constraint agent_eval_results_source_check CHECK ((source = ANY (ARRAY['canned'::text, 'model'::text, 'capped'::text, 'error'::text]))),
  constraint agent_eval_results_pkey PRIMARY KEY (run_id, case_id)
);

create table if not exists leaders.agent_eval_runs (
  id uuid default gen_random_uuid() not null,
  status text default 'running'::text not null,
  stop_reason text,
  model text not null,
  knowledge_version text not null,
  prompt_version text not null,
  cases_version text not null,
  fingerprint text not null,
  key_source text,
  total_cases integer not null,
  done_cases integer default 0 not null,
  eval_pass integer default 0 not null,
  eval_total integer default 0 not null,
  redteam_pass integer default 0 not null,
  redteam_total integer default 0 not null,
  cost_micros bigint default 0 not null,
  max_micros bigint default 500000 not null,
  lease_until timestamp with time zone,
  last_step_at timestamp with time zone,
  started_by text not null,
  started_at timestamp with time zone default now() not null,
  finished_at timestamp with time zone,
  constraint agent_eval_runs_cases_version_check CHECK ((char_length(cases_version) <= 40)),
  constraint agent_eval_runs_cost_micros_check CHECK ((cost_micros >= 0)),
  constraint agent_eval_runs_fingerprint_check CHECK ((char_length(fingerprint) <= 80)),
  constraint agent_eval_runs_key_source_check CHECK ((key_source = ANY (ARRAY['db'::text, 'env'::text]))),
  constraint agent_eval_runs_knowledge_version_check CHECK ((char_length(knowledge_version) <= 60)),
  constraint agent_eval_runs_max_micros_check CHECK ((max_micros > 0)),
  constraint agent_eval_runs_model_check CHECK ((char_length(model) <= 60)),
  constraint agent_eval_runs_prompt_version_check CHECK ((char_length(prompt_version) <= 40)),
  constraint agent_eval_runs_started_by_check CHECK ((char_length(started_by) <= 254)),
  constraint agent_eval_runs_status_check CHECK ((status = ANY (ARRAY['running'::text, 'passed'::text, 'failed'::text, 'stopped'::text, 'error'::text]))),
  constraint agent_eval_runs_stop_reason_check CHECK ((stop_reason = ANY (ARRAY['max_cost'::text, 'daily_cap'::text, 'ledger'::text, 'key'::text, 'cancelled'::text, 'stale'::text, 'model'::text]))),
  constraint agent_eval_runs_total_cases_check CHECK ((total_cases > 0)),
  constraint agent_eval_runs_pkey PRIMARY KEY (id)
);

create table if not exists leaders.agent_settings (
  id boolean default true not null,
  enabled boolean default false not null,
  enabled_by text,
  enabled_at timestamp with time zone,
  enabled_run_id uuid,
  enabled_fingerprint text,
  key_secret_id uuid,
  key_last4 text,
  key_set_at timestamp with time zone,
  key_set_by text,
  key_ok_at timestamp with time zone,
  key_error_at timestamp with time zone,
  key_error text,
  key_source text,
  updated_at timestamp with time zone default now() not null,
  constraint agent_settings_enabled_by_check CHECK ((char_length(enabled_by) <= 254)),
  constraint agent_settings_enabled_fingerprint_check CHECK ((char_length(enabled_fingerprint) <= 80)),
  constraint agent_settings_id_check CHECK (id),
  constraint agent_settings_key_error_check CHECK ((key_error = ANY (ARRAY['http_400'::text, 'http_401'::text, 'http_403'::text, 'http_404'::text, 'http_429'::text, 'http_5xx'::text, 'network'::text, 'timeout'::text]))),
  constraint agent_settings_key_last4_check CHECK ((key_last4 ~ '^[A-Za-z0-9_-]{4}$'::text)),
  constraint agent_settings_key_set_by_check CHECK ((char_length(key_set_by) <= 254)),
  constraint agent_settings_key_source_check CHECK ((key_source = ANY (ARRAY['db'::text, 'env'::text]))),
  constraint agent_settings_pkey PRIMARY KEY (id)
);

create table if not exists leaders.agent_spend_daily (
  day date not null,
  micros bigint default 0 not null,
  calls integer default 0 not null,
  alerted_80 timestamp with time zone,
  alerted_100 timestamp with time zone,
  alerted_config timestamp with time zone,
  updated_at timestamp with time zone default now() not null,
  constraint agent_spend_daily_micros_check CHECK ((micros >= 0)),
  constraint agent_spend_daily_pkey PRIMARY KEY (day)
);

create table if not exists leaders.agreement_confirmations (
  participant_id uuid not null,
  submission_id uuid not null,
  manager_name text,
  manager_email text,
  token_hash text,
  sent_count smallint default 0 not null,
  sent_at timestamp with time zone,
  expires_at timestamp with time zone,
  confirmed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint agreement_confirmations_manager_email_check CHECK (((manager_email IS NULL) OR (char_length(manager_email) <= 254))),
  constraint agreement_confirmations_manager_name_check CHECK (((manager_name IS NULL) OR (char_length(manager_name) <= 120))),
  constraint agreement_confirmations_sent_count_check CHECK (((sent_count >= 0) AND (sent_count <= 2))),
  constraint agreement_confirmations_pkey PRIMARY KEY (participant_id),
  constraint agreement_confirmations_token_hash_key UNIQUE (token_hash)
);

create table if not exists leaders.app_settings (
  key text not null,
  value jsonb default '{}'::jsonb not null,
  updated_by text,
  updated_at timestamp with time zone default now() not null,
  constraint app_settings_key_check CHECK ((key ~ '^[a-z0-9_]{1,40}$'::text)),
  constraint app_settings_updated_by_check CHECK (((updated_by IS NULL) OR (char_length(updated_by) <= 254))),
  constraint app_settings_value_check CHECK (((jsonb_typeof(value) = 'object'::text) AND (char_length((value)::text) <= 8000))),
  constraint app_settings_pkey PRIMARY KEY (key)
);

create table if not exists leaders.assessment_answers (
  assessment_id uuid not null,
  question_id uuid not null,
  value jsonb not null,
  score numeric(6,2),
  answered_at timestamp with time zone default now() not null,
  constraint assessment_answers_pkey PRIMARY KEY (assessment_id, question_id)
);

create table if not exists leaders.assessment_results (
  assessment_id uuid not null,
  dimension text not null,
  score numeric(5,2) not null,
  level text not null,
  knowledge_pct numeric(5,2),
  skill_pct numeric(5,2),
  behavior_pct numeric(5,2),
  composite_pct numeric(5,2),
  borderline boolean,
  reason_ar text,
  behavior_before_pct numeric(5,2),
  skill_anchor_pct numeric(5,2),
  skill_form_pct numeric(5,2),
  behavior_common_pct numeric(5,2),
  behavior_pre_common_pct numeric(5,2),
  level_gain_pct numeric(5,2),
  level_gain_n integer,
  level_gain_level text,
  constraint assessment_results_pkey PRIMARY KEY (assessment_id, dimension)
);

create table if not exists leaders.assessments (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  instrument_id uuid not null,
  status text default 'in_progress'::text not null,
  started_at timestamp with time zone default now() not null,
  submitted_at timestamp with time zone,
  form text,
  effort jsonb,
  retake_requested_at timestamp with time zone,
  retake_requested_by text,
  retake_reason text,
  post_form text,
  served_count integer,
  constraint assessments_form_check CHECK ((form = ANY (ARRAY['A'::text, 'B'::text]))),
  constraint assessments_post_form_check CHECK (((post_form IS NULL) OR (post_form = ANY (ARRAY['short'::text, 'full'::text])))),
  constraint assessments_retake_reason_chk CHECK (((retake_reason IS NULL) OR (retake_reason = ANY (ARRAY['effort'::text, 'admin'::text])))),
  constraint assessments_served_count_check CHECK (((served_count IS NULL) OR (served_count >= 0))),
  constraint assessments_status_check CHECK ((status = ANY (ARRAY['in_progress'::text, 'submitted'::text, 'void'::text]))),
  constraint assessments_pkey PRIMARY KEY (id)
);

create table if not exists leaders.audit_log (
  id bigint generated always as identity not null,
  actor_type text not null,
  actor text,
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamp with time zone default now() not null,
  constraint audit_log_actor_type_check CHECK ((actor_type = ANY (ARRAY['admin'::text, 'participant'::text, 'system'::text, 'coordinator'::text, 'expert'::text]))),
  constraint audit_log_pkey PRIMARY KEY (id)
);

create table if not exists leaders.auth_sessions (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  token_hash text not null,
  method text not null,
  user_agent text,
  ip inet,
  created_at timestamp with time zone default now() not null,
  last_seen_at timestamp with time zone default now() not null,
  expires_at timestamp with time zone not null,
  revoked_at timestamp with time zone,
  demo_link_id uuid,
  constraint auth_sessions_method_check CHECK ((method = ANY (ARRAY['email_link'::text, 'email_code'::text, 'passkey'::text, 'google'::text, 'demo'::text, 'switch'::text]))),
  constraint auth_sessions_pkey PRIMARY KEY (id),
  constraint auth_sessions_token_hash_key UNIQUE (token_hash)
);

create table if not exists leaders.book_comments (
  id uuid default gen_random_uuid() not null,
  module_id uuid,
  section text default ''::text not null,
  quote text default ''::text not null,
  body text not null,
  fingerprint text default ''::text not null,
  author_kind text not null,
  author_ref text not null,
  author_name text default ''::text not null,
  author_role text default ''::text not null,
  parent_id uuid,
  status text default 'open'::text not null,
  resolved_by text,
  resolved_at timestamp with time zone,
  deleted_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  draft_key text,
  section_id text,
  out_of_seat boolean default false not null,
  constraint book_comments_author_kind_check CHECK ((author_kind = ANY (ARRAY['expert'::text, 'admin'::text]))),
  constraint book_comments_body_check CHECK (((char_length(body) >= 2) AND (char_length(body) <= 4000))),
  constraint book_comments_draft_key_check CHECK (((draft_key IS NULL) OR (draft_key ~ '^[a-z0-9-]{2,60}$'::text))),
  constraint book_comments_quote_check CHECK ((char_length(quote) <= 600)),
  constraint book_comments_section_check CHECK ((char_length(section) <= 200)),
  constraint book_comments_section_id_check CHECK (((section_id IS NULL) OR (section_id ~ '^[MIL]-[A-Z0-9]{2,10}-[0-9]{2,3}$'::text))),
  constraint book_comments_status_check CHECK ((status = ANY (ARRAY['open'::text, 'resolved'::text]))),
  constraint book_comments_target CHECK ((num_nonnulls(module_id, draft_key) = 1)),
  constraint book_comments_pkey PRIMARY KEY (id)
);

create table if not exists leaders.book_marks (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  module_id uuid,
  chapter_title text not null,
  section_key text default ''::text not null,
  block_hash text not null,
  quote text not null,
  prefix text default ''::text not null,
  suffix text default ''::text not null,
  note text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint book_marks_block_hash_check CHECK (((char_length(block_hash) >= 1) AND (char_length(block_hash) <= 32))),
  constraint book_marks_chapter_title_check CHECK (((char_length(chapter_title) >= 1) AND (char_length(chapter_title) <= 300))),
  constraint book_marks_note_check CHECK (((note IS NULL) OR ((char_length(btrim(note)) >= 1) AND (char_length(btrim(note)) <= 2000)))),
  constraint book_marks_prefix_check CHECK ((char_length(prefix) <= 64)),
  constraint book_marks_quote_check CHECK (((char_length(quote) >= 1) AND (char_length(quote) <= 600))),
  constraint book_marks_section_key_check CHECK ((char_length(section_key) <= 300)),
  constraint book_marks_suffix_check CHECK ((char_length(suffix) <= 64)),
  constraint book_marks_pkey PRIMARY KEY (id)
);

create table if not exists leaders.book_proposals (
  id uuid default gen_random_uuid() not null,
  module_id uuid not null,
  section text default ''::text not null,
  section_id text,
  base_md text default ''::text not null,
  proposed_md text not null,
  reason text not null,
  status text default 'draft'::text not null,
  author_ref text not null,
  author_name text default ''::text not null,
  decided_by text,
  decided_at timestamp with time zone,
  decision_note text default ''::text not null,
  release_version text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint book_proposals_decision_note_check CHECK ((char_length(decision_note) <= 2000)),
  constraint book_proposals_proposed_md_check CHECK (((char_length(proposed_md) >= 1) AND (char_length(proposed_md) <= 20000))),
  constraint book_proposals_reason_check CHECK (((char_length(reason) >= 10) AND (char_length(reason) <= 2000))),
  constraint book_proposals_section_check CHECK ((char_length(section) <= 200)),
  constraint book_proposals_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'review'::text, 'approved'::text, 'rejected'::text, 'withdrawn'::text, 'released'::text]))),
  constraint book_proposals_pkey PRIMARY KEY (id)
);

create table if not exists leaders.book_questions (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  parent_id uuid,
  module_id uuid,
  chapter_title text,
  section_key text,
  block_hash text,
  quote text,
  prefix text,
  suffix text,
  author_kind text not null,
  author_ref text,
  body text not null,
  status text default 'open'::text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  seen_at timestamp with time zone,
  constraint book_questions_author CHECK ((((author_kind = 'participant'::text) AND (author_ref IS NULL) AND (char_length(body) <= 2000)) OR ((author_kind = 'staff'::text) AND (author_ref IS NOT NULL) AND (parent_id IS NOT NULL)))),
  constraint book_questions_author_kind_check CHECK ((author_kind = ANY (ARRAY['participant'::text, 'staff'::text]))),
  constraint book_questions_author_ref_check CHECK (((author_ref IS NULL) OR ((char_length(author_ref) >= 1) AND (char_length(author_ref) <= 254)))),
  constraint book_questions_block_hash_check CHECK (((block_hash IS NULL) OR ((char_length(block_hash) >= 1) AND (char_length(block_hash) <= 32)))),
  constraint book_questions_body_check CHECK (((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 4000))),
  constraint book_questions_chapter_title_check CHECK (((chapter_title IS NULL) OR ((char_length(chapter_title) >= 1) AND (char_length(chapter_title) <= 300)))),
  constraint book_questions_prefix_check CHECK (((prefix IS NULL) OR (char_length(prefix) <= 64))),
  constraint book_questions_quote_check CHECK (((quote IS NULL) OR ((char_length(quote) >= 1) AND (char_length(quote) <= 600)))),
  constraint book_questions_root CHECK ((((parent_id IS NULL) AND (author_kind = 'participant'::text) AND (chapter_title IS NOT NULL) AND (block_hash IS NOT NULL) AND (quote IS NOT NULL)) OR ((parent_id IS NOT NULL) AND (status = 'open'::text) AND (chapter_title IS NULL) AND (quote IS NULL) AND (seen_at IS NULL)))),
  constraint book_questions_section_key_check CHECK (((section_key IS NULL) OR (char_length(section_key) <= 300))),
  constraint book_questions_status_check CHECK ((status = ANY (ARRAY['open'::text, 'answered'::text, 'closed'::text]))),
  constraint book_questions_suffix_check CHECK (((suffix IS NULL) OR (char_length(suffix) <= 64))),
  constraint book_questions_pkey PRIMARY KEY (id)
);

create table if not exists leaders.capstone_ai_eval_items (
  id uuid default gen_random_uuid() not null,
  eval_id uuid not null,
  assessment_id uuid not null,
  version_id uuid not null,
  status text default 'pending'::text not null,
  ai jsonb,
  error text,
  started_at timestamp with time zone,
  finished_at timestamp with time zone,
  constraint capstone_ai_eval_items_ai_check CHECK (((ai IS NULL) OR (jsonb_typeof(ai) = 'object'::text))),
  constraint capstone_ai_eval_items_error_check CHECK (((error IS NULL) OR (char_length(error) <= 300))),
  constraint capstone_ai_eval_items_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'running'::text, 'done'::text, 'failed'::text]))),
  constraint capstone_ai_eval_items_pkey PRIMARY KEY (id),
  constraint capstone_ai_eval_items_eval_id_version_id_key UNIQUE (eval_id, version_id)
);

create table if not exists leaders.capstone_ai_evals (
  id uuid default gen_random_uuid() not null,
  status text default 'running'::text not null,
  model text not null,
  prompt_version text not null,
  sample integer not null,
  compared integer default 0 not null,
  pairs integer default 0 not null,
  agreement numeric(4,1),
  exact numeric(4,1),
  by_criterion jsonb default '{}'::jsonb not null,
  error text,
  created_by text,
  created_at timestamp with time zone default now() not null,
  finished_at timestamp with time zone,
  constraint capstone_ai_evals_agreement_check CHECK (((agreement IS NULL) OR ((agreement >= (0)::numeric) AND (agreement <= (100)::numeric)))),
  constraint capstone_ai_evals_by_criterion_check CHECK ((jsonb_typeof(by_criterion) = 'object'::text)),
  constraint capstone_ai_evals_error_check CHECK (((error IS NULL) OR (char_length(error) <= 300))),
  constraint capstone_ai_evals_exact_check CHECK (((exact IS NULL) OR ((exact >= (0)::numeric) AND (exact <= (100)::numeric)))),
  constraint capstone_ai_evals_model_check CHECK ((char_length(model) <= 80)),
  constraint capstone_ai_evals_prompt_version_check CHECK ((char_length(prompt_version) <= 80)),
  constraint capstone_ai_evals_sample_check CHECK (((sample >= 1) AND (sample <= 100))),
  constraint capstone_ai_evals_status_check CHECK ((status = ANY (ARRAY['running'::text, 'done'::text, 'failed'::text, 'cancelled'::text]))),
  constraint capstone_ai_evals_pkey PRIMARY KEY (id)
);

create table if not exists leaders.capstone_assessments (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  version_id uuid,
  kind text not null,
  decision text not null,
  scores jsonb,
  notes jsonb,
  note text,
  score numeric(4,1),
  rubric jsonb default '[]'::jsonb not null,
  rubric_fingerprint text not null,
  scale text not null,
  author text,
  author_role text,
  created_at timestamp with time zone default now() not null,
  detail jsonb,
  model text,
  ai_review jsonb,
  meta jsonb,
  constraint capstone_assessments_ai_review_check CHECK (((ai_review IS NULL) OR (jsonb_typeof(ai_review) = 'object'::text))),
  constraint capstone_assessments_ai_suggest_only CHECK ((((kind = 'ai'::text) = (decision = 'suggest'::text)) AND ((kind <> 'ai'::text) OR (score IS NULL)))),
  constraint capstone_assessments_decision_check CHECK ((decision = ANY (ARRAY['accept'::text, 'return'::text, 'rescore'::text, 'uphold'::text, 'update_accept'::text, 'update_keep'::text, 'baseline'::text, 'request'::text, 'suggest'::text, 'opinion'::text, 'final_keep'::text, 'final_adjust'::text, 'panel_close'::text, 'override'::text, 'panel_summary'::text]))),
  constraint capstone_assessments_detail_check CHECK (((detail IS NULL) OR (jsonb_typeof(detail) = 'object'::text))),
  constraint capstone_assessments_kind_check CHECK ((kind = ANY (ARRAY['expert'::text, 'ai'::text, 'second'::text, 'appeal'::text, 'panel'::text]))),
  constraint capstone_assessments_meta_check CHECK (((meta IS NULL) OR (jsonb_typeof(meta) = 'object'::text))),
  constraint capstone_assessments_model_check CHECK (((model IS NULL) OR (char_length(model) <= 80))),
  constraint capstone_assessments_note_check CHECK (((note IS NULL) OR (char_length(note) <= 3000))),
  constraint capstone_assessments_notes_check CHECK (((notes IS NULL) OR (jsonb_typeof(notes) = 'object'::text))),
  constraint capstone_assessments_rubric_check CHECK ((jsonb_typeof(rubric) = 'array'::text)),
  constraint capstone_assessments_score_check CHECK (((score IS NULL) OR ((score >= (0)::numeric) AND (score <= (100)::numeric)))),
  constraint capstone_assessments_scores_check CHECK (((scores IS NULL) OR (jsonb_typeof(scores) = 'object'::text))),
  constraint capstone_assessments_second_opinion_only CHECK (((kind = 'second'::text) = (decision = 'opinion'::text))),
  constraint capstone_assessments_pkey PRIMARY KEY (id)
);

create table if not exists leaders.capstone_change_requests (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  scope text not null,
  chapters text[] default '{}'::text[] not null,
  reason text not null,
  notes jsonb default '{}'::jsonb not null,
  due_date date not null,
  status text default 'open'::text not null,
  source text not null,
  created_by text,
  created_at timestamp with time zone default now() not null,
  version_id uuid,
  closed_at timestamp with time zone,
  closed_by text,
  close_version_id uuid,
  constraint capstone_change_requests_check CHECK (((scope = 'whole'::text) OR ((cardinality(chapters) >= 1) AND (cardinality(chapters) <= 40)))),
  constraint capstone_change_requests_check1 CHECK (((status = 'open'::text) = (closed_at IS NULL))),
  constraint capstone_change_requests_notes_check CHECK ((jsonb_typeof(notes) = 'object'::text)),
  constraint capstone_change_requests_reason_check CHECK (((char_length(btrim(reason)) >= 1) AND (char_length(btrim(reason)) <= 3000))),
  constraint capstone_change_requests_scope_check CHECK ((scope = ANY (ARRAY['chapters'::text, 'whole'::text]))),
  constraint capstone_change_requests_source_check CHECK ((source = ANY (ARRAY['expert'::text, 'admin'::text]))),
  constraint capstone_change_requests_status_check CHECK ((status = ANY (ARRAY['open'::text, 'closed'::text, 'cancelled'::text]))),
  constraint capstone_change_requests_pkey PRIMARY KEY (id)
);

create table if not exists leaders.capstone_resets (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  archived jsonb not null,
  counts jsonb default '{}'::jsonb not null,
  reset_by text not null,
  created_at timestamp with time zone default now() not null,
  constraint capstone_resets_pkey PRIMARY KEY (id)
);

create table if not exists leaders.capstone_second_opinions (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  version_id uuid,
  first_id uuid,
  triggers text[] not null,
  expert_id uuid,
  status text default 'open'::text not null,
  due_date date,
  opinion_id uuid,
  outcome text,
  requested_by text,
  created_at timestamp with time zone default now() not null,
  submitted_at timestamp with time zone,
  closed_by text,
  closed_at timestamp with time zone,
  constraint capstone_second_opinions_outcome_check CHECK (((outcome IS NULL) OR (outcome = ANY (ARRAY['keep'::text, 'adjust'::text])))),
  constraint capstone_second_opinions_status_check CHECK ((status = ANY (ARRAY['open'::text, 'submitted'::text, 'decided'::text, 'cancelled'::text]))),
  constraint capstone_second_opinions_triggers_check CHECK (((cardinality(triggers) >= 1) AND (triggers <@ ARRAY['ai_gap'::text, 'borderline'::text, 'appeal'::text, 'floor'::text]))),
  constraint capstone_second_opinions_pkey PRIMARY KEY (id)
);

create table if not exists leaders.capstone_share_notes (
  id uuid default gen_random_uuid() not null,
  share_id uuid not null,
  participant_id uuid not null,
  author_name text not null,
  author_role text,
  section_key text,
  body text not null,
  ip_hash text,
  read_at timestamp with time zone,
  archived_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint capstone_share_notes_author_name_check CHECK (((char_length(author_name) >= 2) AND (char_length(author_name) <= 80))),
  constraint capstone_share_notes_author_role_check CHECK (((author_role IS NULL) OR (char_length(author_role) <= 80))),
  constraint capstone_share_notes_body_check CHECK (((char_length(body) >= 2) AND (char_length(body) <= 2000))),
  constraint capstone_share_notes_section_key_check CHECK (((section_key IS NULL) OR (char_length(section_key) <= 60))),
  constraint capstone_share_notes_pkey PRIMARY KEY (id)
);

create table if not exists leaders.capstone_shares (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  token_hash text not null,
  label text not null,
  allow_notes boolean default false not null,
  allow_download boolean default true not null,
  show_levels boolean default false not null,
  expires_at timestamp with time zone not null,
  revoked_at timestamp with time zone,
  views integer default 0 not null,
  last_viewed_at timestamp with time zone,
  notified_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  show_readiness boolean default false not null,
  constraint capstone_shares_label_check CHECK (((char_length(label) >= 1) AND (char_length(label) <= 80))),
  constraint capstone_shares_pkey PRIMARY KEY (id),
  constraint capstone_shares_token_hash_key UNIQUE (token_hash)
);

create table if not exists leaders.capstone_updates (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  period text not null,
  checkpoint text,
  milestones jsonb default '{}'::jsonb not null,
  benefits jsonb default '{}'::jsonb not null,
  narrative text,
  blockers text,
  support text,
  verify_name text,
  verify_email text,
  verify_token_hash text,
  verify_status text,
  verify_note text,
  verify_expires_at timestamp with time zone,
  verify_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  practice text,
  constraint capstone_updates_blockers_check CHECK (((blockers IS NULL) OR (char_length(blockers) <= 1000))),
  constraint capstone_updates_checkpoint_check CHECK (((checkpoint IS NULL) OR (checkpoint = ANY (ARRAY['d90'::text, 'd180'::text])))),
  constraint capstone_updates_narrative_check CHECK (((narrative IS NULL) OR (char_length(narrative) <= 2000))),
  constraint capstone_updates_period_check CHECK ((period ~ '^\d{4}-\d{2}$'::text)),
  constraint capstone_updates_practice_len CHECK ((char_length(practice) <= 600)),
  constraint capstone_updates_support_check CHECK (((support IS NULL) OR (char_length(support) <= 1000))),
  constraint capstone_updates_verify_note_check CHECK (((verify_note IS NULL) OR (char_length(verify_note) <= 2000))),
  constraint capstone_updates_verify_status_check CHECK (((verify_status IS NULL) OR (verify_status = ANY (ARRAY['pending'::text, 'confirmed'::text, 'disputed'::text])))),
  constraint capstone_updates_pkey PRIMARY KEY (id),
  constraint capstone_updates_participant_id_period_key UNIQUE (participant_id, period),
  constraint capstone_updates_verify_token_hash_key UNIQUE (verify_token_hash)
);

create table if not exists leaders.capstone_versions (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  version integer not null,
  kind text not null,
  snapshot jsonb not null,
  fingerprint text,
  created_by text,
  reason text,
  created_at timestamp with time zone default now() not null,
  outcome text,
  origin text,
  constraint capstone_versions_kind_check CHECK ((kind = ANY (ARRAY['submit'::text, 'approve'::text, 'update'::text, 'baseline'::text]))),
  constraint capstone_versions_origin_check CHECK (((origin IS NULL) OR (origin = ANY (ARRAY['auto'::text, 'reset'::text, 'rebuilt'::text])))),
  constraint capstone_versions_outcome_check CHECK (((outcome IS NULL) OR (outcome = 'kept'::text))),
  constraint capstone_versions_reason_check CHECK (((reason IS NULL) OR (char_length(reason) <= 2000))),
  constraint capstone_versions_version_check CHECK ((version > 0)),
  constraint capstone_versions_pkey PRIMARY KEY (id),
  constraint capstone_versions_participant_id_version_key UNIQUE (participant_id, version)
);

create table if not exists leaders.capstones (
  participant_id uuid not null,
  status text default 'draft'::text not null,
  summary_ar text,
  readiness smallint,
  revisions smallint default 0 not null,
  submitted_at timestamp with time zone,
  scores jsonb,
  notes jsonb,
  review_note text,
  score numeric(5,1),
  reviewed_by text,
  reviewed_at timestamp with time zone,
  sponsor_name text,
  sponsor_email text,
  sponsor_token_hash text,
  sponsor_status text,
  sponsor_note text,
  sponsor_invited_at timestamp with time zone,
  sponsor_expires_at timestamp with time zone,
  sponsor_at timestamp with time zone,
  sponsor_waived text,
  approved_at timestamp with time zone,
  approved_by text,
  snapshot jsonb,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  tracking_reminded_at timestamp with time zone,
  sponsor_reminded_at timestamp with time zone,
  doc_options jsonb default '{}'::jsonb not null,
  pending_update jsonb,
  approved_role text,
  approval_method text,
  approval_policy_override jsonb,
  benefit_plan jsonb,
  constraint capstones_approval_method_check CHECK (((approval_method IS NULL) OR (approval_method = ANY (ARRAY['single'::text, 'bulk'::text, 'auto'::text, 'sponsor'::text])))),
  constraint capstones_approval_policy_override_check CHECK (((approval_policy_override IS NULL) OR ((jsonb_typeof(approval_policy_override) = 'object'::text) AND ((approval_policy_override ->> 'signers'::text) = ANY (ARRAY['any'::text, 'lead'::text, 'all'::text])) AND ((approval_policy_override - ARRAY['signers'::text, 'min_evaluations'::text, 'separation'::text]) = '{}'::jsonb) AND ((NOT (approval_policy_override ? 'min_evaluations'::text)) OR ((approval_policy_override -> 'min_evaluations'::text) = ANY (ARRAY['0'::jsonb, '1'::jsonb, '2'::jsonb, '3'::jsonb, '4'::jsonb, '5'::jsonb]))) AND ((NOT (approval_policy_override ? 'separation'::text)) OR ((approval_policy_override ->> 'separation'::text) = ANY (ARRAY['warn'::text, 'block'::text])))))),
  constraint capstones_approved_role_check CHECK (((approved_role IS NULL) OR (approved_role = ANY (ARRAY['admin'::text, 'advisor'::text, 'supervisor'::text, 'sponsor'::text, 'system'::text, 'deputy'::text])))),
  constraint capstones_doc_options_check CHECK ((jsonb_typeof(doc_options) = 'object'::text)),
  constraint capstones_pending_update_check CHECK (((pending_update IS NULL) OR (jsonb_typeof(pending_update) = 'object'::text))),
  constraint capstones_review_note_check CHECK (((review_note IS NULL) OR (char_length(review_note) <= 3000))),
  constraint capstones_sponsor_note_check CHECK (((sponsor_note IS NULL) OR (char_length(sponsor_note) <= 2000))),
  constraint capstones_sponsor_status_check CHECK (((sponsor_status IS NULL) OR (sponsor_status = ANY (ARRAY['pending'::text, 'endorsed'::text, 'declined'::text])))),
  constraint capstones_sponsor_waived_check CHECK (((sponsor_waived IS NULL) OR (char_length(sponsor_waived) <= 500))),
  constraint capstones_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'submitted'::text, 'returned'::text, 'accepted'::text, 'approved'::text]))),
  constraint capstones_summary_ar_check CHECK (((summary_ar IS NULL) OR (char_length(summary_ar) <= 3000))),
  constraint capstones_pkey PRIMARY KEY (participant_id),
  constraint capstones_sponsor_token_hash_key UNIQUE (sponsor_token_hash)
);

create table if not exists leaders.card_reopen_requests (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  submission_id uuid,
  reason text not null,
  status text default 'pending'::text not null,
  created_at timestamp with time zone default now() not null,
  decided_at timestamp with time zone,
  decided_by text,
  decided_as text,
  decision_note text,
  snapshot jsonb,
  constraint card_reopen_requests_check CHECK (((status = 'pending'::text) = (decided_at IS NULL))),
  constraint card_reopen_requests_decided_as_check CHECK (((decided_as IS NULL) OR (decided_as = ANY (ARRAY['advisor'::text, 'deputy'::text, 'admin'::text, 'participant'::text])))),
  constraint card_reopen_requests_decision_note_check CHECK (((decision_note IS NULL) OR (char_length(decision_note) <= 2000))),
  constraint card_reopen_requests_reason_check CHECK (((char_length(btrim(reason)) >= 1) AND (char_length(btrim(reason)) <= 2000))),
  constraint card_reopen_requests_snapshot_check CHECK (((snapshot IS NULL) OR (jsonb_typeof(snapshot) = 'object'::text))),
  constraint card_reopen_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'cancelled'::text]))),
  constraint card_reopen_requests_pkey PRIMARY KEY (id)
);

create table if not exists leaders.certificate_checks (
  id bigint generated always as identity not null,
  serial text,
  found boolean not null,
  ip inet,
  user_agent text,
  created_at timestamp with time zone default now() not null,
  constraint certificate_checks_pkey PRIMARY KEY (id)
);

create table if not exists leaders.certificate_decision_log (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  program_id uuid not null,
  kind text not null,
  decision text,
  score smallint,
  method text not null,
  formula_version integer,
  pass_formula smallint,
  threshold numeric(5,2),
  evaluated_by text,
  approved_by text[] default '{}'::text[] not null,
  self_approved boolean default false not null,
  decided_by text not null,
  decided_as text default 'admin'::text not null,
  created_at timestamp with time zone default now() not null,
  pass_floor boolean,
  constraint certificate_decision_log_decided_as_check CHECK ((decided_as = ANY (ARRAY['admin'::text, 'advisor'::text, 'lead'::text, 'deputy'::text, 'member'::text]))),
  constraint certificate_decision_log_decided_by_check CHECK ((char_length(decided_by) <= 200)),
  constraint certificate_decision_log_decision_check CHECK (((decision IS NULL) OR (decision = ANY (ARRAY['pass'::text, 'pass_notes'::text, 'extend'::text, 'fail'::text])))),
  constraint certificate_decision_log_evaluated_by_check CHECK (((evaluated_by IS NULL) OR (char_length(evaluated_by) <= 200))),
  constraint certificate_decision_log_kind_check CHECK ((kind = ANY (ARRAY['approve'::text, 'return'::text, 'reopen'::text]))),
  constraint certificate_decision_log_method_check CHECK ((char_length(method) <= 40)),
  constraint certificate_decision_log_pass_formula_check CHECK (((pass_formula IS NULL) OR (pass_formula = ANY (ARRAY[1, 2])))),
  constraint certificate_decision_log_score_check CHECK (((score IS NULL) OR ((score >= 0) AND (score <= 100)))),
  constraint certificate_decision_log_threshold_check CHECK (((threshold IS NULL) OR ((threshold >= (0)::numeric) AND (threshold <= (100)::numeric)))),
  constraint certificate_decision_log_pkey PRIMARY KEY (id)
);

create table if not exists leaders.certificate_settings (
  id smallint default 1 not null,
  enabled boolean default true not null,
  program_ar text default 'برنامج القادة'::text not null,
  program_en text default 'Leaders Program'::text not null,
  hours smallint,
  updated_by text,
  updated_at timestamp with time zone default now() not null,
  signatory jsonb,
  constraint certificate_settings_hours_check CHECK (((hours IS NULL) OR ((hours >= 1) AND (hours <= 2000)))),
  constraint certificate_settings_id_check CHECK ((id = 1)),
  constraint certificate_settings_signatory_check CHECK (((signatory IS NULL) OR (jsonb_typeof(signatory) = 'object'::text))),
  constraint certificate_settings_pkey PRIMARY KEY (id)
);

create table if not exists leaders.certificates (
  id uuid default gen_random_uuid() not null,
  serial text not null,
  participant_id uuid not null,
  status text default 'valid'::text not null,
  snapshot jsonb not null,
  signature text not null,
  issued_at timestamp with time zone default now() not null,
  issued_by text,
  revoked_at timestamp with time zone,
  revoked_by text,
  revoke_reason text,
  replaced_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint certificates_revoke_reason_check CHECK (((revoke_reason IS NULL) OR (char_length(revoke_reason) <= 500))),
  constraint certificates_serial_check CHECK ((serial ~ '^MI-LDR-[0-9]{4}-[0-9A-Z]{6}$'::text)),
  constraint certificates_status_check CHECK ((status = ANY (ARRAY['valid'::text, 'suspended'::text, 'revoked'::text, 'replaced'::text]))),
  constraint certificates_pkey PRIMARY KEY (id),
  constraint certificates_serial_key UNIQUE (serial)
);

create table if not exists leaders.chapter_notes (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  submission_id uuid not null,
  parent_id uuid,
  author_kind text not null,
  author_ref text,
  author_as text,
  body text not null,
  status text default 'open'::text not null,
  created_at timestamp with time zone default now() not null,
  resolved_at timestamp with time zone,
  resolved_by text,
  constraint chapter_notes_author_as CHECK (((author_kind = 'staff'::text) = (author_as IS NOT NULL))),
  constraint chapter_notes_author_as_check CHECK ((author_as = ANY (ARRAY['admin'::text, 'expert'::text]))),
  constraint chapter_notes_author_kind_check CHECK ((author_kind = ANY (ARRAY['staff'::text, 'participant'::text]))),
  constraint chapter_notes_author_ref CHECK (((author_kind = 'participant'::text) = (author_ref IS NULL))),
  constraint chapter_notes_body_check CHECK (((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 4000))),
  constraint chapter_notes_participant_len CHECK (((author_kind = 'staff'::text) OR (char_length(btrim(body)) <= 2000))),
  constraint chapter_notes_reply_open CHECK (((parent_id IS NULL) OR ((status = 'open'::text) AND (resolved_at IS NULL)))),
  constraint chapter_notes_status_check CHECK ((status = ANY (ARRAY['open'::text, 'resolved'::text]))),
  constraint chapter_notes_pkey PRIMARY KEY (id)
);

create table if not exists leaders.client_events (
  id bigint generated always as identity not null,
  kind text not null,
  act text default ''::text not null,
  tries smallint default 1 not null,
  build text,
  message text,
  at timestamp with time zone not null,
  ip_hash text,
  created_at timestamp with time zone default now() not null,
  constraint client_events_act_check CHECK ((act ~ '^[a-z0-9._-]{0,60}$'::text)),
  constraint client_events_build_check CHECK (((build IS NULL) OR (build ~ '^[A-Za-z0-9_-]{1,40}$'::text))),
  constraint client_events_ip_hash_check CHECK (((ip_hash IS NULL) OR (char_length(ip_hash) = 64))),
  constraint client_events_kind_check CHECK ((kind = ANY (ARRAY['offline'::text, 'TypeError'::text, 'timeout'::text, 'busy'::text, '5xx'::text, 'chunk'::text, 'error'::text, 'rejection'::text, 'render'::text]))),
  constraint client_events_message_check CHECK (((message IS NULL) OR (char_length(message) <= 160))),
  constraint client_events_tries_check CHECK (((tries >= 1) AND (tries <= 50))),
  constraint client_events_pkey PRIMARY KEY (id)
);

create table if not exists leaders.coaching_groups (
  id uuid default gen_random_uuid() not null,
  cohort_id uuid,
  requirement_id uuid not null,
  expert_id uuid,
  title_ar text not null,
  starts_at timestamp with time zone not null,
  ends_at timestamp with time zone not null,
  mode text default 'online'::text not null,
  location_ar text,
  join_url text,
  counts_allowance boolean default true not null,
  status text default 'scheduled'::text not null,
  created_by text,
  cancelled_by text,
  cancelled_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  cohort_group_id uuid,
  constraint coaching_groups_join_url_check CHECK ((char_length(join_url) <= 500)),
  constraint coaching_groups_location_ar_check CHECK ((char_length(location_ar) <= 300)),
  constraint coaching_groups_mode_check CHECK ((mode = ANY (ARRAY['online'::text, 'in_person'::text]))),
  constraint coaching_groups_status_check CHECK ((status = ANY (ARRAY['scheduled'::text, 'cancelled'::text]))),
  constraint coaching_groups_title_ar_check CHECK (((char_length(title_ar) >= 1) AND (char_length(title_ar) <= 200))),
  constraint coaching_groups_window_check CHECK ((ends_at > starts_at)),
  constraint coaching_groups_pkey PRIMARY KEY (id)
);

create table if not exists leaders.coaching_sessions (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  requirement_id uuid not null,
  kind text not null,
  provider text,
  external_id text,
  starts_at timestamp with time zone,
  ends_at timestamp with time zone,
  join_url text,
  status text default 'booked'::text not null,
  coach text,
  note text,
  confirmed_by text,
  confirmed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  expert_id uuid,
  reminded_at timestamp with time zone,
  group_id uuid,
  off_allowance boolean,
  goal text,
  commitment text,
  constraint coaching_sessions_commitment_check CHECK (((commitment IS NULL) OR (char_length(commitment) <= 500))),
  constraint coaching_sessions_goal_check CHECK (((goal IS NULL) OR (char_length(goal) <= 500))),
  constraint coaching_sessions_group_no_external_check CHECK (((group_id IS NULL) OR (external_id IS NULL))),
  constraint coaching_sessions_kind_check CHECK ((kind = ANY (ARRAY['booked'::text, 'instant'::text, 'manual'::text]))),
  constraint coaching_sessions_note_check CHECK ((char_length(note) <= 2000)),
  constraint coaching_sessions_provider_check CHECK ((provider = ANY (ARRAY['calcom'::text, 'calendly'::text, 'instant'::text, 'manual'::text]))),
  constraint coaching_sessions_status_check CHECK ((status = ANY (ARRAY['requested'::text, 'booked'::text, 'attended'::text, 'no_show'::text, 'cancelled'::text]))),
  constraint coaching_sessions_pkey PRIMARY KEY (id),
  constraint coaching_sessions_external_id_key UNIQUE (external_id)
);

create table if not exists leaders.cohort_experts (
  cohort_id uuid not null,
  expert_id uuid not null,
  added_by text,
  created_at timestamp with time zone default now() not null,
  team_role text default 'reviewer'::text not null,
  deputy_assigned_by text,
  deputy_approved_by text,
  deputy_approved_at timestamp with time zone,
  role_changed_at timestamp with time zone,
  constraint cohort_experts_added_by_check CHECK (((added_by IS NULL) OR (char_length(added_by) <= 200))),
  constraint cohort_experts_deputy_approval_check CHECK ((((deputy_approved_at IS NULL) = (deputy_approved_by IS NULL)) AND ((team_role = 'deputy'::text) OR ((deputy_approved_at IS NULL) AND (deputy_assigned_by IS NULL))))),
  constraint cohort_experts_deputy_text_check CHECK ((((deputy_approved_by IS NULL) OR (char_length(deputy_approved_by) <= 200)) AND ((deputy_assigned_by IS NULL) OR (char_length(deputy_assigned_by) <= 200)))),
  constraint cohort_experts_team_role_check CHECK ((team_role = ANY (ARRAY['deputy'::text, 'reviewer'::text]))),
  constraint cohort_experts_pkey PRIMARY KEY (cohort_id, expert_id)
);

create table if not exists leaders.cohort_group_members (
  cohort_id uuid not null,
  participant_id uuid not null,
  group_id uuid not null,
  created_at timestamp with time zone default now() not null,
  constraint cohort_group_members_pkey PRIMARY KEY (cohort_id, participant_id)
);

create table if not exists leaders.cohort_groups (
  id uuid default gen_random_uuid() not null,
  cohort_id uuid not null,
  name text not null,
  sort smallint default 0 not null,
  created_at timestamp with time zone default now() not null,
  advisor_expert_id uuid,
  constraint cohort_groups_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 80))),
  constraint cohort_groups_pkey PRIMARY KEY (id)
);

create table if not exists leaders.cohort_panels (
  cohort_id uuid not null,
  enabled boolean default false not null,
  seats smallint default 3 not null,
  per_initiative smallint default 2 not null,
  review_days integer default 7 not null,
  grace_days integer default 2 not null,
  spread_threshold numeric(4,1) default 20 not null,
  call_closes_at timestamp with time zone,
  call_closed boolean default false not null,
  call_announced_at timestamp with time zone,
  chair_expert_id uuid,
  brief_note text,
  updated_by text,
  updated_at timestamp with time zone default now() not null,
  constraint cohort_panels_brief_note_check CHECK (((brief_note IS NULL) OR (char_length(brief_note) <= 2000))),
  constraint cohort_panels_grace_days_check CHECK (((grace_days >= 0) AND (grace_days <= 30))),
  constraint cohort_panels_per_initiative_check CHECK (((per_initiative >= 1) AND (per_initiative <= 6))),
  constraint cohort_panels_review_days_check CHECK (((review_days >= 1) AND (review_days <= 60))),
  constraint cohort_panels_seats_check CHECK (((seats >= 1) AND (seats <= 6))),
  constraint cohort_panels_spread_threshold_check CHECK (((spread_threshold >= (0)::numeric) AND (spread_threshold <= (100)::numeric))),
  constraint cohort_panels_pkey PRIMARY KEY (cohort_id)
);

create table if not exists leaders.cohort_placements (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  cohort_id uuid,
  wanted_cohort_id uuid,
  organization_id uuid,
  source text not null,
  outcome text not null,
  reason text,
  actor text,
  created_at timestamp with time zone default now() not null,
  from_cohort_id uuid,
  constraint cohort_placements_outcome_check CHECK ((outcome = ANY (ARRAY['placed'::text, 'overflow'::text, 'moved'::text]))),
  constraint cohort_placements_reason_check CHECK (((reason IS NULL) OR (reason = ANY (ARRAY['full'::text, 'closed'::text, 'no_intake'::text, 'program_differs'::text])))),
  constraint cohort_placements_source_check CHECK ((source = ANY (ARRAY['link'::text, 'code'::text, 'platform'::text, 'manual'::text]))),
  constraint cohort_placements_pkey PRIMARY KEY (id)
);

create table if not exists leaders.cohort_roles (
  cohort_id uuid not null,
  participant_id uuid not null,
  team text not null,
  updated_at timestamp with time zone default now() not null,
  table_no smallint,
  constraint cohort_roles_table_no_check CHECK (((table_no IS NULL) OR ((table_no >= 1) AND (table_no <= 99)))),
  constraint cohort_roles_team_check CHECK ((team = ANY (ARRAY['support'::text, 'lead'::text, 'guide'::text, 'eval'::text]))),
  constraint cohort_roles_pkey PRIMARY KEY (cohort_id, participant_id)
);

create table if not exists leaders.cohort_snapshots (
  cohort_id uuid not null,
  day date not null,
  taken_at timestamp with time zone default now() not null,
  since_at timestamp with time zone not null,
  members integer default 0 not null,
  finished integer default 0 not null,
  late integer default 0 not null,
  late_new integer default 0 not null,
  waiting integer default 0 not null,
  active_week integer default 0 not null,
  done_items integer default 0 not null,
  done_people integer default 0 not null,
  entered integer default 0 not null,
  joined integer default 0 not null,
  stages jsonb default '[]'::jsonb not null,
  weekly_sent_at timestamp with time zone,
  constraint cohort_snapshots_active_week_check CHECK ((active_week >= 0)),
  constraint cohort_snapshots_done_items_check CHECK ((done_items >= 0)),
  constraint cohort_snapshots_done_people_check CHECK ((done_people >= 0)),
  constraint cohort_snapshots_entered_check CHECK ((entered >= 0)),
  constraint cohort_snapshots_finished_check CHECK ((finished >= 0)),
  constraint cohort_snapshots_joined_check CHECK ((joined >= 0)),
  constraint cohort_snapshots_late_check CHECK ((late >= 0)),
  constraint cohort_snapshots_late_new_check CHECK ((late_new >= 0)),
  constraint cohort_snapshots_members_check CHECK ((members >= 0)),
  constraint cohort_snapshots_waiting_check CHECK ((waiting >= 0)),
  constraint cohort_snapshots_pkey PRIMARY KEY (cohort_id, day)
);

create table if not exists leaders.cohorts (
  id uuid default gen_random_uuid() not null,
  name text not null,
  track text default 'individual'::text not null,
  organization_id uuid,
  starts_on date,
  ends_on date,
  capacity smallint,
  status text default 'planned'::text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  program_id uuid not null,
  program_version_id uuid,
  is_default boolean default false not null,
  delivery jsonb default '{}'::jsonb not null,
  notes_ar text,
  schedule jsonb default '{}'::jsonb not null,
  level_mode text default 'mixed'::text not null,
  content_level text,
  stage_modes jsonb default '{}'::jsonb not null,
  project_mode text default 'individual'::text not null,
  advisor_expert_id uuid,
  hidden_requirements text[] default '{}'::text[] not null,
  supervision text default 'peers_expert'::text not null,
  content_release text,
  visibility jsonb default '{}'::jsonb not null,
  guidance_pilot boolean default false not null,
  is_intake boolean default false not null,
  identity jsonb default '{}'::jsonb not null,
  focus text,
  card_gate text default 'provisional'::text not null,
  team_enabled boolean default false not null,
  approval_policy jsonb,
  approval_policy_pending boolean default true not null,
  version_locked boolean default false not null,
  constraint cohorts_approval_policy_check CHECK (((approval_policy IS NULL) OR ((jsonb_typeof(approval_policy) = 'object'::text) AND ((approval_policy ->> 'signers'::text) = ANY (ARRAY['any'::text, 'lead'::text, 'all'::text])) AND ((approval_policy - ARRAY['signers'::text, 'min_evaluations'::text, 'separation'::text]) = '{}'::jsonb) AND ((NOT (approval_policy ? 'min_evaluations'::text)) OR ((approval_policy -> 'min_evaluations'::text) = ANY (ARRAY['0'::jsonb, '1'::jsonb, '2'::jsonb, '3'::jsonb, '4'::jsonb, '5'::jsonb]))) AND ((NOT (approval_policy ? 'separation'::text)) OR ((approval_policy ->> 'separation'::text) = ANY (ARRAY['warn'::text, 'block'::text])))))),
  constraint cohorts_card_gate_chk CHECK ((card_gate = ANY (ARRAY['provisional'::text, 'approval'::text, 'with_document'::text]))),
  constraint cohorts_content_level_check CHECK (((content_level IS NULL) OR (content_level = ANY (ARRAY['beginner'::text, 'intermediate'::text, 'advanced'::text])))),
  constraint cohorts_focus_chk CHECK (((focus IS NULL) OR (focus = 'initiative'::text))),
  constraint cohorts_identity_object_chk CHECK ((jsonb_typeof(identity) = 'object'::text)),
  constraint cohorts_intake_shape CHECK (((NOT is_intake) OR ((organization_id IS NOT NULL) AND (NOT is_default)))),
  constraint cohorts_level_mode_check CHECK ((level_mode = ANY (ARRAY['mixed'::text, 'uniform'::text]))),
  constraint cohorts_notes_ar_check CHECK ((char_length(notes_ar) <= 2000)),
  constraint cohorts_project_mode_check CHECK ((project_mode = ANY (ARRAY['individual'::text, 'group'::text]))),
  constraint cohorts_status_check CHECK ((status = ANY (ARRAY['planned'::text, 'open'::text, 'running'::text, 'closed'::text]))),
  constraint cohorts_supervision_check CHECK ((supervision = ANY (ARRAY['peers_expert'::text, 'expert_only'::text, 'mixed'::text]))),
  constraint cohorts_track_check CHECK ((track = ANY (ARRAY['individual'::text, 'institutional'::text]))),
  constraint cohorts_uniform_level_check CHECK (((level_mode <> 'uniform'::text) OR (content_level IS NOT NULL))),
  constraint cohorts_visibility_object_chk CHECK ((jsonb_typeof(visibility) = 'object'::text)),
  constraint cohorts_pkey PRIMARY KEY (id)
);

create table if not exists leaders.consent_events (
  id bigint default nextval('leaders.consent_events_id_seq'::regclass) not null,
  created_at timestamp with time zone default now() not null,
  subject text not null,
  subject_id text not null,
  kind text not null,
  version text not null,
  text_digest text,
  constraint consent_events_kind_check CHECK ((kind = ANY (ARRAY['accept'::text, 'renew'::text, 'org_share_on'::text, 'org_share_off'::text, 'public_on'::text, 'public_off'::text]))),
  constraint consent_events_subject_check CHECK ((subject = ANY (ARRAY['participant'::text, 'coordinator'::text, 'expert'::text, 'rater'::text, 'sponsor'::text]))),
  constraint consent_events_subject_id_check CHECK ((char_length(subject_id) <= 64)),
  constraint consent_events_text_digest_check CHECK ((text_digest ~ '^[0-9a-f]{64}$'::text)),
  constraint consent_events_version_check CHECK ((version ~ '^\d{4}-\d{2}-\d{2}$'::text)),
  constraint consent_events_pkey PRIMARY KEY (id)
);

create table if not exists leaders.content_items (
  id uuid default gen_random_uuid() not null,
  kind text not null,
  title_ar text not null,
  description_ar text,
  url text not null,
  minutes smallint,
  dimension text,
  min_level text,
  only_level text,
  track_keys text[] default '{}'::text[] not null,
  exclude_tracks text[] default '{}'::text[] not null,
  required boolean default true not null,
  min_pct smallint default 90 not null,
  sort integer default 0 not null,
  active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  updated_by text,
  constraint content_items_check CHECK ((NOT ((min_level IS NOT NULL) AND (only_level IS NOT NULL)))),
  constraint content_items_check1 CHECK (((dimension IS NOT NULL) OR ((min_level IS NULL) AND (only_level IS NULL)))),
  constraint content_items_description_ar_check CHECK ((char_length(description_ar) <= 2000)),
  constraint content_items_dimension_check CHECK (((dimension IS NULL) OR (dimension = ANY (ARRAY['milestone'::text, 'impact'::text, 'leadership'::text])))),
  constraint content_items_kind_check CHECK ((kind = ANY (ARRAY['video'::text, 'file'::text, 'link'::text]))),
  constraint content_items_min_level_check CHECK (((min_level IS NULL) OR (min_level = ANY (ARRAY['beginner'::text, 'intermediate'::text, 'advanced'::text])))),
  constraint content_items_min_pct_check CHECK (((min_pct >= 10) AND (min_pct <= 100))),
  constraint content_items_minutes_check CHECK (((minutes IS NULL) OR ((minutes >= 0) AND (minutes <= 600)))),
  constraint content_items_only_level_check CHECK (((only_level IS NULL) OR (only_level = ANY (ARRAY['beginner'::text, 'intermediate'::text, 'advanced'::text])))),
  constraint content_items_title_ar_check CHECK (((char_length(title_ar) >= 1) AND (char_length(title_ar) <= 200))),
  constraint content_items_url_check CHECK (((url ~ '^https://'::text) AND (char_length(url) <= 1000))),
  constraint content_items_pkey PRIMARY KEY (id)
);

create table if not exists leaders.content_patches (
  id bigint default nextval('leaders.content_patches_id_seq'::regclass) not null,
  created_at timestamp with time zone default now() not null,
  release_id text not null,
  base_release_id text not null,
  entity text not null,
  entity_key text not null,
  reason text not null,
  signed_by text[] not null,
  regrade text not null,
  constraint content_patches_entity_check CHECK ((entity = ANY (ARRAY['handbook_modules'::text, 'lab_items'::text, 'questions'::text, 'learning_models'::text]))),
  constraint content_patches_entity_key_check CHECK ((char_length(entity_key) <= 200)),
  constraint content_patches_reason_check CHECK (((char_length(reason) >= 10) AND (char_length(reason) <= 2000))),
  constraint content_patches_regrade_check CHECK ((regrade = ANY (ARRAY['rekey'::text, 'drop'::text, 'none'::text]))),
  constraint content_patches_signed_by_check CHECK ((cardinality(signed_by) >= 2)),
  constraint content_patches_pkey PRIMARY KEY (id)
);

create table if not exists leaders.content_progress (
  participant_id uuid not null,
  item_id uuid not null,
  duration real,
  ranges jsonb default '[]'::jsonb not null,
  watched_seconds real default 0 not null,
  opened_at timestamp with time zone,
  completed_at timestamp with time zone,
  last_ping_at timestamp with time zone,
  constraint content_progress_pkey PRIMARY KEY (participant_id, item_id)
);

create table if not exists leaders.content_releases (
  id text not null,
  created_at timestamp with time zone default now() not null,
  base_id text,
  git_ref text,
  sha256 text not null,
  manifest jsonb not null,
  signed_by text[] default '{}'::text[] not null,
  note text,
  constraint content_releases_git_ref_check CHECK (((git_ref IS NULL) OR (git_ref ~ '^[0-9a-f]{7,40}$'::text))),
  constraint content_releases_id_check CHECK ((id ~ '^\d{4}\.\d{2}-[a-z0-9]+(\.\d+)?$'::text)),
  constraint content_releases_note_check CHECK (((note IS NULL) OR (char_length(note) <= 2000))),
  constraint content_releases_sha256_check CHECK ((sha256 ~ '^[0-9a-f]{64}$'::text)),
  constraint content_releases_pkey PRIMARY KEY (id)
);

create table if not exists leaders.conversation_messages (
  id bigint generated always as identity not null,
  conversation_id uuid not null,
  role text not null,
  body text not null,
  lang text,
  model text,
  stop_reason text,
  input_tokens integer,
  cache_read_tokens integer,
  cache_write_tokens integer,
  output_tokens integer,
  cost_micros bigint,
  created_at timestamp with time zone default now() not null,
  constraint conversation_messages_body_check CHECK ((char_length(body) <= 6000)),
  constraint conversation_messages_lang_check CHECK ((char_length(lang) <= 10)),
  constraint conversation_messages_model_check CHECK ((char_length(model) <= 60)),
  constraint conversation_messages_role_check CHECK ((role = ANY (ARRAY['visitor'::text, 'agent'::text, 'canned'::text, 'system'::text]))),
  constraint conversation_messages_stop_reason_check CHECK ((char_length(stop_reason) <= 40)),
  constraint conversation_messages_pkey PRIMARY KEY (id)
);

create table if not exists leaders.conversations (
  id uuid default gen_random_uuid() not null,
  public_token_hash text not null,
  channel text default 'web'::text not null,
  product text default 'MI-HOME'::text not null,
  source_url text,
  locale text,
  status text default 'bot'::text not null,
  ip inet,
  visitor_messages integer default 0 not null,
  contact_request_id uuid,
  handoff_reason text,
  handoff_at timestamp with time zone,
  rating smallint,
  last_visitor_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  expires_at timestamp with time zone default (now() + '90 days'::interval) not null,
  constraint conversations_channel_check CHECK ((channel = 'web'::text)),
  constraint conversations_handoff_reason_check CHECK ((char_length(handoff_reason) <= 300)),
  constraint conversations_locale_check CHECK ((char_length(locale) <= 10)),
  constraint conversations_product_check CHECK ((char_length(product) <= 40)),
  constraint conversations_rating_check CHECK (((rating >= 1) AND (rating <= 5))),
  constraint conversations_source_url_check CHECK ((char_length(source_url) <= 500)),
  constraint conversations_status_check CHECK ((status = ANY (ARRAY['bot'::text, 'waiting'::text, 'closed'::text]))),
  constraint conversations_pkey PRIMARY KEY (id),
  constraint conversations_public_token_hash_key UNIQUE (public_token_hash)
);

create table if not exists leaders.coordinator_challenges (
  id uuid default gen_random_uuid() not null,
  coordinator_id uuid not null,
  email text not null,
  code_hash text not null,
  link_token_hash text not null,
  attempts smallint default 0 not null,
  ip inet,
  expires_at timestamp with time zone not null,
  consumed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint coordinator_challenges_pkey PRIMARY KEY (id),
  constraint coordinator_challenges_link_token_hash_key UNIQUE (link_token_hash)
);

create table if not exists leaders.coordinator_sessions (
  id uuid default gen_random_uuid() not null,
  coordinator_id uuid not null,
  token_hash text not null,
  method text not null,
  ip inet,
  user_agent text,
  created_at timestamp with time zone default now() not null,
  last_seen_at timestamp with time zone,
  expires_at timestamp with time zone not null,
  revoked_at timestamp with time zone,
  constraint coordinator_sessions_pkey PRIMARY KEY (id),
  constraint coordinator_sessions_token_hash_key UNIQUE (token_hash)
);

create table if not exists leaders.cron_runs (
  id bigint generated always as identity not null,
  job text not null,
  started_at timestamp with time zone default now() not null,
  finished_at timestamp with time zone,
  lease_until timestamp with time zone not null,
  ms integer,
  failed text[] default '{}'::text[] not null,
  errors jsonb default '{}'::jsonb not null,
  constraint cron_runs_job_check CHECK (((char_length(job) >= 1) AND (char_length(job) <= 60))),
  constraint cron_runs_pkey PRIMARY KEY (id)
);

create table if not exists leaders.demo_links (
  id uuid default gen_random_uuid() not null,
  token_hash text not null,
  label text not null,
  created_by text not null,
  created_at timestamp with time zone default now() not null,
  expires_at timestamp with time zone not null,
  revoked_at timestamp with time zone,
  revoked_by text,
  last_used_at timestamp with time zone,
  uses integer default 0 not null,
  cohort_id uuid,
  constraint demo_links_label_check CHECK (((char_length(label) >= 1) AND (char_length(label) <= 80))),
  constraint demo_links_token_hash_check CHECK ((char_length(token_hash) = 64)),
  constraint demo_links_uses_check CHECK ((uses >= 0)),
  constraint demo_links_pkey PRIMARY KEY (id),
  constraint demo_links_token_hash_key UNIQUE (token_hash)
);

create table if not exists leaders.dimensions (
  key text not null,
  title_ar text not null,
  title_en text not null,
  sort smallint not null,
  constraint dimensions_key_check CHECK ((key = ANY (ARRAY['milestone'::text, 'impact'::text, 'leadership'::text]))),
  constraint dimensions_pkey PRIMARY KEY (key)
);

create table if not exists leaders.document_checks (
  id bigint generated always as identity not null,
  fingerprint text,
  found boolean not null,
  ip inet,
  user_agent text,
  created_at timestamp with time zone default now() not null,
  constraint document_checks_pkey PRIMARY KEY (id)
);

create table if not exists leaders.email_challenges (
  id uuid default gen_random_uuid() not null,
  email text not null,
  purpose text not null,
  code_hash text not null,
  link_token_hash text not null,
  pending_profile jsonb,
  attempts smallint default 0 not null,
  expires_at timestamp with time zone not null,
  consumed_at timestamp with time zone,
  ip inet,
  created_at timestamp with time zone default now() not null,
  constraint email_challenges_purpose_check CHECK ((purpose = ANY (ARRAY['register'::text, 'login'::text]))),
  constraint email_challenges_pkey PRIMARY KEY (id),
  constraint email_challenges_link_token_hash_key UNIQUE (link_token_hash)
);

create table if not exists leaders.enrollments (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  cohort_id uuid not null,
  status text default 'nominated'::text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  closed_reason text,
  closed_at timestamp with time zone,
  summary jsonb,
  constraint enrollments_closure_chk CHECK ((((closed_reason IS NULL) OR (closed_reason = ANY (ARRAY['completed'::text, 'transferred'::text, 'withdrawn'::text]))) AND ((closed_reason IS NULL) = (closed_at IS NULL)) AND ((COALESCE(closed_reason, ''::text) = 'completed'::text) = (summary IS NOT NULL)) AND ((summary IS NULL) OR (jsonb_typeof(summary) = 'object'::text)))),
  constraint enrollments_status_check CHECK ((status = ANY (ARRAY['nominated'::text, 'accepted'::text, 'active'::text, 'completed'::text, 'withdrawn'::text]))),
  constraint enrollments_pkey PRIMARY KEY (id),
  constraint enrollments_participant_id_cohort_id_key UNIQUE (participant_id, cohort_id)
);

create table if not exists leaders.entitlements (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  item text not null,
  source text not null,
  payment_id uuid,
  granted_by text,
  note text,
  created_at timestamp with time zone default now() not null,
  revoked_at timestamp with time zone,
  revoked_by text,
  organization_id uuid,
  value_cents integer,
  currency text,
  exception_kind text,
  exception_reason text,
  exception_by text,
  constraint entitlements_exception_kind_check CHECK (((exception_kind IS NULL) OR (exception_kind = ANY (ARRAY['after'::text, 'before'::text, 'over_seats'::text])))),
  constraint entitlements_item_check CHECK ((item = ANY (ARRAY['assessment'::text, 'program'::text]))),
  constraint entitlements_source_check CHECK ((source = ANY (ARRAY['paid'::text, 'admin'::text, 'grandfathered'::text, 'sponsor'::text]))),
  constraint entitlements_pkey PRIMARY KEY (id)
);

create table if not exists leaders.erasure_requests (
  id uuid default gen_random_uuid() not null,
  participant_id uuid,
  status text default 'pending'::text not null,
  reason text,
  created_at timestamp with time zone default now() not null,
  decided_at timestamp with time zone,
  decided_by text,
  note text,
  ground text,
  withdrawn_via text,
  notified_at timestamp with time zone,
  reminder_stage smallint default 0 not null,
  reminded_at timestamp with time zone,
  email_hash text,
  constraint erasure_requests_decided_by_check CHECK (((decided_by IS NULL) OR (char_length(decided_by) <= 200))),
  constraint erasure_requests_email_hash_check CHECK (((email_hash IS NULL) OR (char_length(email_hash) <= 128))),
  constraint erasure_requests_ground_check CHECK (((ground IS NULL) OR (ground = ANY (ARRAY['repeat'::text, 'litigation'::text, 'legal_retention'::text, 'other'::text])))),
  constraint erasure_requests_note_check CHECK (((note IS NULL) OR (char_length(note) <= 1000))),
  constraint erasure_requests_reason_check CHECK (((reason IS NULL) OR (char_length(reason) <= 500))),
  constraint erasure_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'done'::text, 'cancelled'::text, 'rejected'::text]))),
  constraint erasure_requests_withdrawn_via_check CHECK (((withdrawn_via IS NULL) OR (withdrawn_via = ANY (ARRAY['email'::text, 'phone'::text, 'message'::text])))),
  constraint erasure_requests_pkey PRIMARY KEY (id)
);

create table if not exists leaders.expert_challenges (
  id uuid default gen_random_uuid() not null,
  expert_id uuid not null,
  email text not null,
  code_hash text not null,
  attempts smallint default 0 not null,
  ip text,
  expires_at timestamp with time zone not null,
  consumed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint expert_challenges_pkey PRIMARY KEY (id)
);

create table if not exists leaders.expert_ratings (
  id uuid default gen_random_uuid() not null,
  direction text not null,
  expert_id uuid not null,
  participant_id uuid not null,
  session_id uuid,
  request_id uuid,
  scores jsonb not null,
  overall numeric(3,2) not null,
  comment text,
  created_at timestamp with time zone default now() not null,
  constraint expert_ratings_check CHECK (((session_id IS NOT NULL) OR (request_id IS NOT NULL))),
  constraint expert_ratings_comment_check CHECK (((comment IS NULL) OR (char_length(comment) <= 1000))),
  constraint expert_ratings_direction_check CHECK ((direction = ANY (ARRAY['to_expert'::text, 'to_participant'::text]))),
  constraint expert_ratings_overall_check CHECK (((overall >= (1)::numeric) AND (overall <= (5)::numeric))),
  constraint expert_ratings_pkey PRIMARY KEY (id)
);

create table if not exists leaders.expert_requests (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  role text not null,
  dimension text,
  status text default 'open'::text not null,
  expert_id uuid,
  offer_token_hash text,
  offered_at timestamp with time zone,
  expires_at timestamp with time zone,
  accepted_at timestamp with time zone,
  tried uuid[] default '{}'::uuid[] not null,
  score numeric(5,2),
  manual_reason text,
  note text,
  created_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint expert_requests_dimension_check CHECK (((dimension IS NULL) OR (dimension = ANY (ARRAY['milestone'::text, 'impact'::text, 'leadership'::text])))),
  constraint expert_requests_manual_reason_check CHECK (((manual_reason IS NULL) OR (char_length(manual_reason) <= 500))),
  constraint expert_requests_note_check CHECK (((note IS NULL) OR (char_length(note) <= 1000))),
  constraint expert_requests_role_check CHECK ((role = ANY (ARRAY['coach'::text, 'advisor'::text, 'specialist'::text, 'assessor'::text, 'mentor'::text]))),
  constraint expert_requests_status_check CHECK ((status = ANY (ARRAY['open'::text, 'offered'::text, 'accepted'::text, 'unmatched'::text, 'cancelled'::text, 'completed'::text]))),
  constraint expert_requests_pkey PRIMARY KEY (id)
);

create table if not exists leaders.expert_sessions (
  id uuid default gen_random_uuid() not null,
  expert_id uuid not null,
  token_hash text not null,
  ip text,
  user_agent text,
  created_at timestamp with time zone default now() not null,
  last_seen_at timestamp with time zone,
  expires_at timestamp with time zone not null,
  revoked_at timestamp with time zone,
  constraint expert_sessions_pkey PRIMARY KEY (id),
  constraint expert_sessions_token_hash_key UNIQUE (token_hash)
);

create table if not exists leaders.experts (
  id uuid default gen_random_uuid() not null,
  email text not null,
  full_name text not null,
  title text,
  phone text,
  bio text,
  linkedin_url text,
  roles text[] default '{}'::text[] not null,
  dimensions text[] default '{}'::text[] not null,
  levels text[] default '{}'::text[] not null,
  sectors text[] default '{}'::text[] not null,
  languages text[] default '{ar}'::text[] not null,
  weekly_hours smallint,
  years_experience smallint,
  hourly_rate numeric(10,2),
  status text default 'applied'::text not null,
  source text default 'application'::text not null,
  admin_note text,
  applied_ip text,
  approved_by text,
  approved_at timestamp with time zone,
  invited_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  last_login_at timestamp with time zone,
  committees text[] default '{}'::text[] not null,
  clean_download boolean default false not null,
  constraint experts_admin_note_check CHECK (((admin_note IS NULL) OR (char_length(admin_note) <= 2000))),
  constraint experts_bio_check CHECK (((bio IS NULL) OR (char_length(bio) <= 3000))),
  constraint experts_committees_chk CHECK ((committees <@ ARRAY['content'::text, 'measurement'::text])),
  constraint experts_dimensions_check CHECK ((dimensions <@ ARRAY['milestone'::text, 'impact'::text, 'leadership'::text])),
  constraint experts_email_check CHECK (((email = lower(email)) AND (char_length(email) <= 254))),
  constraint experts_full_name_check CHECK (((char_length(full_name) >= 2) AND (char_length(full_name) <= 120))),
  constraint experts_hourly_rate_check CHECK (((hourly_rate IS NULL) OR (hourly_rate >= (0)::numeric))),
  constraint experts_languages_check CHECK ((languages <@ ARRAY['ar'::text, 'en'::text])),
  constraint experts_levels_check CHECK ((levels <@ ARRAY['beginner'::text, 'intermediate'::text, 'advanced'::text])),
  constraint experts_linkedin_url_check CHECK (((linkedin_url IS NULL) OR (char_length(linkedin_url) <= 300))),
  constraint experts_phone_check CHECK (((phone IS NULL) OR (char_length(phone) <= 30))),
  constraint experts_roles_check CHECK ((roles <@ ARRAY['coach'::text, 'advisor'::text, 'specialist'::text, 'assessor'::text, 'mentor'::text])),
  constraint experts_source_check CHECK ((source = ANY (ARRAY['application'::text, 'admin'::text]))),
  constraint experts_status_check CHECK ((status = ANY (ARRAY['applied'::text, 'invited'::text, 'active'::text, 'paused'::text, 'suspended'::text, 'rejected'::text]))),
  constraint experts_title_check CHECK (((title IS NULL) OR (char_length(title) <= 160))),
  constraint experts_weekly_hours_check CHECK (((weekly_hours IS NULL) OR ((weekly_hours >= 0) AND (weekly_hours <= 60)))),
  constraint experts_years_experience_check CHECK (((years_experience IS NULL) OR ((years_experience >= 0) AND (years_experience <= 60)))),
  constraint experts_pkey PRIMARY KEY (id),
  constraint experts_email_key UNIQUE (email)
);

create table if not exists leaders.feedback_cycles (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  wave text not null,
  instrument_id uuid not null,
  status text default 'nominating'::text not null,
  self_answers jsonb,
  self_submitted_at timestamp with time zone,
  submitted_at timestamp with time zone,
  return_note text,
  approved_by text,
  approved_at timestamp with time zone,
  opens_at timestamp with time zone,
  closes_at timestamp with time zone,
  reminded_days integer[] default '{}'::integer[] not null,
  closed_at timestamp with time zone,
  released_by text,
  released_at timestamp with time zone,
  debrief_session_id uuid,
  plan jsonb,
  plan_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  rules jsonb,
  report jsonb,
  constraint feedback_cycles_approved_by_check CHECK (((approved_by IS NULL) OR (char_length(approved_by) <= 300))),
  constraint feedback_cycles_plan_check CHECK (((plan IS NULL) OR ((jsonb_typeof(plan) = 'object'::text) AND (char_length((plan)::text) <= 4000)))),
  constraint feedback_cycles_released_by_check CHECK (((released_by IS NULL) OR (char_length(released_by) <= 300))),
  constraint feedback_cycles_report_object CHECK (((report IS NULL) OR (jsonb_typeof(report) = 'object'::text))),
  constraint feedback_cycles_return_note_check CHECK (((return_note IS NULL) OR (char_length(return_note) <= 500))),
  constraint feedback_cycles_rules_object CHECK (((rules IS NULL) OR (jsonb_typeof(rules) = 'object'::text))),
  constraint feedback_cycles_self_answers_check CHECK (((self_answers IS NULL) OR (jsonb_typeof(self_answers) = 'object'::text))),
  constraint feedback_cycles_status_check CHECK ((status = ANY (ARRAY['nominating'::text, 'approval'::text, 'open'::text, 'closed'::text, 'released'::text, 'cancelled'::text]))),
  constraint feedback_cycles_wave_check CHECK ((wave = ANY (ARRAY['t1'::text, 't2'::text]))),
  constraint feedback_cycles_pkey PRIMARY KEY (id),
  constraint feedback_cycles_participant_id_wave_key UNIQUE (participant_id, wave)
);

create table if not exists leaders.feedback_org_averages (
  organization_id uuid not null,
  averages jsonb not null,
  revision integer default 1 not null,
  updated_at timestamp with time zone default now() not null,
  constraint feedback_org_averages_averages_check CHECK ((jsonb_typeof(averages) = 'object'::text)),
  constraint feedback_org_averages_revision_check CHECK ((revision > 0)),
  constraint feedback_org_averages_pkey PRIMARY KEY (organization_id)
);

create table if not exists leaders.final_evaluations (
  participant_id uuid not null,
  program_id uuid not null,
  adjust jsonb default '{}'::jsonb not null,
  snapshot jsonb,
  score smallint,
  decision text,
  status text default 'draft'::text not null,
  votes jsonb default '[]'::jsonb not null,
  submitted_by text,
  submitted_at timestamp with time zone,
  decided_at timestamp with time zone,
  updated_at timestamp with time zone default now() not null,
  constraint final_evaluations_decision_check CHECK ((decision = ANY (ARRAY['pass'::text, 'pass_notes'::text, 'extend'::text, 'fail'::text]))),
  constraint final_evaluations_score_check CHECK (((score >= 0) AND (score <= 100))),
  constraint final_evaluations_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'pending'::text, 'approved'::text, 'returned'::text]))),
  constraint final_evaluations_pkey PRIMARY KEY (participant_id, program_id)
);

create table if not exists leaders.grid_cells (
  dimension text not null,
  level text not null,
  description_ar text,
  updated_at timestamp with time zone default now() not null,
  path_title_ar text,
  updated_by text,
  constraint grid_cells_pkey PRIMARY KEY (dimension, level)
);

create table if not exists leaders.guidance_eval_results (
  run_id uuid not null,
  case_id text not null,
  ok boolean not null,
  verdict text,
  reasons text[] default '{}'::text[] not null,
  reply text,
  cost_micros bigint default 0 not null,
  created_at timestamp with time zone default now() not null,
  case_snapshot jsonb,
  constraint guidance_eval_results_case_id_check CHECK ((char_length(case_id) <= 20)),
  constraint guidance_eval_results_case_snapshot_check CHECK (((case_snapshot IS NULL) OR ((jsonb_typeof(case_snapshot) = 'object'::text) AND (pg_column_size(case_snapshot) <= 16384)))),
  constraint guidance_eval_results_reply_check CHECK ((char_length(reply) <= 6000)),
  constraint guidance_eval_results_verdict_check CHECK ((char_length(verdict) <= 20)),
  constraint guidance_eval_results_pkey PRIMARY KEY (run_id, case_id)
);

create table if not exists leaders.guidance_eval_runs (
  id uuid default gen_random_uuid() not null,
  fingerprint text not null,
  cases_version text not null,
  status text default 'running'::text not null,
  stop_reason text,
  total_cases integer not null,
  done_cases integer default 0 not null,
  passed_cases integer default 0 not null,
  cost_micros bigint default 0 not null,
  max_micros bigint not null,
  started_by text not null,
  started_at timestamp with time zone default now() not null,
  finished_at timestamp with time zone,
  lease_until timestamp with time zone,
  constraint guidance_eval_runs_cases_version_check CHECK ((char_length(cases_version) <= 80)),
  constraint guidance_eval_runs_fingerprint_check CHECK ((char_length(fingerprint) <= 200)),
  constraint guidance_eval_runs_status_check CHECK ((status = ANY (ARRAY['running'::text, 'passed'::text, 'failed'::text, 'stopped'::text, 'error'::text]))),
  constraint guidance_eval_runs_stop_reason_check CHECK ((char_length(stop_reason) <= 40)),
  constraint guidance_eval_runs_total_cases_check CHECK ((total_cases > 0)),
  constraint guidance_eval_runs_pkey PRIMARY KEY (id)
);

create table if not exists leaders.guidance_eval_sets (
  id uuid default gen_random_uuid() not null,
  version text not null,
  cases jsonb not null,
  status text default 'draft'::text not null,
  approved_by text,
  approved_at timestamp with time zone,
  updated_by text,
  updated_at timestamp with time zone default now() not null,
  created_at timestamp with time zone default now() not null,
  constraint guidance_eval_sets_approved_by_check CHECK ((char_length(approved_by) <= 200)),
  constraint guidance_eval_sets_cases_check CHECK ((jsonb_typeof(cases) = 'array'::text)),
  constraint guidance_eval_sets_check CHECK (((status = 'approved'::text) = ((approved_by IS NOT NULL) AND (approved_at IS NOT NULL)))),
  constraint guidance_eval_sets_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'approved'::text]))),
  constraint guidance_eval_sets_updated_by_check CHECK ((char_length(updated_by) <= 200)),
  constraint guidance_eval_sets_version_check CHECK (((char_length(version) >= 1) AND (char_length(version) <= 80))),
  constraint guidance_eval_sets_pkey PRIMARY KEY (id),
  constraint guidance_eval_sets_version_key UNIQUE (version)
);

create table if not exists leaders.guidance_messages (
  id bigint generated always as identity not null,
  participant_id uuid not null,
  role text not null,
  body text not null,
  context text default 'program'::text not null,
  chapter_id text,
  verdict text,
  sources jsonb,
  model text,
  input_tokens integer,
  cache_read_tokens integer,
  output_tokens integer,
  cost_micros bigint,
  created_at timestamp with time zone default now() not null,
  confirmed_at timestamp with time zone,
  hidden_at timestamp with time zone,
  guard text,
  source text,
  answer_id bigint,
  constraint guidance_messages_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 6000))),
  constraint guidance_messages_chapter_id_check CHECK ((char_length(chapter_id) <= 80)),
  constraint guidance_messages_context_check CHECK ((context = ANY (ARRAY['program'::text, 'handbook'::text, 'capstone'::text]))),
  constraint guidance_messages_guard_check CHECK (((guard IS NULL) OR (guard = ANY (ARRAY['ungrounded'::text, 'quiz'::text, 'write'::text, 'grade'::text, 'personal'::text, 'offtopic'::text, 'inject'::text, 'verify_error'::text])))),
  constraint guidance_messages_model_check CHECK ((char_length(model) <= 60)),
  constraint guidance_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text]))),
  constraint guidance_messages_source_check CHECK (((source IS NULL) OR (source = ANY (ARRAY['router'::text, 'model'::text, 'fallback'::text, 'local'::text])))),
  constraint guidance_messages_verdict_check CHECK ((verdict = ANY (ARRAY['answered'::text, 'refused'::text, 'unsure'::text, 'error'::text]))),
  constraint guidance_messages_pkey PRIMARY KEY (id)
);

create table if not exists leaders.guidance_spend_daily (
  day date not null,
  micros bigint default 0 not null,
  calls integer default 0 not null,
  alerted_100 timestamp with time zone,
  updated_at timestamp with time zone default now() not null,
  constraint guidance_spend_daily_micros_check CHECK ((micros >= 0)),
  constraint guidance_spend_daily_pkey PRIMARY KEY (day)
);

create table if not exists leaders.guidance_transcript_grants (
  admin_id text not null,
  admin_email text not null,
  granted_by text not null,
  granted_at timestamp with time zone default now() not null,
  constraint guidance_transcript_grants_admin_email_check CHECK (((char_length(admin_email) >= 3) AND (char_length(admin_email) <= 200))),
  constraint guidance_transcript_grants_admin_id_check CHECK (((char_length(admin_id) >= 1) AND (char_length(admin_id) <= 80))),
  constraint guidance_transcript_grants_granted_by_check CHECK (((char_length(granted_by) >= 3) AND (char_length(granted_by) <= 200))),
  constraint guidance_transcript_grants_pkey PRIMARY KEY (admin_id)
);

create table if not exists leaders.guide_answer_versions (
  id bigint generated always as identity not null,
  answer_id bigint not null,
  version integer not null,
  title_ar text not null,
  phrasings text[] default '{}'::text[] not null,
  must_terms text[] default '{}'::text[] not null,
  module_id uuid not null,
  section text not null,
  summary_ar text,
  source_hash text not null,
  approved_by text not null,
  approved_at timestamp with time zone default now() not null,
  constraint guide_answer_versions_section_check CHECK (((section !~ '^@'::text) AND (section !~* 'quiz'::text))),
  constraint guide_answer_versions_summary_ar_check CHECK (((summary_ar IS NULL) OR (char_length(summary_ar) <= 300))),
  constraint guide_answer_versions_pkey PRIMARY KEY (id),
  constraint guide_answer_versions_answer_id_version_key UNIQUE (answer_id, version)
);

create table if not exists leaders.guide_answers (
  id bigint generated always as identity not null,
  status text default 'draft'::text not null,
  title_ar text not null,
  phrasings text[] default '{}'::text[] not null,
  must_terms text[] default '{}'::text[] not null,
  module_id uuid,
  section text,
  summary_ar text,
  seed text,
  published_version_id bigint,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  updated_by text,
  constraint guide_answers_section_check CHECK (((section IS NULL) OR ((section !~ '^@'::text) AND (section !~* 'quiz'::text)))),
  constraint guide_answers_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'paused'::text]))),
  constraint guide_answers_summary_ar_check CHECK (((summary_ar IS NULL) OR (char_length(summary_ar) <= 2000))),
  constraint guide_answers_title_ar_check CHECK (((char_length(title_ar) >= 4) AND (char_length(title_ar) <= 140))),
  constraint guide_answers_pkey PRIMARY KEY (id),
  constraint guide_answers_seed_key UNIQUE (seed)
);

create table if not exists leaders.hall_presence (
  session_id uuid not null,
  participant_id uuid not null,
  joined_at timestamp with time zone default now() not null,
  last_seen timestamp with time zone default now() not null,
  hand boolean default false not null,
  constraint hall_presence_pkey PRIMARY KEY (session_id, participant_id)
);

create table if not exists leaders.hall_sessions (
  id uuid default gen_random_uuid() not null,
  cohort_id uuid not null,
  topic_id uuid,
  mode text default 'live'::text not null,
  stage text default 'enter'::text not null,
  split_method text,
  sentence_id uuid,
  revealed uuid[] default '{}'::uuid[] not null,
  round smallint default 1 not null,
  leader_id uuid,
  persona_id uuid,
  persona_ar text,
  code text not null,
  version integer default 1 not null,
  created_by text,
  created_at timestamp with time zone default now() not null,
  closed_at timestamp with time zone,
  phase_ends_at timestamp with time zone,
  workshop_session_id uuid,
  constraint hall_sessions_code_check CHECK ((code ~ '^[0-9]{6}$'::text)),
  constraint hall_sessions_mode_check CHECK ((mode = ANY (ARRAY['live'::text, 'self'::text]))),
  constraint hall_sessions_persona_ar_check CHECK ((char_length(persona_ar) <= 200)),
  constraint hall_sessions_split_method_check CHECK ((split_method = ANY (ARRAY['mixed'::text, 'level'::text, 'choose'::text, 'manual'::text]))),
  constraint hall_sessions_stage_check CHECK ((stage = ANY (ARRAY['enter'::text, 'train'::text, 'split'::text, 'round'::text, 'reveal'::text, 'closed'::text]))),
  constraint hall_sessions_pkey PRIMARY KEY (id),
  constraint hall_sessions_code_key UNIQUE (code)
);

create table if not exists leaders.handbook_exports (
  id bigint generated always as identity not null,
  ref text not null,
  participant_id uuid not null,
  chapters smallint not null,
  ip inet,
  user_agent text,
  created_at timestamp with time zone default now() not null,
  constraint handbook_exports_ref_check CHECK ((ref ~ '^MI-BK-[0-9]{8}-[0-9A-Z]{5}$'::text)),
  constraint handbook_exports_pkey PRIMARY KEY (id),
  constraint handbook_exports_ref_key UNIQUE (ref)
);

create table if not exists leaders.handbook_modules (
  id uuid default gen_random_uuid() not null,
  dimension text not null,
  chapter_key text not null,
  sort smallint not null,
  title_ar text not null,
  min_level text not null,
  body_md text,
  reflection_ar text,
  quiz_md text,
  updated_at timestamp with time zone,
  updated_by text,
  constraint handbook_modules_pkey PRIMARY KEY (id),
  constraint handbook_modules_dimension_chapter_key_key UNIQUE (dimension, chapter_key)
);

create table if not exists leaders.handbook_progress (
  participant_id uuid not null,
  module_id uuid not null,
  completed_at timestamp with time zone default now() not null,
  quiz_score smallint default 0 not null,
  quiz_total smallint default 0 not null,
  reflection text,
  content_release text,
  quiz_fingerprint text,
  quiz_answers jsonb,
  reflection_apply text,
  constraint handbook_progress_reflection_apply_check CHECK (((reflection_apply IS NULL) OR (char_length(reflection_apply) <= 1000))),
  constraint handbook_progress_reflection_check CHECK (((reflection IS NULL) OR (char_length(reflection) <= 4000))),
  constraint handbook_progress_pkey PRIMARY KEY (participant_id, module_id)
);

create table if not exists leaders.handbook_views (
  id bigint generated always as identity not null,
  participant_id uuid not null,
  module_id uuid,
  page_no smallint,
  ip inet,
  user_agent text,
  viewed_at timestamp with time zone default now() not null,
  constraint handbook_views_pkey PRIMARY KEY (id)
);

create table if not exists leaders.idempotency_keys (
  actor text not null,
  key text not null,
  action text not null,
  req_hash text not null,
  status smallint,
  response jsonb,
  created_at timestamp with time zone default now() not null,
  finished_at timestamp with time zone,
  constraint idempotency_keys_action_check CHECK ((char_length(action) <= 80)),
  constraint idempotency_keys_actor_check CHECK ((char_length(actor) = 64)),
  constraint idempotency_keys_key_check CHECK ((key ~ '^[A-Za-z0-9_-]{16,64}$'::text)),
  constraint idempotency_keys_req_hash_check CHECK ((char_length(req_hash) = 64)),
  constraint idempotency_keys_response_check CHECK (((response IS NULL) OR (pg_column_size(response) <= 65536))),
  constraint idempotency_keys_status_check CHECK (((status IS NULL) OR ((status >= 200) AND (status < 600)))),
  constraint idempotency_keys_pkey PRIMARY KEY (actor, key)
);

create table if not exists leaders.instruments (
  id uuid default gen_random_uuid() not null,
  key text not null,
  title_ar text not null,
  kind text not null,
  active boolean default false not null,
  created_at timestamp with time zone default now() not null,
  version smallint default 1 not null,
  intro_ar text,
  est_minutes smallint,
  pairs_with text,
  updated_at timestamp with time zone,
  updated_by text,
  constraint instruments_kind_check CHECK ((kind = ANY (ARRAY['baseline'::text, 'post'::text, 'final'::text]))),
  constraint instruments_pkey PRIMARY KEY (id),
  constraint instruments_key_key UNIQUE (key)
);

create table if not exists leaders.journey_stages (
  key text not null,
  sort smallint not null,
  title_ar text not null,
  duration_label text not null,
  duration_days smallint not null,
  description_ar text,
  active boolean default true not null,
  activities_ar text,
  outcome_ar text,
  phase text,
  mode text,
  mode_note_ar text,
  builds_on_ar text,
  program_id uuid not null,
  rules jsonb default '{}'::jsonb not null,
  updated_at timestamp with time zone,
  updated_by text,
  constraint journey_stages_mode_check CHECK ((mode = ANY (ARRAY['in_person'::text, 'online'::text, 'hybrid'::text, 'self'::text]))),
  constraint journey_stages_phase_check CHECK ((phase = ANY (ARRAY['admission'::text, 'qualification'::text, 'impact'::text]))),
  constraint journey_stages_pkey PRIMARY KEY (program_id, key)
);

create table if not exists leaders.katon_answers (
  participant_id uuid not null,
  sentence_id uuid not null,
  choice text,
  note text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  verdict text,
  confidence smallint,
  stances text[] default '{}'::text[] not null,
  constraint katon_answers_choice_check CHECK ((choice = ANY (ARRAY['question'::text, 'research'::text, 'true'::text, 'false'::text, 'idea'::text, 'can'::text, 'believe'::text, 'assume'::text]))),
  constraint katon_answers_confidence_check CHECK (((confidence >= 1) AND (confidence <= 3))),
  constraint katon_answers_note_check CHECK ((char_length(note) <= 1000)),
  constraint katon_answers_stances_check CHECK ((stances <@ ARRAY['question'::text, 'research'::text, 'idea'::text, 'can'::text, 'believe'::text, 'assume'::text])),
  constraint katon_answers_verdict_check CHECK ((verdict = ANY (ARRAY['true'::text, 'false'::text]))),
  constraint katon_answers_verdict_confidence_check CHECK (((verdict IS NULL) = (confidence IS NULL))),
  constraint katon_answers_pkey PRIMARY KEY (participant_id, sentence_id)
);

create table if not exists leaders.katon_sentences (
  id uuid default gen_random_uuid() not null,
  topic_id uuid not null,
  sort smallint default 0 not null,
  question text not null,
  text_ar text not null,
  key text default 'opinion'::text not null,
  explain_ar text,
  tasks jsonb default '{}'::jsonb not null,
  updated_at timestamp with time zone default now() not null,
  updated_by text,
  constraint katon_sentences_explain_ar_check CHECK ((char_length(explain_ar) <= 800)),
  constraint katon_sentences_key_check CHECK ((key = ANY (ARRAY['true'::text, 'false'::text, 'opinion'::text]))),
  constraint katon_sentences_question_check CHECK ((question = ANY (ARRAY['why'::text, 'what'::text, 'how'::text, 'absent'::text, 'who'::text, 'when'::text]))),
  constraint katon_sentences_text_ar_check CHECK (((char_length(text_ar) >= 8) AND (char_length(text_ar) <= 600))),
  constraint katon_sentences_pkey PRIMARY KEY (id)
);

create table if not exists leaders.katon_topics (
  id uuid default gen_random_uuid() not null,
  key text not null,
  title_ar text not null,
  dimension text,
  layers jsonb default '{}'::jsonb not null,
  source text,
  status text default 'draft'::text not null,
  sort smallint default 0 not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  updated_by text,
  constraint katon_topics_dimension_check CHECK ((dimension = ANY (ARRAY['milestone'::text, 'impact'::text, 'leadership'::text]))),
  constraint katon_topics_key_check CHECK (((char_length(key) >= 2) AND (char_length(key) <= 60))),
  constraint katon_topics_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'archived'::text]))),
  constraint katon_topics_title_ar_check CHECK (((char_length(title_ar) >= 2) AND (char_length(title_ar) <= 160))),
  constraint katon_topics_pkey PRIMARY KEY (id),
  constraint katon_topics_key_key UNIQUE (key)
);

create table if not exists leaders.lab_attempts (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  item_id uuid not null,
  current smallint default 0 not null,
  path smallint[] default '{}'::smallint[] not null,
  answers jsonb default '{}'::jsonb not null,
  results jsonb default '{}'::jsonb not null,
  pct smallint,
  started_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  finished_at timestamp with time zone,
  content_release text,
  draft jsonb default '{}'::jsonb not null,
  hints jsonb default '{}'::jsonb not null,
  checks jsonb default '{}'::jsonb not null,
  level text,
  constraint lab_attempts_pct_check CHECK (((pct IS NULL) OR ((pct >= 0) AND (pct <= 100)))),
  constraint lab_attempts_pkey PRIMARY KEY (id)
);

create table if not exists leaders.lab_grants (
  id uuid default gen_random_uuid() not null,
  organization_id uuid,
  participant_id uuid,
  item_id uuid,
  expires_at timestamp with time zone,
  created_by text,
  created_at timestamp with time zone default now() not null,
  constraint lab_grants_check CHECK (((organization_id IS NULL) <> (participant_id IS NULL))),
  constraint lab_grants_pkey PRIMARY KEY (id)
);

create table if not exists leaders.lab_items (
  id uuid default gen_random_uuid() not null,
  key text not null,
  kind text not null,
  dimension text not null,
  chapter_key text,
  sort smallint default 1 not null,
  min_level text default 'beginner'::text not null,
  minutes smallint default 10 not null,
  points smallint default 30 not null,
  title_ar text not null,
  summary_ar text,
  spec jsonb not null,
  active boolean default true not null,
  audience text default 'granted'::text not null,
  updated_at timestamp with time zone default now() not null,
  constraint lab_items_audience_check CHECK ((audience = ANY (ARRAY['granted'::text, 'all'::text]))),
  constraint lab_items_key_check CHECK ((key ~ '^[a-z0-9-]{2,60}$'::text)),
  constraint lab_items_kind_check CHECK ((kind = ANY (ARRAY['tool'::text, 'scenario'::text]))),
  constraint lab_items_minutes_check CHECK (((minutes >= 1) AND (minutes <= 120))),
  constraint lab_items_points_check CHECK (((points >= 0) AND (points <= 500))),
  constraint lab_items_summary_ar_check CHECK ((char_length(summary_ar) <= 1000)),
  constraint lab_items_title_ar_check CHECK ((char_length(title_ar) <= 200)),
  constraint lab_items_pkey PRIMARY KEY (id),
  constraint lab_items_key_key UNIQUE (key)
);

create table if not exists leaders.learning_models (
  id uuid default gen_random_uuid() not null,
  dimension text not null,
  key text not null,
  sort smallint default 1 not null,
  title_ar text not null,
  icon text,
  summary_ar text,
  when_ar text,
  steps_ar text,
  source_ar text,
  min_level text default 'beginner'::text not null,
  points smallint default 30 not null,
  fields jsonb default '[]'::jsonb not null,
  active boolean default true not null,
  updated_at timestamp with time zone default now() not null,
  capstone_sort smallint,
  scopes text[] default '{}'::text[] not null,
  updated_by text,
  constraint learning_models_key_check CHECK ((key ~ '^[a-z0-9-]{2,60}$'::text)),
  constraint learning_models_points_check CHECK (((points >= 0) AND (points <= 500))),
  constraint learning_models_pkey PRIMARY KEY (id),
  constraint learning_models_key_key UNIQUE (key)
);

create table if not exists leaders.level_proofs (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  dimension text not null,
  assessment_id uuid,
  exam_level text not null,
  sampled boolean default false not null,
  status text default 'open'::text not null,
  variant text default 'own'::text not null,
  answer text,
  submitted_at timestamp with time zone,
  read_level text,
  read_note text,
  read_by text,
  read_at timestamp with time zone,
  offer_level text,
  talk_reason text,
  talk_level text,
  talk_note text,
  talk_by text,
  talk_at timestamp with time zone,
  final_level text,
  decided_by text,
  decided_at timestamp with time zone,
  objection text,
  objected_at timestamp with time zone,
  objection_note text,
  objection_by text,
  objection_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint level_proofs_answer_check CHECK (((answer IS NULL) OR (char_length(answer) <= 2000))),
  constraint level_proofs_decided_by_check CHECK (((decided_by IS NULL) OR (char_length(decided_by) <= 254))),
  constraint level_proofs_objection_by_check CHECK (((objection_by IS NULL) OR (char_length(objection_by) <= 254))),
  constraint level_proofs_objection_check CHECK (((objection IS NULL) OR (char_length(objection) <= 1000))),
  constraint level_proofs_objection_note_check CHECK (((objection_note IS NULL) OR (char_length(objection_note) <= 1000))),
  constraint level_proofs_read_by_check CHECK (((read_by IS NULL) OR (char_length(read_by) <= 254))),
  constraint level_proofs_read_note_check CHECK (((read_note IS NULL) OR (char_length(read_note) <= 1000))),
  constraint level_proofs_status_check CHECK ((status = ANY (ARRAY['open'::text, 'submitted'::text, 'offer'::text, 'talk'::text, 'confirmed'::text]))),
  constraint level_proofs_talk_by_check CHECK (((talk_by IS NULL) OR (char_length(talk_by) <= 254))),
  constraint level_proofs_talk_note_check CHECK (((talk_note IS NULL) OR (char_length(talk_note) <= 1000))),
  constraint level_proofs_talk_reason_check CHECK (((talk_reason IS NULL) OR (talk_reason = ANY (ARRAY['advanced'::text, 'below'::text, 'sample'::text, 'no_proof'::text])))),
  constraint level_proofs_variant_check CHECK ((variant = ANY (ARRAY['own'::text, 'case'::text]))),
  constraint level_proofs_pkey PRIMARY KEY (id),
  constraint level_proofs_participant_id_dimension_key UNIQUE (participant_id, dimension)
);

create table if not exists leaders.levels (
  key text not null,
  title_ar text not null,
  title_en text not null,
  sort smallint not null,
  constraint levels_key_check CHECK ((key = ANY (ARRAY['beginner'::text, 'intermediate'::text, 'advanced'::text]))),
  constraint levels_pkey PRIMARY KEY (key)
);

create table if not exists leaders.mail_events (
  id bigint default nextval('leaders.mail_events_id_seq'::regclass) not null,
  created_at timestamp with time zone default now() not null,
  kind text not null,
  source text not null,
  status text not null,
  resend_id text,
  to_domain text,
  ref text,
  to_hash text,
  subject text,
  mail_type text,
  delivery text,
  delivery_at timestamp with time zone,
  delivery_cleared_at timestamp with time zone,
  constraint mail_events_delivery_len CHECK ((char_length(delivery) <= 30)),
  constraint mail_events_kind_check CHECK ((kind = ANY (ARRAY['code'::text, 'alert'::text, 'notify'::text, 'bulk'::text, 'contact'::text]))),
  constraint mail_events_mail_type_len CHECK ((char_length(mail_type) <= 40)),
  constraint mail_events_ref_check CHECK ((char_length(ref) <= 100)),
  constraint mail_events_resend_id_check CHECK ((char_length(resend_id) <= 100)),
  constraint mail_events_source_check CHECK ((char_length(source) <= 40)),
  constraint mail_events_status_check CHECK ((status = ANY (ARRAY['sent'::text, 'failed'::text, 'blocked'::text]))),
  constraint mail_events_subject_check CHECK ((char_length(subject) <= 300)),
  constraint mail_events_to_domain_check CHECK ((char_length(to_domain) <= 255)),
  constraint mail_events_to_hash_check CHECK ((char_length(to_hash) <= 64)),
  constraint mail_events_pkey PRIMARY KEY (id)
);

create table if not exists leaders.mail_queue (
  id uuid default gen_random_uuid() not null,
  created_at timestamp with time zone default now() not null,
  kind text default 'bulk'::text not null,
  to_email text not null,
  subject text not null,
  html text not null,
  ref text,
  attempts integer default 0 not null,
  last_error text,
  sent_at timestamp with time zone,
  gave_up_at timestamp with time zone,
  reason text,
  cancelled_by text,
  expires_at timestamp with time zone,
  attachments jsonb,
  headers jsonb,
  mail_type text,
  constraint mail_queue_attachments_check CHECK (((attachments IS NULL) OR (jsonb_typeof(attachments) = 'array'::text))),
  constraint mail_queue_cancelled_by_check CHECK ((char_length(cancelled_by) <= 254)),
  constraint mail_queue_kind_check CHECK ((kind = ANY (ARRAY['bulk'::text, 'notify'::text]))),
  constraint mail_queue_mail_type_len CHECK ((char_length(mail_type) <= 40)),
  constraint mail_queue_reason_check CHECK ((char_length(reason) <= 40)),
  constraint mail_queue_ref_check CHECK ((char_length(ref) <= 100)),
  constraint mail_queue_subject_check CHECK ((char_length(subject) <= 300)),
  constraint mail_queue_to_email_check CHECK ((char_length(to_email) <= 254)),
  constraint mail_queue_pkey PRIMARY KEY (id)
);

create table if not exists leaders.model_submissions (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  model_id uuid not null,
  answers jsonb default '{}'::jsonb not null,
  status text default 'draft'::text not null,
  rating smallint,
  feedback_ar text,
  bonus smallint default 0 not null,
  submitted_at timestamp with time zone,
  reviewed_at timestamp with time zone,
  reviewed_by text,
  updated_at timestamp with time zone default now() not null,
  digested_at timestamp with time zone,
  return_counts boolean,
  review_owner text,
  previous_answers jsonb,
  previous_at timestamp with time zone,
  constraint model_submissions_bonus_check CHECK (((bonus >= 0) AND (bonus <= 100))),
  constraint model_submissions_previous_answers_object CHECK (((previous_answers IS NULL) OR (jsonb_typeof(previous_answers) = 'object'::text))),
  constraint model_submissions_rating_check CHECK (((rating IS NULL) OR ((rating >= 1) AND (rating <= 4)))),
  constraint model_submissions_review_owner_chk CHECK (((review_owner IS NULL) OR (review_owner = 'team'::text))),
  constraint model_submissions_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'submitted'::text, 'reviewed'::text, 'returned'::text]))),
  constraint model_submissions_pkey PRIMARY KEY (id),
  constraint model_submissions_participant_id_model_id_key UNIQUE (participant_id, model_id)
);

create table if not exists leaders.nudges (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  sender text not null,
  sender_label text,
  sender_ref text,
  stage_key text not null,
  stage_title text,
  step text,
  channels text[] default ARRAY['email'::text] not null,
  subject text,
  body text not null,
  snapshot jsonb default '{}'::jsonb not null,
  created_at timestamp with time zone default now() not null,
  seen_at timestamp with time zone,
  constraint nudges_body_check CHECK (((char_length(body) >= 3) AND (char_length(body) <= 2000))),
  constraint nudges_sender_check CHECK ((sender = ANY (ARRAY['admin'::text, 'mentor'::text, 'assistant'::text, 'coordinator'::text, 'auto'::text, 'expert'::text]))),
  constraint nudges_pkey PRIMARY KEY (id)
);

create table if not exists leaders.ops_status (
  channel text not null,
  ok_at timestamp with time zone,
  error_at timestamp with time zone,
  error text,
  updated_at timestamp with time zone default now() not null,
  constraint ops_status_channel_check CHECK ((channel = 'slack'::text)),
  constraint ops_status_error_check CHECK ((char_length(error) <= 80)),
  constraint ops_status_pkey PRIMARY KEY (channel)
);

create table if not exists leaders.org_coordinators (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  email text not null,
  full_name text,
  phone text,
  status text default 'invited'::text not null,
  permissions jsonb default '{"export": true, "scores": false, "contact": false}'::jsonb not null,
  weekly_report boolean default true not null,
  invited_at timestamp with time zone,
  last_login_at timestamp with time zone,
  last_report_at timestamp with time zone,
  created_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  template text default 'program'::text not null,
  expires_at timestamp with time zone,
  constraint org_coordinators_email_check CHECK (((email = lower(email)) AND (char_length(email) <= 254))),
  constraint org_coordinators_full_name_check CHECK (((full_name IS NULL) OR (char_length(full_name) <= 120))),
  constraint org_coordinators_phone_check CHECK (((phone IS NULL) OR (char_length(phone) <= 30))),
  constraint org_coordinators_status_check CHECK ((status = ANY (ARRAY['invited'::text, 'active'::text, 'suspended'::text]))),
  constraint org_coordinators_template_check CHECK ((template = ANY (ARRAY['executive'::text, 'program'::text, 'hr'::text, 'custom'::text]))),
  constraint org_coordinators_pkey PRIMARY KEY (id)
);

create table if not exists leaders.organizations (
  id uuid default gen_random_uuid() not null,
  name text not null,
  sector text,
  contact_name text,
  contact_email text,
  contact_phone text,
  status text default 'active'::text not null,
  notes text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  seats integer,
  invite_code text,
  color text,
  short_name text,
  domains text[] default '{}'::text[] not null,
  name_en text,
  logo text,
  cert_cobrand boolean default true not null,
  cert jsonb default '{}'::jsonb not null,
  delivery_default text,
  has_logo boolean generated always as ((logo IS NOT NULL)) stored,
  contract_cents integer,
  show_value boolean default true not null,
  contract_starts date,
  contract_ends date,
  companion_allowed boolean default true not null,
  coord_nudges boolean default true not null,
  default_advisor_expert_id uuid,
  constraint organizations_cert_check CHECK (((jsonb_typeof(cert) = 'object'::text) AND (pg_column_size(cert) <= 320000))),
  constraint organizations_color_check CHECK (((color IS NULL) OR (color ~ '^#[0-9A-Fa-f]{6}$'::text))),
  constraint organizations_contract_cents_check CHECK (((contract_cents IS NULL) OR (contract_cents >= 0))),
  constraint organizations_delivery_default_check CHECK (((delivery_default IS NULL) OR (delivery_default = ANY (ARRAY['in_person'::text, 'online'::text])))),
  constraint organizations_logo_check CHECK (((logo IS NULL) OR ((logo ~~ 'data:image/png;base64,%'::text) AND (char_length(logo) <= 600000)))),
  constraint organizations_name_check CHECK ((char_length(name) <= 200)),
  constraint organizations_name_en_check CHECK (((name_en IS NULL) OR (char_length(name_en) <= 200))),
  constraint organizations_seats_check CHECK (((seats IS NULL) OR ((seats >= 0) AND (seats <= 100000)))),
  constraint organizations_short_name_check CHECK (((short_name IS NULL) OR (char_length(short_name) <= 40))),
  constraint organizations_status_check CHECK ((status = ANY (ARRAY['active'::text, 'inactive'::text]))),
  constraint organizations_pkey PRIMARY KEY (id)
);

create table if not exists leaders.panel_assignments (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  version_id uuid not null,
  cohort_id uuid,
  expert_id uuid,
  status text default 'assigned'::text not null,
  release_reason text,
  due_date timestamp with time zone not null,
  assessment_id uuid,
  opened_at timestamp with time zone,
  no_conflict_at timestamp with time zone,
  settings_snapshot jsonb not null,
  rubric_fingerprint text,
  assigned_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint panel_assignments_release_reason_check CHECK (((release_reason IS NULL) OR (release_reason = ANY (ARRAY['cannot'::text, 'conflict'::text, 'admin'::text, 'expired'::text, 'panel_off'::text, 'removed'::text])))),
  constraint panel_assignments_settings_snapshot_check CHECK ((jsonb_typeof(settings_snapshot) = 'object'::text)),
  constraint panel_assignments_status_check CHECK ((status = ANY (ARRAY['assigned'::text, 'submitted'::text, 'released'::text]))),
  constraint panel_assignments_pkey PRIMARY KEY (id)
);

create table if not exists leaders.panel_members (
  cohort_id uuid not null,
  expert_id uuid not null,
  status text not null,
  brief_ack_at timestamp with time zone,
  decided_by text,
  decided_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint panel_members_status_check CHECK ((status = ANY (ARRAY['invited'::text, 'volunteered'::text, 'accepted'::text, 'declined'::text]))),
  constraint panel_members_pkey PRIMARY KEY (cohort_id, expert_id)
);

create table if not exists leaders.participant_calendar_links (
  participant_id uuid not null,
  version integer default 1 not null,
  active boolean default true not null,
  last_read_at timestamp with time zone,
  updated_at timestamp with time zone default now() not null,
  constraint participant_calendar_links_version_check CHECK ((version > 0)),
  constraint participant_calendar_links_pkey PRIMARY KEY (participant_id)
);

create table if not exists leaders.participant_due_extensions (
  participant_id uuid not null,
  program_id uuid not null,
  stage_key text not null,
  requirement_code text default ''::text not null,
  due_until date not null,
  note text not null,
  by_email text,
  created_at timestamp with time zone default now() not null,
  constraint participant_due_extensions_note_check CHECK (((char_length(btrim(note)) >= 10) AND (char_length(btrim(note)) <= 1000))),
  constraint participant_due_extensions_pkey PRIMARY KEY (participant_id, program_id, stage_key, requirement_code)
);

create table if not exists leaders.participant_emails (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  email text not null,
  is_primary boolean default false not null,
  verified_at timestamp with time zone,
  source text default 'admin_link'::text not null,
  created_at timestamp with time zone default now() not null,
  constraint participant_emails_alternate_only CHECK ((NOT is_primary)),
  constraint participant_emails_email_check CHECK (((char_length(email) <= 254) AND (email = lower(btrim(email))) AND (POSITION(('@'::text) IN (email)) > 1))),
  constraint participant_emails_source_check CHECK ((source = ANY (ARRAY['merge'::text, 'admin_link'::text, 'migration'::text]))),
  constraint participant_emails_pkey PRIMARY KEY (id)
);

create table if not exists leaders.participant_followups (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  author text not null,
  body text not null,
  due_on date not null,
  created_at timestamp with time zone default now() not null,
  constraint participant_followups_author_check CHECK (((author = lower(author)) AND ((char_length(author) >= 3) AND (char_length(author) <= 254)))),
  constraint participant_followups_body_check CHECK (((char_length(btrim(body)) >= 3) AND (char_length(btrim(body)) <= 200))),
  constraint participant_followups_pkey PRIMARY KEY (id)
);

create table if not exists leaders.participant_mail_prefs (
  participant_id uuid,
  muted text[] default '{}'::text[] not null,
  updated_at timestamp with time zone default now() not null,
  id uuid default gen_random_uuid() not null,
  expert_id uuid,
  coordinator_id uuid,
  delivery jsonb,
  constraint participant_mail_prefs_one_owner CHECK ((num_nonnulls(participant_id, expert_id, coordinator_id) = 1)),
  constraint participant_mail_prefs_pkey PRIMARY KEY (id)
);

create table if not exists leaders.participant_merge_rows (
  id bigint generated always as identity not null,
  merge_id uuid not null,
  kind text not null,
  tbl text not null,
  col text not null,
  ref jsonb not null,
  constraint participant_merge_rows_kind_check CHECK ((kind = ANY (ARRAY['set'::text, 'deleted'::text, 'inserted'::text]))),
  constraint participant_merge_rows_pkey PRIMARY KEY (id)
);

create table if not exists leaders.participant_merges (
  id uuid default gen_random_uuid() not null,
  kept_id uuid not null,
  merged_id uuid not null,
  actor text not null,
  restored_at timestamp with time zone,
  created_at timestamp with time zone default clock_timestamp() not null,
  constraint participant_merges_pkey PRIMARY KEY (id)
);

create table if not exists leaders.participant_milestones (
  participant_id uuid not null,
  milestone_id uuid not null,
  done_at timestamp with time zone,
  due_override date,
  note text,
  by_email text,
  updated_at timestamp with time zone default now() not null,
  scores jsonb default '{}'::jsonb not null,
  constraint participant_milestones_note_check CHECK ((char_length(note) <= 1000)),
  constraint participant_milestones_pkey PRIMARY KEY (participant_id, milestone_id)
);

create table if not exists leaders.participant_new_items (
  participant_id uuid not null,
  kind text not null,
  key text not null,
  track_key text,
  created_at timestamp with time zone default now() not null,
  seen_at timestamp with time zone,
  constraint participant_new_items_key_check CHECK (((char_length(key) >= 1) AND (char_length(key) <= 200))),
  constraint participant_new_items_kind_check CHECK ((kind = ANY (ARRAY['handbook'::text, 'chapter'::text, 'field'::text]))),
  constraint participant_new_items_track_key_check CHECK (((track_key IS NULL) OR (track_key ~ '^M[1-3]I[1-3]L[1-3]$'::text))),
  constraint participant_new_items_pkey PRIMARY KEY (participant_id, kind, key)
);

create table if not exists leaders.participant_notifications (
  id uuid default gen_random_uuid() not null,
  participant_id uuid,
  category text not null,
  title text not null,
  excerpt text,
  ref text,
  emailed boolean default true not null,
  read_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  expert_id uuid,
  coordinator_id uuid,
  about_participant_id uuid,
  action_until timestamp with time zone,
  resolved_at timestamp with time zone,
  mail_held_at timestamp with time zone,
  mail_done_at timestamp with time zone,
  constraint participant_notifications_one_owner CHECK ((num_nonnulls(participant_id, expert_id, coordinator_id) = 1)),
  constraint participant_notifications_pkey PRIMARY KEY (id)
);

create table if not exists leaders.participant_observations (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  kind text default 'note'::text not null,
  source text not null,
  code text,
  ref text,
  title text,
  body text not null,
  visible boolean default false not null,
  author text,
  created_at timestamp with time zone default now() not null,
  acknowledged_at timestamp with time zone,
  edited_at timestamp with time zone,
  constraint participant_observations_body_check CHECK (((char_length(body) >= 3) AND (char_length(body) <= 2000))),
  constraint participant_observations_kind_check CHECK ((kind = ANY (ARRAY['note'::text, 'warning'::text, 'commendation'::text]))),
  constraint participant_observations_source_check CHECK ((source = ANY (ARRAY['admin'::text, 'advisor'::text, 'system'::text]))),
  constraint participant_observations_pkey PRIMARY KEY (id)
);

create table if not exists leaders.participant_requirements (
  participant_id uuid not null,
  requirement_id uuid not null,
  status text default 'pending'::text not null,
  evidence_path text,
  note text,
  completed_at timestamp with time zone,
  reviewed_by text,
  reviewed_at timestamp with time zone,
  answers jsonb,
  submitted_at timestamp with time zone,
  constraint participant_requirements_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'submitted'::text, 'done'::text, 'returned'::text]))),
  constraint participant_requirements_pkey PRIMARY KEY (participant_id, requirement_id)
);

create table if not exists leaders.participant_stage_overrides (
  participant_id uuid not null,
  program_id uuid not null,
  stage_key text not null,
  action text not null,
  note text,
  by_email text,
  created_at timestamp with time zone default now() not null,
  constraint participant_stage_overrides_action_check CHECK ((action = ANY (ARRAY['open'::text, 'complete'::text, 'skip'::text, 'include'::text, 'exclude'::text]))),
  constraint participant_stage_overrides_note_check CHECK ((char_length(note) <= 1000)),
  constraint participant_stage_overrides_pkey PRIMARY KEY (participant_id, program_id, stage_key)
);

create table if not exists leaders.participant_track_history (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  from_track text,
  to_track text not null,
  profile_key text,
  line text,
  added jsonb default '{}'::jsonb not null,
  decided_by text,
  created_at timestamp with time zone default now() not null,
  constraint participant_track_history_from_track_check CHECK (((from_track IS NULL) OR (from_track ~ '^M[1-3]I[1-3]L[1-3]$'::text))),
  constraint participant_track_history_to_track_check CHECK ((to_track ~ '^M[1-3]I[1-3]L[1-3]$'::text)),
  constraint participant_track_history_pkey PRIMARY KEY (id)
);

create table if not exists leaders.participants (
  id uuid default gen_random_uuid() not null,
  email text not null,
  full_name text not null,
  phone text,
  job_title text,
  organization_id uuid,
  organization_name text,
  status text default 'registered'::text not null,
  email_verified_at timestamp with time zone,
  passkey_prompted_at timestamp with time zone,
  passkey_dismissed_at timestamp with time zone,
  last_login_at timestamp with time zone,
  person_id uuid,
  contact_request_id text,
  source text default 'self'::text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  sector text,
  years_experience smallint,
  bio text,
  cv_path text,
  linkedin_url text,
  profile_completed_at timestamp with time zone,
  org_via text,
  campaign text,
  referrer_host text,
  reminded_at timestamp with time zone,
  name_en text,
  name_locked_at timestamp with time zone,
  work_scope text,
  is_demo boolean default false not null,
  consented_at timestamp with time zone,
  consent_version text,
  org_share_consented_at timestamp with time zone,
  name_confirmed_at timestamp with time zone,
  is_test boolean default false not null,
  demo_cohort_id uuid,
  no_manager text,
  no_manager_at timestamp with time zone,
  employer_name text,
  country text,
  merged_into uuid,
  constraint participants_bio_check CHECK ((char_length(bio) <= 2000)),
  constraint participants_campaign_check CHECK (((campaign IS NULL) OR (campaign ~ '^[a-z0-9_-]{1,40}$'::text))),
  constraint participants_country_iso2 CHECK (((country IS NULL) OR (country ~ '^[A-Z]{2}$'::text))),
  constraint participants_demo_cohort_is_demo CHECK (((demo_cohort_id IS NULL) OR is_demo)),
  constraint participants_demo_identity CHECK (((NOT is_demo) OR (lower(email) = (('demo'::text || COALESCE(('-'::text || (demo_cohort_id)::text), ''::text)) || '@demo.milestone-impact.org'::text)))),
  constraint participants_demo_no_org CHECK ((NOT (is_demo AND (organization_id IS NOT NULL)))),
  constraint participants_email_check CHECK ((char_length(email) <= 254)),
  constraint participants_email_normalized CHECK ((email = lower(btrim(email)))),
  constraint participants_employer_name_len CHECK (((employer_name IS NULL) OR (char_length(employer_name) <= 200))),
  constraint participants_full_name_check CHECK ((char_length(full_name) <= 120)),
  constraint participants_job_title_check CHECK ((char_length(job_title) <= 120)),
  constraint participants_linkedin_url_check CHECK ((char_length(linkedin_url) <= 300)),
  constraint participants_name_en_check CHECK (((name_en IS NULL) OR (char_length(name_en) <= 120))),
  constraint participants_no_manager_check CHECK (((no_manager IS NULL) OR (no_manager = ANY (ARRAY['senior'::text, 'self'::text])))),
  constraint participants_org_via_check CHECK (((org_via IS NULL) OR (org_via = ANY (ARRAY['link'::text, 'domain'::text, 'admin'::text])))),
  constraint participants_organization_name_check CHECK ((char_length(organization_name) <= 200)),
  constraint participants_phone_check CHECK ((char_length(phone) <= 20)),
  constraint participants_referrer_host_check CHECK (((referrer_host IS NULL) OR (char_length(referrer_host) <= 120))),
  constraint participants_sector_check CHECK ((char_length(sector) <= 120)),
  constraint participants_source_check CHECK ((source = ANY (ARRAY['self'::text, 'admin'::text, 'import'::text, 'contact'::text, 'invite'::text]))),
  constraint participants_status_check CHECK ((status = ANY (ARRAY['registered'::text, 'profiled'::text, 'assessing'::text, 'pending_approval'::text, 'placed'::text, 'enrolled'::text, 'completed'::text, 'withdrawn'::text, 'suspended'::text]))),
  constraint participants_work_scope_check CHECK (((work_scope IS NULL) OR (work_scope = ANY (ARRAY['project'::text, 'program'::text, 'portfolio'::text])))),
  constraint participants_years_experience_check CHECK (((years_experience >= 0) AND (years_experience <= 60))),
  constraint participants_pkey PRIMARY KEY (id)
);

create table if not exists leaders.passkeys (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  credential_id text not null,
  public_key bytea not null,
  sign_count bigint default 0 not null,
  transports text[],
  aaguid text,
  backed_up boolean default false not null,
  device_label text,
  created_at timestamp with time zone default now() not null,
  last_used_at timestamp with time zone,
  constraint passkeys_device_label_check CHECK ((char_length(device_label) <= 80)),
  constraint passkeys_pkey PRIMARY KEY (id),
  constraint passkeys_credential_id_key UNIQUE (credential_id)
);

create table if not exists leaders.payment_events (
  id uuid default gen_random_uuid() not null,
  event_id text,
  type text not null,
  payload jsonb not null,
  received_at timestamp with time zone default now() not null,
  processed_at timestamp with time zone,
  error text,
  payment_id uuid,
  constraint payment_events_pkey PRIMARY KEY (id),
  constraint payment_events_event_id_key UNIQUE (event_id)
);

create table if not exists leaders.payment_settings (
  id boolean default true not null,
  enabled boolean default false not null,
  currency text default 'USD'::text not null,
  assessment_product text,
  assessment_cents integer default 100 not null,
  program_product text,
  program_cents integer default 9900 not null,
  updated_by text,
  updated_at timestamp with time zone default now() not null,
  notify jsonb default '{}'::jsonb not null,
  creem_check jsonb,
  eco_discount_pct integer default 20 not null,
  constraint payment_settings_assessment_cents_check CHECK ((assessment_cents >= 0)),
  constraint payment_settings_eco_discount_pct_check CHECK (((eco_discount_pct >= 0) AND (eco_discount_pct <= 90))),
  constraint payment_settings_id_check CHECK (id),
  constraint payment_settings_program_cents_check CHECK ((program_cents >= 0)),
  constraint payment_settings_pkey PRIMARY KEY (id)
);

create table if not exists leaders.payments (
  id uuid default gen_random_uuid() not null,
  participant_id uuid,
  email text not null,
  item text not null,
  product_id text not null,
  checkout_id text,
  order_id text,
  customer_id text,
  amount_cents integer,
  currency text,
  status text default 'pending'::text not null,
  mode text default 'live'::text not null,
  created_at timestamp with time zone default now() not null,
  paid_at timestamp with time zone,
  refunded_at timestamp with time zone,
  note text,
  subtotal_cents integer,
  tax_cents integer,
  country text,
  customer_name text,
  transaction_id text,
  refund_cents integer,
  refund_reason text,
  admin_note text,
  receipt_sent_at timestamp with time zone,
  reminded_at timestamp with time zone,
  constraint payments_item_check CHECK ((item = ANY (ARRAY['assessment'::text, 'program'::text]))),
  constraint payments_mode_check CHECK ((mode = ANY (ARRAY['test'::text, 'live'::text]))),
  constraint payments_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'paid'::text, 'refunded'::text, 'failed'::text, 'expired'::text]))),
  constraint payments_pkey PRIMARY KEY (id),
  constraint payments_checkout_id_key UNIQUE (checkout_id)
);

create table if not exists leaders.peer_answers (
  id uuid default gen_random_uuid() not null,
  request_id uuid not null,
  author_id uuid,
  expert_id uuid,
  text text not null,
  status text default 'pending'::text not null,
  expert_note text,
  confirmed_by text,
  confirmed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint peer_answers_check CHECK (((author_id IS NOT NULL) OR (expert_id IS NOT NULL))),
  constraint peer_answers_expert_note_check CHECK ((char_length(expert_note) <= 1000)),
  constraint peer_answers_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'confirmed'::text, 'corrected'::text, 'hidden'::text]))),
  constraint peer_answers_text_check CHECK (((char_length(text) >= 10) AND (char_length(text) <= 2000))),
  constraint peer_answers_pkey PRIMARY KEY (id)
);

create table if not exists leaders.peer_requests (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  cohort_id uuid not null,
  source text default 'free'::text not null,
  ref_id uuid,
  text text not null,
  target_team text,
  status text default 'open'::text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  closed_at timestamp with time zone,
  closed_by text,
  constraint peer_requests_source_check CHECK ((source = ANY (ARRAY['sentence'::text, 'milestone'::text, 'capstone'::text, 'free'::text]))),
  constraint peer_requests_status_check CHECK ((status = ANY (ARRAY['open'::text, 'answered'::text, 'confirmed'::text, 'closed'::text]))),
  constraint peer_requests_target_team_check CHECK ((target_team = ANY (ARRAY['support'::text, 'lead'::text, 'guide'::text, 'eval'::text]))),
  constraint peer_requests_text_check CHECK (((char_length(text) >= 10) AND (char_length(text) <= 2000))),
  constraint peer_requests_pkey PRIMARY KEY (id)
);

create table if not exists leaders.placement_model (
  id smallint default 1 not null,
  w_knowledge numeric(5,2) default 35 not null,
  w_skill numeric(5,2) default 50 not null,
  w_behavior numeric(5,2) default 15 not null,
  min_intermediate numeric(5,2) default 55 not null,
  min_advanced numeric(5,2) default 80 not null,
  floor_intermediate numeric(5,2) default 40 not null,
  floor_advanced numeric(5,2) default 60 not null,
  borderline numeric(5,2) default 8 not null,
  updated_at timestamp with time zone default now() not null,
  rci_reliability numeric(4,2) default 0.75 not null,
  rci_sd numeric(5,2) default 15 not null,
  impact_min_n smallint default 50 not null,
  rater_threshold numeric(5,2) default 15 not null,
  min_behavior_items smallint default 3 not null,
  rci_practice numeric(5,2) default 0 not null,
  constraint placement_model_borderline_check CHECK (((borderline >= (0)::numeric) AND (borderline <= (30)::numeric))),
  constraint placement_model_check CHECK ((min_advanced > min_intermediate)),
  constraint placement_model_check1 CHECK ((((w_knowledge + w_skill) + w_behavior) > (0)::numeric)),
  constraint placement_model_floor_advanced_check CHECK (((floor_advanced >= (0)::numeric) AND (floor_advanced <= (100)::numeric))),
  constraint placement_model_floor_intermediate_check CHECK (((floor_intermediate >= (0)::numeric) AND (floor_intermediate <= (100)::numeric))),
  constraint placement_model_id_check CHECK ((id = 1)),
  constraint placement_model_impact_min_n_check CHECK ((impact_min_n >= 5)),
  constraint placement_model_min_advanced_check CHECK (((min_advanced >= (0)::numeric) AND (min_advanced <= (100)::numeric))),
  constraint placement_model_min_behavior_items_check CHECK (((min_behavior_items >= 0) AND (min_behavior_items <= 10))),
  constraint placement_model_min_intermediate_check CHECK (((min_intermediate >= (0)::numeric) AND (min_intermediate <= (100)::numeric))),
  constraint placement_model_rater_threshold_check CHECK (((rater_threshold >= (0)::numeric) AND (rater_threshold <= (50)::numeric))),
  constraint placement_model_rci_practice_check CHECK (((rci_practice >= (0)::numeric) AND (rci_practice <= (30)::numeric))),
  constraint placement_model_rci_reliability_check CHECK (((rci_reliability > (0)::numeric) AND (rci_reliability < (1)::numeric))),
  constraint placement_model_rci_sd_check CHECK ((rci_sd > (0)::numeric)),
  constraint placement_model_w_behavior_check CHECK ((w_behavior >= (0)::numeric)),
  constraint placement_model_w_knowledge_check CHECK ((w_knowledge >= (0)::numeric)),
  constraint placement_model_w_skill_check CHECK ((w_skill >= (0)::numeric)),
  constraint placement_model_pkey PRIMARY KEY (id)
);

create table if not exists leaders.placements (
  participant_id uuid not null,
  dimension text not null,
  level text not null,
  source text not null,
  assessment_id uuid,
  decided_by text,
  decided_at timestamp with time zone default now() not null,
  approved_at timestamp with time zone,
  approved_by text,
  admin_note text,
  constraint placements_source_check CHECK ((source = ANY (ARRAY['assessment'::text, 'admin'::text, 'provisional'::text]))),
  constraint placements_pkey PRIMARY KEY (participant_id, dimension)
);

create table if not exists leaders.points_ledger (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  source text not null,
  ref_id uuid,
  points smallint not null,
  note text,
  created_at timestamp with time zone default now() not null,
  constraint points_ledger_source_check CHECK ((source = ANY (ARRAY['chapter'::text, 'model'::text, 'review'::text, 'bonus'::text, 'lab'::text, 'lab_bonus'::text, 'capstone'::text, 'tracking'::text, 'commitment'::text, 'commitment_review'::text]))),
  constraint points_ledger_pkey PRIMARY KEY (id),
  constraint points_ledger_participant_id_source_ref_id_key UNIQUE (participant_id, source, ref_id)
);

create table if not exists leaders.program_milestones (
  id uuid default gen_random_uuid() not null,
  program_id uuid not null,
  stage_key text,
  title_ar text not null,
  description_ar text,
  anchor text default 'stage_end'::text not null,
  offset_days smallint default 0 not null,
  fixed_date date,
  complete text default 'stage'::text not null,
  weight smallint,
  active boolean default true not null,
  sort smallint default 0 not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint program_milestones_anchor_check CHECK ((anchor = ANY (ARRAY['stage_end'::text, 'stage_start'::text, 'cohort_start'::text, 'cohort_end'::text, 'date'::text]))),
  constraint program_milestones_complete_check CHECK ((complete = ANY (ARRAY['stage'::text, 'manual'::text]))),
  constraint program_milestones_description_ar_check CHECK ((char_length(description_ar) <= 1000)),
  constraint program_milestones_offset_days_check CHECK (((offset_days >= '-365'::integer) AND (offset_days <= 365))),
  constraint program_milestones_title_ar_check CHECK (((char_length(title_ar) >= 1) AND (char_length(title_ar) <= 160))),
  constraint program_milestones_weight_check CHECK (((weight >= 0) AND (weight <= 100))),
  constraint program_milestones_pkey PRIMARY KEY (id)
);

create table if not exists leaders.program_versions (
  id uuid default gen_random_uuid() not null,
  program_id uuid not null,
  number integer not null,
  label text not null,
  data jsonb not null,
  created_by text,
  created_at timestamp with time zone default now() not null,
  constraint program_versions_label_check CHECK (((char_length(label) >= 1) AND (char_length(label) <= 160))),
  constraint program_versions_number_check CHECK ((number > 0)),
  constraint program_versions_pkey PRIMARY KEY (id),
  constraint program_versions_program_id_number_key UNIQUE (program_id, number)
);

create table if not exists leaders.programs (
  id uuid default gen_random_uuid() not null,
  name text not null,
  description_ar text,
  is_default boolean default false not null,
  archived_at timestamp with time zone,
  created_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  cert jsonb default '{}'::jsonb not null,
  final_eval jsonb default '{}'::jsonb not null,
  katon_points jsonb default '{}'::jsonb not null,
  capstone_settings jsonb default '{}'::jsonb not null,
  constraint programs_capstone_settings_object CHECK ((jsonb_typeof(capstone_settings) = 'object'::text)),
  constraint programs_check CHECK ((NOT (is_default AND (archived_at IS NOT NULL)))),
  constraint programs_description_ar_check CHECK ((char_length(description_ar) <= 2000)),
  constraint programs_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 120))),
  constraint programs_pkey PRIMARY KEY (id)
);

create table if not exists leaders.public_profile_checks (
  id bigint default nextval('leaders.public_profile_checks_id_seq'::regclass) not null,
  ip_hash text,
  found boolean default false not null,
  created_at timestamp with time zone default now() not null,
  constraint public_profile_checks_pkey PRIMARY KEY (id)
);

create table if not exists leaders.public_profiles (
  participant_id uuid not null,
  slug text not null,
  enabled boolean default false not null,
  fields jsonb default '{}'::jsonb not null,
  indexable boolean default false not null,
  enabled_at timestamp with time zone,
  disabled_at timestamp with time zone,
  hidden_at timestamp with time zone,
  hidden_by text,
  hidden_reason text,
  reviewed_at timestamp with time zone,
  reviewed_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint public_profiles_hidden_reason_check CHECK (((hidden_reason IS NULL) OR (char_length(hidden_reason) <= 500))),
  constraint public_profiles_slug_check CHECK ((slug ~ '^[a-z0-9]{16}$'::text)),
  constraint public_profiles_pkey PRIMARY KEY (participant_id),
  constraint public_profiles_slug_key UNIQUE (slug)
);

create table if not exists leaders.questions (
  id uuid default gen_random_uuid() not null,
  instrument_id uuid not null,
  dimension text not null,
  code text not null,
  text_ar text not null,
  help_ar text,
  kind text default 'likert'::text not null,
  options jsonb,
  weight numeric(5,2) default 1 not null,
  sort smallint default 0 not null,
  active boolean default true not null,
  tier text default 'knowledge'::text not null,
  competency_ar text,
  chapter_key text,
  anchor_code text,
  retro boolean default false not null,
  text_rater_ar text,
  form text,
  min_level text,
  updated_at timestamp with time zone,
  updated_by text,
  observable_by text[],
  core boolean default false not null,
  constraint questions_form_check CHECK ((form = ANY (ARRAY['A'::text, 'B'::text]))),
  constraint questions_kind_check CHECK ((kind = ANY (ARRAY['likert'::text, 'choice'::text, 'text'::text]))),
  constraint questions_min_level_check CHECK ((min_level = ANY (ARRAY['beginner'::text, 'intermediate'::text, 'advanced'::text]))),
  constraint questions_observable_by_check CHECK (((observable_by IS NULL) OR (observable_by <@ ARRAY['self'::text, 'manager'::text, 'peer'::text, 'report'::text, 'stakeholder'::text]))),
  constraint questions_tier_check CHECK ((tier = ANY (ARRAY['knowledge'::text, 'skill'::text, 'behavior'::text, 'transfer'::text]))),
  constraint questions_pkey PRIMARY KEY (id),
  constraint questions_instrument_id_code_key UNIQUE (instrument_id, code)
);

create table if not exists leaders.raters (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  instrument_id uuid not null,
  email text not null,
  full_name text,
  relation text default 'manager'::text not null,
  token_hash text not null,
  status text default 'invited'::text not null,
  answers jsonb,
  comment text,
  invited_at timestamp with time zone default now() not null,
  expires_at timestamp with time zone default (now() + '30 days'::interval) not null,
  opened_at timestamp with time zone,
  submitted_at timestamp with time zone,
  phase text default 'post'::text not null,
  verification text,
  verification_flags text[] default '{}'::text[] not null,
  verified_by text,
  verified_at timestamp with time zone,
  open_answers jsonb,
  contact_freq text,
  cycle_id uuid,
  comment_hidden boolean default false not null,
  token_hashes text[] default '{}'::text[] not null,
  superseded_at timestamp with time zone,
  constraint raters_comment_check CHECK (((comment IS NULL) OR (char_length(comment) <= 2000))),
  constraint raters_contact_freq_check CHECK (((contact_freq IS NULL) OR (contact_freq = ANY (ARRAY['weekly'::text, 'monthly'::text, 'less'::text])))),
  constraint raters_cycle_phase_check CHECK (((phase = 'f360'::text) = (cycle_id IS NOT NULL))),
  constraint raters_email_check CHECK (((email = lower(email)) AND (char_length(email) <= 254))),
  constraint raters_full_name_check CHECK (((full_name IS NULL) OR (char_length(full_name) <= 120))),
  constraint raters_open_answers_check CHECK (((open_answers IS NULL) OR ((jsonb_typeof(open_answers) = 'object'::text) AND (char_length((open_answers)::text) <= 2400)))),
  constraint raters_phase_check CHECK ((phase = ANY (ARRAY['pre'::text, 'post'::text, 'f360'::text]))),
  constraint raters_relation_check CHECK ((relation = ANY (ARRAY['manager'::text, 'peer'::text, 'report'::text, 'stakeholder'::text]))),
  constraint raters_status_check CHECK ((status = ANY (ARRAY['nominated'::text, 'awaiting'::text, 'invited'::text, 'submitted'::text, 'revoked'::text]))),
  constraint raters_verification_check CHECK (((verification IS NULL) OR (verification = ANY (ARRAY['org_domain'::text, 'confirmed'::text, 'pending'::text, 'rejected'::text])))),
  constraint raters_verified_by_check CHECK (((verified_by IS NULL) OR (char_length(verified_by) <= 300))),
  constraint raters_pkey PRIMARY KEY (id),
  constraint raters_token_hash_key UNIQUE (token_hash)
);

create table if not exists leaders.reading_progress (
  participant_id uuid not null,
  module_id uuid not null,
  words integer default 0 not null,
  active_seconds integer default 0 not null,
  slices smallint[] default '{}'::smallint[] not null,
  first_at timestamp with time zone default now() not null,
  last_ping_at timestamp with time zone,
  constraint reading_progress_pkey PRIMARY KEY (participant_id, module_id)
);

create table if not exists leaders.reports (
  id uuid default gen_random_uuid() not null,
  participant_id uuid,
  organization_id uuid,
  kind text not null,
  title_ar text not null,
  file_path text,
  issued_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint reports_check CHECK (((participant_id IS NOT NULL) OR (organization_id IS NOT NULL))),
  constraint reports_kind_check CHECK ((kind = ANY (ARRAY['individual'::text, 'institutional'::text]))),
  constraint reports_pkey PRIMARY KEY (id)
);

create table if not exists leaders.schema_migrations (
  name text not null,
  applied_at timestamp with time zone default now() not null,
  constraint schema_migrations_pkey PRIMARY KEY (name)
);

create table if not exists leaders.service_unlocks (
  participant_id uuid not null,
  stage_key text not null,
  program_id uuid,
  via text,
  created_at timestamp with time zone default now() not null,
  constraint service_unlocks_pkey PRIMARY KEY (participant_id, stage_key)
);

create table if not exists leaders.slack_threads (
  day date not null,
  category text not null,
  ts text default ''::text not null,
  created_at timestamp with time zone default now() not null,
  constraint slack_threads_category_check CHECK ((category = ANY (ARRAY['alerts'::text, 'codes'::text, 'mail'::text, 'hello'::text, 'digest'::text]))),
  constraint slack_threads_pkey PRIMARY KEY (day, category)
);

create table if not exists leaders.sponsor_code_uses (
  code_id uuid not null,
  participant_id uuid not null,
  used_at timestamp with time zone default now() not null,
  constraint sponsor_code_uses_pkey PRIMARY KEY (code_id, participant_id)
);

create table if not exists leaders.sponsor_codes (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  code text not null,
  max_uses integer,
  used integer default 0 not null,
  expires_at timestamp with time zone,
  active boolean default true not null,
  note text,
  created_by text,
  created_at timestamp with time zone default now() not null,
  cohort_id uuid,
  constraint sponsor_codes_code_check CHECK ((code ~ '^[a-z0-9-]{4,40}$'::text)),
  constraint sponsor_codes_max_uses_check CHECK (((max_uses IS NULL) OR (max_uses > 0))),
  constraint sponsor_codes_note_check CHECK ((char_length(note) <= 300)),
  constraint sponsor_codes_used_check CHECK ((used >= 0)),
  constraint sponsor_codes_pkey PRIMARY KEY (id)
);

create table if not exists leaders.sponsor_requests (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  typed_name text not null,
  contact_email text,
  status text default 'pending'::text not null,
  organization_id uuid,
  decided_by text,
  decided_at timestamp with time zone,
  reason text,
  created_at timestamp with time zone default now() not null,
  kind text default 'claim'::text not null,
  constraint sponsor_requests_contact_email_check CHECK (((contact_email IS NULL) OR (char_length(contact_email) <= 254))),
  constraint sponsor_requests_kind_check CHECK ((kind = ANY (ARRAY['claim'::text, 'seats'::text, 'contract'::text]))),
  constraint sponsor_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'cancelled'::text]))),
  constraint sponsor_requests_typed_name_check CHECK (((char_length(typed_name) >= 2) AND (char_length(typed_name) <= 200))),
  constraint sponsor_requests_pkey PRIMARY KEY (id)
);

create table if not exists leaders.sprint_pulse (
  participant_id uuid not null,
  program_id uuid not null,
  stage_key text not null,
  useful smallint,
  hours smallint,
  program_version_id uuid,
  updated_at timestamp with time zone default now() not null,
  constraint sprint_pulse_hours_check CHECK (((hours >= 1) AND (hours <= 4))),
  constraint sprint_pulse_useful_check CHECK (((useful >= 1) AND (useful <= 3))),
  constraint sprint_pulse_pkey PRIMARY KEY (participant_id, program_id, stage_key)
);

create table if not exists leaders.stage_requirements (
  id uuid default gen_random_uuid() not null,
  stage_key text not null,
  dimension text,
  level text,
  code text not null,
  sort smallint default 0 not null,
  title_ar text not null,
  help_ar text,
  kind text default 'check'::text not null,
  required boolean default true not null,
  needs_review boolean default false not null,
  active boolean default true not null,
  config jsonb default '{}'::jsonb not null,
  program_id uuid not null,
  updated_at timestamp with time zone,
  updated_by text,
  constraint stage_requirements_check CHECK (((level IS NULL) OR (dimension IS NOT NULL))),
  constraint stage_requirements_kind_check CHECK ((kind = ANY (ARRAY['check'::text, 'upload'::text, 'form'::text, 'meeting'::text, 'reading'::text, 'auto'::text, 'video'::text, 'workshop'::text, 'coaching'::text, 'curriculum'::text, 'model'::text, 'capstone'::text, 'survey'::text, 'lab'::text]))),
  constraint stage_requirements_pkey PRIMARY KEY (id),
  constraint stage_requirements_program_code_key UNIQUE (program_id, code)
);

create table if not exists leaders.sus_responses (
  id uuid default gen_random_uuid() not null,
  role text not null,
  subject_id uuid not null,
  answers smallint[],
  score numeric(5,1),
  comment text,
  snoozed_at timestamp with time zone,
  answered_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint sus_responses_answers_check CHECK (((answers IS NULL) OR ((array_length(answers, 1) = 10) AND (1 <= ALL (answers)) AND (5 >= ALL (answers))))),
  constraint sus_responses_comment_check CHECK (((comment IS NULL) OR (char_length(comment) <= 600))),
  constraint sus_responses_role_check CHECK ((role = ANY (ARRAY['participant'::text, 'expert'::text, 'coordinator'::text]))),
  constraint sus_responses_score_check CHECK (((score IS NULL) OR ((score >= (0)::numeric) AND (score <= (100)::numeric)))),
  constraint sus_responses_pkey PRIMARY KEY (id),
  constraint sus_responses_role_subject_id_key UNIQUE (role, subject_id)
);

create table if not exists leaders.tool_pages (
  tool_id text not null,
  version integer not null,
  meta jsonb not null,
  body text not null,
  checksum text not null,
  published boolean default false not null,
  loaded_at timestamp with time zone default now() not null,
  constraint tool_pages_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 200000))),
  constraint tool_pages_checksum_check CHECK ((checksum ~ '^[0-9a-f]{64}$'::text)),
  constraint tool_pages_meta_check CHECK ((jsonb_typeof(meta) = 'object'::text)),
  constraint tool_pages_tool_id_check CHECK ((tool_id ~ '^[MIL]-T-[a-z][a-z0-9-]*$'::text)),
  constraint tool_pages_version_check CHECK ((version >= 1)),
  constraint tool_pages_pkey PRIMARY KEY (tool_id, version)
);

create table if not exists leaders.track_profiles (
  key text not null,
  priority_dimension text not null,
  level text not null,
  title_ar text not null,
  title_en text,
  summary_ar text not null,
  journey_ar text not null,
  updated_at timestamp with time zone default now() not null,
  constraint track_profiles_key_check CHECK ((key = ((priority_dimension || '-'::text) || level))),
  constraint track_profiles_text_check CHECK (((char_length(summary_ar) <= 1000) AND (char_length(journey_ar) <= 3000))),
  constraint track_profiles_title_ar_check CHECK (((char_length(title_ar) >= 3) AND (char_length(title_ar) <= 120))),
  constraint track_profiles_title_en_check CHECK (((title_en IS NULL) OR (char_length(title_en) <= 200))),
  constraint track_profiles_pkey PRIMARY KEY (key)
);

create table if not exists leaders.tracks (
  key text not null,
  milestone_level text not null,
  impact_level text not null,
  leadership_level text not null,
  sort integer default 0 not null,
  priority_dimension text,
  title_ar text not null,
  summary_ar text,
  focus_ar text,
  journey_ar text,
  updated_at timestamp with time zone default now() not null,
  title_en text,
  profile_key text,
  updated_by text,
  constraint tracks_key_check CHECK ((key ~ '^M[1-3]I[1-3]L[1-3]$'::text)),
  constraint tracks_title_en_check CHECK (((title_en IS NULL) OR (char_length(title_en) <= 200))),
  constraint tracks_pkey PRIMARY KEY (key),
  constraint tracks_milestone_level_impact_level_leadership_level_key UNIQUE (milestone_level, impact_level, leadership_level)
);

create table if not exists leaders.video_progress (
  participant_id uuid not null,
  requirement_id uuid not null,
  duration numeric default 0 not null,
  ranges jsonb default '[]'::jsonb not null,
  watched_seconds numeric default 0 not null,
  last_ping_at timestamp with time zone,
  completed_at timestamp with time zone,
  constraint video_progress_pkey PRIMARY KEY (participant_id, requirement_id)
);

create table if not exists leaders.webauthn_challenges (
  id uuid default gen_random_uuid() not null,
  participant_id uuid,
  challenge text not null,
  purpose text not null,
  expires_at timestamp with time zone not null,
  consumed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint webauthn_challenges_purpose_check CHECK ((purpose = ANY (ARRAY['register'::text, 'authenticate'::text]))),
  constraint webauthn_challenges_pkey PRIMARY KEY (id),
  constraint webauthn_challenges_challenge_key UNIQUE (challenge)
);

create table if not exists leaders.workshop_attendance (
  session_id uuid not null,
  participant_id uuid not null,
  checked_in_at timestamp with time zone default now() not null,
  method text not null,
  recorded_by text,
  ip inet,
  user_agent text,
  note text,
  constraint workshop_attendance_method_check CHECK ((method = ANY (ARRAY['qr'::text, 'manual'::text, 'join'::text, 'hall'::text, 'remote'::text, 'code'::text]))),
  constraint workshop_attendance_note_check CHECK (((note IS NULL) OR (char_length(note) <= 300))),
  constraint workshop_attendance_pkey PRIMARY KEY (session_id, participant_id)
);

create table if not exists leaders.workshop_commitments (
  id uuid default gen_random_uuid() not null,
  participant_id uuid not null,
  session_id uuid not null,
  action text not null,
  due_on date not null,
  created_at timestamp with time zone default now() not null,
  reminded_at timestamp with time zone,
  outcome text,
  learned text,
  reviewed_at timestamp with time zone,
  added_at timestamp with time zone,
  constraint workshop_commitments_action_check CHECK (((char_length(action) >= 1) AND (char_length(action) <= 500))),
  constraint workshop_commitments_learned_check CHECK (((learned IS NULL) OR (char_length(learned) <= 1000))),
  constraint workshop_commitments_outcome_check CHECK (((outcome IS NULL) OR (outcome = ANY (ARRAY['yes'::text, 'partial'::text, 'no'::text])))),
  constraint workshop_commitments_pkey PRIMARY KEY (id),
  constraint workshop_commitments_participant_id_session_id_key UNIQUE (participant_id, session_id)
);

create table if not exists leaders.workshop_scan_receipts (
  id uuid not null,
  session_id uuid not null,
  ip_hash text,
  expires_at timestamp with time zone not null,
  created_at timestamp with time zone default now() not null,
  participant_id uuid,
  consumed_at timestamp with time zone,
  constraint workshop_scan_receipts_consumed_check CHECK (((participant_id IS NULL) = (consumed_at IS NULL))),
  constraint workshop_scan_receipts_ip_hash_check CHECK (((ip_hash IS NULL) OR (char_length(ip_hash) = 64))),
  constraint workshop_scan_receipts_pkey PRIMARY KEY (id)
);

create table if not exists leaders.workshop_sessions (
  id uuid default gen_random_uuid() not null,
  requirement_id uuid not null,
  title_ar text not null,
  location_ar text,
  starts_at timestamp with time zone,
  ends_at timestamp with time zone,
  secret text not null,
  active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  mode text default 'in_person'::text not null,
  join_url text,
  cohort_id uuid,
  invited_at timestamp with time zone,
  reminded_day_at timestamp with time zone,
  reminded_hour_at timestamp with time zone,
  capacity integer,
  expert_id uuid,
  optional boolean default false not null,
  group_id uuid,
  day_key text,
  day_goal_ar text,
  day_moved_from timestamp with time zone,
  constraint workshop_sessions_capacity_check CHECK (((capacity IS NULL) OR ((capacity >= 1) AND (capacity <= 10000)))),
  constraint workshop_sessions_dates_check CHECK ((((starts_at IS NULL) AND (ends_at IS NULL)) OR ((starts_at IS NOT NULL) AND (ends_at IS NOT NULL) AND (ends_at > starts_at)))),
  constraint workshop_sessions_day_goal_check CHECK (((day_goal_ar IS NULL) OR (char_length(day_goal_ar) <= 300))),
  constraint workshop_sessions_day_key_check CHECK (((day_key IS NULL) OR ((char_length(day_key) >= 1) AND (char_length(day_key) <= 40)))),
  constraint workshop_sessions_join_url_check CHECK ((char_length(join_url) <= 500)),
  constraint workshop_sessions_location_ar_check CHECK ((char_length(location_ar) <= 300)),
  constraint workshop_sessions_mode_check CHECK ((mode = ANY (ARRAY['in_person'::text, 'online'::text]))),
  constraint workshop_sessions_title_ar_check CHECK ((char_length(title_ar) <= 200)),
  constraint workshop_sessions_pkey PRIMARY KEY (id)
);

create table if not exists public.admin_audit_log (
  id bigint default nextval('admin_audit_log_id_seq'::regclass) not null,
  user_id uuid,
  user_email text,
  action text not null,
  target_table text,
  target_id text,
  meta jsonb default '{}'::jsonb,
  created_at timestamp with time zone default now() not null,
  constraint admin_audit_log_pkey PRIMARY KEY (id)
);

create table if not exists public.admin_passkeys (
  id uuid default gen_random_uuid() not null,
  admin_id uuid not null,
  credential_id text not null,
  public_key bytea not null,
  sign_count bigint default 0 not null,
  transports text[],
  aaguid text,
  backed_up boolean default false not null,
  device_label text,
  created_at timestamp with time zone default now() not null,
  last_used_at timestamp with time zone,
  constraint admin_passkeys_device_label_check CHECK ((char_length(device_label) <= 80)),
  constraint admin_passkeys_pkey PRIMARY KEY (id),
  constraint admin_passkeys_credential_id_key UNIQUE (credential_id)
);

create table if not exists public.admin_role_permissions (
  id integer default nextval('admin_role_permissions_id_seq'::regclass) not null,
  role_id text not null,
  system text not null,
  permission text not null,
  created_at timestamp with time zone default now() not null,
  constraint admin_role_permissions_pkey PRIMARY KEY (id),
  constraint admin_role_permissions_role_id_system_permission_key UNIQUE (role_id, system, permission)
);

create table if not exists public.admin_roles (
  id text not null,
  name_ar text not null,
  description text,
  created_at timestamp with time zone default now() not null,
  constraint admin_roles_pkey PRIMARY KEY (id)
);

create table if not exists public.admin_step_ups (
  id uuid default gen_random_uuid() not null,
  admin_id uuid not null,
  session_hash text not null,
  purpose text not null,
  method text not null,
  totp_step bigint,
  created_at timestamp with time zone default now() not null,
  expires_at timestamp with time zone not null,
  consumed_at timestamp with time zone,
  constraint admin_step_ups_method_check CHECK ((method = ANY (ARRAY['passkey'::text, 'totp'::text]))),
  constraint admin_step_ups_purpose_check CHECK ((purpose = 'agent_key'::text)),
  constraint admin_step_ups_session_hash_check CHECK ((char_length(session_hash) = 64)),
  constraint admin_step_ups_pkey PRIMARY KEY (id)
);

create table if not exists public.admin_users (
  id uuid not null,
  email text not null,
  name text not null,
  role_id text not null,
  is_active boolean default true not null,
  last_login timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  totp_secret text,
  totp_enabled boolean default false,
  is_owner boolean default false not null,
  passkey_only boolean default false not null,
  totp_last_step bigint,
  totp_secret_enc bytea,
  constraint admin_users_pkey PRIMARY KEY (id),
  constraint admin_users_email_key UNIQUE (email)
);

create table if not exists public.analytics_crawl_daily (
  day date not null,
  site text not null,
  path text not null,
  traffic_class text not null,
  bot_name text default ''::text not null,
  ai_kind text default ''::text not null,
  robots text default ''::text not null,
  cf_category text default ''::text not null,
  requests integer not null,
  rule_version text not null,
  constraint analytics_crawl_daily_ai_kind_check CHECK ((ai_kind = ANY (ARRAY[''::text, 'search'::text, 'user'::text, 'training'::text]))),
  constraint analytics_crawl_daily_bot_name_check CHECK ((char_length(bot_name) <= 40)),
  constraint analytics_crawl_daily_cf_category_check CHECK ((char_length(cf_category) <= 40)),
  constraint analytics_crawl_daily_path_check CHECK (((path = '*'::text) OR ((path ~ '^/'::text) AND (char_length(path) <= 120)))),
  constraint analytics_crawl_daily_requests_check CHECK ((requests > 0)),
  constraint analytics_crawl_daily_robots_check CHECK ((robots = ANY (ARRAY[''::text, 'allow'::text, 'disallow'::text]))),
  constraint analytics_crawl_daily_rule_version_check CHECK ((char_length(rule_version) <= 20)),
  constraint analytics_crawl_daily_site_check CHECK ((site = ANY (ARRAY['mi-home'::text, 'mi-matrix'::text, 'mi-leaders'::text]))),
  constraint analytics_crawl_daily_traffic_class_check CHECK ((traffic_class = ANY (ARRAY['ai_agent'::text, 'verified_bot'::text, 'declared_bot'::text, 'suspected_bot'::text]))),
  constraint analytics_crawl_daily_pkey PRIMARY KEY (day, site, path, traffic_class, bot_name, cf_category)
);

create table if not exists public.analytics_rejections (
  minute timestamp with time zone not null,
  reason text not null,
  site text default ''::text not null,
  n integer default 0 not null,
  constraint analytics_rejections_n_check CHECK ((n >= 0)),
  constraint analytics_rejections_reason_check CHECK ((reason = ANY (ARRAY['bad_origin'::text, 'rate_limited'::text, 'too_large'::text, 'bad_json'::text, 'bad_site'::text, 'bad_event'::text, 'bad_path'::text, 'bad_visit'::text, 'db_error'::text, 'over_cap'::text]))),
  constraint analytics_rejections_site_check CHECK ((char_length(site) <= 40)),
  constraint analytics_rejections_pkey PRIMARY KEY (minute, reason, site)
);

create table if not exists public.analytics_rollup (
  day date not null,
  site text not null,
  path text not null,
  traffic_class text not null,
  channel text not null,
  device_class text not null,
  country text not null,
  views integer default 0 not null,
  visits integer default 0 not null,
  constraint analytics_rollup_pkey PRIMARY KEY (day, site, path, traffic_class, channel, device_class, country)
);

create table if not exists public.analytics_salts (
  day date not null,
  salt text not null,
  constraint analytics_salts_salt_check CHECK ((salt ~ '^[0-9a-f]{64}$'::text)),
  constraint analytics_salts_pkey PRIMARY KEY (day)
);

create table if not exists public.api_sessions (
  id uuid default gen_random_uuid() not null,
  token_hash text not null,
  kind text not null,
  subject text not null,
  meta jsonb default '{}'::jsonb not null,
  expires_at timestamp with time zone not null,
  created_at timestamp with time zone default now() not null,
  constraint api_sessions_kind_check CHECK ((kind = ANY (ARRAY['user'::text, 'admin'::text]))),
  constraint api_sessions_pkey PRIMARY KEY (id),
  constraint api_sessions_token_hash_key UNIQUE (token_hash)
);

create table if not exists public.app_content (
  key text not null,
  value text not null,
  description text,
  updated_at timestamp with time zone default now(),
  constraint app_content_pkey PRIMARY KEY (key)
);

create table if not exists public.contact_requests (
  id uuid default gen_random_uuid() not null,
  created_at timestamp with time zone default now() not null,
  product text not null,
  source_url text,
  name text not null,
  organization text not null,
  email text not null,
  phone text not null,
  interest text not null,
  interest_label text,
  context text,
  user_agent text,
  language text,
  status text default 'new'::text not null,
  ip inet,
  constraint contact_requests_email_chk CHECK (((char_length(email) <= 254) AND (email ~* '^[^@\s<>"''();,]+@[^@\s<>"''();,]+\.[a-z]{2,}$'::text))),
  constraint contact_requests_len_chk CHECK (((char_length(product) <= 40) AND ((char_length(name) >= 1) AND (char_length(name) <= 120)) AND (char_length(organization) <= 200) AND (char_length(interest) <= 40) AND (COALESCE(char_length(interest_label), 0) <= 200) AND (COALESCE(char_length(context), 0) <= 4000) AND (COALESCE(char_length(source_url), 0) <= 1024) AND (COALESCE(char_length(user_agent), 0) <= 512) AND (COALESCE(char_length(language), 0) <= 35))),
  constraint contact_requests_phone_chk CHECK ((phone ~ '^[0-9٠-٩+() -]{0,30}$'::text)),
  constraint contact_requests_status_chk CHECK ((status = ANY (ARRAY['new'::text, 'read'::text, 'replied'::text, 'archived'::text]))),
  constraint contact_requests_pkey PRIMARY KEY (id)
);

create table if not exists public.eco_apps (
  key text not null,
  name_ar text not null,
  about_ar text default ''::text not null,
  url text not null,
  gate text not null,
  sso boolean default false not null,
  latin boolean default false not null,
  connected boolean default true not null,
  sort integer default 100 not null,
  changed_at timestamp with time zone,
  changed_by text,
  constraint eco_apps_gate_chk CHECK ((gate = ANY (ARRAY['home'::text, 'free'::text, 'program'::text, 'subscription'::text]))),
  constraint eco_apps_key_chk CHECK ((key ~ '^[a-z][a-z0-9_]{1,30}$'::text)),
  constraint eco_apps_url_chk CHECK ((url ~ '^https://'::text)),
  constraint eco_apps_pkey PRIMARY KEY (key)
);

create table if not exists public.eco_grants (
  email text not null,
  app text not null,
  source text default 'grant'::text not null,
  granted_by text,
  granted_at timestamp with time zone default now() not null,
  expires_at timestamp with time zone,
  constraint eco_grants_email_lower_chk CHECK ((email = lower(email))),
  constraint eco_grants_email_shape_chk CHECK (((email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'::text) AND (length(email) <= 254))),
  constraint eco_grants_source_chk CHECK ((source = ANY (ARRAY['grant'::text, 'paid'::text]))),
  constraint eco_grants_pkey PRIMARY KEY (email, app)
);

create table if not exists public.eco_links (
  member_id uuid not null,
  app text not null,
  ref text not null,
  linked_at timestamp with time zone default now() not null,
  constraint eco_links_pkey PRIMARY KEY (member_id, app),
  constraint eco_links_app_ref_key UNIQUE (app, ref)
);

create table if not exists public.eco_members (
  id uuid default gen_random_uuid() not null,
  email text not null,
  origin_app text not null,
  origin_via text default 'self'::text not null,
  joined_at timestamp with time zone default now() not null,
  left_at timestamp with time zone,
  constraint eco_members_email_lower_chk CHECK ((email = lower(email))),
  constraint eco_members_origin_via_chk CHECK ((origin_via = ANY (ARRAY['self'::text, 'invite'::text]))),
  constraint eco_members_pkey PRIMARY KEY (id),
  constraint eco_members_email_key UNIQUE (email)
);

create table if not exists public.eco_plan_links (
  participant_id uuid not null,
  project_id text not null,
  created_at timestamp with time zone default now() not null,
  constraint eco_plan_links_project_chk CHECK (((length(project_id) >= 1) AND (length(project_id) <= 100))),
  constraint eco_plan_links_pkey PRIMARY KEY (participant_id),
  constraint eco_plan_links_project_key UNIQUE (project_id)
);

create table if not exists public.eco_quotas (
  email text not null,
  app text not null,
  project_limit integer not null,
  granted_by text,
  granted_at timestamp with time zone default now() not null,
  constraint eco_quotas_email_lower_chk CHECK ((email = lower(email))),
  constraint eco_quotas_limit_chk CHECK (((project_limit >= 1) AND (project_limit <= 1000))),
  constraint eco_quotas_pkey PRIMARY KEY (email, app)
);

create table if not exists public.eco_tickets (
  id uuid default gen_random_uuid() not null,
  ticket_hash text not null,
  member_id uuid not null,
  app text not null,
  entitled boolean default false not null,
  created_at timestamp with time zone default now() not null,
  expires_at timestamp with time zone not null,
  used_at timestamp with time zone,
  constraint eco_tickets_pkey PRIMARY KEY (id),
  constraint eco_tickets_hash_key UNIQUE (ticket_hash)
);

create table if not exists public.eco_upgrade_requests (
  id uuid default gen_random_uuid() not null,
  email text not null,
  app text not null,
  used integer default 0 not null,
  status text default 'pending'::text not null,
  requested_at timestamp with time zone default now() not null,
  decided_at timestamp with time zone,
  decided_by text,
  constraint eco_upgrade_requests_email_lower_chk CHECK ((email = lower(email))),
  constraint eco_upgrade_requests_status_chk CHECK ((status = ANY (ARRAY['pending'::text, 'granted'::text, 'declined'::text]))),
  constraint eco_upgrade_requests_pkey PRIMARY KEY (id)
);

create table if not exists public.email_otps (
  id integer default nextval('email_otps_id_seq'::regclass) not null,
  email text not null,
  otp_code text not null,
  created_at timestamp with time zone default now(),
  expires_at timestamp with time zone default (now() + '00:10:00'::interval),
  verified boolean default false,
  ip text,
  constraint email_otps_pkey PRIMARY KEY (id)
);

create table if not exists public.mail_log (
  id bigint generated always as identity not null,
  kind text not null,
  ref text not null,
  created_at timestamp with time zone default now() not null,
  constraint mail_log_kind_check CHECK ((kind = ANY (ARRAY['notify'::text, 'confirm'::text]))),
  constraint mail_log_pkey PRIMARY KEY (id),
  constraint mail_log_kind_ref_key UNIQUE (kind, ref)
);

create table if not exists public.page_views (
  id bigint generated always as identity not null,
  site text not null,
  path text not null,
  title text,
  referrer text,
  visit_id text not null,
  device text,
  lang text,
  created_at timestamp with time zone default now() not null,
  event text default 'view'::text not null,
  source text default 'legacy'::text not null,
  visitor_day text,
  device_class text,
  browser text,
  browser_major smallint,
  os text,
  inapp text,
  country text,
  net_type text,
  traffic_class text default 'unknown'::text not null,
  ai_kind text,
  bot_name text,
  confidence smallint,
  reasons text[],
  rule_version text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  click_id_kind text,
  engaged boolean,
  dwell_bucket text,
  channel text,
  constraint page_views_edge_chk CHECK (((event = ANY (ARRAY['view'::text, 'engage'::text, 'cta_click'::text, 'pricing_view'::text, 'signup_start'::text, 'signup_done'::text, 'contact'::text])) AND (source = ANY (ARRAY['legacy'::text, 'edge'::text])) AND (traffic_class = ANY (ARRAY['human'::text, 'verified_bot'::text, 'declared_bot'::text, 'ai_agent'::text, 'suspected_bot'::text, 'unknown'::text])) AND ((ai_kind IS NULL) OR (ai_kind = ANY (ARRAY['training'::text, 'search'::text, 'user'::text]))) AND ((net_type IS NULL) OR (net_type = ANY (ARRAY['residential'::text, 'datacenter'::text, 'unknown'::text]))) AND ((device_class IS NULL) OR (device_class = ANY (ARRAY['mobile'::text, 'tablet'::text, 'desktop'::text, 'tv'::text, 'bot'::text]))) AND ((country IS NULL) OR (country ~ '^[A-Z]{2}$'::text)) AND ((visitor_day IS NULL) OR (visitor_day ~ '^[0-9a-f]{16}$'::text)) AND ((confidence IS NULL) OR ((confidence >= 0) AND (confidence <= 100))) AND ((click_id_kind IS NULL) OR (click_id_kind = ANY (ARRAY['gclid'::text, 'fbclid'::text, 'ttclid'::text, 'li_fat_id'::text, 'msclkid'::text, 'twclid'::text]))) AND ((dwell_bucket IS NULL) OR (dwell_bucket = ANY (ARRAY['lt2s'::text, '2-10s'::text, '10-30s'::text, '30s-2m'::text, '2-10m'::text, 'gt10m'::text]))) AND (COALESCE(char_length(browser), 0) <= 40) AND (COALESCE(char_length(os), 0) <= 20) AND (COALESCE(char_length(inapp), 0) <= 20) AND (COALESCE(char_length(bot_name), 0) <= 60) AND (COALESCE(char_length(rule_version), 0) <= 20) AND (COALESCE(array_length(reasons, 1), 0) <= 12) AND (COALESCE(char_length(utm_source), 0) <= 100) AND (COALESCE(char_length(utm_medium), 0) <= 100) AND (COALESCE(char_length(utm_campaign), 0) <= 100) AND (COALESCE(char_length(utm_content), 0) <= 100) AND (COALESCE(char_length(utm_term), 0) <= 100))),
  constraint page_views_len_chk CHECK (((COALESCE(char_length(device), 0) <= 20) AND (COALESCE(char_length(lang), 0) <= 35))),
  constraint page_views_pkey PRIMARY KEY (id)
);

create table if not exists public.page_views_edge_budget (
  bucket text not null,
  n integer default 0 not null,
  constraint page_views_edge_budget_bucket_check CHECK ((char_length(bucket) <= 20)),
  constraint page_views_edge_budget_n_check CHECK ((n >= 0)),
  constraint page_views_edge_budget_pkey PRIMARY KEY (bucket)
);

create table if not exists public.planner_heartbeat (
  id smallint default 1 not null,
  last_ping timestamp with time zone default now() not null,
  pings bigint default 0 not null,
  constraint planner_heartbeat_one_row CHECK ((id = 1)),
  constraint planner_heartbeat_pkey PRIMARY KEY (id)
);

create table if not exists public.planner_links (
  id uuid default gen_random_uuid() not null,
  project_id text not null,
  source text not null,
  external_id text not null,
  external_label text,
  sync_snapshot jsonb,
  synced_at timestamp with time zone,
  owner uuid default auth.uid() not null,
  created_at timestamp with time zone default now() not null,
  constraint planner_links_source_check CHECK ((source = ANY (ARRAY['manzuma'::text, 'mi_product'::text, 'other'::text]))),
  constraint planner_links_pkey PRIMARY KEY (id),
  constraint planner_links_project_id_source_external_id_key UNIQUE (project_id, source, external_id)
);

create table if not exists public.planner_login_otps (
  id uuid default gen_random_uuid() not null,
  email text not null,
  otp_code text not null,
  created_at timestamp with time zone default now() not null,
  expires_at timestamp with time zone not null,
  verified boolean default false not null,
  ip_address text,
  constraint planner_login_otps_pkey PRIMARY KEY (id)
);

create table if not exists public.planner_master_links (
  master_id text not null,
  plan_id text not null,
  created_by uuid default auth.uid() not null,
  created_at timestamp with time zone default now() not null,
  conflicts jsonb default '[]'::jsonb not null,
  constraint planner_master_links_conflicts_array CHECK (((jsonb_typeof(conflicts) = 'array'::text) AND (jsonb_array_length(conflicts) <= 200))),
  constraint planner_master_links_not_self CHECK ((master_id <> plan_id)),
  constraint planner_master_links_pkey PRIMARY KEY (master_id, plan_id)
);

create table if not exists public.planner_otp_attempts (
  id uuid default gen_random_uuid() not null,
  email text not null,
  success boolean default false not null,
  created_at timestamp with time zone default now() not null,
  constraint planner_otp_attempts_pkey PRIMARY KEY (id)
);

create table if not exists public.planner_plan_summaries (
  project_id text not null,
  summary jsonb not null,
  updated_at timestamp with time zone default now() not null,
  constraint planner_plan_summaries_pkey PRIMARY KEY (project_id)
);

create table if not exists public.planner_profiles (
  id uuid not null,
  email text not null,
  status text default 'pending'::text not null,
  role text default 'member'::text not null,
  approved_by uuid,
  approved_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint planner_profiles_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'manzuma'::text, 'member'::text]))),
  constraint planner_profiles_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text]))),
  constraint planner_profiles_pkey PRIMARY KEY (id)
);

create table if not exists public.planner_project_shares (
  id uuid default gen_random_uuid() not null,
  project_id text not null,
  shared_with uuid not null,
  permission text default 'view'::text not null,
  shared_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint planner_project_shares_permission_check CHECK ((permission = ANY (ARRAY['view'::text, 'edit'::text]))),
  constraint planner_project_shares_pkey PRIMARY KEY (id),
  constraint planner_project_shares_project_id_shared_with_key UNIQUE (project_id, shared_with)
);

create table if not exists public.planner_projects (
  id text not null,
  name text default ''::text not null,
  data jsonb not null,
  schema_version integer default 2 not null,
  updated bigint default 0 not null,
  owner uuid default auth.uid() not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  origin text default 'native'::text not null,
  constraint planner_projects_origin_check CHECK ((origin = ANY (ARRAY['native'::text, 'manzuma'::text]))),
  constraint planner_projects_pkey PRIMARY KEY (id)
);

create table if not exists public.planner_resources (
  id text not null,
  data jsonb not null,
  updated bigint default 0 not null,
  owner uuid default auth.uid() not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint planner_resources_pkey PRIMARY KEY (id)
);

create table if not exists public.process_details (
  id integer default nextval('process_details_id_seq'::regclass) not null,
  process_key text not null,
  track_id text not null,
  phase_id integer not null,
  name_ar text not null,
  description text not null,
  insight text not null,
  why_it_matters text not null,
  outputs text[] not null,
  duration text not null,
  feeds text[] default '{}'::text[],
  fed_by text[] default '{}'::text[],
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint process_details_pkey PRIMARY KEY (id),
  constraint process_details_process_key_key UNIQUE (process_key)
);

create table if not exists public.registrations (
  id text not null,
  name text not null,
  phone text not null,
  email text not null,
  "registeredAt" timestamp with time zone default now(),
  dates jsonb default '{}'::jsonb,
  confirmed jsonb default '{}'::jsonb,
  submitted boolean default false,
  "submittedAt" timestamp with time zone,
  "reopenRequested" boolean default false,
  demographic_analysis jsonb,
  is_test boolean default false not null,
  constraint registrations_pkey PRIMARY KEY (id)
);

create table if not exists public.reports (
  id integer default nextval('reports_id_seq'::regclass) not null,
  registration_id text not null,
  pattern_type text not null,
  pattern_name_ar text not null,
  pattern_description text not null,
  track_coverage jsonb default '{}'::jsonb,
  phase_coverage jsonb default '{}'::jsonb,
  weight_balance jsonb default '{}'::jsonb,
  readiness_level text not null,
  readiness_label_ar text not null,
  recommendations jsonb default '[]'::jsonb,
  dependency_gaps jsonb default '[]'::jsonb,
  booking_snapshot jsonb default '{}'::jsonb,
  dimensions jsonb default '{}'::jsonb,
  created_at timestamp with time zone default now(),
  constraint reports_pkey PRIMARY KEY (id)
);

create table if not exists public.totp_attempts (
  id uuid default gen_random_uuid() not null,
  email text not null,
  success boolean default false not null,
  ip text,
  created_at timestamp with time zone default now(),
  constraint totp_attempts_pkey PRIMARY KEY (id)
);

create table if not exists public.user_passkeys (
  id uuid default gen_random_uuid() not null,
  registration_id text not null,
  credential_id text not null,
  public_key bytea not null,
  sign_count bigint default 0 not null,
  transports text[],
  aaguid text,
  backed_up boolean default false not null,
  device_label text,
  created_at timestamp with time zone default now() not null,
  last_used_at timestamp with time zone,
  constraint user_passkeys_device_label_check CHECK ((char_length(device_label) <= 80)),
  constraint user_passkeys_pkey PRIMARY KEY (id),
  constraint user_passkeys_credential_id_key UNIQUE (credential_id)
);

create table if not exists public.webauthn_challenges (
  id uuid default gen_random_uuid() not null,
  scope text not null,
  purpose text not null,
  subject text,
  challenge text not null,
  expires_at timestamp with time zone not null,
  consumed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint webauthn_challenges_purpose_check CHECK ((purpose = ANY (ARRAY['register'::text, 'authenticate'::text, 'step_up'::text]))),
  constraint webauthn_challenges_scope_check CHECK ((scope = ANY (ARRAY['admin'::text, 'user'::text]))),
  constraint webauthn_challenges_pkey PRIMARY KEY (id),
  constraint webauthn_challenges_challenge_key UNIQUE (challenge)
);

do $$ begin
  alter table leaders.admin_broadcast_recipients add constraint admin_broadcast_recipients_broadcast_id_fkey FOREIGN KEY (broadcast_id) REFERENCES leaders.admin_broadcasts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.admin_broadcast_recipients add constraint admin_broadcast_recipients_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.admin_cohort_visits add constraint admin_cohort_visits_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.agent_eval_results add constraint agent_eval_results_run_id_fkey FOREIGN KEY (run_id) REFERENCES leaders.agent_eval_runs(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.agreement_confirmations add constraint agreement_confirmations_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.agreement_confirmations add constraint agreement_confirmations_submission_id_fkey FOREIGN KEY (submission_id) REFERENCES leaders.model_submissions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.assessment_answers add constraint assessment_answers_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES leaders.assessments(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.assessment_answers add constraint assessment_answers_question_id_fkey FOREIGN KEY (question_id) REFERENCES leaders.questions(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.assessment_results add constraint assessment_results_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES leaders.assessments(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.assessment_results add constraint assessment_results_dimension_fkey FOREIGN KEY (dimension) REFERENCES leaders.dimensions(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.assessment_results add constraint assessment_results_level_fkey FOREIGN KEY (level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.assessments add constraint assessments_instrument_id_fkey FOREIGN KEY (instrument_id) REFERENCES leaders.instruments(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.assessments add constraint assessments_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.auth_sessions add constraint auth_sessions_demo_link_id_fkey FOREIGN KEY (demo_link_id) REFERENCES leaders.demo_links(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.auth_sessions add constraint auth_sessions_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.book_comments add constraint book_comments_module_id_fkey FOREIGN KEY (module_id) REFERENCES leaders.handbook_modules(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.book_comments add constraint book_comments_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES leaders.book_comments(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.book_marks add constraint book_marks_module_id_fkey FOREIGN KEY (module_id) REFERENCES leaders.handbook_modules(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.book_marks add constraint book_marks_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.book_proposals add constraint book_proposals_module_id_fkey FOREIGN KEY (module_id) REFERENCES leaders.handbook_modules(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.book_questions add constraint book_questions_module_id_fkey FOREIGN KEY (module_id) REFERENCES leaders.handbook_modules(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.book_questions add constraint book_questions_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES leaders.book_questions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.book_questions add constraint book_questions_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_ai_eval_items add constraint capstone_ai_eval_items_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES leaders.capstone_assessments(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_ai_eval_items add constraint capstone_ai_eval_items_eval_id_fkey FOREIGN KEY (eval_id) REFERENCES leaders.capstone_ai_evals(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_ai_eval_items add constraint capstone_ai_eval_items_version_id_fkey FOREIGN KEY (version_id) REFERENCES leaders.capstone_versions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_assessments add constraint capstone_assessments_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_assessments add constraint capstone_assessments_version_id_fkey FOREIGN KEY (version_id) REFERENCES leaders.capstone_versions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_change_requests add constraint capstone_change_requests_close_version_id_fkey FOREIGN KEY (close_version_id) REFERENCES leaders.capstone_versions(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_change_requests add constraint capstone_change_requests_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_change_requests add constraint capstone_change_requests_version_id_fkey FOREIGN KEY (version_id) REFERENCES leaders.capstone_versions(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_resets add constraint capstone_resets_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_second_opinions add constraint capstone_second_opinions_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_second_opinions add constraint capstone_second_opinions_first_id_fkey FOREIGN KEY (first_id) REFERENCES leaders.capstone_assessments(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_second_opinions add constraint capstone_second_opinions_opinion_id_fkey FOREIGN KEY (opinion_id) REFERENCES leaders.capstone_assessments(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_second_opinions add constraint capstone_second_opinions_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_second_opinions add constraint capstone_second_opinions_version_id_fkey FOREIGN KEY (version_id) REFERENCES leaders.capstone_versions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_share_notes add constraint capstone_share_notes_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_share_notes add constraint capstone_share_notes_share_id_fkey FOREIGN KEY (share_id) REFERENCES leaders.capstone_shares(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_shares add constraint capstone_shares_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_updates add constraint capstone_updates_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.capstones(participant_id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstone_versions add constraint capstone_versions_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.capstones add constraint capstones_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.card_reopen_requests add constraint card_reopen_requests_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.card_reopen_requests add constraint card_reopen_requests_submission_id_fkey FOREIGN KEY (submission_id) REFERENCES leaders.model_submissions(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.certificate_decision_log add constraint certificate_decision_log_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.certificate_decision_log add constraint certificate_decision_log_program_id_fkey FOREIGN KEY (program_id) REFERENCES leaders.programs(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.certificates add constraint certificates_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE RESTRICT;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.certificates add constraint certificates_replaced_by_fkey FOREIGN KEY (replaced_by) REFERENCES leaders.certificates(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.chapter_notes add constraint chapter_notes_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES leaders.chapter_notes(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.chapter_notes add constraint chapter_notes_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.chapter_notes add constraint chapter_notes_submission_id_fkey FOREIGN KEY (submission_id) REFERENCES leaders.model_submissions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.coaching_groups add constraint coaching_groups_cohort_group_id_fkey FOREIGN KEY (cohort_group_id) REFERENCES leaders.cohort_groups(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.coaching_groups add constraint coaching_groups_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.coaching_groups add constraint coaching_groups_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.coaching_groups add constraint coaching_groups_requirement_id_fkey FOREIGN KEY (requirement_id) REFERENCES leaders.stage_requirements(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.coaching_sessions add constraint coaching_sessions_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.coaching_sessions add constraint coaching_sessions_group_id_fkey FOREIGN KEY (group_id) REFERENCES leaders.coaching_groups(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.coaching_sessions add constraint coaching_sessions_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.coaching_sessions add constraint coaching_sessions_requirement_id_fkey FOREIGN KEY (requirement_id) REFERENCES leaders.stage_requirements(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_experts add constraint cohort_experts_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_experts add constraint cohort_experts_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_group_members add constraint cohort_group_members_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_group_members add constraint cohort_group_members_group_id_fkey FOREIGN KEY (group_id) REFERENCES leaders.cohort_groups(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_group_members add constraint cohort_group_members_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_groups add constraint cohort_groups_advisor_expert_id_fkey FOREIGN KEY (advisor_expert_id) REFERENCES leaders.experts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_groups add constraint cohort_groups_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_panels add constraint cohort_panels_chair_expert_id_fkey FOREIGN KEY (chair_expert_id) REFERENCES leaders.experts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_panels add constraint cohort_panels_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_placements add constraint cohort_placements_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_placements add constraint cohort_placements_from_cohort_id_fkey FOREIGN KEY (from_cohort_id) REFERENCES leaders.cohorts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_placements add constraint cohort_placements_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES leaders.organizations(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_placements add constraint cohort_placements_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_placements add constraint cohort_placements_wanted_cohort_id_fkey FOREIGN KEY (wanted_cohort_id) REFERENCES leaders.cohorts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_roles add constraint cohort_roles_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_roles add constraint cohort_roles_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohort_snapshots add constraint cohort_snapshots_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohorts add constraint cohorts_advisor_expert_id_fkey FOREIGN KEY (advisor_expert_id) REFERENCES leaders.experts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohorts add constraint cohorts_content_release_fkey FOREIGN KEY (content_release) REFERENCES leaders.content_releases(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohorts add constraint cohorts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES leaders.organizations(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohorts add constraint cohorts_program_id_fkey FOREIGN KEY (program_id) REFERENCES leaders.programs(id) ON DELETE RESTRICT;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.cohorts add constraint cohorts_program_version_id_fkey FOREIGN KEY (program_version_id) REFERENCES leaders.program_versions(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.content_patches add constraint content_patches_base_release_id_fkey FOREIGN KEY (base_release_id) REFERENCES leaders.content_releases(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.content_patches add constraint content_patches_release_id_fkey FOREIGN KEY (release_id) REFERENCES leaders.content_releases(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.content_progress add constraint content_progress_item_id_fkey FOREIGN KEY (item_id) REFERENCES leaders.content_items(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.content_progress add constraint content_progress_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.content_releases add constraint content_releases_base_id_fkey FOREIGN KEY (base_id) REFERENCES leaders.content_releases(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.conversation_messages add constraint conversation_messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES leaders.conversations(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.conversations add constraint conversations_contact_request_id_fkey FOREIGN KEY (contact_request_id) REFERENCES contact_requests(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.coordinator_challenges add constraint coordinator_challenges_coordinator_id_fkey FOREIGN KEY (coordinator_id) REFERENCES leaders.org_coordinators(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.coordinator_sessions add constraint coordinator_sessions_coordinator_id_fkey FOREIGN KEY (coordinator_id) REFERENCES leaders.org_coordinators(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.demo_links add constraint demo_links_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.enrollments add constraint enrollments_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE RESTRICT;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.enrollments add constraint enrollments_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.entitlements add constraint entitlements_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES leaders.organizations(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.entitlements add constraint entitlements_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.entitlements add constraint entitlements_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES leaders.payments(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.erasure_requests add constraint erasure_requests_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.expert_challenges add constraint expert_challenges_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.expert_ratings add constraint expert_ratings_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.expert_ratings add constraint expert_ratings_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.expert_ratings add constraint expert_ratings_request_id_fkey FOREIGN KEY (request_id) REFERENCES leaders.expert_requests(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.expert_ratings add constraint expert_ratings_session_id_fkey FOREIGN KEY (session_id) REFERENCES leaders.coaching_sessions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.expert_requests add constraint expert_requests_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.expert_requests add constraint expert_requests_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.expert_sessions add constraint expert_sessions_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.feedback_cycles add constraint feedback_cycles_debrief_session_id_fkey FOREIGN KEY (debrief_session_id) REFERENCES leaders.coaching_sessions(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.feedback_cycles add constraint feedback_cycles_instrument_id_fkey FOREIGN KEY (instrument_id) REFERENCES leaders.instruments(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.feedback_cycles add constraint feedback_cycles_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.feedback_org_averages add constraint feedback_org_averages_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES leaders.organizations(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.final_evaluations add constraint final_evaluations_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.final_evaluations add constraint final_evaluations_program_id_fkey FOREIGN KEY (program_id) REFERENCES leaders.programs(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.grid_cells add constraint grid_cells_dimension_fkey FOREIGN KEY (dimension) REFERENCES leaders.dimensions(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.grid_cells add constraint grid_cells_level_fkey FOREIGN KEY (level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.guidance_eval_results add constraint guidance_eval_results_run_id_fkey FOREIGN KEY (run_id) REFERENCES leaders.guidance_eval_runs(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.guidance_messages add constraint guidance_messages_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.guide_answer_versions add constraint guide_answer_versions_answer_id_fkey FOREIGN KEY (answer_id) REFERENCES leaders.guide_answers(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.guide_answers add constraint guide_answers_module_id_fkey FOREIGN KEY (module_id) REFERENCES leaders.handbook_modules(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.guide_answers add constraint guide_answers_published_version_fkey FOREIGN KEY (published_version_id) REFERENCES leaders.guide_answer_versions(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.hall_presence add constraint hall_presence_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.hall_presence add constraint hall_presence_session_id_fkey FOREIGN KEY (session_id) REFERENCES leaders.hall_sessions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.hall_sessions add constraint hall_sessions_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.hall_sessions add constraint hall_sessions_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES leaders.participants(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.hall_sessions add constraint hall_sessions_persona_id_fkey FOREIGN KEY (persona_id) REFERENCES leaders.participants(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.hall_sessions add constraint hall_sessions_sentence_id_fkey FOREIGN KEY (sentence_id) REFERENCES leaders.katon_sentences(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.hall_sessions add constraint hall_sessions_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES leaders.katon_topics(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.hall_sessions add constraint hall_sessions_workshop_session_id_fkey FOREIGN KEY (workshop_session_id) REFERENCES leaders.workshop_sessions(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.handbook_exports add constraint handbook_exports_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.handbook_modules add constraint handbook_modules_dimension_fkey FOREIGN KEY (dimension) REFERENCES leaders.dimensions(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.handbook_modules add constraint handbook_modules_min_level_fkey FOREIGN KEY (min_level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.handbook_progress add constraint handbook_progress_module_id_fkey FOREIGN KEY (module_id) REFERENCES leaders.handbook_modules(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.handbook_progress add constraint handbook_progress_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.handbook_views add constraint handbook_views_module_id_fkey FOREIGN KEY (module_id) REFERENCES leaders.handbook_modules(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.handbook_views add constraint handbook_views_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.journey_stages add constraint journey_stages_program_id_fkey FOREIGN KEY (program_id) REFERENCES leaders.programs(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.katon_answers add constraint katon_answers_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.katon_answers add constraint katon_answers_sentence_id_fkey FOREIGN KEY (sentence_id) REFERENCES leaders.katon_sentences(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.katon_sentences add constraint katon_sentences_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES leaders.katon_topics(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.lab_attempts add constraint lab_attempts_item_id_fkey FOREIGN KEY (item_id) REFERENCES leaders.lab_items(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.lab_attempts add constraint lab_attempts_level_fkey FOREIGN KEY (level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.lab_attempts add constraint lab_attempts_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.lab_grants add constraint lab_grants_item_id_fkey FOREIGN KEY (item_id) REFERENCES leaders.lab_items(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.lab_grants add constraint lab_grants_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES leaders.organizations(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.lab_grants add constraint lab_grants_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.lab_items add constraint lab_items_dimension_fkey FOREIGN KEY (dimension) REFERENCES leaders.dimensions(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.lab_items add constraint lab_items_min_level_fkey FOREIGN KEY (min_level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.learning_models add constraint learning_models_dimension_fkey FOREIGN KEY (dimension) REFERENCES leaders.dimensions(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.learning_models add constraint learning_models_min_level_fkey FOREIGN KEY (min_level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.level_proofs add constraint level_proofs_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES leaders.assessments(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.level_proofs add constraint level_proofs_dimension_fkey FOREIGN KEY (dimension) REFERENCES leaders.dimensions(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.level_proofs add constraint level_proofs_exam_level_fkey FOREIGN KEY (exam_level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.level_proofs add constraint level_proofs_final_level_fkey FOREIGN KEY (final_level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.level_proofs add constraint level_proofs_offer_level_fkey FOREIGN KEY (offer_level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.level_proofs add constraint level_proofs_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.level_proofs add constraint level_proofs_read_level_fkey FOREIGN KEY (read_level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.level_proofs add constraint level_proofs_talk_level_fkey FOREIGN KEY (talk_level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.model_submissions add constraint model_submissions_model_id_fkey FOREIGN KEY (model_id) REFERENCES leaders.learning_models(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.model_submissions add constraint model_submissions_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.nudges add constraint nudges_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.org_coordinators add constraint org_coordinators_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES leaders.organizations(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.organizations add constraint organizations_default_advisor_expert_id_fkey FOREIGN KEY (default_advisor_expert_id) REFERENCES leaders.experts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.panel_assignments add constraint panel_assignments_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES leaders.capstone_assessments(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.panel_assignments add constraint panel_assignments_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.panel_assignments add constraint panel_assignments_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.panel_assignments add constraint panel_assignments_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.panel_assignments add constraint panel_assignments_version_id_fkey FOREIGN KEY (version_id) REFERENCES leaders.capstone_versions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.panel_members add constraint panel_members_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.panel_members add constraint panel_members_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_calendar_links add constraint participant_calendar_links_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_due_extensions add constraint participant_due_extensions_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_due_extensions add constraint participant_due_extensions_program_id_fkey FOREIGN KEY (program_id) REFERENCES leaders.programs(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_emails add constraint participant_emails_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_followups add constraint participant_followups_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_mail_prefs add constraint participant_mail_prefs_coordinator_id_fkey FOREIGN KEY (coordinator_id) REFERENCES leaders.org_coordinators(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_mail_prefs add constraint participant_mail_prefs_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_mail_prefs add constraint participant_mail_prefs_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_merge_rows add constraint participant_merge_rows_merge_id_fkey FOREIGN KEY (merge_id) REFERENCES leaders.participant_merges(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_merges add constraint participant_merges_kept_id_fkey FOREIGN KEY (kept_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_merges add constraint participant_merges_merged_id_fkey FOREIGN KEY (merged_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_milestones add constraint participant_milestones_milestone_id_fkey FOREIGN KEY (milestone_id) REFERENCES leaders.program_milestones(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_milestones add constraint participant_milestones_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_new_items add constraint participant_new_items_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_notifications add constraint participant_notifications_about_participant_id_fkey FOREIGN KEY (about_participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_notifications add constraint participant_notifications_coordinator_id_fkey FOREIGN KEY (coordinator_id) REFERENCES leaders.org_coordinators(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_notifications add constraint participant_notifications_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_notifications add constraint participant_notifications_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_observations add constraint participant_observations_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_requirements add constraint participant_requirements_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_requirements add constraint participant_requirements_requirement_id_fkey FOREIGN KEY (requirement_id) REFERENCES leaders.stage_requirements(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_stage_overrides add constraint participant_stage_overrides_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_stage_overrides add constraint participant_stage_overrides_program_id_fkey FOREIGN KEY (program_id) REFERENCES leaders.programs(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participant_track_history add constraint participant_track_history_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participants add constraint participants_demo_cohort_id_fkey FOREIGN KEY (demo_cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participants add constraint participants_merged_into_fkey FOREIGN KEY (merged_into) REFERENCES leaders.participants(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.participants add constraint participants_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES leaders.organizations(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.passkeys add constraint passkeys_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.payment_events add constraint payment_events_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES leaders.payments(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.payments add constraint payments_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.peer_answers add constraint peer_answers_author_id_fkey FOREIGN KEY (author_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.peer_answers add constraint peer_answers_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.peer_answers add constraint peer_answers_request_id_fkey FOREIGN KEY (request_id) REFERENCES leaders.peer_requests(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.peer_requests add constraint peer_requests_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.peer_requests add constraint peer_requests_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.placements add constraint placements_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES leaders.assessments(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.placements add constraint placements_dimension_fkey FOREIGN KEY (dimension) REFERENCES leaders.dimensions(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.placements add constraint placements_level_fkey FOREIGN KEY (level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.placements add constraint placements_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.points_ledger add constraint points_ledger_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.program_milestones add constraint program_milestones_program_id_fkey FOREIGN KEY (program_id) REFERENCES leaders.programs(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.program_versions add constraint program_versions_program_id_fkey FOREIGN KEY (program_id) REFERENCES leaders.programs(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.public_profiles add constraint public_profiles_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.questions add constraint questions_dimension_fkey FOREIGN KEY (dimension) REFERENCES leaders.dimensions(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.questions add constraint questions_instrument_id_fkey FOREIGN KEY (instrument_id) REFERENCES leaders.instruments(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.raters add constraint raters_cycle_id_fkey FOREIGN KEY (cycle_id) REFERENCES leaders.feedback_cycles(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.raters add constraint raters_instrument_id_fkey FOREIGN KEY (instrument_id) REFERENCES leaders.instruments(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.raters add constraint raters_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.reading_progress add constraint reading_progress_module_id_fkey FOREIGN KEY (module_id) REFERENCES leaders.handbook_modules(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.reading_progress add constraint reading_progress_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.reports add constraint reports_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES leaders.organizations(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.reports add constraint reports_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.service_unlocks add constraint service_unlocks_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.sponsor_code_uses add constraint sponsor_code_uses_code_id_fkey FOREIGN KEY (code_id) REFERENCES leaders.sponsor_codes(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.sponsor_code_uses add constraint sponsor_code_uses_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.sponsor_codes add constraint sponsor_codes_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.sponsor_codes add constraint sponsor_codes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES leaders.organizations(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.sponsor_requests add constraint sponsor_requests_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES leaders.organizations(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.sponsor_requests add constraint sponsor_requests_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.sprint_pulse add constraint sprint_pulse_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.sprint_pulse add constraint sprint_pulse_program_id_fkey FOREIGN KEY (program_id) REFERENCES leaders.programs(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.sprint_pulse add constraint sprint_pulse_program_version_id_fkey FOREIGN KEY (program_version_id) REFERENCES leaders.program_versions(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.stage_requirements add constraint stage_requirements_dimension_fkey FOREIGN KEY (dimension) REFERENCES leaders.dimensions(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.stage_requirements add constraint stage_requirements_level_fkey FOREIGN KEY (level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.stage_requirements add constraint stage_requirements_program_id_fkey FOREIGN KEY (program_id) REFERENCES leaders.programs(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.stage_requirements add constraint stage_requirements_stage_fk FOREIGN KEY (program_id, stage_key) REFERENCES leaders.journey_stages(program_id, key) ON UPDATE CASCADE ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.track_profiles add constraint track_profiles_level_fkey FOREIGN KEY (level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.track_profiles add constraint track_profiles_priority_dimension_fkey FOREIGN KEY (priority_dimension) REFERENCES leaders.dimensions(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.tracks add constraint tracks_impact_level_fkey FOREIGN KEY (impact_level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.tracks add constraint tracks_leadership_level_fkey FOREIGN KEY (leadership_level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.tracks add constraint tracks_milestone_level_fkey FOREIGN KEY (milestone_level) REFERENCES leaders.levels(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.tracks add constraint tracks_priority_dimension_fkey FOREIGN KEY (priority_dimension) REFERENCES leaders.dimensions(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.tracks add constraint tracks_profile_key_fkey FOREIGN KEY (profile_key) REFERENCES leaders.track_profiles(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.video_progress add constraint video_progress_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.video_progress add constraint video_progress_requirement_id_fkey FOREIGN KEY (requirement_id) REFERENCES leaders.stage_requirements(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.webauthn_challenges add constraint webauthn_challenges_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.workshop_attendance add constraint workshop_attendance_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.workshop_attendance add constraint workshop_attendance_session_id_fkey FOREIGN KEY (session_id) REFERENCES leaders.workshop_sessions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.workshop_commitments add constraint workshop_commitments_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.workshop_commitments add constraint workshop_commitments_session_id_fkey FOREIGN KEY (session_id) REFERENCES leaders.workshop_sessions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.workshop_scan_receipts add constraint workshop_scan_receipts_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.workshop_scan_receipts add constraint workshop_scan_receipts_session_id_fkey FOREIGN KEY (session_id) REFERENCES leaders.workshop_sessions(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.workshop_sessions add constraint workshop_sessions_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES leaders.cohorts(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.workshop_sessions add constraint workshop_sessions_expert_id_fkey FOREIGN KEY (expert_id) REFERENCES leaders.experts(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.workshop_sessions add constraint workshop_sessions_group_id_fkey FOREIGN KEY (group_id) REFERENCES leaders.cohort_groups(id) ON DELETE SET NULL;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table leaders.workshop_sessions add constraint workshop_sessions_requirement_id_fkey FOREIGN KEY (requirement_id) REFERENCES leaders.stage_requirements(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.admin_audit_log add constraint admin_audit_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES admin_users(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.admin_passkeys add constraint admin_passkeys_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES admin_users(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.admin_role_permissions add constraint admin_role_permissions_role_id_fkey FOREIGN KEY (role_id) REFERENCES admin_roles(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.admin_step_ups add constraint admin_step_ups_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES admin_users(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.admin_users add constraint admin_users_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.admin_users add constraint admin_users_role_id_fkey FOREIGN KEY (role_id) REFERENCES admin_roles(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.eco_grants add constraint eco_grants_app_fkey FOREIGN KEY (app) REFERENCES eco_apps(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.eco_links add constraint eco_links_app_fkey FOREIGN KEY (app) REFERENCES eco_apps(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.eco_links add constraint eco_links_member_id_fkey FOREIGN KEY (member_id) REFERENCES eco_members(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.eco_members add constraint eco_members_origin_app_fkey FOREIGN KEY (origin_app) REFERENCES eco_apps(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.eco_plan_links add constraint eco_plan_links_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES leaders.participants(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.eco_quotas add constraint eco_quotas_app_fkey FOREIGN KEY (app) REFERENCES eco_apps(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.eco_tickets add constraint eco_tickets_app_fkey FOREIGN KEY (app) REFERENCES eco_apps(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.eco_tickets add constraint eco_tickets_member_id_fkey FOREIGN KEY (member_id) REFERENCES eco_members(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.eco_upgrade_requests add constraint eco_upgrade_requests_app_fkey FOREIGN KEY (app) REFERENCES eco_apps(key);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_links add constraint planner_links_owner_fkey FOREIGN KEY (owner) REFERENCES auth.users(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_links add constraint planner_links_project_id_fkey FOREIGN KEY (project_id) REFERENCES planner_projects(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_master_links add constraint planner_master_links_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_master_links add constraint planner_master_links_master_id_fkey FOREIGN KEY (master_id) REFERENCES planner_projects(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_master_links add constraint planner_master_links_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES planner_projects(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_plan_summaries add constraint planner_plan_summaries_project_id_fkey FOREIGN KEY (project_id) REFERENCES planner_projects(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_profiles add constraint planner_profiles_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES auth.users(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_profiles add constraint planner_profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_project_shares add constraint planner_project_shares_project_id_fkey FOREIGN KEY (project_id) REFERENCES planner_projects(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_project_shares add constraint planner_project_shares_shared_by_fkey FOREIGN KEY (shared_by) REFERENCES auth.users(id);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_project_shares add constraint planner_project_shares_shared_with_fkey FOREIGN KEY (shared_with) REFERENCES auth.users(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_projects add constraint planner_projects_owner_fkey FOREIGN KEY (owner) REFERENCES auth.users(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.planner_resources add constraint planner_resources_owner_fkey FOREIGN KEY (owner) REFERENCES auth.users(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.user_passkeys add constraint user_passkeys_registration_id_fkey FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE;
exception when duplicate_object then null; end $$;

CREATE INDEX IF NOT EXISTS admin_broadcast_recipients_person ON leaders.admin_broadcast_recipients USING btree (participant_id);

CREATE INDEX IF NOT EXISTS admin_broadcasts_recent ON leaders.admin_broadcasts USING btree (created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS agent_eval_runs_one_running ON leaders.agent_eval_runs USING btree ((true)) WHERE (status = 'running'::text);

CREATE INDEX IF NOT EXISTS agent_eval_runs_started_idx ON leaders.agent_eval_runs USING btree (started_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS assessments_one_in_progress ON leaders.assessments USING btree (participant_id, instrument_id) WHERE (status = 'in_progress'::text);

CREATE INDEX IF NOT EXISTS assessments_participant_idx ON leaders.assessments USING btree (participant_id, started_at DESC);

CREATE INDEX IF NOT EXISTS audit_log_actor_idx ON leaders.audit_log USING btree (actor);

CREATE INDEX IF NOT EXISTS audit_log_created_idx ON leaders.audit_log USING btree (created_at DESC);

CREATE INDEX IF NOT EXISTS audit_log_entity_action_idx ON leaders.audit_log USING btree (entity_id, action, created_at DESC);

CREATE INDEX IF NOT EXISTS audit_log_entity_idx ON leaders.audit_log USING btree (entity, entity_id, created_at DESC);

CREATE INDEX IF NOT EXISTS auth_sessions_participant_idx ON leaders.auth_sessions USING btree (participant_id);

CREATE INDEX IF NOT EXISTS book_comments_draft_idx ON leaders.book_comments USING btree (draft_key, created_at) WHERE (draft_key IS NOT NULL);

CREATE INDEX IF NOT EXISTS book_comments_module_idx ON leaders.book_comments USING btree (module_id, created_at);

CREATE INDEX IF NOT EXISTS book_comments_parent_idx ON leaders.book_comments USING btree (parent_id);

CREATE INDEX IF NOT EXISTS book_marks_module_idx ON leaders.book_marks USING btree (module_id);

CREATE INDEX IF NOT EXISTS book_marks_participant_idx ON leaders.book_marks USING btree (participant_id, created_at);

CREATE INDEX IF NOT EXISTS book_proposals_module_idx ON leaders.book_proposals USING btree (module_id, status);

CREATE INDEX IF NOT EXISTS book_proposals_status_idx ON leaders.book_proposals USING btree (status, updated_at DESC);

CREATE INDEX IF NOT EXISTS book_questions_module_idx ON leaders.book_questions USING btree (module_id) WHERE (module_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS book_questions_parent_idx ON leaders.book_questions USING btree (parent_id) WHERE (parent_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS book_questions_participant_idx ON leaders.book_questions USING btree (participant_id, created_at);

CREATE INDEX IF NOT EXISTS book_questions_waiting_idx ON leaders.book_questions USING btree (status, updated_at) WHERE (parent_id IS NULL);

CREATE INDEX IF NOT EXISTS capstone_ai_eval_items_eval_idx ON leaders.capstone_ai_eval_items USING btree (eval_id, status);

CREATE INDEX IF NOT EXISTS capstone_ai_evals_created_idx ON leaders.capstone_ai_evals USING btree (created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS capstone_assessments_one_ai ON leaders.capstone_assessments USING btree (version_id) WHERE (kind = 'ai'::text);

CREATE UNIQUE INDEX IF NOT EXISTS capstone_assessments_panel_close_once ON leaders.capstone_assessments USING btree (version_id) WHERE ((kind = 'panel'::text) AND (decision = 'panel_close'::text));

CREATE INDEX IF NOT EXISTS capstone_assessments_participant_idx ON leaders.capstone_assessments USING btree (participant_id, created_at);

CREATE INDEX IF NOT EXISTS capstone_assessments_version_idx ON leaders.capstone_assessments USING btree (version_id);

CREATE UNIQUE INDEX IF NOT EXISTS capstone_change_requests_one_open ON leaders.capstone_change_requests USING btree (participant_id) WHERE (status = 'open'::text);

CREATE INDEX IF NOT EXISTS capstone_change_requests_participant_idx ON leaders.capstone_change_requests USING btree (participant_id, created_at);

CREATE INDEX IF NOT EXISTS capstone_resets_participant_idx ON leaders.capstone_resets USING btree (participant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS capstone_second_opinions_expert_idx ON leaders.capstone_second_opinions USING btree (expert_id, status);

CREATE UNIQUE INDEX IF NOT EXISTS capstone_second_opinions_one_live ON leaders.capstone_second_opinions USING btree (participant_id) WHERE (status = ANY (ARRAY['open'::text, 'submitted'::text]));

CREATE INDEX IF NOT EXISTS capstone_second_opinions_participant_idx ON leaders.capstone_second_opinions USING btree (participant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS capstone_share_notes_owner ON leaders.capstone_share_notes USING btree (participant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS capstone_share_notes_share ON leaders.capstone_share_notes USING btree (share_id, created_at DESC);

CREATE INDEX IF NOT EXISTS capstone_shares_participant ON leaders.capstone_shares USING btree (participant_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS capstone_updates_checkpoint ON leaders.capstone_updates USING btree (participant_id, checkpoint) WHERE (checkpoint IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS capstone_versions_one_baseline ON leaders.capstone_versions USING btree (participant_id) WHERE ((kind = 'baseline'::text) AND (origin = ANY (ARRAY['auto'::text, 'rebuilt'::text])));

CREATE INDEX IF NOT EXISTS capstones_issued_fingerprint_idx ON leaders.capstones USING btree ((((snapshot -> 'issued'::text) ->> 'fingerprint'::text))) WHERE (status = 'approved'::text);

CREATE INDEX IF NOT EXISTS capstones_reviewed_idx ON leaders.capstones USING btree (status, reviewed_at);

CREATE INDEX IF NOT EXISTS capstones_status_idx ON leaders.capstones USING btree (status, submitted_at);

CREATE UNIQUE INDEX IF NOT EXISTS card_reopen_requests_one_pending ON leaders.card_reopen_requests USING btree (participant_id) WHERE (status = 'pending'::text);

CREATE INDEX IF NOT EXISTS card_reopen_requests_participant_idx ON leaders.card_reopen_requests USING btree (participant_id, created_at);

CREATE INDEX IF NOT EXISTS certificate_checks_ip_idx ON leaders.certificate_checks USING btree (ip, created_at DESC);

CREATE INDEX IF NOT EXISTS certificate_checks_serial_idx ON leaders.certificate_checks USING btree (serial, created_at DESC);

CREATE INDEX IF NOT EXISTS certificate_decision_log_participant_idx ON leaders.certificate_decision_log USING btree (participant_id, created_at);

CREATE UNIQUE INDEX IF NOT EXISTS certificates_one_valid ON leaders.certificates USING btree (participant_id, COALESCE((snapshot ->> 'program_id'::text), ''::text)) WHERE (status = 'valid'::text);

CREATE INDEX IF NOT EXISTS certificates_participant_idx ON leaders.certificates USING btree (participant_id);

CREATE INDEX IF NOT EXISTS chapter_notes_parent_idx ON leaders.chapter_notes USING btree (parent_id);

CREATE INDEX IF NOT EXISTS chapter_notes_participant_idx ON leaders.chapter_notes USING btree (participant_id);

CREATE INDEX IF NOT EXISTS chapter_notes_submission_idx ON leaders.chapter_notes USING btree (submission_id, created_at);

CREATE INDEX IF NOT EXISTS client_events_act_idx ON leaders.client_events USING btree (act, created_at);

CREATE INDEX IF NOT EXISTS client_events_created_idx ON leaders.client_events USING btree (created_at);

CREATE INDEX IF NOT EXISTS client_events_ip_idx ON leaders.client_events USING btree (ip_hash, created_at);

CREATE INDEX IF NOT EXISTS coaching_groups_cohort_group_idx ON leaders.coaching_groups USING btree (cohort_group_id) WHERE (cohort_group_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS coaching_groups_cohort_idx ON leaders.coaching_groups USING btree (cohort_id, starts_at);

CREATE INDEX IF NOT EXISTS coaching_groups_expert_idx ON leaders.coaching_groups USING btree (expert_id, starts_at) WHERE (expert_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS coaching_sessions_expert_idx ON leaders.coaching_sessions USING btree (expert_id);

CREATE UNIQUE INDEX IF NOT EXISTS coaching_sessions_group_member_uidx ON leaders.coaching_sessions USING btree (group_id, participant_id) WHERE (group_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS coaching_sessions_participant_idx ON leaders.coaching_sessions USING btree (participant_id, requirement_id);

CREATE INDEX IF NOT EXISTS coaching_sessions_status_idx ON leaders.coaching_sessions USING btree (status, starts_at);

CREATE INDEX IF NOT EXISTS cohort_experts_expert ON leaders.cohort_experts USING btree (expert_id);

CREATE UNIQUE INDEX IF NOT EXISTS cohort_experts_one_deputy ON leaders.cohort_experts USING btree (cohort_id) WHERE (team_role = 'deputy'::text);

CREATE INDEX IF NOT EXISTS cohort_group_members_group_idx ON leaders.cohort_group_members USING btree (group_id);

CREATE INDEX IF NOT EXISTS cohort_groups_advisor ON leaders.cohort_groups USING btree (advisor_expert_id) WHERE (advisor_expert_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS cohort_groups_cohort_idx ON leaders.cohort_groups USING btree (cohort_id, sort);

CREATE INDEX IF NOT EXISTS cohort_placements_org_idx ON leaders.cohort_placements USING btree (organization_id, outcome) WHERE (outcome = 'overflow'::text);

CREATE INDEX IF NOT EXISTS cohort_placements_participant_idx ON leaders.cohort_placements USING btree (participant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS cohort_snapshots_day_idx ON leaders.cohort_snapshots USING btree (day DESC);

CREATE INDEX IF NOT EXISTS cohorts_advisor ON leaders.cohorts USING btree (advisor_expert_id);

CREATE UNIQUE INDEX IF NOT EXISTS cohorts_one_default ON leaders.cohorts USING btree ((true)) WHERE is_default;

CREATE UNIQUE INDEX IF NOT EXISTS cohorts_one_intake ON leaders.cohorts USING btree (organization_id) WHERE is_intake;

CREATE INDEX IF NOT EXISTS cohorts_org_idx ON leaders.cohorts USING btree (organization_id, status);

CREATE INDEX IF NOT EXISTS consent_events_subject ON leaders.consent_events USING btree (subject, subject_id, created_at DESC);

CREATE INDEX IF NOT EXISTS content_items_order_idx ON leaders.content_items USING btree (dimension, sort);

CREATE INDEX IF NOT EXISTS conversation_messages_conv_idx ON leaders.conversation_messages USING btree (conversation_id, id);

CREATE INDEX IF NOT EXISTS conversation_messages_created_idx ON leaders.conversation_messages USING btree (created_at DESC);

CREATE INDEX IF NOT EXISTS conversations_created_idx ON leaders.conversations USING btree (created_at DESC);

CREATE INDEX IF NOT EXISTS conversations_expires_idx ON leaders.conversations USING btree (expires_at) WHERE (contact_request_id IS NULL);

CREATE INDEX IF NOT EXISTS conversations_handoff_idx ON leaders.conversations USING btree (handoff_at DESC) WHERE (handoff_at IS NOT NULL);

CREATE INDEX IF NOT EXISTS conversations_ip_created_idx ON leaders.conversations USING btree (ip, created_at DESC);

CREATE INDEX IF NOT EXISTS coordinator_challenges_email_idx ON leaders.coordinator_challenges USING btree (email, created_at DESC);

CREATE INDEX IF NOT EXISTS coordinator_sessions_coord_idx ON leaders.coordinator_sessions USING btree (coordinator_id);

CREATE INDEX IF NOT EXISTS cron_runs_job_idx ON leaders.cron_runs USING btree (job, started_at DESC);

CREATE INDEX IF NOT EXISTS document_checks_ip_idx ON leaders.document_checks USING btree (ip, created_at DESC);

CREATE INDEX IF NOT EXISTS email_challenges_email_created_idx ON leaders.email_challenges USING btree (email, created_at DESC);

CREATE INDEX IF NOT EXISTS email_challenges_email_idx ON leaders.email_challenges USING btree (lower(email), created_at DESC);

CREATE INDEX IF NOT EXISTS email_challenges_ip_created_idx ON leaders.email_challenges USING btree (ip, created_at DESC);

CREATE INDEX IF NOT EXISTS enrollments_cohort_idx ON leaders.enrollments USING btree (cohort_id);

CREATE UNIQUE INDEX IF NOT EXISTS enrollments_one_active ON leaders.enrollments USING btree (participant_id) WHERE (status <> 'withdrawn'::text);

CREATE UNIQUE INDEX IF NOT EXISTS entitlements_one_live ON leaders.entitlements USING btree (participant_id, item) WHERE (revoked_at IS NULL);

CREATE INDEX IF NOT EXISTS entitlements_organization_idx ON leaders.entitlements USING btree (organization_id) WHERE (organization_id IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS erasure_requests_one_pending ON leaders.erasure_requests USING btree (participant_id) WHERE (status = 'pending'::text);

CREATE INDEX IF NOT EXISTS erasure_requests_status ON leaders.erasure_requests USING btree (status, created_at);

CREATE INDEX IF NOT EXISTS expert_challenges_email_idx ON leaders.expert_challenges USING btree (email, created_at DESC);

CREATE INDEX IF NOT EXISTS expert_ratings_expert_idx ON leaders.expert_ratings USING btree (expert_id, direction);

CREATE INDEX IF NOT EXISTS expert_ratings_participant_idx ON leaders.expert_ratings USING btree (participant_id);

CREATE UNIQUE INDEX IF NOT EXISTS expert_ratings_request_uq ON leaders.expert_ratings USING btree (direction, request_id) WHERE (request_id IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS expert_ratings_session_uq ON leaders.expert_ratings USING btree (direction, session_id) WHERE (session_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS expert_requests_expert_idx ON leaders.expert_requests USING btree (expert_id);

CREATE UNIQUE INDEX IF NOT EXISTS expert_requests_live_idx ON leaders.expert_requests USING btree (participant_id, role) WHERE (status = ANY (ARRAY['open'::text, 'offered'::text, 'accepted'::text]));

CREATE INDEX IF NOT EXISTS expert_requests_status_idx ON leaders.expert_requests USING btree (status, expires_at);

CREATE UNIQUE INDEX IF NOT EXISTS expert_requests_token_idx ON leaders.expert_requests USING btree (offer_token_hash) WHERE (offer_token_hash IS NOT NULL);

CREATE INDEX IF NOT EXISTS experts_status_idx ON leaders.experts USING btree (status);

CREATE INDEX IF NOT EXISTS feedback_cycles_status ON leaders.feedback_cycles USING btree (status, closes_at);

CREATE INDEX IF NOT EXISTS final_evaluations_status_idx ON leaders.final_evaluations USING btree (status);

CREATE UNIQUE INDEX IF NOT EXISTS guidance_eval_runs_one_running ON leaders.guidance_eval_runs USING btree ((true)) WHERE (status = 'running'::text);

CREATE INDEX IF NOT EXISTS guidance_eval_runs_started_idx ON leaders.guidance_eval_runs USING btree (started_at DESC);

CREATE INDEX IF NOT EXISTS guidance_eval_sets_created_idx ON leaders.guidance_eval_sets USING btree (created_at DESC);

CREATE INDEX IF NOT EXISTS guidance_messages_created_idx ON leaders.guidance_messages USING btree (created_at);

CREATE INDEX IF NOT EXISTS guidance_messages_participant_idx ON leaders.guidance_messages USING btree (participant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS guide_answer_versions_answer_idx ON leaders.guide_answer_versions USING btree (answer_id);

CREATE INDEX IF NOT EXISTS guide_answers_status_idx ON leaders.guide_answers USING btree (status);

CREATE INDEX IF NOT EXISTS hall_presence_last_seen_idx ON leaders.hall_presence USING btree (last_seen);

CREATE INDEX IF NOT EXISTS hall_sessions_cohort_idx ON leaders.hall_sessions USING btree (cohort_id, stage);

CREATE UNIQUE INDEX IF NOT EXISTS hall_sessions_one_open ON leaders.hall_sessions USING btree (cohort_id) WHERE (stage <> 'closed'::text);

CREATE INDEX IF NOT EXISTS handbook_exports_participant_idx ON leaders.handbook_exports USING btree (participant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS handbook_views_participant_idx ON leaders.handbook_views USING btree (participant_id, viewed_at DESC);

CREATE INDEX IF NOT EXISTS idempotency_keys_created_idx ON leaders.idempotency_keys USING btree (created_at);

CREATE INDEX IF NOT EXISTS katon_answers_sentence_idx ON leaders.katon_answers USING btree (sentence_id);

CREATE INDEX IF NOT EXISTS katon_sentences_topic_idx ON leaders.katon_sentences USING btree (topic_id, sort);

CREATE INDEX IF NOT EXISTS lab_attempts_participant_idx ON leaders.lab_attempts USING btree (participant_id, item_id);

CREATE INDEX IF NOT EXISTS lab_grants_org_idx ON leaders.lab_grants USING btree (organization_id);

CREATE INDEX IF NOT EXISTS lab_grants_participant_idx ON leaders.lab_grants USING btree (participant_id);

CREATE UNIQUE INDEX IF NOT EXISTS lab_grants_target_idx ON leaders.lab_grants USING btree (COALESCE(organization_id, participant_id), COALESCE(item_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE INDEX IF NOT EXISTS learning_models_capstone_idx ON leaders.learning_models USING btree (capstone_sort) WHERE (capstone_sort IS NOT NULL);

CREATE INDEX IF NOT EXISTS level_proofs_assessment_idx ON leaders.level_proofs USING btree (assessment_id);

CREATE INDEX IF NOT EXISTS level_proofs_waiting_idx ON leaders.level_proofs USING btree (status, submitted_at) WHERE ((status <> 'confirmed'::text) OR (objected_at IS NOT NULL));

CREATE INDEX IF NOT EXISTS mail_events_ref ON leaders.mail_events USING btree (ref) WHERE (ref IS NOT NULL);

CREATE INDEX IF NOT EXISTS mail_events_to_hash_idx ON leaders.mail_events USING btree (to_hash, created_at DESC) WHERE (to_hash IS NOT NULL);

CREATE INDEX IF NOT EXISTS mail_events_window ON leaders.mail_events USING btree (created_at DESC, status, kind);

CREATE INDEX IF NOT EXISTS mail_queue_pending ON leaders.mail_queue USING btree (created_at) WHERE ((sent_at IS NULL) AND (gave_up_at IS NULL));

CREATE INDEX IF NOT EXISTS mail_queue_pending_idx ON leaders.mail_queue USING btree (created_at) WHERE ((sent_at IS NULL) AND (gave_up_at IS NULL));

CREATE INDEX IF NOT EXISTS mail_queue_waiting_kind_idx ON leaders.mail_queue USING btree (kind DESC, created_at) WHERE ((sent_at IS NULL) AND (gave_up_at IS NULL));

CREATE INDEX IF NOT EXISTS model_submissions_digest_idx ON leaders.model_submissions USING btree (submitted_at) WHERE (status = 'submitted'::text);

CREATE INDEX IF NOT EXISTS model_submissions_status_idx ON leaders.model_submissions USING btree (status);

CREATE INDEX IF NOT EXISTS nudges_person ON leaders.nudges USING btree (participant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS nudges_sender ON leaders.nudges USING btree (sender, created_at DESC);

CREATE INDEX IF NOT EXISTS org_coordinators_email_idx ON leaders.org_coordinators USING btree (email);

CREATE UNIQUE INDEX IF NOT EXISTS org_coordinators_org_email_uniq ON leaders.org_coordinators USING btree (organization_id, lower(email));

CREATE INDEX IF NOT EXISTS org_coordinators_org_idx ON leaders.org_coordinators USING btree (organization_id);

CREATE INDEX IF NOT EXISTS organizations_domains_gin ON leaders.organizations USING gin (domains);

CREATE UNIQUE INDEX IF NOT EXISTS organizations_invite_uniq ON leaders.organizations USING btree (lower(invite_code)) WHERE (invite_code IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS organizations_name_uniq ON leaders.organizations USING btree (lower(name));

CREATE INDEX IF NOT EXISTS panel_assignments_due_idx ON leaders.panel_assignments USING btree (due_date) WHERE (status = 'assigned'::text);

CREATE INDEX IF NOT EXISTS panel_assignments_expert_idx ON leaders.panel_assignments USING btree (expert_id, status);

CREATE UNIQUE INDEX IF NOT EXISTS panel_assignments_one_live ON leaders.panel_assignments USING btree (version_id, expert_id) WHERE (status = ANY (ARRAY['assigned'::text, 'submitted'::text]));

CREATE INDEX IF NOT EXISTS panel_assignments_participant_idx ON leaders.panel_assignments USING btree (participant_id);

CREATE INDEX IF NOT EXISTS panel_assignments_version_idx ON leaders.panel_assignments USING btree (version_id);

CREATE INDEX IF NOT EXISTS panel_members_expert_idx ON leaders.panel_members USING btree (expert_id);

CREATE UNIQUE INDEX IF NOT EXISTS participant_emails_email_uniq ON leaders.participant_emails USING btree (lower(email));

CREATE INDEX IF NOT EXISTS participant_emails_participant_idx ON leaders.participant_emails USING btree (participant_id);

CREATE INDEX IF NOT EXISTS participant_followups_author_idx ON leaders.participant_followups USING btree (author, due_on);

CREATE INDEX IF NOT EXISTS participant_followups_participant_idx ON leaders.participant_followups USING btree (participant_id);

CREATE UNIQUE INDEX IF NOT EXISTS participant_mail_prefs_coordinator_key ON leaders.participant_mail_prefs USING btree (coordinator_id);

CREATE UNIQUE INDEX IF NOT EXISTS participant_mail_prefs_expert_key ON leaders.participant_mail_prefs USING btree (expert_id);

CREATE UNIQUE INDEX IF NOT EXISTS participant_mail_prefs_participant_key ON leaders.participant_mail_prefs USING btree (participant_id);

CREATE INDEX IF NOT EXISTS participant_merge_rows_merge_idx ON leaders.participant_merge_rows USING btree (merge_id);

CREATE INDEX IF NOT EXISTS participant_merges_merged_idx ON leaders.participant_merges USING btree (merged_id);

CREATE INDEX IF NOT EXISTS participant_notifications_by_about ON leaders.participant_notifications USING btree (about_participant_id) WHERE (about_participant_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS participant_notifications_by_coordinator ON leaders.participant_notifications USING btree (coordinator_id, created_at DESC) WHERE (coordinator_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS participant_notifications_by_expert ON leaders.participant_notifications USING btree (expert_id, created_at DESC) WHERE (expert_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS participant_notifications_by_participant ON leaders.participant_notifications USING btree (participant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS participant_notifications_by_ref ON leaders.participant_notifications USING btree (ref) WHERE ((ref IS NOT NULL) AND (resolved_at IS NULL));

CREATE INDEX IF NOT EXISTS participant_notifications_mail_held ON leaders.participant_notifications USING btree (expert_id, created_at) WHERE ((mail_held_at IS NOT NULL) AND (mail_done_at IS NULL));

CREATE UNIQUE INDEX IF NOT EXISTS participant_observations_once ON leaders.participant_observations USING btree (participant_id, code, ref) WHERE (code IS NOT NULL);

CREATE INDEX IF NOT EXISTS participant_observations_person ON leaders.participant_observations USING btree (participant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS participant_requirements_status_idx ON leaders.participant_requirements USING btree (status);

CREATE INDEX IF NOT EXISTS participant_track_history_by_participant ON leaders.participant_track_history USING btree (participant_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS participants_email_uniq ON leaders.participants USING btree (lower(email));

CREATE INDEX IF NOT EXISTS participants_merged_into_idx ON leaders.participants USING btree (merged_into) WHERE (merged_into IS NOT NULL);

CREATE INDEX IF NOT EXISTS participants_org_idx ON leaders.participants USING btree (organization_id);

CREATE INDEX IF NOT EXISTS participants_person_idx ON leaders.participants USING btree (person_id) WHERE (person_id IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS participants_phone_key_uniq ON leaders.participants USING btree ((
CASE
    WHEN (regexp_replace(regexp_replace(translate(COALESCE(phone, ''::text), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'::text, '01234567890123456789'::text), '[^0-9]'::text, ''::text, 'g'::text), '^00'::text, ''::text) ~ '^05[0-9]{8}$'::text) THEN ('966'::text || substr(regexp_replace(regexp_replace(translate(COALESCE(phone, ''::text), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'::text, '01234567890123456789'::text), '[^0-9]'::text, ''::text, 'g'::text), '^00'::text, ''::text), 2))
    WHEN (regexp_replace(regexp_replace(translate(COALESCE(phone, ''::text), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'::text, '01234567890123456789'::text), '[^0-9]'::text, ''::text, 'g'::text), '^00'::text, ''::text) ~ '^5[0-9]{8}$'::text) THEN ('966'::text || regexp_replace(regexp_replace(translate(COALESCE(phone, ''::text), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'::text, '01234567890123456789'::text), '[^0-9]'::text, ''::text, 'g'::text), '^00'::text, ''::text))
    ELSE regexp_replace(regexp_replace(translate(COALESCE(phone, ''::text), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'::text, '01234567890123456789'::text), '[^0-9]'::text, ''::text, 'g'::text), '^00'::text, ''::text)
END)) WHERE ((NOT is_demo) AND (status <> ALL (ARRAY['suspended'::text, 'withdrawn'::text])) AND (length(regexp_replace(regexp_replace(translate(COALESCE(phone, ''::text), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'::text, '01234567890123456789'::text), '[^0-9]'::text, ''::text, 'g'::text), '^00'::text, ''::text)) >= 8));

CREATE INDEX IF NOT EXISTS participants_status_idx ON leaders.participants USING btree (status);

CREATE INDEX IF NOT EXISTS passkeys_participant_idx ON leaders.passkeys USING btree (participant_id);

CREATE INDEX IF NOT EXISTS payment_events_payment ON leaders.payment_events USING btree (payment_id);

CREATE INDEX IF NOT EXISTS payment_events_time ON leaders.payment_events USING btree (received_at DESC);

CREATE INDEX IF NOT EXISTS payments_email_idx ON leaders.payments USING btree (email);

CREATE INDEX IF NOT EXISTS payments_order ON leaders.payments USING btree (order_id);

CREATE INDEX IF NOT EXISTS payments_participant ON leaders.payments USING btree (participant_id);

CREATE INDEX IF NOT EXISTS payments_status ON leaders.payments USING btree (status, created_at DESC);

CREATE INDEX IF NOT EXISTS peer_answers_author_idx ON leaders.peer_answers USING btree (author_id, status);

CREATE INDEX IF NOT EXISTS peer_answers_request_idx ON leaders.peer_answers USING btree (request_id, created_at);

CREATE INDEX IF NOT EXISTS peer_requests_cohort_idx ON leaders.peer_requests USING btree (cohort_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS peer_requests_participant_idx ON leaders.peer_requests USING btree (participant_id);

CREATE INDEX IF NOT EXISTS points_ledger_participant ON leaders.points_ledger USING btree (participant_id);

CREATE INDEX IF NOT EXISTS program_milestones_program_idx ON leaders.program_milestones USING btree (program_id, sort);

CREATE UNIQUE INDEX IF NOT EXISTS programs_one_default ON leaders.programs USING btree ((true)) WHERE is_default;

CREATE INDEX IF NOT EXISTS public_profile_checks_ip ON leaders.public_profile_checks USING btree (ip_hash, created_at);

CREATE INDEX IF NOT EXISTS questions_instrument_core_idx ON leaders.questions USING btree (instrument_id, core);

CREATE INDEX IF NOT EXISTS questions_instrument_idx ON leaders.questions USING btree (instrument_id, dimension, sort);

CREATE INDEX IF NOT EXISTS raters_awaiting ON leaders.raters USING btree (participant_id) WHERE (status = 'awaiting'::text);

CREATE UNIQUE INDEX IF NOT EXISTS raters_cycle_email_key ON leaders.raters USING btree (cycle_id, email) WHERE (cycle_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS raters_cycle_idx ON leaders.raters USING btree (cycle_id) WHERE (cycle_id IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS raters_impact_current_key ON leaders.raters USING btree (participant_id, email, phase) WHERE ((cycle_id IS NULL) AND (superseded_at IS NULL));

CREATE INDEX IF NOT EXISTS raters_participant_idx ON leaders.raters USING btree (participant_id);

CREATE INDEX IF NOT EXISTS raters_token_hashes_gin ON leaders.raters USING gin (token_hashes);

CREATE INDEX IF NOT EXISTS reports_organization_idx ON leaders.reports USING btree (organization_id);

CREATE INDEX IF NOT EXISTS reports_participant_idx ON leaders.reports USING btree (participant_id);

CREATE INDEX IF NOT EXISTS sponsor_code_uses_participant_idx ON leaders.sponsor_code_uses USING btree (participant_id);

CREATE UNIQUE INDEX IF NOT EXISTS sponsor_codes_code_uidx ON leaders.sponsor_codes USING btree (code);

CREATE INDEX IF NOT EXISTS sponsor_codes_org_idx ON leaders.sponsor_codes USING btree (organization_id, created_at);

CREATE UNIQUE INDEX IF NOT EXISTS sponsor_requests_one_pending ON leaders.sponsor_requests USING btree (participant_id) WHERE (status = 'pending'::text);

CREATE INDEX IF NOT EXISTS sponsor_requests_status ON leaders.sponsor_requests USING btree (status, created_at DESC);

CREATE INDEX IF NOT EXISTS sprint_pulse_program_idx ON leaders.sprint_pulse USING btree (program_id, stage_key);

CREATE INDEX IF NOT EXISTS stage_requirements_program_idx ON leaders.stage_requirements USING btree (program_id, stage_key, sort);

CREATE INDEX IF NOT EXISTS stage_requirements_stage_idx ON leaders.stage_requirements USING btree (stage_key, sort);

CREATE INDEX IF NOT EXISTS sus_responses_role ON leaders.sus_responses USING btree (role, answered_at);

CREATE INDEX IF NOT EXISTS workshop_attendance_participant_idx ON leaders.workshop_attendance USING btree (participant_id);

CREATE INDEX IF NOT EXISTS workshop_commitments_due ON leaders.workshop_commitments USING btree (created_at) WHERE ((reviewed_at IS NULL) AND (reminded_at IS NULL));

CREATE INDEX IF NOT EXISTS workshop_scan_receipts_expires_idx ON leaders.workshop_scan_receipts USING btree (expires_at);

CREATE INDEX IF NOT EXISTS workshop_scan_receipts_ip_idx ON leaders.workshop_scan_receipts USING btree (ip_hash, created_at);

CREATE INDEX IF NOT EXISTS workshop_scan_receipts_session_idx ON leaders.workshop_scan_receipts USING btree (session_id, created_at);

CREATE INDEX IF NOT EXISTS workshop_sessions_cohort_idx ON leaders.workshop_sessions USING btree (cohort_id);

CREATE UNIQUE INDEX IF NOT EXISTS workshop_sessions_day_uidx ON leaders.workshop_sessions USING btree (cohort_id, requirement_id, COALESCE(group_id, '00000000-0000-0000-0000-000000000000'::uuid), day_key) WHERE (day_key IS NOT NULL);

CREATE INDEX IF NOT EXISTS workshop_sessions_expert_idx ON leaders.workshop_sessions USING btree (expert_id) WHERE (expert_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS workshop_sessions_group_idx ON leaders.workshop_sessions USING btree (group_id) WHERE (group_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS workshop_sessions_req_idx ON leaders.workshop_sessions USING btree (requirement_id, starts_at);

CREATE INDEX IF NOT EXISTS admin_passkeys_admin_idx ON public.admin_passkeys USING btree (admin_id);

CREATE INDEX IF NOT EXISTS admin_step_ups_admin_idx ON public.admin_step_ups USING btree (admin_id, created_at DESC);

CREATE INDEX IF NOT EXISTS admin_step_ups_session_idx ON public.admin_step_ups USING btree (session_hash, purpose) WHERE (consumed_at IS NULL);

CREATE UNIQUE INDEX IF NOT EXISTS admin_step_ups_totp_once ON public.admin_step_ups USING btree (admin_id, totp_step) WHERE (totp_step IS NOT NULL);

CREATE INDEX IF NOT EXISTS api_sessions_expires_idx ON public.api_sessions USING btree (expires_at);

CREATE INDEX IF NOT EXISTS contact_requests_created_idx ON public.contact_requests USING btree (created_at DESC);

CREATE INDEX IF NOT EXISTS contact_requests_ip_created_idx ON public.contact_requests USING btree (ip, created_at DESC);

CREATE INDEX IF NOT EXISTS eco_tickets_member_idx ON public.eco_tickets USING btree (member_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS eco_upgrade_requests_one_pending ON public.eco_upgrade_requests USING btree (email, app) WHERE (status = 'pending'::text);

CREATE INDEX IF NOT EXISTS email_otps_ip_day ON public.email_otps USING btree (ip, created_at) WHERE (ip IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_audit_log_action ON public.admin_audit_log USING btree (action);

CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON public.admin_audit_log USING btree (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON public.admin_audit_log USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_contact_requests_created_at ON public.contact_requests USING btree (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_contact_requests_email ON public.contact_requests USING btree (email);

CREATE INDEX IF NOT EXISTS idx_contact_requests_product ON public.contact_requests USING btree (product);

CREATE INDEX IF NOT EXISTS idx_contact_requests_status ON public.contact_requests USING btree (status);

CREATE INDEX IF NOT EXISTS idx_email_otps_email ON public.email_otps USING btree (email);

CREATE INDEX IF NOT EXISTS idx_email_otps_expires ON public.email_otps USING btree (expires_at);

CREATE INDEX IF NOT EXISTS idx_planner_links_project ON public.planner_links USING btree (project_id);

CREATE INDEX IF NOT EXISTS idx_planner_links_source ON public.planner_links USING btree (source, external_id);

CREATE INDEX IF NOT EXISTS idx_planner_projects_owner_updated ON public.planner_projects USING btree (owner, updated DESC);

CREATE INDEX IF NOT EXISTS idx_process_details_key ON public.process_details USING btree (process_key);

CREATE INDEX IF NOT EXISTS idx_process_details_track ON public.process_details USING btree (track_id);

CREATE INDEX IF NOT EXISTS idx_reports_created ON public.reports USING btree (created_at);

CREATE INDEX IF NOT EXISTS idx_reports_reg ON public.reports USING btree (registration_id);

CREATE INDEX IF NOT EXISTS page_views_created_idx ON public.page_views USING btree (created_at DESC);

CREATE INDEX IF NOT EXISTS page_views_site_path_idx ON public.page_views USING btree (site, path);

CREATE INDEX IF NOT EXISTS page_views_visit_idx ON public.page_views USING btree (visit_id);

CREATE INDEX IF NOT EXISTS planner_login_otps_ip_idx ON public.planner_login_otps USING btree (ip_address, created_at);

CREATE INDEX IF NOT EXISTS planner_master_links_plan_idx ON public.planner_master_links USING btree (plan_id);

CREATE INDEX IF NOT EXISTS planner_projects_updated_idx ON public.planner_projects USING btree (owner, updated DESC);

CREATE INDEX IF NOT EXISTS planner_resources_updated_idx ON public.planner_resources USING btree (owner, updated DESC);

CREATE INDEX IF NOT EXISTS planner_shares_with_idx ON public.planner_project_shares USING btree (shared_with);

CREATE INDEX IF NOT EXISTS totp_attempts_email_created_idx ON public.totp_attempts USING btree (email, created_at);

CREATE INDEX IF NOT EXISTS user_passkeys_reg_idx ON public.user_passkeys USING btree (registration_id);

CREATE INDEX IF NOT EXISTS webauthn_challenges_created_idx ON public.webauthn_challenges USING btree (created_at);

alter table leaders.action_timings enable row level security;

alter table leaders.admin_broadcast_recipients enable row level security;

alter table leaders.admin_broadcasts enable row level security;

alter table leaders.admin_calendar_links enable row level security;

alter table leaders.admin_cohort_visits enable row level security;

alter table leaders.agent_eval_results enable row level security;

alter table leaders.agent_eval_runs enable row level security;

alter table leaders.agent_settings enable row level security;

alter table leaders.agent_spend_daily enable row level security;

alter table leaders.agreement_confirmations enable row level security;

alter table leaders.app_settings enable row level security;

alter table leaders.assessment_answers enable row level security;

alter table leaders.assessment_results enable row level security;

alter table leaders.assessments enable row level security;

alter table leaders.audit_log enable row level security;

alter table leaders.auth_sessions enable row level security;

alter table leaders.book_comments enable row level security;

alter table leaders.book_marks enable row level security;

alter table leaders.book_proposals enable row level security;

alter table leaders.book_questions enable row level security;

alter table leaders.capstone_ai_eval_items enable row level security;

alter table leaders.capstone_ai_evals enable row level security;

alter table leaders.capstone_assessments enable row level security;

alter table leaders.capstone_change_requests enable row level security;

alter table leaders.capstone_resets enable row level security;

alter table leaders.capstone_second_opinions enable row level security;

alter table leaders.capstone_share_notes enable row level security;

alter table leaders.capstone_shares enable row level security;

alter table leaders.capstone_updates enable row level security;

alter table leaders.capstone_versions enable row level security;

alter table leaders.capstones enable row level security;

alter table leaders.card_reopen_requests enable row level security;

alter table leaders.certificate_checks enable row level security;

alter table leaders.certificate_decision_log enable row level security;

alter table leaders.certificate_settings enable row level security;

alter table leaders.certificates enable row level security;

alter table leaders.chapter_notes enable row level security;

alter table leaders.client_events enable row level security;

alter table leaders.coaching_groups enable row level security;

alter table leaders.coaching_sessions enable row level security;

alter table leaders.cohort_experts enable row level security;

alter table leaders.cohort_group_members enable row level security;

alter table leaders.cohort_groups enable row level security;

alter table leaders.cohort_panels enable row level security;

alter table leaders.cohort_placements enable row level security;

alter table leaders.cohort_roles enable row level security;

alter table leaders.cohort_snapshots enable row level security;

alter table leaders.cohorts enable row level security;

alter table leaders.consent_events enable row level security;

alter table leaders.content_items enable row level security;

alter table leaders.content_patches enable row level security;

alter table leaders.content_progress enable row level security;

alter table leaders.content_releases enable row level security;

alter table leaders.conversation_messages enable row level security;

alter table leaders.conversations enable row level security;

alter table leaders.coordinator_challenges enable row level security;

alter table leaders.coordinator_sessions enable row level security;

alter table leaders.cron_runs enable row level security;

alter table leaders.demo_links enable row level security;

alter table leaders.dimensions enable row level security;

alter table leaders.document_checks enable row level security;

alter table leaders.email_challenges enable row level security;

alter table leaders.enrollments enable row level security;

alter table leaders.entitlements enable row level security;

alter table leaders.erasure_requests enable row level security;

alter table leaders.expert_challenges enable row level security;

alter table leaders.expert_ratings enable row level security;

alter table leaders.expert_requests enable row level security;

alter table leaders.expert_sessions enable row level security;

alter table leaders.experts enable row level security;

alter table leaders.feedback_cycles enable row level security;

alter table leaders.feedback_org_averages enable row level security;

alter table leaders.final_evaluations enable row level security;

alter table leaders.grid_cells enable row level security;

alter table leaders.guidance_eval_results enable row level security;

alter table leaders.guidance_eval_runs enable row level security;

alter table leaders.guidance_eval_sets enable row level security;

alter table leaders.guidance_messages enable row level security;

alter table leaders.guidance_spend_daily enable row level security;

alter table leaders.guidance_transcript_grants enable row level security;

alter table leaders.guide_answer_versions enable row level security;

alter table leaders.guide_answers enable row level security;

alter table leaders.hall_presence enable row level security;

alter table leaders.hall_sessions enable row level security;

alter table leaders.handbook_exports enable row level security;

alter table leaders.handbook_modules enable row level security;

alter table leaders.handbook_progress enable row level security;

alter table leaders.handbook_views enable row level security;

alter table leaders.idempotency_keys enable row level security;

alter table leaders.instruments enable row level security;

alter table leaders.journey_stages enable row level security;

alter table leaders.katon_answers enable row level security;

alter table leaders.katon_sentences enable row level security;

alter table leaders.katon_topics enable row level security;

alter table leaders.lab_attempts enable row level security;

alter table leaders.lab_grants enable row level security;

alter table leaders.lab_items enable row level security;

alter table leaders.learning_models enable row level security;

alter table leaders.level_proofs enable row level security;

alter table leaders.levels enable row level security;

alter table leaders.mail_events enable row level security;

alter table leaders.mail_queue enable row level security;

alter table leaders.model_submissions enable row level security;

alter table leaders.nudges enable row level security;

alter table leaders.ops_status enable row level security;

alter table leaders.org_coordinators enable row level security;

alter table leaders.organizations enable row level security;

alter table leaders.panel_assignments enable row level security;

alter table leaders.panel_members enable row level security;

alter table leaders.participant_calendar_links enable row level security;

alter table leaders.participant_due_extensions enable row level security;

alter table leaders.participant_emails enable row level security;

alter table leaders.participant_followups enable row level security;

alter table leaders.participant_mail_prefs enable row level security;

alter table leaders.participant_merge_rows enable row level security;

alter table leaders.participant_merges enable row level security;

alter table leaders.participant_milestones enable row level security;

alter table leaders.participant_new_items enable row level security;

alter table leaders.participant_notifications enable row level security;

alter table leaders.participant_observations enable row level security;

alter table leaders.participant_requirements enable row level security;

alter table leaders.participant_stage_overrides enable row level security;

alter table leaders.participant_track_history enable row level security;

alter table leaders.participants enable row level security;

alter table leaders.passkeys enable row level security;

alter table leaders.payment_events enable row level security;

alter table leaders.payment_settings enable row level security;

alter table leaders.payments enable row level security;

alter table leaders.peer_answers enable row level security;

alter table leaders.peer_requests enable row level security;

alter table leaders.placement_model enable row level security;

alter table leaders.placements enable row level security;

alter table leaders.points_ledger enable row level security;

alter table leaders.program_milestones enable row level security;

alter table leaders.program_versions enable row level security;

alter table leaders.programs enable row level security;

alter table leaders.public_profile_checks enable row level security;

alter table leaders.public_profiles enable row level security;

alter table leaders.questions enable row level security;

alter table leaders.raters enable row level security;

alter table leaders.reading_progress enable row level security;

alter table leaders.reports enable row level security;

alter table leaders.schema_migrations enable row level security;

alter table leaders.service_unlocks enable row level security;

alter table leaders.slack_threads enable row level security;

alter table leaders.sponsor_code_uses enable row level security;

alter table leaders.sponsor_codes enable row level security;

alter table leaders.sponsor_requests enable row level security;

alter table leaders.sprint_pulse enable row level security;

alter table leaders.stage_requirements enable row level security;

alter table leaders.sus_responses enable row level security;

alter table leaders.tool_pages enable row level security;

alter table leaders.track_profiles enable row level security;

alter table leaders.tracks enable row level security;

alter table leaders.video_progress enable row level security;

alter table leaders.webauthn_challenges enable row level security;

alter table leaders.workshop_attendance enable row level security;

alter table leaders.workshop_commitments enable row level security;

alter table leaders.workshop_scan_receipts enable row level security;

alter table leaders.workshop_sessions enable row level security;

alter table public.admin_audit_log enable row level security;

alter table public.admin_passkeys enable row level security;

alter table public.admin_role_permissions enable row level security;

alter table public.admin_roles enable row level security;

alter table public.admin_step_ups enable row level security;

alter table public.admin_users enable row level security;

alter table public.analytics_crawl_daily enable row level security;

alter table public.analytics_rejections enable row level security;

alter table public.analytics_rollup enable row level security;

alter table public.analytics_salts enable row level security;

alter table public.api_sessions enable row level security;

alter table public.app_content enable row level security;

alter table public.contact_requests enable row level security;

alter table public.eco_apps enable row level security;

alter table public.eco_grants enable row level security;

alter table public.eco_links enable row level security;

alter table public.eco_members enable row level security;

alter table public.eco_plan_links enable row level security;

alter table public.eco_quotas enable row level security;

alter table public.eco_tickets enable row level security;

alter table public.eco_upgrade_requests enable row level security;

alter table public.email_otps enable row level security;

alter table public.mail_log enable row level security;

alter table public.page_views enable row level security;

alter table public.page_views_edge_budget enable row level security;

alter table public.planner_heartbeat enable row level security;

alter table public.planner_links enable row level security;

alter table public.planner_login_otps enable row level security;

alter table public.planner_master_links enable row level security;

alter table public.planner_otp_attempts enable row level security;

alter table public.planner_plan_summaries enable row level security;

alter table public.planner_profiles enable row level security;

alter table public.planner_project_shares enable row level security;

alter table public.planner_projects enable row level security;

alter table public.planner_resources enable row level security;

alter table public.process_details enable row level security;

alter table public.registrations enable row level security;

alter table public.reports enable row level security;

alter table public.totp_attempts enable row level security;

alter table public.user_passkeys enable row level security;

alter table public.webauthn_challenges enable row level security;

CREATE OR REPLACE FUNCTION leaders.action_timings_add(p_rows jsonb)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  insert into leaders.action_timings as t (hour, action, n, errors, sum_ms, max_ms, over_800, over_1500, over_3000, cold, cold_ms, db_n, db_ms, db_max)
  select date_trunc('hour', r.hour), left(r.action, 80), greatest(r.n, 0), greatest(r.errors, 0), greatest(r.sum_ms, 0), greatest(r.max_ms, 0),
         greatest(r.over_800, 0), greatest(r.over_1500, 0), greatest(r.over_3000, 0), greatest(r.cold, 0), greatest(r.cold_ms, 0),
         greatest(r.db_n, 0), greatest(r.db_ms, 0), greatest(r.db_max, 0)
  from jsonb_to_recordset(p_rows) as r(hour timestamptz, action text, n integer, errors integer, sum_ms bigint, max_ms integer,
                                       over_800 integer, over_1500 integer, over_3000 integer, cold integer, cold_ms bigint,
                                       db_n bigint, db_ms bigint, db_max integer)
  where r.action is not null and r.action <> '' and r.hour is not null
  on conflict (hour, action) do update set
    n = t.n + excluded.n, errors = t.errors + excluded.errors, sum_ms = t.sum_ms + excluded.sum_ms,
    max_ms = greatest(t.max_ms, excluded.max_ms), over_800 = t.over_800 + excluded.over_800,
    over_1500 = t.over_1500 + excluded.over_1500, over_3000 = t.over_3000 + excluded.over_3000,
    cold = t.cold + excluded.cold, cold_ms = t.cold_ms + excluded.cold_ms,
    db_n = t.db_n + excluded.db_n, db_ms = t.db_ms + excluded.db_ms, db_max = greatest(t.db_max, excluded.db_max);
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_admin_conversations(p_from timestamp with time zone, p_to timestamp with time zone, p_limit integer, p_offset integer, p_who text)
 RETURNS TABLE(id uuid, created_at timestamp with time zone, product text, locale text, status text, rating smallint, visitor_messages integer, model_calls integer, cost_micros bigint, handoff_reason text, contact_request_id uuid, contact_name text, contact_email text, total bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with c as (
    select c.* from leaders.conversations c
    where c.created_at >= p_from and c.created_at < p_to
      and (p_who = 'all' or (p_who = 'contact' and c.contact_request_id is not null) or (p_who = 'visitor' and c.contact_request_id is null))
  )
  select c.id, c.created_at, c.product, c.locale, c.status, c.rating, c.visitor_messages,
    coalesce(m.calls, 0), coalesce(m.cost, 0)::bigint, c.handoff_reason, c.contact_request_id,
    r.name, r.email, count(*) over ()
  from c
  left join lateral (select (count(*) filter (where x.role = 'agent'))::integer calls, sum(x.cost_micros)::bigint cost
                     from leaders.conversation_messages x where x.conversation_id = c.id) m on true
  left join public.contact_requests r on r.id = c.contact_request_id
  order by c.created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_admin_counts(p_since timestamp with time zone)
 RETURNS TABLE(conversations bigint, handoffs bigint, with_calls bigint, canned bigint, agent bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select
    (select count(*) from leaders.conversations c where c.created_at >= p_since),
    (select count(*) from leaders.conversations c where c.handoff_at >= p_since),
    (select count(distinct m.conversation_id) from leaders.conversation_messages m where m.role = 'agent' and m.created_at >= p_since),
    (select count(*) from leaders.conversation_messages m where m.role = 'canned' and m.created_at >= p_since),
    (select count(*) from leaders.conversation_messages m where m.role = 'agent' and m.created_at >= p_since);
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_admin_usage(p_since timestamp with time zone)
 RETURNS TABLE(model text, calls bigint, input_tokens bigint, cache_read_tokens bigint, cache_write_tokens bigint, output_tokens bigint, cost_micros bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select m.model, count(*), coalesce(sum(m.input_tokens), 0)::bigint, coalesce(sum(m.cache_read_tokens), 0)::bigint,
    coalesce(sum(m.cache_write_tokens), 0)::bigint, coalesce(sum(m.output_tokens), 0)::bigint, coalesce(sum(m.cost_micros), 0)::bigint
  from leaders.conversation_messages m where m.role = 'agent' and m.created_at >= p_since and m.model is not null group by m.model;
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_claim_message(p_id uuid, p_max integer, p_at timestamp with time zone)
 RETURNS integer
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  update leaders.conversations set visitor_messages = visitor_messages + 1, last_visitor_at = p_at
  where id = p_id and status = 'bot' and visitor_messages < p_max
  returning visitor_messages;
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_eval_add_cost(p_id uuid, p_delta bigint)
 RETURNS bigint
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  update leaders.agent_eval_runs set cost_micros = cost_micros + greatest(p_delta, 0) where id = p_id returning cost_micros;
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_eval_lease(p_id uuid, p_seconds integer)
 RETURNS SETOF leaders.agent_eval_runs
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  update leaders.agent_eval_runs set lease_until = now() + make_interval(secs => least(greatest(p_seconds, 10), 300)), last_step_at = now()
  where id = p_id and status = 'running' and (lease_until is null or lease_until < now())
  returning *;
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_ip_calls(p_ip inet, p_since timestamp with time zone)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select count(*)::integer from leaders.conversation_messages m
  join leaders.conversations c on c.id = m.conversation_id
  where m.role = 'agent' and m.created_at >= p_since and c.ip is not distinct from p_ip;
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_key_clear(p_by text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare sid uuid;
begin
  select s.key_secret_id into sid from leaders.agent_settings s where s.id for update;
  if sid is not null and to_regclass('vault.secrets') is not null then
    execute 'delete from vault.secrets where id = $1' using sid;
  end if;
  update leaders.agent_settings s set key_secret_id = null, key_last4 = null, key_set_at = now(), key_set_by = left(p_by, 254),
    key_ok_at = null, key_error_at = null, key_error = null, key_source = null, updated_at = now() where s.id;
end; $function$
;

CREATE OR REPLACE FUNCTION leaders.agent_key_set(p_key text, p_by text)
 RETURNS TABLE(key_last4 text, key_set_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare sid uuid; l4 text; at timestamptz := now();
begin
  if p_key is null or p_key !~ '^sk-ant-[A-Za-z0-9_-]{20,200}$' then raise exception 'invalid_key' using errcode = '22023'; end if;
  if to_regclass('vault.secrets') is null then raise exception 'vault_unavailable' using errcode = '55000'; end if;
  l4 := right(p_key, 4);
  select s.key_secret_id into sid from leaders.agent_settings s where s.id for update;
  if sid is null or not exists (select 1 from vault.secrets v where v.id = sid) then
    sid := vault.create_secret(p_key, 'leaders_agent_anthropic_key_' || to_char(at, 'YYYYMMDDHH24MISS'), 'مفتاح المساعد الآلي، يُدار من اللوحة');
  else
    perform vault.update_secret(sid, p_key);
  end if;
  update leaders.agent_settings s set key_secret_id = sid, key_last4 = l4, key_set_at = at, key_set_by = left(p_by, 254),
    key_ok_at = at, key_error_at = null, key_error = null, key_source = 'db', updated_at = at where s.id;
  return query select l4, at;
end; $function$
;

CREATE OR REPLACE FUNCTION leaders.agent_key_status(p_ok boolean, p_error text, p_source text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update leaders.agent_settings s set
    key_ok_at = case when p_ok then now() else s.key_ok_at end,
    key_error_at = case when p_ok then s.key_error_at else now() end,
    key_error = case when p_ok then s.key_error
      when p_error in ('http_400', 'http_401', 'http_403', 'http_404', 'http_429', 'http_5xx', 'network', 'timeout') then p_error else 'network' end,
    key_source = case when p_source in ('db', 'env') then p_source else s.key_source end, updated_at = now()
  where s.id and (
    (p_ok and (s.key_ok_at is null or s.key_ok_at < now() - interval '1 minute'))
    or (not p_ok and (s.key_error_at is null or s.key_error_at < now() - interval '1 minute' or s.key_error is distinct from p_error)));
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_purge_expired()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer;
begin
  delete from leaders.conversations where contact_request_id is null and expires_at < now();
  get diagnostics n = row_count;
  return n;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_runtime()
 RETURNS TABLE(enabled boolean, enabled_fingerprint text, api_key text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k text;
begin
  if to_regclass('vault.decrypted_secrets') is not null then
    execute 'select d.decrypted_secret from vault.decrypted_secrets d join leaders.agent_settings s on s.key_secret_id = d.id where s.id' into k;
  end if;
  return query select s.enabled, s.enabled_fingerprint, k from leaders.agent_settings s where s.id;
end; $function$
;

CREATE OR REPLACE FUNCTION leaders.agent_spend_alert(p_day date, p_level integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer;
begin
  insert into leaders.agent_spend_daily (day) values (p_day) on conflict (day) do nothing;
  if p_level >= 100 then
    update leaders.agent_spend_daily set alerted_100 = now() where day = p_day and alerted_100 is null;
  elsif p_level = 1 then
    update leaders.agent_spend_daily set alerted_config = now() where day = p_day and alerted_config is null;
  else
    update leaders.agent_spend_daily set alerted_80 = now() where day = p_day and alerted_80 is null;
  end if;
  get diagnostics n = row_count;
  return n > 0;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_spend_reserve(p_day date, p_micros bigint, p_cap bigint)
 RETURNS bigint
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  insert into leaders.agent_spend_daily as d (day, micros, calls)
  select p_day, greatest(p_micros, 0), 1 where greatest(p_micros, 0) <= p_cap
  on conflict (day) do update set micros = d.micros + excluded.micros, calls = d.calls + 1, updated_at = now()
  where d.micros + excluded.micros <= p_cap
  returning micros;
$function$
;

CREATE OR REPLACE FUNCTION leaders.agent_spend_settle(p_day date, p_delta bigint)
 RETURNS bigint
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  update leaders.agent_spend_daily set micros = greatest(micros + p_delta, 0), updated_at = now()
  where day = p_day
  returning micros;
$function$
;

CREATE OR REPLACE FUNCTION leaders.apply_sprint_layout(p_program uuid, p_stamp text, p_stages jsonb, p_requirements jsonb, p_milestones jsonb, p_by text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  r record;
begin
  if jsonb_typeof(coalesce(p_stages, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_requirements, '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p_milestones, '[]'::jsonb)) <> 'array' then
    raise exception 'apply_sprint_layout: stages, requirements and milestones must be arrays' using errcode = '22023';
  end if;
  -- قفل صف البرنامج يوقف كل إدراج لمرحلة أو بند فيه حتى تنتهي المعاملة (المرجع يقرؤه)، وقفل الصفوف يوقف تعديل القائم
  perform 1 from leaders.programs p where p.id = p_program for update;
  if not found then
    raise exception 'apply_sprint_layout: program not found' using errcode = 'P0002';
  end if;
  perform 1 from leaders.journey_stages s where s.program_id = p_program for update;
  perform 1 from leaders.stage_requirements q where q.program_id = p_program for update;
  if p_stamp is distinct from leaders.sprint_stamp(p_program) then
    raise exception 'apply_sprint_layout: layout changed since it was read' using errcode = 'P0006';
  end if;

  insert into leaders.journey_stages as t (program_id, key, sort, title_ar, duration_label, duration_days, description_ar, active,
      activities_ar, outcome_ar, phase, mode, mode_note_ar, builds_on_ar, rules, updated_at, updated_by)
  select p_program, x.key, x.sort, x.title_ar, coalesce(x.duration_label, ''), x.duration_days, x.description_ar, coalesce(x.active, true),
         x.activities_ar, x.outcome_ar, x.phase, x.mode, x.mode_note_ar, x.builds_on_ar, coalesce(x.rules, '{}'::jsonb), now(), p_by
    from jsonb_to_recordset(coalesce(p_stages, '[]'::jsonb)) as x(key text, sort smallint, title_ar text, duration_label text, duration_days smallint,
         description_ar text, active boolean, activities_ar text, outcome_ar text, phase text, mode text, mode_note_ar text, builds_on_ar text, rules jsonb)
  on conflict (program_id, key) do update set
    sort = excluded.sort, title_ar = excluded.title_ar, duration_label = excluded.duration_label, duration_days = excluded.duration_days,
    description_ar = excluded.description_ar, active = excluded.active, activities_ar = excluded.activities_ar, outcome_ar = excluded.outcome_ar,
    phase = excluded.phase, mode = excluded.mode, mode_note_ar = excluded.mode_note_ar, builds_on_ar = excluded.builds_on_ar,
    rules = excluded.rules, updated_at = excluded.updated_at, updated_by = excluded.updated_by;

  for r in
    select * from jsonb_to_recordset(coalesce(p_requirements, '[]'::jsonb)) as x(id uuid, stage_key text, dimension text, level text, code text, sort smallint,
      title_ar text, help_ar text, kind text, required boolean, needs_review boolean, active boolean, config jsonb)
  loop
    if r.id is null then
      insert into leaders.stage_requirements (program_id, stage_key, dimension, level, code, sort, title_ar, help_ar, kind, required, needs_review, active, config, updated_at, updated_by)
      values (p_program, r.stage_key, r.dimension, r.level, r.code, coalesce(r.sort, 0), r.title_ar, r.help_ar, r.kind, coalesce(r.required, true),
              coalesce(r.needs_review, false), coalesce(r.active, true), coalesce(r.config, '{}'::jsonb), now(), p_by);
    else
      -- رمز البند ونوعه ثابتان بعد إنشائه، فلا يُكتبان هنا
      update leaders.stage_requirements q set stage_key = r.stage_key, dimension = r.dimension, level = r.level, sort = coalesce(r.sort, 0),
             title_ar = r.title_ar, help_ar = r.help_ar, required = coalesce(r.required, true), needs_review = coalesce(r.needs_review, false),
             active = coalesce(r.active, true), config = coalesce(r.config, '{}'::jsonb), updated_at = now(), updated_by = p_by
       where q.id = r.id and q.program_id = p_program;
      if not found then
        raise exception 'apply_sprint_layout: requirement % is not in this program', r.id using errcode = 'P0002';
      end if;
    end if;
  end loop;

  for r in select * from jsonb_to_recordset(coalesce(p_milestones, '[]'::jsonb)) as x(id uuid, stage_key text) loop
    update leaders.program_milestones m set stage_key = r.stage_key, updated_at = now() where m.id = r.id and m.program_id = p_program;
    if not found then
      raise exception 'apply_sprint_layout: milestone % is not in this program', r.id using errcode = 'P0002';
    end if;
  end loop;

  return leaders.sprint_stamp(p_program);
end $function$
;

CREATE OR REPLACE FUNCTION leaders.apply_stage_move(p_participant uuid, p_program uuid, p_clears text[], p_writes jsonb, p_note text, p_by text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  w jsonb;
  n integer := 0;
begin
  if p_writes is not null and jsonb_typeof(p_writes) <> 'array' then
    raise exception 'apply_stage_move: writes must be an array' using errcode = '22023';
  end if;
  delete from leaders.participant_stage_overrides o
   where o.participant_id = p_participant and o.program_id = p_program and o.stage_key = any (coalesce(p_clears, '{}'::text[]));
  for w in select * from jsonb_array_elements(coalesce(p_writes, '[]'::jsonb)) loop
    if coalesce(w->>'action', '') not in ('open', 'complete', 'skip') or coalesce(w->>'stage_key', '') = '' then
      raise exception 'apply_stage_move: bad write %', w using errcode = '22023';
    end if;
    insert into leaders.participant_stage_overrides (participant_id, program_id, stage_key, action, note, by_email, created_at)
    values (p_participant, p_program, w->>'stage_key', w->>'action', nullif(left(coalesce(p_note, ''), 1000), ''), p_by, now())
    on conflict (participant_id, program_id, stage_key) do update
      set action = excluded.action, note = excluded.note, by_email = excluded.by_email, created_at = excluded.created_at;
    n := n + 1;
  end loop;
  return n;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.approve_sponsor_exception(p_request uuid, p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text, p_kind text, p_reason text, p_by text, p_decided_at timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'leaders'
AS $function$
declare
  o record;
  req record;
  has_seat boolean;
begin
  if p_kind is null or p_kind not in ('after', 'before', 'over_seats') then raise exception 'exception_kind: نوع الاستثناء غير معروف'; end if;
  -- ترتيب الأقفال كما في pin_sponsor_seat: الجهة أولًا، فلا يتقاطع قبولان على جهة واحدة
  select id, status, seats into o from leaders.organizations where id = p_org for update;
  select id, status, participant_id into req from leaders.sponsor_requests where id = p_request for update;
  if not found or req.status <> 'pending' or req.participant_id <> p_participant then return 'already_decided'; end if;
  if o.id is null or o.status <> 'active' then return 'inactive'; end if;
  if exists (select 1 from leaders.participants where id = p_participant and status in ('withdrawn', 'suspended')) then return 'out'; end if;
  has_seat := exists (select 1 from leaders.entitlements where participant_id = p_participant and organization_id = p_org and source = 'sponsor' and revoked_at is null);
  if not has_seat and not leaders.org_seat_room(p_org, p_participant) then return 'full'; end if;
  update leaders.sponsor_requests set status = 'approved', organization_id = p_org, decided_by = p_by, decided_at = coalesce(p_decided_at, now())
   where id = p_request and status = 'pending';
  insert into leaders.entitlements (participant_id, item, source, organization_id, granted_by, note, value_cents, currency, exception_kind, exception_reason, exception_by)
    select p_participant, i, 'sponsor', p_org, 'sponsor', p_note, case when i = 'program' then p_program_value else 0 end, p_currency, p_kind, left(p_reason, 300), p_by
      from unnest(array['assessment', 'program']) as i
  on conflict do nothing;
  return case when has_seat then 'exists' else 'granted' end;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.archive_initiative(p_participant uuid, p_by text, p_models uuid[], p_context jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  parts constant text[] := array['card_reopen_requests', 'capstone_share_notes', 'capstone_shares', 'capstone_updates', 'capstone_second_opinions',
    'panel_assignments', 'capstone_assessments', 'capstone_change_requests', 'capstone_versions'];
  t text; part jsonb; cap jsonb; subs jsonb; notes jsonb; archived jsonb; counts jsonb; rid uuid;
begin
  -- صف المشارك يمنع إضافة جزء جديد أثناء الأرشفة، والوثيقة والتسليمات تُقفل فلا يُحذف تعديل لم يُقرأ
  perform 1 from leaders.participants where id = p_participant for update;
  perform 1 from leaders.capstones where participant_id = p_participant for update;
  perform 1 from leaders.model_submissions where participant_id = p_participant and model_id = any(p_models) for update;
  select to_jsonb(c) into cap from leaders.capstones c where c.participant_id = p_participant;
  select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) into subs from leaders.model_submissions s where s.participant_id = p_participant and s.model_id = any(p_models);
  select coalesce(jsonb_agg(to_jsonb(n)), '[]'::jsonb) into notes from leaders.chapter_notes n
    join leaders.model_submissions s on s.id = n.submission_id where n.participant_id = p_participant and s.participant_id = p_participant and s.model_id = any(p_models);
  archived := case when p_context is null or jsonb_typeof(p_context) = 'null' then '{}'::jsonb else jsonb_build_object('context', p_context) end
    || jsonb_build_object('capstone', cap, 'submissions', subs, 'chapter_notes', notes);
  counts := jsonb_build_object('capstone', case when cap is null then 0 else 1 end, 'submissions', jsonb_array_length(subs), 'chapter_notes', jsonb_array_length(notes));
  foreach t in array parts loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from leaders.%I x where x.participant_id = $1', t) into part using p_participant;
    archived := archived || jsonb_build_object(t, part);
    counts := counts || jsonb_build_object(t, jsonb_array_length(part));
  end loop;
  if not exists (select 1 from jsonb_each_text(counts) c where c.value::int > 0) then return jsonb_build_object('empty', true, 'counts', counts); end if;
  insert into leaders.capstone_resets (participant_id, archived, counts, reset_by) values (p_participant, archived, counts, p_by) returning id into rid;
  delete from leaders.card_reopen_requests where participant_id = p_participant;
  delete from leaders.capstone_share_notes where participant_id = p_participant;
  delete from leaders.capstone_shares where participant_id = p_participant;
  delete from leaders.capstone_updates where participant_id = p_participant;
  delete from leaders.capstone_change_requests where participant_id = p_participant;
  delete from leaders.capstone_second_opinions where participant_id = p_participant;
  delete from leaders.panel_assignments where participant_id = p_participant;
  -- النسخ قبل سجل التقييمات: صف لجنة التحكيم لا يُحذف إلا مع نسخته
  delete from leaders.capstone_versions where participant_id = p_participant;
  delete from leaders.capstone_assessments where participant_id = p_participant;
  delete from leaders.model_submissions where participant_id = p_participant and model_id = any(p_models);
  delete from leaders.capstones where participant_id = p_participant;
  return jsonb_build_object('archive_id', rid, 'counts', counts);
end $function$
;

CREATE OR REPLACE FUNCTION leaders.archive_links_enrollment()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  update leaders.enrollments set summary = summary || jsonb_build_object('initiative_archive_id', new.id)
   where participant_id = new.participant_id and closed_reason = 'completed' and cohort_id::text = new.archived -> 'context' ->> 'cohort_id';
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.audit_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if coalesce(current_setting('leaders.audit_maintenance', true), '') = 'on' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  raise exception 'سجل التدقيق لا يُعدَّل ولا يُحذف' using errcode = '42501';
end $function$
;

CREATE OR REPLACE FUNCTION leaders.audit_no_truncate()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  raise exception 'سجل التدقيق لا يُعدَّل ولا يُحذف' using errcode = '42501';
end $function$
;

CREATE OR REPLACE FUNCTION leaders.book_proposals_save(p_module uuid, p_author_ref text, p_author_name text, p_rows jsonb, p_now timestamp with time zone DEFAULT now())
 RETURNS uuid[]
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  r jsonb;
  out_ids uuid[] := '{}';
  new_id uuid;
  is_edit boolean;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'book_proposals_save: لا صفوف' using errcode = '22023';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    is_edit := nullif(r->>'prev_id', '') is not null;
    if is_edit then
      update leaders.book_proposals
         set section = coalesce(r->>'section', ''), section_id = nullif(r->>'section_id', ''),
             base_md = coalesce(r->>'base_md', ''), proposed_md = r->>'proposed_md', reason = r->>'reason',
             status = r->>'status', updated_at = p_now
       where id = (r->>'prev_id')::uuid and module_id = p_module and author_ref = p_author_ref and status = r->>'prev_status'
      returning id into new_id;
      if new_id is null then
        raise exception '%', coalesce(r->>'label', r->>'section', '') using errcode = 'P0409';
      end if;
    else
      insert into leaders.book_proposals (module_id, section, section_id, base_md, proposed_md, reason, status, author_ref, author_name, updated_at)
      values (p_module, coalesce(r->>'section', ''), nullif(r->>'section_id', ''), coalesce(r->>'base_md', ''), r->>'proposed_md',
              r->>'reason', r->>'status', p_author_ref, coalesce(p_author_name, ''), p_now)
      returning id into new_id;
    end if;
    insert into leaders.audit_log (actor_type, actor, action, entity, entity_id, before, after)
    values ('admin', p_author_ref, case when is_edit then 'book.proposal-edit' else 'book.proposal' end, 'book_proposals', new_id::text, null,
            jsonb_build_object('module_id', p_module, 'section', coalesce(r->>'section', ''), 'status', r->>'status', 'from', 'studio'));
    out_ids := out_ids || new_id;
    new_id := null;
  end loop;
  return out_ids;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.capstone_assessments_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'pg_temp'
AS $function$
begin
  if (to_jsonb(new) - 'participant_id') = (to_jsonb(old) - 'participant_id') then return new; end if;
  raise exception 'capstone_assessments: السجل يُضاف إليه ولا يُعدَّل' using errcode = '55000';
end $function$
;

CREATE OR REPLACE FUNCTION leaders.capstone_assessments_panel_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if old.kind = 'panel' and pg_trigger_depth() <= 1 then
    raise exception 'صفوف لجنة التحكيم لا تُحذف' using errcode = '42501';
  end if;
  return old;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.capstone_change_requests_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'pg_temp'
AS $function$
begin
  if new.scope is distinct from old.scope
     or new.chapters is distinct from old.chapters or new.reason is distinct from old.reason
     or new.notes is distinct from old.notes
     or (new.due_date is distinct from old.due_date
         and not (old.status = 'open' and new.status = 'open' and coalesce(new.due_date > old.due_date, false)))
     or new.source is distinct from old.source or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
     or (new.version_id is distinct from old.version_id and new.version_id is not null) then
    raise exception 'capstone_change_requests: الطلب لا يُعدَّل بعد إنشائه' using errcode = '55000';
  end if;
  if old.status <> 'open' and (new.status is distinct from old.status or new.closed_at is distinct from old.closed_at
     or new.closed_by is distinct from old.closed_by
     or (new.close_version_id is distinct from old.close_version_id and new.close_version_id is not null)) then
    raise exception 'capstone_change_requests: الطلب المغلق لا يُعاد فتحه' using errcode = '55000';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.card_reopen_requests_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'pg_temp'
AS $function$
begin
  if new.reason is distinct from old.reason or new.created_at is distinct from old.created_at
     or (new.submission_id is distinct from old.submission_id and new.submission_id is not null) then
    raise exception 'card_reopen_requests: الطلب لا يُعدَّل بعد إنشائه' using errcode = '55000';
  end if;
  if old.status <> 'pending' and (new.status is distinct from old.status or new.decided_at is distinct from old.decided_at
     or new.decided_by is distinct from old.decided_by or new.decided_as is distinct from old.decided_as
     or new.decision_note is distinct from old.decision_note or new.snapshot is distinct from old.snapshot) then
    raise exception 'card_reopen_requests: الطلب المقرَّر لا يُعاد فتحه' using errcode = '55000';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.certificate_decision_log_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'pg_temp'
AS $function$
begin
  if (to_jsonb(new) - 'participant_id') = (to_jsonb(old) - 'participant_id') then return new; end if;
  raise exception 'certificate_decision_log: السجل يُضاف إليه ولا يُعدَّل' using errcode = '55000';
end $function$
;

CREATE OR REPLACE FUNCTION leaders.cohort_has_room(p_cohort uuid, p_participant uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  c record; n integer;
begin
  select organization_id, capacity into c from leaders.cohorts where id = p_cohort;
  if not found then return false; end if;
  if c.organization_id is not null then return leaders.org_seat_room(c.organization_id, p_participant); end if;
  if c.capacity is null then return true; end if;
  select count(*) into n from leaders.enrollments e where e.cohort_id = p_cohort and e.status <> 'withdrawn';
  return n < c.capacity;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.cohort_release_pinned()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if old.content_release is not null and new.content_release is distinct from old.content_release
     and coalesce(current_setting('leaders.content_patch', true), '') <> 'on' then
    raise exception 'إصدار محتوى الدفعة «%» مثبت (D02)، ولا يتغير إلا بمسار الترقيع', old.name using errcode = '42501';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.cohort_version_pinned()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if coalesce(current_setting('leaders.program_unpin', true), '') = 'on' then return new; end if;
  if tg_op = 'UPDATE' and old.program_version_id is not null and new.program_version_id is null then
    raise exception 'الدفعة «%» مثبتة على نسخة من برنامجها، ولا يُلغى تثبيتها؛ رقِّها إلى نسخة أخرى', old.name using errcode = '42501';
  end if;
  if new.program_version_id is not null
     and not exists (select 1 from leaders.program_versions v where v.id = new.program_version_id and v.program_id = new.program_id) then
    raise exception 'نسخة الدفعة «%» لا تخص برنامجها', new.name using errcode = '23514';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.cohorts_org_default_advisor()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
begin
  if new.advisor_expert_id is null and new.organization_id is not null then
    select default_advisor_expert_id into new.advisor_expert_id from leaders.organizations where id = new.organization_id;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.consent_events_frozen()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  raise exception 'سجل الموافقات لا يُعدَّل ولا يُحذف' using errcode = '42501';
end $function$
;

CREATE OR REPLACE FUNCTION leaders.content_ledger_frozen()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  raise exception 'سجل إصدارات المحتوى وتصويباته لا يُعدَّل ولا يُحذف' using errcode = '42501';
end $function$
;

CREATE OR REPLACE FUNCTION leaders.content_provenance()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'leaders'
AS $function$
begin
  if tg_op = 'INSERT' then
    new.updated_at := coalesce(new.updated_at, now());
    new.updated_by := coalesce(new.updated_by, 'db:' || current_user);
  elsif new.updated_at is not distinct from old.updated_at then
    -- الكاتب لم يختم: ليس حفظًا من اللوحة
    new.updated_at := now();
    new.updated_by := 'db:' || current_user;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.create_sprint_program(p_program jsonb, p_stages jsonb, p_requirements jsonb, p_milestones jsonb, p_by text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
begin
  insert into leaders.programs (name, description_ar, cert, final_eval, katon_points, capstone_settings, created_by)
  values (p_program->>'name', nullif(p_program->>'description_ar', ''), coalesce(p_program->'cert', '{}'::jsonb), coalesce(p_program->'final_eval', '{}'::jsonb),
          coalesce(p_program->'katon_points', '{}'::jsonb), coalesce(p_program->'capstone_settings', '{}'::jsonb), p_by)
  returning id into v_id;
  perform leaders.apply_sprint_layout(v_id, leaders.sprint_stamp(v_id), p_stages, p_requirements, '[]'::jsonb, p_by);
  insert into leaders.program_milestones (program_id, stage_key, title_ar, description_ar, anchor, offset_days, fixed_date, complete, weight, active, sort)
  select v_id, x.stage_key, x.title_ar, x.description_ar, coalesce(x.anchor, 'stage_end'), coalesce(x.offset_days, 0::smallint), x.fixed_date,
         coalesce(x.complete, 'stage'), x.weight, coalesce(x.active, true), coalesce(x.sort, 0::smallint)
    from jsonb_to_recordset(coalesce(p_milestones, '[]'::jsonb)) as x(stage_key text, title_ar text, description_ar text, anchor text, offset_days smallint,
         fixed_date date, complete text, weight smallint, active boolean, sort smallint);
  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.cron_job_status(p_name text)
 RETURNS TABLE(job_exists boolean, job_active boolean, last_status text, last_run timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  jid bigint;
  act boolean;
begin
  if to_regclass('cron.job') is null then
    return query select false, false, null::text, null::timestamptz;
    return;
  end if;
  execute 'select jobid, active from cron.job where jobname = $1 limit 1' into jid, act using p_name;
  if jid is null then
    return query select false, false, null::text, null::timestamptz;
    return;
  end if;
  if to_regclass('cron.job_run_details') is not null then
    return query execute 'select true, $2, d.status::text, coalesce(d.end_time, d.start_time) from cron.job_run_details d where d.jobid = $1 order by d.start_time desc nulls last limit 1' using jid, act;
    if found then
      return;
    end if;
  end if;
  return query select true, act, null::text, null::timestamptz;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.cron_run_begin(p_job text, p_lease_seconds integer)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_id bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('leaders.cron_run:' || p_job));
  if exists (select 1 from leaders.cron_runs where job = p_job and finished_at is null and lease_until > now()) then
    return null;
  end if;
  insert into leaders.cron_runs (job, lease_until)
    values (p_job, now() + make_interval(secs => least(greatest(p_lease_seconds, 60), 3600)))
    returning id into v_id;
  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.cron_run_end(p_id bigint, p_failed text[], p_errors jsonb)
 RETURNS text[]
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_job text;
  v_one text[] := '{}';
  v_two text[] := '{}';
begin
  update leaders.cron_runs
     set finished_at = now(), ms = least((extract(epoch from now() - started_at) * 1000)::bigint, 2147483647)::integer,
         failed = coalesce(p_failed, '{}'), errors = coalesce(p_errors, '{}'::jsonb)
   where id = p_id and finished_at is null
   returning job into v_job;
  if v_job is null then return '{}'; end if;
  select coalesce(failed, '{}') into v_one from leaders.cron_runs
   where job = v_job and finished_at is not null and id < p_id order by id desc limit 1;
  select coalesce(failed, '{}') into v_two from leaders.cron_runs
   where job = v_job and finished_at is not null and id < p_id order by id desc offset 1 limit 1;
  delete from leaders.cron_runs where started_at < now() - interval '30 days';
  delete from leaders.action_timings where hour < now() - interval '90 days';
  return array(select s from unnest(coalesce(p_failed, '{}')) as s
               where s = any(coalesce(v_one, '{}')) and not s = any(coalesce(v_two, '{}')));
end $function$
;

CREATE OR REPLACE FUNCTION leaders.email_owner_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare e text := lower(new.email);
begin
  if tg_op = 'UPDATE' and lower(old.email) = e then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('leaders.email:' || e, 0));
  if tg_table_name = 'participant_emails' then
    if exists (select 1 from leaders.participants where lower(email) = e) then
      raise exception using errcode = '23505', message = 'email_taken: البريد أساسي لحساب قائم', detail = 'participant_emails_cross_uniq';
    end if;
  elsif exists (select 1 from leaders.participant_emails where lower(email) = e) then
    raise exception using errcode = '23505', message = 'email_taken: البريد بديل لحساب قائم', detail = 'participant_emails_cross_uniq';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.enrollment_close()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare s jsonb;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
  s := leaders.enrollment_summary(new.participant_id, new.cohort_id);
  if s is not null then
    if new.summary ? 'initiative_archive_id' then s := s || jsonb_build_object('initiative_archive_id', new.summary -> 'initiative_archive_id'); end if;
    new.closed_reason := 'completed'; new.closed_at := (s ->> 'decided_at')::timestamptz; new.summary := s;
  elsif new.status = 'withdrawn' then
    if new.closed_reason = 'withdrawn' then return new; end if;
    new.closed_reason := case when exists (select 1 from leaders.participants p where p.id = new.participant_id and p.status = 'withdrawn') then 'withdrawn' else 'transferred' end;
    new.closed_at := now(); new.summary := null;
  else
    new.closed_reason := null; new.closed_at := null; new.summary := null;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.enrollment_summary(p_participant uuid, p_cohort uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'program_id', c.program_id, 'program_name', g.name, 'program_version', v.number,
    'cohort_name', c.name,
    'levels', coalesce((select jsonb_object_agg(x.dimension, x.level) from leaders.placements x where x.participant_id = p_participant), '{}'::jsonb),
    'decision', f.decision, 'score', f.score, 'decided_at', f.decided_at)
  from leaders.cohorts c
  join leaders.final_evaluations f on f.participant_id = p_participant and f.program_id = c.program_id
   and f.status = 'approved' and f.decision <> 'extend' and f.decided_at is not null
  left join leaders.programs g on g.id = c.program_id
  left join leaders.program_versions v on v.id = c.program_version_id
  where c.id = p_cohort
$function$
;

CREATE OR REPLACE FUNCTION leaders.ensure_intake_cohort(p_org uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  cid uuid; o record; pid uuid; vid uuid;
begin
  select id into cid from leaders.cohorts where organization_id = p_org and is_intake;
  if cid is not null then return cid; end if;
  select id, name, status, default_advisor_expert_id into o from leaders.organizations where id = p_org;
  if not found or o.status = 'inactive' then return null; end if;
  select c.program_id into pid from leaders.cohorts c join leaders.programs pr on pr.id = c.program_id and pr.archived_at is null
   where c.organization_id = p_org and not c.is_default
   order by coalesce(c.starts_on::timestamptz, c.created_at) desc limit 1;
  if pid is null then select id into pid from leaders.programs where is_default limit 1; end if;
  if pid is null then return null; end if;
  select id into vid from leaders.program_versions where program_id = pid order by number desc limit 1;
  if vid is null then return null; end if;
  insert into leaders.cohorts (name, track, organization_id, program_id, program_version_id, status, is_intake, advisor_expert_id)
  values (left(o.name, 140) || ' · الاستقبال', 'institutional', p_org, pid, vid, 'open', true, o.default_advisor_expert_id)
  on conflict do nothing;
  select id into cid from leaders.cohorts where organization_id = p_org and is_intake;
  return cid;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.ensure_platform_cohort()
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  cid uuid; pid uuid; vid uuid;
begin
  select id into cid from leaders.cohorts where is_default limit 1;
  if cid is not null then return cid; end if;
  select id into pid from leaders.programs where is_default limit 1;
  if pid is null then return null; end if;
  select id into vid from leaders.program_versions where program_id = pid order by number desc limit 1;
  if vid is null then return null; end if;
  insert into leaders.cohorts (name, track, organization_id, program_id, program_version_id, status, is_default)
  values ('المنصة العامة', 'individual', null, pid, vid, 'open', true)
  on conflict do nothing;
  select id into cid from leaders.cohorts where is_default limit 1;
  return cid;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.erasure_purge(p_participant uuid, p_request uuid, p_by text, p_email_hash text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'leaders', 'pg_temp'
AS $function$
declare n integer;
begin
  perform 1 from leaders.erasure_requests where id = p_request and participant_id = p_participant and status = 'pending' for update;
  if not found then raise exception 'erasure_purge: request not pending' using errcode = 'P0003'; end if;
  if exists (select 1 from leaders.payments where participant_id = p_participant and status = 'pending') then
    raise exception 'erasure_purge: pending payment' using errcode = 'P0004';
  end if;
  update leaders.erasure_requests set status = 'done', decided_at = now(), decided_by = p_by, email_hash = p_email_hash, reason = null
    where id = p_request;
  delete from leaders.payments where participant_id = p_participant and status in ('failed', 'expired');
  update leaders.payments set customer_name = null, note = null, admin_note = null where participant_id = p_participant;
  delete from leaders.certificates where participant_id = p_participant;
  delete from leaders.participants where id = p_participant and coalesce(is_demo, false) = false;
  get diagnostics n = row_count;
  -- لا صف (حذف متزامن أو حساب العرض): يرجع كل ما سبق كما كان
  if n = 0 then raise exception 'erasure_purge: participant not found' using errcode = 'P0002'; end if;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.final_seals_enrollment()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  update leaders.enrollments e
     set closed_reason = case when x.s is null then null else 'completed' end, closed_at = (x.s ->> 'decided_at')::timestamptz, summary = x.s
    from (select n.id, leaders.enrollment_summary(n.participant_id, n.cohort_id) s from leaders.enrollments n join leaders.cohorts c on c.id = n.cohort_id
           where n.participant_id = new.participant_id and n.status <> 'withdrawn' and c.program_id = new.program_id) x
   where e.id = x.id and (x.s is not null or e.closed_reason = 'completed');
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.guidance_claim(p_participant uuid, p_body text, p_context text, p_chapter text, p_day_start timestamp with time zone, p_month_start timestamp with time zone, p_daily integer, p_monthly integer)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare d integer; m integer; new_id bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('guidance:' || p_participant::text, 0));
  select count(*) filter (where created_at >= p_day_start), count(*) into d, m
    from leaders.guidance_messages
   where participant_id = p_participant and role = 'user' and verdict is distinct from 'refused'
     and (source is null or source not in ('fallback', 'local'))
     and created_at >= least(p_day_start, p_month_start);
  if d >= p_daily then return -1; end if;
  if m >= p_monthly then return -2; end if;
  insert into leaders.guidance_messages (participant_id, role, body, context, chapter_id)
  values (p_participant, 'user', p_body, p_context, p_chapter)
  returning id into new_id;
  return new_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.guidance_conversations(p_since timestamp with time zone, p_limit integer)
 RETURNS TABLE(participant_id uuid, asked integer, unsure integer, confirmed integer, errors integer, micros bigint, first_at timestamp with time zone, last_at timestamp with time zone, hidden integer)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select m.participant_id,
         count(*) filter (where m.role = 'user' and m.verdict is distinct from 'refused')::integer,
         count(*) filter (where m.role = 'assistant' and m.verdict = 'unsure')::integer,
         count(*) filter (where m.role = 'assistant' and m.confirmed_at is not null)::integer,
         count(*) filter (where m.role = 'assistant' and m.verdict = 'error')::integer,
         coalesce(sum(m.cost_micros), 0)::bigint,
         min(m.created_at), max(m.created_at),
         count(*) filter (where m.hidden_at is not null)::integer
    from leaders.guidance_messages m
   where m.created_at >= p_since
   group by m.participant_id
   order by max(m.created_at) desc
   limit greatest(1, least(coalesce(p_limit, 200), 500));
$function$
;

CREATE OR REPLACE FUNCTION leaders.guidance_counts(p_participant uuid, p_since timestamp with time zone)
 RETURNS TABLE(asked integer, unsure integer, confirmed integer, last_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select count(*) filter (where role = 'user' and verdict is distinct from 'refused')::integer,
         count(*) filter (where role = 'assistant' and verdict = 'unsure')::integer,
         count(*) filter (where role = 'assistant' and confirmed_at is not null)::integer,
         max(created_at) filter (where role = 'user')
    from leaders.guidance_messages
   where participant_id = p_participant and created_at >= p_since;
$function$
;

CREATE OR REPLACE FUNCTION leaders.guidance_eval_lease(p_id uuid, p_seconds integer)
 RETURNS SETOF leaders.guidance_eval_runs
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  update leaders.guidance_eval_runs set lease_until = now() + make_interval(secs => p_seconds)
   where id = p_id and status = 'running' and (lease_until is null or lease_until < now())
  returning *;
$function$
;

CREATE OR REPLACE FUNCTION leaders.guidance_eval_sets_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if old.status = 'approved' and (new.cases is distinct from old.cases or new.version is distinct from old.version or new.status <> 'approved') then
    raise exception 'نسخة معتمدة من مجموعة التقييم لا تُعدَّل: عدّل نسخة مسودة جديدة' using errcode = 'P0001';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.guidance_purge_expired()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare days integer := 90; n integer; raw text;
begin
  if to_regclass('leaders.app_settings') is not null then
    select value->>'retention_days' into raw from leaders.app_settings where key = 'guidance';
    if raw ~ '^[0-9]{1,3}$' and raw::integer between 7 and 365 then days := raw::integer; end if;
  end if;
  delete from leaders.guidance_messages where created_at < now() - make_interval(days => days);
  get diagnostics n = row_count;
  return n;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.guidance_report(p_since timestamp with time zone)
 RETURNS TABLE(asked integer, participants integer, answered integer, unsure integer, refused integer, errors integer, confirmed integer, micros bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select count(*) filter (where role = 'user' and verdict is distinct from 'refused')::integer,
         count(distinct participant_id) filter (where role = 'user')::integer,
         count(*) filter (where role = 'assistant' and verdict = 'answered')::integer,
         count(*) filter (where role = 'assistant' and verdict = 'unsure')::integer,
         count(*) filter (where role = 'assistant' and verdict = 'refused')::integer,
         count(*) filter (where role = 'assistant' and verdict = 'error')::integer,
         count(*) filter (where role = 'assistant' and confirmed_at is not null)::integer,
         coalesce(sum(cost_micros), 0)::bigint
    from leaders.guidance_messages
   where created_at >= p_since;
$function$
;

CREATE OR REPLACE FUNCTION leaders.guidance_spend_reserve(p_day date, p_micros bigint, p_cap bigint)
 RETURNS bigint
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  insert into leaders.guidance_spend_daily as d (day, micros, calls)
  select p_day, greatest(p_micros, 0), 1 where greatest(p_micros, 0) <= p_cap
  on conflict (day) do update set micros = d.micros + excluded.micros, calls = d.calls + 1, updated_at = now()
  where d.micros + excluded.micros <= p_cap
  returning micros;
$function$
;

CREATE OR REPLACE FUNCTION leaders.guidance_spend_settle(p_day date, p_delta bigint)
 RETURNS bigint
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  update leaders.guidance_spend_daily set micros = greatest(micros + p_delta, 0), updated_at = now()
  where day = p_day
  returning micros;
$function$
;

CREATE OR REPLACE FUNCTION leaders.handbook_quiz_locked()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.quiz_md is distinct from old.quiz_md
     and coalesce(current_setting('leaders.content_patch', true), '') <> 'on'
     and exists (select 1 from leaders.handbook_progress hp where hp.module_id = old.id and hp.quiz_total > 0) then
    raise exception 'اختبار الباب «%» مقفل بعد أول نتيجة (D02)، والتصويب بمسار الترقيع بتوقيعين', old.title_ar using errcode = '42501';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.holds_seat(p_org uuid, p_participant uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'leaders', 'public'
AS $function$
  select exists (select 1 from leaders.org_seat_holders(p_org) h where h.participant_id = p_participant)
$function$
;

CREATE OR REPLACE FUNCTION leaders.instrument_reliability(p_instrument uuid)
 RETURNS TABLE(dimension text, n integer, k integer, alpha numeric, sd numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'leaders', 'pg_temp'
AS $function$
  with s as (
    select a.id as aid, q.dimension, q.id as qid, aa.score
    from leaders.assessments a
    join leaders.assessment_answers aa on aa.assessment_id = a.id
    join leaders.questions q on q.id = aa.question_id
    where a.instrument_id = p_instrument and a.status = 'submitted'
      and q.active and q.tier in ('knowledge', 'skill', 'behavior')
  ),
  kk as (
    select q.dimension, count(*)::int as k from leaders.questions q
    where q.instrument_id = p_instrument and q.active and q.tier in ('knowledge', 'skill', 'behavior')
    group by q.dimension
  ),
  complete as (
    select s.dimension, s.aid from s join kk using (dimension)
    group by s.dimension, s.aid, kk.k
    having count(*) = kk.k and min(s.score) >= 0
  ),
  cs as (select s.* from s join complete c using (dimension, aid)),
  items as (select dimension, qid, var_samp(score) as v from cs group by dimension, qid),
  tot as (select dimension, aid, sum(score) as t from cs group by dimension, aid),
  agg as (
    select kk.dimension, kk.k,
      (select count(*)::int from tot where tot.dimension = kk.dimension) as n,
      (select sum(v) from items where items.dimension = kk.dimension) as iv,
      (select var_samp(t) from tot where tot.dimension = kk.dimension) as tv
    from kk
  )
  select agg.dimension, agg.n, agg.k,
    case when agg.k > 1 and agg.n >= 3 and agg.tv > 0
      then round((agg.k::numeric / (agg.k - 1)) * (1 - agg.iv / agg.tv), 2) end,
    (select round(stddev_samp(r.composite_pct), 2) from leaders.assessment_results r
      join leaders.assessments a on a.id = r.assessment_id
      where a.instrument_id = p_instrument and a.status = 'submitted' and r.dimension = agg.dimension)
  from agg;
$function$
;

CREATE OR REPLACE FUNCTION leaders.lab_spec_locked()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.spec is distinct from old.spec
     and coalesce(current_setting('leaders.content_patch', true), '') <> 'on'
     and exists (select 1 from leaders.lab_attempts la where la.item_id = old.id and la.finished_at is not null) then
    raise exception 'مواصفة الأداة «%» مقفلة بعد أول محاولة منتهية (D02)، والتصويب بمسار الترقيع بتوقيعين', old.title_ar using errcode = '42501';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.lock_cohort_seat(p_cohort uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  o uuid;
begin
  select organization_id into o from leaders.cohorts where id = p_cohort;
  if o is not null then perform 1 from leaders.organizations where id = o for no key update; end if;
  perform 1 from leaders.cohorts where id = p_cohort for no key update;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.merge_epoch(t text)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'leaders', 'public'
AS $function$
  select coalesce(extract(epoch from t::timestamptz)::numeric, 0)
$function$
;

CREATE OR REPLACE FUNCTION leaders.merge_fingerprint(p_mid uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'leaders', 'public'
AS $function$
  select md5(coalesce(string_agg(concat_ws('|', tbl, kind, col,
           case kind when 'inserted' then '' when 'deleted' then (ref -> 'row')::text
                else concat_ws('|', (ref -> 'pk')::text, (ref -> 'old')::text, (ref -> 'updated_at')::text, ref ->> 'h') end), ';' order by id), ''))
    from leaders.participant_merge_rows where merge_id = p_mid
$function$
;

CREATE OR REPLACE FUNCTION leaders.merge_note_set(p_mid uuid, p_rel regclass, p_col text, p_row jsonb, p_new jsonb)
 RETURNS void
 LANGUAGE sql
 SET search_path TO 'leaders', 'public'
AS $function$
  insert into leaders.participant_merge_rows (merge_id, kind, tbl, col, ref)
  values (p_mid, 'set', leaders.merge_qname(p_rel), p_col,
          jsonb_build_object('pk', leaders.merge_pk(p_rel, p_row), 'old', p_row -> p_col, 'new', p_new, 'updated_at', p_row -> 'updated_at', 'h', md5(p_row::text)))
$function$
;

CREATE OR REPLACE FUNCTION leaders.merge_participants(p_keep uuid, p_dup uuid, p_actor text, p_actor_type text DEFAULT 'system'::text, p_source text DEFAULT 'merge'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  k record; d record; mid uuid; fk record; r record; cap jsonb; c text; kv jsonb; dv jsonb; n int; kmax int; dmax int; shift uuid; by_n int; lose uuid; win uuid;
  stages text[] := array['registered', 'profiled', 'assessing', 'pending_approval', 'placed', 'enrolled', 'completed'];
  fill text[] := array['phone', 'job_title', 'organization_name', 'sector', 'years_experience', 'bio', 'cv_path', 'linkedin_url', 'name_en', 'work_scope', 'profile_completed_at'];
begin
  if p_keep is null or p_dup is null or p_keep = p_dup then raise exception 'merge_same: حسابان مختلفان مطلوبان'; end if;
  perform 1 from leaders.participants where id in (p_keep, p_dup) order by id for update;
  select * into k from leaders.participants where id = p_keep;
  select * into d from leaders.participants where id = p_dup;
  if k.id is null or d.id is null then raise exception 'merge_missing: الحساب غير موجود'; end if;
  if k.is_demo or d.is_demo then raise exception 'merge_demo: الحساب التجريبي لا يُربط'; end if;
  if k.status in ('suspended', 'withdrawn') then raise exception 'merge_kept_inactive: الحساب الباقي موقوف أو منسحب'; end if;
  if d.email like 'merged-%@merged.invalid' then raise exception 'merge_already: الحساب مدموج من قبل'; end if;

  insert into leaders.participant_merges (kept_id, merged_id, actor) values (p_keep, p_dup, p_actor) returning id into mid;

  -- أ) البريد والحال: بريد المكرر يصير بديلًا للباقي، وصفه يُوقف بعنوان مقفل
  perform leaders.merge_note_set(mid, 'leaders.participants', 'email', to_jsonb(d), to_jsonb('merged-' || p_dup || '@merged.invalid'));
  perform leaders.merge_note_set(mid, 'leaders.participants', 'status', to_jsonb(d), to_jsonb('suspended'::text));
  perform leaders.merge_note_set(mid, 'leaders.participants', 'merged_into', to_jsonb(d), to_jsonb(p_keep));
  update leaders.participants set email = 'merged-' || p_dup || '@merged.invalid', status = 'suspended', merged_into = p_keep, updated_at = now() where id = p_dup;
  insert into leaders.participant_emails (participant_id, email, verified_at, source)
  values (p_keep, lower(d.email), d.email_verified_at, p_source) returning to_jsonb(participant_emails.*) into kv;
  insert into leaders.participant_merge_rows (merge_id, kind, tbl, col, ref)
  values (mid, 'inserted', 'leaders.participant_emails', 'id', jsonb_build_object('pk', jsonb_build_object('id', kv -> 'id')));
  for r in update leaders.auth_sessions s set revoked_at = now() where s.participant_id = p_dup and s.revoked_at is null
           returning to_jsonb(s) - 'revoked_at' || jsonb_build_object('revoked_at', null) j loop
    perform leaders.merge_note_set(mid, 'leaders.auth_sessions', 'revoked_at', r.j, to_jsonb(now()));
  end loop;

  -- ب) ملف الباقي: الفارغ يأخذ قيمة المكرر، والحال الأبعد في الرحلة
  for c in select unnest(fill) loop
    kv := to_jsonb(k) -> c; dv := to_jsonb(d) -> c;
    if (kv is null or jsonb_typeof(kv) = 'null') and dv is not null and jsonb_typeof(dv) <> 'null' then
      perform leaders.merge_note_set(mid, 'leaders.participants', c, to_jsonb(k), dv);
      execute format('update leaders.participants t set %I = (jsonb_populate_record(null::leaders.participants, $1)).%I where id = $2', c, c)
        using jsonb_build_object(c, dv), p_keep;
    end if;
  end loop;
  if coalesce(array_position(stages, d.status), 0) > coalesce(array_position(stages, k.status), 0) then
    perform leaders.merge_note_set(mid, 'leaders.participants', 'status', to_jsonb(k), to_jsonb(d.status));
    update leaders.participants set status = d.status where id = p_keep;
  end if;
  update leaders.participants set updated_at = now() where id = p_keep;

  -- ج) إلحاق قائم بدفعة أخرى والباقي ملحق: يُسحب إلحاق المكرر فلا يصير للباقي دفعتان
  for r in select to_jsonb(e) j, e.id from leaders.enrollments e
            where e.participant_id = p_dup and e.status <> 'withdrawn'
              and exists (select 1 from leaders.enrollments x where x.participant_id = p_keep and x.status <> 'withdrawn' and x.cohort_id <> e.cohort_id) loop
    perform leaders.merge_note_set(mid, 'leaders.enrollments', 'status', r.j, to_jsonb('withdrawn'::text));
    update leaders.enrollments set status = 'withdrawn' where id = r.id;
  end loop;

  -- د) الوثيقة: صفوف تحديثها تشير إلى capstones(participant_id) لا إلى المشارك، فإن لم تكن للباقي وثيقة تُنسخ وثيقة المكرر إليه أولًا
  --    (بلا رمز الراعي الفريد)، فتنتقل التحديثات، ثم تُحذف وثيقة المكرر في تعارض المفتاح ويعود رمز الراعي إلى النسخة
  select to_jsonb(x) into cap from leaders.capstones x where x.participant_id = p_dup;
  if cap is not null and not exists (select 1 from leaders.capstones where participant_id = p_keep) then
    insert into leaders.capstones select (jsonb_populate_record(null::leaders.capstones, cap || jsonb_build_object('participant_id', p_keep, 'sponsor_token_hash', null))).*;
    insert into leaders.participant_merge_rows (merge_id, kind, tbl, col, ref)
    values (mid, 'inserted', 'leaders.capstones', 'participant_id', jsonb_build_object('pk', jsonb_build_object('participant_id', p_keep)));
  else
    cap := null;
  end if;

  -- د2) نسخ الوثيقة (20261204150100): لكل حساب رقم نسخه، والقيد الفريد (participant_id, version) يرد النقل إن تكرر رقم، فكانت
  --     نسخة المكرر تُحذف ويُنقل ما يشير إليها إلى نسخة الباقي بالرقم نفسه (أو يُرد الدمج كله عند سجل التقييمات). الآن تُرقَّم
  --     نسخ أحد الحسابين بعد آخر رقم للآخر، فلا تُحذف نسخة ويبقى كل تقييم وطلب تعديل على النسخة التي قُيّمت بعينها.
  --     تاريخ الوثيقة الباقية يأتي آخرًا، فتبقى آخر نسخها «النسخة الحالية» وخط أساسها «الخط الحالي»: إن نُسخت وثيقة المكرر إلى الباقي
  --     تأتي نسخ المكرر بعد نسخ الباقي، وإلا تأتي نسخ الباقي بعد نسخ المكرر. الترقيم يُسجَّل للإرجاع فيعود كل رقم كما كان.
  select coalesce(max(version), 0) into kmax from leaders.capstone_versions where participant_id = p_keep;
  select coalesce(max(version), 0) into dmax from leaders.capstone_versions where participant_id = p_dup;
  if kmax > 0 and dmax > 0 then
    if cap is not null then shift := p_dup; by_n := kmax; lose := p_keep; win := p_dup;
    else shift := p_keep; by_n := dmax; lose := p_dup; win := p_keep; end if;
    -- من الأعلى رقمًا إلى الأدنى، فلا يصطدم رقم جديد برقم لم يُنقل بعد
    for r in select to_jsonb(v) j, v.id, v.version from leaders.capstone_versions v where v.participant_id = shift order by v.version desc loop
      perform leaders.merge_note_set(mid, 'leaders.capstone_versions', 'version', r.j, to_jsonb(r.version + by_n));
      update leaders.capstone_versions set version = r.version + by_n where id = r.id;
    end loop;
    -- خط أساس واحد auto أو rebuilt لكل حساب (capstone_versions_one_baseline): خط الوثيقة التي لا تبقى يُحفظ كما هو بلا وسم المصدر
    -- (مؤرشفًا قبل الخط الحالي)، ولا يُحذف، ويعود وسمه عند الإرجاع
    for r in select to_jsonb(v) j, v.id from leaders.capstone_versions v
              where v.participant_id = lose and v.kind = 'baseline' and v.origin in ('auto', 'rebuilt')
                and exists (select 1 from leaders.capstone_versions x where x.participant_id = win and x.kind = 'baseline' and x.origin in ('auto', 'rebuilt')) loop
      perform leaders.merge_note_set(mid, 'leaders.capstone_versions', 'origin', r.j, 'null'::jsonb);
      update leaders.capstone_versions set origin = null where id = r.id;
    end loop;
  end if;

  -- الشهادة لا تُحذف: سارية المكرر تصير replaced إن كان للباقي سارية في البرنامج نفسه (فهرس certificates_one_valid)، ثم تنتقل كما هي بسجل replaced_by
  -- وبرنامج القديمة بلا program_id كما يشتقه الخادم (programOfCert): آخر ختامي ناجح قبل إصدارها، ثم إلحاقه يومها، وما لا يُعرف يطابق أي برنامج
  for r in with certs as (
              select x.id, x.participant_id pid, to_jsonb(x) j, coalesce(nullif(x.snapshot ->> 'program_id', ''),
                (select f.program_id::text from leaders.final_evaluations f where f.participant_id = x.participant_id and f.status = 'approved' and f.decision in ('pass', 'pass_notes')
                   and f.decided_at <= coalesce((x.snapshot ->> 'first_issued_at')::timestamptz, x.issued_at) order by f.decided_at desc limit 1),
                (select h.program_id::text from leaders.enrollments e join leaders.cohorts h on h.id = e.cohort_id where e.participant_id = x.participant_id and h.program_id is not null
                   and e.created_at <= coalesce((x.snapshot ->> 'first_issued_at')::timestamptz, x.issued_at) order by e.created_at desc limit 1)) prog
                from leaders.certificates x where x.participant_id in (p_keep, p_dup) and x.status = 'valid')
            select dc.j, dc.id from certs dc where dc.pid = p_dup
              and exists (select 1 from certs kc where kc.pid = p_keep and (kc.prog = dc.prog or kc.prog is null or dc.prog is null)) loop
    perform leaders.merge_note_set(mid, 'leaders.certificates', 'status', r.j, to_jsonb('replaced'::text));
    update leaders.certificates set status = 'replaced' where id = r.id;
  end loop;

  -- هـ) كل جدول يشير إلى المشارك: نقل جماعي، وعند التعارض صفًا صفًا. الوثيقة بعد صفوف تحديثها
  for fk in
    select c2.conrelid rel, cl.relname, a.attname col
      from pg_constraint c2
      join pg_class cl on cl.oid = c2.conrelid
      join pg_attribute a on a.attrelid = c2.conrelid and a.attnum = c2.conkey[1]
     where c2.contype = 'f' and c2.confrelid = 'leaders.participants'::regclass and cardinality(c2.conkey) = 1
       and cl.relname not in ('auth_sessions', 'webauthn_challenges', 'participant_merges')
     order by (cl.relname = 'capstones'), cl.relname collate "C", a.attname collate "C"
  loop
    begin
      execute format('with u as (update %1$s t set %2$I = $1 where t.%2$I = $2 returning to_jsonb(t) j)
                      insert into leaders.participant_merge_rows (merge_id, kind, tbl, col, ref)
                      select $3, ''set'', %3$L, %4$L, jsonb_build_object(''pk'', leaders.merge_pk(%3$L::regclass, j), ''old'', to_jsonb($2), ''new'', to_jsonb($1), ''updated_at'', j -> ''updated_at'', ''h'', md5(j::text)) from u',
                     leaders.merge_qname(fk.rel), fk.col, leaders.merge_qname(fk.rel), fk.col)
        using p_keep, p_dup, mid;
    exception when unique_violation or exclusion_violation then
      for r in execute format('select t.ctid c, to_jsonb(t) j from %s t where t.%I = $1', leaders.merge_qname(fk.rel), fk.col) using p_dup loop
        perform leaders.merge_resolve(mid, fk.rel, fk.col, r.c, r.j, to_jsonb(p_keep));
      end loop;
    end;
  end loop;

  -- و) الكنس الأخير: صف بقي يشير إلى المكرر (أُضيف أثناء الدمج أو فاته النقل الجماعي) يُنقل أو يُسجَّل صفًا صفًا، ثم لا يبقى شيء
  for fk in
    select c2.conrelid rel, cl.relname, a.attname col
      from pg_constraint c2 join pg_class cl on cl.oid = c2.conrelid
      join pg_attribute a on a.attrelid = c2.conrelid and a.attnum = c2.conkey[1]
     where c2.contype = 'f' and c2.confrelid = 'leaders.participants'::regclass and cardinality(c2.conkey) = 1
       and cl.relname not in ('auth_sessions', 'webauthn_challenges', 'participant_merges')
  loop
    for r in execute format('select t.ctid c, to_jsonb(t) j from %s t where t.%I = $1', leaders.merge_qname(fk.rel), fk.col) using p_dup loop
      perform leaders.merge_resolve(mid, fk.rel, fk.col, r.c, r.j, to_jsonb(p_keep));
    end loop;
    execute format('select count(*) from %s t where t.%I = $1', leaders.merge_qname(fk.rel), fk.col) into n using p_dup;
    if n > 0 then raise exception 'merge_stray: % صف في %.% بقي للمكرر', n, fk.relname, fk.col; end if;
  end loop;

  if cap is not null and cap ->> 'sponsor_token_hash' is not null then
    perform leaders.merge_note_set(mid, 'leaders.capstones', 'sponsor_token_hash', (select to_jsonb(x) from leaders.capstones x where participant_id = p_keep), cap -> 'sponsor_token_hash');
    update leaders.capstones set sponsor_token_hash = cap ->> 'sponsor_token_hash' where participant_id = p_keep and sponsor_token_hash is null;
  end if;

  insert into leaders.audit_log (actor_type, actor, action, entity, entity_id, before, after)
  values (p_actor_type, p_actor, 'participant.merged', 'participants', p_dup::text, jsonb_build_object('status', d.status),
          jsonb_build_object('status', 'suspended', 'kept_id', p_keep, 'merge_id', mid, 'summary', leaders.merge_summary(mid),
                             'why', 'حساب ثانٍ للشخص نفسه: دُمج في الحساب الباقي وصار بريده بديلًا له'));
  return mid;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.merge_pk(p_rel regclass, p_row jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'leaders', 'public'
AS $function$
  select coalesce((select jsonb_object_agg(a.attname, p_row -> a.attname::text)
                     from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
                    where i.indrelid = p_rel and i.indisprimary), p_row)
$function$
;

CREATE OR REPLACE FUNCTION leaders.merge_preview(p_keep uuid, p_dup uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare res jsonb; mid uuid;
begin
  begin
    mid := leaders.merge_participants(p_keep, p_dup, 'preview', 'system', 'admin_link');
    res := jsonb_build_object('summary', leaders.merge_summary(mid), 'fingerprint', leaders.merge_fingerprint(mid));
    raise exception using errcode = 'P0001', message = 'merge_preview_rollback';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'merge_preview_rollback' then raise; end if;
  end;
  return res;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.merge_qname(p_rel regclass)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'leaders', 'public'
AS $function$
  select format('%I.%I', n.nspname, c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.oid = p_rel
$function$
;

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
    when 'feedback_cycles' then array[coalesce(array_position(array['cancelled', 'nominating', 'approval', 'open', 'closed', 'released'], r ->> 'status'), 0), leaders.merge_epoch(r ->> 'released_at'), leaders.merge_epoch(r ->> 'closed_at'), leaders.merge_epoch(r ->> 'submitted_at')]
    else null end
$function$
;

CREATE OR REPLACE FUNCTION leaders.merge_rehome(p_mid uuid, p_rel regclass, p_from jsonb, p_to jsonb, p_depth integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare fk record; ch record; oldv jsonb; q text := leaders.merge_qname(p_rel); apart boolean;
begin
  apart := q = 'leaders.feedback_cycles' and p_to is not null and (p_to ->> 'status' in ('closed', 'released')
    or coalesce((p_to #>> '{rules,min_group}')::int, 0) < coalesce((p_from #>> '{rules,min_group}')::int, 0)
    or coalesce((p_to #>> '{rules,min_others}')::int, 0) < coalesce((p_from #>> '{rules,min_others}')::int, 0));
  for fk in
    select c.conrelid, a.attname fcol, ra.attname rcol
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
     where c.contype = 'f' and c.confrelid = p_rel and cardinality(c.conkey) = 1
  loop
    oldv := p_from -> fk.rcol::text;
    if oldv is null or jsonb_typeof(oldv) = 'null' then continue; end if;
    for ch in execute format('select t.ctid c, to_jsonb(t) j from %s t where t.%I = (jsonb_populate_record(null::%s, $1)).%I',
                             leaders.merge_qname(fk.conrelid), fk.fcol, q, fk.rcol) using p_from
    loop
      if p_to is null then raise exception 'merge_unresolved: % (يشير إليه %)', q, leaders.merge_qname(fk.conrelid); end if;
      if apart and leaders.merge_qname(fk.conrelid) = 'leaders.raters' then
        delete from leaders.raters where ctid = ch.c;
        insert into leaders.participant_merge_rows (merge_id, kind, tbl, col, ref) values (p_mid, 'deleted', 'leaders.raters', fk.fcol, jsonb_build_object('row', ch.j));
        continue;
      end if;
      perform leaders.merge_resolve(p_mid, fk.conrelid, fk.fcol, ch.c, ch.j, p_to -> fk.rcol::text, p_depth + 1);
    end loop;
  end loop;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.merge_resolve(p_mid uuid, p_rel regclass, p_col text, p_ctid tid, p_row jsonb, p_new jsonb, p_depth integer DEFAULT 0)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  q text := leaders.merge_qname(p_rel);
  target jsonb := p_row || jsonb_build_object(p_col, p_new);
  after jsonb; other jsonb; octid tid; cond text; ix record;
begin
  if p_depth > 4 then raise exception 'merge_too_deep: %', q; end if;
  begin
    execute format('update %s t set %I = (jsonb_populate_record(null::%s, $1)).%I where ctid = $2 returning to_jsonb(t)', q, p_col, q, p_col)
      into after using target, p_ctid;
    insert into leaders.participant_merge_rows (merge_id, kind, tbl, col, ref)
    values (p_mid, 'set', q, p_col, jsonb_build_object('pk', leaders.merge_pk(p_rel, after), 'old', p_row -> p_col, 'new', p_new, 'updated_at', p_row -> 'updated_at', 'h', md5(p_row::text)));
    return;
  exception when unique_violation or exclusion_violation then
    null;
  end;
  if q = 'leaders.certificates' then raise exception 'merge_certificate_conflict: شهادة لا تُحذف'; end if;
  for ix in
    select i.indkey::int2[] k, pg_get_expr(i.indpred, i.indrelid) pred
      from pg_index i
     where i.indrelid = p_rel and i.indisunique and not (0 = any(i.indkey::int2[]))
       and (select a.attnum from pg_attribute a where a.attrelid = p_rel and a.attname = p_col) = any(i.indkey::int2[])
     order by i.indisprimary desc, i.indexrelid
  loop
    select string_agg(format('t.%I is not distinct from (jsonb_populate_record(null::%s, $1)).%I', a.attname, q, a.attname), ' and ')
      into cond from pg_attribute a where a.attrelid = p_rel and a.attnum = any(ix.k);
    execute format('select to_jsonb(t), t.ctid from %s t where %s%s and t.ctid <> $2 limit 1', q, cond, coalesce(' and (' || ix.pred || ')', ''))
      into other, octid using target, p_ctid;
    exit when other is not null;
  end loop;
  -- الأبعد تقدمًا يبقى: صف المكرر يفوز، فيُنقل إليه ما يشير إلى صف الباقي، ويُحفظ صف الباقي ويُحذف، ثم يُنقل صف المكرر
  if p_depth = 0 and other is not null and leaders.merge_rank(q, p_row) > leaders.merge_rank(q, other) then
    perform leaders.merge_rehome(p_mid, p_rel, other, p_row, p_depth);
    execute format('delete from %s where ctid = $1', q) using octid;
    insert into leaders.participant_merge_rows (merge_id, kind, tbl, col, ref) values (p_mid, 'deleted', q, p_col, jsonb_build_object('row', other, 'won', 'merged'));
    execute format('update %s t set %I = (jsonb_populate_record(null::%s, $1)).%I where ctid = $2 returning to_jsonb(t)', q, p_col, q, p_col)
      into after using target, p_ctid;
    insert into leaders.participant_merge_rows (merge_id, kind, tbl, col, ref)
    values (p_mid, 'set', q, p_col, jsonb_build_object('pk', leaders.merge_pk(p_rel, after), 'old', p_row -> p_col, 'new', p_new, 'updated_at', p_row -> 'updated_at', 'h', md5(p_row::text)));
    return;
  end if;
  perform leaders.merge_rehome(p_mid, p_rel, p_row, other, p_depth);
  execute format('delete from %s where ctid = $1', q) using p_ctid;
  insert into leaders.participant_merge_rows (merge_id, kind, tbl, col, ref) values (p_mid, 'deleted', q, p_col, jsonb_build_object('row', p_row));
end $function$
;

CREATE OR REPLACE FUNCTION leaders.merge_summary(p_mid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'leaders', 'public'
AS $function$
  select coalesce(jsonb_object_agg(t, s), '{}'::jsonb) from (
    select split_part(tbl, '.', 2) t, jsonb_object_agg(k, n) s from (
      select tbl, case when kind = 'set' and tbl = 'leaders.participants' then 'fields'
                       when kind = 'set' and col = 'participant_id' then 'moved'
                       when kind = 'set' then col else kind end k, count(*) n
        from leaders.participant_merge_rows where merge_id = p_mid group by 1, 2) x group by 1) y
$function$
;

CREATE OR REPLACE FUNCTION leaders.model_submissions_previous_clear()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'pg_temp'
AS $function$
begin
  if new.status = 'reviewed' and (new.previous_answers is not null or new.previous_at is not null) then
    new.previous_answers := null;
    new.previous_at := null;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.ops_status_keep_latest()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  was_ok boolean := old.error_at is null or (old.ok_at is not null and old.ok_at >= old.error_at);
  is_ok boolean;
begin
  new.ok_at := greatest(old.ok_at, new.ok_at);
  if old.error_at is not null and (new.error_at is null or new.error_at <= old.error_at) then
    new.error_at := old.error_at;
    new.error := old.error;
  end if;
  is_ok := new.error_at is null or (new.ok_at is not null and new.ok_at >= new.error_at);
  -- يُسقط تقدم وقت النتيجة الغالبة نفسها أقل من دقيقة، والوقت الآخر والرمز على حالهما
  if is_ok = was_ok and new.error is not distinct from old.error and (
       (is_ok and new.error_at is not distinct from old.error_at and new.ok_at < old.ok_at + interval '1 minute')
    or (not is_ok and new.ok_at is not distinct from old.ok_at and new.error_at < old.error_at + interval '1 minute')) then
    return null;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.org_seat_holders(p_org uuid)
 RETURNS TABLE(participant_id uuid)
 LANGUAGE sql
 STABLE
 SET search_path TO 'leaders', 'public'
AS $function$
  select x.pid from (
    select e.participant_id as pid from leaders.entitlements e
     where e.organization_id = p_org and e.source = 'sponsor' and e.revoked_at is null
    union
    select n.participant_id from leaders.enrollments n join leaders.cohorts c on c.id = n.cohort_id
     where c.organization_id = p_org and not c.is_default and c.status <> 'closed' and n.status <> 'withdrawn'
  ) x join leaders.participants pa on pa.id = x.pid
  where not pa.is_demo and not pa.is_test and pa.merged_into is null
$function$
;

CREATE OR REPLACE FUNCTION leaders.org_seat_room(p_org uuid, p_participant uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  seats integer;
begin
  select o.seats into seats from leaders.organizations o where o.id = p_org;
  if seats is null then return true; end if;
  if exists (select 1 from leaders.participants where id = p_participant and is_test) then return true; end if;
  if leaders.holds_seat(p_org, p_participant) then return true; end if;
  return leaders.org_seats_used(p_org) < seats;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.org_seats_used(p_org uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO 'leaders', 'public'
AS $function$
  select count(*)::int from leaders.org_seat_holders(p_org)
$function$
;

CREATE OR REPLACE FUNCTION leaders.org_seats_used_all()
 RETURNS TABLE(organization_id uuid, used integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'leaders', 'public'
AS $function$
  select o.id, leaders.org_seats_used(o.id) from leaders.organizations o
$function$
;

CREATE OR REPLACE FUNCTION leaders.org_target_cohort(p_org uuid, p_wanted uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  target uuid;
begin
  if p_org is null then return null; end if;
  if p_wanted is not null then
    select id into target from leaders.cohorts where id = p_wanted and organization_id = p_org and not is_default;
  end if;
  if target is null then
    select id into target from leaders.cohorts
     where organization_id = p_org and not is_default and not is_intake and status in ('open', 'running')
     order by coalesce(starts_on::timestamptz, created_at) desc limit 1;
  end if;
  if target is null then target := leaders.ensure_intake_cohort(p_org); end if;
  return target;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.participant_email_make_primary(p_participant uuid, p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare p record; a record; e text := lower(btrim(p_email));
begin
  select * into p from leaders.participants where id = p_participant for update;
  if p.id is null then raise exception 'email_primary_missing: الحساب غير موجود'; end if;
  select * into a from leaders.participant_emails where participant_id = p_participant and lower(email) = e;
  if a.id is null then raise exception 'email_primary_not_alias: البريد ليس بديلًا لهذا الحساب'; end if;
  delete from leaders.participant_emails where id = a.id;
  update leaders.participants set email = e, email_verified_at = a.verified_at, updated_at = now() where id = p_participant;
  insert into leaders.participant_emails (participant_id, email, verified_at, source) values (p_participant, lower(p.email), p.email_verified_at, a.source);
end $function$
;

CREATE OR REPLACE FUNCTION leaders.participant_merge_erase()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
begin
  -- اسم جدول النسخة يُركَّب: الجدول يُحذف بعد 30 يومًا، والدالة الدائمة لا تحمل اسمه في البنية المرجعية
  if to_regclass('leaders.backup_' || '20261128_account_merge') is not null then
    execute format('delete from leaders.%I where id = $1 or merge_kept_id = $1', 'backup_' || '20261128_account_merge') using old.id;
  end if;
  delete from leaders.participants p using leaders.participant_merges m
   where m.kept_id = old.id and m.restored_at is null and p.id = m.merged_id and p.id <> old.id;
  return old;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.pin_sponsor_exception(p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text, p_kind text, p_reason text, p_by text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'leaders'
AS $function$
declare
  o record;
begin
  if p_kind is null or p_kind not in ('after', 'before', 'over_seats') then raise exception 'exception_kind: نوع الاستثناء غير معروف'; end if;
  select id, status into o from leaders.organizations where id = p_org for update;
  if not found or o.status <> 'active' then return 'inactive'; end if;
  if exists (select 1 from leaders.participants where id = p_participant and status in ('withdrawn', 'suspended')) then return 'out'; end if;
  -- إعفاء حي نصفه (بند واحد): يُكمَل البند الغائب كما في pin_sponsor_seat، فلا يبقى المشارك مغطى نصف تغطية
  if exists (select 1 from leaders.entitlements where participant_id = p_participant and organization_id = p_org and source = 'sponsor' and revoked_at is null) then
    insert into leaders.entitlements (participant_id, item, source, organization_id, granted_by, note, value_cents, currency, exception_kind, exception_reason, exception_by)
      select p_participant, i, 'sponsor', p_org, 'sponsor', p_note, case when i = 'program' then p_program_value else 0 end, p_currency, p_kind, left(p_reason, 300), p_by
        from unnest(array['assessment', 'program']) as i
    on conflict do nothing;
    return 'exists';
  end if;
  insert into leaders.entitlements (participant_id, item, source, organization_id, granted_by, note, value_cents, currency, exception_kind, exception_reason, exception_by)
    select p_participant, i, 'sponsor', p_org, 'sponsor', p_note, case when i = 'program' then p_program_value else 0 end, p_currency, p_kind, left(p_reason, 300), p_by
      from unnest(array['assessment', 'program']) as i
  on conflict do nothing;
  return 'granted';
end $function$
;

CREATE OR REPLACE FUNCTION leaders.pin_sponsor_seat(p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'leaders'
AS $function$
declare
  o record;
begin
  select id, seats, contract_starts, contract_ends, status into o from leaders.organizations where id = p_org for update;
  if not found or o.status <> 'active' then return 'inactive'; end if;
  if exists (select 1 from leaders.participants where id = p_participant and status in ('withdrawn', 'suspended')) then return 'out'; end if;
  if exists (select 1 from leaders.entitlements where participant_id = p_participant and organization_id = p_org and source = 'sponsor' and revoked_at is null) then
    insert into leaders.entitlements (participant_id, item, source, organization_id, granted_by, note, value_cents, currency)
      select p_participant, i, 'sponsor', p_org, 'sponsor', p_note, case when i = 'program' then p_program_value else 0 end, p_currency
        from unnest(array['assessment', 'program']) as i
    on conflict do nothing;
    return 'exists';
  end if;
  if o.contract_starts is not null and (now() at time zone 'Asia/Riyadh')::date < o.contract_starts then return 'before'; end if;
  if o.contract_ends is not null and (now() at time zone 'Asia/Riyadh')::date > o.contract_ends then return 'after'; end if;
  if not leaders.org_seat_room(p_org, p_participant) then return 'full'; end if;
  insert into leaders.entitlements (participant_id, item, source, organization_id, granted_by, note, value_cents, currency)
    select p_participant, i, 'sponsor', p_org, 'sponsor', p_note, case when i = 'program' then p_program_value else 0 end, p_currency
      from unnest(array['assessment', 'program']) as i
  on conflict do nothing;
  return 'granted';
end $function$
;

CREATE OR REPLACE FUNCTION leaders.place_participant(p_participant uuid, p_source text, p_wanted uuid DEFAULT NULL::uuid, p_actor text DEFAULT NULL::text)
 RETURNS TABLE(cohort_id uuid, outcome text)
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
#variable_conflict use_column
declare
  p record; w record; target uuid; got uuid; res text := 'placed'; why text;
begin
  if p_source not in ('link', 'code', 'platform', 'manual') then
    raise exception 'place_participant: bad source %', p_source using errcode = '22023';
  end if;
  select id, organization_id, is_demo into p from leaders.participants where id = p_participant for no key update;
  if not found then return query select null::uuid, 'none'::text; return; end if;
  if p.is_demo then return query select null::uuid, 'demo'::text; return; end if;
  select e.cohort_id into got from leaders.enrollments e where e.participant_id = p_participant and e.status <> 'withdrawn'
   order by e.created_at desc limit 1;
  if got is not null then
    if p_source in ('code', 'link') then
      return query select * from leaders.promote_from_platform(p_participant, p_source, p_wanted, p_actor); return;
    end if;
    return query select got, 'already'::text; return;
  end if;

  if p.organization_id is not null then
    target := leaders.org_target_cohort(p.organization_id, p_wanted);
    if target is null then res := 'overflow'; why := 'no_intake'; end if;
  end if;
  if target is not null then
    -- الجهة ثم الدفعة بعد صف المشارك، والمتسع بمقاعد الجهة لدفعة الجهة (cohort_has_room)
    perform leaders.lock_cohort_seat(target);
    select id, status into w from leaders.cohorts where id = target;
    if w.status = 'closed' then res := 'overflow'; why := 'closed';
    elsif not leaders.cohort_has_room(target, p_participant) then res := 'overflow'; why := 'full'; end if;
  end if;
  if target is null or res = 'overflow' then
    got := leaders.ensure_platform_cohort();
    if got is null then return query select null::uuid, 'none'::text; return; end if;
  else
    got := target;
  end if;

  insert into leaders.enrollments (participant_id, cohort_id, status)
  values (p_participant, got, 'active')
  on conflict on constraint enrollments_participant_id_cohort_id_key do update set status = 'active', updated_at = now();
  insert into leaders.cohort_placements (participant_id, cohort_id, wanted_cohort_id, organization_id, source, outcome, reason, actor)
  values (p_participant, got, coalesce(target, got), p.organization_id, p_source, res, why, p_actor);
  return query select got, res;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.program_version_frozen()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if coalesce(current_setting('leaders.program_version_fix', true), '') = 'on'
     and new.program_id is not distinct from old.program_id and new.number is not distinct from old.number then return new; end if;
  if new.data is distinct from old.data or new.program_id is distinct from old.program_id or new.number is distinct from old.number then
    raise exception 'لقطة نسخة البرنامج لا تُعدَّل؛ احفظ نسخة جديدة' using errcode = '42501';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.promote_from_platform(p_participant uuid, p_source text, p_wanted uuid DEFAULT NULL::uuid, p_actor text DEFAULT NULL::text)
 RETURNS TABLE(cohort_id uuid, outcome text)
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
#variable_conflict use_column
declare
  p record; cur record; w record; target uuid; why text; last record;
begin
  if p_source not in ('link', 'code', 'platform', 'manual') then
    raise exception 'promote_from_platform: bad source %', p_source using errcode = '22023';
  end if;
  select id, organization_id, is_demo, is_test, status into p from leaders.participants where id = p_participant for no key update;
  if not found then return query select null::uuid, 'none'::text; return; end if;
  if p.is_demo then return query select null::uuid, 'demo'::text; return; end if;
  select e.id, e.cohort_id, e.status, c.is_default, c.program_id into cur from leaders.enrollments e join leaders.cohorts c on c.id = e.cohort_id
   where e.participant_id = p_participant and e.status <> 'withdrawn' order by e.created_at desc limit 1;
  if not found then return query select null::uuid, 'none'::text; return; end if;
  if not cur.is_default or cur.status not in ('active', 'nominated', 'accepted') or p.organization_id is null or p.is_test
     or p.status in ('suspended', 'withdrawn') then
    return query select cur.cohort_id, 'already'::text; return;
  end if;

  target := leaders.org_target_cohort(p.organization_id, p_wanted);
  if target is null then
    why := 'no_intake';
  else
    -- الجهة ثم الدفعة بعد صف المشارك: يسلسل الإلحاقات المتزامنة على مقاعد الجهة (كما في place_participant)
    perform leaders.lock_cohort_seat(target);
    select id, status, program_id into w from leaders.cohorts where id = target;
    if w.status = 'closed' then why := 'closed';
    elsif not leaders.cohort_has_room(target, p_participant) then why := 'full';
    -- برنامج آخر وله إنجاز: قرار للإدارة لا نقل آلي (البنود لا تُحذف، لكن رحلته تتغير)
    elsif w.program_id is distinct from cur.program_id
      and (exists (select 1 from leaders.participant_requirements r where r.participant_id = p_participant)
           or exists (select 1 from leaders.capstones x where x.participant_id = p_participant)) then why := 'program_differs';
    end if;
  end if;

  if why is not null then
    select organization_id, outcome, reason into last from leaders.cohort_placements
     where participant_id = p_participant order by created_at desc, id desc limit 1;
    if not found or last.outcome <> 'overflow' or last.reason is distinct from why or last.organization_id is distinct from p.organization_id then
      insert into leaders.cohort_placements (participant_id, cohort_id, wanted_cohort_id, organization_id, source, outcome, reason, actor)
      values (p_participant, cur.cohort_id, coalesce(target, cur.cohort_id), p.organization_id, p_source, 'overflow', why, p_actor);
    end if;
    return query select cur.cohort_id, 'overflow'::text; return;
  end if;

  update leaders.enrollments set status = 'withdrawn', updated_at = now() where id = cur.id;
  insert into leaders.enrollments (participant_id, cohort_id, status)
  values (p_participant, target, cur.status)
  on conflict on constraint enrollments_participant_id_cohort_id_key do update set status = excluded.status, updated_at = now();
  delete from leaders.cohort_group_members where participant_id = p_participant and cohort_id = cur.cohort_id;
  delete from leaders.cohort_roles where participant_id = p_participant and cohort_id = cur.cohort_id;
  insert into leaders.cohort_placements (participant_id, cohort_id, wanted_cohort_id, organization_id, source, outcome, actor, from_cohort_id)
  values (p_participant, target, target, p.organization_id, p_source, 'moved', p_actor, cur.cohort_id);
  return query select target, 'moved'::text;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.redeem_and_link_sponsor_code(p_code text, p_participant uuid, p_now timestamp with time zone DEFAULT now())
 RETURNS TABLE(org_id uuid, reason text)
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  r record;
begin
  select * into r from leaders.redeem_sponsor_code(p_code, p_participant, p_now) x limit 1;
  if r.reason is distinct from 'ok' then
    return query select null::uuid, coalesce(r.reason, 'unknown');
    return;
  end if;
  -- للمشارك جهة الآن: خطأ يلغي الاستدعاء كله، والاستهلاك قبله معه (الدالة عبارة واحدة في معاملة)
  update leaders.participants p set organization_id = r.org_id, org_via = 'link'
   where p.id = p_participant and p.organization_id is null;
  if not found then
    raise exception 'redeem_and_link_sponsor_code: participant already linked' using errcode = 'P0005';
  end if;
  return query select r.org_id, 'ok'::text;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.redeem_sponsor_code(p_code text, p_participant uuid, p_now timestamp with time zone DEFAULT now())
 RETURNS TABLE(org_id uuid, reason text)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  c leaders.sponsor_codes%rowtype;
  took boolean;
  bumped uuid;
begin
  select * into c from leaders.sponsor_codes s where s.code = lower(btrim(coalesce(p_code, '')));
  if not found then
    return query select null::uuid, 'unknown'::text;
    return;
  end if;
  -- رموز الجهة الموقوفة تتوقف معها فورًا، كرمز غير معروف (كرمز رابطها في الخادم)
  if not exists (select 1 from leaders.organizations o where o.id = c.organization_id and o.status is distinct from 'inactive') then
    return query select null::uuid, 'unknown'::text;
    return;
  end if;
  insert into leaders.sponsor_code_uses (code_id, participant_id, used_at) values (c.id, p_participant, p_now)
  on conflict do nothing;
  get diagnostics took = row_count;
  -- استعمله المشارك نفسه من قبل: لا عدّ ثانٍ
  if not took then
    return query select c.organization_id, 'ok'::text;
    return;
  end if;
  update leaders.sponsor_codes s set used = s.used + 1
   where s.id = c.id and s.active and (s.expires_at is null or s.expires_at > p_now) and (s.max_uses is null or s.used < s.max_uses)
  returning s.id into bumped;
  if bumped is null then
    delete from leaders.sponsor_code_uses u where u.code_id = c.id and u.participant_id = p_participant;
    select * into c from leaders.sponsor_codes s where s.id = c.id;
    return query select null::uuid, (case when not c.active then 'stopped'
      when c.expires_at is not null and c.expires_at <= p_now then 'expired' else 'exhausted' end)::text;
    return;
  end if;
  return query select c.organization_id, 'ok'::text;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.settle_payment(p_id uuid, p_patch jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  pay leaders.payments%rowtype;
  p jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  update leaders.payments set
    status = 'paid',
    paid_at = now(),
    order_id = coalesce(nullif(p->>'order_id', ''), order_id),
    customer_id = coalesce(nullif(p->>'customer_id', ''), customer_id),
    amount_cents = coalesce(round((p->>'amount_cents')::numeric)::integer, amount_cents),
    currency = coalesce(nullif(p->>'currency', ''), currency),
    note = case when p ? 'note' then p->>'note' else note end
   where id = p_id and status in ('pending', 'expired', 'failed')
  returning * into pay;
  if not found then
    return false;
  end if;
  if pay.participant_id is not null then
    -- حق قائم من قبل (منحة أو جهة) يكفي، كما كان الإدراج يتجاهل 23505
    insert into leaders.entitlements (participant_id, item, source, payment_id, granted_by)
    values (pay.participant_id, pay.item, 'paid', pay.id, 'creem')
    on conflict do nothing;
  end if;
  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.sprint_stamp(p_program uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select pg_catalog.md5(
    coalesce((select string_agg((to_jsonb(s) - 'updated_at' - 'updated_by')::text, '|' order by s.key)
                from leaders.journey_stages s where s.program_id = p_program), '')
    || '#' ||
    coalesce((select string_agg(((to_jsonb(r) - 'updated_at' - 'updated_by') #- '{config,instant_until}')::text, '|' order by r.id)
                from leaders.stage_requirements r where r.program_id = p_program), ''));
$function$
;

CREATE OR REPLACE FUNCTION leaders.sync_org_name_to_participants()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.name is distinct from old.name then
    update leaders.participants set organization_name = new.name where organization_id = new.id;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.sync_participant_org_name()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.organization_id is not null and (tg_op = 'INSERT' or new.organization_id is distinct from old.organization_id or new.organization_name is distinct from old.organization_name) then
    select o.name into new.organization_name from leaders.organizations o where o.id = new.organization_id;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.tool_pages_frozen()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  raise exception 'نسخ صفحات الأدوات لا تُعدَّل ولا تُحذف: أدرج نسخة جديدة' using errcode = '42501';
end $function$
;

CREATE OR REPLACE FUNCTION leaders.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'leaders'
AS $function$
begin
  new.updated_at := now();
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.transfer_participant(p_participant uuid, p_actor text DEFAULT NULL::text, p_org uuid DEFAULT NULL::uuid, p_set_org boolean DEFAULT false, p_cohort uuid DEFAULT NULL::uuid)
 RETURNS TABLE(cohort_id uuid, outcome text)
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
#variable_conflict use_column
declare
  p record; res record; got uuid; how text := 'placed'; c record;
begin
  select id, is_demo, organization_id into p from leaders.participants where id = p_participant for no key update;
  if not found then return query select null::uuid, 'none'::text; return; end if;
  if p.is_demo then return query select null::uuid, 'demo'::text; return; end if;
  if p_set_org then
    update leaders.participants set organization_id = p_org, org_via = case when p_org is null then null else 'admin' end, updated_at = now()
     where id = p_participant;
  end if;
  update leaders.enrollments set status = 'withdrawn', updated_at = now()
   where participant_id = p_participant and status <> 'withdrawn' and (p_cohort is null or cohort_id <> p_cohort);
  if p_cohort is not null then
    select id, organization_id into c from leaders.cohorts where id = p_cohort;
    if not found then raise exception 'transfer_participant: no cohort % for participant %', p_cohort, p_participant; end if;
    insert into leaders.enrollments (participant_id, cohort_id, status) values (p_participant, p_cohort, 'active')
    on conflict on constraint enrollments_participant_id_cohort_id_key do update set status = 'active', updated_at = now();
    insert into leaders.cohort_placements (participant_id, cohort_id, wanted_cohort_id, organization_id, source, outcome, actor)
    values (p_participant, p_cohort, p_cohort, c.organization_id, 'manual', 'placed', p_actor);
    got := p_cohort;
  else
    select * into res from leaders.place_participant(p_participant, 'manual', null, p_actor);
    if res.cohort_id is null then raise exception 'transfer_participant: no cohort for participant %', p_participant; end if;
    got := res.cohort_id; how := res.outcome;
  end if;
  delete from leaders.cohort_group_members where participant_id = p_participant and cohort_id <> got;
  delete from leaders.cohort_roles where participant_id = p_participant and cohort_id <> got;
  return query select got, how;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.unmerge_participants(p_merge uuid, p_actor_type text, p_actor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare m record; r record; cols text; n int; skipped int := 0; skips jsonb := '[]'::jsonb; cur jsonb; fk record; refs int;
begin
  select * into m from leaders.participant_merges where id = p_merge for update;
  if m.id is null or m.restored_at is not null then return jsonb_build_object('skipped', 0, 'already', true); end if;
  for r in select * from leaders.participant_merge_rows where merge_id = p_merge order by id desc loop
    if r.kind = 'set' then
      continue when r.tbl = 'leaders.auth_sessions';
      execute format('update %1$s t set %2$I = (jsonb_populate_record(null::%1$s, $1)).%2$I where t.%2$I is not distinct from (jsonb_populate_record(null::%1$s, $3)).%2$I and to_jsonb(t) @> $2',
                     r.tbl, r.col) using jsonb_build_object(r.col, r.ref -> 'old'), r.ref -> 'pk', jsonb_build_object(r.col, r.ref -> 'new');
      get diagnostics n = row_count;
      if n = 0 then skipped := skipped + 1; skips := skips || jsonb_build_object('tbl', r.tbl, 'col', r.col, 'pk', r.ref -> 'pk'); end if;
    elsif r.kind = 'deleted' then
      select string_agg(format('%I', a.attname), ', ' order by a.attnum) into cols
        from pg_attribute a where a.attrelid = r.tbl::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
      execute format('insert into %1$s (%2$s) overriding system value select %2$s from jsonb_populate_record(null::%1$s, $1)', r.tbl, cols) using r.ref -> 'row';
    else
      execute format('select to_jsonb(t) from %s t where to_jsonb(t) @> $1', r.tbl) into cur using r.ref -> 'pk';
      if cur is null then
        skipped := skipped + 1; skips := skips || jsonb_build_object('tbl', r.tbl, 'col', r.col, 'pk', r.ref -> 'pk');
        continue;
      end if;
      for fk in
        select c.conrelid, a.attname fcol, ra.attname rcol from pg_constraint c
          join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
          join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
         where c.contype = 'f' and c.confrelid = r.tbl::regclass and cardinality(c.conkey) = 1
      loop
        execute format('select count(*) from %s t where t.%I = (jsonb_populate_record(null::%s, $1)).%I', leaders.merge_qname(fk.conrelid), fk.fcol, r.tbl, fk.rcol)
          into refs using cur;
        if refs > 0 then
          raise exception 'unmerge_blocked: % أُضيف إليه بعد الدمج % صف في %، فلا يُحذف', r.tbl, refs, leaders.merge_qname(fk.conrelid);
        end if;
      end loop;
      execute format('delete from %s t where to_jsonb(t) @> $1', r.tbl) using r.ref -> 'pk';
    end if;
  end loop;
  -- علامة الدمج تُمسح صراحة (دمج قبل 20261209100000 لا سطر لها في سجل الدمج)
  update leaders.participants set merged_into = null where id = m.merged_id and merged_into = m.kept_id;
  update leaders.participant_merges set restored_at = now() where id = p_merge;
  insert into leaders.audit_log (actor_type, actor, action, entity, entity_id, before, after)
  values (p_actor_type, p_actor, 'participant.unmerged', 'participants', m.merged_id::text, null,
          jsonb_build_object('kept_id', m.kept_id, 'merge_id', p_merge, 'skipped', skipped, 'skipped_rows', skips));
  return jsonb_build_object('skipped', skipped, 'skipped_rows', skips);
end $function$
;

CREATE OR REPLACE FUNCTION leaders.withdrawal_closes_enrollment()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.status = 'withdrawn' and old.status is distinct from 'withdrawn' then
    update leaders.enrollments set closed_reason = 'withdrawn', closed_at = now() where participant_id = new.id and status <> 'withdrawn' and closed_reason is null;
  elsif old.status = 'withdrawn' and new.status is distinct from 'withdrawn' then
    update leaders.enrollments set closed_reason = null, closed_at = null where participant_id = new.id and status <> 'withdrawn' and closed_reason = 'withdrawn';
  end if;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION leaders.workshop_days_apply(p_cohort uuid, p_requirement uuid, p_group uuid, p_ops jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'leaders', 'public'
AS $function$
declare
  o jsonb;
  d jsonb;
  k text;
  n integer := 0;
begin
  if p_cohort is null or jsonb_typeof(coalesce(p_ops, 'null'::jsonb)) <> 'array' then
    raise exception 'workshop_days_apply: cohort and ops array required' using errcode = '22023';
  end if;
  for o in select * from jsonb_array_elements(p_ops) loop
    k := o->>'op';
    d := coalesce(o->'day', '{}'::jsonb);
    if k = 'create' then
      if p_requirement is null or coalesce(d->>'day_key', '') = '' or coalesce(o->>'secret', '') = '' then
        raise exception 'workshop_days_apply: create needs requirement, day_key and secret' using errcode = '22023';
      end if;
      insert into leaders.workshop_sessions (requirement_id, cohort_id, group_id, active, secret, title_ar, starts_at, ends_at, mode, join_url,
        location_ar, capacity, expert_id, day_key, day_goal_ar)
      values (p_requirement, p_cohort, p_group, true, o->>'secret', d->>'title_ar', (d->>'starts_at')::timestamptz, (d->>'ends_at')::timestamptz,
        coalesce(d->>'mode', 'in_person'), d->>'join_url', d->>'location_ar', (d->>'capacity')::integer, (d->>'expert_id')::uuid, d->>'day_key', d->>'day_goal_ar');
    elsif k in ('update', 'cancel') then
      update leaders.workshop_sessions s set
        title_ar = case when d ? 'title_ar' then d->>'title_ar' else s.title_ar end,
        starts_at = case when d ? 'starts_at' then (d->>'starts_at')::timestamptz else s.starts_at end,
        ends_at = case when d ? 'ends_at' then (d->>'ends_at')::timestamptz else s.ends_at end,
        mode = case when d ? 'mode' then d->>'mode' else s.mode end,
        join_url = case when d ? 'join_url' then d->>'join_url' else s.join_url end,
        location_ar = case when d ? 'location_ar' then d->>'location_ar' else s.location_ar end,
        capacity = case when d ? 'capacity' then (d->>'capacity')::integer else s.capacity end,
        expert_id = case when d ? 'expert_id' then (d->>'expert_id')::uuid else s.expert_id end,
        day_goal_ar = case when d ? 'day_goal_ar' then d->>'day_goal_ar' else s.day_goal_ar end,
        day_moved_from = case when d ? 'day_moved_from' then (d->>'day_moved_from')::timestamptz else s.day_moved_from end,
        active = case when k = 'cancel' then false when d ? 'active' then (d->>'active')::boolean else s.active end
       where s.id = (o->>'id')::uuid and s.cohort_id = p_cohort and s.day_key is not null
         and (p_requirement is null or s.requirement_id = p_requirement)
         and (p_group is null or s.group_id = p_group);
      if not found then
        raise exception 'workshop_days_apply: day % outside cohort', o->>'id' using errcode = 'P0002';
      end if;
    elsif k = 'keep' then
      continue;
    else
      raise exception 'workshop_days_apply: bad op %', k using errcode = '22023';
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$function$
;

CREATE OR REPLACE FUNCTION leaders.workshop_days_apply_many(p_cohort uuid, p_sets jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  s jsonb;
  n integer := 0;
begin
  if p_cohort is null or jsonb_typeof(coalesce(p_sets, 'null'::jsonb)) <> 'array' then
    raise exception 'workshop_days_apply_many: cohort and sets array required' using errcode = '22023';
  end if;
  for s in select * from pg_catalog.jsonb_array_elements(p_sets) loop
    -- النشاط والمجموعة مطلوبان لكل عنصر: بلاهما يقبل الكاتب تحديث أي يوم في الدفعة
    if coalesce(s->>'requirement', '') = '' or coalesce(s->>'group', '') = '' then
      raise exception 'workshop_days_apply_many: requirement and group required' using errcode = '22023';
    end if;
    n := n + leaders.workshop_days_apply(p_cohort, (s->>'requirement')::uuid, (s->>'group')::uuid, s->'ops');
  end loop;
  return n;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_login_attempt(p_email text, p_ip text, p_max_ip integer, p_max_all integer, p_window_s integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n_all integer; n_ip integer; aid uuid;
begin
  if p_email is null or p_email = '' then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('admin.login:' || p_email, 0));
  select count(*), count(*) filter (where a.ip = p_ip) into n_all, n_ip
  from public.totp_attempts a
  where a.email = p_email and a.success = false and a.created_at >= now() - make_interval(secs => p_window_s);
  if n_all >= p_max_all or n_ip >= p_max_ip or (nullif(p_ip, '') is null and n_all >= p_max_ip) then return null; end if;
  insert into public.totp_attempts (email, success, ip) values (p_email, false, nullif(p_ip, '')) returning id into aid;
  return aid;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_owner_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if current_user in ('postgres', 'supabase_admin') then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.is_owner then raise exception 'owner_protected' using errcode = 'P0001'; end if;
    return old;
  end if;
  if new.is_owner and (tg_op = 'INSERT' or not old.is_owner) then
    raise exception 'owner_protected' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and old.is_owner and (
       not new.is_owner
       or new.role_id   is distinct from old.role_id
       or new.is_active is distinct from old.is_active
       or lower(new.email) is distinct from lower(old.email)) then
    raise exception 'owner_protected' using errcode = 'P0001';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_step_up_consume(p_session_hash text, p_admin uuid, p_purpose text)
 RETURNS text
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  update public.admin_step_ups s set consumed_at = now()
  where s.id = (
    select x.id from public.admin_step_ups x
    where x.session_hash = p_session_hash and x.admin_id = p_admin and x.purpose = p_purpose and x.consumed_at is null and x.expires_at > now()
    order by x.created_at desc limit 1 for update skip locked)
  returning s.method;
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_channel(p_referrer text, p_source text, p_medium text, p_click text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
  with x as (
    select lower(coalesce(nullif(split_part(regexp_replace(coalesce(p_referrer, ''), '^https?://(www\.)?', '', 'i'), '/', 1), ''), '')) as host,
           lower(coalesce(p_source, '')) as src, lower(coalesce(p_medium, '')) as med
  )
  select case
    when med ~ '^(cpc|ppc|paid|paidsearch|paid_search|paid_social|paidsocial|cpm|cpv|display|banner|retargeting)' or p_click is not null then 'paid'
    when host ~ '(^|\.)(chatgpt\.com|chat\.openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|bard\.google\.com|copilot\.microsoft\.com|you\.com|poe\.com|chat\.deepseek\.com|meta\.ai)$'
      or src ~ '^(chatgpt|chatgpt\.com|openai|perplexity|claude|gemini|copilot|deepseek)' then 'ai'
    when med ~ '^(e-?mail|newsletter)' or src ~ '^(e-?mail|newsletter|mailchimp|resend)' then 'email'
    when med ~ '^(social|social-network|social-media|sm)' or src ~ '^(whatsapp|wa|linkedin|twitter|x|facebook|fb|instagram|ig|telegram|tiktok|snapchat|youtube|reddit)$'
      or host ~ '(^|\.)(facebook\.com|fb\.com|instagram\.com|t\.co|twitter\.com|x\.com|linkedin\.com|lnkd\.in|whatsapp\.com|wa\.me|t\.me|telegram\.org|youtube\.com|youtu\.be|tiktok\.com|snapchat\.com|reddit\.com)$' then 'social'
    when host ~ '(^|\.)sunkvalue\.com$' then 'internal'
    when host ~ '(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|yahoo\.com|yandex\.[a-z.]+|baidu\.com|ecosia\.org|search\.brave\.com)$' then 'search'
    when host <> '' then 'referral'
    when src <> '' then 'other'
    else 'direct'
  end from x;
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_crawl_put(p_day date, p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n int;
begin
  if p_day is null or p_day >= (now() at time zone 'Asia/Riyadh')::date or p_day < (now() at time zone 'Asia/Riyadh')::date - 32 then
    raise exception 'analytics_crawl_put: day out of range' using errcode = '22023';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 3000 then
    raise exception 'analytics_crawl_put: rows must be an array of at most 3000' using errcode = '22023';
  end if;
  delete from public.analytics_crawl_daily where day = p_day;
  insert into public.analytics_crawl_daily (day, site, path, traffic_class, bot_name, ai_kind, robots, cf_category, requests, rule_version)
  select p_day, r->>'site', r->>'path', r->>'traffic_class', coalesce(r->>'bot_name', ''), coalesce(r->>'ai_kind', ''),
         coalesce(r->>'robots', ''), coalesce(r->>'cf_category', ''), (r->>'requests')::int, r->>'rule_version'
  from jsonb_array_elements(p_rows) r;
  get diagnostics n = row_count;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.analytics_crawl_report(p_from timestamp with time zone, p_to timestamp with time zone, p_site text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with s as (
    select * from public.analytics_crawl_daily
    where day >= (p_from at time zone 'Asia/Riyadh')::date and day < (p_to at time zone 'Asia/Riyadh')::date
      and (p_site is null or site = p_site)
  )
  select jsonb_build_object(
    'bots', (select coalesce(jsonb_agg(x), '[]') from (
        select traffic_class as class, bot_name as label, cf_category, max(ai_kind) as ai_kind, max(robots) as robots,
               sum(requests)::bigint as requests, count(distinct path) filter (where path <> '*') as paths, count(distinct day) as days,
               -- طلبات غير ملفات السياسة: بوت محجوب في robots.txt يجلب robots.txt نفسه مشروعًا، وما سواه زحف رغم الحجب
               coalesce(sum(requests) filter (where path not in ('/robots.txt', '/llms.txt', '/sitemap.xml')), 0)::bigint as page_requests
        from s group by 1, 2, 3 order by 6 desc limit 60) x),
    'pages', (select coalesce(jsonb_agg(x), '[]') from (
        select path as label, sum(requests)::bigint as requests from s
        where traffic_class in ('ai_agent', 'verified_bot', 'declared_bot') and path <> '*'
        group by 1 order by 2 desc limit 30) x),
    'daily', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
        select day, sum(requests)::bigint as requests, sum(requests) filter (where traffic_class = 'ai_agent')::bigint as ai
        from s group by 1) x),
    'since', (select min(day) from public.analytics_crawl_daily where p_site is null or site = p_site),
    'last', (select max(day) from public.analytics_crawl_daily where p_site is null or site = p_site)
  );
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_daily(p_from timestamp with time zone, p_to timestamp with time zone, p_site text DEFAULT NULL::text)
 RETURNS TABLE(day date, views bigint, visits bigint)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select date_trunc('day', created_at)::date as day,
         count(*)                            as views,
         count(distinct visit_id)            as visits
  from public.page_views
  where created_at >= p_from
    and created_at <  p_to
    and (p_site is null or site = p_site)
  group by 1
  order by 1;
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_pages(p_from timestamp with time zone, p_to timestamp with time zone, p_site text DEFAULT NULL::text, p_limit integer DEFAULT 20)
 RETURNS TABLE(site text, path text, views bigint, visits bigint)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select site, path,
         count(*)                 as views,
         count(distinct visit_id) as visits
  from public.page_views
  where created_at >= p_from
    and created_at <  p_to
    and (p_site is null or site = p_site)
  group by 1, 2
  order by views desc
  limit p_limit;
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_reject(p_reason text, p_site text DEFAULT NULL::text, p_n integer DEFAULT 1)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into public.analytics_rejections (minute, reason, site, n)
  values (date_trunc('minute', now()), p_reason, left(coalesce(p_site, ''), 40), greatest(1, least(coalesce(p_n, 1), 1000000)))
  on conflict (minute, reason, site) do update set n = public.analytics_rejections.n + excluded.n;
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_report(p_from timestamp with time zone, p_to timestamp with time zone, p_f jsonb DEFAULT '{}'::jsonb, p_totals_only boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  f jsonb := coalesce(p_f, '{}'::jsonb);
  out jsonb;
begin
  create temp table if not exists _av_rows on commit drop as select * from public.page_views limit 0;
  truncate _av_rows;
  -- الفئة والثقة والقناة وصفحة الهبوط للزيارة كلها من أول مشاهدة فيها، فلا تُعد زيارة في فئتين ولا تتبدل صفحة هبوطها بمرشح.
  -- class: likely_human (الافتراضي من visitFilters) = human أو unknown، فصفوف المسار القديم (unknown) تبقى معدودة في النافذة الانتقالية.
  -- كل ما على مستوى الزيارة يُحسب مرة بتجميع (vagg) لا بـ exists لكل صف، فالكلفة خطية في الصفوف.
  insert into _av_rows
  with base as (
    select p.* from public.page_views p
    where p.created_at >= p_from and p.created_at < p_to
      and (f->>'site' is null or p.site = f->>'site')
      and (f->>'device' is null or coalesce(p.device_class, p.device) = f->>'device')
      and (f->>'browser' is null or p.browser = f->>'browser')
      and (f->>'os' is null or p.os = f->>'os')
      and (f->>'inapp' is null or p.inapp = f->>'inapp')
      and (f->>'country' is null or p.country = f->>'country')
      and (f->>'lang' is null or lower(split_part(coalesce(p.lang, ''), '-', 1)) = f->>'lang')
  ), firsts as (
    select distinct on (visit_id) visit_id, channel, path as landing, traffic_class as vclass, coalesce(confidence, 0) as vconf,
           coalesce(utm_source, nullif(split_part(regexp_replace(coalesce(referrer, ''), '^https?://(www\.)?', '', 'i'), '/', 1), '')) as src,
           utm_medium, utm_campaign
    from base where event = 'view' order by visit_id, created_at
  ), vagg as (
    select visit_id, array_agg(distinct event) as evs from base group by visit_id
  ), keep as (
    select fs.visit_id from firsts fs join vagg va using (visit_id)
    where (f->>'class' is null
           or (f->>'class' = 'likely_human' and fs.vclass in ('human', 'unknown'))
           or fs.vclass = f->>'class')
      and (f->>'min_conf' is null or fs.vconf >= (f->>'min_conf')::int)
      and (f->>'channel' is null or fs.channel = f->>'channel')
      and (f->>'source' is null or lower(coalesce(fs.src, '')) = f->>'source')
      and (f->>'medium' is null or fs.utm_medium = f->>'medium')
      and (f->>'campaign' is null or fs.utm_campaign = f->>'campaign')
      and (f->>'landing' is null or fs.landing = f->>'landing')
      and (f->>'event' is null or (f->>'event') = any (va.evs))
  )
  select b.* from base b join keep k using (visit_id)
  -- بادئة المسار حرفية: _ و\ تُهرَّبان فلا تصيران محرف بدل
  where f->>'path' is null or b.path like replace(replace(f->>'path', '\', '\\'), '_', '\_') || '%' escape '\';
  create index if not exists _av_rows_visit on _av_rows (visit_id, created_at);
  analyze _av_rows;

  select jsonb_build_object(
    'totals', (select jsonb_build_object(
        'views', count(*) filter (where event = 'view'),
        'visits', count(distinct visit_id) filter (where event = 'view'),
        'engaged', count(distinct visit_id) filter (where engaged),
        'engage_known', count(distinct visit_id) filter (where event = 'engage'),
        'conversions', count(*) filter (where event not in ('view', 'engage')),
        'visitors', (select coalesce(sum(n), 0) from (select count(distinct visitor_day) as n from _av_rows where visitor_day is not null group by (created_at at time zone 'Asia/Riyadh')::date) d))
      from _av_rows)
  ) into out;
  if p_totals_only then return out; end if;

  return out || jsonb_build_object(
    'daily', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
        select (created_at at time zone 'Asia/Riyadh')::date as day, count(*) filter (where event = 'view') as views,
               count(distinct visit_id) filter (where event = 'view') as visits, count(distinct visitor_day) as visitors
        from _av_rows group by 1) x),
    'pages', (select coalesce(jsonb_agg(x), '[]') from (
        select site, path, count(*) as views, count(distinct visit_id) as visits from _av_rows where event = 'view'
        group by 1, 2 order by 3 desc limit 100) x),
    'landing', (select coalesce(jsonb_agg(x), '[]') from (
        select r.landing as label, count(*) as visits, count(*) filter (where g.eng) as engaged from (
          select distinct on (visit_id) visit_id, path as landing
          from _av_rows where event = 'view' order by visit_id, created_at) r
        join (select visit_id, coalesce(bool_or(engaged), false) as eng from _av_rows group by visit_id) g using (visit_id)
        group by 1 order by 2 desc limit 100) x),
    'dims', (select coalesce(jsonb_agg(x), '[]') from (
        with fv as (
          select distinct on (visit_id) visit_id, channel,
                 lower(coalesce(utm_source, nullif(split_part(regexp_replace(coalesce(referrer, ''), '^https?://(www\.)?', '', 'i'), '/', 1), ''), '')) as src,
                 coalesce(utm_medium, '') as med, coalesce(utm_campaign, '') as camp,
                 coalesce(device_class, device, '') as dev, coalesce(browser, '') as br, coalesce(os, '') as os, coalesce(inapp, '') as ia,
                 coalesce(country, '') as co, lower(split_part(coalesce(lang, ''), '-', 1)) as lg, coalesce(net_type, 'unknown') as net
          from _av_rows where event = 'view' order by visit_id, created_at)
        select 'channel' as dim, channel as label, count(*) as visits from fv group by 2
        union all select 'source', src, count(*) from fv group by 2
        union all select 'medium', med, count(*) from fv where med <> '' group by 2
        union all select 'campaign', camp, count(*) from fv where camp <> '' group by 2
        union all select 'device', dev, count(*) from fv group by 2
        union all select 'browser', br, count(*) from fv group by 2
        union all select 'os', os, count(*) from fv group by 2
        union all select 'inapp', ia, count(*) from fv where ia <> '' group by 2
        union all select 'country', co, count(*) from fv group by 2
        union all select 'lang', lg, count(*) from fv group by 2
        union all select 'net', net, count(*) from fv group by 2) x),
    'dwell', (select coalesce(jsonb_agg(x), '[]') from (
        select dwell_bucket as label, count(*) as visits from _av_rows where event = 'engage' and dwell_bucket is not null group by 1) x),
    'events', (select coalesce(jsonb_agg(x), '[]') from (
        select event as label, count(*) as n, count(distinct visit_id) as visits from _av_rows where event not in ('view', 'engage') group by 1) x)
  ) || public.analytics_report_site(p_from, p_to, f->>'site');
end $function$
;

CREATE OR REPLACE FUNCTION public.analytics_report_site(p_from timestamp with time zone, p_to timestamp with time zone, p_site text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with s as (
    select * from public.page_views
    where created_at >= p_from and created_at < p_to and (p_site is null or site = p_site)
  ), vfirst as (
    select distinct on (visit_id) visit_id, traffic_class, confidence from s where event = 'view' order by visit_id, created_at
  ), hcount as (
    select date_trunc('hour', created_at) as h, count(distinct visit_id) as v
    from public.page_views
    where created_at >= p_to - interval '28 days' and created_at < p_to and (p_site is null or site = p_site) and event = 'view'
    group by 1
  ), hours as (
    -- الساعات الصفرية صفوف بصفر، فلا ينحاز الوسيط والانحراف للأعلى على المواقع قليلة الزيارة
    select g.h, coalesce(c.v, 0) as v
    from generate_series(date_trunc('hour', p_to - interval '28 days'), date_trunc('hour', p_to - interval '1 second'), interval '1 hour') g(h)
    left join hcount c using (h)
  ), stats as (
    select percentile_cont(0.5) within group (order by v) as med from hours
  ), mad as (
    select (select med from stats) as med, percentile_cont(0.5) within group (order by abs(v - (select med from stats))) as mad from hours
  )
  select jsonb_build_object(
    'classes', (select coalesce(jsonb_agg(x), '[]') from (
        select vf.traffic_class as label, count(*) as visits, sum(n.views)::bigint as views, round(avg(vf.confidence))::int as avg_conf
        from vfirst vf join (select visit_id, count(*) filter (where event = 'view') as views from s group by visit_id) n using (visit_id)
        group by 1) x),
    'bots', (select coalesce(jsonb_agg(x), '[]') from (
        select traffic_class as class, coalesce(bot_name, '') as label, coalesce(ai_kind, '') as ai_kind,
               count(*) filter (where event = 'view') as views, count(distinct visit_id) as visits, count(distinct path) as paths
        from s where traffic_class in ('verified_bot', 'declared_bot', 'ai_agent', 'suspected_bot') group by 1, 2, 3 order by 4 desc limit 60) x),
    'bot_pages', (select coalesce(jsonb_agg(x), '[]') from (
        select path as label, count(*) as views from s where traffic_class in ('verified_bot', 'declared_bot', 'ai_agent') and event = 'view'
        group by 1 order by 2 desc limit 30) x),
    'reasons', (select coalesce(jsonb_agg(x), '[]') from (
        select r as label, count(distinct visit_id) as visits from s, unnest(coalesce(reasons, '{}'::text[])) r
        where traffic_class = 'suspected_bot' group by 1 order by 2 desc) x),
    'rejections', (select coalesce(jsonb_agg(x), '[]') from (
        select reason as label, sum(n)::bigint as n, max(minute) as last from public.analytics_rejections
        where minute >= p_from and minute < p_to and (p_site is null or site = p_site or site = '') group by 1 order by 2 desc) x),
    'rejections_daily', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
        select (minute at time zone 'Asia/Riyadh')::date as day, sum(n)::bigint as n, max(n) as peak_minute from public.analytics_rejections
        where minute >= p_from and minute < p_to and (p_site is null or site = p_site or site = '') group by 1) x),
    'datacenter', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
        select (created_at at time zone 'Asia/Riyadh')::date as day,
               count(distinct visit_id) filter (where net_type = 'datacenter') as dc, count(distinct visit_id) filter (where net_type is not null and net_type <> 'unknown') as known
        from s where event = 'view' group by 1) x),
    'anomalies', (select coalesce(jsonb_agg(x order by x.hour desc), '[]') from (
        select h as hour, v as visits, round((select med from mad)::numeric, 1) as median, round((select mad from mad)::numeric, 1) as mad
        from hours where h >= p_from and v >= 10 and v > (select med from mad) + 4 * greatest((select mad from mad), 1)
        order by h desc limit 20) x),
    'edge_since', (select min(created_at) from public.page_views where source = 'edge' and (p_site is null or site = p_site))
  );
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_retention()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cutoff timestamptz := date_trunc('day', now() at time zone 'Asia/Riyadh') at time zone 'Asia/Riyadh' - interval '13 months';
  rolled int; purged int; rej int;
begin
  insert into public.analytics_rollup (day, site, path, traffic_class, channel, device_class, country, views, visits)
  select (created_at at time zone 'Asia/Riyadh')::date, site, left(path, 512), traffic_class, coalesce(channel, 'direct'),
         coalesce(device_class, device, 'unknown'), coalesce(country, '--'),
         count(*) filter (where event = 'view'), count(distinct visit_id)
  from public.page_views where created_at < cutoff
  group by 1, 2, 3, 4, 5, 6, 7
  on conflict (day, site, path, traffic_class, channel, device_class, country)
  do update set views = public.analytics_rollup.views + excluded.views, visits = public.analytics_rollup.visits + excluded.visits;
  get diagnostics rolled = row_count;
  delete from public.page_views where created_at < cutoff;
  get diagnostics purged = row_count;
  delete from public.analytics_rejections where minute < now() - interval '90 days';
  get diagnostics rej = row_count;
  delete from public.analytics_salts where day <> (now() at time zone 'Asia/Riyadh')::date;
  return jsonb_build_object('rolled', rolled, 'purged', purged, 'rejections', rej);
end $function$
;

CREATE OR REPLACE FUNCTION public.analytics_salt()
 RETURNS TABLE(day date, salt text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d date := (now() at time zone 'Asia/Riyadh')::date;
begin
  delete from public.analytics_salts s where s.day <> d;
  insert into public.analytics_salts (day, salt) values (d, encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex'))
  on conflict on constraint analytics_salts_pkey do nothing;
  return query select s.day, s.salt from public.analytics_salts s where s.day = d;
end $function$
;

CREATE OR REPLACE FUNCTION public.analytics_sources(p_from timestamp with time zone, p_to timestamp with time zone, p_site text DEFAULT NULL::text)
 RETURNS TABLE(kind text, label text, visits bigint)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with v as (
    select distinct on (visit_id) visit_id, referrer, device
    from public.page_views
    where created_at >= p_from and created_at < p_to and (p_site is null or site = p_site)
    order by visit_id, created_at
  )
  select 'referrer', coalesce(nullif(split_part(regexp_replace(referrer, '^https?://(www\.)?', ''), '/', 1), ''), 'مباشر'), count(*)
  from v group by 2
  union all
  select 'device', coalesce(device, 'غير معروف'), count(*) from v group by 2
  order by 1, 3 desc;
$function$
;

CREATE OR REPLACE FUNCTION public.contact_requests_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- الدالة تعمل بصلاحية مالكها، فدور المتصل يُقرأ من توكن الطلب لا من current_user.
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '')
       in ('anon', 'authenticated') then
    new.id         := gen_random_uuid();
    new.created_at := now();
    new.status     := 'new';
    new.email      := lower(trim(new.email));
    if (select count(*) from public.contact_requests
        where lower(email) = new.email and created_at > now() - interval '1 hour') >= 3 then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
    if (select count(*) from public.contact_requests
        where created_at > now() - interval '1 hour') >= 60 then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.eco_admin_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_sspdf_people jsonb := '[]'::jsonb;
  v_sspdf jsonb := jsonb_build_object('projects', 0, 'members', 0, 'linked', 0);
  v_people jsonb;
begin
  if to_regclass('sspdf.project_members') is not null and to_regclass('sspdf.projects') is not null then
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('email', e, 'projects', n, 'first_at', f)), '[]'::jsonb)
      from (select lower(email) as e, count(distinct project_id) as n, min(created_at) as f
            from sspdf.project_members where email is not null group by 1) s
    $q$ into v_sspdf_people;
    execute $q$
      select jsonb_build_object(
        'projects', (select count(*) from sspdf.projects),
        'members', (select count(*) from sspdf.project_members),
        'linked', (select count(distinct user_id) from sspdf.project_members where user_id is not null))
    $q$ into v_sspdf;
  end if;

  with l as (
    select lower(email) as e, max(full_name) as name, (array_agg(status::text order by created_at desc))[1] as status, min(created_at) as f
    from leaders.participants where not is_demo and email is not null group by 1
  ), m as (
    select lower(email) as e, min("registeredAt") as f
    from public.registrations where not is_test and email is not null group by 1
  ), p as (
    select lower(email) as e, (array_agg(status order by created_at desc))[1] as status, min(created_at) as f
    from public.planner_profiles where email is not null group by 1
  ), s as (
    select x->>'email' as e, (x->>'projects')::int as n, (x->>'first_at')::timestamptz as f
    from jsonb_array_elements(v_sspdf_people) x
  ), k as (
    select e from l union select e from m union select e from p union select e from s union select email from public.eco_members
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'email', k.e, 'name', l.name,
      'leaders', l.status, 'leaders_at', l.f,
      'matrix', (m.e is not null), 'matrix_at', m.f,
      'planner', p.status, 'planner_at', p.f,
      'sspdf', coalesce(s.n, 0), 'sspdf_at', s.f,
      'member', case when em.id is null then null else jsonb_build_object(
        'origin_app', em.origin_app, 'origin_via', em.origin_via, 'joined_at', em.joined_at, 'left_at', em.left_at,
        'links', (select coalesce(jsonb_agg(el.app order by el.app), '[]'::jsonb) from public.eco_links el where el.member_id = em.id)) end
    ) order by k.e), '[]'::jsonb)
  into v_people
  from k
    left join l on l.e = k.e left join m on m.e = k.e left join p on p.e = k.e left join s on s.e = k.e
    left join public.eco_members em on em.email = k.e;

  return jsonb_build_object('people', v_people, 'sspdf', v_sspdf);
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_admin_tool(p_app text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v jsonb;
begin
  if p_app = 'planner' then
    select jsonb_build_object(
      'people', coalesce((select jsonb_agg(jsonb_build_object(
          'email', lower(pr.email), 'status', pr.status, 'role', pr.role, 'at', pr.created_at, 'approved_at', pr.approved_at,
          'projects', (select count(*) from public.planner_projects pp where pp.owner = pr.id),
          'shared', (select count(*) from public.planner_project_shares sh where sh.shared_with = pr.id),
          'last_at', (select max(pp.updated_at) from public.planner_projects pp where pp.owner = pr.id),
          'member', exists (select 1 from public.eco_members em where em.email = lower(pr.email) and em.left_at is null)
        ) order by pr.created_at desc) from public.planner_profiles pr), '[]'::jsonb),
      'totals', jsonb_build_object(
        'accounts', (select count(*) from public.planner_profiles),
        'approved', (select count(*) from public.planner_profiles where status = 'approved'),
        'pending', (select count(*) from public.planner_profiles where status = 'pending'),
        'projects', (select count(*) from public.planner_projects),
        'shares', (select count(*) from public.planner_project_shares)))
    into v;
    return v;
  elsif p_app = 'sspdf' then
    if to_regclass('sspdf.project_members') is null or to_regclass('sspdf.projects') is null then
      return jsonb_build_object('people', '[]'::jsonb, 'projects', '[]'::jsonb,
        'totals', jsonb_build_object('accounts', 0, 'projects', 0, 'memberships', 0, 'linked', 0));
    end if;
    execute $q$
      select jsonb_build_object(
        'people', coalesce((select jsonb_agg(jsonb_build_object('email', s.e, 'projects', s.n, 'admin_of', s.a, 'at', s.f, 'linked', s.l,
              'member', exists (select 1 from public.eco_members em where em.email = s.e and em.left_at is null)) order by s.f desc)
            from (select lower(email) as e, count(distinct project_id) as n, count(distinct project_id) filter (where role = 'admin') as a,
                         min(created_at) as f, bool_or(user_id is not null) as l
                  from sspdf.project_members where email is not null group by 1) s), '[]'::jsonb),
        'projects', coalesce((select jsonb_agg(jsonb_build_object('status', p.status, 'at', p.created_at, 'updated_at', p.updated_at,
              'members', (select count(*) from sspdf.project_members m where m.project_id = p.id)) order by p.created_at desc)
            from sspdf.projects p), '[]'::jsonb),
        'totals', jsonb_build_object(
          'accounts', (select count(distinct lower(email)) from sspdf.project_members where email is not null),
          'projects', (select count(*) from sspdf.projects),
          'memberships', (select count(*) from sspdf.project_members),
          'linked', (select count(distinct user_id) from sspdf.project_members where user_id is not null)))
    $q$ into v;
    return v;
  end if;
  raise exception 'eco_admin_tool: أداة غير معروفة' using errcode = '22023';
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_app_set(p_key text, p_connected boolean, p_by text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_gate text;
begin
  select gate into v_gate from public.eco_apps where key = p_key;
  if v_gate is null then raise exception 'eco_app_set: منتج غير معروف' using errcode = '22023'; end if;
  if v_gate = 'home' and not p_connected then raise exception 'eco_app_set: مصدر الهوية لا يُفصل' using errcode = '22023'; end if;
  update public.eco_apps set connected = p_connected, changed_at = now(), changed_by = p_by where key = p_key and connected is distinct from p_connected;
  if not p_connected then update public.eco_tickets set used_at = now() where app = p_key and used_at is null; end if;
  return public.eco_apps_admin();
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_apps_admin()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('key', a.key, 'name', a.name_ar, 'url', a.url, 'gate', a.gate, 'sso', a.sso, 'latin', a.latin, 'connected', a.connected,
      'changed_at', a.changed_at, 'changed_by', a.changed_by,
      'links', (select count(*) from public.eco_links l join public.eco_members m on m.id = l.member_id and m.left_at is null where l.app = a.key)) order by a.sort, a.key), '[]'::jsonb)
  from public.eco_apps a;
$function$
;

CREATE OR REPLACE FUNCTION public.eco_auth_account(p_email text, p_entitled boolean)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select case
    when btrim(coalesce(p_email, '')) = '' then 'denied'
    when exists (select 1 from auth.users u where lower(u.email) = lower(btrim(p_email))) then 'exists'
    when coalesce(p_entitled, false) then 'create'
    else 'denied' end;
$function$
;

CREATE OR REPLACE FUNCTION public.eco_grant_revoke(p_email text, p_app text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  delete from public.eco_grants where email = lower(btrim(coalesce(p_email, ''))) and app = p_app;
  if not found then raise exception 'eco_grant_revoke: لا منحة بهذا الحساب والأداة' using errcode = '22023'; end if;
  return public.eco_grants_admin();
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_grant_set(p_email text, p_app text, p_by text, p_expires timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_app public.eco_apps;
begin
  select * into v_app from public.eco_apps where key = p_app;
  if v_app.key is null or not v_app.connected or not v_app.sso or v_app.gate in ('home', 'free') then
    raise exception 'eco_grant_set: أداة لا تُمنح' using errcode = '22023';
  end if;
  if p_expires is not null and p_expires <= now() then raise exception 'eco_grant_set: تاريخ انتهاء مضى' using errcode = '22023'; end if;
  insert into public.eco_grants (email, app, source, granted_by, expires_at) values (v_e, p_app, 'grant', p_by, p_expires)
  on conflict (email, app) do update set source = 'grant', granted_by = excluded.granted_by, granted_at = now(), expires_at = excluded.expires_at;
  return public.eco_grants_admin();
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_granted(p_email text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce(jsonb_agg(g.app order by g.app), '[]'::jsonb)
  from public.eco_grants g join public.eco_apps a on a.key = g.app and a.connected
  where g.email = lower(btrim(coalesce(p_email, ''))) and (g.expires_at is null or g.expires_at > now());
$function$
;

CREATE OR REPLACE FUNCTION public.eco_grants_admin()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('email', g.email, 'app', g.app, 'source', g.source, 'granted_by', g.granted_by, 'granted_at', g.granted_at,
      'expires_at', g.expires_at, 'active', (g.expires_at is null or g.expires_at > now()))
    order by (g.expires_at is null or g.expires_at > now()) desc, g.granted_at desc), '[]'::jsonb)
  from (select * from public.eco_grants order by granted_at desc limit 500) g;
$function$
;

CREATE OR REPLACE FUNCTION public.eco_join(p_email text, p_app text, p_ref text, p_links text[] DEFAULT '{}'::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
  v_app text;
  v_ref text;
begin
  if v_e = '' or p_app is null or coalesce(p_ref, '') = '' then raise exception 'eco_join: بريد وتطبيق وحساب مطلوبة' using errcode = '22023'; end if;
  if not exists (select 1 from public.eco_apps a where a.key = p_app and a.connected) then raise exception 'eco_join: تطبيق غير موصول' using errcode = '22023'; end if;
  insert into public.eco_members (email, origin_app, origin_via) values (v_e, p_app, 'self')
  on conflict (email) do update
    set joined_at = case when public.eco_members.left_at is null then public.eco_members.joined_at else now() end, left_at = null
  returning id into v_id;
  foreach v_app in array array_prepend(p_app, coalesce(p_links, '{}')) loop
    if not exists (select 1 from public.eco_apps a where a.key = v_app and a.connected) then continue; end if;
    v_ref := case when v_app = p_app then p_ref else public.eco_ref(v_e, v_app) end;
    if v_ref is null then continue; end if;
    begin
      insert into public.eco_links (member_id, app, ref) values (v_id, v_app, v_ref)
      on conflict (member_id, app) do update set ref = excluded.ref;
    exception when unique_violation then
      null;
    end;
  end loop;
  return public.eco_member_state(v_e);
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_leave(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
begin
  update public.eco_members set left_at = now() where email = v_e and left_at is null returning id into v_id;
  if v_id is not null then delete from public.eco_links where member_id = v_id; end if;
  return public.eco_member_state(v_e);
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_member_state(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_m public.eco_members;
begin
  select * into v_m from public.eco_members where email = v_e;
  return jsonb_build_object(
    'member', (v_m.id is not null and v_m.left_at is null),
    'joined_at', case when v_m.id is not null and v_m.left_at is null then v_m.joined_at end,
    'found', coalesce((select jsonb_object_agg(a.key, public.eco_ref(v_e, a.key) is not null) from public.eco_apps a where a.connected and a.gate <> 'home'), '{}'::jsonb),
    'links', coalesce((select jsonb_agg(l.app order by l.app) from public.eco_links l join public.eco_apps a on a.key = l.app and a.connected
                       where l.member_id = v_m.id and v_m.left_at is null), '[]'::jsonb),
    'apps', coalesce((select jsonb_agg(jsonb_build_object('key', a.key, 'name', a.name_ar, 'about', a.about_ar, 'url', a.url, 'gate', a.gate, 'sso', a.sso, 'latin', a.latin) order by a.sort, a.key)
                      from public.eco_apps a where a.connected), '[]'::jsonb));
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_my_quota(p_app text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_e text;
begin
  select lower(email) into v_e from auth.users where id = auth.uid();
  if v_e is null or p_app not in ('planner', 'sspdf') then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'limit', public.eco_project_limit(v_e, p_app), 'used', public.eco_projects_used(v_e, p_app),
    'pending', exists (select 1 from public.eco_upgrade_requests r where r.email = v_e and r.app = p_app and r.status = 'pending'));
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_origin(p_email text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select m.origin_app from public.eco_members m
  where m.email = lower(btrim(coalesce(p_email, ''))) and m.left_at is null;
$function$
;

CREATE OR REPLACE FUNCTION public.eco_planner_account(p_email text, p_entitled boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_uid uuid;
  v_status text;
begin
  select id into v_uid from auth.users where lower(email) = v_e order by created_at limit 1;
  if v_uid is null then return case when coalesce(p_entitled, false) then 'create' else 'denied' end; end if;
  select status into v_status from public.planner_profiles where id = v_uid;
  if v_status = 'approved' then return 'approved'; end if;
  if not coalesce(p_entitled, false) or v_status = 'rejected' then return 'denied'; end if;
  insert into public.planner_profiles (id, email, status, role, approved_at) values (v_uid, v_e, 'approved', 'member', now())
  on conflict (id) do update set status = 'approved', approved_at = now() where public.planner_profiles.status = 'pending';
  return 'approved';
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_planner_origin_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_ok boolean;
begin
  -- بصلاحية المستدعي عمدًا: current_user هنا دور الطلب (anon أو authenticated أو service_role)
  if tg_op = 'UPDATE' and new.origin is not distinct from old.origin then return new; end if;
  if tg_op = 'INSERT' and new.origin is distinct from 'manzuma' then return new; end if;
  v_ok := (v_uid is null and current_user not in ('anon', 'authenticated')) or public.planner_is_manzuma(v_uid);
  if v_ok then return new; end if;
  if tg_op = 'INSERT' then
    new.origin := 'native';
  else
    new.origin := old.origin;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.eco_planner_project_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_role text;
  v_email text;
  v_limit integer;
begin
  if new.origin is distinct from 'native' then return new; end if;
  if exists (select 1 from public.planner_projects p where p.id = new.id) then return new; end if;
  select role, lower(email) into v_role, v_email from public.planner_profiles where id = new.owner;
  if v_role is distinct from 'member' then return new; end if;
  v_limit := public.eco_project_limit(v_email, 'planner');
  if public.eco_projects_used(v_email, 'planner') >= v_limit then
    raise exception 'ECO_PROJECT_LIMIT: بلغت حد المشاريع في حسابك (%). اطلب ترقية لتنشئ مشروعًا جديدًا.', v_limit
      using errcode = 'P0001', hint = 'eco_request_upgrade';
  end if;
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_planner_trial_approve()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  update public.planner_profiles set status = 'approved', approved_at = now()
  where id = new.id and status = 'pending' and role = 'member';
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_project_limit(p_email text, p_app text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce((select q.project_limit from public.eco_quotas q where q.email = lower(btrim(coalesce(p_email, ''))) and q.app = p_app), 5);
$function$
;

CREATE OR REPLACE FUNCTION public.eco_projects_used(p_email text, p_app text)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_n integer := 0;
begin
  if p_app = 'planner' then
    select count(*) into v_n from public.planner_projects pp join public.planner_profiles pr on pr.id = pp.owner
    where lower(pr.email) = v_e and pp.origin = 'native';
  elsif p_app = 'sspdf' and to_regclass('sspdf.project_members') is not null then
    execute 'select count(distinct project_id) from sspdf.project_members where role = ''admin'' and lower(email) = $1' into v_n using v_e;
  end if;
  return coalesce(v_n, 0);
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_ref(p_email text, p_app text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_ref text;
begin
  if v_e = '' then return null; end if;
  if p_app = 'leaders' then
    select id::text into v_ref from leaders.participants where lower(email) = v_e and not is_demo order by created_at limit 1;
  elsif p_app = 'matrix' then
    select id::text into v_ref from public.registrations where lower(email) = v_e and not is_test order by "registeredAt" limit 1;
  elsif p_app = 'planner' then
    select id::text into v_ref from public.planner_profiles where lower(email) = v_e order by created_at limit 1;
  elsif p_app = 'sspdf' and to_regclass('sspdf.project_members') is not null then
    -- عضو SSPDF قد يكون في أكثر من مشروع: معرّف دخوله هناك إن ارتبط، وإلا بريده
    execute 'select coalesce(min(user_id::text), $1) from sspdf.project_members where lower(email) = $1 having count(*) > 0' into v_ref using v_e;
  end if;
  return v_ref;
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_request_upgrade(p_app text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_e text;
begin
  select lower(email) into v_e from auth.users where id = auth.uid();
  if v_e is null or p_app not in ('planner', 'sspdf') then return jsonb_build_object('ok', false); end if;
  insert into public.eco_upgrade_requests (email, app, used) values (v_e, p_app, public.eco_projects_used(v_e, p_app))
  on conflict (email, app) where status = 'pending' do nothing;
  return public.eco_my_quota(p_app);
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_sspdf_project_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_email text := lower(btrim(coalesce(new.email, '')));
  v_first boolean;
  v_limit integer;
begin
  if new.role is distinct from 'admin' or v_email = '' then return new; end if;
  execute 'select not exists (select 1 from sspdf.project_members where project_id = $1)' into v_first using new.project_id;
  if not v_first then return new; end if;
  v_limit := public.eco_project_limit(v_email, 'sspdf');
  if public.eco_projects_used(v_email, 'sspdf') >= v_limit then
    raise exception 'ECO_PROJECT_LIMIT: بلغت حد المشاريع في حسابك (%). اطلب ترقية لتنشئ مشروعًا جديدًا.', v_limit
      using errcode = 'P0001', hint = 'eco_request_upgrade';
  end if;
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_ticket_issue(p_email text, p_app text, p_hash text, p_entitled boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_e text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
  v_app public.eco_apps;
begin
  if coalesce(p_hash, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  select id into v_id from public.eco_members where email = v_e and left_at is null;
  if v_id is null then return jsonb_build_object('ok', false, 'reason', 'not_member'); end if;
  select * into v_app from public.eco_apps where key = p_app;
  if v_app.key is null or not v_app.connected then return jsonb_build_object('ok', false, 'reason', 'disconnected'); end if;
  if not v_app.sso then return jsonb_build_object('ok', false, 'reason', 'no_sso', 'url', v_app.url); end if;
  -- بلا استحقاق لا يعبر إلا من له حساب قائم في الأداة (يعبر بحسابه كما هو)
  if not coalesce(p_entitled, false) and public.eco_ref(v_e, p_app) is null then return jsonb_build_object('ok', false, 'reason', 'not_entitled', 'url', v_app.url); end if;
  if (select count(*) from public.eco_tickets where member_id = v_id and created_at > now() - interval '10 minutes') >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'rate');
  end if;
  delete from public.eco_tickets where expires_at < now() - interval '1 day';
  insert into public.eco_tickets (ticket_hash, member_id, app, entitled, expires_at) values (p_hash, v_id, p_app, coalesce(p_entitled, false), now() + interval '60 seconds');
  return jsonb_build_object('ok', true, 'url', v_app.url);
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_ticket_owner(p_hash text, p_app text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select m.email from public.eco_tickets t
  join public.eco_members m on m.id = t.member_id and m.left_at is null
  where t.ticket_hash = p_hash and t.app = p_app and t.used_at is null and t.expires_at > now()
    and exists (select 1 from public.eco_apps a where a.key = t.app and a.connected and a.sso);
$function$
;

CREATE OR REPLACE FUNCTION public.eco_ticket_redeem(p_hash text, p_app text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_member uuid;
  v_entitled boolean;
  v_email text;
begin
  update public.eco_tickets t set used_at = now()
  where t.ticket_hash = p_hash and t.app = p_app and t.used_at is null and t.expires_at > now()
    and exists (select 1 from public.eco_apps a where a.key = t.app and a.connected and a.sso)
  returning t.member_id, t.entitled into v_member, v_entitled;
  if v_member is null then return jsonb_build_object('ok', false); end if;
  select email into v_email from public.eco_members where id = v_member and left_at is null;
  if v_email is null then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'email', v_email, 'entitled', v_entitled);
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_upgrade_decide(p_id uuid, p_limit integer, p_by text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_r public.eco_upgrade_requests;
begin
  select * into v_r from public.eco_upgrade_requests where id = p_id and status = 'pending' for update;
  if v_r.id is null then raise exception 'eco_upgrade_decide: لا طلب معلّق بهذا المعرّف' using errcode = '22023'; end if;
  if p_limit is null then
    update public.eco_upgrade_requests set status = 'declined', decided_at = now(), decided_by = p_by where id = p_id;
  else
    if p_limit not between 1 and 1000 then raise exception 'eco_upgrade_decide: حد غير صحيح' using errcode = '22023'; end if;
    insert into public.eco_quotas (email, app, project_limit, granted_by) values (v_r.email, v_r.app, p_limit, p_by)
    on conflict (email, app) do update set project_limit = excluded.project_limit, granted_by = excluded.granted_by, granted_at = now();
    update public.eco_upgrade_requests set status = 'granted', decided_at = now(), decided_by = p_by where id = p_id;
  end if;
  return public.eco_upgrades_admin();
end
$function$
;

CREATE OR REPLACE FUNCTION public.eco_upgrades_admin()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'email', r.email, 'app', r.app, 'status', r.status, 'requested_at', r.requested_at,
      'decided_at', r.decided_at, 'decided_by', r.decided_by,
      'used', public.eco_projects_used(r.email, r.app), 'limit', public.eco_project_limit(r.email, r.app))
    order by (r.status = 'pending') desc, r.requested_at desc), '[]'::jsonb)
  from (select * from public.eco_upgrade_requests order by requested_at desc limit 200) r;
$function$
;

CREATE OR REPLACE FUNCTION public.get_my_admin_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT role_id FROM public.admin_users
  WHERE id = auth.uid() AND is_active = true
  LIMIT 1;
$function$
;

CREATE OR REPLACE FUNCTION public.has_permission(p_system text, p_permission text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users au
    JOIN public.admin_role_permissions arp ON arp.role_id = au.role_id
    WHERE au.id = auth.uid()
      AND au.is_active = true
      AND (arp.system = p_system OR arp.system = '*')
      AND arp.permission = p_permission
  );
$function$
;

CREATE OR REPLACE FUNCTION public.page_views_channel()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  new.channel := public.analytics_channel(new.referrer, new.utm_source, new.utm_medium, new.click_id_kind);
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.page_views_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  m text; d text; nm int; nd int;
begin
  if new.source = 'edge' then
    m := 'm' || to_char(date_trunc('minute', now()) at time zone 'UTC', 'YYYYMMDDHH24MI');
    d := 'd' || to_char((now() at time zone 'Asia/Riyadh')::date, 'YYYYMMDD');
    insert into public.page_views_edge_budget as b (bucket, n) values (m, 1)
      on conflict (bucket) do update set n = b.n + 1 returning b.n into nm;
    if nm = 1 then
      delete from public.page_views_edge_budget where bucket like 'm%' and bucket < 'm' || to_char(date_trunc('minute', now() - interval '1 hour') at time zone 'UTC', 'YYYYMMDDHH24MI');
      delete from public.page_views_edge_budget where bucket like 'd%' and bucket < 'd' || to_char((now() at time zone 'Asia/Riyadh')::date - 2, 'YYYYMMDD');
    end if;
    -- سقف الدقيقة أولًا (يعدّ المحاولات)، وعدّاد اليوم لا يزيد إلا للصف المقبول: إغراق دقيقة لا يغلق اليوم
    if nm > 1000 then
      perform public.analytics_reject('over_cap', new.site, 1);
      return null;
    end if;
    insert into public.page_views_edge_budget as b (bucket, n) values (d, 1)
      on conflict (bucket) do update set n = b.n + 1 where b.n < 60000 returning b.n into nd;
    if nd is null then
      perform public.analytics_reject('over_cap', new.site, 1);
      return null;
    end if;
    return new;
  end if;
  if (select count(*) from public.page_views where created_at > now() - interval '1 minute' and source = 'legacy') >= 600 then
    return null;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.planner_can_read_project(pid text, uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select planner_is_approved (uid) and exists (
    select 1 from public.planner_projects p
    where p.id = pid and (
      p.owner = uid
      or planner_is_owner (uid)
      or (p.origin = 'manzuma' and planner_is_manzuma (uid))
      or planner_shared_with_me (p.id, uid)));
$function$
;

CREATE OR REPLACE FUNCTION public.planner_check_otp_rate(check_email text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select count(*) < 5 from public.planner_otp_attempts
  where email = check_email and created_at > now() - interval '1 hour';
$function$
;

CREATE OR REPLACE FUNCTION public.planner_guard_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.owner is distinct from old.owner
     and coalesce(current_setting('planner.transfer_ok', true), '') <> '1' then
    raise exception 'الملكية تُنقَل بـplanner_transfer_ownership وحدها'
      using errcode = '42501';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.planner_handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  insert into public.planner_profiles (id, email, status, role)
  values (new.id, new.email, 'pending', 'member')
  on conflict (id) do nothing;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.planner_hook_secret()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'planner_hook_secret';
$function$
;

CREATE OR REPLACE FUNCTION public.planner_is_approved(uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (select 1 from public.planner_profiles
                 where id = uid and status = 'approved');
$function$
;

CREATE OR REPLACE FUNCTION public.planner_is_manzuma(uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (select 1 from public.planner_profiles
                 where id = uid and role in ('manzuma','owner') and status = 'approved');
$function$
;

CREATE OR REPLACE FUNCTION public.planner_is_owner(uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (select 1 from public.planner_profiles
                 where id = uid and role = 'owner' and status = 'approved');
$function$
;

CREATE OR REPLACE FUNCTION public.planner_keepalive_ping()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare prev timestamptz; n bigint;
begin
  -- تُقرأ النبضةُ السابقة **قبل** استبدالها: هي الدليل. فزائرٌ
  -- ينادي الدالّة يدوياً يصير نبضةً بنفسه، فلو أُرجعت الجديدةُ
  -- وحدها لقالت «الآن» دائماً ولم تُثبت جدولاً.
  select last_ping, pings into prev, n
    from public.planner_heartbeat where id = 1;

  insert into public.planner_heartbeat as h (id, last_ping, pings)
  values (1, now(), 1)
  on conflict (id) do update
    set last_ping = now(), pings = h.pings + 1;

  return jsonb_build_object('previous', prev, 'pings', coalesce(n, 0) + 1);
end $function$
;

CREATE OR REPLACE FUNCTION public.planner_log_otp_attempt(log_email text, was_success boolean)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  insert into public.planner_otp_attempts(email, success) values (log_email, was_success);
$function$
;

CREATE OR REPLACE FUNCTION public.planner_lookup_user_by_email(lookup_email text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select id from public.planner_profiles
  where email = lookup_email and status = 'approved'
    and public.planner_is_approved(auth.uid())
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.planner_notify_workbench()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE pid text;
BEGIN
  -- الحقل يُقرأ هنا لا في DECLARE: خطأ في DECLARE لا يلتقطه EXCEPTION أدناه فيُسقط الحفظ
  IF TG_TABLE_NAME = 'planner_plan_summaries' THEN
    pid := NEW.project_id;
  ELSE
    pid := NEW.id;
  END IF;
  PERFORM net.http_post(
    url     := 'https://urdgaplsjirwqovpncbn.supabase.co/functions/v1/planner-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'x-planner-hook', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'planner_hook_secret')),
    body    := jsonb_build_object('mode', 'push', 'planId', pid),
    timeout_milliseconds := 20000);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;   -- التنبيه لا يُسقط حفظ الخطة أبداً
END $function$
;

CREATE OR REPLACE FUNCTION public.planner_owns_project(pid text, uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (select 1 from public.planner_projects
                 where id = pid and owner = uid);
$function$
;

CREATE OR REPLACE FUNCTION public.planner_shared_with_me(pid text, uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (select 1 from public.planner_project_shares
                 where project_id = pid and shared_with = uid);
$function$
;

CREATE OR REPLACE FUNCTION public.planner_shared_with_me_edit(pid text, uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (select 1 from public.planner_project_shares
                 where project_id = pid and shared_with = uid and permission = 'edit');
$function$
;

CREATE OR REPLACE FUNCTION public.planner_touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin new.updated_at = now(); return new; end $function$
;

CREATE OR REPLACE FUNCTION public.planner_transfer_ownership(pid text, new_owner uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  cur uuid;
  me  uuid := auth.uid();
begin
  if me is null then
    raise exception 'لا جلسة' using errcode = '42501';
  end if;

  select owner into cur from public.planner_projects where id = pid;
  if cur is null then
    raise exception 'لا توجد خطة بهذا المعرّف' using errcode = 'P0002';
  end if;

  -- مالك الخطة وحده، أو مشرف المنظومة
  if not (cur = me or public.planner_is_owner (me)) then
    raise exception 'نقل الملكية لمالك الخطة وحده' using errcode = '42501';
  end if;

  if new_owner = cur then
    raise exception 'هو مالكها أصلاً' using errcode = '22023';
  end if;

  -- لا تُنقَل خطةٌ إلى من لا يستطيع فتحها: غيرُ المعتمَد لا تراه
  -- سياسةُ القراءة، فالنقل إليه إخفاءٌ للخطة لا تسليمٌ لها
  if not public.planner_is_approved (new_owner) then
    raise exception 'المنقول إليه غير معتمَد في المنظومة' using errcode = '42501';
  end if;

  -- المالك السابق يصير محرِّراً: النقل تسليمُ قرارٍ لا مصادرةُ عمل،
  -- وسحبُ وصولِ صاحبها فجأةً أثرٌ لا يطلبه من ينقل
  insert into public.planner_project_shares (project_id, shared_with, shared_by, permission)
       values (pid, cur, me, 'edit')
  on conflict (project_id, shared_with)
    do update set permission = 'edit';

  -- ومشاركةُ المالك الجديد تُحذَف: دورُه الآن فوقها، وبقاؤها يُظهره
  -- في قائمة «المُشارَك معهم» بدورٍ أدنى ممّا يملك
  delete from public.planner_project_shares
   where project_id = pid and shared_with = new_owner;

  -- الرايةُ تُرفَع للمعاملة وحدها، فيعرف الحارسُ أن هذا نقلٌ مسمّى
  perform set_config('planner.transfer_ok', '1', true);
  update public.planner_projects set owner = new_owner where id = pid;
  perform set_config('planner.transfer_ok', '', true);
  return new_owner;
end $function$
;

CREATE OR REPLACE FUNCTION public.totp_encrypt(p_secret text)
 RETURNS bytea
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k text := public.totp_key(); e bytea;
begin
  if k is null or p_secret is null then return null; end if;
  begin
    e := extensions.pgp_sym_encrypt(p_secret, k, 'cipher-algo=aes256');
    if extensions.pgp_sym_decrypt(e, k) is distinct from p_secret then return null; end if;
    return e;
  exception when others then
    return null;
  end;
end; $function$
;

CREATE OR REPLACE FUNCTION public.totp_key()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k text;
begin
  if to_regclass('vault.decrypted_secrets') is null then return null; end if;
  begin
    execute 'select d.decrypted_secret from vault.decrypted_secrets d where d.name = $1 limit 1' into k using 'admin_totp_key';
  exception when insufficient_privilege then
    return null;
  end;
  return nullif(k, '');
end; $function$
;

CREATE OR REPLACE FUNCTION public.totp_key_ensure()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.totp_key() is not null then return true; end if;
  if to_regclass('vault.secrets') is null
    or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'vault' and p.proname = 'create_secret')
    or to_regprocedure('extensions.gen_random_bytes(integer)') is null then
    return false;
  end if;
  begin
    execute 'select vault.create_secret(encode(extensions.gen_random_bytes(32), ''base64''), $1, $2)'
      using 'admin_totp_key', 'مفتاح تشفير أسرار تطبيق المصادقة للإدارة (admin_users.totp_secret_enc). لا يُحذف ولا يُدوَّر يدويًا';
  exception
    when unique_violation then null; -- أنشأه استدعاء متزامن
    when insufficient_privilege then return false; -- لا صلاحية على Vault: يبقى النص يعمل
  end;
  return public.totp_key() is not null;
end; $function$
;

CREATE OR REPLACE FUNCTION public.totp_secret_get(p_admin_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare e bytea; p text; k text; s text;
begin
  select u.totp_secret_enc, u.totp_secret into e, p from public.admin_users u where u.id = p_admin_id;
  if e is null then return p; end if;
  k := public.totp_key();
  if k is null then raise exception 'totp_decrypt_failed'; end if;
  begin
    s := extensions.pgp_sym_decrypt(e, k);
  exception when others then
    raise exception 'totp_decrypt_failed';
  end;
  return s;
end; $function$
;

CREATE OR REPLACE FUNCTION public.totp_secret_set(p_admin_id uuid, p_secret text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare e bytea;
begin
  if p_secret is null then
    update public.admin_users u set totp_secret = null, totp_secret_enc = null where u.id = p_admin_id;
    return case when found then 'cleared' else 'missing' end;
  end if;
  if p_secret !~ '^[A-Z2-7]{16,128}$' then raise exception 'invalid_secret' using errcode = '22023'; end if;
  -- المفتاح يُنشأ إن غاب (Vault فُعّل بعد الترحيل، أو فُقد المفتاح فأُعيد ضبط الأسرار)، ولا يُستبدل مفتاح قائم
  perform public.totp_key_ensure();
  e := public.totp_encrypt(p_secret);
  if e is null then
    raise notice 'totp_encryption_unavailable';
    update public.admin_users u set totp_secret = p_secret, totp_secret_enc = null where u.id = p_admin_id;
    return case when found then 'plain' else 'missing' end;
  end if;
  update public.admin_users u set totp_secret_enc = e, totp_secret = null where u.id = p_admin_id;
  return case when found then 'encrypted' else 'missing' end;
end; $function$
;

CREATE OR REPLACE FUNCTION public.totp_secrets_encrypt()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; e bytea; n integer := 0;
begin
  if not public.totp_key_ensure() then
    raise notice 'totp_encryption_unavailable: Vault أو pgcrypto غير متاح، تبقى الأسرار نصًا وتعمل كما كانت';
    return 0;
  end if;
  for r in select u.id, u.totp_secret from public.admin_users u where u.totp_secret is not null and u.totp_secret_enc is null for update loop
    e := public.totp_encrypt(r.totp_secret);
    if e is null then
      raise notice 'totp_encrypt_skipped: %', r.id;
      continue;
    end if;
    update public.admin_users u set totp_secret_enc = e, totp_secret = null where u.id = r.id and u.totp_secret = r.totp_secret;
    n := n + 1;
  end loop;
  return n;
end; $function$
;

do $$ begin
  create policy "Allow read all" on public.app_content as PERMISSIVE for SELECT to public using (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_heartbeat_read on public.planner_heartbeat as PERMISSIVE for SELECT to anon, authenticated using (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_links_delete on public.planner_links as PERMISSIVE for DELETE to public using (((owner = auth.uid()) OR planner_is_owner(auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_links_insert on public.planner_links as PERMISSIVE for INSERT to public with check ((planner_is_approved(auth.uid()) AND (owner = auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_links_select on public.planner_links as PERMISSIVE for SELECT to public using ((planner_is_approved(auth.uid()) AND ((owner = auth.uid()) OR planner_is_owner(auth.uid()))));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_links_update on public.planner_links as PERMISSIVE for UPDATE to public using (((owner = auth.uid()) OR planner_is_owner(auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_mlinks_delete on public.planner_master_links as PERMISSIVE for DELETE to public using ((planner_owns_project(master_id, auth.uid()) OR planner_is_owner(auth.uid()) OR planner_shared_with_me_edit(master_id, auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_mlinks_insert on public.planner_master_links as PERMISSIVE for INSERT to public with check ((planner_is_approved(auth.uid()) AND (created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM planner_projects p
  WHERE (p.id = planner_master_links.plan_id))) AND (planner_owns_project(master_id, auth.uid()) OR planner_is_owner(auth.uid()) OR planner_shared_with_me_edit(master_id, auth.uid()))));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_mlinks_select on public.planner_master_links as PERMISSIVE for SELECT to public using (((EXISTS ( SELECT 1
   FROM planner_projects m
  WHERE (m.id = planner_master_links.master_id))) OR (EXISTS ( SELECT 1
   FROM planner_projects p
  WHERE (p.id = planner_master_links.plan_id)))));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_mlinks_update on public.planner_master_links as PERMISSIVE for UPDATE to public using ((planner_owns_project(master_id, auth.uid()) OR planner_is_owner(auth.uid()) OR planner_shared_with_me_edit(master_id, auth.uid()))) with check ((planner_owns_project(master_id, auth.uid()) OR planner_is_owner(auth.uid()) OR planner_shared_with_me_edit(master_id, auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_summaries_delete on public.planner_plan_summaries as PERMISSIVE for DELETE to public using ((planner_owns_project(project_id, auth.uid()) OR planner_is_owner(auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_summaries_insert on public.planner_plan_summaries as PERMISSIVE for INSERT to public with check ((planner_is_approved(auth.uid()) AND (planner_owns_project(project_id, auth.uid()) OR planner_is_owner(auth.uid()) OR planner_shared_with_me_edit(project_id, auth.uid()))));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_summaries_select on public.planner_plan_summaries as PERMISSIVE for SELECT to public using (((EXISTS ( SELECT 1
   FROM planner_projects p
  WHERE (p.id = planner_plan_summaries.project_id))) OR (EXISTS ( SELECT 1
   FROM (planner_master_links l
     JOIN planner_projects m ON ((m.id = l.master_id)))
  WHERE ((l.plan_id = planner_plan_summaries.project_id) AND planner_can_read_project(l.plan_id, l.created_by))))));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_summaries_update on public.planner_plan_summaries as PERMISSIVE for UPDATE to public using ((planner_owns_project(project_id, auth.uid()) OR planner_is_owner(auth.uid()) OR planner_shared_with_me_edit(project_id, auth.uid()))) with check ((planner_owns_project(project_id, auth.uid()) OR planner_is_owner(auth.uid()) OR planner_shared_with_me_edit(project_id, auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_profiles_insert on public.planner_profiles as PERMISSIVE for INSERT to public with check (((id = auth.uid()) AND (COALESCE(status, 'pending'::text) = 'pending'::text) AND (COALESCE(role, 'member'::text) = 'member'::text)));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_profiles_owner_update on public.planner_profiles as PERMISSIVE for UPDATE to public using (planner_is_owner(auth.uid())) with check (planner_is_owner(auth.uid()));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_profiles_select on public.planner_profiles as PERMISSIVE for SELECT to public using (((id = auth.uid()) OR planner_is_owner(auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_shares_delete on public.planner_project_shares as PERMISSIVE for DELETE to public using ((planner_is_owner(auth.uid()) OR planner_owns_project(project_id, auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_shares_insert on public.planner_project_shares as PERMISSIVE for INSERT to public with check ((planner_is_owner(auth.uid()) OR planner_owns_project(project_id, auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_shares_select on public.planner_project_shares as PERMISSIVE for SELECT to public using (((shared_with = auth.uid()) OR (shared_by = auth.uid()) OR planner_is_owner(auth.uid()) OR planner_owns_project(project_id, auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_shares_update on public.planner_project_shares as PERMISSIVE for UPDATE to public using ((planner_is_owner(auth.uid()) OR planner_owns_project(project_id, auth.uid()))) with check ((planner_is_owner(auth.uid()) OR planner_owns_project(project_id, auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_projects_delete on public.planner_projects as PERMISSIVE for DELETE to public using (((owner = auth.uid()) OR planner_is_owner(auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_projects_insert on public.planner_projects as PERMISSIVE for INSERT to public with check ((planner_is_approved(auth.uid()) AND (owner = auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_projects_select on public.planner_projects as PERMISSIVE for SELECT to public using ((planner_is_approved(auth.uid()) AND ((owner = auth.uid()) OR planner_is_owner(auth.uid()) OR ((origin = 'manzuma'::text) AND planner_is_manzuma(auth.uid())) OR planner_shared_with_me(id, auth.uid()))));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_projects_update on public.planner_projects as PERMISSIVE for UPDATE to public using (((owner = auth.uid()) OR planner_is_owner(auth.uid()) OR planner_shared_with_me_edit(id, auth.uid()))) with check (((owner = auth.uid()) OR planner_is_owner(auth.uid()) OR planner_shared_with_me_edit(id, auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_resources_delete on public.planner_resources as PERMISSIVE for DELETE to public using (((owner = auth.uid()) OR planner_is_owner(auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_resources_insert on public.planner_resources as PERMISSIVE for INSERT to public with check ((planner_is_approved(auth.uid()) AND (owner = auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_resources_select on public.planner_resources as PERMISSIVE for SELECT to public using ((planner_is_approved(auth.uid()) AND ((owner = auth.uid()) OR planner_is_owner(auth.uid()))));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy planner_resources_update on public.planner_resources as PERMISSIVE for UPDATE to public using (((owner = auth.uid()) OR planner_is_owner(auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy "Allow read all" on public.process_details as PERMISSIVE for SELECT to public using (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy service_only on public.totp_attempts as PERMISSIVE for ALL to public using (false);
exception when duplicate_object then null; end $$;

CREATE OR REPLACE TRIGGER audit_log_frozen BEFORE DELETE OR UPDATE ON leaders.audit_log FOR EACH ROW EXECUTE FUNCTION leaders.audit_append_only();

CREATE OR REPLACE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON leaders.audit_log FOR EACH STATEMENT EXECUTE FUNCTION leaders.audit_no_truncate();

CREATE OR REPLACE TRIGGER capstone_assessments_append_only BEFORE UPDATE ON leaders.capstone_assessments FOR EACH ROW EXECUTE FUNCTION leaders.capstone_assessments_append_only();

CREATE OR REPLACE TRIGGER capstone_assessments_panel_append_only BEFORE DELETE ON leaders.capstone_assessments FOR EACH ROW EXECUTE FUNCTION leaders.capstone_assessments_panel_guard();

CREATE OR REPLACE TRIGGER capstone_change_requests_guard BEFORE UPDATE ON leaders.capstone_change_requests FOR EACH ROW EXECUTE FUNCTION leaders.capstone_change_requests_guard();

CREATE OR REPLACE TRIGGER capstone_resets_link AFTER INSERT ON leaders.capstone_resets FOR EACH ROW WHEN ((((new.archived -> 'context'::text) ->> 'reason'::text) = 'new_program'::text)) EXECUTE FUNCTION leaders.archive_links_enrollment();

CREATE OR REPLACE TRIGGER card_reopen_requests_guard BEFORE UPDATE ON leaders.card_reopen_requests FOR EACH ROW EXECUTE FUNCTION leaders.card_reopen_requests_guard();

CREATE OR REPLACE TRIGGER certificate_decision_log_append_only BEFORE UPDATE ON leaders.certificate_decision_log FOR EACH ROW EXECUTE FUNCTION leaders.certificate_decision_log_append_only();

CREATE OR REPLACE TRIGGER cohort_release_pinned BEFORE UPDATE OF content_release ON leaders.cohorts FOR EACH ROW EXECUTE FUNCTION leaders.cohort_release_pinned();

CREATE OR REPLACE TRIGGER cohort_version_pinned BEFORE INSERT OR UPDATE OF program_version_id, program_id ON leaders.cohorts FOR EACH ROW EXECUTE FUNCTION leaders.cohort_version_pinned();

CREATE OR REPLACE TRIGGER cohorts_org_default_advisor BEFORE INSERT ON leaders.cohorts FOR EACH ROW EXECUTE FUNCTION leaders.cohorts_org_default_advisor();

CREATE OR REPLACE TRIGGER cohorts_touch BEFORE UPDATE ON leaders.cohorts FOR EACH ROW EXECUTE FUNCTION leaders.touch_updated_at();

CREATE OR REPLACE TRIGGER consent_events_frozen BEFORE DELETE OR UPDATE ON leaders.consent_events FOR EACH ROW EXECUTE FUNCTION leaders.consent_events_frozen();

CREATE OR REPLACE TRIGGER consent_events_no_truncate BEFORE TRUNCATE ON leaders.consent_events FOR EACH STATEMENT EXECUTE FUNCTION leaders.consent_events_frozen();

CREATE OR REPLACE TRIGGER content_items_provenance BEFORE INSERT OR UPDATE ON leaders.content_items FOR EACH ROW EXECUTE FUNCTION leaders.content_provenance();

CREATE OR REPLACE TRIGGER content_patches_frozen BEFORE DELETE OR UPDATE ON leaders.content_patches FOR EACH ROW EXECUTE FUNCTION leaders.content_ledger_frozen();

CREATE OR REPLACE TRIGGER content_releases_frozen BEFORE DELETE OR UPDATE ON leaders.content_releases FOR EACH ROW EXECUTE FUNCTION leaders.content_ledger_frozen();

CREATE OR REPLACE TRIGGER enrollments_close BEFORE INSERT OR UPDATE OF status ON leaders.enrollments FOR EACH ROW EXECUTE FUNCTION leaders.enrollment_close();

CREATE OR REPLACE TRIGGER enrollments_touch BEFORE UPDATE ON leaders.enrollments FOR EACH ROW EXECUTE FUNCTION leaders.touch_updated_at();

CREATE OR REPLACE TRIGGER final_evaluations_seal AFTER INSERT OR UPDATE OF status, decision, score, decided_at ON leaders.final_evaluations FOR EACH ROW EXECUTE FUNCTION leaders.final_seals_enrollment();

CREATE OR REPLACE TRIGGER grid_cells_provenance BEFORE INSERT OR UPDATE ON leaders.grid_cells FOR EACH ROW EXECUTE FUNCTION leaders.content_provenance();

CREATE OR REPLACE TRIGGER grid_cells_touch BEFORE UPDATE ON leaders.grid_cells FOR EACH ROW EXECUTE FUNCTION leaders.touch_updated_at();

CREATE OR REPLACE TRIGGER guidance_eval_sets_guard BEFORE UPDATE ON leaders.guidance_eval_sets FOR EACH ROW EXECUTE FUNCTION leaders.guidance_eval_sets_guard();

CREATE OR REPLACE TRIGGER handbook_modules_provenance BEFORE INSERT OR UPDATE ON leaders.handbook_modules FOR EACH ROW EXECUTE FUNCTION leaders.content_provenance();

CREATE OR REPLACE TRIGGER handbook_quiz_locked BEFORE UPDATE OF quiz_md ON leaders.handbook_modules FOR EACH ROW EXECUTE FUNCTION leaders.handbook_quiz_locked();

CREATE OR REPLACE TRIGGER instruments_provenance BEFORE INSERT OR UPDATE ON leaders.instruments FOR EACH ROW EXECUTE FUNCTION leaders.content_provenance();

CREATE OR REPLACE TRIGGER journey_stages_provenance BEFORE INSERT OR UPDATE ON leaders.journey_stages FOR EACH ROW EXECUTE FUNCTION leaders.content_provenance();

CREATE OR REPLACE TRIGGER katon_sentences_provenance BEFORE INSERT OR UPDATE ON leaders.katon_sentences FOR EACH ROW EXECUTE FUNCTION leaders.content_provenance();

CREATE OR REPLACE TRIGGER katon_topics_provenance BEFORE INSERT OR UPDATE ON leaders.katon_topics FOR EACH ROW EXECUTE FUNCTION leaders.content_provenance();

CREATE OR REPLACE TRIGGER lab_spec_locked BEFORE UPDATE OF spec ON leaders.lab_items FOR EACH ROW EXECUTE FUNCTION leaders.lab_spec_locked();

CREATE OR REPLACE TRIGGER learning_models_provenance BEFORE INSERT OR UPDATE ON leaders.learning_models FOR EACH ROW EXECUTE FUNCTION leaders.content_provenance();

CREATE OR REPLACE TRIGGER model_submissions_previous_clear BEFORE INSERT OR UPDATE ON leaders.model_submissions FOR EACH ROW EXECUTE FUNCTION leaders.model_submissions_previous_clear();

CREATE OR REPLACE TRIGGER ops_status_keep_latest BEFORE UPDATE ON leaders.ops_status FOR EACH ROW EXECUTE FUNCTION leaders.ops_status_keep_latest();

CREATE OR REPLACE TRIGGER organizations_name_sync AFTER UPDATE OF name ON leaders.organizations FOR EACH ROW EXECUTE FUNCTION leaders.sync_org_name_to_participants();

CREATE OR REPLACE TRIGGER organizations_touch BEFORE UPDATE ON leaders.organizations FOR EACH ROW EXECUTE FUNCTION leaders.touch_updated_at();

CREATE OR REPLACE TRIGGER participant_emails_email_owner BEFORE INSERT OR UPDATE OF email ON leaders.participant_emails FOR EACH ROW EXECUTE FUNCTION leaders.email_owner_guard();

CREATE OR REPLACE TRIGGER participants_close_enrollment AFTER UPDATE OF status ON leaders.participants FOR EACH ROW EXECUTE FUNCTION leaders.withdrawal_closes_enrollment();

CREATE OR REPLACE TRIGGER participants_email_owner BEFORE INSERT OR UPDATE OF email ON leaders.participants FOR EACH ROW EXECUTE FUNCTION leaders.email_owner_guard();

CREATE OR REPLACE TRIGGER participants_merge_erase BEFORE DELETE ON leaders.participants FOR EACH ROW EXECUTE FUNCTION leaders.participant_merge_erase();

CREATE OR REPLACE TRIGGER participants_org_name BEFORE INSERT OR UPDATE OF organization_id, organization_name ON leaders.participants FOR EACH ROW EXECUTE FUNCTION leaders.sync_participant_org_name();

CREATE OR REPLACE TRIGGER participants_touch BEFORE UPDATE ON leaders.participants FOR EACH ROW EXECUTE FUNCTION leaders.touch_updated_at();

CREATE OR REPLACE TRIGGER placement_model_touch BEFORE UPDATE ON leaders.placement_model FOR EACH ROW EXECUTE FUNCTION leaders.touch_updated_at();

CREATE OR REPLACE TRIGGER program_versions_frozen BEFORE UPDATE ON leaders.program_versions FOR EACH ROW EXECUTE FUNCTION leaders.program_version_frozen();

CREATE OR REPLACE TRIGGER questions_provenance BEFORE INSERT OR UPDATE ON leaders.questions FOR EACH ROW EXECUTE FUNCTION leaders.content_provenance();

CREATE OR REPLACE TRIGGER stage_requirements_provenance BEFORE INSERT OR UPDATE ON leaders.stage_requirements FOR EACH ROW EXECUTE FUNCTION leaders.content_provenance();

CREATE OR REPLACE TRIGGER tool_pages_frozen BEFORE DELETE OR UPDATE ON leaders.tool_pages FOR EACH ROW EXECUTE FUNCTION leaders.tool_pages_frozen();

CREATE OR REPLACE TRIGGER track_profiles_touch BEFORE UPDATE ON leaders.track_profiles FOR EACH ROW EXECUTE FUNCTION leaders.touch_updated_at();

CREATE OR REPLACE TRIGGER tracks_provenance BEFORE INSERT OR UPDATE ON leaders.tracks FOR EACH ROW EXECUTE FUNCTION leaders.content_provenance();

CREATE OR REPLACE TRIGGER tracks_touch BEFORE UPDATE ON leaders.tracks FOR EACH ROW EXECUTE FUNCTION leaders.touch_updated_at();

CREATE OR REPLACE TRIGGER admin_audit_log_frozen BEFORE DELETE OR UPDATE ON public.admin_audit_log FOR EACH ROW EXECUTE FUNCTION leaders.audit_append_only();

CREATE OR REPLACE TRIGGER admin_audit_log_no_truncate BEFORE TRUNCATE ON public.admin_audit_log FOR EACH STATEMENT EXECUTE FUNCTION leaders.audit_no_truncate();

CREATE OR REPLACE TRIGGER admin_owner_guard BEFORE INSERT OR DELETE OR UPDATE ON public.admin_users FOR EACH ROW EXECUTE FUNCTION admin_owner_guard();

CREATE OR REPLACE TRIGGER contact_requests_guard BEFORE INSERT ON public.contact_requests FOR EACH ROW EXECUTE FUNCTION contact_requests_guard();

CREATE OR REPLACE TRIGGER page_views_channel BEFORE INSERT OR UPDATE OF referrer, utm_source, utm_medium, click_id_kind ON public.page_views FOR EACH ROW EXECUTE FUNCTION page_views_channel();

CREATE OR REPLACE TRIGGER page_views_guard BEFORE INSERT ON public.page_views FOR EACH ROW EXECUTE FUNCTION page_views_guard();

CREATE OR REPLACE TRIGGER planner_summaries_notify_wb AFTER INSERT OR UPDATE ON public.planner_plan_summaries FOR EACH ROW EXECUTE FUNCTION planner_notify_workbench();

CREATE OR REPLACE TRIGGER eco_planner_trial_approve AFTER INSERT ON public.planner_profiles FOR EACH ROW WHEN (((new.status = 'pending'::text) AND (new.role = 'member'::text))) EXECUTE FUNCTION eco_planner_trial_approve();

CREATE OR REPLACE TRIGGER eco_planner_origin_guard BEFORE INSERT OR UPDATE OF origin ON public.planner_projects FOR EACH ROW EXECUTE FUNCTION eco_planner_origin_guard();

CREATE OR REPLACE TRIGGER eco_planner_project_limit BEFORE INSERT ON public.planner_projects FOR EACH ROW EXECUTE FUNCTION eco_planner_project_limit();

CREATE OR REPLACE TRIGGER planner_projects_notify_wb AFTER INSERT OR UPDATE OF data, updated, name ON public.planner_projects FOR EACH ROW EXECUTE FUNCTION planner_notify_workbench();

CREATE OR REPLACE TRIGGER planner_projects_owner_guard BEFORE UPDATE ON public.planner_projects FOR EACH ROW EXECUTE FUNCTION planner_guard_owner();

CREATE OR REPLACE TRIGGER trg_planner_projects_touch BEFORE UPDATE ON public.planner_projects FOR EACH ROW EXECUTE FUNCTION planner_touch_updated_at();

CREATE OR REPLACE TRIGGER trg_planner_resources_touch BEFORE UPDATE ON public.planner_resources FOR EACH ROW EXECUTE FUNCTION planner_touch_updated_at();

revoke all on function leaders.action_timings_add(p_rows jsonb) from public, anon, authenticated, service_role;
grant execute on function leaders.action_timings_add(p_rows jsonb) to service_role;

revoke all on function leaders.agent_admin_conversations(p_from timestamp with time zone, p_to timestamp with time zone, p_limit integer, p_offset integer, p_who text) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_admin_conversations(p_from timestamp with time zone, p_to timestamp with time zone, p_limit integer, p_offset integer, p_who text) to service_role;

revoke all on function leaders.agent_admin_counts(p_since timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_admin_counts(p_since timestamp with time zone) to service_role;

revoke all on function leaders.agent_admin_usage(p_since timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_admin_usage(p_since timestamp with time zone) to service_role;

revoke all on function leaders.agent_claim_message(p_id uuid, p_max integer, p_at timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_claim_message(p_id uuid, p_max integer, p_at timestamp with time zone) to service_role;

revoke all on function leaders.agent_eval_add_cost(p_id uuid, p_delta bigint) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_eval_add_cost(p_id uuid, p_delta bigint) to service_role;

revoke all on function leaders.agent_eval_lease(p_id uuid, p_seconds integer) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_eval_lease(p_id uuid, p_seconds integer) to service_role;

revoke all on function leaders.agent_ip_calls(p_ip inet, p_since timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_ip_calls(p_ip inet, p_since timestamp with time zone) to service_role;

revoke all on function leaders.agent_key_clear(p_by text) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_key_clear(p_by text) to service_role;

revoke all on function leaders.agent_key_set(p_key text, p_by text) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_key_set(p_key text, p_by text) to service_role;

revoke all on function leaders.agent_key_status(p_ok boolean, p_error text, p_source text) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_key_status(p_ok boolean, p_error text, p_source text) to service_role;

revoke all on function leaders.agent_purge_expired() from public, anon, authenticated, service_role;
grant execute on function leaders.agent_purge_expired() to service_role;

revoke all on function leaders.agent_runtime() from public, anon, authenticated, service_role;
grant execute on function leaders.agent_runtime() to service_role;

revoke all on function leaders.agent_spend_alert(p_day date, p_level integer) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_spend_alert(p_day date, p_level integer) to service_role;

revoke all on function leaders.agent_spend_reserve(p_day date, p_micros bigint, p_cap bigint) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_spend_reserve(p_day date, p_micros bigint, p_cap bigint) to service_role;

revoke all on function leaders.agent_spend_settle(p_day date, p_delta bigint) from public, anon, authenticated, service_role;
grant execute on function leaders.agent_spend_settle(p_day date, p_delta bigint) to service_role;

revoke all on function leaders.apply_sprint_layout(p_program uuid, p_stamp text, p_stages jsonb, p_requirements jsonb, p_milestones jsonb, p_by text) from public, anon, authenticated, service_role;
grant execute on function leaders.apply_sprint_layout(p_program uuid, p_stamp text, p_stages jsonb, p_requirements jsonb, p_milestones jsonb, p_by text) to service_role;

revoke all on function leaders.apply_stage_move(p_participant uuid, p_program uuid, p_clears text[], p_writes jsonb, p_note text, p_by text) from public, anon, authenticated, service_role;
grant execute on function leaders.apply_stage_move(p_participant uuid, p_program uuid, p_clears text[], p_writes jsonb, p_note text, p_by text) to service_role;

revoke all on function leaders.approve_sponsor_exception(p_request uuid, p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text, p_kind text, p_reason text, p_by text, p_decided_at timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function leaders.approve_sponsor_exception(p_request uuid, p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text, p_kind text, p_reason text, p_by text, p_decided_at timestamp with time zone) to service_role;

revoke all on function leaders.archive_initiative(p_participant uuid, p_by text, p_models uuid[], p_context jsonb) from public, anon, authenticated, service_role;
grant execute on function leaders.archive_initiative(p_participant uuid, p_by text, p_models uuid[], p_context jsonb) to service_role;

revoke all on function leaders.archive_links_enrollment() from public, anon, authenticated, service_role;
grant execute on function leaders.archive_links_enrollment() to service_role;

revoke all on function leaders.audit_append_only() from public, anon, authenticated, service_role;
grant execute on function leaders.audit_append_only() to public, anon, authenticated, service_role;

revoke all on function leaders.audit_no_truncate() from public, anon, authenticated, service_role;
grant execute on function leaders.audit_no_truncate() to public, anon, authenticated, service_role;

revoke all on function leaders.book_proposals_save(p_module uuid, p_author_ref text, p_author_name text, p_rows jsonb, p_now timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function leaders.book_proposals_save(p_module uuid, p_author_ref text, p_author_name text, p_rows jsonb, p_now timestamp with time zone) to service_role;

revoke all on function leaders.capstone_assessments_append_only() from public, anon, authenticated, service_role;
grant execute on function leaders.capstone_assessments_append_only() to public, anon, authenticated, service_role;

revoke all on function leaders.capstone_assessments_panel_guard() from public, anon, authenticated, service_role;
grant execute on function leaders.capstone_assessments_panel_guard() to public, anon, authenticated, service_role;

revoke all on function leaders.capstone_change_requests_guard() from public, anon, authenticated, service_role;
grant execute on function leaders.capstone_change_requests_guard() to public, anon, authenticated, service_role;

revoke all on function leaders.card_reopen_requests_guard() from public, anon, authenticated, service_role;
grant execute on function leaders.card_reopen_requests_guard() to public, anon, authenticated, service_role;

revoke all on function leaders.certificate_decision_log_append_only() from public, anon, authenticated, service_role;
grant execute on function leaders.certificate_decision_log_append_only() to public, anon, authenticated, service_role;

revoke all on function leaders.cohort_has_room(p_cohort uuid, p_participant uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.cohort_has_room(p_cohort uuid, p_participant uuid) to service_role;

revoke all on function leaders.cohort_release_pinned() from public, anon, authenticated, service_role;

revoke all on function leaders.cohort_version_pinned() from public, anon, authenticated, service_role;
grant execute on function leaders.cohort_version_pinned() to public, anon, authenticated, service_role;

revoke all on function leaders.cohorts_org_default_advisor() from public, anon, authenticated, service_role;

revoke all on function leaders.consent_events_frozen() from public, anon, authenticated, service_role;

revoke all on function leaders.content_ledger_frozen() from public, anon, authenticated, service_role;

revoke all on function leaders.content_provenance() from public, anon, authenticated, service_role;
grant execute on function leaders.content_provenance() to public, anon, authenticated, service_role;

revoke all on function leaders.create_sprint_program(p_program jsonb, p_stages jsonb, p_requirements jsonb, p_milestones jsonb, p_by text) from public, anon, authenticated, service_role;
grant execute on function leaders.create_sprint_program(p_program jsonb, p_stages jsonb, p_requirements jsonb, p_milestones jsonb, p_by text) to service_role;

revoke all on function leaders.cron_job_status(p_name text) from public, anon, authenticated, service_role;
grant execute on function leaders.cron_job_status(p_name text) to service_role;

revoke all on function leaders.cron_run_begin(p_job text, p_lease_seconds integer) from public, anon, authenticated, service_role;
grant execute on function leaders.cron_run_begin(p_job text, p_lease_seconds integer) to service_role;

revoke all on function leaders.cron_run_end(p_id bigint, p_failed text[], p_errors jsonb) from public, anon, authenticated, service_role;
grant execute on function leaders.cron_run_end(p_id bigint, p_failed text[], p_errors jsonb) to service_role;

revoke all on function leaders.email_owner_guard() from public, anon, authenticated, service_role;
grant execute on function leaders.email_owner_guard() to service_role;

revoke all on function leaders.enrollment_close() from public, anon, authenticated, service_role;
grant execute on function leaders.enrollment_close() to service_role;

revoke all on function leaders.enrollment_summary(p_participant uuid, p_cohort uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.enrollment_summary(p_participant uuid, p_cohort uuid) to service_role;

revoke all on function leaders.ensure_intake_cohort(p_org uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.ensure_intake_cohort(p_org uuid) to service_role;

revoke all on function leaders.ensure_platform_cohort() from public, anon, authenticated, service_role;
grant execute on function leaders.ensure_platform_cohort() to service_role;

revoke all on function leaders.erasure_purge(p_participant uuid, p_request uuid, p_by text, p_email_hash text) from public, anon, authenticated, service_role;
grant execute on function leaders.erasure_purge(p_participant uuid, p_request uuid, p_by text, p_email_hash text) to service_role;

revoke all on function leaders.final_seals_enrollment() from public, anon, authenticated, service_role;
grant execute on function leaders.final_seals_enrollment() to service_role;

revoke all on function leaders.guidance_claim(p_participant uuid, p_body text, p_context text, p_chapter text, p_day_start timestamp with time zone, p_month_start timestamp with time zone, p_daily integer, p_monthly integer) from public, anon, authenticated, service_role;
grant execute on function leaders.guidance_claim(p_participant uuid, p_body text, p_context text, p_chapter text, p_day_start timestamp with time zone, p_month_start timestamp with time zone, p_daily integer, p_monthly integer) to service_role;

revoke all on function leaders.guidance_conversations(p_since timestamp with time zone, p_limit integer) from public, anon, authenticated, service_role;
grant execute on function leaders.guidance_conversations(p_since timestamp with time zone, p_limit integer) to service_role;

revoke all on function leaders.guidance_counts(p_participant uuid, p_since timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function leaders.guidance_counts(p_participant uuid, p_since timestamp with time zone) to service_role;

revoke all on function leaders.guidance_eval_lease(p_id uuid, p_seconds integer) from public, anon, authenticated, service_role;
grant execute on function leaders.guidance_eval_lease(p_id uuid, p_seconds integer) to service_role;

revoke all on function leaders.guidance_eval_sets_guard() from public, anon, authenticated, service_role;

revoke all on function leaders.guidance_purge_expired() from public, anon, authenticated, service_role;
grant execute on function leaders.guidance_purge_expired() to service_role;

revoke all on function leaders.guidance_report(p_since timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function leaders.guidance_report(p_since timestamp with time zone) to service_role;

revoke all on function leaders.guidance_spend_reserve(p_day date, p_micros bigint, p_cap bigint) from public, anon, authenticated, service_role;
grant execute on function leaders.guidance_spend_reserve(p_day date, p_micros bigint, p_cap bigint) to service_role;

revoke all on function leaders.guidance_spend_settle(p_day date, p_delta bigint) from public, anon, authenticated, service_role;
grant execute on function leaders.guidance_spend_settle(p_day date, p_delta bigint) to service_role;

revoke all on function leaders.handbook_quiz_locked() from public, anon, authenticated, service_role;

revoke all on function leaders.holds_seat(p_org uuid, p_participant uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.holds_seat(p_org uuid, p_participant uuid) to service_role;

revoke all on function leaders.instrument_reliability(p_instrument uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.instrument_reliability(p_instrument uuid) to service_role;

revoke all on function leaders.lab_spec_locked() from public, anon, authenticated, service_role;

revoke all on function leaders.lock_cohort_seat(p_cohort uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.lock_cohort_seat(p_cohort uuid) to service_role;

revoke all on function leaders.merge_epoch(t text) from public, anon, authenticated, service_role;
grant execute on function leaders.merge_epoch(t text) to service_role;

revoke all on function leaders.merge_fingerprint(p_mid uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.merge_fingerprint(p_mid uuid) to service_role;

revoke all on function leaders.merge_note_set(p_mid uuid, p_rel regclass, p_col text, p_row jsonb, p_new jsonb) from public, anon, authenticated, service_role;
grant execute on function leaders.merge_note_set(p_mid uuid, p_rel regclass, p_col text, p_row jsonb, p_new jsonb) to service_role;

revoke all on function leaders.merge_participants(p_keep uuid, p_dup uuid, p_actor text, p_actor_type text, p_source text) from public, anon, authenticated, service_role;
grant execute on function leaders.merge_participants(p_keep uuid, p_dup uuid, p_actor text, p_actor_type text, p_source text) to service_role;

revoke all on function leaders.merge_pk(p_rel regclass, p_row jsonb) from public, anon, authenticated, service_role;
grant execute on function leaders.merge_pk(p_rel regclass, p_row jsonb) to service_role;

revoke all on function leaders.merge_preview(p_keep uuid, p_dup uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.merge_preview(p_keep uuid, p_dup uuid) to service_role;

revoke all on function leaders.merge_qname(p_rel regclass) from public, anon, authenticated, service_role;
grant execute on function leaders.merge_qname(p_rel regclass) to service_role;

revoke all on function leaders.merge_rank(p_tbl text, r jsonb) from public, anon, authenticated, service_role;
grant execute on function leaders.merge_rank(p_tbl text, r jsonb) to service_role;

revoke all on function leaders.merge_rehome(p_mid uuid, p_rel regclass, p_from jsonb, p_to jsonb, p_depth integer) from public, anon, authenticated, service_role;
grant execute on function leaders.merge_rehome(p_mid uuid, p_rel regclass, p_from jsonb, p_to jsonb, p_depth integer) to service_role;

revoke all on function leaders.merge_resolve(p_mid uuid, p_rel regclass, p_col text, p_ctid tid, p_row jsonb, p_new jsonb, p_depth integer) from public, anon, authenticated, service_role;
grant execute on function leaders.merge_resolve(p_mid uuid, p_rel regclass, p_col text, p_ctid tid, p_row jsonb, p_new jsonb, p_depth integer) to service_role;

revoke all on function leaders.merge_summary(p_mid uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.merge_summary(p_mid uuid) to service_role;

revoke all on function leaders.model_submissions_previous_clear() from public, anon, authenticated, service_role;

revoke all on function leaders.ops_status_keep_latest() from public, anon, authenticated, service_role;

revoke all on function leaders.org_seat_holders(p_org uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.org_seat_holders(p_org uuid) to service_role;

revoke all on function leaders.org_seat_room(p_org uuid, p_participant uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.org_seat_room(p_org uuid, p_participant uuid) to service_role;

revoke all on function leaders.org_seats_used(p_org uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.org_seats_used(p_org uuid) to service_role;

revoke all on function leaders.org_seats_used_all() from public, anon, authenticated, service_role;
grant execute on function leaders.org_seats_used_all() to service_role;

revoke all on function leaders.org_target_cohort(p_org uuid, p_wanted uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.org_target_cohort(p_org uuid, p_wanted uuid) to service_role;

revoke all on function leaders.participant_email_make_primary(p_participant uuid, p_email text) from public, anon, authenticated, service_role;
grant execute on function leaders.participant_email_make_primary(p_participant uuid, p_email text) to service_role;

revoke all on function leaders.participant_merge_erase() from public, anon, authenticated, service_role;
grant execute on function leaders.participant_merge_erase() to service_role;

revoke all on function leaders.pin_sponsor_exception(p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text, p_kind text, p_reason text, p_by text) from public, anon, authenticated, service_role;
grant execute on function leaders.pin_sponsor_exception(p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text, p_kind text, p_reason text, p_by text) to service_role;

revoke all on function leaders.pin_sponsor_seat(p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text) from public, anon, authenticated, service_role;
grant execute on function leaders.pin_sponsor_seat(p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text) to service_role;

revoke all on function leaders.place_participant(p_participant uuid, p_source text, p_wanted uuid, p_actor text) from public, anon, authenticated, service_role;
grant execute on function leaders.place_participant(p_participant uuid, p_source text, p_wanted uuid, p_actor text) to service_role;

revoke all on function leaders.program_version_frozen() from public, anon, authenticated, service_role;
grant execute on function leaders.program_version_frozen() to public, anon, authenticated, service_role;

revoke all on function leaders.promote_from_platform(p_participant uuid, p_source text, p_wanted uuid, p_actor text) from public, anon, authenticated, service_role;
grant execute on function leaders.promote_from_platform(p_participant uuid, p_source text, p_wanted uuid, p_actor text) to service_role;

revoke all on function leaders.redeem_and_link_sponsor_code(p_code text, p_participant uuid, p_now timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function leaders.redeem_and_link_sponsor_code(p_code text, p_participant uuid, p_now timestamp with time zone) to service_role;

revoke all on function leaders.redeem_sponsor_code(p_code text, p_participant uuid, p_now timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function leaders.redeem_sponsor_code(p_code text, p_participant uuid, p_now timestamp with time zone) to service_role;

revoke all on function leaders.settle_payment(p_id uuid, p_patch jsonb) from public, anon, authenticated, service_role;
grant execute on function leaders.settle_payment(p_id uuid, p_patch jsonb) to service_role;

revoke all on function leaders.sprint_stamp(p_program uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.sprint_stamp(p_program uuid) to service_role;

revoke all on function leaders.sync_org_name_to_participants() from public, anon, authenticated, service_role;
grant execute on function leaders.sync_org_name_to_participants() to public, anon, authenticated, service_role;

revoke all on function leaders.sync_participant_org_name() from public, anon, authenticated, service_role;
grant execute on function leaders.sync_participant_org_name() to public, anon, authenticated, service_role;

revoke all on function leaders.tool_pages_frozen() from public, anon, authenticated, service_role;
grant execute on function leaders.tool_pages_frozen() to public, anon, authenticated, service_role;

revoke all on function leaders.touch_updated_at() from public, anon, authenticated, service_role;

revoke all on function leaders.transfer_participant(p_participant uuid, p_actor text, p_org uuid, p_set_org boolean, p_cohort uuid) from public, anon, authenticated, service_role;
grant execute on function leaders.transfer_participant(p_participant uuid, p_actor text, p_org uuid, p_set_org boolean, p_cohort uuid) to service_role;

revoke all on function leaders.unmerge_participants(p_merge uuid, p_actor_type text, p_actor text) from public, anon, authenticated, service_role;
grant execute on function leaders.unmerge_participants(p_merge uuid, p_actor_type text, p_actor text) to service_role;

revoke all on function leaders.withdrawal_closes_enrollment() from public, anon, authenticated, service_role;
grant execute on function leaders.withdrawal_closes_enrollment() to service_role;

revoke all on function leaders.workshop_days_apply(p_cohort uuid, p_requirement uuid, p_group uuid, p_ops jsonb) from public, anon, authenticated, service_role;
grant execute on function leaders.workshop_days_apply(p_cohort uuid, p_requirement uuid, p_group uuid, p_ops jsonb) to service_role;

revoke all on function leaders.workshop_days_apply_many(p_cohort uuid, p_sets jsonb) from public, anon, authenticated, service_role;
grant execute on function leaders.workshop_days_apply_many(p_cohort uuid, p_sets jsonb) to service_role;

revoke all on function public.admin_login_attempt(p_email text, p_ip text, p_max_ip integer, p_max_all integer, p_window_s integer) from public, anon, authenticated, service_role;
grant execute on function public.admin_login_attempt(p_email text, p_ip text, p_max_ip integer, p_max_all integer, p_window_s integer) to service_role;

revoke all on function public.admin_owner_guard() from public, anon, authenticated, service_role;
grant execute on function public.admin_owner_guard() to service_role;

revoke all on function public.admin_step_up_consume(p_session_hash text, p_admin uuid, p_purpose text) from public, anon, authenticated, service_role;
grant execute on function public.admin_step_up_consume(p_session_hash text, p_admin uuid, p_purpose text) to service_role;

revoke all on function public.analytics_channel(p_referrer text, p_source text, p_medium text, p_click text) from public, anon, authenticated, service_role;
grant execute on function public.analytics_channel(p_referrer text, p_source text, p_medium text, p_click text) to service_role;

revoke all on function public.analytics_crawl_put(p_day date, p_rows jsonb) from public, anon, authenticated, service_role;
grant execute on function public.analytics_crawl_put(p_day date, p_rows jsonb) to service_role;

revoke all on function public.analytics_crawl_report(p_from timestamp with time zone, p_to timestamp with time zone, p_site text) from public, anon, authenticated, service_role;
grant execute on function public.analytics_crawl_report(p_from timestamp with time zone, p_to timestamp with time zone, p_site text) to service_role;

revoke all on function public.analytics_daily(p_from timestamp with time zone, p_to timestamp with time zone, p_site text) from public, anon, authenticated, service_role;
grant execute on function public.analytics_daily(p_from timestamp with time zone, p_to timestamp with time zone, p_site text) to service_role;

revoke all on function public.analytics_pages(p_from timestamp with time zone, p_to timestamp with time zone, p_site text, p_limit integer) from public, anon, authenticated, service_role;
grant execute on function public.analytics_pages(p_from timestamp with time zone, p_to timestamp with time zone, p_site text, p_limit integer) to service_role;

revoke all on function public.analytics_reject(p_reason text, p_site text, p_n integer) from public, anon, authenticated, service_role;
grant execute on function public.analytics_reject(p_reason text, p_site text, p_n integer) to service_role;

revoke all on function public.analytics_report(p_from timestamp with time zone, p_to timestamp with time zone, p_f jsonb, p_totals_only boolean) from public, anon, authenticated, service_role;
grant execute on function public.analytics_report(p_from timestamp with time zone, p_to timestamp with time zone, p_f jsonb, p_totals_only boolean) to service_role;

revoke all on function public.analytics_report_site(p_from timestamp with time zone, p_to timestamp with time zone, p_site text) from public, anon, authenticated, service_role;
grant execute on function public.analytics_report_site(p_from timestamp with time zone, p_to timestamp with time zone, p_site text) to service_role;

revoke all on function public.analytics_retention() from public, anon, authenticated, service_role;
grant execute on function public.analytics_retention() to service_role;

revoke all on function public.analytics_salt() from public, anon, authenticated, service_role;
grant execute on function public.analytics_salt() to service_role;

revoke all on function public.analytics_sources(p_from timestamp with time zone, p_to timestamp with time zone, p_site text) from public, anon, authenticated, service_role;
grant execute on function public.analytics_sources(p_from timestamp with time zone, p_to timestamp with time zone, p_site text) to service_role;

revoke all on function public.contact_requests_guard() from public, anon, authenticated, service_role;
grant execute on function public.contact_requests_guard() to service_role;

revoke all on function public.eco_admin_overview() from public, anon, authenticated, service_role;
grant execute on function public.eco_admin_overview() to service_role;

revoke all on function public.eco_admin_tool(p_app text) from public, anon, authenticated, service_role;
grant execute on function public.eco_admin_tool(p_app text) to service_role;

revoke all on function public.eco_app_set(p_key text, p_connected boolean, p_by text) from public, anon, authenticated, service_role;
grant execute on function public.eco_app_set(p_key text, p_connected boolean, p_by text) to service_role;

revoke all on function public.eco_apps_admin() from public, anon, authenticated, service_role;
grant execute on function public.eco_apps_admin() to service_role;

revoke all on function public.eco_auth_account(p_email text, p_entitled boolean) from public, anon, authenticated, service_role;
grant execute on function public.eco_auth_account(p_email text, p_entitled boolean) to service_role;

revoke all on function public.eco_grant_revoke(p_email text, p_app text) from public, anon, authenticated, service_role;
grant execute on function public.eco_grant_revoke(p_email text, p_app text) to service_role;

revoke all on function public.eco_grant_set(p_email text, p_app text, p_by text, p_expires timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.eco_grant_set(p_email text, p_app text, p_by text, p_expires timestamp with time zone) to service_role;

revoke all on function public.eco_granted(p_email text) from public, anon, authenticated, service_role;
grant execute on function public.eco_granted(p_email text) to service_role;

revoke all on function public.eco_grants_admin() from public, anon, authenticated, service_role;
grant execute on function public.eco_grants_admin() to service_role;

revoke all on function public.eco_join(p_email text, p_app text, p_ref text, p_links text[]) from public, anon, authenticated, service_role;
grant execute on function public.eco_join(p_email text, p_app text, p_ref text, p_links text[]) to service_role;

revoke all on function public.eco_leave(p_email text) from public, anon, authenticated, service_role;
grant execute on function public.eco_leave(p_email text) to service_role;

revoke all on function public.eco_member_state(p_email text) from public, anon, authenticated, service_role;
grant execute on function public.eco_member_state(p_email text) to service_role;

revoke all on function public.eco_my_quota(p_app text) from public, anon, authenticated, service_role;
grant execute on function public.eco_my_quota(p_app text) to authenticated, service_role;

revoke all on function public.eco_origin(p_email text) from public, anon, authenticated, service_role;
grant execute on function public.eco_origin(p_email text) to service_role;

revoke all on function public.eco_planner_account(p_email text, p_entitled boolean) from public, anon, authenticated, service_role;
grant execute on function public.eco_planner_account(p_email text, p_entitled boolean) to service_role;

revoke all on function public.eco_planner_origin_guard() from public, anon, authenticated, service_role;
grant execute on function public.eco_planner_origin_guard() to service_role;

revoke all on function public.eco_planner_project_limit() from public, anon, authenticated, service_role;
grant execute on function public.eco_planner_project_limit() to service_role;

revoke all on function public.eco_planner_trial_approve() from public, anon, authenticated, service_role;
grant execute on function public.eco_planner_trial_approve() to service_role;

revoke all on function public.eco_project_limit(p_email text, p_app text) from public, anon, authenticated, service_role;
grant execute on function public.eco_project_limit(p_email text, p_app text) to service_role;

revoke all on function public.eco_projects_used(p_email text, p_app text) from public, anon, authenticated, service_role;
grant execute on function public.eco_projects_used(p_email text, p_app text) to service_role;

revoke all on function public.eco_ref(p_email text, p_app text) from public, anon, authenticated, service_role;
grant execute on function public.eco_ref(p_email text, p_app text) to service_role;

revoke all on function public.eco_request_upgrade(p_app text) from public, anon, authenticated, service_role;
grant execute on function public.eco_request_upgrade(p_app text) to authenticated, service_role;

revoke all on function public.eco_sspdf_project_limit() from public, anon, authenticated, service_role;
grant execute on function public.eco_sspdf_project_limit() to service_role;

revoke all on function public.eco_ticket_issue(p_email text, p_app text, p_hash text, p_entitled boolean) from public, anon, authenticated, service_role;
grant execute on function public.eco_ticket_issue(p_email text, p_app text, p_hash text, p_entitled boolean) to service_role;

revoke all on function public.eco_ticket_owner(p_hash text, p_app text) from public, anon, authenticated, service_role;
grant execute on function public.eco_ticket_owner(p_hash text, p_app text) to service_role;

revoke all on function public.eco_ticket_redeem(p_hash text, p_app text) from public, anon, authenticated, service_role;
grant execute on function public.eco_ticket_redeem(p_hash text, p_app text) to service_role;

revoke all on function public.eco_upgrade_decide(p_id uuid, p_limit integer, p_by text) from public, anon, authenticated, service_role;
grant execute on function public.eco_upgrade_decide(p_id uuid, p_limit integer, p_by text) to service_role;

revoke all on function public.eco_upgrades_admin() from public, anon, authenticated, service_role;
grant execute on function public.eco_upgrades_admin() to service_role;

revoke all on function public.get_my_admin_role() from public, anon, authenticated, service_role;
grant execute on function public.get_my_admin_role() to service_role;

revoke all on function public.has_permission(p_system text, p_permission text) from public, anon, authenticated, service_role;
grant execute on function public.has_permission(p_system text, p_permission text) to service_role;

revoke all on function public.page_views_channel() from public, anon, authenticated, service_role;
grant execute on function public.page_views_channel() to service_role;

revoke all on function public.page_views_guard() from public, anon, authenticated, service_role;
grant execute on function public.page_views_guard() to service_role;

revoke all on function public.planner_can_read_project(pid text, uid uuid) from public, anon, authenticated, service_role;
grant execute on function public.planner_can_read_project(pid text, uid uuid) to authenticated, service_role;

revoke all on function public.planner_check_otp_rate(check_email text) from public, anon, authenticated, service_role;
grant execute on function public.planner_check_otp_rate(check_email text) to service_role;

revoke all on function public.planner_guard_owner() from public, anon, authenticated, service_role;
grant execute on function public.planner_guard_owner() to public, anon, authenticated, service_role;

revoke all on function public.planner_handle_new_user() from public, anon, authenticated, service_role;
grant execute on function public.planner_handle_new_user() to service_role;

revoke all on function public.planner_hook_secret() from public, anon, authenticated, service_role;
grant execute on function public.planner_hook_secret() to service_role;

revoke all on function public.planner_is_approved(uid uuid) from public, anon, authenticated, service_role;
grant execute on function public.planner_is_approved(uid uuid) to authenticated, service_role;

revoke all on function public.planner_is_manzuma(uid uuid) from public, anon, authenticated, service_role;
grant execute on function public.planner_is_manzuma(uid uuid) to authenticated, service_role;

revoke all on function public.planner_is_owner(uid uuid) from public, anon, authenticated, service_role;
grant execute on function public.planner_is_owner(uid uuid) to authenticated, service_role;

revoke all on function public.planner_keepalive_ping() from public, anon, authenticated, service_role;
grant execute on function public.planner_keepalive_ping() to anon, authenticated, service_role;

revoke all on function public.planner_log_otp_attempt(log_email text, was_success boolean) from public, anon, authenticated, service_role;
grant execute on function public.planner_log_otp_attempt(log_email text, was_success boolean) to service_role;

revoke all on function public.planner_lookup_user_by_email(lookup_email text) from public, anon, authenticated, service_role;
grant execute on function public.planner_lookup_user_by_email(lookup_email text) to authenticated, service_role;

revoke all on function public.planner_notify_workbench() from public, anon, authenticated, service_role;
grant execute on function public.planner_notify_workbench() to service_role;

revoke all on function public.planner_owns_project(pid text, uid uuid) from public, anon, authenticated, service_role;
grant execute on function public.planner_owns_project(pid text, uid uuid) to authenticated, service_role;

revoke all on function public.planner_shared_with_me(pid text, uid uuid) from public, anon, authenticated, service_role;
grant execute on function public.planner_shared_with_me(pid text, uid uuid) to authenticated, service_role;

revoke all on function public.planner_shared_with_me_edit(pid text, uid uuid) from public, anon, authenticated, service_role;
grant execute on function public.planner_shared_with_me_edit(pid text, uid uuid) to authenticated, service_role;

revoke all on function public.planner_touch_updated_at() from public, anon, authenticated, service_role;
grant execute on function public.planner_touch_updated_at() to service_role;

revoke all on function public.planner_transfer_ownership(pid text, new_owner uuid) from public, anon, authenticated, service_role;
grant execute on function public.planner_transfer_ownership(pid text, new_owner uuid) to authenticated, service_role;

revoke all on function public.totp_encrypt(p_secret text) from public, anon, authenticated, service_role;

revoke all on function public.totp_key() from public, anon, authenticated, service_role;

revoke all on function public.totp_key_ensure() from public, anon, authenticated, service_role;

revoke all on function public.totp_secret_get(p_admin_id uuid) from public, anon, authenticated, service_role;
grant execute on function public.totp_secret_get(p_admin_id uuid) to service_role;

revoke all on function public.totp_secret_set(p_admin_id uuid, p_secret text) from public, anon, authenticated, service_role;
grant execute on function public.totp_secret_set(p_admin_id uuid, p_secret text) to service_role;

revoke all on function public.totp_secrets_encrypt() from public, anon, authenticated, service_role;

revoke all on table leaders.action_timings from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.action_timings to service_role;

revoke all on table leaders.admin_broadcast_recipients from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.admin_broadcast_recipients to service_role;

revoke all on table leaders.admin_broadcasts from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.admin_broadcasts to service_role;

revoke all on table leaders.admin_calendar_links from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.admin_calendar_links to service_role;

revoke all on table leaders.admin_cohort_visits from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.admin_cohort_visits to service_role;

revoke all on table leaders.agent_eval_results from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.agent_eval_results to service_role;

revoke all on table leaders.agent_eval_runs from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.agent_eval_runs to service_role;

revoke all on table leaders.agent_settings from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.agent_settings to service_role;

revoke all on table leaders.agent_spend_daily from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.agent_spend_daily to service_role;

revoke all on table leaders.agreement_confirmations from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.agreement_confirmations to service_role;

revoke all on table leaders.app_settings from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.app_settings to service_role;

revoke all on table leaders.assessment_answers from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.assessment_answers to service_role;

revoke all on table leaders.assessment_results from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.assessment_results to service_role;

revoke all on table leaders.assessments from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.assessments to service_role;

revoke all on table leaders.audit_log from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.audit_log to service_role;

revoke all on table leaders.auth_sessions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.auth_sessions to service_role;

revoke all on table leaders.book_comments from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.book_comments to service_role;

revoke all on table leaders.book_marks from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.book_marks to service_role;

revoke all on table leaders.book_proposals from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.book_proposals to service_role;

revoke all on table leaders.book_questions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.book_questions to service_role;

revoke all on table leaders.capstone_ai_eval_items from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.capstone_ai_eval_items to service_role;

revoke all on table leaders.capstone_ai_evals from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.capstone_ai_evals to service_role;

revoke all on table leaders.capstone_assessments from public, anon, authenticated, service_role;
grant select, insert, delete on table leaders.capstone_assessments to service_role;
grant update (participant_id) on table leaders.capstone_assessments to service_role;

revoke all on table leaders.capstone_change_requests from public, anon, authenticated, service_role;
grant select, insert, update, delete on table leaders.capstone_change_requests to service_role;

revoke all on table leaders.capstone_resets from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.capstone_resets to service_role;

revoke all on table leaders.capstone_second_opinions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.capstone_second_opinions to service_role;

revoke all on table leaders.capstone_share_notes from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.capstone_share_notes to service_role;

revoke all on table leaders.capstone_shares from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.capstone_shares to service_role;

revoke all on table leaders.capstone_updates from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.capstone_updates to service_role;

revoke all on table leaders.capstone_versions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.capstone_versions to service_role;

revoke all on table leaders.capstones from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.capstones to service_role;

revoke all on table leaders.card_reopen_requests from public, anon, authenticated, service_role;
grant select, insert, update, delete on table leaders.card_reopen_requests to service_role;

revoke all on table leaders.certificate_checks from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.certificate_checks to service_role;

revoke all on table leaders.certificate_decision_log from public, anon, authenticated, service_role;
grant select, insert, delete on table leaders.certificate_decision_log to service_role;
grant update (participant_id) on table leaders.certificate_decision_log to service_role;

revoke all on table leaders.certificate_settings from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.certificate_settings to service_role;

revoke all on table leaders.certificates from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.certificates to service_role;

revoke all on table leaders.chapter_notes from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.chapter_notes to service_role;

revoke all on table leaders.client_events from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.client_events to service_role;

revoke all on table leaders.coaching_groups from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.coaching_groups to service_role;

revoke all on table leaders.coaching_sessions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.coaching_sessions to service_role;

revoke all on table leaders.cohort_experts from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.cohort_experts to service_role;

revoke all on table leaders.cohort_group_members from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.cohort_group_members to service_role;

revoke all on table leaders.cohort_groups from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.cohort_groups to service_role;

revoke all on table leaders.cohort_panels from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.cohort_panels to service_role;

revoke all on table leaders.cohort_placements from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.cohort_placements to service_role;

revoke all on table leaders.cohort_roles from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.cohort_roles to service_role;

revoke all on table leaders.cohort_snapshots from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.cohort_snapshots to service_role;

revoke all on table leaders.cohorts from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.cohorts to service_role;

revoke all on table leaders.consent_events from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.consent_events to service_role;

revoke all on table leaders.content_items from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.content_items to service_role;

revoke all on table leaders.content_patches from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.content_patches to service_role;

revoke all on table leaders.content_progress from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.content_progress to service_role;

revoke all on table leaders.content_releases from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.content_releases to service_role;

revoke all on table leaders.conversation_messages from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.conversation_messages to service_role;

revoke all on table leaders.conversations from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.conversations to service_role;

revoke all on table leaders.coordinator_challenges from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.coordinator_challenges to service_role;

revoke all on table leaders.coordinator_sessions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.coordinator_sessions to service_role;

revoke all on table leaders.cron_runs from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.cron_runs to service_role;

revoke all on table leaders.demo_links from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.demo_links to service_role;

revoke all on table leaders.dimensions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.dimensions to service_role;

revoke all on table leaders.document_checks from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.document_checks to service_role;

revoke all on table leaders.email_challenges from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.email_challenges to service_role;

revoke all on table leaders.enrollments from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.enrollments to service_role;

revoke all on table leaders.entitlements from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.entitlements to service_role;

revoke all on table leaders.erasure_requests from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.erasure_requests to service_role;

revoke all on table leaders.expert_challenges from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.expert_challenges to service_role;

revoke all on table leaders.expert_ratings from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.expert_ratings to service_role;

revoke all on table leaders.expert_requests from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.expert_requests to service_role;

revoke all on table leaders.expert_sessions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.expert_sessions to service_role;

revoke all on table leaders.experts from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.experts to service_role;

revoke all on table leaders.feedback_cycles from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.feedback_cycles to service_role;

revoke all on table leaders.feedback_org_averages from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.feedback_org_averages to service_role;

revoke all on table leaders.final_evaluations from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.final_evaluations to service_role;

revoke all on table leaders.grid_cells from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.grid_cells to service_role;

revoke all on table leaders.guidance_eval_results from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.guidance_eval_results to service_role;

revoke all on table leaders.guidance_eval_runs from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.guidance_eval_runs to service_role;

revoke all on table leaders.guidance_eval_sets from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.guidance_eval_sets to service_role;

revoke all on table leaders.guidance_messages from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.guidance_messages to service_role;

revoke all on table leaders.guidance_spend_daily from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.guidance_spend_daily to service_role;

revoke all on table leaders.guidance_transcript_grants from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.guidance_transcript_grants to service_role;

revoke all on table leaders.guide_answer_versions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.guide_answer_versions to service_role;

revoke all on table leaders.guide_answers from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.guide_answers to service_role;

revoke all on table leaders.hall_presence from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.hall_presence to service_role;

revoke all on table leaders.hall_sessions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.hall_sessions to service_role;

revoke all on table leaders.handbook_exports from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.handbook_exports to service_role;

revoke all on table leaders.handbook_modules from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.handbook_modules to service_role;

revoke all on table leaders.handbook_progress from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.handbook_progress to service_role;

revoke all on table leaders.handbook_views from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.handbook_views to service_role;

revoke all on table leaders.idempotency_keys from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.idempotency_keys to service_role;

revoke all on table leaders.instruments from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.instruments to service_role;

revoke all on table leaders.journey_stages from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.journey_stages to service_role;

revoke all on table leaders.katon_answers from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.katon_answers to service_role;

revoke all on table leaders.katon_sentences from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.katon_sentences to service_role;

revoke all on table leaders.katon_topics from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.katon_topics to service_role;

revoke all on table leaders.lab_attempts from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.lab_attempts to service_role;

revoke all on table leaders.lab_grants from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.lab_grants to service_role;

revoke all on table leaders.lab_items from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.lab_items to service_role;

revoke all on table leaders.learning_models from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.learning_models to service_role;

revoke all on table leaders.level_proofs from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.level_proofs to service_role;

revoke all on table leaders.levels from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.levels to service_role;

revoke all on table leaders.mail_events from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.mail_events to service_role;

revoke all on table leaders.mail_queue from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.mail_queue to service_role;

revoke all on table leaders.model_submissions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.model_submissions to service_role;

revoke all on table leaders.nudges from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.nudges to service_role;

revoke all on table leaders.ops_status from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.ops_status to service_role;

revoke all on table leaders.org_coordinators from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.org_coordinators to service_role;

revoke all on table leaders.organizations from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.organizations to service_role;

revoke all on table leaders.panel_assignments from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.panel_assignments to service_role;

revoke all on table leaders.panel_members from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.panel_members to service_role;

revoke all on table leaders.participant_calendar_links from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_calendar_links to service_role;

revoke all on table leaders.participant_due_extensions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_due_extensions to service_role;

revoke all on table leaders.participant_emails from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_emails to service_role;

revoke all on table leaders.participant_followups from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_followups to service_role;

revoke all on table leaders.participant_mail_prefs from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_mail_prefs to service_role;

revoke all on table leaders.participant_merge_rows from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_merge_rows to service_role;

revoke all on table leaders.participant_merges from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_merges to service_role;

revoke all on table leaders.participant_milestones from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_milestones to service_role;

revoke all on table leaders.participant_new_items from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_new_items to service_role;

revoke all on table leaders.participant_notifications from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_notifications to service_role;

revoke all on table leaders.participant_observations from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_observations to service_role;

revoke all on table leaders.participant_requirements from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_requirements to service_role;

revoke all on table leaders.participant_stage_overrides from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_stage_overrides to service_role;

revoke all on table leaders.participant_track_history from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participant_track_history to service_role;

revoke all on table leaders.participants from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.participants to service_role;

revoke all on table leaders.passkeys from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.passkeys to service_role;

revoke all on table leaders.payment_events from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.payment_events to service_role;

revoke all on table leaders.payment_settings from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.payment_settings to service_role;

revoke all on table leaders.payments from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.payments to service_role;

revoke all on table leaders.peer_answers from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.peer_answers to service_role;

revoke all on table leaders.peer_requests from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.peer_requests to service_role;

revoke all on table leaders.placement_model from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.placement_model to service_role;

revoke all on table leaders.placements from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.placements to service_role;

revoke all on table leaders.points_ledger from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.points_ledger to service_role;

revoke all on table leaders.program_milestones from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.program_milestones to service_role;

revoke all on table leaders.program_versions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.program_versions to service_role;

revoke all on table leaders.programs from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.programs to service_role;

revoke all on table leaders.public_profile_checks from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.public_profile_checks to service_role;

revoke all on table leaders.public_profiles from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.public_profiles to service_role;

revoke all on table leaders.questions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.questions to service_role;

revoke all on table leaders.raters from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.raters to service_role;

revoke all on table leaders.reading_progress from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.reading_progress to service_role;

revoke all on table leaders.reports from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.reports to service_role;

revoke all on table leaders.schema_migrations from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.schema_migrations to service_role;

revoke all on table leaders.service_unlocks from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.service_unlocks to service_role;

revoke all on table leaders.slack_threads from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.slack_threads to service_role;

revoke all on table leaders.sponsor_code_uses from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.sponsor_code_uses to service_role;

revoke all on table leaders.sponsor_codes from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.sponsor_codes to service_role;

revoke all on table leaders.sponsor_requests from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.sponsor_requests to service_role;

revoke all on table leaders.sprint_pulse from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.sprint_pulse to service_role;

revoke all on table leaders.stage_requirements from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.stage_requirements to service_role;

revoke all on table leaders.sus_responses from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.sus_responses to service_role;

revoke all on table leaders.tool_pages from public, anon, authenticated, service_role;
grant select, insert, update, delete, references, trigger on table leaders.tool_pages to service_role;

revoke all on table leaders.track_profiles from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.track_profiles to service_role;

revoke all on table leaders.tracks from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.tracks to service_role;

revoke all on table leaders.video_progress from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.video_progress to service_role;

revoke all on table leaders.webauthn_challenges from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.webauthn_challenges to service_role;

revoke all on table leaders.workshop_attendance from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.workshop_attendance to service_role;

revoke all on table leaders.workshop_commitments from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.workshop_commitments to service_role;

revoke all on table leaders.workshop_scan_receipts from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.workshop_scan_receipts to service_role;

revoke all on table leaders.workshop_sessions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table leaders.workshop_sessions to service_role;

revoke all on table public.admin_audit_log from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.admin_audit_log to service_role;

revoke all on table public.admin_passkeys from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.admin_passkeys to service_role;

revoke all on table public.admin_role_permissions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.admin_role_permissions to service_role;

revoke all on table public.admin_roles from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.admin_roles to service_role;

revoke all on table public.admin_step_ups from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.admin_step_ups to service_role;

revoke all on table public.admin_users from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.admin_users to service_role;

revoke all on table public.analytics_crawl_daily from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.analytics_crawl_daily to service_role;

revoke all on table public.analytics_rejections from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.analytics_rejections to service_role;

revoke all on table public.analytics_rollup from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.analytics_rollup to service_role;

revoke all on table public.analytics_salts from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.analytics_salts to service_role;

revoke all on table public.api_sessions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.api_sessions to service_role;

revoke all on table public.app_content from public, anon, authenticated, service_role;
grant select on table public.app_content to anon;
grant select, insert, update, delete on table public.app_content to authenticated;
grant select, insert, update, delete, truncate, references, trigger on table public.app_content to service_role;

revoke all on table public.contact_requests from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.contact_requests to service_role;

revoke all on table public.eco_apps from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.eco_apps to service_role;

revoke all on table public.eco_grants from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.eco_grants to service_role;

revoke all on table public.eco_links from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.eco_links to service_role;

revoke all on table public.eco_members from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.eco_members to service_role;

revoke all on table public.eco_plan_links from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.eco_plan_links to service_role;

revoke all on table public.eco_quotas from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.eco_quotas to service_role;

revoke all on table public.eco_tickets from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.eco_tickets to service_role;

revoke all on table public.eco_upgrade_requests from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.eco_upgrade_requests to service_role;

revoke all on table public.email_otps from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.email_otps to service_role;

revoke all on table public.mail_log from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.mail_log to service_role;

revoke all on table public.page_views from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.page_views to service_role;

revoke all on table public.page_views_edge_budget from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.page_views_edge_budget to service_role;

revoke all on table public.planner_heartbeat from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.planner_heartbeat to anon;
grant select, insert, update, delete on table public.planner_heartbeat to authenticated;
grant select, insert, update, delete, truncate, references, trigger on table public.planner_heartbeat to service_role;

revoke all on table public.planner_links from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.planner_links to anon;
grant select, insert, update, delete on table public.planner_links to authenticated;
grant select, insert, update, delete, truncate, references, trigger on table public.planner_links to service_role;

revoke all on table public.planner_login_otps from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.planner_login_otps to service_role;

revoke all on table public.planner_master_links from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.planner_master_links to anon;
grant select, insert, update, delete on table public.planner_master_links to authenticated;
grant select, insert, update, delete, truncate, references, trigger on table public.planner_master_links to service_role;
grant update (conflicts) on table public.planner_master_links to authenticated;

revoke all on table public.planner_otp_attempts from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.planner_otp_attempts to service_role;

revoke all on table public.planner_plan_summaries from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.planner_plan_summaries to anon;
grant select, insert, update, delete on table public.planner_plan_summaries to authenticated;
grant select, insert, update, delete, truncate, references, trigger on table public.planner_plan_summaries to service_role;

revoke all on table public.planner_profiles from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.planner_profiles to anon;
grant select, insert, update, delete on table public.planner_profiles to authenticated;
grant select, insert, update, delete, truncate, references, trigger on table public.planner_profiles to service_role;

revoke all on table public.planner_project_shares from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.planner_project_shares to anon;
grant select, insert, update, delete on table public.planner_project_shares to authenticated;
grant select, insert, update, delete, truncate, references, trigger on table public.planner_project_shares to service_role;

revoke all on table public.planner_projects from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.planner_projects to anon;
grant select, insert, delete on table public.planner_projects to authenticated;
grant select, insert, update, delete, truncate, references, trigger on table public.planner_projects to service_role;
grant update (id, name, data, updated, origin) on table public.planner_projects to authenticated;

revoke all on table public.planner_resources from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.planner_resources to anon;
grant select, insert, update, delete on table public.planner_resources to authenticated;
grant select, insert, update, delete, truncate, references, trigger on table public.planner_resources to service_role;

revoke all on table public.process_details from public, anon, authenticated, service_role;
grant select on table public.process_details to anon;
grant select, insert, update, delete on table public.process_details to authenticated;
grant select, insert, update, delete, truncate, references, trigger on table public.process_details to service_role;

revoke all on table public.registrations from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.registrations to service_role;

revoke all on table public.reports from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.reports to service_role;

revoke all on table public.totp_attempts from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.totp_attempts to service_role;

revoke all on table public.user_passkeys from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.user_passkeys to service_role;

revoke all on table public.webauthn_challenges from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on table public.webauthn_challenges to service_role;

revoke all on sequence leaders.audit_log_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.audit_log_id_seq to service_role;

revoke all on sequence leaders.certificate_checks_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.certificate_checks_id_seq to service_role;

revoke all on sequence leaders.client_events_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.client_events_id_seq to service_role;

revoke all on sequence leaders.consent_events_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.consent_events_id_seq to service_role;

revoke all on sequence leaders.content_patches_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.content_patches_id_seq to service_role;

revoke all on sequence leaders.conversation_messages_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.conversation_messages_id_seq to service_role;

revoke all on sequence leaders.cron_runs_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.cron_runs_id_seq to service_role;

revoke all on sequence leaders.document_checks_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.document_checks_id_seq to service_role;

revoke all on sequence leaders.guidance_messages_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.guidance_messages_id_seq to service_role;

revoke all on sequence leaders.guide_answer_versions_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.guide_answer_versions_id_seq to service_role;

revoke all on sequence leaders.guide_answers_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.guide_answers_id_seq to service_role;

revoke all on sequence leaders.handbook_exports_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.handbook_exports_id_seq to service_role;

revoke all on sequence leaders.handbook_views_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.handbook_views_id_seq to service_role;

revoke all on sequence leaders.mail_events_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.mail_events_id_seq to service_role;

revoke all on sequence leaders.participant_merge_rows_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.participant_merge_rows_id_seq to service_role;

revoke all on sequence leaders.public_profile_checks_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence leaders.public_profile_checks_id_seq to service_role;

revoke all on sequence public.admin_audit_log_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence public.admin_audit_log_id_seq to service_role;

revoke all on sequence public.admin_role_permissions_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence public.admin_role_permissions_id_seq to service_role;

revoke all on sequence public.email_otps_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence public.email_otps_id_seq to service_role;

revoke all on sequence public.mail_log_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence public.mail_log_id_seq to service_role;

revoke all on sequence public.page_views_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence public.page_views_id_seq to service_role;

revoke all on sequence public.process_details_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence public.process_details_id_seq to service_role;

revoke all on sequence public.reports_id_seq from public, anon, authenticated, service_role;
grant usage, select, update on sequence public.reports_id_seq to service_role;

alter default privileges for role postgres in schema leaders revoke all on functions from public, anon, authenticated, service_role;

alter default privileges for role postgres in schema leaders revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema leaders grant usage, select, update on sequences to service_role;

alter default privileges for role postgres in schema leaders revoke all on tables from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema leaders grant select, insert, update, delete, truncate, references, trigger on tables to service_role;

alter default privileges for role postgres in schema public revoke all on functions from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant execute on functions to service_role;

alter default privileges for role postgres in schema public revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant usage, select, update on sequences to service_role;

alter default privileges for role postgres in schema public revoke all on tables from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant select, insert, update, delete, truncate, references, trigger on tables to service_role;

-- ── بيانات مرجعية ──
insert into leaders.dimensions (key, title_ar, title_en, sort) values
  ('impact', 'تحويل المشروع إلى أثر', 'Impact', 2),
  ('leadership', 'تمكين القائد', 'Leadership', 3),
  ('milestone', 'إدارة المشروعات', 'Milestone', 1)
on conflict do nothing;

insert into leaders.levels (key, title_ar, title_en, sort) values
  ('advanced', 'احترافي', 'Professional', 3),
  ('beginner', 'تأسيسي', 'Foundation', 1),
  ('intermediate', 'متوسط', 'Intermediate', 2)
on conflict do nothing;

