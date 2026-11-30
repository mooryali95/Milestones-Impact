-- ════════════════════════════════════════════════════════════════
-- المساعد يجيب مما نعرفه، المرحلة 1 (تصور 2026-11-30، قرار المالك): مصدر كل رد، والنزول اللائق
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant حفظ الرسالة قبل الترحيل يُعاد بلا العمودين (guide.ts save بنمط missingColumn)، والعدّ يقرأ الحكم وحده حين يغيب العمود
-- source: من أين جاء الرد. router رفض الموجّه قبل النموذج، model النموذج، fallback النزول اللائق (النموذج مطفأ أو تعذّر أو بلغ السقف)،
-- local البنك المحلي (المرحلتان 2 و3). يُكتب على صف الرد، وعلى صف السؤال حين لا يُحسب من الحد (fallback). فارغ = قبل الترحيل.
-- answer_id: معرّف نسخة البطاقة التي أجابت (المرحلة 3)، بلا مفتاح أجنبي حتى ينشأ جدولها. لا نص ولا هوية جديدة في العمودين.
alter table leaders.guidance_messages add column if not exists source text;
alter table leaders.guidance_messages add column if not exists answer_id bigint;
alter table leaders.guidance_messages drop constraint if exists guidance_messages_source_check;
alter table leaders.guidance_messages add constraint guidance_messages_source_check
  check (source is null or source in ('router', 'model', 'fallback', 'local'));

-- الحجز نفسه، ويستثني من العدّ أسئلة النزول اللائق والمجابة محليًا كما يستثني المرفوضة: ما لم يصل إلى جواب لا يُحسب على المشارك
create or replace function leaders.guidance_claim(
  p_participant uuid, p_body text, p_context text, p_chapter text,
  p_day_start timestamptz, p_month_start timestamptz, p_daily integer, p_monthly integer)
returns bigint language plpgsql as $$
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
$$;

insert into leaders.schema_migrations (name) values ('20261130400000_leaders_guidance_source') on conflict do nothing;
