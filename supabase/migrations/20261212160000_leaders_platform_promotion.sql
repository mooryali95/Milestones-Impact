-- deploy-gate: tolerant الدوال لا تقرأ شيئًا جديدًا: placeParticipant يمرر outcome كما يرده الترحيل (moved نتيجة جديدة لا يفرّع عليها
-- أحد)، وقبله يبقى من في المنصة العامة فيها كما كان ويظهر في قائمة انتظار جهته. العمود from_cohort_id يُقرأ بـ select('*') فلا يُفشل غيابُه.
-- إن تُراجع عنه فشغّل سطر restore أدناه (RUNBOOK.md §2).
-- ════════════════════════════════════════════════════════════════
-- الترقية من المنصة العامة إلى دفعة الجهة (قرار المالك 2026-12-12)
-- ════════════════════════════════════════════════════════════════
-- كان من في «المنصة العامة» (الدفعة is_default) ثم استعمل رمز جهة راعية أو دخل برابطها يبقى في المنصة العامة ويظهر في قائمة
-- انتظار جهته وحدها (place_participant يرد already لكل من له دفعة). صار يُنقل آليًا إلى دفعة جهته بالترتيب نفسه:
-- دفعة الرمز إن كانت للجهة نفسها، ثم أحدث دفعة مفتوحة أو جارية للجهة، ثم استقبالها (ensure_intake_cohort).
-- 1) cohort_placements: نتيجة جديدة moved وعمود from_cohort_id (الدفعة التي خرج منها).
-- 2) promote_from_platform: الترقية الذرية بأقفال place_participant نفسها (صف المشارك ثم صف الدفعة، for no key update):
--    - لا تنقل إلا من إلحاقه القائم (active | nominated | accepted، لا completed) في المنصة العامة وله جهة، وهو غير تجريبي ولا حساب
--      اختبار (is_test) وغير موقوف ولا منسحب. سواه: already كما كان. حالة الإلحاق تنتقل كما هي إلى الإلحاق الجديد
--      (من في دفعة جهة أخرى أو دفعة غير المنصة لا يُنقل آليًا أبدًا؛ النقل من الإدارة بـ transfer_participant).
--    - في الدفعة متسع: يُسحب إلحاق المنصة (status = 'withdrawn'، لا يُحذف)، ويُلحق بالدفعة، وتُحذف عضويته في مجموعات المنصة العامة
--      وأدوارها (cohort_group_members وcohort_roles بدفعة المنصة) كما يفعل transfer_participant فلا يراه خبير مجموعته القديمة،
--      وسطر cohort_placements بالنتيجة moved والمصدر وfrom_cohort_id.
--    - برنامج الدفعة الهدف غير برنامج المنصة وله بنود منجزة (participant_requirements) أو وثيقة (capstones): لا يُنقل آليًا، بل overflow
--      بالسبب program_differs فيظهر في قائمة انتظار جهته «برنامج مختلف: يحتاج قرارًا» وتقرر الإدارة نقله (transfer_participant).
--    - الدفعة ممتلئة أو مغلقة أو لا استقبال: يبقى في المنصة العامة ولا يتغير شيء، وسطر overflow بالسبب (full | closed | no_intake)
--      لقائمة الانتظار، ولا يتكرر ما دام آخر سطر له هو نفسه (فإعادة المحاولة لا تملأ السجل).
--    - ما لا يتغير لأنه للمشارك لا للدفعة: بنوده (participant_requirements)، وجاهزيته ووثيقته (capstones)، وقراءته
--      (reading_progress)، وقياسه ونقاطه وشهادته. والرحلة تتبع نسخة البرنامج المثبتة على الدفعة الجديدة (cohorts.program_version_id)،
--      وما أنجزه يبقى بمعرّف بنده. طلبات الزملاء (peer_requests) وإسناد اللجنة (panel_assignments) سجل تاريخي بدفعته يبقى كما هو.
-- 3) place_participant: يفوّض إلى promote_from_platform حين يكون للمشارك إلحاق قائم والمصدر code أو link (الرمز والربط بالرابط)،
--    والمصدران platform وmanual كما كانا (already).
-- 4) معالجة لمرة واحدة: من في المنصة العامة اليوم وله جهة لها دفعة مفتوحة أو جارية (غير المنصة) يُرقّى بالدالة نفسها بالمصدر
--    manual والفاعل migration:20261212160000. من دفعته ممتلئة أو مغلقة أو برنامجها مختلف يبقى، ولا تُنشأ دفعة. يُستثنى: التجريبي،
--    وحساب الاختبار، والموقوف والمنسحب، والإلحاق المكتمل (completed)، والحسابات الخمسة التي سماها المالك (ببصمة الاسم كما في
--    20261128170000)، ومن آخر إلحاق له وضعته الإدارة يدويًا (source manual بفاعل غير ترحيل)، ومن قررت الإدارة سحب رعاية جهته أو رفض
--    طلب مقعده (sponsorDecision في entitlements.ts: cancelled | rejected). معاينة قبلها: scripts/db/verify-platform-promotion.sql
--    (مرشحاته بالمرشح نفسه). الأقفال: تُقفل الدفعات الهدف كلها أولًا بترتيب المعرّف، وlock_timeout عشر ثوانٍ: إن انتهى أُرجع الترحيل
--    كله ويُعاد تشغيله (RUNBOOK.md §2).
--    نسخة احتياطية (backup_20261212_platform_promotion) لكل من نُقل وحده: إلحاق المنصة، وعضوية مجموعاتها وأدوارها، وأي إلحاق سابق
--    منسحب في الدفعة الهدف. سطور audit_log (participant.platform_promoted) تبقى بعد restore شاهدًا على ما جرى.
-- 5) تحقق ذاتي يرمي (فيُرجع الترحيل كله) إن أُلحق أحد بدفعتين، أو بقي مرشح ينتقل ولم يُنقل، أو أُنشئت دفعة، أو خالف عدد المنقولين
--    عدد صفوف platform في النسخة، أو سُحب إلحاق مكتمل.
-- آمن لإعادة التشغيل: المُرقّى لم يعد في المنصة، والنسخة لا تكرر صفًا، وسطر overflow لا يتكرر.
-- 6) المقعد الواحد (قرار المالك 2026-12-12): مقاعد الجهة (organizations.seats) هي مصدر السعة الوحيد لدفعات الجهة، وcohorts.capacity
--    لا يُقرأ لدفعة لها جهة (يبقى للدفعات بلا جهة كالمنصة العامة). «من يشغل مقعدًا» تعريف واحد في org_seat_holders: مشارك مميز
--    (لا تجريبي ولا حساب اختبار ولا مدموج في غيره) له إعفاء راعٍ حي من الجهة، أو إلحاق غير منسحب في دفعة للجهة غير مغلقة. والإعفاء
--    بندان (assessment وprogram)، فعدد صفوفه ضعف عدد الأشخاص (104 صفوف = 52 شخصًا في سفراء)، ولهذا يُعدّ الأشخاص لا الصفوف.
--    يُقبل في دفعة الجهة (org_seat_room) من يشغل مقعدًا سلفًا، أو حساب الاختبار، أو حين المشغول أقل من المقاعد، أو بلا حد (seats null).
--    وتقرؤه pin_sponsor_seat وapprove_sponsor_exception (تُعاد تعريفهما هنا بتوقيعهما ونتائجهما)، والخادم (seatsUsedByOrg عبر
--    org_seats_used_all)، فلا يختلف رقم المقاعد بين البطاقة والرأس والإلحاق والقبول.
--    ترتيب الأقفال الموحد: صف المشارك (for no key update)، ثم صف الجهة، ثم صف الدفعة. ودوال الرعاية تقفل الجهة وحدها (for update)
--    ثم الطلب، ولا تقفل صف المشارك (إدراج الإعفاء يأخذ key share عليه ولا يتعارض مع no key update)، فلا حلقة انتظار بينهما، وقفل الجهة
--    يسلسل الإلحاقين المتزامنين على آخر مقعد ويسلسلهما مع قبول الرعاية. والمعالجة لمرة واحدة تقفل الجهات ثم الدفعات بترتيب المعرّف.

