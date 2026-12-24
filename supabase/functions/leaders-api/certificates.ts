// ════════════════════════════════════════════════════════════════
// شهادات المشاركة: الإصدار والتحقق العام والإدارة
// ════════════════════════════════════════════════════════════════
// D05: «شهادة إتمام بنجاح» تصدر آليًا وحصرًا عند اعتماد تقييم ختامي بقرار اجتاز أو اجتاز بملاحظات
// (final.ts)، لا بتغيير الحالة ولا يدويًا. إعادة فتح التقييم تعلّقها، والاسترداد يلغيها، والإجراء اليدوي
// الوحيد التعليق أو الإلغاء بتعليل وصلاحية super. تحفظ لقطة ثابتة لكل ما يظهر على الشهادة وتقفل الاسم.
// التوقيع HMAC للحقول الحاكمة بمفتاح مستقل عن ملح الجلسات بمعرّف مفتاح (kid)، فتدوير الملح لا يبطل شهادة،
// وتدوير المفتاح لا يبطل ما صدر. صفحة التحقق عامة برقم الشهادة، بحد طلبات لكل عنوان.
import { alertOps, all, allFor, audit, certificateMail, CONFIG, db, Fail, mailLater, must, nameConfirmMail, sendMail } from './core.ts';
import { forStats } from './admin.ts';
import { approvalOf, certProfile, PLACEMENT_COLS, programHours, trackKey } from './logic.js';
import { displayTitles } from './profiles.ts';
import { cohortOf, defaultProgramId, journeyDefinition, personalDefinition } from './programs.ts';
import { isListed, listed, simulated } from './counting.ts';

type Body = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || ''));
type Actor = { email: string };

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const enc = new TextEncoder();

export const verifyUrl = (serial: string) => `${CONFIG.appUrl}/v/${serial}`;

function newSerial(at = new Date()) {
  const r = crypto.getRandomValues(new Uint8Array(6));
  return `MI-LDR-${at.getUTCFullYear()}-${Array.from(r, (n) => ALPHABET[n % ALPHABET.length]).join('')}`;
}

// الحقول الحاكمة فقط: تغيير أيّها يُبطل التوقيع
// الدفعة أُضيفت لاحقًا: تدخل التوقيع حين توجد فقط، فتبقى الشهادات السابقة صحيحة
// نوع الشهادة وقرارها وإصدار المعادلة (D05) تدخل التوقيع حين توجد، فتبقى السابقة صحيحة
const signed = (s: any) => [s.serial, s.name_ar, s.name_en || '', s.program_ar, s.track_ar || '', s.hours || '', s.issued_at, s.org?.name || '',
  ...(s.cohort_ar ? [s.cohort_ar] : []), ...(s.kind ? [s.kind, s.decision || '', s.formula_version ?? ''] : [])].join('|');

async function hmacWith(secret: string, text: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}
// مفاتيح التوقيع (D05): الحالي بمعرّفه، والسابقة للتحقق وحده ({"k1":"..."} في LEADERS_CERT_PREVIOUS_KEYS).
// التوقيع القديم بلا معرّف مشتق من ملح الجلسات، ويبقى قابلًا للتحقق ما بقي الملح نفسه.
export const certKeys = () => {
  let previous: Record<string, string> = {};
  try { previous = JSON.parse(Deno.env.get('LEADERS_CERT_PREVIOUS_KEYS') || '{}') || {}; } catch { previous = {}; }
  return { kid: Deno.env.get('LEADERS_CERT_KEY_ID') || 'k1', key: Deno.env.get('LEADERS_CERT_SIGNING_KEY') || '', previous };
};
export async function signCertificate(text: string) {
  const { kid, key } = certKeys();
  if (key.length < 32) {
    await alertOps('cert_key_missing', { note: 'LEADERS_CERT_SIGNING_KEY غير مضبوط أو أقصر من 32 حرفًا؛ لا تصدر شهادة' });
    throw new Fail('إصدار الشهادات متوقف حتى يُضبط مفتاح التوقيع', 503, 'cert_key_missing');
  }
  return `${kid}:${await hmacWith(key, text)}`;
}
export async function checkCertificate(text: string, signature: string) {
  const m = String(signature || '').match(/^([a-z0-9_-]{1,20}):([0-9a-f]{64})$/);
  if (!m) return CONFIG.pepper ? (await hmacWith(`cert:${CONFIG.pepper}`, text)) === signature : false;
  const { kid, key, previous } = certKeys();
  const secret = m[1] === kid ? key : previous[m[1]];
  return !!secret && (await hmacWith(secret, text)) === m[2];
}

// ── مصدر واحد لما يظهر على الشهادة ──
// الإعداد العام (certificate_settings)، ثم تخصيص البرنامج (programs.cert)، ثم تخصيص
// الجهة (organizations.cert) فوقهما. profileFor هي الدالة الوحيدة التي تحل الطبقات؛
// الإصدار والمعاينة يمرّان بها.
const DEFAULTS = { enabled: true, program_ar: 'برنامج القادة', program_en: 'Leaders Program', hours: null, signatory: null };
type Signatory = { name: string; title: string; image?: string };
type Profile = { program_ar: string; program_en: string; hours: number | null; signatory: Signatory | null };

async function settings() {
  const { data } = await db.from('certificate_settings').select('*').eq('id', 1).maybeSingle();
  return { ...DEFAULTS, ...(data || {}) };
}

// تحقق واحد لحقول الإعداد، للعام وللجهة. partial: الحقل الغائب يبقى غائبًا (يُورث)
function cleanSignatory(x: any): Signatory | null {
  if (x == null) return null;
  const name = String(x.name || '').trim().slice(0, 120);
  if (!name) throw new Fail('اسم الموقّع مطلوب، أو اختر «بلا موقّع»');
  const title = String(x.title || '').trim().slice(0, 160);
  const image = typeof x.image === 'string' && x.image.startsWith('data:image/png;base64,') && x.image.length <= 300000 ? x.image : null;
  return { name, title, ...(image ? { image } : {}) };
}
export function cleanProfile(s: Body, partial = false) {
  const out: Body = {};
  const text = (k: string, max: number) => {
    if (!(k in s)) return;
    const v = String(s[k] ?? '').trim().slice(0, max);
    if (v) out[k] = v; else if (!partial) out[k] = (DEFAULTS as any)[k];
  };
  text('program_ar', 200);
  text('program_en', 200);
  if ('hours' in s) {
    const h = s.hours == null || s.hours === '' ? null : Math.round(Number(s.hours));
    if (h != null && !(h >= 1 && h <= 2000)) throw new Fail('عدد الساعات بين 1 و2000');
    if (h != null || !partial) out.hours = h;
  }
  if ('signatory' in s) out.signatory = cleanSignatory(s.signatory);
  return out;
}

