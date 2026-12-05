#!/usr/bin/env bash
# النسخ الاحتياطي خارج GitHub بأمر واحد (D09): يشغله backup.yml ليليًا، ويشغله المالك من جهازه أثناء حجب Actions.
#   SUPABASE_DB_URL=... BACKUP_PUBLIC_KEY=age1... R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... \
#   R2_SECRET_ACCESS_KEY=... R2_BUCKET=mi-backups scripts/ops/backup.sh
# يفرّغ مخططات leaders وpublic وauth وsspdf (ومعها دلو leaders-private إن وُجد SUPABASE_SERVICE_ROLE_KEY)،
# ويشفّر عند المصدر بالمفتاح العام (لمستلم أو أكثر) فلا يحمل المشغّل ما يفك التشفير، ويرفع إلى R2 مع بيان بالبصمات
# وعدد الصفوف يقارنه تمرين الاستعادة. المفتاح الخاص عند المالك في مكانين خارج GitHub وCloudflare.
# خيارات البيئة: BACKUP_SCHEMAS (افتراضيًا leaders,public,auth,sspdf؛ sspdf منذ OPS-N02 لأن SSPDF عاد إلى الخدمة 2026-11-29)، وBACKUP_EXCLUDE_DATA (جداول بلا صفوف، افتراضيًا
# leaders.guidance_messages)، وBACKUP_PREFIX (daily، أو archive لتفريغ مرة واحدة
# مثل مخطط sspdf في D13)، وBACKUP_OUT (مجلد تبقى فيه النسخ المشفرة، افتراضيًا مجلد مؤقت يُحذف).
# وBACKUP_TABLES (جداول مؤهلة بمخططها مفصولة بفاصلة) مع BACKUP_LABEL: نسخة الجداول التي يمسها ترحيل قبل تطبيقه
# (migrate.yml، البادئة premigration). الجدول غير الموجود بعد يُرشَّح، وإن لم يبق جدول فلا نسخة ولا رفع.
# بلا مفتاح عام وبـ BACKUP_PASSPHRASE وحده يعمل بالتشفير المتماثل القديم مع تحذير، حتى يضبط المالك المفتاح.
# المتطلبات: bash وage (أو gpg) وnode 20، وpg_dump من إصدار الخادم (BACKUP_PG_MAJOR، افتراضيًا 17) أو docker.
set -euo pipefail

: "${SUPABASE_DB_URL:?SUPABASE_DB_URL مطلوب (Session pooler)}"
SCHEMAS="${BACKUP_SCHEMAS:-leaders,public,auth,sspdf}"
PREFIX="${BACKUP_PREFIX:-daily}"
# اسم كل كائن فريد بلحظة تشغيله: daily/ تحت قفل احتفاظ يمنع الكتابة فوق كائن قائم (409 ObjectLockedByBucketPolicy)،
# فكان الاسم باليوم وحده يُفشل كل تشغيل ثانٍ في اليوم (ops-2: نسخة ما قبل الترحيل، أو إعادة تشغيل فاشل). latest.json يدل على الأحدث
STAMP="$(date -u +%Y-%m-%dT%H%M%SZ)"
DAY="${STAMP%%T*}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${BACKUP_OUT:-}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
[ -n "$OUT" ] || OUT="$WORK/out"
mkdir -p "$OUT"
TAG="$(echo "$SCHEMAS" | tr ',' '-')"
TABLES="${BACKUP_TABLES:-}"
if [ -n "$TABLES" ]; then
  printf '%s' "$TABLES" | grep -Eq '^[a-z0-9_]+\.[a-z0-9_]+(,[a-z0-9_]+\.[a-z0-9_]+)*$' || { echo "BACKUP_TABLES ليست أسماء جداول مؤهلة (مخطط.جدول مفصولة بفاصلة): $TABLES" >&2; exit 1; }
  TAG=tables
fi
# الوسم يُطبَّق كلما ضُبط، ولو فُرّغ المخططان كاملين (هدف غير معروف في migrate.yml): نسخة ما قبل الترحيل اسمها db-premig-* دائمًا
if [ -n "${BACKUP_LABEL:-}" ]; then
  TAG="$BACKUP_LABEL"
  printf '%s' "$TAG" | grep -Eq '^[a-z0-9_-]+$' || { echo "BACKUP_LABEL غير صالح: $TAG" >&2; exit 1; }
fi

pgtool() {   # pg_dump/psql من الإصدار 17 محليًا، وإلا من docker
  local tool="$1"; shift
  if command -v "$tool" >/dev/null && [ "$("$tool" --version | grep -oE '[0-9]+' | head -1)" -ge "${BACKUP_PG_MAJOR:-17}" ]; then "$tool" "$@"
  else docker run --rm -i -e PGCONNECT_TIMEOUT=30 postgres:17 "$tool" "$@"; fi
}

