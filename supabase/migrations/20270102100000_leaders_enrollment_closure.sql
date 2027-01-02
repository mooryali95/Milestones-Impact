-- deploy-gate: tolerant قبله لا يظهر سطر «أتمّوا البرنامج وانتقلوا» في متابعة الدفعة، وتُؤرشف المبادرة بالطريقة السابقة خطوة خطوة
-- ════════════════════════════════════════════════════════════════
-- التسجيل يُختم (3ب من سجل المتعلم، اعتماد المالك 2027-01-01)
-- ════════════════════════════════════════════════════════════════
-- enrollments.status تبقى كما هي بمعناها القائم: withdrawn = ليس إلحاقه الجاري. والجديد يقول كيف انتهى:
--   closed_reason  completed أنهى برنامجه بختامي معتمد غير التمديد (القرار في الخلاصة)، transferred نُقل قبل أن ينهيه، withdrawn انسحب
--   closed_at      يوم اعتماد الختامي، أو يوم النقل أو الانسحاب
--   summary        لمن أنهى وحده: البرنامج ونسخته، والدفعة، والمستويات، والقرار والدرجة، ومرجع أرشيف مبادرته
-- رقم الشهادة لا يُنسخ هنا: يُقرأ من certificates ببرنامجها، فقد تُستبدل أو تصدر بعد تأكيد الاسم.
-- الكتابة بمحفزات على مصادرها، فلا ينسى مسار نقل أو اعتماد أن يختم. الإلحاق الجاري تتبع خلاصته الختامي (تُمسح بإعادة فتحه)،
-- وما انتقل صاحبه تُقفل خلاصته. والصف يُحذف مع المشارك.
-- restore: update leaders.enrollments set closed_reason = null, closed_at = null, summary = null;
-- التراجع: حذف المحفزات الأربعة ودوالها وleaders.archive_initiative، وتبقى الأعمدة بلا أثر.

alter table leaders.enrollments
  add column if not exists closed_reason text,
  add column if not exists closed_at timestamptz,
  add column if not exists summary jsonb;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'enrollments_closure_chk' and conrelid = 'leaders.enrollments'::regclass) then
    alter table leaders.enrollments add constraint enrollments_closure_chk check (
      (closed_reason is null or closed_reason in ('completed', 'transferred', 'withdrawn'))
      and (closed_reason is null) = (closed_at is null)
      and (coalesce(closed_reason, '') = 'completed') = (summary is not null)
      and (summary is null or jsonb_typeof(summary) = 'object'));
  end if;
end $$;

-- خلاصة من أنهى برنامج هذه الدفعة. null: لا ختامي معتمد له فيه، أو قراره التمديد
create or replace function leaders.enrollment_summary(p_participant uuid, p_cohort uuid)
returns jsonb language sql stable set search_path to '' as $$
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
$$;

-- الإلحاق حين تتغير حاله: يُختم بسببه إن خرج منه صاحبه، ويُفتح إن عاد إليه
create or replace function leaders.enrollment_close()
returns trigger language plpgsql set search_path to '' as $$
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
end $$;
create or replace trigger enrollments_close before insert or update of status on leaders.enrollments
  for each row execute function leaders.enrollment_close();

-- الختامي يُعتمد أو يُعاد فتحه: الإلحاق الجاري في برنامجه يتبعه
create or replace function leaders.final_seals_enrollment()
returns trigger language plpgsql set search_path to '' as $$
begin
  update leaders.enrollments e
     set closed_reason = case when x.s is null then null else 'completed' end, closed_at = (x.s ->> 'decided_at')::timestamptz, summary = x.s
    from (select n.id, leaders.enrollment_summary(n.participant_id, n.cohort_id) s from leaders.enrollments n join leaders.cohorts c on c.id = n.cohort_id
           where n.participant_id = new.participant_id and n.status <> 'withdrawn' and c.program_id = new.program_id) x
   where e.id = x.id and (x.s is not null or e.closed_reason = 'completed');
  return null;
end $$;
create or replace trigger final_evaluations_seal after insert or update of status, decision, score, decided_at on leaders.final_evaluations
  for each row execute function leaders.final_seals_enrollment();