export const profileFor = (global: Body, ...layers: (Body | null | undefined)[]): Profile => certProfile(global, ...layers);

const ORG_FIELDS = 'id, name, name_en, logo, cert_cobrand, cert';
const orgRow = async (id: string | null | undefined) =>
  id ? (await db.from('organizations').select(ORG_FIELDS).eq('id', id).maybeSingle()).data : null;
const programCert = async (id: string | null | undefined) =>
  id ? ((await db.from('programs').select('cert').eq('id', id).maybeSingle()).data?.cert || {}) : {};

// اللقطة: كل ما يظهر على الشهادة، من مصدر واحد
function snapshotOf(x: { serial: string; issuedAt: string; name_ar: string; name_en: string | null; track: any; start: string; end: string; org: any; profile: Profile; cohort?: string | null }) {
  const { profile: pr, org: o } = x;
  return {
    serial: x.serial,
    name_ar: x.name_ar,
    name_en: x.name_en,
    program_ar: pr.program_ar,
    program_en: pr.program_en,
    track_ar: x.track?.title_ar || null,
    track_en: x.track?.title_en || null,
    hours: pr.hours,
    start: x.start,
    end: x.end,
    cohort_ar: x.cohort || null,
    issued_at: x.issuedAt,
    org: o ? { id: o.id, name: o.name, name_en: o.name_en || null, logo: o.cert_cobrand && o.logo ? o.logo : null } : null,
    signatories: pr.signatory ? [pr.signatory] : [],
    verify_url: verifyUrl(x.serial),
  };
}

// دفعة الشهادة: دفعته الحالية ما دامت على برنامج الشهادة (أو لا يُعرف برنامجها)، وإلا دفعته في ذلك البرنامج من إلحاقاته، والمسحوب
// منها يبقي دفعته، ثم المفتوحة العامة إن كانت عليه. elsewhere: دفعته الحالية على برنامج آخر، أي أنه انتقل بعد إتمامه
async function cohortForProgram(p: any, programId: string | null): Promise<{ cohort: any; elsewhere: boolean }> {
  const { cohort } = await cohortOf(p);
  if (!programId || !cohort?.program_id || cohort.program_id === programId) return { cohort, elsewhere: false };
  const enr = (must(await db.from('enrollments').select('cohort_id, status, created_at').eq('participant_id', p.id)) ?? []) as any[];
  const ids = [...new Set(enr.map((e) => e.cohort_id).filter(Boolean))];
  const rows = ids.length ? (must(await db.from('cohorts').select('*').in('id', ids)) ?? []) as any[] : [];
  const at = (c: any) => String(enr.filter((e) => e.cohort_id === c.id).map((e) => e.created_at || '').sort().at(-1) || '');
  const past = rows.filter((c) => c.program_id === programId).sort((x, y) => at(y).localeCompare(at(x)))[0]
    || ((must(await db.from('cohorts').select('*').eq('is_default', true)) ?? []) as any[]).find((c) => c.program_id === programId) || null;
  return { cohort: past, elsewhere: true };
}

// حقائق إتمام البرنامج كما كُتبت يوم إصدار الشهادة: تبقى في تصحيح شهادة من انتقل بعدها إلى برنامج آخر
const COMPLETION_FIELDS = ['program_ar', 'program_en', 'track_ar', 'track_en', 'hours', 'start', 'end', 'cohort_ar', 'content_release'] as const;

