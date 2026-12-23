-- ════════════════════════════════════════════════════════════════
-- مقدمة القياس تقول ما تراه الجهة فعلًا (اعتماد المالك 2026-12-23)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant نص عرض وحده: مقدمة القياس تُقرأ كما هي قبل الترحيل وبعده، ولا سؤال ولا درجة ولا تفعيل يتغير.
-- لماذا: كانت المقدمة تقول «ونتيجتك لا تُشارك مع جهتك». ومنذ قرار 2026-12-02 (org-share.js) تطّلع الجهة على المستويات والنتائج
-- بصلاحية يمنحها البرنامج، ولا تطّلع على الإجابات. المرجع سياسة الخصوصية (Legal.jsx، «ما تراه جهتك الراعية»)، ولا تتغير هنا.
-- النطاق: العبارة نفسها حرفيًا في leaders.instruments.intro_ar، في المفعّلة وغيرها (من بدأ على أداة سابقة يقرأ مقدمتها)، ويبقى ما
-- حولها كما هو. ما أعادت الإدارة صياغته لا يُمس، ويُنبَّه إليه إن ذكر الجهة. آمن لإعادة التشغيل.
-- restore: update leaders.instruments t set intro_ar = b.intro_ar from leaders.backup_20261223_instrument_intros b where t.id = b.id

create table if not exists leaders.backup_20261223_instrument_intros as
  select id, key, intro_ar from leaders.instruments
   where strpos(intro_ar, $q$، ونتيجتك لا تُشارك مع جهتك.$q$) > 0
      or strpos(intro_ar, $q$ ونتيجتك لا تُشارك مع جهتك إلا مجمّعة مع غيرك.$q$) > 0;
alter table leaders.backup_20261223_instrument_intros enable row level security;
revoke all on leaders.backup_20261223_instrument_intros from public, anon, authenticated;

-- المبدئي: مستوى وتقدّم. والبعدي: نتيجة وتقدّم
update leaders.instruments set intro_ar = replace(replace(intro_ar,
    $q$ ونتيجتك لا تُشارك مع جهتك إلا مجمّعة مع غيرك.$q$, $q$ وقد تطّلع جهتك على نتيجتك وتقدّمك، ولا تطّلع على إجاباتك.$q$),
    $q$، ونتيجتك لا تُشارك مع جهتك.$q$, $q$. وقد تطّلع جهتك على مستواك وتقدّمك، ولا تطّلع على إجاباتك.$q$)
 where strpos(intro_ar, $q$، ونتيجتك لا تُشارك مع جهتك.$q$) > 0
    or strpos(intro_ar, $q$ ونتيجتك لا تُشارك مع جهتك إلا مجمّعة مع غيرك.$q$) > 0;

-- فحص: أداة مفعّلة تذكر الجهة بصياغة غير المعتمدة تُسمّى للمراجعة من اللوحة، ولا يُكتب فوقها
do $$ declare r record; begin
  for r in select key from leaders.instruments
            where active and intro_ar like $q$%جهتك%$q$ and strpos(intro_ar, $q$ولا تطّلع على إجاباتك.$q$) = 0 order by key loop
    raise warning 'مقدمة % تذكر الجهة بصياغة حرّرتها الإدارة: راجعها من اللوحة', r.key;
  end loop;
end $$;

insert into leaders.schema_migrations (name) values ('20261223110000_leaders_truthful_intro_texts') on conflict do nothing;
