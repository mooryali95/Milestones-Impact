// P-05 (ت3): الحسبة النقية للغياب والتذكير ومستلمي الإشعار، عند الحدود
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { absentHours, ABSENT_HOURS_DEFAULT, canSign, remindableSeats, seatTiming, signNotices } from './final.js';
import { MAIL_TYPES, mailTypeOf } from './mail-catalog.js';

const H = 36e5, T0 = Date.parse('2026-12-01T00:00:00Z');
const ALL2 = { source: 'cohort', signers: 'all', quorum: 2 };
const snap = (notified?: any, extra: any = {}) => ({ policy: { ...ALL2, ...(notified ? { notified } : {}), ...extra } });
const iso = (t: number) => new Date(t).toISOString();
const admin = { by: 'a@x.test', vote: 'approve', as: 'admin', note: 'سبب مكتوب كاف هنا' };
const dep = { by: 'd@x.test', vote: 'approve', as: 'deputy' };

Deno.test('المهلة بالساعات: 168 ناقص ثانية ليس غائبًا، و168 بالضبط غائب', () => {
  const s = snap({ lead: iso(T0) });
  assertEquals(absentHours('lead', seatTiming(s, T0 + 168 * H - 1000)), null);
  assertEquals(absentHours('lead', seatTiming(s, T0 + 168 * H)), 168);
  assertEquals(ABSENT_HOURS_DEFAULT, 168);
  // مهلة خارج المدى تعود للافتراض، وقيمة غير ISO لا تُعد إشعارًا
  assertEquals(seatTiming(snap({ lead: iso(T0) }, { absent_hours: 5 })).absent_hours, 168);
  assertEquals(seatTiming(snap({ lead: 'bogus' })).notified, {});
});
Deno.test('canSign بالتوقيت: الغائب يملؤه المدير بسبب filled، وغير الغائب لا، ولا توقيت = لا غياب', () => {
  const s = snap({ lead: iso(T0), deputy: iso(T0) });
  const lateAdmin = { ...admin, at: iso(T0 + 169 * H) };
  const at = (t: number) => canSign(ALL2, 'admin', { votes: [dep, lateAdmin], timing: seatTiming(s, t) }).state;
  assertEquals(at(T0 + 167 * H).done, false);
  const st: any = at(T0 + 170 * H);
  assertEquals([st.done, st.filled], [true, [{ seat: 'lead', reason: 'absent', hours: 170, by: 'a@x.test', at: iso(T0 + 169 * H) }]]);
  assertEquals(canSign(ALL2, 'admin', { votes: [dep, admin] }).state.done, false);
  // المحجوب كما كان، وسببه blocked
  const b: any = canSign({ ...ALL2, blocked: ['lead'] }, 'admin', { votes: [dep, admin] }).state;
  assertEquals([b.done, b.filled], [true, [{ seat: 'lead', reason: 'blocked', by: 'a@x.test', at: null }]]);
  // إعادة: لا يكتمل ولو غاب المقعد
  assertEquals(canSign(ALL2, 'admin', { votes: [dep, lateAdmin, { by: 'l@x.test', vote: 'return', as: 'lead' }], timing: seatTiming(s, T0 + 999 * H) }).state.done, false);
});
Deno.test('signNotices: كل مقعد مطلوب غير محجوب ببريد صالح؛ الناقص يُسمّى؛ غير «الجميع» وبلا قائد لا إشعار', () => {
  const holders = { lead: 'L@x.test', deputy: ['d1@x.test', 'bad', 'd1@x.test'] };
  assertEquals(signNotices(ALL2, holders), { seats: [{ seat: 'lead', emails: ['l@x.test'] }, { seat: 'deputy', emails: ['d1@x.test'] }], missing: [] });
  assertEquals(signNotices({ ...ALL2, blocked: ['lead'] }, holders).seats.map((x) => x.seat), ['deputy']);
  assertEquals(signNotices(ALL2, { lead: 'L@x.test', deputy: ['bad'] }).missing, ['deputy']);
  assertEquals(signNotices({ ...ALL2, signers: 'any' }, holders), { seats: [], missing: [] });
  assertEquals(signNotices(ALL2, { lead: null, deputy: [] }), { seats: [], missing: [] });
});
Deno.test('التذكير: مرة قبل المهلة بيومين لمن لم يصوّت؛ لا للموقّع ولا للمحجوب (بلا notified) ولا بعد المهلة أو الاعتماد', () => {
  const r = (votes: any[] = [], status = 'pending', notified: any = { lead: iso(T0), deputy: iso(T0) }) => ({ status, votes, snapshot: snap(notified) });
  assertEquals(remindableSeats(r(), T0 + 119 * H), []);
  assertEquals(remindableSeats(r(), T0 + 120 * H).map((x) => x.seat), ['lead', 'deputy']);
  assertEquals(remindableSeats(r([dep]), T0 + 130 * H).map((x) => x.seat), ['lead']);
  assertEquals(remindableSeats(r([], 'pending', { deputy: iso(T0) }), T0 + 130 * H).map((x) => x.seat), ['deputy']);
  assertEquals(remindableSeats(r(), T0 + 168 * H), []);
  for (const st of ['approved', 'returned', 'draft']) assertEquals(remindableSeats(r([], st), T0 + 130 * H), []);
});
Deno.test('دليل القوالب: final-sign مرة واحدة، والمطابقة تلتقط مرجعي الإشعار والتذكير', () => {
  assertEquals(MAIL_TYPES.filter((t) => t.key === 'final-sign').length, 1);
  assertEquals(mailTypeOf({ kind: 'notify', category: 'expert_work', ref: 'final-sign:p:2026' }), 'final-sign');
  assertEquals(mailTypeOf({ kind: 'notify', category: 'expert_work', ref: 'final-sign-reminder:p:2026:lead' }), 'final-sign');
});

// ب3 م1: صوت مدير مبكر لا يملأ مقعدًا غاب بعده؛ إعادة تصويته بعد المهلة تكمل
Deno.test('صوت المدير قبل اكتمال مهلة المقعد لا يملؤه، وبعدها يملؤه', () => {
  const s = snap({ lead: iso(T0), deputy: iso(T0) });
  const early = { ...admin, at: iso(T0 + 24 * H) };
  const st: any = canSign(ALL2, 'admin', { votes: [early, { ...dep, at: iso(T0 + 169 * H) }], timing: seatTiming(s, T0 + 169 * H) }).state;
  assertEquals([st.done, st.filled], [false, undefined]);
  const again = { ...admin, at: iso(T0 + 170 * H) };
  const st2: any = canSign(ALL2, 'admin', { votes: [{ ...dep, at: iso(T0 + 169 * H) }, again], timing: seatTiming(s, T0 + 170 * H) }).state;
  assertEquals([st2.done, st2.filled?.[0]?.by, st2.filled?.[0]?.at], [true, 'a@x.test', iso(T0 + 170 * H)]);
  // عند الحد بالضبط يملأ
  const edge: any = canSign(ALL2, 'admin', { votes: [dep, { ...admin, at: iso(T0 + 168 * H) }], timing: seatTiming(s, T0 + 168 * H) }).state;
  assertEquals(edge.done, true);
});