-- restore (دالتا الرعاية): أعد تشغيل 20261115110000 ثم 20261211100000 فتعودان بعدّ الإعفاءات وحدها، ثم احذف دوال المقعد الواحد إن شئت.
-- restore: delete from leaders.enrollments e using leaders.cohort_placements c where c.actor = 'migration:20261212160000' and c.outcome = 'moved' and e.participant_id = c.participant_id and e.cohort_id = c.cohort_id; insert into leaders.enrollments select (jsonb_populate_record(null::leaders.enrollments, b.data)).* from leaders.backup_20261212_platform_promotion b where b.kind = 'target_prior' on conflict do nothing; update leaders.enrollments e set status = b.data->>'status', updated_at = (b.data->>'updated_at')::timestamptz from leaders.backup_20261212_platform_promotion b where b.kind = 'platform' and e.id::text = b.ref and e.cohort_id = (b.data->>'cohort_id')::uuid; insert into leaders.cohort_group_members select (jsonb_populate_record(null::leaders.cohort_group_members, b.data)).* from leaders.backup_20261212_platform_promotion b where b.kind = 'group' on conflict do nothing; insert into leaders.cohort_roles select (jsonb_populate_record(null::leaders.cohort_roles, b.data)).* from leaders.backup_20261212_platform_promotion b where b.kind = 'role' on conflict do nothing; delete from leaders.cohort_placements where actor = 'migration:20261212160000'

