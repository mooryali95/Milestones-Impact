// ════════════════════════════════════════════════════════════════
// حالة النظام وزيارات الموقع (للإدارة)
// ════════════════════════════════════════════════════════════════
// ما طُبّق من الترحيلات في سجل leaders.schema_migrations (تُطبَّق بسير migrate.yml)، فيظهر في اللوحة
// ما لم يُطبَّق بعد مقارنًا بمجلد الترحيلات، ومعه الأسرار الناقصة واستهلاك البريد اليوم.
import { all, audit, CONFIG, db, Fail, healthMail, MAIL_GALLERY, mailUsage, publicDb, QUEUE_ALERT_HOURS, QUEUE_MAX_ATTEMPTS, raiseAlert, readLost, sendMail } from './core.ts';
import { requireSuper, requireWrite } from './admin.ts';
import type { Admin } from './admin.ts';
import { duplicateCount } from './duplicates.ts';
import { counted } from './counting.ts';
import { compositeReliability, DEFAULT_MODEL, itemAnalysis, journeyApproved, TIERS, weeklySeries } from './logic.js';
import { fairnessReport, measurementEvidence } from './evidence.js';
import { PARTICIPANT_STATUS, riyadhDay } from './labels.js';
import { MIGRATION_GATES, MIGRATIONS } from './migrations.js';
import { ALERT_CHANNEL_KEY, alertChannelOk, launchReadiness, pendingMigrations, setupReadiness } from './readiness.js';
import { certKeys } from './certificates.ts';
import { RETENTION_DAYS as MAIL_RETENTION_DAYS } from '../_shared/mail-budget.js';
import { codeStreak, OPS } from './ops-health.js';
import { TEST_MAIL_TYPE } from './mail-catalog.js';
import { route, slackStateOf } from '../_shared/notify-routing.js';
import { notifySettings } from '../_shared/notify-settings.ts';
import { slackConfigured, slackDeliver } from '../_shared/slack.ts';
import { SITES } from '../_shared/sites.js';
import { shapeReport, visitFilters } from './visit-report.js';
import { IDEM_TTL_HOURS } from './idempotency.ts';
import { CLIENT_EVENTS_RETENTION_DAYS } from './client-events.ts';
import { sessionCols } from './workshop-optional.ts';
import { alertHistory, HISTORY_DAYS, HISTORY_LIMIT, hourlyState, PLATFORM_CRON_JOB, platformChecks, platformLevel } from './platform-health.js';
import { MODEL_DIGEST_ACTION } from './model-digest.ts';
import { DIGEST_ACTION } from './digest.ts';
import { codeState } from './sponsor-codes.js';
import { FOLLOW_KEEP_DAYS, shiftDay } from './followups.js';
import { unitAr, countAr } from './count-ar.js';

// ── تنظيف دوري (مع التذكير الأسبوعي) ──
// بيانات تشغيلية بعناوين IP ومعرّفات أجهزة لا حاجة لها بعد 90 يومًا: رموز الدخول، الجلسات
// المنتهية أو الملغاة، سجلات التحقق العام من الشهادات، وعناوين مشاهدات الكتاب (يبقى عدّها).
const RETENTION_DAYS = 90;
export async function purge() {
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 864e5).toISOString();
  const out: Record<string, number | string> = {};
  const run = async (key: string, q: any, col = 'id') => {
    const { data, error } = await q.select(col);
    out[key] = error ? `error: ${error.message}` : (data || []).length;
  };
  for (const t of ['email_challenges', 'coordinator_challenges', 'expert_challenges', 'webauthn_challenges']) await run(t, db.from(t).delete().lt('created_at', cutoff));
  for (const t of ['auth_sessions', 'coordinator_sessions', 'expert_sessions']) await run(t, db.from(t).delete().lt('expires_at', cutoff));
  await run('certificate_checks', db.from('certificate_checks').delete().lt('created_at', cutoff));
  // سجل التحقق العام من وثائق المبادرة (doc.verify). قبل الترحيل 20261129100000 يُسجَّل الخطأ ولا يقف التنظيف
  await run('document_checks', db.from('document_checks').delete().lt('created_at', cutoff));
  // سجل اطلاع صفحة القائد (public-profile.ts): بصمة العنوان للحد من الطلبات وحده، فيُحذف بعد يوم لا بعد 90
  await run('public_profile_checks', db.from('public_profile_checks').delete().lt('created_at', new Date(Date.now() - 864e5).toISOString()));
  // عنوان طلب الانضمام للخبراء (expert.apply): لحد الطلبات في الساعة وحده، فيُصفَّر بعد يوم كبصمة صفحة القائد ويبقى الطلب.
  // journey-guard: تصفير عمود العنوان لكل صف قديم، لا ترشيح ولا عرض لخبير
  await run('experts_applied_ip', db.from('experts').update({ applied_ip: null }).lt('created_at', new Date(Date.now() - 864e5).toISOString()).not('applied_ip', 'is', null));
  await run('handbook_views', db.from('handbook_views').update({ ip: null, user_agent: null }).lt('viewed_at', cutoff).not('ip', 'is', null));
  // عنوان الشبكة ونوع المتصفح مع الحضور (W1، افتراض أ8 في تصور الحضور): يُصفّران بعد المدة نفسها ويبقى الحضور. الجدول بلا id
  await run('workshop_attendance', db.from('workshop_attendance').update({ ip: null, user_agent: null }).lt('checked_in_at', cutoff).or('ip.not.is.null,user_agent.not.is.null'), 'session_id');
  // إيصالات المسح: عمرها 15 دقيقة، فتُحذف بعد انتهائها بيوم. قبل الترحيل 20261118110000 يُسجَّل الخطأ ولا يقف التنظيف
  await run('workshop_scan_receipts', db.from('workshop_scan_receipts').delete().lt('expires_at', new Date(Date.now() - 864e5).toISOString()));
  // مفاتيح منع التكرار (ش9): تُعاد النتيجة 24 ساعة ثم يُحذف الصف. قبل الترحيل 20261118140000 يُسجَّل الخطأ ولا يقف التنظيف
  await run('idempotency_keys', db.from('idempotency_keys').delete().lt('created_at', new Date(Date.now() - IDEM_TTL_HOURS * 36e5).toISOString()), 'key');
  // أحداث الإخفاق من جهة العميل (المرحلة 4): 30 يومًا. قبل الترحيل 20261118150000 يُسجَّل الخطأ ولا يقف التنظيف
  await run('client_events', db.from('client_events').delete().lt('created_at', new Date(Date.now() - CLIENT_EVENTS_RETENTION_DAYS * 864e5).toISOString()));
  // سجل الإرسال 180 يومًا (D15، نسب استجابة المقيّمين عبر الدفعة)، والطابور بعد إرساله أو تركه 30 يومًا
  await run('mail_events', db.from('mail_events').delete().lt('created_at', new Date(Date.now() - MAIL_RETENTION_DAYS * 864e5).toISOString()));
  // سجل «أرسل تنبيهًا» بمدة سجل الإرسال نفسها، ومستلموه معه. قبل الترحيل 20261224100000 يُسجَّل الخطأ ولا يقف التنظيف
  await run('admin_broadcasts', db.from('admin_broadcasts').delete().lt('created_at', new Date(Date.now() - MAIL_RETENTION_DAYS * 864e5).toISOString()));
  // «موعد متابعة» نُسي: يُحذف بعد 30 يومًا من موعده. قبل الترحيل 20270101100000 يُسجَّل الخطأ ولا يقف التنظيف
  await run('participant_followups', db.from('participant_followups').delete().lt('due_on', shiftDay(riyadhDay(), -FOLLOW_KEEP_DAYS)));
  const monthAgo = new Date(Date.now() - 30 * 864e5).toISOString();
  await run('mail_queue', db.from('mail_queue').delete().or(`sent_at.lt.${monthAgo},gave_up_at.lt.${monthAgo}`));
  return out;
}

