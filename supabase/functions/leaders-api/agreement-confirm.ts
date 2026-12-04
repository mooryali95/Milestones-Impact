// ════════════════════════════════════════════════════════════════
// تأكيد المدير لاتفاق التعلم (L-13 المرحلة 2، اعتمده المالك 2026-12-03)
// ════════════════════════════════════════════════════════════════
// اختياري دائمًا: البند يكتمل بالتسليم وحده، ولا شيء هنا يدخل في بوابة أو تقدم. بريد واحد برابط بلا دخول،
// وإعادة إرسال واحدة يطلبها المشارك، ولا تذكيرات. التأكيد يمنح 10 نقاط مرة واحدة (قيد سجل النقاط الفريد).
// الحد الأدنى: بريد المدير للإرسال وحده، يُمحى مع بصمة الرمز عند التأكيد وعند انقضاء الرابط وعند تعذّر الإرسال. الرمز لا يُخزَّن،
// بصمته وحدها، فلا يُقرأ الملخص بالرابط بعد التأكيد. اسم المدير يبقى بعد التأكيد وحده، لأن البطاقة تعرضه «أكّده مديرك (الاسم)».
import { audit, CONFIG, db, Fail, hash, mailButton, must, randomToken, sendMail } from './core.ts';
import { bdi, mailNote, mailShell, mailText, mailTitle } from '../_shared/mail.ts';
import { award, cohortStartOf } from './participant.ts';
import { simulated } from './counting.ts';
import { visibilityOfParticipant } from './visibility.ts';
import { isEmail, normalizeEmail } from './logic.js';
import { AGREEMENT_KEY, agreementSummary, CONFIRM_DAYS, CONFIRM_MAX_SENDS, CONFIRM_POINTS, confirmState, raterBehaviors, raterSeesAgreement, reviewAr } from './learning-agreement.js';

type Body = Record<string, any>;
const T = 'agreement_confirmations';

export async function confirmOn(pid: string) {
  const v: any = await visibilityOfParticipant(pid).catch(() => null);
  return v?.par_agreement_manager !== false;
}

// انقضى الرابط بلا تأكيد: يُمحى الاسم والبريد والبصمة، ويبقى العدد ليُعرف أن الإعادة استُعملت
async function purgeExpired(row: any) {
  if (!row || row.confirmed_at || !(row.manager_email || row.token_hash || row.manager_name) || (row.expires_at && Date.parse(row.expires_at) > Date.now())) return row;
  const gone = { manager_name: null, manager_email: null, token_hash: null };
  await db.from(T).update(gone).eq('participant_id', row.participant_id).is('confirmed_at', null);
  return { ...row, ...gone };
}

// ملخص الاتفاق للمدير (البريد وصفحة /agree): الموعد بتاريخ يفهمه، لا «الأسبوع 6» من تقويم لا يعرفه
async function summaryFor(p: any, answers: unknown) {
  const s = agreementSummary(answers);
  return { ...s, review: s.review ? reviewAr(s.review, await cohortStartOf(p).catch(() => null)) : '' };
}
// نص متعدد الأسطر في البريد: كل سطر فقرة مرمّزة وحده، فلا يلتصق السلوكان في سطر واحد
const paras = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => mailText(bdi(l))).join('');

// المدير المرشح من تقدير 360 إن وُجد: يقترحه النموذج للمشارك نفسه، ولا يُرسل شيء بلا نقرته
async function managerSuggestion(pid: string) {
  const { data } = await db.from('raters').select('full_name, email').eq('participant_id', pid).eq('relation', 'manager').not('email', 'is', null).order('invited_at', { ascending: false }).limit(1);
  const r: any = (data || [])[0];
  return r?.email ? { name: r.full_name || '', email: r.email } : null;
}

/** ما تعرضه البطاقة: الحالة بلا بريد المدير ولا رمز، والاقتراح من 360 قبل أول إرسال */
export async function confirmFor(p: any) {
  if (!(await confirmOn(p.id))) return { enabled: false };
  const row = await purgeExpired(must(await db.from(T).select('*').eq('participant_id', p.id).maybeSingle()));
  const st: any = confirmState(row);
  return { enabled: true, points: CONFIRM_POINTS, ...st, ...(st.can_send ? { suggest: await managerSuggestion(p.id).catch(() => null) } : {}) };
}

/** حالة التأكيد لعدة مشاركين (لوحة الإدارة): التاريخ وحده */
export async function confirmedMany(ids: string[]): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const { data } = await db.from(T).select('participant_id, confirmed_at').in('participant_id', ids).not('confirmed_at', 'is', null);
  return Object.fromEntries(((data || []) as any[]).map((r) => [r.participant_id, r.confirmed_at]));
}