// الدفعة وبرنامجها من cohortForProgram. old: الشهادة المصحَّحة بلقطتها وبرنامجها
type OldCert = { snapshot: any; program_id: string | null; issued_at?: string | null };
async function buildSnapshot(p: any, serial: string, issuedAt: string, final: FinalRef | null = null, old: OldCert | null = null) {
  const programId = final?.program_id || old?.program_id || null;
  const [cfg, pl, org, { cohort, elsewhere }] = await Promise.all([
    settings(),
    db.from('placements').select(PLACEMENT_COLS).eq('participant_id', p.id),
    orgRow(p.organization_id),
    cohortForProgram(p, programId),
  ]);
  // المسار يُكتب حين يثبت مستواه وحده، والمبدئي لا يمنع شهادته ولا يُذكر فيها (قرار المالك 2026-12-24). والساعات من رحلته كما سارها
  const { levels, approved } = approvalOf(pl.data);
  const key = approved ? trackKey(levels) : null;
  const [track, prCert, def] = await Promise.all([
    // الشهادة تحمل اسم ملف التعريف الذي رآه المشارك، لا عنوان المسار الداخلي
    key ? displayTitles().then((t) => (t[key] ? { title_ar: t[key].ar, title_en: t[key].en } : null)) : null,
    programCert(programId || cohort?.program_id || await defaultProgramId()),
    // من انتقل ولا دفعة معروفة له في برنامج الشهادة: لا تُحسب ساعاته من رحلة برنامج آخر
    elsewhere && !cohort ? null : journeyDefinition(p, elsewhere ? cohort : null).then((d) => personalDefinition(p, d)),
  ]);
  // الساعات المكتوبة في الإعداد تتقدم؛ وإلا فمن أنشطة رحلة المشارك نفسها
  const profile = profileFor(cfg, prCert, org?.cert);
  // ولا تُكتب ناقصة: نشاط بلا مدة يعني أن الحساب غير مكتمل، فتُترك فارغة كما كانت
  if (profile.hours == null && def) {
    const h = programHours(def.requirements, levels);
    if (!h.missing.length && h.hours) profile.hours = h.hours;
  }
  const snap = snapshotOf({
    serial, issuedAt, name_ar: p.full_name, name_en: p.name_en || null, track,
    start: cohort?.starts_on || p.created_at, end: cohort?.ends_on || issuedAt,
    cohort: cohort && !cohort.is_default ? cohort.name : null,
    org, profile,
  });
  // D02: إصدار المحتوى الذي أتم عليه البرنامج، في اللقطة لا في التوقيع
  const release = { content_release: (cohort as any)?.content_release ?? null };
  // وجهته وموقّعها يبقيان إن انتقل بعدها إلى جهة أخرى أيضًا؛ ومن بقي في جهته تتبع شهادته إعدادها الحالي (reissueOrg)
  const orgMoved = !!old && (old.snapshot.org?.id || null) !== (p.organization_id || null);
  // ومن انتقل إلى جهة أخرى على البرنامج نفسه: جهته وموقّعها واسم برنامجها وساعاته ودفعته كما كانت يوم أتمه (تصور ربط الدفعة بالجهة، 2ج)
  // وتصحيح شهادة كُتب فيها مساره لا يمحوه إن لم يكن مستواه مثبتًا يوم التصحيح
  const keep = [...(elsewhere || orgMoved ? COMPLETION_FIELDS : approved ? [] : ['track_ar', 'track_en']), ...(orgMoved ? ['org', 'signatories'] : [])];
  const kept: Record<string, unknown> = old ? Object.fromEntries(keep.filter((k) => k in old.snapshot).map((k) => [k, old.snapshot[k]])) : {};
  // شهادة صدرت بلا جهة لا تأخذ جهة انضم إليها بعدها
  if (orgMoved && !old.snapshot.org) kept.org = null;
  // تاريخ الإصدار الأول يبقى مع كل تصحيح: به يُعرف ما سبق الدفعة المستردة (revokeForRefund)، وليس في التوقيع
  if (old) kept.first_issued_at = firstIssued(old);
  // D05: نوع الشهادة وقرار الختامي وإصدار معادلته وبرنامجه
  return final ? { ...snap, ...release, ...kept, kind: 'completion_success', decision: final.decision, formula_version: final.formula_version ?? null, program_id: final.program_id } : { ...snap, ...release, ...kept, ...(programId ? { program_id: programId } : {}) };
}

export type FinalRef = { decision: string; formula_version?: number | null; program_id: string };
// قائمة قراري الاجتياز من final.js وحده، فلا تختلف بين إصدار الشهادة وحالة المشارك
export { PASSING } from './final.js';
import { PASSING } from './final.js';
import { passingDecision } from './pass.js';

// ── شهادة لكل برنامج ──
// برنامج الشهادة من لقطتها (program_id). والقديمة بلا برنامج يُشتق برنامجها من آخر ختامي ناجح اعتُمد قبل إصدارها، وإلا فمن
// الإلحاق الذي كان عليه يوم إصدارها ولو سُحب بعده. وما لا يُشتق (null) يطابق أي برنامج كما كان. فلا يلغي قرار في برنامج شهادة
// برنامج آخر، ولا يمنع شهادته. والقاعدة نفسها في دمج الحسابين (merge_participants)
type CertRow = { id: string; status: string; snapshot?: any; issued_at?: string | null; [k: string]: any };
const newest = (a: CertRow, b: CertRow) => String(b.issued_at || '').localeCompare(String(a.issued_at || ''));
const firstIssued = (c: { snapshot?: any; issued_at?: string | null }): string | null => c.snapshot?.first_issued_at || c.issued_at || null;
type Past = { finals: any[]; enrollments: { program_id: string | null; created_at: string }[] };
function programOfCert(c: CertRow, past: Past): string | null {
  if (c.snapshot?.program_id) return c.snapshot.program_id;
  const at = Date.parse(String(firstIssued(c) || ''));
  const before = (rows: any[], key: string) => rows.filter((r) => Date.parse(r[key]) <= at).sort((x, y) => Date.parse(y[key]) - Date.parse(x[key]))[0]?.program_id ?? null;
  return before(past.finals.filter((f) => passingDecision(String(f.decision || ''))), 'decided_at') ?? before(past.enrollments, 'created_at');
}
// ما يُشتق منه برنامج الشهادات القديمة لهؤلاء: ختامياتهم المعتمدة، وإلحاقاتهم ببرامج دفعاتها. لا تُقرأ إلا لمن له شهادة بلا برنامج
const NO_PAST: Past = { finals: [], enrollments: [] };
async function pastOf(ids: string[]): Promise<Map<string, Past>> {
  if (!ids.length) return new Map();
  const [finals, enr] = await Promise.all([
    allFor(ids, () => db.from('final_evaluations').select('participant_id, program_id, decision, decided_at').eq('status', 'approved').order('participant_id').order('program_id')),
    allFor(ids, () => db.from('enrollments').select('id, participant_id, cohort_id, created_at').order('id')),
  ]);
  const cohorts = await allFor([...new Set(enr.map((e: any) => e.cohort_id).filter(Boolean))] as string[], () => db.from('cohorts').select('id, program_id').order('id'), 'id');
  const program = new Map(cohorts.map((c: any) => [c.id, c.program_id]));
  return new Map(ids.map((id) => [id, {
    finals: finals.filter((f: any) => f.participant_id === id),
    enrollments: enr.filter((e: any) => e.participant_id === id && program.get(e.cohort_id)).map((e: any) => ({ program_id: program.get(e.cohort_id) as string, created_at: e.created_at })),
  }]));
}
async function certsOfProgram(participantId: string, programId: string, statuses: string[]): Promise<CertRow[]> {
  const rows = (must(await db.from('certificates').select('id, status, snapshot, issued_at, revoked_at, revoke_reason').eq('participant_id', participantId).in('status', statuses),
    'تعذّر التحقق من حال الشهادة') ?? []) as CertRow[];
  const past = (rows.some((c) => !c.snapshot?.program_id) ? await pastOf([participantId]) : new Map()).get(participantId) || NO_PAST;
  return rows.filter((c) => [null, programId].includes(programOfCert(c, past))).sort(newest);
}

