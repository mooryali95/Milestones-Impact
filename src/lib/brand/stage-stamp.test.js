// ختم الملف واسمه من حالة الوثيقة (المرحلة 3): لا نسخة مقدَّمة مختومة «مسودة»، والنظيفة بلا ختم ولا علامة ولا رمز تحقق
import { describe, expect, it } from 'vitest';
import { CLEAN_FILE_AR, stampByStage } from './stage-stamp.js';
import { watermarkOf } from './doc.js';
import { capstoneStage } from '../../../supabase/functions/leaders-api/capstone-stage.js';

const out = () => ({ meta: { pdfName: 'وثيقة-المبادرة-رقمنة', stamp: 'مسودة عمل', live: true, title: 'x', coverMark: '<div/>' }, body: '<p/>' });

describe('stampByStage', () => {
  // قرار المالك 2026-12-12: لا علامة مائية في أي وثيقة؛ الحالة في ختم الغلاف وحده
  it('المقدَّمة بختمها واسمها، بلا علامة مائية', () => {
    const r = stampByStage(out(), capstoneStage({ status: 'submitted' }));
    expect(r.meta.stamp).toBe('مقدَّمة للمراجعة');
    expect(r.meta.pdfName).toBe('وثيقة-المبادرة-رقمنة-مقدمة');
    expect(watermarkOf(r.meta)).toBeNull();
  });
  it('المقيَّمة والمعادة وإعادة التقديم كل بختمها', () => {
    expect(stampByStage(out(), capstoneStage({ status: 'accepted' })).meta.stamp).toBe('مقيَّمة');
    expect(stampByStage(out(), capstoneStage({ status: 'returned' })).meta.stamp).toBe('معادة للتحسين');
    expect(stampByStage(out(), capstoneStage({ status: 'returned' }, { resubmission: { used: true } })).meta.stamp).toBe('مسودة إعادة تقديم');
  });
  it('المعتمدة لا يُضاف إليها ختم', () => {
    const o = out(); o.meta.stamp = null; o.meta.live = false;
    const r = stampByStage(o, capstoneStage({ status: 'approved' }));
    expect(r.meta.stamp).toBeNull();
    expect(r.meta.pdfName.endsWith('-معتمدة')).toBe(true);
  });
  it('النظيفة بلا ختم ولا علامة ولا رمز تحقق، واسمها يقول ذلك', () => {
    const r = stampByStage(out(), capstoneStage({ status: 'submitted' }), { clean: true });
    expect([r.meta.stamp, r.meta.live, r.meta.coverMark, watermarkOf(r.meta)]).toEqual([null, false, undefined, null]);
    expect(r.meta.pdfName.endsWith(CLEAN_FILE_AR)).toBe(true);
  });
  it('بلا حالة يبقى الملف كما بناه القالب', () => {
    const o = out();
    expect(stampByStage(o, null)).toBe(o);
  });
});

// قرار المالك 2026-12-09: الختم الذهبي للمعتمدة وحدها، والنظيفة «نسخة عمل داخلية · رقمها» بلا «غير معتمدة»
import { hasSeal, documentHtml } from './doc.js';
import { DOC_CLEAN_LINE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { metaFor } from './unified-export.js';

describe('مصفوفة الوسم: الحالة × النسخة', () => {
  const base = () => ({ meta: { id: 'MI-CP-1A71863A', pdfName: 'و', title: 'و', live: false }, body: '<p/>' });
  for (const status of ['draft', 'submitted', 'returned', 'accepted']) {
    it(`${status}: موسومة بلا ختم ذهبي، ونظيفة بلا ختم ذهبي وبسطر العمل الداخلي`, () => {
      const st = capstoneStage({ status });
      expect(hasSeal(stampByStage(base(), st).meta)).toBe(false);
      const c = stampByStage(base(), st, { clean: true }).meta;
      expect(hasSeal(c)).toBe(false);
      expect(c.statusLine).toBe(`${DOC_CLEAN_LINE_AR} · MI-CP-1A71863A`);
      expect(c.statusLine).not.toMatch(/غير معتمدة/);
      expect(watermarkOf(c)).toBeNull();
    });
  }
  it('المعتمدة بالختم الذهبي، ونظيفتها بلا ختم', () => {
    const st = capstoneStage({ status: 'approved' });
    expect(hasSeal(stampByStage(base(), st).meta)).toBe(true);
    expect(hasSeal(stampByStage(base(), st, { clean: true }).meta)).toBe(false);
  });
  it('الختم الذهبي لا يُرسم في إغلاق نسخة seal:false', () => {
    expect(documentHtml({ title: 'و', seal: false }, '<p/>')).not.toContain('class="seal"');
    expect(documentHtml({ title: 'و' }, '<p/>')).toContain('class="seal"');
  });
  it('صيغ التصدير الموحد: النظيفة والمعاينة بلا ختم ذهبي، والنظيفة بسطر العمل الداخلي', () => {
    expect(hasSeal(metaFor({ id: 'X' }, 'owner'))).toBe(false);
    expect(hasSeal(metaFor({ id: 'X' }, 'preview'))).toBe(false);
    expect(metaFor({ id: 'X' }, 'owner').statusLine).toBe(`${DOC_CLEAN_LINE_AR} · X`);
  });
});
