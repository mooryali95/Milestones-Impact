// تذكرة مولّد PDF على الخادم لمن طلب وثيقته (capstone.doc). بلا PDF_RENDER_URL أو PDF_RENDER_SECRET: null، فيبني المتصفح الملف.
import { CLEAN_OK, signTicket } from '../_shared/pdf-ticket.js';
import { Fail } from './core.ts';
import type { Admin } from './admin.ts';
import { docFingerprint } from './doc-quality.js';

// fp: بصمة الوثيقة التي يُطلب ملفها (doc-quality.js docFingerprint)، فلا يطبع العامل بهذه التذكرة وثيقةً ببصمة غيرها (المرحلة 21)
// clean: الخادم أذن بنسخة بلا وسم (نظيفة مأذونة أو وثيقة معتمدة)، فيطبعها العامل؛ وإلا لا يطبع وثيقة مبادرة بلا ختم حالتها (المرحلة 4)
export async function pdfTicket(sub: string, fp: string | null = null, clean = false) {
  if (clean) sub = `${sub}${CLEAN_OK}`;
  const url = Deno.env.get('PDF_RENDER_URL') || '';
  const secret = Deno.env.get('PDF_RENDER_SECRET') || '';
  if (!/^https:\/\//.test(url) || secret.length < 32) return null;
  return { url: url.replace(/\/$/, ''), ticket: await signTicket(secret, sub, Date.now(), fp) };
}

// تذكرة لوثيقة مبادرة بعينها، مربوطة ببصمتها، لكل نقطة تعيد وثيقة (الخبير والراعي ورابط المشاركة والإدارة، تصور الفخامة المرحلة 1):
// تذكرة الجلسة العامة لا تطبع وثيقة تحمل بصمة، فيرجع الملف المعتمد إلى البديل المصور لولاها. التعذر null، فلا يفشل الطلب بسببها
export async function docTicket(sub: string, doc: unknown) {
  try { return await pdfTicket(sub, docFingerprint(doc), (doc as any)?.meta?.status === 'approved'); } catch { return null; }
}

// تذكرة لأي جلسة صالحة (pdf.ticket، المرحلة 3أ): مشارك أو خبير أو منسق أو مدير، بالترتيب. الصاحب «نوع-معرّف» للسجل وسقف
// العامل، ولا شيء من الوثيقة يمر هنا. بلا جلسة صالحة: 401، وبلا إعداد المولّد: pdf: null فيبني المتصفح الملف كما كان.
// الوحدات تُحمَّل عند الطلب: هذا الملف يستورده capstone.ts، فلا حلقة استيراد
export async function pdfTicketAny(token: unknown) {
  let admin: Admin | null = null;
  const who: (() => Promise<string>)[] = [
    async () => `participant-${(await (await import('./participant.ts')).participantFromToken(token)).participant.id}`,
    async () => `expert-${(await (await import('./experts.ts')).expertFromToken(token)).expert.id}`,
    async () => `coordinator-${(await (await import('./coordinator.ts')).fromToken(token)).coordinator.id}`,
    async () => { admin = await (await import('./admin.ts')).adminFromToken(token); return `admin-${admin.id || 'owner'}`; },
  ];
  for (const f of who) {
    let sub = '';
    try { sub = await f(); } catch (e) { if (!(e instanceof Fail)) throw e; continue; }
    // التنزيل من الإدارة بعد تأكيد الهوية، كبقية ما يخرج من اللوحة
    if (admin) (await import('./admin.ts')).requireConfirmed(admin);
    return { success: true, pdf: await pdfTicket(sub).catch(() => null) };
  }
  throw new Fail('الجلسة منتهية', 401, 'session');
}
