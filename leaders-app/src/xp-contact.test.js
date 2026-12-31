// التواصل من ملف المشارك (المرحلة 3، H13/H11): الأزرار الثلاثة، وخطوة الجدولة بعد القبول، والمصدر الواحد للنصوص
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CONTACT_AR, cleanMessage, cleanSession, sessionWhenAr } from '../../supabase/functions/leaders-api/contact.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('H13/H11 التواصل من الملف', () => {
  it('المنطق الخالص: الحدود والتحقق', () => {
    const now = Date.parse('2026-11-30T10:00:00Z');
    expect(cleanMessage('قصير').ok).toBe(false);
    expect(cleanMessage('  رسالة كافية الطول  ').text).toBe('رسالة كافية الطول');
    expect(cleanSession({}, now).error).toBe(CONTACT_AR.sessionNeed);
    expect(cleanSession({ link: 'javascript:alert(1)' }, now).ok).toBe(false);
    expect(cleanSession({ starts_at: '2026-12-02T09:00:00Z' }, now).starts_at).toBe('2026-12-02T09:00:00.000Z');
    expect(sessionWhenAr('2026-12-02T09:00:00Z')).toMatch(/بتوقيت الرياض$/);
  });

  it('الخادم: ثلاثة أفعال مسجلة في index، والقبول يعيد خطوة الجلسة', () => {
    const idx = read('../../supabase/functions/leaders-api/index.ts');
    for (const a of ['xp.contact-remind', 'xp.contact-message', 'xp.contact-session']) expect(idx).toContain(`'${a}'`);
    const ex = read('../../supabase/functions/leaders-api/experts.ts');
    expect(ex).toMatch(/accepted: true, next: 'session', participant_id: r\.participant_id, request_id: r\.id/);
    const ct = read('../../supabase/functions/leaders-api/contact.ts');
    expect(ct).toContain('expertScope');
    expect(ct).toContain('sendNudges');
    expect(ct).toMatch(/claimed\('message'/);
    expect(ct).toMatch(/claimed\('session'/);
  });

  it('الواجهة: الأزرار في بطاقة التواصل، وخطوة «اقترح جلسة» بعد القبول، والنصوص من contact.js', () => {
    const ca = read('./screens/ContactActions.jsx');
    expect(ca).toContain("from '../../../supabase/functions/leaders-api/contact.js'");
    expect(ca).not.toMatch(/>ذكّره<|>راسله<|>اقترح جلسة</);
    const file = read('./screens/ExpertFile.jsx');
    expect(file).toMatch(/<ContactActions pid=\{p\.id\} \/>/);
    const portal = read('./screens/ExpertPortal.jsx');
    expect(portal).toMatch(/r\.next === 'session'/);
    expect(portal).toMatch(/<SessionForm pid=\{schedule\.pid\} requestId=\{schedule\.requestId\}/);
  });
});

// مراجعة 2026-11-30: نوع مرسل مستقل لتذكير الخبير، ونطاق رابط الحجز ظاهر، وخطوة الجلسة بعد القبول من رابط البريد
import { NUDGE_SENDERS as NS_R, NUDGE_SENDER_AR as NSA_R } from '../../supabase/functions/leaders-api/nudge.js';
import { linkHost as linkHostR } from '../../supabase/functions/leaders-api/contact.js';
import { readFileSync as readR } from 'node:fs';
import { describe as dR, it as iR, expect as eR } from 'vitest';
dR('مراجعة التواصل', () => {
  iR('expert نوع مرسل باسمه العربي، والقيد في الترحيل يقبله', () => {
    eR(NS_R).toContain('expert');
    eR(NSA_R.expert).toBe('الخبير');
    eR(readR('supabase/migrations/20261130200000_leaders_nudge_sender_expert.sql', 'utf8')).toMatch(/'expert'/);
  });
  iR('نطاق رابط الحجز', () => { eR(linkHostR('https://cal.example.com/x?y=1')).toBe('cal.example.com'); eR(linkHostR('bad')).toBe(''); });
  iR('القبول من رابط البريد يفتح ملف المشارك لاقتراح الجلسة، والحجب يخفي أزرار التواصل', () => {
    const offer = readR('leaders-app/src/screens/ExpertOffer.jsx', 'utf8');
    eR(offer).toMatch(/r\.next === 'session'/);
    eR(offer).toMatch(/xpPath\(nextPid\)/);
    const file = readR('leaders-app/src/screens/ExpertFile.jsx', 'utf8');
    eR(file).toMatch(/<h3 className="xf-dup">التواصل<\/h3><p className="small muted">وسائل التواصل محجوبة/);
  });
});