-- 1) سجل الإلحاق
alter table leaders.cohort_placements add column if not exists from_cohort_id uuid;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cohort_placements_from_cohort_id_fkey') then
    alter table leaders.cohort_placements add constraint cohort_placements_from_cohort_id_fkey foreign key (from_cohort_id) references leaders.cohorts (id) on delete set null;
  end if;
end $$;
alter table leaders.cohort_placements drop constraint if exists cohort_placements_outcome_check;
alter table leaders.cohort_placements add constraint cohort_placements_outcome_check check (outcome in ('placed', 'overflow', 'moved'));
alter table leaders.cohort_placements drop constraint if exists cohort_placements_reason_check;
alter table leaders.cohort_placements add constraint cohort_placements_reason_check check (reason is null or reason in ('full', 'closed', 'no_intake', 'program_differs'));

-- 6) المقعد الواحد: من يشغل مقعدًا في الجهة، وعددهم، والقبول في دفعة. لا أقفال هنا: المستدعي يقفل الجهة قبل النداء
create or replace function leaders.org_seat_holders(p_org uuid)
returns table (participant_id uuid) language sql stable as $$
  select x.pid from (
    select e.participant_id as pid from leaders.entitlements e
     where e.organization_id = p_org and e.source = 'sponsor' and e.revoked_at is null
    union
    select n.participant_id from leaders.enrollments n join leaders.cohorts c on c.id = n.cohort_id
     where c.organization_id = p_org and not c.is_default and c.status <> 'closed' and n.status <> 'withdrawn'
  ) x join leaders.participants pa on pa.id = x.pid
  where not pa.is_demo and not pa.is_test and pa.merged_into is null
$$;

create or replace function leaders.org_seats_used(p_org uuid)
returns integer language sql stable as $$
  select count(*)::int from leaders.org_seat_holders(p_org)
$$;

-- هل يشغل هذا المشارك مقعدًا في الجهة؟ (holdsSeat في entitlements.ts، بلا جلب كل الشاغلين)
create or replace function leaders.holds_seat(p_org uuid, p_participant uuid)
returns boolean language sql stable as $$
  select exists (select 1 from leaders.org_seat_holders(p_org) h where h.participant_id = p_participant)
$$;

-- لكل الجهات بقراءة واحدة (seatsUsedByOrg في entitlements.ts): الجهة بلا مشغول غائبة فتُقرأ صفرًا
create or replace function leaders.org_seats_used_all()
returns table (organization_id uuid, used integer) language sql stable as $$
  select o.id, leaders.org_seats_used(o.id) from leaders.organizations o
$$;

