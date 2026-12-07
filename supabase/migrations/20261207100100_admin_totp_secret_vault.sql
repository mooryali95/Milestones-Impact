-- deploy-gate: tolerant admin-api يقرأ سر تطبيق المصادقة ويكتبه عبر totp_secret_get وtotp_secret_set، وإن لم توجدا
-- (قبل الترحيل) عاد إلى العمود النصي totp_secret كما كان، فيعمل الدخول والتسجيل قبله وبعده
-- restore: update public.admin_users u set totp_secret = public.totp_secret_get(u.id), totp_secret_enc = null where u.totp_secret_enc is not null
-- ════════════════════════════════════════════════════════════════
-- تشفير أسرار تطبيق المصادقة للإدارة في القاعدة (2026-12-07)
-- ════════════════════════════════════════════════════════════════
-- كان admin_users.totp_secret نصًا مقروءًا لكل من يقرأ الجدول أو نسخه الاحتياطية. الآن: السر مشفر في totp_secret_enc
-- (pgcrypto، pgp_sym_encrypt بـ aes256) بمفتاح عشوائي يولَّد داخل القاعدة ويُحفظ في Vault باسم admin_totp_key،
-- لا يُطبع ولا يُعاد ولا يغادر القاعدة. المصدر الواحد للسر بعد الترحيل: totp_secret_enc، والنصي يبقى للانتقال وحده.
-- الدوال security definer وsearch_path فارغ؛ القراءة والكتابة لدور الخدمة وحده، والمفتاح وأدوات الترحيل للمالك وحده.
-- الحماية من القفل: لا يُفرَّغ النص لصف إلا بعد فك تشفير سره ومطابقته حرفيًا. بلا pgcrypto أو Vault لا يتغير شيء
-- (NOTICE)، ويبقى النص يعمل، ويُعاد التشفير لاحقًا بـ select public.totp_secrets_encrypt(); (RUNBOOK، القسم 8).
-- إن تعذر فك التشفير (حُذف المفتاح من Vault مثلًا) ترد admin-api totp_unavailable ولا تُسقط العامل الثاني صامتًا،
-- والاستعادة بإجراء كسر الزجاج في RUNBOOK. آمن لإعادة التشغيل.

-- ── 1) العمود المشفر، ونسخة احتياطية بلا أسرار (المعرّف والحالة؛ الإرجاع بفك التشفير كما في سطر restore) ──
alter table public.admin_users add column if not exists totp_secret_enc bytea;
comment on column public.admin_users.totp_secret_enc is 'سر تطبيق المصادقة مشفرًا (pgp_sym_encrypt بمفتاح Vault admin_totp_key)، يُقرأ بـ totp_secret_get وحدها';

create table if not exists public.backup_20261207_admin_totp as
  select id, totp_enabled, totp_secret is not null as had_plain, now() as taken_at from public.admin_users;
alter table public.backup_20261207_admin_totp enable row level security;
revoke all on public.backup_20261207_admin_totp from public, anon, authenticated, service_role;

-- ── 2) المفتاح في Vault (للمالك وحده) ──
-- المفتاح أو null إن غاب Vault أو السر أو صلاحية قراءته (فيبقى النص يعمل ولا يتحول الغياب إلى خطأ)
create or replace function public.totp_key() returns text
language plpgsql stable security definer set search_path = '' as $$
declare k text;
begin
  if to_regclass('vault.decrypted_secrets') is null then return null; end if;
  begin
    execute 'select d.decrypted_secret from vault.decrypted_secrets d where d.name = $1 limit 1' into k using 'admin_totp_key';
  exception when insufficient_privilege then
    return null;
  end;
  return nullif(k, '');
end; $$;

-- ينشئ المفتاح مرة واحدة بقيمة عشوائية من داخل القاعدة (32 بايت)، ولا يغيّر مفتاحًا قائمًا أبدًا. true إن صار موجودًا
create or replace function public.totp_key_ensure() returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if public.totp_key() is not null then return true; end if;
  if to_regclass('vault.secrets') is null
    or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'vault' and p.proname = 'create_secret')
    or to_regprocedure('extensions.gen_random_bytes(integer)') is null then
    return false;
  end if;
  begin
    execute 'select vault.create_secret(encode(extensions.gen_random_bytes(32), ''base64''), $1, $2)'
      using 'admin_totp_key', 'مفتاح تشفير أسرار تطبيق المصادقة للإدارة (admin_users.totp_secret_enc). لا يُحذف ولا يُدوَّر يدويًا';
  exception
    when unique_violation then null; -- أنشأه استدعاء متزامن
    when insufficient_privilege then return false; -- لا صلاحية على Vault: يبقى النص يعمل
  end;
  return public.totp_key() is not null;
end; $$;

