// صفحة الأداة في القارئ (تصور استقبال الأدوات v2، T3): تهيئة المتن، وفهرس الأدوات، وجدول المقارنة على اللوحة
import { describe, expect, it } from 'vitest';
import { prepareToolMd, toolForChapter } from './tool-reader.js';
import { readingBlocks } from '../../src/lib/brand/book.js';
import { toolsIndexOf } from '../../supabase/functions/leaders-api/tools.js';
import { featureGate } from '../../supabase/functions/leaders-api/features.js';

describe('تهيئة متن الأداة', () => {
  it('المرساة تُنزع من العنوان وتصير خريطة إلى نصه', () => {
    const r = prepareToolMd('## ما هي، وأي سؤال تجيب {#what}\nنص\n## كيف تبنيها {#how}\nخطوة');
    expect(r.md).toBe('## ما هي، وأي سؤال تجيب\nنص\n## كيف تبنيها\nخطوة');
    expect(r.anchors).toEqual({ what: 'ما هي، وأي سؤال تجيب', how: 'كيف تبنيها' });
  });
  it('الإحالة إلى القسم تصير اسمه، والمجهول يسقط', () => {
    expect(prepareToolMd('انظر [[sec:M-CH4-01]].').md).toBe('انظر «إعادة تعريف المعلم» في الكتاب.');
    expect(prepareToolMd('انظر [[sec:X-CH9-99]].').md).toBe('انظر .');
  });
  it('الإحالة إلى أداة تصير عنوانها إن عُرف، ووسم الرقم رقمه', () => {
    expect(prepareToolMd('مع [[tool:I-T-toc]]', { 'I-T-toc': 'نظرية التغيير' }).md).toBe('مع أداة «نظرية التغيير»');
    expect(prepareToolMd('مع [[tool:I-T-toc]]').md).toBe('مع ');
    expect(prepareToolMd('{=9:copied} ثم {=4.5:derived=9/2} و{=40%:illus} و{=6٫5:illus}').md).toBe('9 ثم 4.5 و40% و6٫5');
  });
});

describe('فهرس الأدوات وزر الحقل', () => {
  const row = (id, chapters, o = {}) => ({ tool_id: id, version: 1, published: true, meta: { title: id, dimension: 'milestone', chapters, min_level: 'beginner' }, ...o });
  const LV = { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' };
  it('الفهرس بلا متن، والمنشور الظاهر لمستواه وحده', () => {
    const ix = toolsIndexOf([row('M-T-charter', ['initiative-charter'], { body: 'سر' }), row('M-T-cost', ['cost-plan'], { published: false }),
      row('M-T-risks', ['raid'], { meta: { title: 'خ', dimension: 'milestone', chapters: ['raid'], min_level: 'advanced' } })], LV, 'project');
    expect(ix).toEqual([{ id: 'M-T-charter', title: 'M-T-charter', chapters: ['initiative-charter'] }]);
    expect(JSON.stringify(ix)).not.toMatch(/سر/);
  });
  it('الفصل يجد أداته، وغيره لا', () => {
    const ix = [{ id: 'M-T-charter', title: 'أ', chapters: ['initiative-charter'] }];
    expect(toolForChapter(ix, 'initiative-charter')?.id).toBe('M-T-charter');
    expect(toolForChapter(ix, 'wbs')).toBeNull();
    expect(toolForChapter(null, 'wbs')).toBeNull();
  });
  it('العلم المطفأ يجيب الفهرس بقائمة فارغة لا بخطأ', () => {
    expect(featureGate('tools.index', { tools: false })).toEqual({ soft: { success: true, tools: [] } });
    expect(featureGate('tools.index', { tools: true })).toBeNull();
  });
});

describe('جدول المقارنة على اللوحة', () => {
  it('كل صف يحمل رؤوس أعمدته، كما في طبعة PDF', () => {
    const b = readingBlocks('@compare المدارس\nما تركز عليه | ما نأخذه\nPMI | المجالات | العمق\nPRINCE2 | الحوكمة | البوابات\n');
    expect(b).toEqual([
      { type: 'h3', text: 'المدارس' },
      { type: 'li', marker: '◆', text: '**PMI**: ما تركز عليه: المجالات · ما نأخذه: العمق' },
      { type: 'li', marker: '◆', text: '**PRINCE2**: ما تركز عليه: الحوكمة · ما نأخذه: البوابات' },
    ]);
  });
  it('الرسوم الأخرى كما كانت', () => {
    expect(readingBlocks('@chain س\nأ | ب\n')).toEqual([{ type: 'h3', text: 'س' }, { type: 'li', marker: '◆', text: 'أ · ب' }]);
  });
});

describe('ملحق الأدوات في طبعة PDF (T4)', async () => {
  const { bookHtml } = await import('../../src/lib/brand/book.js');
  const parts = [{ key: 'milestone', roman: 'I', label: 'الجزء الأول', title: 'إدارة المشروعات', short: 'Milestone' }];
  const base = { ref: 'R', issued_at: '2026-12-12T00:00:00Z', name: 'س', email: 'e', code: 'M1', chapters: [{ dimension: 'milestone', title: 'باب', md: 'نص', reflection: '' }],
    tools: [{ dimension: 'milestone', title: 'عدة', summary: 'ملخص' }] };
  it('ملحق منفصل عن «عدّة القائد» في الفهرس والمتن', () => {
    const html = bookHtml({ ...base, tool_pages: [{ id: 'M-T-risks', dimension: 'milestone', title: 'سجل المخاطر', md: '## كيف تبنيها\nخطوة أولى' }] }, parts);
    expect(html).toMatch(/عدّة القائد/);
    expect(html).toMatch(/<b>ملحق الأدوات<\/b>/);
    expect(html).toMatch(/data-tool-pages/);
    expect(html).toMatch(/خطوة أولى/);
    expect(html.indexOf('data-tool-pages')).toBeGreaterThan(html.indexOf('<h2>عدّة القائد</h2>'));
  });
  it('بلا أدوات مفعّلة لا ملحق', () => {
    const html = bookHtml(base, parts);
    expect(html).not.toMatch(/<b>ملحق الأدوات<\/b>/);
    expect(html).not.toMatch(/data-tool-pages/);
  });
});
