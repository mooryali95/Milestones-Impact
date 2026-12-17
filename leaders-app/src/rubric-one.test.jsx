// @vitest-environment jsdom
// المعيار مصدرًا واحدًا (الخيار أ): محرر المعيار يُظهر «مقفل بعد أول تقييم» ومعاينة أثره قبل الحفظ، وطلب السبب عند القفل،
// وصندوق «معيار هذا الفصل لمستواه» بالدرجة الحالية للإدارة والخبير، للقراءة وحدها
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./api.js', () => ({ call: vi.fn(async () => ({ success: true })), xpCall: vi.fn(async () => ({ success: true })) }));
const { RubricEditor, withRubricReason } = await import('../../admin-app/src/screens/CapstoneSettings.jsx');
const { default: ChapterCriteria } = await import('../../shared/ui/ChapterCriteria.jsx');
const { FrameworkCriteria, reviewContext, reviewScoresFor } = await import('./screens/CapstoneReview.jsx');
const { effectiveRubric } = await import('../../supabase/functions/leaders-api/capstone.js');
const { RUBRIC_ONE_AR } = await import('../../supabase/functions/leaders-api/labels.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const roots = [];
const render = (el) => { const div = document.createElement('div'); document.body.appendChild(div); const r = createRoot(div); roots.push([r, div]); act(() => r.render(el)); return div; };
afterEach(() => { for (const [r, div] of roots.splice(0)) { act(() => r.unmount()); div.remove(); } });
const base = effectiveRubric(null).map((r) => ({ key: r.key, title: r.title, dimension: r.dimension, anchors: r.anchors }));
const LIM = { min: 4, max: 6 };

describe('محرر المعيار', () => {
  it('بلا تغيير لا معاينة، والقفل ظاهر بمسار التجاوز', () => {
    const el = render(<RubricEditor value={null} current={null} base={base} limits={LIM} levels={['1', '2', '3', '4']} lock={{ locked: true, reason_min: 10 }} onChange={() => {}} />);
    expect(el.querySelector('[data-testid="rubric-locked"]').textContent).toContain(RUBRIC_ONE_AR.locked);
    expect(el.querySelector('[data-testid="rubric-locked"]').textContent).toContain('سبب مكتوب');
    expect(el.querySelector('[data-testid="rubric-preview"]')).toBeNull();
  });
  it('المعاينة تسمي ما يتغير لكل إطار وأوزان الأولوية، والمعيار بلا إطار يُطلب إطاره', () => {
    const next = base.slice(0, 4).map((r, i) => (i === 0 ? { ...r, title: 'عنوان جديد', dimension: null } : r));
    const el = render(<RubricEditor value={next} current={null} base={base} limits={LIM} levels={['1', '2', '3', '4']} onChange={() => {}} />);
    const p = el.querySelector('[data-testid="rubric-preview"]');
    expect(p.textContent).toContain(RUBRIC_ONE_AR.previewTitle);
    expect(p.textContent).toContain('عنوان جديد');
    expect(p.textContent).toContain(RUBRIC_ONE_AR.general);
    expect(el.querySelectorAll('[data-testid="rubric-preview-weights"] thead th').length).toBe(5);
    expect(el.querySelector('select[aria-invalid="true"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="rubric-locked"]')).toBeNull();
  });
  it('withRubricReason: يطلب السبب عند القفل ويعيد الإرسال به، والإلغاء لا يرسل', async () => {
    const sent = [];
    const send = async (x) => { sent.push(x); return x.rubric_reason ? { success: true } : { success: false, code: 'rubric_locked' }; };
    const asks = ['قصير', 'سبب كافٍ للتغيير'];
    const r = await withRubricReason(send, async () => asks.shift(), 10);
    expect(r.success).toBe(true);
    expect(sent).toEqual([{}, { rubric_reason: 'سبب كافٍ للتغيير' }]);
    const c = await withRubricReason(async () => ({ success: false, code: 'rubric_locked' }), async () => null, 10);
    expect(c.cancelled).toBe(true);
  });
});

describe('صندوق معيار الفصل', () => {
  const crit = [{ key: 'value', title: 'القيمة والدليل', anchors: ['أ', 'ب', 'ج', 'د'] }, { key: 'strategy', title: 'الاتساق الاستراتيجي', anchor: 'العليا' }];
  it('المراسي والبعد والدرجة الحالية أو «لم يُقيَّم بعد»', () => {
    const el = render(<ChapterCriteria criteria={crit} scores={{ value: 3 }} />);
    expect(el.textContent).toContain(RUBRIC_ONE_AR.readerBox);
    expect(el.querySelector('li[data-key] b').getAttribute('title')).toBe(RUBRIC_ONE_AR.feedsInto('القيمة والدليل'));
    expect(el.textContent).toContain(RUBRIC_ONE_AR.current(3, 4));
    expect(el.textContent).toContain(RUBRIC_ONE_AR.notAssessed);
    expect(el.querySelectorAll('input,button,textarea').length).toBe(0);
  });
  it('تقييم الخبير الحي يتقدم على الدرجة المخزنة في السطر كما في الشارة', async () => {
    const { GAP_PANEL_AR } = await import('../../supabase/functions/leaders-api/labels.js');
    const el = render(<ChapterCriteria criteria={crit} scores={{ value: 2 }} own={{ value: 4 }} />);
    const line = el.querySelector('li[data-key="value"] [data-testid="criteria-feeds"]').textContent;
    expect(line).toContain(GAP_PANEL_AR.ownNow(4, 4));
    expect(line).not.toContain(RUBRIC_ONE_AR.current(2, 4));
  });
  it('بلا معايير لا صندوق', () => {
    expect(render(<ChapterCriteria criteria={[]} />).textContent).toBe('');
  });
  it('لوحة الخبير: لكل إطار فصوله ومعياره من ملحق المراجع', () => {
    const x = reviewContext({ success: true, doc: { review: { scores: { value: 4 } }, review_levels: { frameworks: [{ dimension: 'impact', criteria: crit }, { dimension: 'general', criteria: [{ key: 'k', title: 'معيار عام', anchor: 'ع' }] }], chapters: [{ key: 'b', title: 'سجل المنافع', dimension: 'impact' }] } } });
    const el = render(<FrameworkCriteria x={x} />);
    expect(el.querySelectorAll('[data-testid="chapter-criteria"]').length).toBe(2);
    expect(el.textContent).toContain('سجل المنافع');
    expect(el.textContent).toContain(RUBRIC_ONE_AR.general);
    expect(el.textContent).toContain(RUBRIC_ONE_AR.current(4, 4));
    // الخبير المستقل: ما لم يُقيَّم «تقييمك يظهر بعد الحفظ» لا «لم يُقيَّم بعد»
    expect(el.textContent).toContain(RUBRIC_ONE_AR.afterSave);
    expect(el.textContent).not.toContain(RUBRIC_ONE_AR.notAssessed);
  });
  it('السياق المستقل (رأي ثانٍ، لجنة، دور لا يقرّر، تقييم معمّى) بلا درجات', () => {
    const doc = { review: { scores: { value: 4 } } };
    expect(reviewScoresFor({ doc })).toEqual({ value: 4 });
    expect(reviewScoresFor({ doc, my_role: 'lead', can_decide: true })).toEqual({ value: 4 });
    for (const r of [{ doc, blind: true }, { doc, my_role: 'second' }, { doc, my_role: 'panel' }, { doc, my_role: 'member', can_decide: false }]) expect(reviewScoresFor(r)).toBeNull();
    expect(reviewContext({ success: true, doc, my_role: 'panel' }).scores).toBeNull();
  });
  it('درجة قُيِّمت بمعيار سابق لا تُنسب إلى معيار تغيّر بعدها', () => {
    const el = render(<ChapterCriteria criteria={crit} scores={{ value: 3, strategy: 2 }} assessed={[{ key: 'value', title: 'عنوان قديم' }, { key: 'strategy', title: 'الاتساق الاستراتيجي' }]} />);
    expect(el.textContent).not.toContain(RUBRIC_ONE_AR.current(3, 4));
    expect(el.textContent).toContain(RUBRIC_ONE_AR.priorRubric);
    expect(el.textContent).toContain(RUBRIC_ONE_AR.current(2, 4));
  });
  it('تعليل الدفعة الجارية لا يُسأل مرة ثانية عند إعادة الإرسال بسبب القفل', async () => {
    const { withRunningReason } = await import('../../admin-app/src/leaders.js');
    let running = {}; const asks = []; const sent = [];
    const send = async (x) => { sent.push(x); if (!x.reason) return { success: false, code: 'cohort_running', message: 'جارية' }; return x.rubric_reason ? { success: true } : { success: false, code: 'rubric_locked' }; };
    const ask = async (q) => { asks.push(q); return q.includes('المعيار مقفل') ? 'سبب كافٍ للتغيير' : 'تعليل كافٍ للتعديل الجاري'; };
    const r = await withRubricReason((more) => withRunningReason((extra) => { if (extra.reason) running = { reason: extra.reason }; return send({ ...running, ...more, ...extra }); }, ask, true), ask, 10);
    expect(r.success).toBe(true);
    expect(asks.length).toBe(2);
  });
});
