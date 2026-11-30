-- ════════════════════════════════════════════════════════════════
-- نوع مرسل «expert» في سجل التذكيرات (المرحلة 3، «ذكّره» من ملف المشارك؛ مراجعة 2026-11-30)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant قبله يرفض القيد «expert» فيُسجل التذكير باسم المرشد كما كان (sendNudges في nudges.ts)
-- تذكير المستشار أو الخبير المسند من ملفه لا يُحسب نشاطًا للمرشد (weeklyNudges يقرأ sender='mentor' وحده).
-- توسيع قيد فقط: لا تغيير بيانات قائمة فلا نسخة احتياطية.
alter table leaders.nudges drop constraint if exists nudges_sender_check;
alter table leaders.nudges add constraint nudges_sender_check check (sender = any (array['admin','mentor','assistant','coordinator','auto','expert']));

insert into leaders.schema_migrations (name) values ('20261130200000_leaders_nudge_sender_expert') on conflict do nothing;
