-- ════════════════════════════════════════════════════════════════
-- مقدمة القياس تطلب من المشارك أن يجيب وحده (تصور إثبات المستوى، المرحلة أ1، اعتماد المالك 2026-12-24)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant نص عرض وحده: مقدمة القياس تُقرأ كما هي قبل الترحيل وبعده، ولا سؤال ولا درجة ولا تفعيل يتغير.
-- لماذا: كان الطلب في صفحة الشروط وحدها («يُجاب القياس بنفسك دون مساعدة»)، فلا يراه من يفتح القياس. ولا يَعد النص بما لا يفعله
-- النظام اليوم: إثبات المستوى من العمل يُذكر حين تُبنى مرحلته (أ2).
-- النطاق: جملة تُضاف أول المقدمة في كل أداة، وما بعدها يبقى كما هو، ومنه ما حرّرته الإدارة. ومن طلبت مقدمته ذلك لا تُمس.
-- آمن لإعادة التشغيل.
-- restore: update leaders.instruments t set intro_ar = b.intro_ar from leaders.backup_20261224_instrument_intros b where t.id = b.id

create table if not exists leaders.backup_20261224_instrument_intros as
  select id, key, intro_ar from leaders.instruments where kind in ('baseline', 'post') and coalesce(intro_ar, '') <> '' and strpos(intro_ar, $q$أجب وحدك$q$) = 0;
alter table leaders.backup_20261224_instrument_intros enable row level security;
revoke all on leaders.backup_20261224_instrument_intros from public;
do $$ declare r text; begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then execute format('revoke all on leaders.backup_20261224_instrument_intros from %I', r); end if;
  end loop;
end $$;

update leaders.instruments set intro_ar = $q$أجب وحدك، بلا بحث ولا أداة ذكاء اصطناعي ولا مساعدة أحد، فالنتيجة تحدد من أين تبدأ. $q$ || intro_ar
 where kind = 'baseline' and coalesce(intro_ar, '') <> '' and strpos(intro_ar, $q$أجب وحدك$q$) = 0;
update leaders.instruments set intro_ar = $q$أجب وحدك، بلا بحث ولا أداة ذكاء اصطناعي ولا مساعدة أحد. $q$ || intro_ar
 where kind = 'post' and coalesce(intro_ar, '') <> '' and strpos(intro_ar, $q$أجب وحدك$q$) = 0;

insert into leaders.schema_migrations (name) values ('20261224110000_leaders_answer_alone_intro') on conflict do nothing;