// حساب العرض لا يصدر له صف شهادة ولا رقم تسلسلي من أي مسار (اعتماد ختامي، تأكيد اسم، إعادة إصدار): الحارس هنا عند
// الكتابة الوحيدة، ومعاينة القالب (preview) لا تكتب شيئًا فتبقى له في المرحلة التالية من التصور
const DEMO_NO_CERT_AR = 'الحساب التجريبي لا تصدر له شهادة';
async function insertCertificate(p: any, by: string | null, final: FinalRef | null = null, old: OldCert | null = null) {
  if (simulated(p)) throw new Fail(DEMO_NO_CERT_AR, 400, 'demo');
  if (!String(p.full_name || '').trim()) throw new Fail('اسم المشارك مطلوب قبل إصدار الشهادة');
  const issuedAt = new Date().toISOString();
  for (let i = 0; i < 4; i++) {
    const serial = newSerial();
    const snapshot = await buildSnapshot(p, serial, issuedAt, final, old);
    const { data, error } = await db.from('certificates')
      .insert({ serial, participant_id: p.id, snapshot, signature: await signCertificate(signed(snapshot)), issued_at: issuedAt, issued_by: by })
      .select('id, serial').single();
    if (!error) {
      if (!p.name_locked_at) await db.from('participants').update({ name_locked_at: issuedAt }).eq('id', p.id);
      await audit(by ? 'admin' : 'system', by, 'certificate.issue', 'certificates', data.id, null, { serial });
      // حساب العرض لا يصله بريد من أي مسار (demo.ts)، كبريد تأكيد الاسم
      // يُنتظر حتى يُرسل أو يدخل الطابور قبل الرد فلا يُقطع بانتهاء الطلب، وتعذّره لا يُفشل إصدارًا تم
      if (p.email && !p.is_demo) await sendMail(p.email, 'شهادة إتمامك بنجاح برنامج القادة', certificateMail(p.full_name, verifyUrl(serial)), [], { category: 'journey', ref: `participant:${p.id}` })
        .catch((e) => console.error('certificate mail:', e));
      return data;
    }
    // تصادم الرقم نادر جدًا: نعيد بالرقم التالي. غير ذلك (شهادة سارية موجودة مثلًا) يُرفع
    if (!String(error.message).includes('certificates_serial_key')) {
      if (String(error.message).includes('certificates_one_valid')) {
        // سارية للبرنامج نفسه سبقت (طلبان معًا): لا شيء ينقصه. وسارية لبرنامج آخر يمنعها الفهرس القديم وحده (قبل ترحيل
        // 20261223120000): تعذّر معلن، فلا يَعِد بريد القرار بشهادة لم تصدر
        if (!final || (await certsOfProgram(p.id, final.program_id, ['valid'])).length) return null;
        throw new Fail('تعذّر إصدار شهادة البرنامج الثاني قبل ترحيل قاعدة البيانات', 503, 'cert_index_old');
      }
      throw new Fail('تعذّر إصدار الشهادة', 500);
    }
  }
  throw new Fail('تعذّر توليد رقم شهادة', 500);
}

// ── دورة الشهادة من التقييم الختامي (D05) ──
// يُستدعى عند اعتماد التقييم الختامي. اجتاز أو اجتاز بملاحظات: تصدر، أو تُعاد المعلّقة لإعادة الفتح إن طابق قرارها،
// وإلا تُستبدل بجديدة. المعلّقة يدويًا لا يعيدها اعتماد. يُمدَّد أو لم يجتز: لا يصدر شيء، وتُلغى المعلّقة.
// كله داخل برنامج التقييم وحده (certsOfProgram): شهادات برامجه الأخرى لا تُمس
export async function onFinalApproved(participantId: string, final: FinalRef, by: string | null) {
  const cfg = await settings();
  const certs = await certsOfProgram(participantId, final.program_id, ['valid', 'suspended']);
  const valid = certs.find((c) => c.status === 'valid');
  const suspended = certs.find((c) => c.status === 'suspended');
  if (!passingDecision(final.decision)) {
    for (const c of certs) await setStatus(c.id, 'revoked', by || 'system', `قرار ختامي: ${final.decision}`);
    return null;
  }
  if (valid) return null;
  if (suspended && forReopen(suspended) && suspended.snapshot?.decision === final.decision) {
    await setStatus(suspended.id, 'valid', by || 'system', null);
    await audit('system', by, 'certificate.restore', 'certificates', suspended.id, null, { decision: final.decision });
    return { id: suspended.id, serial: suspended.snapshot?.serial };
  }
  if (suspended) await setStatus(suspended.id, 'replaced', by || 'system', 'اعتماد ختامي جديد');
  // الإصدار التلقائي متوقف: لا تصدر، ولا يمر ذلك بصمت. يُسجَّل، ويرجع حاله فيراه المعتمِد ولا يَعِد البريد بالشهادة،
  // ويبقى صاحبها في «لم تصدر شهاداتهم» بلوحة الشهادات (held) حتى تصدر
  if (!cfg.enabled) {
    await audit('system', by, 'certificate.skipped-disabled', 'participants', participantId, null, { decision: final.decision });
    return { skipped: 'disabled' };
  }
  const { data: p } = await db.from('participants').select('*').eq('id', participantId).single();
  // حساب العرض: لا شهادة ولا انتظار اسم ولا بريد. يُسجَّل، ويرى المعتمِد حاله كما يرى توقف الإصدار
  if (simulated(p)) {
    await audit('system', by, 'certificate.skipped-demo', 'participants', participantId, null, { decision: final.decision });
    return { skipped: 'demo' };
  }
  // الشهادة الجديدة تنتظر تأكيد صاحبها اسمه كما سيُطبع (7.3)؛ تأكيده يصدرها (issueAfterNameConfirm)
  if (!p.name_confirmed_at) {
    await audit('system', by, 'certificate.awaiting-name', 'participants', p.id, null, { decision: final.decision });
    if (p.email && !p.is_demo) mailLater(sendMail(p.email, 'أكّد اسمك لتصدر شهادتك', nameConfirmMail(p.full_name, CONFIG.appUrl), [], { category: 'journey', ref: `participant:${p.id}` }), 'name confirm mail');
    return { awaiting_name: true };
  }
  return insertCertificate(p, by, final);
}