-- هل يُقبل المشارك في مقاعد الجهة؟ من يشغل مقعدًا سلفًا وحساب الاختبار نعم، وبلا حد نعم، وإلا المشغول أقل من المقاعد
create or replace function leaders.org_seat_room(p_org uuid, p_participant uuid)
returns boolean language plpgsql stable as $$
declare
  seats integer;
begin
  select o.seats into seats from leaders.organizations o where o.id = p_org;
  if seats is null then return true; end if;
  if exists (select 1 from leaders.participants where id = p_participant and is_test) then return true; end if;
  if leaders.holds_seat(p_org, p_participant) then return true; end if;
  return leaders.org_seats_used(p_org) < seats;
end;
$$;

-- متسع الدفعة: دفعة لها جهة بمقاعد جهتها وحدها، ودفعة بلا جهة بسعتها (cohorts.capacity) وعدد إلحاقاتها غير المنسحبة
create or replace function leaders.cohort_has_room(p_cohort uuid, p_participant uuid)
returns boolean language plpgsql stable as $$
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
$$;

-- قفل الجهة ثم الدفعة (بعد صف المشارك عند المستدعي): يسلسل آخر مقعد بين إلحاقين وبين الإلحاق وقبول الرعاية
create or replace function leaders.lock_cohort_seat(p_cohort uuid)
returns void language plpgsql as $$
declare
  o uuid;
begin
  select organization_id into o from leaders.cohorts where id = p_cohort;
  if o is not null then perform 1 from leaders.organizations where id = o for no key update; end if;
  perform 1 from leaders.cohorts where id = p_cohort for no key update;
end;
$$;

-- دفعة الجهة المستهدفة بترتيب place_participant: دفعة الرمز للجهة نفسها، ثم أحدث مفتوحة أو جارية (لا العامة ولا الاستقبال)، ثم الاستقبال.
-- null: الجهة موقوفة أو برنامجها بلا نسخة (no_intake)
create or replace function leaders.org_target_cohort(p_org uuid, p_wanted uuid default null)
returns uuid language plpgsql as $$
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
$$;

-- 2) الترقية الذرية. outcome: moved | overflow (بقي في المنصة العامة بسبب) | already (لا يُنقل) | demo | none (لا مشارك أو لا إلحاق)
create or replace function leaders.promote_from_platform(p_participant uuid, p_source text, p_wanted uuid default null, p_actor text default null)
returns table (cohort_id uuid, outcome text) language plpgsql as $$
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
$$;

-- 3) الإلحاق الذري كما كان، وحين يكون له إلحاق قائم والمصدر رمز أو رابط: الترقية من المنصة العامة
create or replace function leaders.place_participant(p_participant uuid, p_source text, p_wanted uuid default null, p_actor text default null)
returns table (cohort_id uuid, outcome text) language plpgsql as $$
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
$$;

alter function leaders.org_seat_holders(uuid) set search_path = leaders, public;
alter function leaders.org_seats_used(uuid) set search_path = leaders, public;
alter function leaders.org_seats_used_all() set search_path = leaders, public;
alter function leaders.holds_seat(uuid, uuid) set search_path = leaders, public;
alter function leaders.org_seat_room(uuid, uuid) set search_path = leaders, public;
alter function leaders.cohort_has_room(uuid, uuid) set search_path = leaders, public;
alter function leaders.lock_cohort_seat(uuid) set search_path = leaders, public;
revoke all on function leaders.org_seat_holders(uuid) from public, anon, authenticated;
revoke all on function leaders.org_seats_used(uuid) from public, anon, authenticated;
revoke all on function leaders.org_seats_used_all() from public, anon, authenticated;
revoke all on function leaders.holds_seat(uuid, uuid) from public, anon, authenticated;
revoke all on function leaders.org_seat_room(uuid, uuid) from public, anon, authenticated;
revoke all on function leaders.cohort_has_room(uuid, uuid) from public, anon, authenticated;
revoke all on function leaders.lock_cohort_seat(uuid) from public, anon, authenticated;
alter function leaders.org_target_cohort(uuid, uuid) set search_path = leaders, public;
alter function leaders.promote_from_platform(uuid, text, uuid, text) set search_path = leaders, public;
alter function leaders.place_participant(uuid, text, uuid, text) set search_path = leaders, public;
revoke all on function leaders.org_target_cohort(uuid, uuid) from public, anon, authenticated;
revoke all on function leaders.promote_from_platform(uuid, text, uuid, text) from public, anon, authenticated;
revoke all on function leaders.place_participant(uuid, text, uuid, text) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function leaders.org_seat_holders(uuid) to service_role;
    grant execute on function leaders.org_seats_used(uuid) to service_role;
    grant execute on function leaders.org_seats_used_all() to service_role;
    grant execute on function leaders.holds_seat(uuid, uuid) to service_role;
    grant execute on function leaders.org_seat_room(uuid, uuid) to service_role;
    grant execute on function leaders.cohort_has_room(uuid, uuid) to service_role;
    grant execute on function leaders.lock_cohort_seat(uuid) to service_role;
    grant execute on function leaders.org_target_cohort(uuid, uuid) to service_role;
    grant execute on function leaders.promote_from_platform(uuid, text, uuid, text) to service_role;
    grant execute on function leaders.place_participant(uuid, text, uuid, text) to service_role;
  end if;
