#!/usr/bin/env bash
# تمرين الاستعادة (D09): يجريه المالك شهريًا من جهازه، لأن المفتاح الخاص لا يكون في GitHub ولا Cloudflare.
#   scripts/ops/restore-drill.sh                 آخر نسخة من R2 (latest.json)
#   scripts/ops/restore-drill.sh <مجلد>          آخر بيان في مجلد محلي (BACKUP_OUT من backup.sh)
# يفشل عند: نسخة أقدم من DRILL_MAX_AGE_HOURS (36)، أو بصمة لا تطابق البيان، أو تعذّر فك التشفير، أو خطأ استعادة
# غير متوقع، أو عدد صفوف لا يطابق لحظة النسخ (ومنها auth.users)، أو ملف من عينة الدلو الخاص مفقود أو بحجم آخر.
# القاعدة المؤقتة: DRILL_DB_URL إن ضُبط، وإلا حاوية postgres:17 تُحذف بعد التمرين. المفتاح الخاص: لنسخ age ملفه في
# DRILL_AGE_IDENTITY (يطلب age عبارته)، ولنسخ GnuPG حلقة gpg المحلية، وDRILL_PASSPHRASE للنسخ المتماثلة القديمة.
# ويفشل كذلك إن خلت النسخة من مخطط متوقع (leaders وpublic وauth وsspdf، OPS-N02) أو من عدد صفوفه؛ ونسخة قديمة
# قبل OPS-N02 تُمرَّن بـ DRILL_EXPECT_SCHEMAS=leaders,public,auth.
# يطبع RPO (عمر النسخة) وزمن الاستعادة (مقياس RTO)، ويُسجَّل الناتج في HANDOFF. وبعد النجاح يكتب شهادة بلا صفوف
# (الوقت وRPO والزمن وعدد الجداول والمخططات) في DRILL_CERT_OUT إن ضُبط، ويرفعها إلى R2 (drill-latest.json) حين قرأ
# النسخة من R2، فيفشل الفحص الليلي إن مر 35 يومًا بلا تمرين ناجح (OPS-02). DRILL_PUBLISH=0 يمنع الرفع.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
MAX_AGE="${DRILL_MAX_AGE_HOURS:-36}"
WORK="$(mktemp -d)"
CONTAINER=""
cleanup() { [ -z "$CONTAINER" ] || docker rm -f "$CONTAINER" >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
T0=$(date +%s)
fail() { echo "✗ $*" >&2; exit 1; }
sha() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
# أدوات Postgres من إصدار الخادم (DRILL_PG_MAJOR، افتراضيًا 17) محليًا، وإلا من docker على شبكة الجهاز
pgtool() {
  local tool="$1"; shift
  if command -v "$tool" >/dev/null && [ "$("$tool" --version | grep -oE '[0-9]+' | head -1)" -ge "${DRILL_PG_MAJOR:-17}" ]; then "$tool" "$@"
  else docker run --rm -i --network host -v "$WORK:$WORK" postgres:17 "$tool" "$@"; fi
}
j() { node -e "const m=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')); const v=($2); console.log(typeof v==='object'?JSON.stringify(v):v)" "$1"; }

# ── حارس القاعدة الهدف (T-09): الاستعادة تكتب في DRILL_DB_URL، فلا تُوجَّه أبدًا إلى Supabase ─────────
# يُفحص قبل أي قراءة أو فك تشفير: مضيف Supabase (supabase.co وsupabase.com والمجمّع pooler) مرفوض دائمًا،
# وأي مضيف غير محلي (localhost و127.0.0.1 و::1) يحتاج DRILL_ALLOW_REMOTE=1 صريحًا لخادم مؤقت معروف
if [ -n "${DRILL_DB_URL:-}" ]; then
  drill_host="$(node -e "try { const u = new URL(process.argv[1]); console.log(u.hostname.replace(/^\[|\]$/g, '').toLowerCase()) } catch { console.log('') }" "$DRILL_DB_URL")"
  [ -n "$drill_host" ] || fail "DRILL_DB_URL ليس رابط اتصال صالحًا (postgresql://...)"
  case "$drill_host" in
    *supabase.co|*supabase.com|*pooler*) fail "DRILL_DB_URL يشير إلى Supabase ($drill_host): التمرين على قاعدة مؤقتة وحدها، لا على الإنتاج" ;;
    localhost|127.0.0.1|::1) ;;
    *) [ "${DRILL_ALLOW_REMOTE:-0}" = 1 ] || fail "DRILL_DB_URL على مضيف غير محلي ($drill_host): اضبط DRILL_ALLOW_REMOTE=1 إن كان خادمًا مؤقتًا معروفًا" ;;
  esac
fi