// مسبار خارجي: طلب حقيقي يمر بالقاعدة، للمراقبة ولفحص ما بعد النشر
// (فحص OPTIONS وحده كان ينجح والدالة معطلة)
export async function ping() {
  const t0 = Date.now();
  const { error } = await db.from('programs').select('id', { head: true, count: 'exact' }).limit(1);
  if (error) throw new Fail('القاعدة لا تجيب', 503, 'db_down');
  const db_ms = Date.now() - t0;
  // hourly: هل اكتمل تشغيل ساعي حديث. يقرؤه المراقب الخارجي كل 5 دقائق (workers/backup-monitor) والمسبار، فتوقف المهمة يُعرف
  // من خارجها. كلمة واحدة بلا وقت ولا تفصيل، فالفعل مفتوح
  return { success: true, db_ms, hourly: hourlyState(await lastHourly()), mail: !!CONFIG.resendKey, at: new Date().toISOString() };
}
// وقت آخر تشغيل ساعي اكتمل، أو null إن لم يُقرأ أو لم يُسجَّل (قبل ترحيل cron_runs)
async function lastHourly(): Promise<string | null> {
  try {
    const { data, error } = await db.from('cron_runs').select('finished_at').eq('job', 'hourly').not('finished_at', 'is', null).order('finished_at', { ascending: false }).limit(1);
    return error ? null : (data as any)?.[0]?.finished_at ?? null;
  } catch { return null; }
}

// ما لم يُطبَّق من الترحيلات: من سجل leaders.schema_migrations مقارنًا بقائمة المجلد (migrations.js المولَّد)، بوسم بوابة
// النشر (readiness.js، كما تقرؤه بوابات المراحل): الحاجب والمتسامح يُطبَّقان، والمؤجل بقرار لا يُطلب تطبيقه.
// تعذّر قراءة السجل لا يُقرأ «لا شيء ناقص»: ledger false، وتعرضه النظرة العامة وتقرير الأسبوع
async function missingMigrations() {
  const { data, error } = await db.from('schema_migrations').select('name');
  if (error) { console.error('schema_migrations:', error.message); return { ledger: false, pending: [] as { name: string; gate: string; note: string }[] }; }
  return { ledger: true, pending: pendingMigrations(MIGRATIONS, (data || []).map((r: any) => r.name), MIGRATION_GATES) };
}

export async function health() {
  const mig = await missingMigrations();
  const mail = await mailUsage();   // الرقم نفسه الذي يحكم به حارس البريد
  const secrets = {
    RESEND_API_KEY: !!CONFIG.resendKey,
    LEADERS_TOKEN_PEPPER: !!CONFIG.pepper,
    LEADERS_CRON_SECRET: !!CONFIG.cronSecret,
    LEADERS_ALERT_EMAIL: !!CONFIG.alertEmail,
    LEADERS_TURNSTILE_SECRET: !!CONFIG.turnstileSecret && !!CONFIG.turnstileSite,
    // D05: بلا مفتاح التوقيع المستقل لا تصدر شهادة
    LEADERS_CERT_SIGNING_KEY: certKeys().key.length >= 32,
    // قناة التنبيه الفوري: سلاك أو الرابط، أيهما يكفي؛ بوابة المراحل تشترطها مع مفتاح التوقيع (missingRequiredSecrets في readiness.js)
    [ALERT_CHANNEL_KEY]: alertChannelOk((k) => !!Deno.env.get(k)),
  };
  return {
    success: true,
    readiness: await readiness().catch(() => []),
    // missing_migrations: ما يُطبَّق (الحاجب والمتسامح) كما تقرؤه لوحة قبل هذا الحقل؛ pending_migrations: الكل بوسمه
    missing_migrations: mig.pending.filter((m) => m.gate !== 'deferred').map((m) => m.name), pending_migrations: mig.pending, migrations_ledger: mig.ledger,
    missing_secrets: Object.entries(secrets).filter(([, ok]) => !ok).map(([k]) => k),
    mail: { today: mail, cap: CONFIG.mailDailyCap },
    // حسابات «قد يكون مكررًا» (duplicates.ts): العدد وحده، والرابط إلى عرضها في المشاركين
    suspected_duplicates: await duplicateCount().catch(() => null),
  };
}