// ما يُبلَّغ به المعتمِد حين يكتمل الاعتماد: حال الشهادة كما انتهت، لا «سُجل اعتمادك» وحده
export function certificateNotice(c: any) {
  if (c?.serial) return `اعتُمد التقييم، والشهادة ${c.serial} سارية`;
  if (c?.awaiting_name) return 'اعتُمد التقييم، وتصدر الشهادة حين يؤكد المشارك اسمه';
  if (c?.skipped === 'demo') return 'اعتُمد التقييم، ولا تصدر شهادة للحساب التجريبي';
  if (c?.skipped) return 'اعتُمد التقييم، ولم تصدر الشهادة لأن الإصدار التلقائي متوقف. تجد المشارك في «الشهادات» ضمن من لم تصدر شهاداتهم';
  if (c?.failed) return 'اعتُمد التقييم، وتعذّر إصدار الشهادة، وأُبلغ فريق التشغيل';
  return 'اعتُمد التقييم';
}

// بعد تأكيد الاسم: كل برنامج اعتُمد تقييمه الختامي بقرار ناجح ولا شهادة سارية له، تصدر شهادته الآن بقرار تقييمه نفسه، الأقدم أولًا.
// ما أُلغي أو عُلّق بعد آخر اعتماد (استرداد، أو إجراء يدوي، أو إعادة فتح جارية) يبقى كما هو: التأكيد لا يعيده ولا يصدر بدلًا منه
export async function issueAfterNameConfirm(participantId: string, by: string | null = null) {
  const recs = (must(await db.from('final_evaluations').select('program_id, decision, snapshot, status, decided_at')
    .eq('participant_id', participantId).eq('status', 'approved').order('decided_at', { ascending: true }), 'تعذّر التحقق من حال الشهادة') ?? []) as any[];
  let out: any = null;
  let failure: unknown = null;
  for (const rec of recs) {
    const decision = String(rec.decision || rec.snapshot?.decision || '');
    if (!passingDecision(decision)) continue;
    // تعذّر شهادة برنامج لا يحجب شهادة غيره، ويُرفع بعد إكمالها
    try {
      const last = Date.parse(rec.decided_at) || -Infinity;
      if ((await certsOfProgram(participantId, rec.program_id, ['suspended', 'revoked'])).some((c) => standsAfter(c, last))) continue;
      const r: any = await onFinalApproved(participantId, { decision, formula_version: rec.snapshot?.config_version ?? null, program_id: rec.program_id }, by);
      if (r && (r.serial || !out?.serial)) out = r;
    } catch (e) {
      failure = e;
      await alertOps('certificate_issue', { participant: participantId, message: String((e as Error)?.message || e).slice(0, 200) });
    }
  }
  // صدرت واحدة: يراها صاحبها الآن، والمتعذّرة أُبلغ بها التشغيل ويظهر صاحبها في «لم تصدر شهاداتهم»
  if (failure && !out) throw failure;
  return out;
}

// سبب تعليق إعادة الفتح كما يُخزَّن في revoke_reason: به يُفرَّق عن التعليق اليدوي، فلا يعيد الاعتماد غيره
const REOPEN_REASON = 'إعادة فتح التقييم الختامي: ';
const forReopen = (c: any) => String(c?.revoke_reason || '').startsWith(REOPEN_REASON);
// قاعدة heldCertificates نفسها: الإلغاء أو التعليق قائم بعد الاعتماد ما لم يثبت أنه قبله، فلا يُتجاوز عند الشك
const standsAfter = (c: any, last: number) => !(Date.parse(c.revoked_at) < last);

// إعادة فتح التقييم الختامي تعلّق شهادة برنامجه السارية حتى يُعتمد من جديد
export async function suspendForReopen(participantId: string, by: string, note: string, programId: string) {
  for (const c of await certsOfProgram(participantId, programId, ['valid'])) await setStatus(c.id, 'suspended', by, `${REOPEN_REASON}${note}`.slice(0, 500));
}

// الاسترداد يلغي الشهادة السارية أو المعلّقة (سياسة الاسترداد): ما صدر منها بعد الدفعة المستردة وحده، فاسترداد رسم برنامج ثانٍ
// لا يلغي شهادة الأول، ولو صُحّحت بعدها (firstIssued). وقت مجهول (للدفعة أو للشهادة) يلغي كما كان
export async function revokeForRefund(participantId: string, paidAt: string | null = null) {
  const certs = (must(await db.from('certificates').select('id, issued_at, snapshot').eq('participant_id', participantId).in('status', ['valid', 'suspended'])) ?? []) as any[];
  const paid = Date.parse(String(paidAt || ''));
  for (const c of certs) if (!(Date.parse(String(firstIssued(c) || '')) < paid)) await setStatus(c.id, 'revoked', 'creem', 'استرداد الرسوم');
}

// تغيير الحالة بأثره، والحالة المخزنة هي المطلوبة نفسها: تعذّر التعليق يفشل ولا يصير إلغاءً (D05)
async function setStatus(id: string, status: 'valid' | 'suspended' | 'revoked' | 'replaced', by: string, reason: string | null) {
  const patch: Body = status === 'valid' ? { status, revoked_at: null, revoked_by: null, revoke_reason: null }
    : { status, revoked_at: new Date().toISOString(), revoked_by: by, revoke_reason: reason };
  const { error } = await db.from('certificates').update(patch).eq('id', id);
  if (error) throw new Fail('تعذّر تحديث حالة الشهادة', 500, 'db_error');
  await audit('system', by, `certificate.${status}`, 'certificates', id, null, { reason });
}

// ── التحقق العام ──
const PUBLIC_LIMIT = 40; // طلبًا لكل عنوان في 10 دقائق

