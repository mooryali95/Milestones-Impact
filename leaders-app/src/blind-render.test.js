// وثيقة من يحكم على العمل (blindJudgeDoc) كما تُرسم فعلًا: الغلاف والرأس والتذييل واسم ملف PDF بالاسم المحايد، وبلا اسم المشارك
// ولا جهته ولا راعيه ولا رقم نسخة، بكل عروض القارئ.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { blindJudgeDoc } from '../../supabase/functions/leaders-api/blind-doc.js';
import { pdfFileName } from '../../src/lib/brand/capstone.js';
import { renderInitiative } from '../../src/lib/brand/institutional.js';

const FULL = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
const ID = { name: 'فلانة المستعارة', org: 'جهة الاختبار المميزة', host: 'مضيف الاختبار المميز', sponsor: 'راعي الاختبار المميز', email: 'sponsor-blind@example.test' };
const raw = {
  ...FULL,
  meta: { ...FULL.meta, version: 4, status: 'approved', status_title: 'معتمدة', approved_at: '2026-12-01', participant: { name: ID.name }, org: { name: ID.org, color: '#1F6F8B', logo: null }, host: ID.host, sponsor: ID.sponsor },
  sections: FULL.sections.map((s) => (s.key === 'initiative-charter' ? { ...s, fields: s.fields.map((f) => ({ ...f, value: { host: ID.host, sponsor: ID.sponsor, sponsor_email: ID.email }[f.key] ?? f.value })) } : s)),
};
const doc = blindJudgeDoc(raw, 'مشارك 312');
const html = (d, kind) => { const r = renderInitiative(d, kind); return JSON.stringify(r); };

describe('الوثيقة المحجوبة كما تُرسم', () => {
  for (const kind of ['working', 'institutional', 'reader']) {
    it(`${kind}: لا هوية ولا رقم نسخة ولا حالة اعتماد، والأصل يحملها`, () => {
      const seen = html(doc, kind);
      for (const v of Object.values(ID)) expect(seen, v).not.toContain(v);
      expect(seen).not.toMatch(/MI-CP-[^"<\s]*-V\d/);
      expect(seen).not.toContain('معتمدة في');
      expect(html(raw, kind)).toContain(ID.name);
      expect(seen).toContain('مشارك 312');
      // عمل المشارك كما كتبه
      expect(seen).toContain('تجديد الترخيص المهني');
    });
  }
  it('اسم الملف باسم المبادرة ورقم محايد بلا نسخة', () => {
    const f = pdfFileName(doc.meta, 'institutional', new Date('2026-12-20T09:00:00Z'));
    expect(f).toBe('وثيقة-المبادرة-تجديد-الترخيص-المهني-رقميًا-في-يوم-واحد-2026-12-20-312');
  });
});
