// ════════════════════════════════════════════════════════════════
// المنظومة: بوابة المشارك من تطبيق القادة (قرار المالك 2026-12-01)
// ════════════════════════════════════════════════════════════════
// الانضمام باختيار صاحب الحساب، والبريد من جلسته لا من المتصفح. لا يُنسخ من بياناته شيء: دوال public.eco_* تكتب معرّفات
// الربط وحدها (ترحيل 20261201510000). الاستحقاق لا يُخزَّن: يُشتق من حالته في البرنامج وقت السؤال.
// قبل الترحيل لا توجد الدوال: ready:false فلا يظهر معيّن البوابة لأحد ولا يفشل شيء. والحساب التجريبي خارج المنظومة.
import { audit, CONFIG, db, Fail, hash, randomToken } from './core.ts';
import { approvalOf, inProgram, normalizeEmail, PLACEMENT_COLS } from './logic.js';
import { participantByEmail } from './account-emails.ts';
import { listed } from './counting.ts';
import { ecoEntitled, ecoHopOpen, ecoLinks, ecoTicketKey, ecoToolApps, ECO_CHALLENGE_RE, ECO_PROOF_RE, ECO_PROOF_TTL_MS, ECO_TICKET_RE, ECO_TOKEN_RE, ECO_VERIFIER_RE } from './eco.js';
import { SITES } from '../_shared/sites.js';

type Body = Record<string, any>;
const pub = () => (db as any).schema('public');
const OFF = { success: true, ready: false, member: false };
// العبور الذي تبدؤه الوجهة (5أ) يُفتح من هنا أداةً أداة: المصدر لا يسلكه إلا لوجهة مذكورة هنا، بعد أن يصل إصدارها الذي يفهمه إلى الإنتاج.
// فارغة الآن: الأدوات كلها تعبر بالتذكرة المباشرة كما كانت، وإفراغها يعيد ذلك في لحظة.
// والقائمة يفرضها الخادم نفسه لا الواجهة وحدها (ecoHopOpen في eco.js): عنوان المصدر (origin) والتذكرة المربوطة (issueTicket)
// لا يُجابان إلا لوجهة مذكورة هنا، فرابط «#eco-go=» مصنوع باليد لا يسلك المسار قبل فتحه.
// ومن تُذكر هنا لا يُعبر إليها بعدها إلا بالتذكرة المربوطة: غير المربوطة لا تُصدر إليها ولا تُستبدل فيها (5ب).
// الدوال الأربع تأخذ القائمة معاملًا أخيرًا قيمته هذه القائمة، ولا يمرره موزّع الأفعال (index.ts): للاختبار وحده، بلا دالة تغيّر القائمة.
const ECO_HOP = new Set<string>();

// من فُتحت رحلته (معتمد المسار أو مبدئي) وهو داخل البرنامج: قاعدة بوابة البرنامج نفسها (index.ts)، من تسكيناته لا من حالته وحدها
async function eligibleNow(p: any): Promise<boolean> {
  if (!inProgram(p.status)) return false;
  const { data, error } = await db.from('placements').select(PLACEMENT_COLS).eq('participant_id', p.id);
  return !error && approvalOf(data || []).opened;
}

// الأدوات الممنوحة للحساب الآن من سجل المنح (eco_grants، المرحلة 6أ). قبل ترحيله لا توجد الدالة: لا منحة، والاستحقاق من البرنامج وحده
async function grantsOf(email: string): Promise<string[]> {
  const { data, error } = await pub().rpc('eco_granted', { p_email: email });
  return !error && Array.isArray(data) ? data.filter((k: unknown) => typeof k === 'string') : [];
}

function shape(p: any, s: any, eligible: boolean, granted: string[]) {
  return { success: true, ready: true, member: s?.member === true, joined_at: s?.joined_at || null, eligible, granted,
    found: Object.fromEntries(Object.entries(s?.found || {}).map(([k, v]) => [k, v === true])),
    links: Array.isArray(s?.links) ? s.links : [],
    // أدوات المنظومة الموصولة من سجلها (eco_apps). قبل ترحيل السجل لا تأتي، فيعرض التطبيق قائمته المبنية.
    // ومع كل أداة hop كما في حال الأدوات (toolShape): هل أذن الخادم بالعبور الذي تبدؤه الوجهة إليها. عنوانها يأتي من السجل نفسه
    ...(Array.isArray(s?.apps) ? { apps: s.apps.map((a: any) => ({ ...a, hop: ECO_HOP.has(a?.key) })) } : {}) };
}