# ── البيان والملفات ──
SRC="${1:-}"
if [ -n "$SRC" ]; then
  manifest="$(ls -t "$SRC"/manifest-*.json | head -1)"
  [ -f "$manifest" ] || fail "لا بيان في $SRC"
  cp "$manifest" "$WORK/manifest.json"
  fetch() { cp "$SRC/$(basename "$1")" "$WORK/$(basename "$1")"; }
else
  node "$ROOT/scripts/ops/r2.mjs" get latest.json "$WORK/manifest.json" >/dev/null
  fetch() { node "$ROOT/scripts/ops/r2.mjs" get "$1" "$WORK/$(basename "$1")" >/dev/null; }
fi
M="$WORK/manifest.json"
age_h=$(j "$M" "Math.floor((Date.now() - Date.parse(m.at)) / 36e5)")
[ "$age_h" -le "$MAX_AGE" ] || fail "آخر نسخة عمرها ${age_h} ساعة، فوق ${MAX_AGE}"
[ "$(j "$M" "Object.keys(m.rows || {}).length")" -gt 0 ] || fail "البيان بلا عدد صفوف، فلا يُتحقق من الاستعادة"
coverage="$(node --input-type=module -e "import { checkCoverage } from '$ROOT/scripts/ops/backup-check.mjs'; import { readFileSync } from 'node:fs'; const e = process.argv[2] ? process.argv[2].split(',') : undefined; console.log(checkCoverage(JSON.parse(readFileSync(process.argv[1], 'utf8')), e).join('\\n'))" "$M" "${DRILL_EXPECT_SCHEMAS:-}")"
[ -z "$coverage" ] || fail "النسخة ناقصة:
$coverage"
echo "• النسخة $(j "$M" "m.at") (عمرها ${age_h} ساعة، تشفير $(j "$M" "m.encryption"))"

for key in $(j "$M" "m.files.map((f) => f.key).join(' ')"); do
  fetch "$key"
  f="$WORK/$(basename "$key")"
  want=$(j "$M" "m.files.find((f) => f.key === '$key').sha256")
  [ "$(sha "$f")" = "$want" ] || fail "بصمة $key لا تطابق البيان"
  case "$f" in
    *.age)
      # age يطلب عبارة المفتاح الخاص من الطرفية نفسها، فلا يُحوَّل خطؤه إلى ملف
      command -v age >/dev/null || fail "age غير مثبت (brew install age)"
      [ -n "${DRILL_AGE_IDENTITY:-}" ] && [ -f "$DRILL_AGE_IDENTITY" ] || fail "النسخة مشفرة بـ age: اضبط DRILL_AGE_IDENTITY على مسار ملف المفتاح الخاص (RUNBOOK.md §4)"
      age -d -i "$DRILL_AGE_IDENTITY" -o "${f%.age}" "$f" || fail "تعذّر فك تشفير $key بالمفتاح $DRILL_AGE_IDENTITY" ;;
    *)
      if [ -n "${DRILL_PASSPHRASE:-}" ]; then dec=(--pinentry-mode loopback --passphrase "$DRILL_PASSPHRASE"); else dec=(); fi
      # ${dec[@]+...}: مصفوفة فارغة تحت set -u خطأ في bash 3.2 (bash الافتراضي على macOS)، وهي فارغة دائمًا بالمفتاح العام
      gpg --batch --yes --quiet ${dec[@]+"${dec[@]}"} -d -o "${f%.gpg}" "$f" 2>"$WORK/gpg.err" || fail "تعذّر فك تشفير $key: $(cat "$WORK/gpg.err")" ;;
  esac
done
echo "✓ البصمات تطابق البيان، وفُك التشفير بالمفتاح الخاص"

# ── القاعدة المؤقتة ──
if [ -z "${DRILL_DB_URL:-}" ]; then
  CONTAINER="mi-drill-$$"
  docker run -d --rm --name "$CONTAINER" -e POSTGRES_PASSWORD=drill -p 54329:5432 postgres:17 >/dev/null
  DRILL_DB_URL="postgresql://postgres:drill@localhost:54329/postgres"
  for _ in $(seq 1 60); do docker exec "$CONTAINER" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
