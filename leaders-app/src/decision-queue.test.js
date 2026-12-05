// البريد المجمّع لما ينتظر القرار (تصور طابور القرار، اعتمده المالك 2026-12-04، المرحلة أ): المنطق الصافي.
// النافذة ثلاث ساعات وساعة للبطاقة، وثلاث رسائل في اليوم، والهدوء من 22:00 إلى 07:00 بالرياض، وما أُنجز أو قُرئ لا يُرسل
import { describe, expect, it } from 'vitest';
import {
  actedOn, cleanDelivery, countOpen, DQ_DEFAULTS, inQuiet, isCardRef, isQueueRef, mailRowsOf, planSend, queueOn,
  resolveDelivery, riyadhDate, riyadhHour, shouldHold, DQ_MAIL,
} from '../../supabase/functions/leaders-api/decision-queue.js';
import { cleanGroup, DEFAULTS } from '../../supabase/functions/leaders-api/settings.js';

const E = '00000000-0000-4000-8000-000000000001';
// ساعة بالرياض في 2026-12-05 (UTC+3)
const at = (h, m = 17) => Date.UTC(2026, 11, 5, h - 3, m);
const iso = (t) => new Date(t).toISOString();
const item = (ref, t) => ({ ref, created_at: iso(t) });
const ON = { enabled: true };

describe('الإعداد والتفضيل', () => {
  it('افتراضيات المالك المعتمدة في مجموعة الإعدادات نفسها، ومطفأ للجميع', () => {
    expect(DEFAULTS.decision_queue).toEqual({ ...DQ_DEFAULTS, experts: [] });
    expect(DEFAULTS.decision_queue).toMatchObject({ enabled: false, default_mode: 'grouped', window_hours: 3, card_window_hours: 1, daily_cap: 3, quiet_from: 22, quiet_to: 7 });
  });
  it('قائمة خبراء التجربة معرّفات بلا تكرار، وفاصل البطاقة لا يزيد على العام', () => {
    expect(cleanGroup('decision_queue', { experts: [E, E] }).value.experts).toEqual([E]);
    expect(cleanGroup('decision_queue', { experts: ['x'] }).ok).toBe(false);
    expect(cleanGroup('decision_queue', { card_window_hours: 4, window_hours: 3 }).ok).toBe(false);
    expect(cleanGroup('decision_queue', { default_mode: 'off' }).ok).toBe(false);
  });
  it('المفتاح العام أو قائمة التجربة', () => {
    expect(queueOn(undefined, E)).toBe(false);
    expect(queueOn({ experts: [E] }, E)).toBe(true);
    expect(queueOn({ experts: [E] }, '00000000-0000-4000-8000-000000000002')).toBe(false);
    expect(queueOn(ON, E)).toBe(true);
  });
  it('تفضيل الخبير فوق افتراضي الإدارة، ولا «مطفأ» لما ينتظر القرار', () => {
    expect(resolveDelivery(null, null)).toEqual({ mode: 'grouped', quiet_from: 22, quiet_to: 7, digest: 'daily' });
    expect(resolveDelivery({ mode: 'daily', quiet_to: 8 }, { default_mode: 'instant' })).toMatchObject({ mode: 'daily', quiet_from: 22, quiet_to: 8 });
    expect(resolveDelivery({ mode: 'off', quiet_from: 99 }, null)).toMatchObject({ mode: 'grouped', quiet_from: 22 });
    expect(cleanDelivery({ mode: 'off' }).ok).toBe(false);
    expect(cleanDelivery({ quiet_from: '23', digest: 'weekly' })).toEqual({ ok: true, value: { quiet_from: 23, digest: 'weekly' } });
    expect(cleanDelivery({ quiet_to: 24 }).ok).toBe(false);
  });
});