export async function state(p: any) {
  if (p?.is_demo || !p?.email) return OFF;
  const { data, error } = await pub().rpc('eco_member_state', { p_email: p.email });
  if (error) return OFF;
  return shape(p, data, await eligibleNow(p), await grantsOf(p.email));
}

export async function join(p: any, b: Body) {
  if (p?.is_demo) throw new Fail('الحساب التجريبي لا ينضم إلى المنظومة', 400, 'demo');
  if (!p?.email || !p.email_verified_at) throw new Fail('وثّق بريدك أولًا ثم ادخل المنظومة', 403, 'unverified');
  const { data, error } = await pub().rpc('eco_join', { p_email: p.email, p_app: 'leaders', p_ref: String(p.id), p_links: ecoLinks(b.links) });
  if (error) throw new Fail('تعذّر الدخول إلى المنظومة الآن، حاول بعد قليل', 503, 'busy');
  await audit('participant', p.id, 'eco.join', 'eco_members', null, null, { links: data?.links || [] });
  return shape(p, data, await eligibleNow(p), await grantsOf(p.email));
}

export async function leave(p: any) {
  if (p?.is_demo || !p?.email) throw new Fail('لا عضوية لهذا الحساب', 400, 'demo');
  const { data, error } = await pub().rpc('eco_leave', { p_email: p.email });
  if (error) throw new Fail('تعذّر الخروج من المنظومة الآن، حاول بعد قليل', 503, 'busy');
  await audit('participant', p.id, 'eco.leave', 'eco_members', null);
  return shape(p, data, await eligibleNow(p), await grantsOf(p.email));
}

// ── العبور بين الأدوات (المرحلة 2، ترحيل 20261201520000) ──
// التذكرة عشوائية (32 بايت) عمرها 60 ثانية ولمرة واحدة، ولأداة بعينها. تُحفظ بصمتها وحدها، ونصها يذهب إلى صاحب الجلسة
// ليحمله في جزء الرابط بعد # فلا يصل خادمًا ولا سجلًا. الاستحقاق يُحسب هنا من حالته في البرنامج وبوابة الأداة، لا من الطلب.
const TICKET_FAIL: Record<string, [string, number]> = {
  not_member: ['ادخل المنظومة أولًا', 403], disconnected: ['هذه المنصة غير موصولة بالمنظومة الآن', 409], no_sso: ['تُفتح هذه الأداة بدخولها المعتاد', 409],
  not_entitled: ['هذه المنصة ليست مفتوحة لك بعد', 403], rate: ['محاولات كثيرة. انتظر قليلًا ثم حاول', 429],
};

// تعذّر العبور يُكتب سطرًا في سجل الدالة بلا هوية (المرحلة 7، قرار المالك 2026-12-03): الخطوة والأداة والسبب وحدها.
// لا بريد ولا معرّف ولا تذكرة ولا عنوان، فيُعرف أين يتعثر العبور ولا يُعرف من تعثر. والأداة من قائمة معروفة أو «other».
const note = (step: 'ticket' | 'redeem', app: string, why: string) => console.log(JSON.stringify({ eco: step, app: ECO_REDEEM[app] ? app : 'other', ok: false, why }));

// الربط بمتصفح الوجهة (المرحلة 5أ، بلا تغيير في القاعدة): الطلب قد يحمل challenge، وهي بصمة سر يبقى في متصفح الوجهة.
// عندها تُحفظ بصمة «التذكرة.challenge» بدل بصمة التذكرة وحدها، فلا تُستبدل إلا بالسر نفسه (redeem). بلا challenge كما كانت.
function challengeOf(b: Body): string | null {
  if (b.challenge === undefined || b.challenge === null) return null;
  if (typeof b.challenge !== 'string' || !ECO_CHALLENGE_RE.test(b.challenge)) throw new Fail('طلب عبور غير صالح', 400, 'invalid');
  return b.challenge;
}
// بصمة السر كما يحسبها متصفح الوجهة: SHA-256 بترميز base64url بلا حشو
async function challengeFrom(verifier: string): Promise<string> {
  const buf = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...buf)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// إصدار التذكرة واحد للطريقين (من القادة بجلسة المشارك، ومن أداة بجلسة دخولها): الحال، ثم الاستحقاق، ثم الإصدار وحدّه في القاعدة،