# المستلمون بأداة من اثنتين (RUNBOOK.md §4)، وكلاهما مستلم أو أكثر: مفتاح المالك، ومفتاح احتياطي اختياري عند شخص
# ثانٍ أو مختوم، فلا يضيع كل شيء بضياع مفتاح واحد. والبصمات أو المفاتيح العامة في البيان (recipients).
# * age (المعتمد): سطر لكل مستلم يبدأ بـ age1، والأسطر الفارغة وما يبدأ بـ # تُهمل. age يشفّر لكل سطر أصلًا، ولا مفاتيح
#   فرعية ولا حلقات مفاتيح ولا تصدير، فلا يسقط مستلم بصمت. السطر يُفحص بصيغته وبـ age نفسه قبل التفريغ.
# * GnuPG (مقبول): gpg بـ --recipient-file يشفّر لأول مفتاح في الملف وحده بصمت (جُرّب على gpg 2.4)، سواء كان الملف كتلتين
#   أو كتلة فيها مفتاحان، فتُفصل الكتل، ويُشترط في كل كتلة مفتاح واحد بالضبط (التصدير بالبصمة)، ويُمرَّر كلٌّ بـ --recipient-file.
#   الملف نصي مدرّع وحده. كتلة لا تُقرأ، أو فيها أكثر من مفتاح، أو مفتاح مكرر، أو بلا قدرة تشفير، يُفشل النسخ قبل التفريغ.
RCPT=()
TOOL=""
RECIPIENTS="[]"
src=""
if [ -n "${BACKUP_PUBLIC_KEY_FILE:-}" ] || [ -n "${BACKUP_PUBLIC_KEY:-}" ]; then
  src="${BACKUP_PUBLIC_KEY_FILE:-$WORK/public.asc}"
  [ -n "${BACKUP_PUBLIC_KEY_FILE:-}" ] || printf '%s\n' "$BACKUP_PUBLIC_KEY" > "$src"
fi
if [ -n "${src:-}" ] && ! grep -q -- '-----BEGIN PGP PUBLIC KEY BLOCK-----' "$src"; then
  TOOL=age
  command -v age >/dev/null || { echo "age غير مثبت (apt-get install age، أو brew install age)" >&2; exit 1; }
  : > "$WORK/recipients.txt"
  rcp=""
  while IFS= read -r line || [ -n "$line" ]; do
    line="$(printf '%s' "$line" | tr -d '\r' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
    line="${line#Public key: }"
    case "$line" in ''|'#'*) continue ;; esac
    printf '%s' "$line" | grep -Eq '^age1[02-9ac-hj-np-z]{58}$' || { echo "سطر في BACKUP_PUBLIC_KEY ليس مفتاح age عامًا (age1 ثم 58 حرفًا): $(printf '%s' "$line" | cut -c1-24)" >&2; exit 1; }
    case ",$rcp," in *"\"$line\""*) echo "المفتاح $line مكرر في BACKUP_PUBLIC_KEY" >&2; exit 1 ;; esac
    printf '%s\n' "$line" >> "$WORK/recipients.txt"
    rcp="$rcp${rcp:+,}\"$line\""
  done < "$src"
  [ -n "$rcp" ] || { echo "BACKUP_PUBLIC_KEY بلا مفتاح: الصق سطر age1 أو كتلة GnuPG" >&2; exit 1; }
  age -R "$WORK/recipients.txt" -o /dev/null < /dev/null 2>"$WORK/age-keys.err" || { echo "age يرفض مفاتيح BACKUP_PUBLIC_KEY: $(head -c 300 "$WORK/age-keys.err")" >&2; exit 1; }
  RCPT=(-R "$WORK/recipients.txt")
  RECIPIENTS="[$rcp]"