end;
$$;

-- 6) دالتا الرعاية بالمقعد الواحد: فحص «ممتلئة» بـ org_seat_room بدل عدّ الإعفاءات وحدها، والتوقيع والنتائج والأقفال كما في
-- 20261115110000 و20261211100000 (الجهة أولًا for update، ولا قفل لصف المشارك)
create or replace function leaders.pin_sponsor_seat(p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text)
returns text language plpgsql set search_path to 'leaders' as $$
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
  if o.contract_starts is not null and current_date < o.contract_starts then return 'before'; end if;
  if o.contract_ends is not null and current_date > o.contract_ends then return 'after'; end if;
  if not leaders.org_seat_room(p_org, p_participant) then return 'full'; end if;
  insert into leaders.entitlements (participant_id, item, source, organization_id, granted_by, note, value_cents, currency)
    select p_participant, i, 'sponsor', p_org, 'sponsor', p_note, case when i = 'program' then p_program_value else 0 end, p_currency
      from unnest(array['assessment', 'program']) as i
  on conflict do nothing;
  return 'granted';
end $$;
revoke all on function leaders.pin_sponsor_seat(uuid, uuid, integer, text, text) from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function leaders.pin_sponsor_seat(uuid, uuid, integer, text, text) to service_role; end if; end $$;

create or replace function leaders.approve_sponsor_exception(p_request uuid, p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text, p_kind text, p_reason text, p_by text, p_decided_at timestamptz)
returns text language plpgsql set search_path to 'leaders' as $$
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
end $$;
revoke all on function leaders.approve_sponsor_exception(uuid, uuid, uuid, integer, text, text, text, text, text, timestamptz) from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function leaders.approve_sponsor_exception(uuid, uuid, uuid, integer, text, text, text, text, text, timestamptz) to service_role; end if; end $$;

-- 4) المعالجة لمرة واحدة
-- الحسابات الخمسة التي استثناها المالك: بصمات 20261128170000 نفسها
create or replace function pg_temp.excluded_test(n text) returns boolean language sql immutable as $f$
  select md5(regexp_replace(coalesce(n, ''), '^[\s ]+|[\s ]+$', '', 'g')) in ('fabd495fc8a7654531ea1b20e4260a4a', '95f8958a8fbcda02de1a8a5cf8f4f3a9', '34bba4869d4a4a9b23ca3d3b021ffa9b',
                                         '406c5913519e5427b9a6717e29cf2f12', 'a3b0d8be3bc69a1c348a6f2ec974a3eb')
$f$;