// «صحة المنصة» (بطاقة النظرة العامة): خمسة فحوص للقراءة وحدها، كل قراءة مستقلة وتعذّرها «غير معروف» لا «سليم»
// (platform-health.js يحكم ويكتب العلاج). لا قيمة سر في الرد: بريد التنبيه مضبوط أم لا فقط
export async function platformHealth(now = Date.now()) {
  const missingFn = (e: any) => !!e && ['PGRST202', '42883'].includes(String(e.code));
  const [mig, cron, digest, ran, sponsors, history, finished, lost] = await Promise.all([
    missingMigrations().then((m) => ({ ledger: m.ledger, missing: m.pending.filter((x) => x.gate !== 'deferred').map((x) => x.name) }), () => null),
    db.rpc('cron_job_status', { p_name: PLATFORM_CRON_JOB }).then((r: any) => {
      if (r.error) { if (!missingFn(r.error)) console.error('cron_job_status:', r.error.message); return { readable: false }; }
      const x = Array.isArray(r.data) ? r.data[0] : r.data;
      return x ? { readable: true, exists: !!x.job_exists, active: !!x.job_active, last_status: x.last_status ?? null, last_run: x.last_run ?? null } : { readable: false };
    }, () => ({ readable: false })),
    db.from('audit_log').select('created_at').eq('action', MODEL_DIGEST_ACTION).order('created_at', { ascending: false }).limit(1)
      .then((r: any) => (r.error ? { readable: false } : { readable: true, last: r.data?.[0]?.created_at ?? null }), () => ({ readable: false })),
    // أثر تكتبه الدالة نفسها في آخر تشغيلها الساعي (الملخص اليومي وملخص النماذج، مرة في اليوم): دليل أنها أتمّته،
    // لا أن الطلب وُضع فقط كما يقول cron.job_run_details (platform-health.js CRON_PROOF_HOURS)
    db.from('audit_log').select('created_at').in('action', [MODEL_DIGEST_ACTION, DIGEST_ACTION]).order('created_at', { ascending: false }).limit(1)
      .then((r: any) => (r.error ? { readable: false } : { readable: true, last: r.data?.[0]?.created_at ?? null }), () => ({ readable: false })),
    sponsorGaps(now),
    // أيام كل خدمة في الشهر الأخير من سجل التنبيهات، وتعذّر قراءته لا يوقف الفحوص (null: لا يُقال «بلا تنبيه» عما لم يُقرأ)
    db.from('audit_log').select('entity_id, created_at').eq('action', 'system.alert').gte('created_at', new Date(now - HISTORY_DAYS * 864e5).toISOString()).order('created_at', { ascending: false }).limit(HISTORY_LIMIT)
      .then((r: any) => (r.error ? null : alertHistory(r.data || [], now, (r.data || []).length >= HISTORY_LIMIT)), () => null),
    lastHourly(),
    // تنبيهات لم تصل أي قناة ولم تُعَد بعد (core.ts missedAlerts). null: لم يُقرأ
    readLost(now).then((r) => r?.list ?? null, () => null),
  ]);
  const checks = platformChecks({ migrations: mig, alertEmail: !!CONFIG.alertEmail, cron, digest, ran, sponsors, finished }, now);
  return { success: true, level: platformLevel(checks), checks, history, undelivered: lost };
}
// الجهات النشطة بلا رمز رعاية فعّال الآن (codeState، كما يحكم الاستهلاك)
async function sponsorGaps(now: number) {
  const [orgs, codes] = await Promise.all([
    db.from('organizations').select('id, name, status').eq('status', 'active'),
    db.from('sponsor_codes').select('organization_id, active, expires_at, max_uses, used'),
  ]);
  if (orgs.error || codes.error) return { readable: false, without: [] };
  const live = new Set((codes.data || []).filter((c: any) => codeState(c, now) === 'active').map((c: any) => c.organization_id));
  return { readable: true, without: (orgs.data || []).filter((o: any) => !live.has(o.id)).map((o: any) => ({ id: o.id, name: o.name })) };
}

// جاهزية الإطلاق: إعدادات اللوحة قبل أول دفعة، وبنود الإطلاق التجريبي (م2) للجهات ودفعاتها، كل بند بمكان ضبطه.
// الأحكام والنصوص في readiness.js، وبوابات المراحل تحكم بها على الصفوف نفسها
async function readiness() {
  const [ins, cert, programs, orgs, cohorts, sessions, prog, plist, pvers] = await Promise.all([
    db.from('instruments').select('key, kind, active, version, created_at'),
    db.from('certificate_settings').select('*').eq('id', 1).maybeSingle(),
    db.from('programs').select('id', { count: 'exact', head: true }).eq('is_default', true),
    db.from('organizations').select('id, name, status').eq('status', 'active'),
    db.from('cohorts').select('*'),
    db.from('workshop_sessions').select(await sessionCols('cohort_id, active, starts_at, ends_at')).eq('active', true),
    db.from('programs').select('final_eval').eq('is_default', true).maybeSingle(),
    db.from('programs').select('id, name, archived_at'),
    db.from('program_versions').select('program_id'),
  ]);
  // نسخ البرامج: بند الإعداد يُعرض إن قُرئت القائمتان، وإلا سقط بدل أن يقول «بلا نسخة» عن قراءة فاشلة
  const versionsOf = (id: string) => (pvers.data as any[]).filter((v) => v.program_id === id).length;
  const progs = !plist.error && !pvers.error && Array.isArray(plist.data) && Array.isArray(pvers.data)
    ? plist.data.map((p: any) => ({ ...p, versions: versionsOf(p.id) })) : null;
  const setup = setupReadiness({ instruments: ins.data || [], certificate: cert.data, defaultPrograms: programs.count ?? 0, programs: progs });
  // بنود م2 تحتاج قراءاتها كلها: قراءة تعذّرت لا تُعرض «لا دفعة» ولا «لم يُحفظ»
  if ([orgs, cohorts, sessions, prog].some((r) => r.error)) return setup;
  // المستشار الأساسي يُحتسب إن كان يخدم في الرحلة (journeyApproved)، لا لمجرد بقاء إسناده على عضو لجنة بلا دور
  const ids = [...new Set((cohorts.data || []).map((c: any) => c.advisor_expert_id).filter(Boolean))] as string[];
  const ex = ids.length ? await db.from('experts').select('id, status, roles').in('id', ids) : { data: [] as any[], error: null };
  const advisors = ex.error ? null : (ex.data || []).filter(journeyApproved).map((e: any) => e.id);
  // خطة مواعيد رحلة السبرنتات على صف الدفعة، كما في ملفها وصفحة جهتها (cohort-sessions.ts)
  const { withSessionPlans } = await import('./cohort-sessions.ts');
  const planned = await withSessionPlans((cohorts.data || []) as any[]);
  return [...setup, ...launchReadiness({ organizations: orgs.data || [], cohorts: planned, sessions: sessions.data || [], finalEval: (prog.data as any)?.final_eval ?? null, advisors })];
}

