-- ════════════════════════════════════════════════════════════════
-- الحساب المدموج في غيره يُعلَّم بالباقي: merged_into (اعتماد المالك 2026-12-09، الخيار أ)
-- ════════════════════════════════════════════════════════════════
-- حاجب (بلا deploy-gate): الدوال تقرأ العمود وتصفّي به (counting.ts orgVisible، cohort-export.ts، programs.ts cohortMemberIds،
-- participants-export.ts) وتكتبه (duplicates.ts mergeDuplicate)، فلا تُنشر قبله.
-- السبب: الدمج لا يحذف. مساره في القاعدة (merge_participants) يوقف المكرر ويغير بريده، ومساره في اللوحة (admin.duplicate-merge)
-- يجعله منسحبًا، وكلاهما يبقيه بجهته فيظهر في تصدير الجهة والدفعة وأرقامهما شخصًا ثانيًا، ووثيقته إن كانت له وثيقة ثانية.
-- الإصلاح: عمود اختياري يسمي الحساب الباقي. القوائم التشغيلية تبقيه بشارة «مدموج»، وقاعدة الجهة تخرجه. المنسحب فعلًا بلا علامة كما هو.
-- merge_participants تكتبه (ومسجَّل في سجل الدمج فيعيده الفك)، وunmerge_participants تمسحه. التعريفان منسوخان كما هما
-- من آخر ترحيل عرّف كلًا منهما (20261204150100 و20261128190000) بلا تغيير سوى ذلك.
-- التعبئة: من سجل الدمج غير المفكوك، ومن سطر participant.merge في سجل التدقيق (after.archived ← after.keep) لمن بقي منسحبًا.
-- الفهرس الجزئي في 20261209100100 (متزامن خارج معاملة لأن الجدول كبير).
-- restore: update leaders.participants p set merged_into = null from leaders.backup_20261209_merged_into b where p.id = b.id

alter table leaders.participants add column if not exists merged_into uuid references leaders.participants(id) on delete set null;
comment on column leaders.participants.merged_into is 'الحساب الباقي إن دُمج هذا الحساب فيه (الشخص نفسه): خارج أرقام الجهة وتصديرها، وفي القوائم التشغيلية بشارة (counting.ts orgVisible)';

create or replace function leaders.merge_participants(p_keep uuid, p_dup uuid, p_actor text, p_actor_type text default 'system', p_source text default 'merge')
returns uuid language plpgsql set search_path = leaders, public as $f$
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

  -- الشهادة لا تُحذف: سارية المكرر تصير replaced إن كان للباقي سارية (فهرس certificates_one_valid)، ثم تنتقل كما هي بسجل replaced_by
  for r in select to_jsonb(x) j, x.id from leaders.certificates x
            where x.participant_id = p_dup and x.status = 'valid'
              and exists (select 1 from leaders.certificates y where y.participant_id = p_keep and y.status = 'valid') loop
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
end $f$;

do $$ begin
  revoke all on function leaders.merge_participants(uuid, uuid, text, text, text) from public, anon, authenticated;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function leaders.merge_participants(uuid, uuid, text, text, text) to service_role;
  end if;
end $$;

create or replace function leaders.unmerge_participants(p_merge uuid, p_actor_type text, p_actor text) returns jsonb language plpgsql as $f$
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
end $f$;

-- create or replace بلا set يمسح search_path الذي ثبّته ترحيل سابق، فيُعاد (الصلاحيات تبقى)
alter function leaders.unmerge_participants(uuid, text, text) set search_path = leaders, public;

-- التعبئة: من يُعلَّم ومن مصدره، محفوظًا قبل الكتابة (القيمة قبلها null لعمود جديد). سجل الدمج أولًا ثم سجل التدقيق
create table if not exists leaders.backup_20261209_merged_into as
select distinct on (id) id, merged_into, src from (
  select m.merged_id id, m.kept_id merged_into, 'participant_merges'::text src, 0 pri, m.created_at at
    from leaders.participant_merges m
    join leaders.participants d on d.id = m.merged_id and d.merged_into is null
    join leaders.participants k on k.id = m.kept_id
   where m.restored_at is null and m.merged_id <> m.kept_id
  union all
  select d.id, k.id, 'audit_log', 1, l.created_at
    from leaders.audit_log l
    join leaders.participants d on d.id::text = l.after ->> 'archived' and d.status = 'withdrawn' and d.merged_into is null
    join leaders.participants k on k.id::text = l.after ->> 'keep'
   where l.action = 'participant.merge' and l.entity = 'participants' and d.id <> k.id
) x order by id, pri, at desc;
alter table leaders.backup_20261209_merged_into enable row level security;
revoke all on leaders.backup_20261209_merged_into from public, anon, authenticated;

update leaders.participants p set merged_into = b.merged_into
  from leaders.backup_20261209_merged_into b
 where p.id = b.id and p.merged_into is null;


insert into leaders.schema_migrations (name) values ('20261209100000_leaders_participants_merged_into') on conflict do nothing;