/** السلوكان لمقيّم الأثر (المرحلة 3): من الاتفاق المسلَّم وقت العرض، لخانة المدير في pre وpost وحدها (raterSeesAgreement)، وإلا [].
 *  ولا يراهما زميل أعلى يشغل خانة المدير (no_manager = senior): أُخبر المشارك أن «مديرك» وحده يراهما (RATER_SHARE_AR) */
export async function behaviorsFor(r: { participant_id: string; relation?: string | null; phase?: string | null }): Promise<string[]> {
  if (!r?.participant_id || !raterSeesAgreement(r)) return [];
  const { data: who, error } = await db.from('participants').select('no_manager').eq('id', r.participant_id).maybeSingle();
  if (error || !who || (who as any).no_manager === 'senior') return [];
  const { data } = await db.from('model_submissions').select('status, answers, learning_models!inner(key)')
    .eq('participant_id', r.participant_id).eq('learning_models.key', AGREEMENT_KEY).neq('status', 'draft').limit(1);
  const sub: any = (data || [])[0];
  return sub ? raterBehaviors(sub.answers) : [];
}

export function confirmMail(manager: string, who: string, s: { behaviors: string; manager: string; review: string }, link: string) {
  return mailShell(mailTitle`اتفاق تعلم من ${who}`,
    mailText(`${manager ? `أهلًا ${bdi(manager)}،` : 'أهلًا،'} اتفق معك ${bdi(who)} على ما سيطبقه في عمله من برنامج القادة، وما تقدمه له من دعم.`)
    + mailText('السلوكان:') + paras(s.behaviors) + (s.manager ? mailText('دعمك:') + paras(s.manager) : '') + (s.review ? mailText(`موعد المراجعة: ${bdi(s.review)}`) : '')
    + mailButton(link, 'أوافق على دعم هذا الاتفاق')
    + mailNote(`نقرة واحدة بلا تسجيل دخول، والرابط صالح ${CONFIRM_DAYS} يومًا. إن لم يكن هذا الاتفاق معك فتجاهل الرسالة.`),
    { family: 'capstone', preheader: `${who} يطلب تأكيدك لاتفاق التعلم`, footnote: '' });
}

/** إرسال الرابط للمدير، أو إعادته مرة واحدة. لا يغيّر حالة البند ولا نقاط التسليم */
export async function invite(p: any, b: Body) {
  if (!(await confirmOn(p.id))) throw new Fail('تأكيد المدير غير متاح في برنامجك', 403, 'off');
  const sub = must(await db.from('model_submissions').select('id, status, answers, learning_models!inner(key)').eq('participant_id', p.id).eq('learning_models.key', AGREEMENT_KEY).maybeSingle()) as any;
  if (!sub || sub.status === 'draft') throw new Fail('سلّم الاتفاق أولًا، ثم أرسله لمديرك', 409, 'not_submitted');
  const email = normalizeEmail(String(b.email || ''));
  if (!isEmail(email)) throw new Fail('اكتب بريد مديرك صحيحًا', 400, 'email');
  if (normalizeEmail(p.email || '') === email) throw new Fail('اكتب بريد مديرك لا بريدك', 400, 'self');
  const name = String(b.name || '').trim().slice(0, 120) || null;
  const read = must(await db.from(T).select('*').eq('participant_id', p.id).maybeSingle()) as any;
  // نسخة من الصف كما قُرئ قبل الحجز، يُرد إليها إن تعذّر الإرسال
  const row = read ? { ...read } : null;
  if (row?.confirmed_at) throw new Fail('أكّد مديرك الاتفاق من قبل', 409, 'done');
  const sent = Number(row?.sent_count || 0);
  if (sent >= CONFIRM_MAX_SENDS) throw new Fail('أُرسل الرابط مرتين، فلا إعادة بعدهما', 409, 'resend_used');
  const token = randomToken();
  const tokenHash = await hash(token);
  const now = new Date();
  const expires = new Date(now.getTime() + CONFIRM_DAYS * 864e5).toISOString();
  // رمز جديد مع كل إرسال: الرابط السابق يبطل. الحجز ذري قبل الإرسال: الأول إدراج يرفضه المفتاح إن سبقه طلب موازٍ،
  // والإعادة تحديث مشروط بالعدد المقروء، فطلبان متزامنان لا يرسلان بريدين بعدّ واحد
  const rec = { submission_id: sub.id, manager_name: name, manager_email: email, token_hash: tokenHash, sent_count: sent + 1, sent_at: now.toISOString(), expires_at: expires };
  const busy = () => new Fail('يُرسل الرابط الآن من طلب آخر، حدّث الصفحة بعد لحظة', 409, 'busy');
  if (!row) {
    const ins = await db.from(T).insert({ participant_id: p.id, ...rec });
    if (ins.error?.code === '23505') throw busy();
    must(ins);
  } else {
    const { data, error } = await db.from(T).update(rec).eq('participant_id', p.id).eq('sent_count', sent).is('confirmed_at', null).select('participant_id');
    if (error) throw new Fail(error.message, 500);
    if (!(data || []).length) throw busy();
  }
  await audit('participant', p.email, sent ? 'agreement.resend' : 'agreement.invite', T, p.id, null, {});
  if (!simulated(p)) {
    try {
      await sendMail(email, `اتفاق تعلم من ${p.full_name || 'مشارك في برنامج القادة'}`,
        confirmMail(name || '', p.full_name || 'مشارك في برنامج القادة', await summaryFor(p, sub.answers), `${CONFIG.appUrl}/agree?t=${encodeURIComponent(token)}`),
        [], { category: 'request', topic: 'agreement-confirm', ref: `agreement:${p.id}`, expiresAt: expires });
    } catch (e) {
      console.error('agreement mail:', e);
      // لم يصل: يُرد الحجز كما كان، فيعيد المشارك الإرسال دون أن تُحسب عليه. في الإعادة يبقى الرابط السابق صالحًا كما كان
      // (لم ينقضِ، الإعادة هي التي تعذّرت)، وفي الأول لا يبقى اسم ولا بريد. مشروط ببصمة هذا الحجز فلا يمس ما كتبه غيره
      const back = row
        ? { manager_name: row.manager_name, manager_email: row.manager_email, token_hash: row.token_hash, sent_count: sent, sent_at: row.sent_at, expires_at: row.expires_at }
        : { manager_name: null, manager_email: null, token_hash: null, sent_count: 0, sent_at: null, expires_at: null };
      await db.from(T).update(back).eq('participant_id', p.id).eq('token_hash', tokenHash).is('confirmed_at', null);
      throw new Fail('تعذّر إرسال البريد الآن، أعد المحاولة بعد قليل', 502, 'mail');
    }
  }
  return { success: true, confirm: await confirmFor(p) };
}