// زيارات الموقع بالمرشحات (قرار المالك «العمود الأوسط» 2026-11-29): analytics_report للفترة والسابقة، وكل مرشح يمر بـ visitFilters،
// والجداول تُدمج فيها الخلايا الأقل من 5 زيارات قبل أن تغادر الخادم (shapeReport). قبل ترحيل 20261130100000 المسار السابق كما كان.
export async function visits(b: Record<string, any> = {}) {
  const q = visitFilters(b);
  const [cur, prev, crawl] = await Promise.all([
    publicDb.rpc('analytics_report', { p_from: q.from, p_to: q.to, p_f: q.filters, p_totals_only: false }),
    // السابقة بالأبعاد كاملة (لا الإجمالي وحده): عمود التغير ▲▼ في القنوات والمصادر والحملات والهبوط والصفحات (prev_by)
    publicDb.rpc('analytics_report', { p_from: q.prevFrom, p_to: q.prevTo, p_f: q.filters, p_totals_only: false }),
    // قناة الزحف اليومية من سجل Cloudflare (ترحيل 20261207100000): للموقع والمدة وحدهما، وغيابها لا يوقف التقرير (crawl: null)
    publicDb.rpc('analytics_crawl_report', { p_from: q.from, p_to: q.to, p_site: q.filters.site || null }),
  ]);
  // الدالة غائبة (الترحيل لم يُطبق): null فتقول الشاشة «لم تبدأ». وأي خطأ آخر (مهلة، صلاحية): { error: true } فلا يُعرض عطل كأنه لم يبدأ
  const crawlMissing = !!crawl.error && /PGRST202|42883|Could not find the function|function .*analytics_crawl_report.* does not exist/i.test(`${crawl.error.message} ${(crawl.error as any).code || ''}`);
  if (crawl.error && !crawlMissing) console.error('analytics_crawl_report:', crawl.error.message);
  const crawlData = !crawl.error ? crawl.data : crawlMissing ? null : { error: true };
  if (!cur.error) return shapeReport(cur.data || {}, prev.error ? {} : (prev.data || {}), { days: q.days, from: q.from, to: q.to, prevFrom: q.prevFrom, prevTo: q.prevTo, filters: q.filters, dropped: q.dropped, site: q.filters.site || null, v: 2, crawl: crawlData });
  if (!/analytics_report|function .* does not exist|PGRST202/i.test(`${cur.error.message} ${(cur.error as any).code || ''}`)) {
    console.error('analytics_report:', cur.error.message);
    return { success: false, code: 'db_error', message: 'تعذّرت قراءة الزيارات الآن، حاول بعد قليل' };
  }
  return legacyVisits(b);
}

// المسار السابق: آخر days يومًا (7 إلى 90)، وموقع واحد أو الكل، بلا مرشحات (قبل تطبيق الترحيل)
async function legacyVisits(b: Record<string, any> = {}) {
  const days = Math.min(90, Math.max(7, Number(b.days) || 30));
  const site = typeof b.site === 'string' && /^[a-z0-9-]{2,40}$/.test(b.site) ? b.site : null;
  const to = new Date(Date.now() + 864e5);
  const from = new Date(Date.now() - days * 864e5);
  const args = { p_from: from.toISOString(), p_to: to.toISOString(), p_site: site };
  const [daily, pages, sources] = await Promise.all([
    publicDb.rpc('analytics_daily', args),
    publicDb.rpc('analytics_pages', { ...args, p_limit: 15 }),
    publicDb.rpc('analytics_sources', args),
  ]);
  if (daily.error) { console.error('analytics_daily:', daily.error.message); return { success: false, code: 'db_error', message: 'تعذّرت قراءة الزيارات الآن، حاول بعد قليل' }; }
  const src = (sources.data || []) as any[];
  return {
    success: true, days, site, v: 1,
    daily: daily.data || [],
    pages: pages.data || [],
    referrers: src.filter((x) => x.kind === 'referrer').slice(0, 10),
    devices: src.filter((x) => x.kind === 'device'),
  };
}

// جودة أسئلة أداة قياس من إجابات القياسات المرسلة (للإدارة)
export async function itemReport(b: Record<string, any>) {
  const id = String(b.instrument_id || '');
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Fail('أداة القياس غير محددة');
  const { data: questions } = await db.from('questions').select('id, code, dimension, tier, kind, text_ar, options, active, form').eq('instrument_id', id).eq('active', true);
  // جودة الأداة من إجابات من يُعدّون وحدهم (counted): إجابات حساب العرض نمطية يولّدها زر التخطي، وحساب الاختبار ليس مشاركًا
  const sessions = await all((f, t) => counted(db.from('assessments').select('id, form, participant_id, participants!inner(is_demo, is_test)').eq('instrument_id', id).eq('status', 'submitted'), 'participants').range(f, t));
  const ids = sessions.map((x: any) => x.id);
  const rows: any[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    rows.push(...await all((f, t) => db.from('assessment_answers').select('assessment_id, question_id, score, value').in('assessment_id', part).range(f, t)));
  }
  const forms = Object.fromEntries(sessions.map((x: any) => [x.id, x.form]));
  // بنود انتقال التعلم (transfer) بلا درجة ولا بُعد حقيقي، فلا تدخل في ألفا
  // ولا تمييز بُعد القيادة الذي تحمله شكليًا
  const scored = (questions || []).filter((q: any) => TIERS.includes(q.tier));
  const r = itemAnalysis(scored, rows.map((x) => ({ assessment_id: x.assessment_id, question_id: x.question_id, score: x.score, k: x.value?.k })), { forms });
  return { success: true, instrument_id: id, ...r, evidence: await evidenceReport(scored, rows, sessions, forms) };
}