// التحقق العام يرد ما يُثبت الشهادة وحده: الاسم والبرنامج والدفعة والجهة وتاريخ الإصدار والرقم (والحالة خارجها)،
// بلا صورة توقيع ولا قرار تقييم ولا معادلة ولا لقطة كاملة
export function publicCertificate(s: any) {
  return {
    serial: s.serial, name_ar: s.name_ar, name_en: s.name_en || null,
    program_ar: s.program_ar, program_en: s.program_en || null, track_ar: s.track_ar || null,
    cohort_ar: s.cohort_ar || null, org: s.org?.name ? { name: s.org.name } : null, issued_at: s.issued_at,
  };
}

export async function verify(b: Body, ctx: { ip: string | null; ua: string | null }) {
  const serial = String(b.serial || '').trim().toUpperCase();
  if (ctx.ip) {
    const since = new Date(Date.now() - 10 * 60e3).toISOString();
    const { count } = await db.from('certificate_checks').select('id', { count: 'exact', head: true }).eq('ip', ctx.ip).gte('created_at', since);
    if ((count ?? 0) >= PUBLIC_LIMIT) throw new Fail('طلبات كثيرة، حاول بعد دقائق', 429, 'rate');
  }
  const valid = /^MI-LDR-[0-9]{4}-[0-9A-Z]{6}$/.test(serial);
  const { data: row } = valid
    ? await db.from('certificates').select('serial, status, snapshot, signature, issued_at, revoked_at, replaced_by, participants(is_demo)').eq('serial', serial).maybeSingle()
    : { data: null };
  // لا شيء من حساب العرض يتحقق كأصلي: صف قديم له (قبل حارس الإصدار) يُرد «غير موجود» كأي رقم لا شهادة له
  const c = isListed((row as any)?.participants) ? row as any : null;
  await db.from('certificate_checks').insert({ serial: valid ? serial : null, found: !!c, ip: ctx.ip, user_agent: ctx.ua });
  if (!c) return { success: true, found: false };
  const authentic = await checkCertificate(signed(c.snapshot), c.signature);
  let replacement = null;
  if (c.replaced_by) replacement = (await db.from('certificates').select('serial').eq('id', c.replaced_by).maybeSingle()).data?.serial || null;
  // D05: غير السارية تُعرض حالتها وحدها، بلا اسم ولا تفاصيل شخصية
  const shown = authentic && c.status === 'valid';
  return {
    success: true, found: true, authentic,
    status: authentic ? c.status : 'invalid',
    revoked_at: c.revoked_at, replacement,
    certificate: shown ? publicCertificate(c.snapshot) : null,
  };
}

// ── للمشارك ──
export async function mine(p: any) {
  // certificate الأحدث كما كان، وcertificates كل السارية (شهادة لكل برنامج)، الأحدث أولًا
  const rows = (must(await db.from('certificates').select('serial, status, snapshot, issued_at')
    .eq('participant_id', p.id).eq('status', 'valid').order('issued_at', { ascending: false }), 'تعذّر التحقق من شهادتك الآن') ?? []) as any[];
  const certificates = rows.map((c) => c.snapshot).filter(Boolean);
  return { success: true, certificate: certificates[0] || null, certificates, name_locked: !!p.name_locked_at };
}

// ── للإدارة ──
// السجل قائمة تشغيلية: حساب العرض خارجه، وحساب الاختبار فيه بشارته (is_test). وشهادات شخص بعينه تُعاد كلها.
// المؤشرات إحصاء: تُعدّ بمرشح الإحصاءات نفسه (forStats)، فلا يدخلها حساب العرض ولا حساب الاختبار
export async function list(b: Body) {
  const person = b.participant_id ? String(b.participant_id) : null;
  // counting-exempt: السجل يُصفّى بعد سطرين بـlisted، وشهادات شخص بعينه (participant_id) تُعاد كلها لملفه
  let q = db.from('certificates')
    .select('id, serial, status, issued_at, issued_by, revoked_at, revoked_by, revoke_reason, participant_id, name_ar:snapshot->>name_ar, name_en:snapshot->>name_en, org_id:snapshot->org->>id, org_name:snapshot->org->>name, program_ar:snapshot->>program_ar, participants!inner(is_demo, is_test)')
    .order('issued_at', { ascending: false }).limit(1000);
  if (person) q = q.eq('participant_id', person); else q = listed(q, 'participants');
  if (b.status) q = q.eq('status', String(b.status));
  if (b.organization_id) q = q.eq('snapshot->org->>id', String(b.organization_id));
  const [{ data }, { count }, counted] = await Promise.all([
    q,
    db.from('certificate_checks').select('id', { count: 'exact', head: true }),
    all((f, t) => forStats(db.from('participants').select('id, certificates!inner(status)')).order('id').range(f, t)),
  ]);
  const stats: Record<string, number> = { total: 0, valid: 0, suspended: 0, revoked: 0, replaced: 0 };
  for (const p of counted) for (const c of p.certificates || []) { stats.total += 1; stats[c.status] = (stats[c.status] || 0) + 1; }
  const certificates = (data || []).map(({ participants: p, ...c }: any) => ({ ...c, is_test: !!p?.is_test }));
  return { success: true, certificates, checks: count ?? 0, stats };
}

export async function get(b: Body) {
  const { data } = await db.from('certificates').select('*').eq('id', String(b.id)).maybeSingle();
  if (!data) throw new Fail('الشهادة غير موجودة', 404);
  const { data: checks } = await db.from('certificate_checks').select('created_at, found').eq('serial', data.serial).order('created_at', { ascending: false }).limit(20);
  return { success: true, certificate: data, checks: checks || [] };
}

// لا إصدار يدويًا أبدًا (D05): الاستثناء يُعالج داخل الختامي بحوكمته (التعديل الكبير بتوقيعين)
export async function issue(_a: Actor, _b: Body) {
  throw new Fail('تصدر الشهادة من اعتماد التقييم الختامي بقرار اجتاز أو اجتاز بملاحظات، لا يدويًا', 409, 'cert_from_final');
}