elif [ -n "${src:-}" ]; then
  TOOL=gpg
  command -v gpg >/dev/null || { echo "gpg غير مثبت" >&2; exit 1; }
  mkdir -p "$WORK/keys"
  awk -v d="$WORK/keys" '/-----BEGIN PGP PUBLIC KEY BLOCK-----/ { n++; f = sprintf("%s/k%02d.asc", d, n) } n { print > f }' "$src"
  fprs=""
  for k in "$WORK"/keys/k*.asc; do
    [ -f "$k" ] || continue
    name="$(basename "$k")"
    info="$(gpg --batch --with-colons --show-keys "$k" 2>"$WORK/gpg-keys.err" || true)"
    fpr="$(printf '%s\n' "$info" | awk -F: '$1 == "fpr" { print $10; exit }')"
    caps="$(printf '%s\n' "$info" | awk -F: '$1 == "pub" { print $12; exit }')"
    npub="$(printf '%s\n' "$info" | grep -c '^pub:' || true)"
    [ -n "$fpr" ] || { echo "كتلة في BACKUP_PUBLIC_KEY لا تُقرأ مفتاحًا عامًا ($name): الصق ناتج gpg --armor --export <البصمة> كاملًا. gpg: $(head -c 300 "$WORK/gpg-keys.err")" >&2; exit 1; }
    [ "$npub" = 1 ] || { echo "الكتلة $name فيها $npub مفاتيح، وgpg يشفّر لأولها وحده: صدّر كل مفتاح وحده (gpg --armor --export <البصمة>)" >&2; exit 1; }
    case "$caps" in *E*) ;; *) echo "المفتاح $fpr بلا مفتاح فرعي صالح للتشفير (منتهٍ أو مبطَل أو للتوقيع وحده)" >&2; exit 1 ;; esac
    case ",$fprs," in *"\"$fpr\""*) echo "المفتاح $fpr مكرر في BACKUP_PUBLIC_KEY" >&2; exit 1 ;; esac
    RCPT+=(--recipient-file "$k")
    fprs="$fprs${fprs:+,}\"$fpr\""
  done
  [ "${#RCPT[@]}" -gt 0 ] || { echo "BACKUP_PUBLIC_KEY بلا كتلة BEGIN PGP PUBLIC KEY BLOCK" >&2; exit 1; }
  RECIPIENTS="[$fprs]"
fi

encrypt() {   # $1 الملف الصريح ← $1.age أو $1.gpg (EXT)
  if [ "$TOOL" = age ]; then
    age "${RCPT[@]}" -o "$1.age" "$1"
    MODE=public-key; EXT=age
  elif [ "$TOOL" = gpg ]; then
    gpg --batch --yes --quiet --trust-model always "${RCPT[@]}" --encrypt -o "$1.gpg" "$1"
    MODE=public-key; EXT=gpg
  elif [ -n "${BACKUP_PASSPHRASE:-}" ]; then
    echo "::warning::لا مفتاح عام (BACKUP_PUBLIC_KEY)، فالتشفير متماثل بعبارة مرور تحملها بيئة التشغيل. اضبط المفتاح العام (D09)." >&2
    gpg --batch --yes --quiet --pinentry-mode loopback --passphrase "$BACKUP_PASSPHRASE" --symmetric --cipher-algo AES256 -o "$1.gpg" "$1"
    MODE=symmetric; EXT=gpg; TOOL=gpg
  else
    echo "لا مفتاح عام ولا عبارة مرور: لا تُحفظ نسخة غير مشفرة" >&2; exit 1
  fi
  rm -f "$1"
}

sha() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
bytes() { wc -c < "$1" | tr -d ' '; }

