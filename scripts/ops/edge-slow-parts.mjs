// قراءة الأقسام البطيئة في لوحة الخبير من سجلات leaders-api (اعتماد المالك 2026-12-09): أسطر الخادم وحدها
// (slow-part وdeferred-part من preload-deadline.js، وslow من withTiming في index.ts) مجمّعة بالاسم والأرقام،
// بلا رسالة خام ولا أي بيانات مشارك. واجهة السجلات في Supabase تقبل نافذة 24 ساعة على الأكثر، فالمدة الأطول تُقسم.
// الاستعمال: SUPABASE_ACCESS_TOKEN=… PROJECT_REF=… node scripts/ops/edge-slow-parts.mjs [hours]
import { pathToFileURL } from 'node:url';

// السطر slow يحمل بعد الزمن الكلي auth=… run=… (التحقق والفعل نفسه)؛ الأسطر الأقدم بدونهما
export const LINE = /leaders-api (slow-part|deferred-part|slow) ([a-z0-9_.:-]+) >?(\d+)ms(?: auth=(\d+) run=(\d+))?/i;
// واجهة السجلات الموحدة (ClickHouse): جدول logs واحد بعمود source؛ logs.all أزيلت وترد 410
export const SQL = "select timestamp, event_message from logs where source = 'function_logs' and match(event_message, 'leaders-api (slow-part|deferred-part|slow) ') order by timestamp desc limit 1000";
export const MAX_HOURS = 168;

/** يحوّل سطرًا إلى {kind, name, ms} أو null لما لا يطابق */
export function parseLine(msg) {
  const m = LINE.exec(String(msg || ''));
  if (!m) return null;
  const r = { kind: m[1].toLowerCase(), name: m[2], ms: Number(m[3]) };
  return m[4] != null ? { ...r, auth: Number(m[4]), run: Number(m[5]) } : r;
}

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];

/** يجمع الأسطر بالنوع والاسم: العدد والوسيط و٩٥٪ والأقصى، مرتبة بالأقصى ثم العدد */
export function aggregate(messages) {
  const by = new Map();
  for (const msg of messages) {
    const r = parseLine(msg);
    if (!r) continue;
    const k = `${r.kind} ${r.name}`;
    if (!by.has(k)) by.set(k, { kind: r.kind, name: r.name, ms: [], auth: [] });
    by.get(k).ms.push(r.ms);
    if (r.auth != null) by.get(k).auth.push(r.auth);
  }
  return [...by.values()].map(({ kind, name, ms, auth }) => {
    const s = [...ms].sort((a, b) => a - b);
    const a = [...auth].sort((x, y) => x - y);
    return { kind, name, count: s.length, p50: pct(s, 50), p95: pct(s, 95), max: s[s.length - 1], auth50: a.length ? pct(a, 50) : null };
  }).sort((a, b) => b.p95 - a.p95 || b.count - a.count);
}

export function toMarkdown(rows, hours) {
  const head = `### الأقسام البطيئة في leaders-api (آخر ${hours} ساعة)\n\n`;
  if (!rows.length) return `${head}لا أسطر بطء في هذه المدة.\n`;
  const t = ['| النوع | القسم أو الفعل | العدد | الوسيط ms | ٩٥٪ ms | الأقصى ms | وسيط التحقق ms |', '|---|---|---:|---:|---:|---:|---:|',
    ...rows.map((r) => `| ${r.kind} | ${r.name} | ${r.count} | ${r.p50} | ${r.p95} | ${r.max} | ${r.auth50 ?? '-'} |`)];
  return `${head}${t.join('\n')}\n\n(deferred-part: تجاوز مهلة اللوحة المجمّعة فأُرجئ؛ الرقم هو المهلة لا زمنه الكامل)\n`;
}

/** نوافذ متتالية بحد 24 ساعة تغطي [now-hours, now] */
export function windows(hours, now) {
  const out = [];
  for (let end = now; end > now - hours * 3_600_000; end -= 24 * 3_600_000) {
    out.push([new Date(Math.max(end - 24 * 3_600_000, now - hours * 3_600_000)).toISOString(), new Date(end).toISOString()]);
  }
  return out;
}

export async function fetchMessages({ token, ref, hours, now = Date.now(), fetchImpl = fetch }) {
  const all = [];
  for (const [start, end] of windows(hours, now)) {
    const u = new URL(`https://api.supabase.com/v1/projects/${ref}/analytics/endpoints/logs`);
    u.searchParams.set('sql', SQL);
    u.searchParams.set('iso_timestamp_start', start);
    u.searchParams.set('iso_timestamp_end', end);
    const res = await fetchImpl(u, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`logs ${res.status}`);
    const j = await res.json();
    if (j.error) throw new Error(`logs error ${typeof j.error === 'string' ? j.error : JSON.stringify(j.error).slice(0, 200)}`);
    for (const row of j.result || []) all.push(row.event_message);
  }
  return all;
}

async function main() {
  const token = process.env.SUPABASE_ACCESS_TOKEN, ref = process.env.PROJECT_REF;
  if (!token || !ref) throw new Error('SUPABASE_ACCESS_TOKEN وPROJECT_REF مطلوبان');
  const hours = Number(process.argv[2] || 24);
  if (!Number.isInteger(hours) || hours < 1 || hours > MAX_HOURS) throw new Error(`المدة ساعات صحيحة من 1 إلى ${MAX_HOURS}`);
  process.stdout.write(toMarkdown(aggregate(await fetchMessages({ token, ref, hours })), hours));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e.message); process.exit(1); });