// ── اقتراح الموعد يُسجَّل جلسة، والرد يقول ما حدث فعلًا ──
import { recordedAr, sessionSlot, unsavedAr } from '../../supabase/functions/leaders-api/contact.js';
dR('اقتراح الجلسة: أين تُسجَّل وماذا يُقال', () => {
  const item = (o = {}, a = {}) => ({ id: 'c1', kind: 'coaching', required: true, status: 'todo', ...o, activity: { type: 'coaching', can_book: true, sessions: [], ...a } });
  const j = (...items) => [{ key: 's', status: 'active', items }];
  iR('أول بند توجيه إلزامي مفتوح فيه متسع، وإلا فالسبب بعينه', () => {
    eR(sessionSlot(j(item())).item.id).toBe('c1');
    eR(sessionSlot(j(item({ required: false }))).why).toBe('none');
    eR(sessionSlot([{ key: 's', status: 'locked', items: [item()] }]).why).toBe('none');
    eR(sessionSlot(j(item({}, { can_book: false, sessions: [{ status: 'booked' }] }))).why).toBe('busy');
    eR(sessionSlot(j(item({}, { can_book: false, sessions: [{ status: 'completed' }] }))).why).toBe('full');
  });
  iR('الرد لا يقول «سُجّلت» لما أُرسل بالبريد وحده، ولا «أُرسل» لما تعذّر بريده', () => {
    for (const k of ['linkOnly', 'noItem', 'busy', 'full', 'unread']) eR(CONTACT_AR[k]).toMatch(/لم تُسجَّل/);
    eR(recordedAr('created', 'sent')).toMatch(/سُجّلت الجلسة.*وملف التقويم/);
    eR(recordedAr('moved', 'failed')).toMatch(/نُقلت.*تعذّر إرسال البريد/);
  });
  iR('من أوقف البريد: كل رد يقول ذلك، ولا يقول «أُرسل»', () => {
    for (const k of ['linkOnly', 'noItem', 'role', 'outside', 'busy', 'full', 'unread']) {
      eR(unsavedAr(k)).toBe(CONTACT_AR[k]);
      eR(unsavedAr(k, true), k).toMatch(/^لم تُسجَّل.*أوقف المشارك هذا البريد/);
      eR(unsavedAr(k, true), k).not.toMatch(/أُرسل (الموعد|الرابط) إلى بريده/);
    }
    eR(recordedAr('created', 'muted')).not.toMatch(/أُرسل/);
  });
  iR('الخبير يعرف قبل الاقتراح أن الإلغاء عند فريق البرنامج، والرسالة تعرض رد الخادم', () => {
    eR(CONTACT_AR.sessionHint).toMatch(/ولإلغائها راسل فريق البرنامج/);
    eR(read('./screens/ContactActions.jsx')).not.toMatch(/setMsg\(r\.success \? CONTACT_AR\.sent : r\.message\)/);
  });
  iR('الشاشة تعرض رسالة الخادم لا نجاحًا عامًا، وخطوات الخبير تصف ما يحدث', () => {
    const ca = read('./screens/ContactActions.jsx');
    eR(ca).toMatch(/setMsg\(r\.message \|\|/);
    eR(ca).toMatch(/CONTACT_AR\.sessionHint/);
    const xp = read('./screens/ExpertPortal.jsx');
    eR(xp).not.toMatch(/وتظهر جلساتكما في «الجلسات والحضور»، وتُحسب ساعاتك من الجلسات المنعقدة/);
    eR(xp).toMatch(/حين تكون له جلسة توجيه مطلوبة مفتوحة/);
  });
});