-- قرار الإدارة في رعاية الجهة له (sponsorDecision في entitlements.ts بحرفه): بعد آخر تثبيت رعاية من الجهة، أحدث قرار صريح يخصها
-- (participant.org أو sponsor.approve) يبعده عنها = cancelled، أو يربطه بها فيصير هو «آخر تثبيت». ثم إعفاء منها سُحب بعده (لا بإرجاع
-- المقعد seat-return) = cancelled، ثم طلب مقعد مرفوض بعده = rejected. وإلا null
create or replace function pg_temp.sponsor_decided(p uuid, o uuid) returns text language plpgsql stable as $f$
declare since timestamptz; d record;
begin
  select coalesce(max(created_at), '-infinity') into since from leaders.entitlements
   where participant_id = p and organization_id = o and source = 'sponsor';
  select action, before, after, created_at into d from leaders.audit_log
   where entity = 'participants' and entity_id = p::text and action in ('participant.org', 'sponsor.approve') and created_at > since
     and (after->>'org' = o::text or before->>'org' = o::text)
   order by created_at desc limit 1;
  if found then
    if d.after->>'org' is distinct from o::text then return 'cancelled'; end if;
    since := d.created_at;
  end if;
  if exists (select 1 from leaders.entitlements where participant_id = p and organization_id = o and source = 'sponsor'
              and revoked_at is not null and revoked_by is distinct from 'seat-return' and revoked_at > since) then return 'cancelled'; end if;
  if exists (select 1 from leaders.sponsor_requests where participant_id = p and organization_id = o and status = 'rejected'
              and kind in ('seats', 'contract') and coalesce(decided_at, created_at) > since) then return 'rejected'; end if;
  return null;
end;
$f$;

-- المرشحون: إلحاقه القائم غير المكتمل في المنصة العامة، وله جهة لها دفعة مفتوحة أو جارية غير المنصة (فلا تُنشأ دفعة)، وليس مستثنى.
-- المرشح نفسه في scripts/db/verify-platform-promotion.sql (الفحص 2)
create or replace function pg_temp.candidates()
returns table (id uuid, enrollment_id uuid, platform_id uuid, organization_id uuid) language sql stable as $f$
  select pa.id, e.id, e.cohort_id, pa.organization_id
    from leaders.participants pa
    join leaders.enrollments e on e.participant_id = pa.id and e.status in ('active', 'nominated', 'accepted')
    join leaders.cohorts c on c.id = e.cohort_id and c.is_default
   where not pa.is_demo and not pa.is_test and pa.status not in ('suspended', 'withdrawn') and pa.organization_id is not null
     and not pg_temp.excluded_test(pa.full_name)
     and exists (select 1 from leaders.cohorts t where t.organization_id = pa.organization_id and not t.is_default and t.status in ('open', 'running'))
     and not exists (select 1 from (select l.source, l.actor from leaders.cohort_placements l where l.participant_id = pa.id
                                     order by l.created_at desc, l.id desc limit 1) z
                      where z.source = 'manual' and coalesce(z.actor, '') not like 'migration:%')
     and pg_temp.sponsor_decided(pa.id, pa.organization_id) is null
$f$;

-- سينتقل: دفعته الهدف قائمة غير مغلقة وفيها متسع (مقاعد جهتها، cohort_has_room)، وبرنامجها برنامج المنصة أو لا إنجاز له
create or replace function pg_temp.would_move(k_id uuid, k_org uuid, k_platform uuid) returns boolean language sql stable as $f$
  select t.status <> 'closed'
     and leaders.cohort_has_room(t.id, k_id)
     and (t.program_id = (select program_id from leaders.cohorts where id = k_platform)
          or not (exists (select 1 from leaders.participant_requirements r where r.participant_id = k_id)
                  or exists (select 1 from leaders.capstones x where x.participant_id = k_id)))
    from leaders.cohorts t where t.id = leaders.org_target_cohort(k_org, null)
$f$;

create table if not exists leaders.backup_20261212_platform_promotion (
  kind text not null,
  participant_id uuid not null references leaders.participants (id) on delete cascade,
  ref text,
  data jsonb not null,
  backed_up_at timestamptz default now() not null
);
alter table leaders.backup_20261212_platform_promotion enable row level security;
revoke all on leaders.backup_20261212_platform_promotion from anon, authenticated;