// أدلة القياس من الإجابات نفسها: خطأ القياس ودقة التصنيف لكل إطار، ومخالفة المستشار للمستوى الآلي،
// وتوزيع المسارات، وعدالة الفقرات بين الأقل خبرة والأكثر. استشاري كله (evidence.js)، وتعذّر قراءة جزء منه
// لا يُسقط تقرير الفقرات: يعود null ويُسجَّل
const FAIRNESS_YEARS = 5;
async function evidenceReport(scored: any[], rows: any[], sessions: any[], forms: Record<string, string>) {
  try {
    const ids = sessions.map((x: any) => x.id);
    const pids = [...new Set(sessions.map((x: any) => x.participant_id).filter(Boolean))];
    const part = <T>(xs: T[], n = 200) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
    const results: any[] = [], placements: any[] = [], people: any[] = [];
    for (const p of part(ids)) results.push(...await all((f, t) => db.from('assessment_results').select('assessment_id, dimension, level, composite_pct').in('assessment_id', p).range(f, t)));
    for (const p of part(pids)) {
      placements.push(...await all((f, t) => db.from('placements').select('participant_id, dimension, level, approved_at, assessment_id').in('participant_id', p).range(f, t)));
      // counting-exempt: معرّفات أصحاب القياسات المعدودة أعلاه (counted)، فلا يعود منها حساب عرض ولا اختبار
      people.push(...await all((f, t) => db.from('participants').select('id, years_experience').in('id', p).range(f, t)));
    }
    const { data: model } = await db.from('placement_model').select('*').eq('id', 1).maybeSingle();
    const composites: Record<string, number[]> = {};
    const computed: Record<string, string> = {};
    for (const r of results) {
      if (r.composite_pct != null) (composites[r.dimension] ||= []).push(Number(r.composite_pct));
      computed[`${r.assessment_id}:${r.dimension}`] = r.level;
    }
    const byP: Record<string, any> = {};
    for (const pl of placements) if (pl.approved_at) (byP[pl.participant_id] ||= {})[pl.dimension] = pl.level;
    const levelsList = Object.values(byP).filter((l: any) => Object.keys(l).length === 3);
    const reliability = compositeReliability(scored, rows, { forms, model: model || DEFAULT_MODEL });
    const evidence: any = measurementEvidence({ reliability, composites, model: model || DEFAULT_MODEL, placements, computed, levelsList, respondents: sessions.length });
    // العدالة: الأقل خبرة (دون FAIRNESS_YEARS سنوات) مقابل الأكثر، على فقرات المعرفة
    const years = Object.fromEntries(people.map((x: any) => [x.id, x.years_experience]));
    const groupOf: Record<string, string> = {};
    for (const x of sessions) { const y = years[x.participant_id]; if (y != null) groupOf[x.id] = Number(y) < FAIRNESS_YEARS ? 'focal' : 'ref'; }
    const answers = new Map<string, Map<string, number>>();
    for (const x of rows) {
      if (x.score == null || Number(x.score) < 0) continue;
      if (!answers.has(x.assessment_id)) answers.set(x.assessment_id, new Map());
      answers.get(x.assessment_id)!.set(x.question_id, Number(x.score));
    }
    evidence.fairness = { split_ar: `خبرة دون ${FAIRNESS_YEARS} سنوات مقابل ${FAIRNESS_YEARS} فأكثر`, ...fairnessReport(scored, answers, groupOf) };
    return evidence;
  } catch (e) {
    console.error('evidenceReport:', (e as Error).message);
    return null;
  }
}

// اتجاه البرنامج للمالك: 12 أسبوعًا من التسجيل والقياس والاعتماد والنشاط
export async function trends() {
  const since = new Date(Date.now() - 12 * 7 * 864e5).toISOString();
  const [joined, assessed, placed, logins] = await Promise.all([
    // الأربعة بقاعدة العد نفسها (counted): كل إعادة ضبط لحساب العرض كانت تُحسب «منضمًا جديدًا» وقياسًا واعتمادًا ونشاطًا
    all((f, t) => counted(db.from('participants').select('created_at').gte('created_at', since)).range(f, t)),
    all((f, t) => counted(db.from('assessments').select('submitted_at, participants!inner(is_demo, is_test)').eq('status', 'submitted').gte('submitted_at', since), 'participants').range(f, t)),
    all((f, t) => counted(db.from('placements').select('participant_id, approved_at, participants!inner(is_demo, is_test)').gte('approved_at', since), 'participants').range(f, t)),
    all((f, t) => counted(db.from('auth_sessions').select('participant_id, created_at, last_seen_at, participants!inner(is_demo, is_test)').gte('created_at', since), 'participants').range(f, t)),
  ]);
  // الاعتماد يشمل الأبعاد الثلاثة، فيُعد المشارك مرة عند آخر اعتماد له
  const last = new Map<string, string>();
  for (const x of placed as any[]) if (x.approved_at > (last.get(x.participant_id) || '')) last.set(x.participant_id, x.approved_at);
  const weeks = weeklySeries({
    joined: joined.map((x: any) => x.created_at),
    assessed: assessed.map((x: any) => x.submitted_at),
    approved: [...last.values()],
    active: (logins as any[]).flatMap((x) => [[x.created_at, x.participant_id], ...(x.last_seen_at ? [[x.last_seen_at, x.participant_id]] : [])]),
  });
  return { success: true, weeks };
}

// البريد في الأسبوع لتقرير الصحة: عمق الطابور وعمر أقدم منتظر، وما تُرك منه بلا إرسال (فات أوانه أو استنفد محاولاته؛
// لا ما ألغاه المدير)، وما حُجب بالحصة وما رفضه المزوّد من العداد الموحد للدوال الأربع. null: تعذّرت القراءة، لا صفر
export async function mailWeek(weekAgo = new Date(Date.now() - 7 * 864e5).toISOString()) {
  const head = (t: string) => db.from(t).select('id', { count: 'exact', head: true });
  const n = async (q: any) => { const { count, error } = await q; return error ? null : (count ?? 0); };
  const [waiting, oldest, expired, dropped, blocked, rejected] = await Promise.all([
    n(head('mail_queue').is('sent_at', null).is('gave_up_at', null)),
    db.from('mail_queue').select('created_at').is('sent_at', null).is('gave_up_at', null).order('created_at').limit(1),
    n(head('mail_queue').eq('last_error', 'stale').gte('gave_up_at', weekAgo)),
    n(head('mail_queue').not('last_error', 'in', '(stale,cancelled)').gte('gave_up_at', weekAgo)),
    n(head('mail_events').eq('status', 'blocked').gte('created_at', weekAgo)),
    n(head('mail_events').eq('status', 'failed').gte('created_at', weekAgo)),
  ]);
  const at = oldest.error ? null : (oldest.data as any)?.[0]?.created_at;
  const oldest_hours = at ? Math.floor((Date.now() - Date.parse(at)) / 36e5) : waiting === 0 ? 0 : null;
  return { waiting, oldest_hours, expired, dropped, blocked, rejected };
}
const hoursAr = (h: number) => (h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${h} ${unitAr(h, 'ساعات', 'ساعة')}`);
const num = (v: number | null) => (v == null ? 'غير مقروء' : String(v));

// سطر تقرير الأسبوع في سلسلة التنبيهات: أعداد وأسماء ترحيلات وأسرار وحدها، بلا اسم ولا بريد، وأي ستة أرقام قائمة بنفسها تُطمس احتياطًا،
// وأول ثلاثة أمور مختصرة، والباقي في البريد ولوحة الإدارة. سلاك يقطع السطر عند 600 حرف
export function weeklyLine(issues: string[], rows: [string, string][]) {
  const head = issues.length ? `📋 تقرير الأسبوع: ${issues.length} يحتاج تدخلك` : '📋 تقرير الأسبوع: كل شيء على ما يرام';
  const nums = rows.map(([k, v]) => `${k}: ${v}`).join(' · ');
  const top = issues.slice(0, 3).map((x) => `• ${x.slice(0, 120)}`).join('\n');
  return [head, nums, top, `${SITES.admin}/#/leaders/overview`].filter(Boolean).join('\n').replace(/(?<![A-Za-z0-9_])\d{6}(?![A-Za-z0-9_])/g, '••••••').slice(0, 600);
}

