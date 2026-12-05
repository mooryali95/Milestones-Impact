#!/usr/bin/env bash
# تمرين استعادة آلي بلا بيانات حقيقية ولا أسرار (OPS-02، الخيار 1): يثبت أن سلسلة النسخ والاستعادة نفسها تعمل
# كل شهر، فلا يُكتشف عطل في backup.sh أو restore-drill.sh يوم التمرين الحقيقي على جهاز المالك.
#   SELFTEST_PG_URL=postgresql://postgres:pw@localhost:5432/postgres scripts/ops/restore-drill-selftest.sh
# على خادم Postgres مؤقت (خدمة السير، أو قاعدة محلية): ينشئ قاعدتين مؤقتتين، مصدرًا بمخططات leaders وpublic وauth
# وsspdf وصفوف اصطناعية، وهدفًا فارغًا. يولّد مفتاح age مؤقتًا لا يغادر المجلد المؤقت، ثم:
#   (1) backup.sh الحقيقي ← restore-drill.sh الحقيقي: يجب أن ينجح، بعدد صفوف sspdf
#   (2) بيان بعدد صفوف مختلف لجدول في sspdf: يجب أن يفشل
#   (3) نسخة بلا sspdf (BACKUP_SCHEMAS=leaders,public,auth): يجب أن يفشل
# ولا يُرفع شيء: R2 غير مضبوط هنا عمدًا. الأدوات: psql وpg_dump وpg_restore من إصدار الخادم (SELFTEST_PG_MAJOR)، وage، وnode.
set -euo pipefail