fi
PSQL=(pgtool psql "$DRILL_DB_URL" -v ON_ERROR_STOP=1 -q -At)
# ما توفره Supabase قبل أي ترحيل: الأدوار التي تشير إليها السياسات والملكيات، ومخطط الامتدادات
"${PSQL[@]}" <<'SQL'
do $$ declare r text; begin
  foreach r in array array['anon','authenticated','service_role','authenticator','supabase_admin','supabase_auth_admin','supabase_storage_admin','dashboard_user'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop;
end $$;
create schema if not exists extensions;
create extension if not exists pgcrypto schema extensions;
create extension if not exists "uuid-ossp" schema extensions;
SQL

dump="$(ls "$WORK"/db-*.dump | head -1)"
pgtool pg_restore -d "$DRILL_DB_URL" --no-owner --no-privileges "$dump" 2>"$WORK/restore.err" || true
# أخطاء متوقعة من كائنات Supabase الخاصة (امتدادات ومخططات خارج النسخة)؛ أي خطأ غيرها يُفشل التمرين
ALLOW='(extension|schema|role|type) "[^"]+" does not exist|must be owner of (extension|schema)|permission denied to create extension|already exists|extension "[^"]+" is not available'
unexpected="$(grep -E '^pg_restore: error:' "$WORK/restore.err" | grep -v -E "$ALLOW" || true)"
[ -z "$unexpected" ] || fail "أخطاء استعادة غير متوقعة:
$unexpected"
echo "✓ الاستعادة بلا خطأ غير متوقع ($(grep -c '^pg_restore: error:' "$WORK/restore.err" || true) خطأ متوقع من كائنات Supabase الخاصة)"

# ── الصفوف ──
for t in $(j "$M" "Object.keys(m.rows).join(' ')"); do
  want=$(j "$M" "m.rows['$t']")
  got=$("${PSQL[@]}" -c "select count(*) from $t")
  [ "$got" = "$want" ] || fail "$t: ${got} صفًا بعد الاستعادة، و${want} لحظة النسخ"
  echo "✓ $t = $got"
done

# ── عينة من الدلو الخاص ──
tarball="$(ls "$WORK"/storage-*.tar.gz 2>/dev/null | head -1 || true)"
if [ -n "$tarball" ]; then
  tar xzf "$tarball" -C "$WORK"
  list="$WORK/storage/.files.tsv"
  [ -f "$list" ] || fail "أرشيف الدلو بلا قائمة ملفات"
  total=$(wc -l < "$list" | tr -d ' ')
  [ "$(find "$WORK/storage" -type f ! -name .files.tsv | wc -l | tr -d ' ')" = "$total" ] || fail "عدد ملفات الدلو لا يطابق قائمته"
  while IFS=$'\t' read -r size path; do
    [ -f "$WORK/storage/$path" ] || fail "ملف مفقود من الدلو: $path"
    [ "$(wc -c < "$WORK/storage/$path" | tr -d ' ')" = "$size" ] || fail "حجم مختلف: $path"
  done < <(node -e "const l=require('fs').readFileSync(process.argv[1],'utf8').split('\n').filter(Boolean); for (let i=l.length-1;i>0;i--){const k=Math.floor(Math.random()*(i+1));[l[i],l[k]]=[l[k],l[i]]} console.log(l.slice(0,5).join('\n'))" "$list")
  echo "✓ الدلو الخاص: ${total} ملفًا، وعينة من 5 تطابق أحجامها"
else
  echo "! لا أرشيف للدلو الخاص في هذه النسخة (SUPABASE_SERVICE_ROLE_KEY غير مضبوط عند النسخ)"
fi
secs=$(( $(date +%s) - T0 ))
echo "✓ تمرين ناجح: RPO ${age_h} ساعة، وزمن الاستعادة ${secs} ثانية"

# ── الشهادة (OPS-02): أرقام وحدها، بلا صف ولا اسم ──
cert="$WORK/drill-cert.json"
node -e "const m=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')); console.log(JSON.stringify({ ok: true, at: new Date().toISOString(), backup_at: m.at, source: process.argv[2], rpo_hours: Number(process.argv[3]), restore_seconds: Number(process.argv[4]), tables: Object.keys(m.rows).length, schemas: String(m.schemas).split(','), encryption: m.encryption, storage_sampled: process.argv[5] === '1' }))" \
  "$M" "$([ -n "$SRC" ] && echo local || echo r2)" "$age_h" "$secs" "$([ -n "$tarball" ] && echo 1 || echo 0)" > "$cert"
cat "$cert"
[ -z "${DRILL_CERT_OUT:-}" ] || cp "$cert" "$DRILL_CERT_OUT"
if [ -z "$SRC" ] && [ "${DRILL_PUBLISH:-1}" != 0 ]; then
  node "$ROOT/scripts/ops/r2.mjs" put "drills/drill-$(date -u +%Y-%m-%dT%H%M%SZ).json" "$cert" application/json >/dev/null
  node "$ROOT/scripts/ops/r2.mjs" put drill-latest.json "$cert" application/json >/dev/null
  echo "✓ الشهادة في R2 (drill-latest.json)، ويقرؤها الفحص الليلي في restore-drill.yml"
fi