// أرقام المالك في تقرير الأسبوع بقاعدة العد الواحدة (counted): بلا حساب العرض ولا حساب الاختبار، كما في النظرة العامة.
// كانت تُعدّ بلا استبعاد، فكل إعادة ضبط لحساب العرض «مسجل جديد» و«نشط» (تصور الحساب التجريبي 2026-11-19، المرحلة 0)
export async function weeklyNumbers(weekAgo = new Date(Date.now() - 7 * 864e5).toISOString()) {
  const count = async (q: any) => (await q).count ?? 0;
  const [joined, active, pending, submitted] = await Promise.all([
    count(counted(db.from('participants').select('id', { count: 'exact', head: true }).gte('created_at', weekAgo))),
    count(counted(db.from('participants').select('id', { count: 'exact', head: true }).gte('last_login_at', weekAgo))),
    count(counted(db.from('participants').select('id', { count: 'exact', head: true }).eq('status', 'pending_approval'))),
    count(counted(db.from('participant_requirements').select('participant_id, participants!inner(is_demo, is_test)', { count: 'exact', head: true }).eq('status', 'submitted'), 'participants')),
  ]);
  return { joined, active, pending, submitted };
}

// تقرير الصحة الأسبوعي للمالك: يُرسل من تشغيلة cron.reminders نفسها. في سلسلة التنبيهات دائمًا، والبريد بجدول التوجيه:
// فيه ما يحتاج تدخلًا (weekly_health_action، حرج) بريد وسلاك، وإلا (weekly_health، مهم) سلاك وحده والبريد إن لم يصل
// sponsorExpired: وثائق انتهت مهلة راعيها، من عدّ تذكير الرعاة في التشغيلة نفسها (capstone.ts sponsorReminders، تصور المرحلة 2، 2.3)
export async function weeklyHealth({ sponsorExpired = 0 }: { sponsorExpired?: number } = {}) {
  if (!CONFIG.alertEmail && !slackConfigured()) return { sent: false, reason: 'no LEADERS_ALERT_EMAIL' };
  const h = await health();
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const [{ joined, active, pending, submitted }, mail] = await Promise.all([weeklyNumbers(weekAgo), mailWeek(weekAgo)]);
  const left = mail.expired == null || mail.dropped == null ? null : mail.expired + mail.dropped;
  const unread = [mail.waiting, mail.expired, mail.dropped, mail.blocked, mail.rejected].some((v) => v == null);
  const issues = [
    ...(h.migrations_ledger ? [] : ['تعذّرت قراءة سجل الترحيلات، فلا يُعرف ما لم يُطبَّق']),
    // المؤجل بقرار لا يحتاج تدخلًا: يُذكر في حالة النظام في اللوحة وحدها
    ...h.pending_migrations.filter((m) => m.gate === 'blocking').map((m) => `ترحيل حاجب لم يُطبَّق: ${m.name}.sql`),
    ...h.pending_migrations.filter((m) => m.gate === 'tolerant').map((m) => `ترحيل لم يُطبَّق تعمل الدوال قبله وبعده: ${m.name}.sql`),
    ...h.missing_secrets.map((k) => `سر ناقص في leaders-api: ${k}`),
    // العداد يعد كل بريد خرج من الدوال الأربع بأنواعه كلها، لا الرموز وحدها
    ...(h.mail.today == null ? ['تعذّرت قراءة عداد البريد، فلا يخرج إلا الرموز والتنبيه'] : h.mail.today >= h.mail.cap * 0.8 ? [`البريد المرسل اليوم ساعة ${h.mail.today} من ${h.mail.cap} (كل الأنواع)`] : []),
    ...(unread ? ['تعذّرت قراءة طابور البريد أو سجله، فبعض أرقام البريد غير مقروءة'] : []),
    ...(mail.waiting && mail.oldest_hours != null && mail.oldest_hours >= QUEUE_ALERT_HOURS ? [`طابور البريد: ${mail.waiting} تنتظر، أقدمها منذ ${hoursAr(mail.oldest_hours)}. راجع صندوق «لم يُرسل» في قسم «البريد»`] : []),
    ...(left ? [`تُرك من طابور البريد هذا الأسبوع بلا إرسال: ${left} (فات أوانها: ${mail.expired}، وفشلت ${QUEUE_MAX_ATTEMPTS} مرات: ${mail.dropped})`] : []),
    ...(mail.rejected ? [`رفض مزوّد البريد هذا الأسبوع: ${mail.rejected}. راجع حالة النطاق في قسم «البريد»`] : []),
    ...(mail.blocked ? [`حُجب بحصة البريد اليومية هذا الأسبوع: ${mail.blocked}. إن تكرر فارفع LEADERS_MAIL_DAILY_CAP بعد التأكد من خطة Resend`] : []),
    ...(pending ? [countAr(pending, 'مشارك واحد ينتظر اعتماد مساره', 'مشاركان ينتظران اعتماد مساريهما', 'مشاركين ينتظرون اعتماد مساراتهم', 'مشاركًا ينتظرون اعتماد مساراتهم')] : []),
    ...(sponsorExpired ? [`${sponsorExpired} وثيقة انتهت مهلة راعيها: أعد الدعوة أو اعتمدها دون تأييد من «وثائق المبادرات»`] : []),
  ];
  const event = issues.length ? 'weekly_health_action' : 'weekly_health';
  const settings = await notifySettings(db);
  const plan = route(event, settings);
  const slack = plan.slack ? await slackDeliver('alerts', weeklyLine(issues, [['مسجلون جدد', String(joined)], ['نشطون', String(active)], ['ينتظرون الاعتماد', String(pending)], ['متطلبات للمراجعة', String(submitted)]])) : false;
  const { email: wantEmail } = route(event, settings, slackStateOf({ delivered: slack, configured: slackConfigured() }));
  const email = wantEmail && !!CONFIG.alertEmail;
  if (email) await sendMail(CONFIG.alertEmail, issues.length ? `تقرير الأسبوع: ${issues.length} يحتاج تدخلك` : 'تقرير الأسبوع: كل شيء على ما يرام', healthMail([
    ['مسجلون جدد هذا الأسبوع', String(joined)], ['نشطون هذا الأسبوع', String(active)],
    [PARTICIPANT_STATUS.pending_approval, String(pending)], ['متطلبات للمراجعة', String(submitted)],
    ['البريد المرسل اليوم (كل الأنواع، منذ 03:00 بالرياض)', h.mail.today == null ? 'غير مقروء' : `${h.mail.today} من ${h.mail.cap}`],
    ['في طابور البريد الآن', mail.waiting == null ? 'غير مقروء' : mail.waiting && mail.oldest_hours != null ? `${mail.waiting}، أقدمها منذ ${hoursAr(mail.oldest_hours)}` : String(mail.waiting)],
    ['تُرك من الطابور هذا الأسبوع (فات أوانه أو استنفد محاولاته)', num(left)],
    ['حُجب بحصة البريد هذا الأسبوع', num(mail.blocked)],
    ['رفضه مزوّد البريد هذا الأسبوع', num(mail.rejected)],
  ], issues), [], { category: 'ops' });
  return { sent: email || slack, slack, email, issues: issues.length, mail };
}

