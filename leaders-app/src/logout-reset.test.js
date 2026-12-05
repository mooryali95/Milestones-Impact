// الخروج يفرّغ كل ما يخص الحساب (App.jsx resetUser): كان يفرّغ me والقسم وحدهما، فيبقى للحساب التالي على الجهاز نفسه
// مختبر من قبله وعدّاد رسائله والمنظومة وما جُلب مسبقًا له، وإجابته المعلقة في القاعة
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, 'App.jsx'), 'utf8');
const body = (start) => { const i = src.indexOf(start); expect(i, start).toBeGreaterThan(-1); return src.slice(i, src.indexOf('\n  };', i)); };

describe('الخروج يفرّغ حالة الحساب كلها', () => {
  it('resetUser يفرّغ كل حالة للحساب في الذاكرة', () => {
    const r = body('const resetUser = () => {');
    for (const s of ['setMe(null)', "setView('home')", 'setDemoShared(false)', 'setLab(null)', 'setLabOpen(null)', 'setUnread(0)', 'setEco(null)', 'setEcoOpen(false)', "setEcoNote('')", 'setBookTarget(null)', 'setCapReturn(null)', 'setConsentLater(false)', 'bootPreload.set(null)']) expect(r, s).toContain(s);
  });
  it('الخروج يمسح الشعار والإجابة المعلقة على الجهاز ثم يفرّغ الحالة، وانتهاء الجلسة يفرّغها بالدالة نفسها', () => {
    const l = body('const logout = async () => {');
    expect(l).toContain("if (!(await askSignOut('participant'))) return;");
    expect(l).toContain('localStorage.removeItem(LOGO_KEY)');
    expect(l).toContain('clearHallPending()');
    expect(l).toContain('resetUser()');
    expect(src).toMatch(/setExpiredHandler\(\(res\) => \{\n\s+resetUserRef\.current\(\);/);
    expect(src).toContain('resetUserRef.current = resetUser;');
  });
  it('القاعة تأخذ معرّف صاحب الجلسة لمفتاح إجابتها المعلقة', () => {
    expect(src).toMatch(/<HallScreen userId=\{me\.participant\?\.id\}/);
  });
});
