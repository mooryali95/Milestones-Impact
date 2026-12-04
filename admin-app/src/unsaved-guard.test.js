// المرحلة 4 من تصور الإدارة على الهاتف: خطاف حماية واحد لكل محرر يعدّل بيانات
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

describe('حماية العمل بخطاف واحد', () => {
  it('الخطاف المشترك يجمع السجل وتنبيه إعادة التحميل والرجوع', () => {
    const ui = src('./ui.jsx');
    const body = ui.slice(ui.indexOf('export function useUnsavedGuard'));
    expect(body.slice(0, 600)).toMatch(/useUnsavedFlag\(dirty\)[\s\S]*useBeforeUnload\([\s\S]*useBackClose\(close/);
    expect(ui).toMatch(/export const useGuardedClose = \(dirty, onClose, opts\) => useUnsavedGuard\(/);
  });
  it('نموذج الجهة والإعدادات يستعملانه، ومحرر الكتيب يستعمل أجزاءه بلا تنبيه مكتوب بيده', () => {
    expect(src('./screens/OrgForm.jsx')).toMatch(/useUnsavedGuard\(dirty/);
    expect(src('./screens/Settings.jsx')).toMatch(/useUnsavedGuard\(usersDirty/);
    const hb = src('./screens/Handbook.jsx');
    expect(hb).toMatch(/useBeforeUnload\(dirty\)/);
    expect(hb).toMatch(/useUnsavedFlag\(dirty\)/);
    expect(hb).toMatch(/useBackClose\(onClose\)/);
    expect(hb).not.toMatch(/addEventListener\('beforeunload'/);
  });
  it('الرجوع يغلق الورقة في طبقة الهاتف وحدها، فالحاسوب ومن أطفأ العلم رجوعهم كما كان', () => {
    const ui = src('./ui.jsx');
    const body = ui.slice(ui.indexOf('export function useBackClose'), ui.indexOf('export function useUnsavedGuard'));
    expect(body).toMatch(/const on = usePhoneUi\(\) && active;/);
    expect(body).toMatch(/if \(!on \|\|/);
    expect(body).toMatch(/\}, \[on\]\);/);
  });
  it('لا محرر في الإدارة يكتب تنبيه إعادة التحميل بيده', () => {
    for (const f of ['OrgForm', 'Settings', 'CohortEditor', 'Programs', 'AppSettings']) expect(src(`./screens/${f}.jsx`)).not.toMatch(/'beforeunload'/);
  });
});