# ── القاعدة ──
dump="$OUT/db-$TAG-$STAMP.dump"
args=(--no-owner --no-privileges -Fc)
if [ -n "$TABLES" ]; then
  # ما يوجد منها الآن وحده: جدول ينشئه الترحيل لم يوجد بعد، وpg_dump يفشل إن لم يطابق أي نمط جدولًا
  list="'$(printf '%s' "$TABLES" | sed "s/,/','/g")'"
  present="$(pgtool psql "$SUPABASE_DB_URL" -At -v ON_ERROR_STOP=1 -c "select string_agg(t, ',' order by t) from unnest(array[$list]) t where to_regclass(t) is not null")"
  if [ -z "$present" ]; then echo "لا جدول قائم من ($TABLES): لا نسخة قبل الترحيل."; exit 0; fi
  echo "الجداول المنسوخة: $present"
  for t in ${present//,/ }; do args+=("--table=$t"); done
  SCHEMAS="tables:$present"   # في البيان: ما نُسخ فعلًا، لا المخططات الافتراضية
else
  for s in ${SCHEMAS//,/ }; do args+=("--schema=$s"); done
fi
# جداول تُنسخ بنيتها بلا صفوفها (قرار المالك 2026-11-17): محادثات «التوجيه والإرشاد» مدة حفظها 90 يومًا، والنسخة الشهرية
# مقفلة 365 يومًا، فنسخ صفوفها يطيل بقاءها خلافًا لما يُقال للمشارك. ليست بيانًا يلزم استرجاعه، والاستعادة تعيد الجدول فارغًا.
EXCLUDE_DATA="${BACKUP_EXCLUDE_DATA:-leaders.guidance_messages}"
for t in ${EXCLUDE_DATA//,/ }; do args+=("--exclude-table-data=$t"); done
pgtool pg_dump "$SUPABASE_DB_URL" "${args[@]}" > "$dump"
test -s "$dump"

# عدد الصفوف لحظة النسخ، فيقارنه التمرين بعد الاستعادة
ROWS="{}"
if [ "$PREFIX" = daily ]; then
  ROWS="$(pgtool psql "$SUPABASE_DB_URL" -At -v ON_ERROR_STOP=1 -c "select json_build_object(
    'leaders.participants', (select count(*) from leaders.participants),
    'leaders.placements', (select count(*) from leaders.placements),
    'leaders.certificates', (select count(*) from leaders.certificates),
    'leaders.audit_log', (select count(*) from leaders.audit_log),
    'public.contact_requests', (select count(*) from public.contact_requests),
    'auth.users', (select count(*) from auth.users))")"
  # sspdf (OPS-N02): تعريفه ليس في الترحيلات فجداوله تُعدّ كلها من الفهرس لا من قائمة مكتوبة، فيتحقق التمرين من كل جدول فيه
  case ",$SCHEMAS," in *,sspdf,*)
    SSPDF_ROWS="$(pgtool psql "$SUPABASE_DB_URL" -At -v ON_ERROR_STOP=1 -c "select coalesce(json_object_agg(n.nspname || '.' || c.relname,
        (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text::bigint
        order by c.relname), '{}'::json)
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'sspdf' and c.relkind in ('r', 'p')")"
    ROWS="$(node -e "console.log(JSON.stringify({ ...JSON.parse(process.argv[1]), ...JSON.parse(process.argv[2] || '{}') }))" "$ROWS" "$SSPDF_ROWS")" ;;
  esac
fi
encrypt "$dump"
files=("$dump.$EXT")

# ── الملفات الخاصة (السير الذاتية والأدلة) ──
if [ "$PREFIX" = daily ] && [ -n "${SUPABASE_SERVICE_ROLE_KEY:-}" ]; then
  ( cd "$WORK" && SUPABASE_URL="${SUPABASE_URL:-https://eormhcupwgwpllhrfxxg.supabase.co}" node "$ROOT/scripts/db/backup-storage.mjs" storage leaders-private )
  ( cd "$WORK/storage" && find . -type f -print0 | sort -z | xargs -0 -I{} sh -c 'printf "%s\t%s\n" "$(wc -c < "{}" | tr -d " ")" "{}"' ) > "$WORK/storage-files.tsv"
  cp "$WORK/storage-files.tsv" "$WORK/storage/.files.tsv"
  tar czf "$OUT/storage-$STAMP.tar.gz" -C "$WORK" storage
  encrypt "$OUT/storage-$STAMP.tar.gz"
  files+=("$OUT/storage-$STAMP.tar.gz.$EXT")
elif [ "$PREFIX" = daily ]; then
  echo "::warning::SUPABASE_SERVICE_ROLE_KEY غير مضبوط: دلو leaders-private (السير الذاتية والأدلة) لم يُنسخ." >&2
fi

# ── البيان ──
manifest="$OUT/manifest-$TAG-$STAMP.json"
{
  printf '{"at":"%s","day":"%s","prefix":"%s","schemas":"%s","encryption":"%s","tool":"%s","recipients":%s,"rows":%s,"files":[' "$(date -u +%FT%TZ)" "$DAY" "$PREFIX" "$SCHEMAS" "$MODE" "$TOOL" "$RECIPIENTS" "$ROWS"
  sep=""
  for f in "${files[@]}"; do printf '%s{"key":"%s/%s","sha256":"%s","bytes":%s}' "$sep" "$PREFIX" "$(basename "$f")" "$(sha "$f")" "$(bytes "$f")"; sep=","; done
  printf ']}\n'
} > "$manifest"
node -e "JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8'))" "$manifest"

# ── الرفع ──
if [ -n "${R2_BUCKET:-}" ]; then
  for f in "${files[@]}" "$manifest"; do node "$ROOT/scripts/ops/r2.mjs" put "$PREFIX/$(basename "$f")" "$f"; done
  if [ "$PREFIX" = daily ]; then
    # الشهرية في أول كل شهر بقفل أطول، وlatest.json خارج القفل يقرؤه مراقب الحداثة
    if [ "$(date -u +%d)" = 01 ]; then for f in "${files[@]}" "$manifest"; do node "$ROOT/scripts/ops/r2.mjs" put "monthly/$(basename "$f")" "$f"; done; fi
    node "$ROOT/scripts/ops/r2.mjs" put latest.json "$manifest" application/json
  fi
else
  echo "::warning::R2 غير مضبوط (R2_ACCOUNT_ID وR2_ACCESS_KEY_ID وR2_SECRET_ACCESS_KEY وR2_BUCKET): النسخة لم تخرج من بيئة التشغيل." >&2
fi
echo "BACKUP_DIR=$OUT"
cat "$manifest"