// ثم سطر السجل. يختلف الطريقان في من يُحسب استحقاقه (eligible) وباسم من يُكتب السجل (actor) وما يُكتب معه (meta) فقط.
async function issueTicket(email: string, app: string, b: Body, eligible: () => Promise<boolean>, actor: ['participant' | 'system', string], meta: Record<string, string>, hop: Set<string>) {
  try { return await issue(email, app, b, eligible, actor, meta, hop); }
  catch (e: any) { note('ticket', app, String(e?.code || 'error')); throw e; }
}
async function issue(email: string, app: string, b: Body, eligible: () => Promise<boolean>, actor: ['participant' | 'system', string], meta: Record<string, string>, hop: Set<string>) {
  const challenge = challengeOf(b);
  // التذكرة المربوطة لوجهة لم يُفتح عبورها بعد لا تُصدر، بالرفض العام نفسه وقبل أي قراءة. وغير المربوطة كما كانت
  if (challenge && !ecoHopOpen(hop, app)) throw new Fail('تعذّر العبور الآن', 400, 'eco_failed');
  // والعكس بعد فتح الوجهة (5ب): لا تُصدر إليها تذكرة غير مربوطة. لا يطلبها إلا تبويب قديم فُتح قبل الفتح، فيُقال له أن يحدّث صفحته
  if (!challenge && ecoHopOpen(hop, app)) throw new Fail('حدّث الصفحة ثم اعبر من جديد', 409, 'eco_refresh');
  const { data: st, error: e1 } = await pub().rpc('eco_member_state', { p_email: email });
  if (e1) throw new Fail('تعذّر العبور الآن، حاول بعد قليل', 503, 'busy');
  const gate = (st?.apps || []).find((a: any) => a.key === app)?.gate;
  const raw = randomToken();
  const { data, error } = await pub().rpc('eco_ticket_issue', { p_email: email, p_app: app, p_hash: await hash(ecoTicketKey(raw, challenge)), p_entitled: ecoEntitled(gate, await eligible()) || (await grantsOf(email)).includes(app) });
  if (error) throw new Fail('تعذّر العبور الآن، حاول بعد قليل', 503, 'busy');
  if (!data?.ok) { const [msg, code] = TICKET_FAIL[data?.reason] || ['تعذّر العبور الآن', 400]; throw new Fail(msg, code, `eco_${data?.reason || 'failed'}`); }
  await audit(actor[0], actor[1], 'eco.ticket', 'eco_tickets', null, null, meta);
  return { success: true, ticket: raw, url: data.url };
}

export async function ticket(p: any, b: Body, hop: Set<string> = ECO_HOP) {
  if (p?.is_demo || !p?.email) throw new Fail('الحساب التجريبي لا يعبر إلى المنصات', 400, 'demo');
  // شرط الانضمام نفسه (join): بريد موثق. تعديل البريد من الإدارة يصفّر توثيقه، فلا يعبر به أحد إلى أداة قبل أن يوثقه صاحبه
  if (!p.email_verified_at) throw new Fail('وثّق بريدك أولًا ثم اعبر إلى المنصة', 403, 'unverified');
  const app = String(b.app || '');
  if (!/^[a-z][a-z0-9_]{1,30}$/.test(app) || app === 'leaders') throw new Fail('منصة غير معروفة', 400, 'invalid');
  return issueTicket(p.email, app, b, () => eligibleNow(p), ['participant', p.id], { app }, hop);
}

// الاستبدال تطلبه الأداة نفسها بلا جلسة: التذكرة هي الإثبات. الرد واحد عند أي فشل (ok:false) فلا يُعرف منه سببه.
// المخطِّط: دخول لحساب قائم معتمد، وللمستحق بلا حساب يُنشأ حساب معتمد (قرار المالك 2026-12-01).
// SSPDF: لا اعتماد حسابات فيه (صاحب الحساب ينشئ مشروعه ويدعو من يشاء): دخول لحساب قائم، وللمستحق بلا حساب يُنشأ حساب دخول.
// الأدوات التي تستبدل التذكرة، ودالة حال الحساب لكل منها. أداة جديدة تستقبل التذاكر تُضاف هنا مع دالتها
const ECO_REDEEM: Record<string, string> = { planner: 'eco_planner_account', sspdf: 'eco_auth_account' };