-- التشفير مع التحقق: يعيد المشفر فقط إن فُك وطابق الأصل حرفيًا، وإلا null (بلا مفتاح أو pgcrypto أو عند أي خطأ)
create or replace function public.totp_encrypt(p_secret text) returns bytea
language plpgsql volatile security definer set search_path = '' as $$
declare k text := public.totp_key(); e bytea;
begin
  if k is null or p_secret is null then return null; end if;
  begin
    e := extensions.pgp_sym_encrypt(p_secret, k, 'cipher-algo=aes256');
    if extensions.pgp_sym_decrypt(e, k) is distinct from p_secret then return null; end if;
    return e;
  exception when others then
    return null;
  end;
end; $$;

-- ── 3) القراءة والكتابة (دور الخدمة، admin-api) ──
-- السر المقروء لمدير: من المشفر إن وُجد، وإلا من النص (الانتقال)، وإلا null. فشل فك التشفير خطأ ثابت لا يقتبس شيئًا
create or replace function public.totp_secret_get(p_admin_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare e bytea; p text; k text; s text;
begin
  select u.totp_secret_enc, u.totp_secret into e, p from public.admin_users u where u.id = p_admin_id;
  if e is null then return p; end if;
  k := public.totp_key();
  if k is null then raise exception 'totp_decrypt_failed'; end if;
  begin
    s := extensions.pgp_sym_decrypt(e, k);
  exception when others then
    raise exception 'totp_decrypt_failed';
  end;
  return s;
end; $$;

-- يحفظ سرًا جديدًا مشفرًا (ويفرغ النص)، أو نصًا إن تعذر التشفير (NOTICE)، أو يمسح الاثنين إن كان null.
-- لا يمس totp_enabled: التفعيل والتعطيل في admin-api كما كانا. يعيد encrypted أو plain أو cleared أو missing
create or replace function public.totp_secret_set(p_admin_id uuid, p_secret text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare e bytea;
begin
  if p_secret is null then
    update public.admin_users u set totp_secret = null, totp_secret_enc = null where u.id = p_admin_id;
    return case when found then 'cleared' else 'missing' end;
  end if;
  if p_secret !~ '^[A-Z2-7]{16,128}$' then raise exception 'invalid_secret' using errcode = '22023'; end if;
  -- المفتاح يُنشأ إن غاب (Vault فُعّل بعد الترحيل، أو فُقد المفتاح فأُعيد ضبط الأسرار)، ولا يُستبدل مفتاح قائم
  perform public.totp_key_ensure();
  e := public.totp_encrypt(p_secret);
  if e is null then
    raise notice 'totp_encryption_unavailable';
    update public.admin_users u set totp_secret = p_secret, totp_secret_enc = null where u.id = p_admin_id;
    return case when found then 'plain' else 'missing' end;
  end if;
  update public.admin_users u set totp_secret_enc = e, totp_secret = null where u.id = p_admin_id;
  return case when found then 'encrypted' else 'missing' end;
end; $$;

-- ── 4) تشفير القائم (يُستدعى هنا، ويُعاد بأمان من SQL Editor إن فُعّل Vault لاحقًا) ──
-- لكل صف نصي: يشفر ويتحقق ثم يكتب المشفر ويفرغ النص في التحديث نفسه، بشرط أن النص لم يتغير. يعيد عدد ما شُفّر
create or replace function public.totp_secrets_encrypt() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare r record; e bytea; n integer := 0;
begin
  if not public.totp_key_ensure() then
    raise notice 'totp_encryption_unavailable: Vault أو pgcrypto غير متاح، تبقى الأسرار نصًا وتعمل كما كانت';
    return 0;
  end if;
  for r in select u.id, u.totp_secret from public.admin_users u where u.totp_secret is not null and u.totp_secret_enc is null for update loop
    e := public.totp_encrypt(r.totp_secret);
    if e is null then
      raise notice 'totp_encrypt_skipped: %', r.id;
      continue;
    end if;
    update public.admin_users u set totp_secret_enc = e, totp_secret = null where u.id = r.id and u.totp_secret = r.totp_secret;
    n := n + 1;
  end loop;
  return n;
end; $$;

revoke all on function public.totp_key(), public.totp_key_ensure(), public.totp_encrypt(text), public.totp_secrets_encrypt()
  from public, anon, authenticated, service_role;
revoke all on function public.totp_secret_get(uuid), public.totp_secret_set(uuid, text) from public, anon, authenticated;
grant execute on function public.totp_secret_get(uuid), public.totp_secret_set(uuid, text) to service_role;

do $$
declare n integer;
begin
  n := public.totp_secrets_encrypt();
  raise notice 'admin TOTP: شُفّر % سرًا', n;
end;
$$;

-- تُنشر الدالتان لـ admin-api فورًا: بلا إعادة تحميل يظن admin-api أنهما غائبتان والنص صار فارغًا
-- (totp_store.ts يرفض ذلك أيضًا ولا يُسقط العامل الثاني)
notify pgrst, 'reload schema';

insert into leaders.schema_migrations (name) values ('20261207100100_admin_totp_secret_vault') on conflict do nothing;