: "${SELFTEST_PG_URL:?SELFTEST_PG_URL مطلوب (خادم Postgres مؤقت، لا قاعدة الإنتاج)}"
case "$SELFTEST_PG_URL" in *supabase.co*|*supabase.com*|*pooler*) echo "✗ SELFTEST_PG_URL يشير إلى Supabase: التمرين الآلي على خادم مؤقت وحده" >&2; exit 1 ;; esac
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
MAJOR="${SELFTEST_PG_MAJOR:-17}"
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"
WORK="$(mktemp -d)"
base="${SELFTEST_PG_URL%/*}"
src_db="mi_selftest_src_$$"
dst_db="mi_selftest_dst_$$"
psql_admin() { psql "$SELFTEST_PG_URL" -v ON_ERROR_STOP=1 -q -At "$@"; }
cleanup() {
  psql_admin -c "drop database if exists $src_db" -c "drop database if exists $dst_db" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT
SRC_URL="$base/$src_db"
DST_URL="$base/$dst_db"
fresh_dst() { psql_admin -c "drop database if exists $dst_db" -c "create database $dst_db" >/dev/null; }

# ── المصدر: بنية مختصرة لما يعدّه backup.sh، وصفوف اصطناعية ──
psql_admin -c "create database $src_db" >/dev/null
psql "$SRC_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
create schema leaders; create schema auth; create schema sspdf;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create table leaders.participants (id bigserial primary key, name text);
create table leaders.placements (id bigserial primary key, participant_id bigint references leaders.participants(id));
create table leaders.certificates (id bigserial primary key, participant_id bigint references leaders.participants(id));
create table leaders.audit_log (id bigserial primary key, at timestamptz default now());
create table leaders.guidance_messages (id bigserial primary key, body text);
create table public.contact_requests (id bigserial primary key);
create table sspdf.documents (id bigserial primary key, title text);
create table sspdf.pages (id bigserial primary key, document_id bigint references sspdf.documents(id));
alter table sspdf.documents enable row level security;
insert into auth.users (email) select 'u' || g || '@example.test' from generate_series(1, 3) g;
insert into leaders.participants (name) select 'p' || g from generate_series(1, 4) g;
insert into leaders.placements (participant_id) select id from leaders.participants;
insert into leaders.certificates (participant_id) select id from leaders.participants limit 2;
insert into leaders.audit_log default values; insert into leaders.audit_log default values;
insert into leaders.guidance_messages (body) values ('لا يُنسخ');
insert into public.contact_requests default values;
insert into sspdf.documents (title) select 'd' || g from generate_series(1, 5) g;
insert into sspdf.pages (document_id) select id from sspdf.documents cross join generate_series(1, 2);
SQL

age-keygen -o "$WORK/identity.txt" 2>/dev/null
PUB="$(age-keygen -y "$WORK/identity.txt")"
backup() {   # $1 مجلد الناتج، والباقي متغيرات إضافية
  local out="$1"; shift
  env -u R2_BUCKET -u R2_ACCOUNT_ID -u R2_ACCESS_KEY_ID -u R2_SECRET_ACCESS_KEY -u SUPABASE_SERVICE_ROLE_KEY \
    SUPABASE_DB_URL="$SRC_URL" BACKUP_PUBLIC_KEY="$PUB" BACKUP_OUT="$out" BACKUP_PG_MAJOR="$MAJOR" "$@" \
    bash "$ROOT/scripts/ops/backup.sh" > "$WORK/backup.log" 2>&1 || { cat "$WORK/backup.log" >&2; echo "✗ backup.sh فشل" >&2; exit 1; }
}
drill() {   # $1 مجلد النسخة؛ يعيد حالة restore-drill.sh
  fresh_dst
  env -u R2_BUCKET DRILL_DB_URL="$DST_URL" DRILL_AGE_IDENTITY="$WORK/identity.txt" DRILL_PG_MAJOR="$MAJOR" DRILL_CERT_OUT="$WORK/cert.json" \
    bash "$ROOT/scripts/ops/restore-drill.sh" "$1" > "$WORK/drill.log" 2>&1
}

# (1) السلسلة كاملة تنجح وتتحقق من sspdf
backup "$WORK/full"
drill "$WORK/full" || { cat "$WORK/drill.log" >&2; echo "✗ التمرين على نسخة سليمة فشل" >&2; exit 1; }
grep -q '^✓ sspdf.pages = 10$' "$WORK/drill.log" || { cat "$WORK/drill.log" >&2; echo "✗ التمرين لم يتحقق من صفوف sspdf" >&2; exit 1; }
grep -q '^✓ leaders.participants = 4$' "$WORK/drill.log" || { cat "$WORK/drill.log" >&2; echo "✗ التمرين لم يتحقق من صفوف leaders" >&2; exit 1; }
node -e "const c=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')); if (!c.ok || !c.schemas.includes('sspdf') || c.source !== 'local') process.exit(1)" "$WORK/cert.json" \
  || { echo "✗ شهادة التمرين ناقصة" >&2; exit 1; }
grep -E '^✓ (تمرين ناجح|الاستعادة)' "$WORK/drill.log"

# (2) بيان بعدد مختلف لجدول في sspdf: يجب أن يفشل
cp -r "$WORK/full" "$WORK/tampered"
m="$(ls "$WORK/tampered"/manifest-*.json)"
node -e "const f=process.argv[1], fs=require('fs'), m=JSON.parse(fs.readFileSync(f,'utf8')); m.rows['sspdf.documents']+=1; fs.writeFileSync(f, JSON.stringify(m))" "$m"
if drill "$WORK/tampered"; then cat "$WORK/drill.log" >&2; echo "✗ التمرين نجح على بيان بعدد صفوف مختلف" >&2; exit 1; fi
grep -q 'sspdf.documents: 5 صفًا بعد الاستعادة، و6 لحظة النسخ' "$WORK/drill.log" || { cat "$WORK/drill.log" >&2; echo "✗ فشل التمرين لسبب غير المتوقع" >&2; exit 1; }
echo "✓ بيان بعدد مختلف في sspdf يُفشل التمرين"

# (3) نسخة سقط منها sspdf: يجب أن يفشل
backup "$WORK/nosspdf" BACKUP_SCHEMAS=leaders,public,auth
if drill "$WORK/nosspdf"; then cat "$WORK/drill.log" >&2; echo "✗ التمرين نجح على نسخة بلا sspdf" >&2; exit 1; fi
grep -q 'المخطط sspdf غائب من النسخة' "$WORK/drill.log" || { cat "$WORK/drill.log" >&2; echo "✗ فشل التمرين لسبب غير المتوقع" >&2; exit 1; }
echo "✓ نسخة بلا sspdf تُفشل التمرين"
echo "✓ التمرين الآلي سليم: النسخ ← فك التشفير ← الاستعادة ← عدّ الصفوف، والنقص يُكشف"
