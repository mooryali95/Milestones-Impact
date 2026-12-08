-- deploy-gate: tolerant الشفرة تتحمل القيد القديم: إدراج طلب الرأي الثاني المرفوض بـ23514 لـfloor يُعاد بلا floor (capstone-second-floor.js insertSecondRequest)، والعلامة في doc_options لا يمسها القيد، والقاعدة مطفأة بلا تاريخ تفعيل
-- restore: alter table leaders.capstone_second_opinions drop constraint if exists capstone_second_opinions_triggers_check; ثم إعادته بالمحفزات الثلاثة (ai_gap, borderline, appeal) بعد التحقق ألا صف يحمل floor
-- ════════════════════════════════════════════════════════════════
-- محفز floor للرأي الثاني (P-04 المرحلة 4، م8، 2026-12-07)
-- ════════════════════════════════════════════════════════════════
-- الرسوب بحد المعيار وحده يُعرض على الرأي الثاني حيث القاعدة نافذة. يوسّع قيد المحفزات في capstone_second_opinions
-- (الترحيل 20261204120100) بمحفز رابع floor. توسيع لا تضييق: كل صف قائم يبقى صالحًا، ولا نقل ولا حذف لأي بيانات. آمن لإعادة التشغيل.

alter table leaders.capstone_second_opinions drop constraint if exists capstone_second_opinions_triggers_check;
alter table leaders.capstone_second_opinions add constraint capstone_second_opinions_triggers_check
  check (cardinality(triggers) >= 1 and triggers <@ array['ai_gap', 'borderline', 'appeal', 'floor']::text[]);

insert into leaders.schema_migrations (name) values ('20261207130000_leaders_capstone_second_opinion_floor_trigger') on conflict do nothing;