-- الأقفال: انتظار محدود، والجهات ثم الدفعات الهدف كلها مقفلة أولًا بترتيب المعرّف فلا تتشابك مع ترحيل أو طلب آخر
set lock_timeout = '10s';
do $$
begin
  perform 1 from leaders.organizations o
   where o.id in (select k.organization_id from pg_temp.candidates() k)
   order by o.id for no key update;
  perform 1 from leaders.cohorts c
   where c.id in (select leaders.org_target_cohort(k.organization_id, null) from pg_temp.candidates() k)
   order by c.id for no key update;
end $$;

-- الترقية، واحدًا واحدًا بالدالة الذرية نفسها. النسخة تُكتب قبل النداء، وتُحذف إن لم يُنقل فلا تحمل إلا المنقولين
create temp table promotion_cohorts_before on commit drop as select id from leaders.cohorts;
do $$
declare r record; res record; tgt uuid;
begin
  for r in select * from pg_temp.candidates() order by id loop
    tgt := leaders.org_target_cohort(r.organization_id, null);
    insert into leaders.backup_20261212_platform_promotion (kind, participant_id, ref, data)
    select 'platform', r.id, e.id::text, to_jsonb(e) from leaders.enrollments e where e.id = r.enrollment_id
    union all
    select 'group', r.id, m.cohort_id::text, to_jsonb(m) from leaders.cohort_group_members m where m.participant_id = r.id and m.cohort_id = r.platform_id
    union all
    select 'role', r.id, x.cohort_id::text, to_jsonb(x) from leaders.cohort_roles x where x.participant_id = r.id and x.cohort_id = r.platform_id
    union all
    select 'target_prior', r.id, e.id::text, to_jsonb(e) from leaders.enrollments e where e.participant_id = r.id and e.cohort_id = tgt and e.status = 'withdrawn';
    select * into res from leaders.promote_from_platform(r.id, 'manual', null, 'migration:20261212160000');
    if res.outcome = 'moved' then
      insert into leaders.audit_log (actor_type, actor, action, entity, entity_id, before, after)
      values ('system', 'migration:20261212160000', 'participant.platform_promoted', 'participants', r.id::text,
              jsonb_build_object('cohort_id', r.platform_id), jsonb_build_object('cohort_id', res.cohort_id, 'outcome', res.outcome));
    else
      delete from leaders.backup_20261212_platform_promotion b where b.participant_id = r.id and b.backed_up_at = now();
      raise notice 'platform_promotion: بقي % في المنصة العامة (%)', r.id, res.outcome;
    end if;
  end loop;
end $$;

-- 5) التحقق الذاتي
do $$
declare n int; m int; k int; mv int; bk int; cw int;
begin
  select count(*) into m from (select participant_id from leaders.enrollments where status <> 'withdrawn' group by 1 having count(*) > 1) x;
  if m > 0 then raise exception 'platform_promotion: % participant(s) enrolled in more than one cohort', m; end if;
  select count(*) into n from pg_temp.candidates() c2 where pg_temp.would_move(c2.id, c2.organization_id, c2.platform_id);
  if n > 0 then raise exception 'platform_promotion: % participant(s) still in the platform cohort with room in their org cohort', n; end if;
  select count(*) into k from leaders.cohorts c where not exists (select 1 from promotion_cohorts_before x where x.id = c.id);
  if k > 0 then raise exception 'platform_promotion: % cohort(s) created unexpectedly', k; end if;
  select count(*) into mv from leaders.cohort_placements where actor = 'migration:20261212160000' and outcome = 'moved';
  select count(*) into bk from leaders.backup_20261212_platform_promotion where kind = 'platform';
  if mv <> bk then raise exception 'platform_promotion: moved % but % platform backup row(s)', mv, bk; end if;
  select count(*) into cw from leaders.backup_20261212_platform_promotion b where b.kind = 'platform' and b.data->>'status' = 'completed';
  if cw > 0 then raise exception 'platform_promotion: % completed enrollment(s) withdrawn', cw; end if;
end $$;
drop table promotion_cohorts_before;
reset lock_timeout;

insert into leaders.schema_migrations (name) values ('20261212160000_leaders_platform_promotion') on conflict do nothing;
