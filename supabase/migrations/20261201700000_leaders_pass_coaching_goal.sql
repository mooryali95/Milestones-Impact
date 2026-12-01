-- ════════════════════════════════════════════════════════════════
-- الاجتياز والوثيقة (المرحلة هـ): هدف جلسة الكوتش والتزامها
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant قبله لا تُقرأ العمودان (activities.ts coachingMark يكتبهما حين يُرسلان فقط، وغيابهما يُتجاهل)،
-- فتُحفظ الجلسة كما كانت حرفيًا.
-- 1. coaching_sessions.goal: «الهدف» الذي اتفق عليه المشارك والكوتش في الجلسة، سطر قصير.
-- 2. coaching_sessions.commitment: «الالتزام» الذي يخرج به المشارك إلى الجلسة التالية، سطر قصير.
-- بقية المرحلة (المعيار بيانات، والعتبة، وإعادة التقديم، والتظلم، وإقرار الأصالة، وصيغة الاجتياز للدفعة) في أعمدة JSON القائمة
-- (programs.capstone_settings، cohorts.delivery، capstones.doc_options)، فلا جدول ولا عمود آخر.
-- عمودان فارغان بلا قيمة افتراضية على جدول قائم: لا إعادة كتابة، ولا تتغير جلسة قائمة. آمن لإعادة التشغيل.
-- الرجوع: لا يقرؤهما إلا ما يسأل عنهما، فتركهما فارغين يعيد السلوك القديم كاملًا بلا حذف.

alter table leaders.coaching_sessions add column if not exists goal text;
alter table leaders.coaching_sessions add column if not exists commitment text;
alter table leaders.coaching_sessions drop constraint if exists coaching_sessions_goal_check;
alter table leaders.coaching_sessions add constraint coaching_sessions_goal_check check (goal is null or char_length(goal) <= 500);
alter table leaders.coaching_sessions drop constraint if exists coaching_sessions_commitment_check;
alter table leaders.coaching_sessions add constraint coaching_sessions_commitment_check check (commitment is null or char_length(commitment) <= 500);

insert into leaders.schema_migrations (name) values ('20261201700000_leaders_pass_coaching_goal') on conflict do nothing;