export async function redeem(b: Body, hop: Set<string> = ECO_HOP) {
  const raw = String(b.ticket || ''), app = String(b.app || '');
  const fail = (why: string) => { note('redeem', app, why); return { success: true, ok: false }; };
  if (!ECO_TICKET_RE.test(raw) || !ECO_REDEEM[app]) return fail('shape');
  // التذكرة المربوطة تُستبدل بسرها: تُحسب بصمته هنا ويُبحث ببصمة «التذكرة.البصمة». بلا سر يُبحث كما كان،
  // فالمربوطة بلا سرها أو بسر غيره لا توجد أصلًا، والرد واحد.
  const hasV = b.verifier !== undefined && b.verifier !== null;
  if (hasV && (typeof b.verifier !== 'string' || !ECO_VERIFIER_RE.test(b.verifier))) return fail('verifier');
  // وجهة فُتح عبورها لا تستبدل إلا بسر متصفحها (5ب): تذكرة بلا سر لا تُبحث أصلًا، ولو صدرت قبل الفتح بثوانٍ. والرد واحد
  if (!hasV && ecoHopOpen(hop, app)) return fail('unbound');
  const key = ecoTicketKey(raw, hasV ? await challengeFrom(b.verifier) : null);
  const { data: t, error } = await pub().rpc('eco_ticket_redeem', { p_hash: await hash(key), p_app: app });
  if (error || !t?.ok || !t.email) return fail(error ? 'busy' : 'ticket');
  const account = async () => (await pub().rpc(ECO_REDEEM[app], { p_email: t.email, p_entitled: t.entitled === true })).data;
  let acct = await account();
  if (acct === 'create') {
    const { error: ce } = await (db as any).auth.admin.createUser({ email: t.email, email_confirm: true });
    if (ce) { console.error('eco.redeem: create user failed', ce.message); return fail('create'); }
    acct = await account();
  }
  if (acct !== 'approved' && acct !== 'exists') return fail('account');
  const { data: link, error: le } = await (db as any).auth.admin.generateLink({ type: 'magiclink', email: t.email });
  const token_hash = link?.properties?.hashed_token;
  if (le || !token_hash) { console.error('eco.redeem: link failed', le?.message); return fail('link'); }
  await audit('system', t.email, 'eco.redeem', 'eco_tickets', null, null, { app });
  return { success: true, ok: true, token_hash };
}

// لمن هذه التذكرة؟ (علاج التباس الهوية، قرار المالك 2026-12-06، ترحيل 20261206130000)
// تسأله الوجهة حين تصلها تذكرة وفيها جلسة قائمة: التذكرة والجلسة معًا الإثبات، ولا تُحرق التذكرة.
// same: التذكرة للحساب الداخل نفسه. وإن اختلفا يُعاد بريد صاحب التذكرة لحاملها وحده (وهو قادر على الدخول بها أصلًا)
// ليُعرض عليه الخيار. أي نقص (شكل، جلسة، تذكرة منتهية، دالة غائبة قبل الترحيل) جوابه واحد: known:false، فتبقى الجلسة القائمة.
const UNKNOWN = { success: true, known: false };
export async function whose(b: Body, hop: Set<string> = ECO_HOP) {
  const raw = String(b.ticket || ''), app = String(b.app || '');
  if (!ECO_TICKET_RE.test(raw) || !ECO_REDEEM[app]) return UNKNOWN;
  const hasV = b.verifier !== undefined && b.verifier !== null;
  if (hasV && (typeof b.verifier !== 'string' || !ECO_VERIFIER_RE.test(b.verifier))) return UNKNOWN;
  if (!hasV && ecoHopOpen(hop, app)) return UNKNOWN;
  const u = await toolUser({ from: app, access_token: b.access_token });
  if (!u) return UNKNOWN;
  const key = ecoTicketKey(raw, hasV ? await challengeFrom(b.verifier) : null);
  const { data, error } = await pub().rpc('eco_ticket_owner', { p_hash: await hash(key), p_app: app });
  const owner = !error && typeof data === 'string' ? data.trim().toLowerCase() : '';
  if (!owner) return UNKNOWN;
  return owner === u.email ? { success: true, known: true, same: true } : { success: true, known: true, same: false, email: owner };
}