// تجربة قناة التنبيه (للمدير العام): تنبيه واحد عبر alertOps بمساره الحقيقي (سلاك والرابط ثم البريد)، ويعيد أي القنوات
// مضبوطة وما وصل منها، بلا قيمها (لا رابط ولا عنوان). مرة في الدقيقة
export async function alertTest(a: Admin, _b: Record<string, any> = {}) {
  requireSuper(a);
  // سلاك يحمل كل تنبيه إلى سلسلة التنبيهات إن ضُبط سرّاه، ونتيجته تُنتظر بمهلة (slackAlertDelivered في raiseAlert)
  const channels = { webhook: !!Deno.env.get('LEADERS_ALERT_WEBHOOK'), email: !!CONFIG.alertEmail, slack: SLACK_SECRETS.every((k) => !!Deno.env.get(k)) };
  const r = await raiseAlert('alert_test', { note: 'تجربة قناة التنبيه من لوحة الإدارة، لا عطل' });
  if (r.cooled) throw new Fail('جُرّبت قناة التنبيه قبل أقل من دقيقة، أعد بعد قليل', 429, 'rate');
  // التجربة تتبع التوجيه الفعلي (التصور، البند 23): «مهم» لا بريد له ما دام سلاك أو الرابط وصل، فالبريد يُذكر قناةً
  // حين يقرره الجدول وحده، فلا تقول اللوحة «لم يصل عبر البريد» عن بريد لم يُقصد. وrouted يحمل القرار نفسه
  channels.email = channels.email && !!r.routed?.email;
  const delivered = { webhook: r.webhook, email: r.email, slack: !!r.slack };
  await audit('admin', a.email, 'system.alert-test', 'system', 'alert_test', null, { channels, delivered });
  return { success: true, channels, mail_key: !!CONFIG.resendKey, delivered, routed: r.routed ?? null };
}