// من ظهر في «لم تصدر شهاداتهم» واسمه مؤكد (توقف الإصدار يوم اعتماده، أو تعذّر): تصدر شهادته من تقييمه المعتمد نفسه وبدفعة برنامجه،
// ولو انتقل بعده إلى برنامج آخر. ليس إصدارًا يدويًا: لا قرار ولا بيانات من المدير، وما أُلغي بعد الاعتماد لا يعود
export async function issueHeld(a: Actor, b: Body) {
  if (!isUuid(b.participant_id)) throw new Fail('المشارك غير موجود', 404);
  const r: any = await issueAfterNameConfirm(String(b.participant_id), a.email);
  if (!r) throw new Fail('لا شهادة تنتظر الإصدار لهذا المشارك. حدّث الصفحة', 409, 'cert_none_held');
  return { success: true, serial: r.serial || null, message: certificateNotice(r) };
}

// الإجراء اليدوي الوحيد: تعليق السارية أو إلغاء السارية والمعلّقة، بتعليل (وصلاحية super في index.ts)
export async function revoke(a: Actor, b: Body) {
  const reason = String(b.reason || '').trim().slice(0, 500);
  if (reason.length < 5) throw new Fail('سبب الإلغاء أو التعليق مطلوب');
  const to = b.suspend === true ? 'suspended' : 'revoked';
  const { data: c } = await db.from('certificates').select('id, status').eq('id', String(b.id)).maybeSingle();
  if (!c || !(to === 'suspended' ? ['valid'] : ['valid', 'suspended']).includes(c.status)) throw new Fail(to === 'suspended' ? 'تُعلَّق السارية وحدها' : 'الشهادة ليست سارية ولا معلّقة', 409);
  await setStatus(c.id, to, a.email, reason);
  return { success: true, status: to };
}

// استبدال شهادة سارية بإصدار جديد من البيانات الحالية: القديمة «استُبدلت» وتشير إلى الجديدة
async function replace(oldId: string, participantId: string, by: string, reason: string) {
  const { data: old } = await db.from('certificates').select('id, status, snapshot, issued_at').eq('id', oldId).maybeSingle();
  // برنامج القديمة يُعرف قبل أي كتابة، فلا تأخذ شهادة برنامج سابق دفعة برنامجه الحالي
  const o: any = old?.snapshot || {};
  const programId = old ? programOfCert(old as CertRow, (o.program_id ? null : (await pastOf([participantId])).get(participantId)) || NO_PAST) : null;
  must(await db.from('certificates').update({ status: 'replaced', revoked_at: new Date().toISOString(), revoked_by: by, revoke_reason: reason }).eq('id', oldId).eq('status', 'valid'));
  const { data: p } = await db.from('participants').select('*').eq('id', participantId).single();
  // التصحيح يحمل نوع الشهادة وقرارها وإصدار معادلتها من السابقة نفسها، فلا يصير التصحيح إصدارًا جديدًا
  const fresh = await insertCertificate(p, by, o.kind ? { decision: o.decision, formula_version: o.formula_version, program_id: programId as string } : null, { snapshot: o, program_id: programId, issued_at: old?.issued_at || null });
  if (fresh) await db.from('certificates').update({ replaced_by: fresh.id }).eq('id', oldId);
  return fresh;
}

const reasonOf = (b: Body, msg: string) => {
  const r = String(b.reason || '').trim().slice(0, 500);
  if (!r) throw new Fail(msg);
  return r;
};

// إعادة الإصدار لتصحيح الاسم أو البيانات
export async function reissue(a: Actor, b: Body) {
  const reason = reasonOf(b, 'سبب إعادة الإصدار مطلوب');
  const { data: old } = await db.from('certificates').select('id, status, participant_id').eq('id', String(b.id)).maybeSingle();
  if (!old || old.status !== 'valid') throw new Fail('تُعاد الشهادة السارية فقط', 409);
  const patch: Body = {};
  if (typeof b.name_ar === 'string' && b.name_ar.trim()) patch.full_name = b.name_ar.trim().slice(0, 120);
  if (typeof b.name_en === 'string') patch.name_en = b.name_en.trim().slice(0, 120) || null;
  if (Object.keys(patch).length) must(await db.from('participants').update(patch).eq('id', old.participant_id));
  const fresh = await replace(old.id, old.participant_id, a.email, reason);
  await audit('admin', a.email, 'certificate.reissue', 'certificates', old.id, null, { reason, replaced_by: fresh?.id, ...patch });
  return { success: true, certificate: fresh };
}

// إعادة إصدار كل الشهادات السارية لمشاركي جهة بإعدادها الحالي
export async function reissueOrg(a: Actor, b: Body) {
  const reason = reasonOf(b, 'سبب إعادة الإصدار مطلوب');
  const orgId = String(b.organization_id || '');
  const { data: ps } = await listed(db.from('participants').select('id').eq('organization_id', orgId));
  const ids = (ps || []).map((p: any) => p.id);
  if (!ids.length) return { success: true, count: 0 };
  // counting-exempt: شهادات معرّفات مشاركي الجهة المقروءة أعلاه بـlisted
  const { data } = await db.from('certificates').select('id, participant_id, org_id:snapshot->org->>id').eq('status', 'valid').in('participant_id', ids);
  // شهادة صدرت باسم جهته السابقة أو بلا جهة ليست من شهادات هذه الجهة، فلا يمسها إعدادها
  const certs = ((data || []) as any[]).filter((c) => c.org_id === orgId);
  let count = 0;
  for (const c of certs) { if (await replace(c.id, c.participant_id, a.email, reason)) count++; }
  await audit('admin', a.email, 'certificate.reissue-org', 'organizations', orgId, null, { reason, count });
  return { success: true, count };
}