-- المشارك ينسحب أو يعود: إلحاقه الجاري يُختم أو يُفتح. من أنهى برنامجه يبقى «أنهى»
create or replace function leaders.withdrawal_closes_enrollment()
returns trigger language plpgsql set search_path to '' as $$
begin
  if new.status = 'withdrawn' and old.status is distinct from 'withdrawn' then
    update leaders.enrollments set closed_reason = 'withdrawn', closed_at = now() where participant_id = new.id and status <> 'withdrawn' and closed_reason is null;
  elsif old.status = 'withdrawn' and new.status is distinct from 'withdrawn' then
    update leaders.enrollments set closed_reason = null, closed_at = null where participant_id = new.id and status <> 'withdrawn' and closed_reason = 'withdrawn';
  end if;
  return null;
end $$;
create or replace trigger participants_close_enrollment after update of status on leaders.participants
  for each row execute function leaders.withdrawal_closes_enrollment();

-- أرشيف مبادرة من انتقل بعد إنهاء برنامجه: مرجعه في خلاصة ذلك البرنامج
create or replace function leaders.archive_links_enrollment()
returns trigger language plpgsql set search_path to '' as $$
begin
  update leaders.enrollments set summary = summary || jsonb_build_object('initiative_archive_id', new.id)
   where participant_id = new.participant_id and closed_reason = 'completed' and cohort_id::text = new.archived -> 'context' ->> 'cohort_id';
  return null;
end $$;
create or replace trigger capstone_resets_link after insert on leaders.capstone_resets
  for each row when (new.archived -> 'context' ->> 'reason' = 'new_program') execute function leaders.archive_links_enrollment();

-- ── أرشفة المبادرة معاملة واحدة: تكتمل كلها أو لا يتغير شيء ──
-- الأجزاء وترتيب الحذف هي نفسها في initiative-parts.js، ويطابقهما initiative-archive-sql.test.js
create or replace function leaders.archive_initiative(p_participant uuid, p_by text, p_models uuid[], p_context jsonb default null)
returns jsonb language plpgsql set search_path to '' as $$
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
end $$;

revoke all on function leaders.enrollment_summary(uuid, uuid) from public, anon, authenticated;
revoke all on function leaders.enrollment_close() from public, anon, authenticated;
revoke all on function leaders.final_seals_enrollment() from public, anon, authenticated;
revoke all on function leaders.withdrawal_closes_enrollment() from public, anon, authenticated;
revoke all on function leaders.archive_links_enrollment() from public, anon, authenticated;
revoke all on function leaders.archive_initiative(uuid, text, uuid[], jsonb) from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function leaders.enrollment_summary(uuid, uuid), leaders.enrollment_close(), leaders.final_seals_enrollment(),
    leaders.withdrawal_closes_enrollment(), leaders.archive_links_enrollment(), leaders.archive_initiative(uuid, text, uuid[], jsonb) to service_role;
end if; end $$;

-- ما سبق: من أنهى، ثم من خرج من دفعته، ثم من انسحب وإلحاقه قائم
update leaders.enrollments e set closed_reason = 'completed', closed_at = (x.s ->> 'decided_at')::timestamptz, summary = x.s
  from (select n.id, leaders.enrollment_summary(n.participant_id, n.cohort_id) s from leaders.enrollments n) x
 where e.id = x.id and x.s is not null and e.closed_reason is null;
update leaders.enrollments e set closed_reason = case when p.status = 'withdrawn' then 'withdrawn' else 'transferred' end, closed_at = e.updated_at
  from leaders.participants p where p.id = e.participant_id and e.closed_reason is null and (e.status = 'withdrawn' or p.status = 'withdrawn');

comment on column leaders.enrollments.closed_reason is 'كيف انتهى هذا التسجيل: completed أو transferred أو withdrawn. فارغ: جارٍ';
comment on column leaders.enrollments.summary is 'خلاصة من أنهى برنامجه وقت اعتماد ختاميه، وتُقفل بانتقاله';

insert into leaders.schema_migrations (name) values ('20270102100000_leaders_enrollment_closure') on conflict do nothing;
