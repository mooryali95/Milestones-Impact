// المختبر يظهر بعد الدفع أو رمز الجهة بلا إعادة تحميل: جلبه مربوط بما يحكم جواب lab.list لا بمعرّف المشارك وحده
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { labKey } from './lab-key.js';

const base = { participant: { id: 'p1', organization_linked: false, organization_name: null, status: 'active' }, access: { program: false }, profile: { approved: true } };
const withP = (over) => ({ ...base, participant: { ...base.participant, ...over } });

describe('labKey: مفتاح إعادة جلب المختبر', () => {
  it('بلا مشارك لا مفتاح (لا جلب)', () => {
    expect(labKey(null)).toBe('');
    expect(labKey({})).toBe('');
  });
  it('يتغير بالدفع، وبرمز الجهة، وبالاعتماد، وبالحالة', () => {
    const k = labKey(base);
    expect(labKey({ ...base, access: { program: true } })).not.toBe(k);
    expect(labKey(withP({ organization_linked: true, organization_name: 'جهة' }))).not.toBe(k);
    expect(labKey({ ...base, profile: { approved: false } })).not.toBe(k);
    expect(labKey(withP({ status: 'withdrawn' }))).not.toBe(k);
  });
  it('ثابت مع رد «me» جديد لم يتغير فيه شيء من ذلك، فلا حلقة جلب', () => {
    const again = JSON.parse(JSON.stringify({ ...base, journey: [{ x: 1 }], progress: 40 }));
    expect(labKey(again)).toBe(labKey(base));
  });
  it('الدفع المطفأ (لا access) حق قائم كما في hasAccess', () => {
    expect(labKey({ ...base, access: undefined })).toBe(labKey({ ...base, access: { program: true } }));
  });
  it('App.jsx يعيد الجلب بتغير المفتاح لا بمعرّف المشارك وحده', () => {
    const app = readFileSync(resolve(__dirname, 'App.jsx'), 'utf8');
    expect(app).toContain('const labGate = labKey(me);');
    expect(app).toMatch(/useEffect\(\(\) => \{ if \(labGate\) loadLab\(\); else setLab\(null\); \}, \[labGate, loadLab\]\);/);
    expect(app).not.toMatch(/\[meId, loadLab\]/);
  });
});
