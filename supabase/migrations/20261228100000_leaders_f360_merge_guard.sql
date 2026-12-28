-- deploy-gate: tolerant الدوال لا تعتمد عليه، وقبله يعمل دمج الحسابين كما كان
-- ════════════════════════════════════════════════════════════════
-- دمج الحسابين لا يمس تقرير 360 مُعدًّا (المرحلة 2 من تصور حد الإخفاء، اعتمده المالك 2026-12-28)
-- ════════════════════════════════════════════════════════════════
-- كان لدورتي الحسابين في الموجة نفسها: دورة الباقي تفوز دائمًا فيضيع تقرير سُلّم للمكرر، ومقيّمو الأخرى يُنقلون إليها فتظهر ملاحظاتهم
-- في تقرير لم يدخلوه. الآن: الأبعد حالًا يفوز (المُسلَّم ثم المغلق ثم المفتوح)، ولا يُنقل مقيّم إلى دورة أُغلقت، ولا إلى دورة حدّها أدنى
-- مما وُعد به. من لا يُنقل يُحفظ صفه في سجل الدمج ويعود بفكّه.
-- merge_rank: سطر feedback_cycles وحده جديد، وما عداه كما هو في 20261224140000 حرفيًا. merge_rehome كما هو في 20261128190000 إلا الشرط.
-- التراجع: أعد الدالتين من هذين الترحيلين.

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
$function$;

create or replace function leaders.merge_rehome(p_mid uuid, p_rel regclass, p_from jsonb, p_to jsonb, p_depth int) returns void language plpgsql set search_path = leaders, public as $f$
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
end $f$;

insert into leaders.schema_migrations (name) values ('20261228100000_leaders_f360_merge_guard') on conflict do nothing;