// معاينة بالمصدر نفسه الذي يُصدر منه: إعداد عام أو برنامج أو جهة، باسم تجريبي.
// program_cert مسودة البرنامج، وcert مسودة الجهة؛ الغائب يُقرأ من المحفوظ.
// ونوعها نوع كل إصدار جديد (D05): «شهادة إتمام بنجاح» بقرار اجتاز، لا «شهادة مشاركة» القديمة
export async function preview(b: Body) {
  const [cfg, org, saved] = await Promise.all([settings(), orgRow(b.organization_id), programCert(b.program_id || await defaultProgramId())]);
  const draft = b.settings ? { ...cfg, ...cleanProfile(b.settings) } : cfg;
  const cert = b.cert ? cleanProfile(b.cert, true) : org?.cert;
  const prCert = b.program_cert ? cleanProfile(b.program_cert, true) : saved;
  const now = new Date().toISOString();
  return {
    success: true,
    certificate: {
      ...snapshotOf({
        serial: `MI-LDR-${now.slice(0, 4)}-SAMPLE`, issuedAt: now, name_ar: 'اسم المشارك كما في ملفه', name_en: 'Participant Name',
        track: { title_ar: 'القيادة من خلال الآخرين', title_en: 'Leading Through Others' }, start: now, end: now,
        org, profile: profileFor(draft, prCert, cert),
      }),
      kind: 'completion_success', decision: 'pass',
    },
  };
}

// معاينة الشهادة للحساب التجريبي (تصور الحساب التجريبي، المرحلة 1، القرار 6): القالب الحقيقي ببيانات الحساب نفسه (اسمه
// ومساره ودفعته) وعليه علامة «نموذج للعرض». لا رقم تسلسلي ولا رابط تحقق ولا توقيع ولا صف في certificates، فلا شيء
// تتحقق منه الصفحة العامة. للحساب التجريبي وحده، ولا تكتب شيئًا
export async function demoPreview(p: any) {
  if (!simulated(p)) throw new Fail('هذا متاح للحساب التجريبي فقط', 403, 'demo_only');
  const now = new Date().toISOString();
  const snap: any = await buildSnapshot(p, 'SAMPLE', now);
  return { success: true, certificate: { ...snap, serial: null, verify_url: null, sample: true, kind: 'completion_success', decision: 'pass' } };
}

// من اعتُمد تقييمه الختامي بنجاح ولا شهادة سارية أو معلّقة له: ينتظر تأكيد اسمه، أو حُجبت شهادته لتوقف الإصدار
// أو تعذّرها. يُعرض في لوحة الشهادات فلا يُحجب أحد بصمت. حساب العرض خارجه كبقية القوائم.
// ومن أُلغيت شهادته بعد آخر اعتماد له (استرداد الرسوم أو إلغاء يدوي) صدرت شهادته ثم أُلغيت عمدًا، فليس منهم،
// وحالها بسببها في سجل الشهادات: لا يُقال «لم تصدر» ولا يُدلّ على إصدار جديد يخالف الإلغاء. والإلغاء قبل آخر
// اعتماد (بقرار ختامي سابق مثلًا) لا يُخرجه، فذلك الاعتماد نفسه كان سيصدر شهادة جديدة لو كان الإصدار مفعّلًا
export async function heldCertificates() {
  const fe = await all((f, t) => listed(db.from('final_evaluations').select('participant_id, program_id, decision, decided_at, programs(name), participants!inner(full_name, name_confirmed_at, is_demo)')
    .eq('status', 'approved').in('decision', PASSING), 'participants').order('participant_id').order('program_id').range(f, t));
  if (!fe.length) return [];
  const ids = [...new Set(fe.map((r: any) => r.participant_id as string))];
  // counting-exempt: شهادات أصحاب الاعتماد الختامي المقروئين أعلاه بـlisted
  const rows = await allFor(ids, () => db.from('certificates').select('participant_id, status, issued_at, revoked_at, program_id:snapshot->>program_id, first_issued_at:snapshot->>first_issued_at').in('status', ['valid', 'suspended', 'revoked']));
  const past = await pastOf([...new Set(rows.filter((c: any) => !c.program_id).map((c: any) => c.participant_id as string))]);
  const certs = rows.map((c: any) => ({ ...c, program: programOfCert({ ...c, snapshot: { program_id: c.program_id, first_issued_at: c.first_issued_at } }, past.get(c.participant_id) || NO_PAST) }));
  // آخر اعتماد ناجح لكل مشارك في كل برنامج: من أنهى برنامجين يستحق شهادتين، وشهادة أحدهما لا تُخرجه من انتظار الأخرى
  const last = new Map<string, any>();
  const key = (r: any) => `${r.participant_id}|${r.program_id ?? ''}`;
  const at = (r: any) => Date.parse(r.decided_at) || -Infinity;
  for (const r of fe) if (!last.has(key(r)) || at(r) > at(last.get(key(r)))) last.set(key(r), r);
  // الملغاة تُخرجه ما لم يثبت أنها أُلغيت قبل آخر اعتماد، فلا يُدلّ على إصدار عند الشك. ومجهولة البرنامج تطابق أي برنامج
  const settled = (r: any) => certs.some((c: any) => c.participant_id === r.participant_id && [null, r.program_id].includes(c.program)
    && (c.status === 'valid' || c.status === 'suspended' || (c.status === 'revoked' && standsAfter(c, at(r)))));
  return [...last.values()].filter((r) => !settled(r)).map((r) => ({
    participant_id: r.participant_id, full_name: r.participants?.full_name, program: r.programs?.name || null, awaiting_name: !r.participants?.name_confirmed_at,
  }));
}

export async function settingsGet() {
  const [orgs, progs, held] = await Promise.all([
    db.from('organizations').select('id', { count: 'exact', head: true }).neq('cert', '{}'),
    db.from('programs').select('id', { count: 'exact', head: true }).neq('cert', '{}'),
    heldCertificates(),
  ]);
  // ما ستكتبه الشهادة إن تُرك حقل الساعات فارغًا: من أنشطة البرنامج الافتراضي
  const def = await journeyDefinition({});
  return { success: true, settings: await settings(), customized_orgs: orgs.count ?? 0, customized_programs: progs.count ?? 0, computed_hours: programHours(def.requirements), held };
}

export async function settingsSave(a: Actor, b: Body) {
  const s = b.settings || {};
  const row = { id: 1, enabled: s.enabled !== false, ...cleanProfile({ program_ar: '', program_en: '', hours: null, signatory: null, ...s }), updated_by: a.email, updated_at: new Date().toISOString() };
  must(await db.from('certificate_settings').upsert(row));
  await audit('admin', a.email, 'certificate.settings', 'certificate_settings', '1', null, { ...row, signatory: (row as any).signatory?.name || null });
  return { success: true, settings: row };
}
