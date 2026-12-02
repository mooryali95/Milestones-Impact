// ختم الملف واسمه من حالة الوثيقة (المرحلة 3): لا نسخة مقدَّمة مختومة «مسودة»، والنظيفة بلا ختم ولا علامة ولا رمز تحقق
import { describe, expect, it } from 'vitest';
import { CLEAN_FILE_AR, stampByStage } from './stage-stamp.js';
import { watermarkOf } from './doc.js';
import { capstoneStage } from '../../../supabase/functions/leaders-api/capstone-stage.js';

const out = () => ({ meta: { pdfName: 'وثيقة-المبادرة-رقمنة', stamp: 'مسودة عمل', live: true, title: 'x', coverMark: '<div/>' }, body: '<p/>' });

describe('stampByStage', () => {
  it('المقدَّمة بختمها واسمها، والعلامة المائية بنص الحالة', () => {
    const r = stampByStage(out(), capstoneStage({ status: 'submitted' }));
    expect(r.meta.stamp).toBe('مقدَّمة للمراجعة');
    expect(r.meta.pdfName).toBe('وثيقة-المبادرة-رقمنة-مقدمة');
    expect(watermarkOf(r.meta).text).toBe('مقدَّمة للمراجعة');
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
