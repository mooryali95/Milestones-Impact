-- deploy-gate: tolerant لا يغيّر جسم دالة ولا توقيعها ولا صلاحياتها: يثبّت مسار البحث وحده، والدوال تعمل قبله وبعده كما هي.
-- المرحلة 2 (تحصين القاعدة): كل دالة في leaders وpublic بمسار بحث مثبت، لا دوال SECURITY DEFINER وحدها.
-- الدوال الست والعشرون أدناه أجسامها مؤهلة بأسماء مخططاتها كلها، ولا تستدعي إلا دوال pg_catalog، فالمسار الفارغ لا يغيّر سلوكها.
-- يحرسها بعده scripts/db/rls-audit.mjs (القاعدة fn-search-path).

alter function leaders.agent_claim_message(p_id uuid, p_max integer, p_at timestamp with time zone) set search_path = '';
alter function leaders.agent_ip_calls(p_ip inet, p_since timestamp with time zone) set search_path = '';
alter function leaders.agent_purge_expired() set search_path = '';
alter function leaders.agent_spend_alert(p_day date, p_level integer) set search_path = '';
alter function leaders.agent_spend_reserve(p_day date, p_micros bigint, p_cap bigint) set search_path = '';
alter function leaders.agent_spend_settle(p_day date, p_delta bigint) set search_path = '';
alter function leaders.book_proposals_save(p_module uuid, p_author_ref text, p_author_name text, p_rows jsonb, p_now timestamp with time zone) set search_path = '';
alter function leaders.cohort_release_pinned() set search_path = '';
alter function leaders.cohort_version_pinned() set search_path = '';
alter function leaders.consent_events_frozen() set search_path = '';
alter function leaders.content_ledger_frozen() set search_path = '';
alter function leaders.guidance_claim(p_participant uuid, p_body text, p_context text, p_chapter text, p_day_start timestamp with time zone, p_month_start timestamp with time zone, p_daily integer, p_monthly integer) set search_path = '';
alter function leaders.guidance_conversations(p_since timestamp with time zone, p_limit integer) set search_path = '';
alter function leaders.guidance_counts(p_participant uuid, p_since timestamp with time zone) set search_path = '';
alter function leaders.guidance_eval_lease(p_id uuid, p_seconds integer) set search_path = '';
alter function leaders.guidance_eval_sets_guard() set search_path = '';
alter function leaders.guidance_purge_expired() set search_path = '';
alter function leaders.guidance_report(p_since timestamp with time zone) set search_path = '';
alter function leaders.guidance_spend_reserve(p_day date, p_micros bigint, p_cap bigint) set search_path = '';
alter function leaders.guidance_spend_settle(p_day date, p_delta bigint) set search_path = '';
alter function leaders.handbook_quiz_locked() set search_path = '';
alter function leaders.lab_spec_locked() set search_path = '';
alter function leaders.program_version_frozen() set search_path = '';
alter function leaders.redeem_sponsor_code(p_code text, p_participant uuid, p_now timestamp with time zone) set search_path = '';
alter function leaders.tool_pages_frozen() set search_path = '';
alter function public.planner_guard_owner() set search_path = '';

insert into leaders.schema_migrations (name) values ('20261221100000_function_search_path_pinned') on conflict do nothing;