async function rowFrom(tk: unknown) {
  const token = String(tk || '');
  if (token.length < 20 || token.length > 200) throw new Fail('الرابط غير صالح', 400, 'invalid');
  const row = must(await db.from(T).select('*').eq('token_hash', await hash(token)).maybeSingle()) as any;
  if (!row) throw new Fail('الرابط غير صالح، أو استُعمل، أو استُبدل برابط أحدث', 404, 'invalid');
  if (!row.confirmed_at && (!row.expires_at || Date.parse(row.expires_at) <= Date.now())) {
    await purgeExpired(row);
    throw new Fail('انتهت صلاحية الرابط، يستطيع صاحب الاتفاق أن يرسله من جديد', 410, 'expired');
  }
  if (!(await confirmOn(row.participant_id))) throw new Fail('الرابط غير متاح', 410, 'off');
  return row;
}

// ما يقرؤه المدير: اسم صاحب الاتفاق وملخصه وحده، بلا بريد ولا إجابات أخرى
async function viewOf(row: any) {
  const [{ data: p }, { data: sub }] = await Promise.all([
    // الصف كاملًا لقراءة بداية الدفعة (cohortStartOf) وحدها، ولا يخرج منه إلا الاسم
    db.from('participants').select('*').eq('id', row.participant_id).maybeSingle(),
    db.from('model_submissions').select('answers').eq('id', row.submission_id).maybeSingle(),
  ]);
  const answers = (sub as any)?.answers;
  return { leader: (p as any)?.full_name || null, manager: row.manager_name || null, summary: p ? await summaryFor(p, answers) : agreementSummary(answers) };
}

export async function publicGet(b: Body) {
  const row = await rowFrom(b.t);
  return { success: true, done: !!row.confirmed_at, ...(await viewOf(row)) };
}

export async function publicConfirm(b: Body) {
  const row = await rowFrom(b.t);
  if (row.confirmed_at) return { success: true, done: true };
  const now = new Date().toISOString();
  // شرط «لم يؤكد بعد» في التحديث نفسه: نقرتان متزامنتان تكتب إحداهما وحدها. والبريد والبصمة يُمحيان الآن، فلا يُقرأ الملخص بالرابط بعده
  const { data } = await db.from(T).update({ confirmed_at: now, manager_email: null, token_hash: null }).eq('participant_id', row.participant_id).is('confirmed_at', null).select('participant_id');
  if ((data || []).length) {
    await award(row.participant_id, 'model', row.submission_id, CONFIRM_POINTS, 'تأكيد المدير لاتفاق التعلم');
    await audit('system', null, 'agreement.confirmed', T, row.participant_id, null, {});
  }
  return { success: true, done: true };
}
