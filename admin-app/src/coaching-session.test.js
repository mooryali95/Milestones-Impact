// ما تقوله لوحة الإدارة بعد الجلسة الفردية: من أُبلغ فعلًا، ومن لم يُبلَّغ ولماذا
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cancelAskAr, manualNotes, manualSavedAr, markedAr, outsideNoteAr, sessionMailAr } from './coaching-session.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const NOW = Date.parse('2026-12-23T09:00:00Z');
describe('الجلسة الفردية: صدق سطر البريد', () => {
  it('لا يقول «أُرسل» إلا لمن خرج بريده', () => {
    expect(sessionMailAr({ participant: 'sent', expert: 'sent' })).toBe('أُرسل البريد إلى المشارك، وأُبلغ الموجّه');
    expect(sessionMailAr({ participant: 'failed', expert: 'none' })).toBe('تعذّر بريد المشارك، فأبلغه بنفسك، ولا موجّه مسمى لها يُبلَّغ');
    expect(sessionMailAr({ participant: 'queued', expert: 'queued' })).not.toMatch(/أُرسل البريد|أُبلغ الموجّه/);
    for (const p of ['test', 'outside']) expect(sessionMailAr({ participant: p, expert: 'none' })).not.toMatch(/الموجّه/);
  });
  it('كل حال يعيدها الخادم لها نص للطرفين', () => {
    const src = read('../../supabase/functions/leaders-api/session-mails.ts');
    const states = [...src.match(/type Mailed = ([^;]+);/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
    expect(states.length).toBeGreaterThan(4);
    for (const s of states) expect(sessionMailAr({ participant: s, expert: 'none' }), s).toMatch(/المشارك|لا بريد/);
  });
  it('الموعد الماضي وحجز المنصة: لا يُدّعى بريد', () => {
    expect(manualSavedAr({ success: true, past: true })).toMatch(/موعدها مضى، فلا بريد/);
    expect(markedAr({ success: true, external: true }, 'cancelled')).toMatch(/لم يُرسل بريد/);
    expect(markedAr({ success: true, mail: { participant: 'sent', expert: 'sent' } }, 'cancelled')).toMatch(/^أُلغيت الجلسة\. أُرسل/);
    expect(cancelAskAr({ provider: 'calcom' })).toMatch(/المنصة/);
    expect(cancelAskAr({ provider: 'manual' })).toMatch(/بريد بالإلغاء/);
  });
  it('من أوقف البريد: لا يُقال «أُرسل» ولا «أُبلغ» عنه', () => {
    const t = sessionMailAr({ participant: 'muted', expert: 'muted' });
    expect(t).toMatch(/أوقف المشارك هذا البريد.*أبلغه بنفسك.*أوقف الموجّه هذا البريد/);
    expect(t).not.toMatch(/أُرسل|وأُبلغ/);
  });
  it('إلغاء جلسة بدأ موعدها: لا يُوعد ببريد قبل الإلغاء، ويُقال بعده إنه لم يُرسل', () => {
    const s = { provider: 'manual', starts_at: '2026-12-23T08:55:00Z' };
    expect(cancelAskAr(s, NOW)).toMatch(/فلا يُرسل بريد.*أبلغ المشارك والموجّه بنفسك/);
    expect(cancelAskAr({ ...s, starts_at: '2026-12-23T09:05:00Z' }, NOW)).toMatch(/بريد بالإلغاء/);
    expect(markedAr({ success: true }, 'cancelled')).toBe('أُلغيت الجلسة. بدأ موعدها أو مضى، فلا بريد.');
  });
  it('جلسة قادمة لمن خرج من البرنامج تُوسم ليلغيها المدير، والقائمة تعرض الوسم', () => {
    for (const status of ['withdrawn', 'suspended']) expect(outsideNoteAr({ participants: { status } })).toMatch(/خارج البرنامج.*ألغِ الجلسة/);
    expect([outsideNoteAr({ participants: { status: 'enrolled' } }), outsideNoteAr({})]).toEqual(['', '']);
    expect(read('./screens/Activities.jsx')).toMatch(/outsideNoteAr\(s\)/);
    expect(read('../../supabase/functions/leaders-api/activities.ts')).toMatch(/from\('coaching_sessions'\)\.select\('\*, participants\(full_name, email, status\)/);
  });
  it('النموذج يقول قبل الحفظ هل تصل دعوة', () => {
    expect(manualNotes({ status: 'booked', starts_at: '2026-12-25T09:00:00Z' }, NOW)[0].text).toMatch(/دعوة الموعد/);
    expect(manualNotes({ status: 'booked', starts_at: '2026-12-20T09:00:00Z' }, NOW)[0].tone).toBe('warn');
    expect(manualNotes({ status: 'completed', starts_at: '2026-12-20T09:00:00Z' }, NOW)).toEqual([]);
  });
});