describe('ما يُمسك', () => {
  it('أنواع «ينتظرك» تدخل، وعرض الخدمة برابطه لمرة واحدة فوري كما كان', () => {
    for (const r of ['capstone:p', 'model:p:m', 'peer:1', 'f360:1', 'rater-confirm:1']) expect(isQueueRef(r), r).toBe(true);
    expect(isQueueRef('offer:1')).toBe(false);
    expect(isQueueRef(null)).toBe(false);
    expect(isCardRef('model:p:m')).toBe(true);
  });
  it('يُمسك للمفعّل له بتفضيل مجمّع أو يومي، ولا يُمسك لـ«فوري لكل عنصر» ولا والمفتاح مطفأ', () => {
    expect(shouldHold({ settings: ON, expertId: E, ref: 'capstone:p', delivery: null })).toBe(true);
    expect(shouldHold({ settings: ON, expertId: E, ref: 'capstone:p', delivery: { mode: 'daily' } })).toBe(true);
    expect(shouldHold({ settings: ON, expertId: E, ref: 'capstone:p', delivery: { mode: 'instant' } })).toBe(false);
    expect(shouldHold({ settings: {}, expertId: E, ref: 'capstone:p', delivery: null })).toBe(false);
    expect(shouldHold({ settings: ON, expertId: E, ref: 'offer:1', delivery: null })).toBe(false);
  });
});

describe('الوقت بالرياض وساعات الهدوء', () => {
  it('UTC+3 وساعات تلتف بعد منتصف الليل', () => {
    expect(riyadhHour(at(10))).toBe(10);
    expect(riyadhDate(Date.UTC(2026, 11, 5, 22, 0))).toBe('2026-12-06');
    expect([21, 22, 23, 0, 6, 7].map((h) => inQuiet(h, 22, 7))).toEqual([false, true, true, true, true, false]);
    expect(inQuiet(3, 7, 7)).toBe(false);
    expect([12, 13, 14].map((h) => inQuiet(h, 13, 14))).toEqual([false, true, false]);
  });
});

describe('حكم الإرسال', () => {
  it('النافذة: عنصر عمره ساعة ينتظر، وبعد ثلاث يُرسل', () => {
    const p = [item('capstone:a', at(9, 30))];
    expect(planSend({ now: at(10), settings: ON, pending: p })).toMatchObject({ send: false, reason: 'window', due: at(12, 30) });
    expect(planSend({ now: at(12), settings: ON, pending: p })).toMatchObject({ send: true, reason: 'window' });
  });
  it('البطاقة بنافذة ساعة، وتسحب معها ما تجمّع', () => {
    const p = [item('capstone:a', at(9, 50)), item('model:b:m', at(9, 50))];
    expect(planSend({ now: at(10), settings: ON, pending: p })).toMatchObject({ send: false, reason: 'window' });
    expect(planSend({ now: at(11), settings: ON, pending: p })).toMatchObject({ send: true, reason: 'card' });
  });
  it('الفاصل: لا رسالتان في أقل من النافذة', () => {
    const p = [item('capstone:a', at(8))];
    expect(planSend({ now: at(12), settings: ON, pending: p, sent: [at(10)] })).toMatchObject({ send: false, reason: 'gap', due: at(13) });
    expect(planSend({ now: at(13), settings: ON, pending: p, sent: [at(10)] })).toMatchObject({ send: true });
  });
  it('السقف: ثلاث في يوم الرياض، والرابعة إلى الغد', () => {
    const p = [item('capstone:a', at(8))];
    const sent = [at(8), at(11), at(14)];
    expect(planSend({ now: at(18), settings: ON, pending: p, sent })).toMatchObject({ send: false, reason: 'cap' });
    const tomorrow = at(18) + 15 * 36e5;   // 09:17 من الغد
    expect(planSend({ now: tomorrow, settings: ON, pending: p, sent })).toMatchObject({ send: true });
  });
  it('الهدوء: لا شيء من 22:00 إلى 07:00، وما تجمّع يخرج في أول دورة صباحًا', () => {
    const p = [item('capstone:a', at(20)), item('peer:1', at(21))];
    expect(planSend({ now: at(22), settings: ON, pending: p })).toMatchObject({ send: false, reason: 'quiet' });
    expect(planSend({ now: at(6), settings: ON, pending: [item('capstone:a', at(0) - 4 * 36e5)] })).toMatchObject({ send: false, reason: 'quiet' });
    expect(planSend({ now: at(7), settings: ON, pending: [item('capstone:a', at(0) - 4 * 36e5)] })).toMatchObject({ send: true });
    // ساعات الخبير نفسه تسبق الافتراضي
    expect(planSend({ now: at(7), settings: ON, delivery: { quiet_to: 9 }, pending: [item('capstone:a', at(0) - 4 * 36e5)] })).toMatchObject({ reason: 'quiet' });
  });
  it('مرة يوميًا: بعد الثامنة صباحًا وحدها، ومرة في اليوم', () => {
    const p = [item('capstone:a', at(0) - 10 * 36e5)];
    const d = { mode: 'daily' };
    expect(planSend({ now: at(7), settings: ON, delivery: d, pending: p })).toMatchObject({ send: false, reason: 'daily_wait' });
    expect(planSend({ now: at(8), settings: ON, delivery: d, pending: p })).toMatchObject({ send: true, reason: 'daily' });
    expect(planSend({ now: at(15), settings: ON, delivery: d, pending: p, sent: [at(8)] })).toMatchObject({ send: false, reason: 'cap' });
  });
  it('إعادة التعيين: الآن بلا نافذة، وللهدوء والسقف حكمهما', () => {
    const p = [item('capstone:a', at(10, 16))];
    expect(planSend({ now: at(10), settings: ON, pending: p, force: true })).toMatchObject({ send: true, reason: 'reassign' });
    expect(planSend({ now: at(23), settings: ON, pending: p, force: true })).toMatchObject({ reason: 'quiet' });
    expect(planSend({ now: at(15), settings: ON, pending: p, sent: [at(8), at(11), at(14)], force: true })).toMatchObject({ reason: 'cap' });
  });
  it('لا عناصر: لا بريد', () => {
    expect(planSend({ now: at(12), settings: ON, pending: [] })).toMatchObject({ send: false, reason: 'empty' });
  });
});

