-- قراءة فقط، قبل نشر 20261206110000_leaders_participant_email_normalized: كم بريد مشارك غير مطبَّع، وكم منه يصطدم.
-- المنطق نفسه في الترحيل: يصطدم إن كانت قيمته المطبَّعة lower(btrim) لحساب آخر، أو لصفّين قائمين معًا، أو بريدًا بديلًا.
-- collisions = 0 يعني أن الترحيل سيضيف القيد ويتحقق منه؛ غيره يعني تأجيل القيد وبقاء فحص الانجراف أحمر حتى يُحل.
-- الأعداد وحدها، بلا بريد (حد أدنى للبيانات). لا يكتب شيئًا.

-- 1) غير المطبَّع وما يصطدم منه. ok = لا يصطدم أحد
with n as (
  select p.id, lower(btrim(p.email)) as new_email
    from leaders.participants p
   where p.email is not null and p.email <> lower(btrim(p.email))),
c as (
  select n.id from n
   where exists (select 1 from leaders.participants o where o.id <> n.id and lower(btrim(o.email)) = n.new_email)
      or exists (select 1 from leaders.participant_emails a where lower(a.email) = n.new_email))
select (select count(*) from c) = 0 as ok,
       'غير مطبَّع=' || (select count(*) from n) || ' · يصطدم=' || (select count(*) from c)
       || ' · سيُطبَّع=' || ((select count(*) from n) - (select count(*) from c)) as detail;