// عنوان أداة من سجل المنظومة (المرحلة 5أ): تسأله الوجهة بلا جلسة لتعيد متصفحها إلى المصدر بطلب العبور، فلا يؤخذ العنوان
// من الرابط. للأدوات التي تصدر التذاكر أو تستبدلها وحدها، وغير الموصولة وغير المعروفة null. لا بيانات شخصية هنا.
// المصدر سجل المنظومة نفسه (eco_apps) الذي يأتي منه عنوان التذكرة، وإن تعذّرت قراءته فعنوان الأداة الثابت (_shared/sites.js).
// والقادة مصدر للعبور أيضًا (المرحلة 5ب): يصدر التذاكر بجلسة المشارك ولا يستبدلها، فيُجاب عن عنوانه بالقاعدة نفسها.
// والوجهة ترسل مفتاحها هي (to): لا يُجاب عن العنوان إلا لوجهة في قائمة الإذن، وغيرها null كالأداة غير المعروفة، فتبقى حيث هي.
const ECO_SOURCE = 'leaders';
export async function origin(b: Body, hop: Set<string> = ECO_HOP) {
  const app = String(b.app || '');
  if (!ECO_REDEEM[app] && app !== ECO_SOURCE) return { success: true, url: null };
  if (!ecoHopOpen(hop, typeof b.to === 'string' ? b.to : '') || b.to === app) return { success: true, url: null };
  const { data, error } = await pub().from('eco_apps').select('url, connected').eq('key', app).maybeSingle();
  if (error) return { success: true, url: (SITES as Record<string, string>)[app] || null };
  return { success: true, url: data?.connected === true && /^https:\/\//.test(String(data.url || '')) ? String(data.url) : null };
}

// ── من داخل الأدوات (المرحلة 2 د3، قرار المالك 2026-12-01) ──
// الأداة لا تحمل جلسة القادة: إثباتها جلسة الدخول نفسها التي يحملها متصفحها (Supabase Auth)، يتحقق منها الخادم ويأخذ البريد منها
// لا من الطلب. البريد غير الموثق لا يعبر. الاستحقاق يُحسب هنا كما يُحسب من القادة: من حساب المشارك بالبريد نفسه إن وُجد.
// العبور إلى القادة نفسه لا يدخل هنا: يظهر رابطًا عاديًا ويُفتح بدخوله المعتاد.
export async function toolUser(b: Body): Promise<{ email: string; id: string } | null> {
  const from = String(b.from || ''), tok = String(b.access_token || '');
  if (!ECO_REDEEM[from] || !ECO_TOKEN_RE.test(tok)) return null;
  const { data, error } = await (db as any).auth.getUser(tok);
  const u = data?.user;
  if (error || !u?.id || !u.email || !u.email_confirmed_at) return null;
  return { email: normalizeEmail(u.email), id: String(u.id) };
}
// حساب القادة بالبريد نفسه: هل له حساب أصلًا، وهل اعتُمد مساره (الاستحقاق). بالمساعد الواحد كالدخول: البريد مطبَّع،
// والبريد البديل يدل على حسابه (account-emails.ts)
async function toolAccount(email: string): Promise<{ known: boolean; eligible: boolean }> {
  const p = await participantByEmail(email, 'id, status', listed);
  return p ? { known: true, eligible: await eligibleNow(p) } : { known: false, eligible: false };
}
const NO_TOOL = { success: true, ready: false, member: false };
// invite: ليس عضوًا بعد، فتُعرض عليه المنظومة من داخل الأداة. الهوية مفتوحة (قرار المالك 2026-12-05، يعكس قرار 2026-12-02):
// كل صاحب بريد موثق في أداة يدخل المنظومة منها، له حساب في القادة أو لا، واشتراك كل منصة شأنها هي.
const toolShape = (s: any, from: string, acct: { known: boolean; eligible: boolean }, granted: string[]) => ({ success: true, ready: true, member: s?.member === true,
  invite: s?.member !== true, apps: ecoToolApps(s?.apps, s?.found, s?.links, from, acct.eligible, granted).map((a: any) => ({ ...a, hop: ECO_HOP.has(a.key) })) });

export async function toolState(b: Body) {
  const u = await toolUser(b);
  if (!u) return NO_TOOL;
  const { data, error } = await pub().rpc('eco_member_state', { p_email: u.email });
  if (error) return NO_TOOL;
  // proof: إثبات هوية صاحب الجلسة لرابط القادة (sealProof). إن تعذّر صنعه لا يأتي، والرابط يبقى عاديًا كما كان
  const proof = await sealProof(u.email, String(b.from)).catch(() => null);
  return { ...toolShape(data, String(b.from), await toolAccount(u.email), await grantsOf(u.email)), ...(proof ? { proof } : {}) };
}

export async function toolJoin(b: Body) {
  const u = await toolUser(b);
  if (!u) throw new Fail('سجّل الدخول أولًا ثم ادخل المنظومة', 401, 'eco_auth');
  const from = String(b.from);
  const acct = await toolAccount(u.email);
  // الانضمام من الأداة لكل صاحب جلسة دخول موثقة البريد فيها (toolUser): هويته بريده، ولا يُشترط حساب في القادة
  const { data, error } = await pub().rpc('eco_join', { p_email: u.email, p_app: from, p_ref: u.id, p_links: [] });
  if (error) throw new Fail('تعذّر الدخول إلى المنظومة الآن، حاول بعد قليل', 503, 'busy');
  await audit('system', u.email, 'eco.join', 'eco_members', null, null, { from });
  return toolShape(data, from, acct, await grantsOf(u.email));
}

export async function toolTicket(b: Body, hop: Set<string> = ECO_HOP) {
  const u = await toolUser(b);
  if (!u) throw new Fail('سجّل الدخول أولًا', 401, 'eco_auth');
  const from = String(b.from), app = String(b.app || '');
  if (!ECO_REDEEM[app] || app === from) throw new Fail('منصة غير معروفة', 400, 'invalid');
  return issueTicket(u.email, app, b, async () => (await toolAccount(u.email)).eligible, ['system', u.email], { app, from }, hop);
}

// ── القادة وجهة (المرحلة 3 من علاج التباس الهوية، قرار المالك 2026-12-06) ──
// القادة لا يُدخل بتذكرة من أداة أبدًا. الأداة تحمل إلى رابطه إثباتًا معتمًا (AES-GCM بمفتاح مشتق من ملح الخادم) فيه بريد
// صاحب جلستها ووقت انتهائه (عشر دقائق) واسم الأداة. لا يُخزَّن ولا يُحرق: لا يفتح شيئًا، فإعادته لا تضر.
// يُقرأ بطريقين: بلا جلسة (from) يُعاد البريد لحامله ليُعبأ به حقل الدخول المعتاد، وبجلسة مشارك (fromMe) يُقارن بحسابه.
// أي نقص (شكل، انتهاء، عبث، مفتاح) جوابه واحد: known:false، فيبقى القادة كما هو بلا كلمة.
const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (t: string) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function proofKey(): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('eco-proof:' + CONFIG.pepper));
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
export async function sealProof(email: string, from: string, now = Date.now()): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new TextEncoder().encode(JSON.stringify({ e: email, f: from, x: now + ECO_PROOF_TTL_MS }));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await proofKey(), body));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv); out.set(ct, iv.length);
  return b64u(out);
}
export async function openProof(token: unknown, now = Date.now()): Promise<{ email: string; from: string } | null> {
  if (typeof token !== 'string' || !ECO_PROOF_RE.test(token)) return null;
  try {
    const all = unb64u(token);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await proofKey(), all.slice(12));
    const v = JSON.parse(new TextDecoder().decode(plain));
    if (typeof v?.e !== 'string' || !v.e || typeof v.f !== 'string' || !ECO_REDEEM[v.f] || typeof v.x !== 'number' || v.x <= now || v.x > now + ECO_PROOF_TTL_MS) return null;
    return { email: normalizeEmail(v.e), from: v.f };
  } catch { return null; }
}
export async function from(b: Body) {
  const pr = await openProof(b.proof);
  return pr ? { success: true, known: true, email: pr.email, from: pr.from } : UNKNOWN;
}
// same: الإثبات لحساب المشارك الداخل نفسه (ببريده أو ببريده البديل). وإن اختلفا يُعاد بريد الإثبات لحامله ليُعرض عليه الخيار
export async function fromMe(p: any, b: Body) {
  const pr = await openProof(b.proof);
  if (!pr) return UNKNOWN;
  if (p?.email && normalizeEmail(p.email) === pr.email) return { success: true, known: true, same: true };
  const other = p?.is_demo ? null : await participantByEmail(pr.email, 'id, status', listed);
  return other && String(other.id) === String(p?.id) ? { success: true, known: true, same: true } : { success: true, known: true, same: false, email: pr.email, from: pr.from };
}