describe('المصدر الواحد والعدّ', () => {
  it('ما أُنجز أو قُرئ أو فاتت مهلته لا يُرسل', () => {
    const now = at(12);
    expect(actedOn({ resolved_at: iso(at(11)) }, now)).toBe(true);
    expect(actedOn({ read_at: iso(at(11)) }, now)).toBe(true);
    expect(actedOn({ action_until: iso(at(11)) }, now)).toBe(true);
    expect(actedOn({ action_until: iso(at(13)) }, now)).toBe(false);
  });
  it('عنصر لكل مرجع لم يُغلق، مصنفًا، وما سوى الأنواع «أخرى»', () => {
    const u = '2099-01-01';
    const c = countOpen([
      { ref: 'capstone:a', action_until: u }, { ref: 'capstone:a', action_until: u }, { ref: 'model:b:m', action_until: u },
      { ref: 'offer:1', action_until: u }, { ref: 'peer:1', action_until: u, resolved_at: u }, { ref: 'x', action_until: null },
    ]);
    expect(c).toEqual({ total: 3, by: { capstone: 1, card: 1, other: 1 } });
    expect(mailRowsOf(c.by)).toEqual([['بطاقات المبادرة', '1'], ['وثائق المبادرة', '1'], ['عناصر أخرى', '1']]);
  });
  it('نص البريد بالعدد العربي بلا أسماء ولا شرطات', () => {
    expect(DQ_MAIL.subject(1)).toBe('بانتظار قرارك: عنصر واحد');
    expect(DQ_MAIL.subject(2)).toBe('بانتظار قرارك: عنصران');
    expect(DQ_MAIL.subject(5)).toBe('بانتظار قرارك: 5 عناصر');
    for (const t of [DQ_MAIL.lead(3), DQ_MAIL.note, DQ_MAIL.footnote, DQ_MAIL.preheader]) expect(t).not.toMatch(/[-–—]/);
  });
});