// صحة البريد والتنبيه (بطاقة النظرة العامة وشريط اللوحة): الحقائق وحدها، والحكم بالألوان في ops-health.js على المتصفح.
// للمدير ذي الكتابة (لا المراقب)، ولا يشترط العامل الثاني: قراءة لا تعديل. رخيص: عدّ بالفهارس (mail_events_window
// وmail_queue_pending) وآخر عشرين رمزًا وصف واحد من ops_status، بلا مسح كامل. أسرار سلاك والتنبيه بأسمائها لا قيمها.
// null: تعذّرت القراءة، لا صفر.
// رموز مصفوفة التأثير (user-api) المحجوبة تُعد وحدها (matrix_blocked): حصتها خُمس السقف، فحجبها نصيب بلغته لا عطل في دخول
// القادة، فلا تدخل سلسلة الرموز ولا عدد المحجوب منها. والمرسل غير الرموز (failed_24h وblocked_24h) بلا الرموز، فلا يُعد مرتين
const SLACK_SECRETS = ['LEADERS_SLACK_BOT_TOKEN', 'LEADERS_SLACK_CHANNEL'];
const MATRIX_SOURCE = 'user-api';
export async function opsHealth(a: Admin) {
  if (a.role !== 'admin' && a.role !== 'super_admin') throw new Fail('صحة البريد والتنبيه للمدير، لا للمراقب', 403, 'forbidden');
  const dayAgo = new Date(Date.now() - 864e5).toISOString();
  const head = (t: string) => db.from(t).select('id', { count: 'exact', head: true });
  const n = async (q: any) => { const { count, error } = await q; return error ? null : (count ?? 0); };
  const events = () => head('mail_events').gte('created_at', dayAgo);
  const [sent, codeSent, codeFailed, codeBlocked, matrixBlocked, failed, blocked, recent, waiting, oldest, slackRow] = await Promise.all([
    mailUsage().catch(() => null),   // حصة اليوم (يوم المزوّد من 03:00 بالرياض)، كما يعد حارس الإرسال، وما سواها آخر 24 ساعة
    n(events().eq('kind', 'code').eq('status', 'sent')),
    n(events().eq('kind', 'code').eq('status', 'failed')),
    n(events().eq('kind', 'code').eq('status', 'blocked').neq('source', MATRIX_SOURCE)),
    n(events().eq('kind', 'code').eq('status', 'blocked').eq('source', MATRIX_SOURCE)),
    n(events().neq('kind', 'code').eq('status', 'failed')),
    n(events().neq('kind', 'code').eq('status', 'blocked')),
    db.from('mail_events').select('status, created_at').eq('kind', 'code').gte('created_at', dayAgo).or(`source.neq.${MATRIX_SOURCE},status.neq.blocked`).order('created_at', { ascending: false }).limit(OPS.codeWindow),
    n(head('mail_queue').is('sent_at', null).is('gave_up_at', null)),
    db.from('mail_queue').select('created_at').is('sent_at', null).is('gave_up_at', null).order('created_at').limit(1),
    db.from('ops_status').select('ok_at, error_at, error').eq('channel', 'slack').maybeSingle(),
  ]);
  const at = oldest.error ? null : (oldest.data as any)?.[0]?.created_at;
  // تغطية المحكّمين: حال المشرف الافتراضي، ومن لا يصل أحدًا. null عند التعذّر (لا صفر)
  const coverage = await (async () => {
    const { fallbackState } = await import('./fallback-advisor.ts');
    const { fallbackCoverage } = await import('./advisor.ts');
    const [st, cov] = await Promise.all([fallbackState().catch(() => null), fallbackCoverage().catch(() => null)]);
    // الدفعات التي فيها من لا يصل أحدًا، أكثرها أولًا (خمس على الأكثر): اسم الدفعة وعدد من فيها، لروابط «أين تعيّن المحكّم»
    const topCohorts = async (by: Map<string, number>) => {
      const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 5);
      const ids = top.map(([k]) => k).filter(Boolean);
      const { data: rows } = ids.length ? await db.from('cohorts').select('id, name').in('id', ids) : { data: [] as any[] };
      const nameOf = new Map((rows || []).map((r: any) => [r.id, r.name]));
      return top.map(([k, n]) => ({ id: k || null, name: k ? nameOf.get(k) || null : null, n }));
    };
    let nobodyCohorts: { id: string | null; name: string | null; n: number }[] = [];
    if (cov && cov.nobodyCounted) nobodyCohorts = await topCohorts(cov.nobodyByCohort);
    // بطاقات مبادرة مسلّمة وصاحبها بلا أحد (المرحلة ج2): لا مستشار يعتمدها ولا مشرف افتراضي، فتنتظر بلا مراجع. عددها ودفعاتها
    // بالشكل نفسه لروابط تعيين المستشار. null عند تعذّر القراءة (لا صفر)، وأصحابها من cov.nobody نفسه فلا قائمة ثانية
    let cardsWaiting: number | null = cov ? 0 : null;
    let cardsCohorts: { id: string | null; name: string | null; n: number }[] = [];
    if (cov && cov.nobody.length) {
      const { CHARTER_KEY } = await import('./capstone.js');
      const by = new Map<string, number>();
      for (let i = 0; i < cov.nobody.length && cardsWaiting != null; i += 200) {
        const r = await db.from('model_submissions').select('participant_id, learning_models!inner(key)').eq('status', 'submitted')
          .eq('learning_models.key', CHARTER_KEY).in('participant_id', cov.nobody.slice(i, i + 200));
        if (r.error) { cardsWaiting = null; break; }
        for (const x of (r.data || []) as any[]) { cardsWaiting += 1; const c = cov.nobodyCohort.get(x.participant_id) || ''; by.set(c, (by.get(c) || 0) + 1); }
      }
      if (cardsWaiting) cardsCohorts = await topCohorts(by).catch(() => []);
    }
    // دفعات بلا محكّم كاملةً بأسمائها (عدّاد تغطية المشرف العام، قرار المالك 2026-11-30)
    const ids = cov?.cohortsWithoutJudge || [];
    const names = ids.length ? await db.from('cohorts').select('id, name').in('id', ids).then((r: any) => (r.error ? null : r.data || []), () => null) : [];
    // ردود بلا مستلم في آخر 30 يومًا: عدّ سطور التدقيق التي يكتبها chapter-notes.ts. null عند التعذّر.
    // فجوة أداء معروفة: لا فهرس (action, created_at)، فيمسح المخطط 30 يومًا من audit_log بفهرس created_at؛ فهرس جزئي في ترحيل لاحق
    const { UNROUTED_REPLY_ACTION } = await import('./ops-health.js');
    const unrouted = await n(db.from('audit_log').select('id', { count: 'exact', head: true }).eq('action', UNROUTED_REPLY_ACTION).gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString())).catch(() => null);
    // nobody وaffected بقاعدة counted نفسها (بلا حسابات الاختبار)، فلا يرى المدير رقمين لمجموعة واحدة في الصفحة نفسها
    return { unrouted_replies_30d: unrouted, fallback: st?.state ?? null, fallback_name: st?.expert?.full_name ?? null, covered: cov ? cov.covered.length : null,
      nobody: cov ? cov.nobodyCounted : null, affected: cov ? cov.nobodyCounted : null, nobody_cohorts: nobodyCohorts, cards_no_reviewer: cardsWaiting, cards_no_reviewer_cohorts: cardsCohorts,
      cohorts_without_judge: cov ? (names ? ids.map((id: string) => (names as any[]).find((c) => c.id === id)?.name || 'دفعة') : ids.map(() => 'دفعة')) : null };
  })();
  const slackMissing = SLACK_SECRETS.filter((k) => !Deno.env.get(k));
  const row: any = slackRow.error ? null : slackRow.data;
  return {
    success: true, at: new Date().toISOString(),
    mail: {
      key: !!CONFIG.resendKey, cap: CONFIG.mailDailyCap, sent,
      codes: { sent: codeSent, failed: codeFailed, blocked: codeBlocked, matrix_blocked: matrixBlocked },
      code_streak: recent.error ? null : codeStreak(recent.data || []),
      failed_24h: failed, blocked_24h: blocked,
      queue: { waiting, oldest_minutes: at ? Math.floor((Date.now() - Date.parse(at)) / 6e4) : waiting === 0 ? 0 : null },
    },
    slack: { configured: !slackMissing.length, missing: slackMissing, readable: !slackRow.error, ok_at: row?.ok_at ?? null, error_at: row?.error_at ?? null, error: row?.error ?? null },
    alerts: { email: !!CONFIG.alertEmail, webhook: !!Deno.env.get('LEADERS_ALERT_WEBHOOK'), slack: !slackMissing.length },
    coverage,
  };
}

// ── معرض رسائل البريد: كل قالب كما يصل، من الدوال نفسها التي تُرسل، ببيانات تجريبية ──
// extra: قوالب من وحدات لا يستوردها core.ts (طابور القرار وملخص النماذج والمبادرة، mail-journey.ts)، تُلحق بالمعرض نفسه.
// key: قالب واحد بعينه (عيّنة «رحلة البريد»)، فلا تُبنى القوالب كلها لمعاينة واحدة
type GalleryItem = (typeof MAIL_GALLERY)[number];
export function mailGallery(extra: GalleryItem[] = [], key: string | null = null) {
  const list = [...MAIL_GALLERY, ...extra].filter((m) => !key || m.key === key);
  if (key && !list.length) throw new Fail('قالب غير معروف', 404);
  return { success: true, mails: list.map((m) => ({ key: m.key, family: m.family, label: m.label, subject: m.subject, html: m.html() })) };
}
// نسخة تجريبية إلى بريد المدير نفسه فقط، بعنوان يوضح أنها تجربة
export async function mailSendTest(a: import('./admin.ts').Admin, b: Record<string, any>, extra: GalleryItem[] = []) {
  requireWrite(a);
  const m = [...MAIL_GALLERY, ...extra].find((x) => x.key === b.key);
  if (!m) throw new Fail('قالب غير معروف', 404);
  if (!a.email) throw new Fail('لا بريد لحسابك', 400);
  // نوعها «تجربة»: لا تدخل عدّ أي نوع في «رحلة البريد»
  await sendMail(a.email, `[تجربة] ${m.subject}`, m.html(), [], { category: 'ops', type: TEST_MAIL_TYPE });
  await audit('admin', a.email, 'mail.test', 'mail', m.key);
  return { success: true, to: a.email };
}
