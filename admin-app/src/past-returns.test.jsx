// «أُعيد من قبل»: الأحدث ظاهر وما قبله مطوي، ولا يُقال «لم يُعد» حين تتعذر القراءة
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import React from 'react';
import PastReturns from './PastReturns.jsx';

const html = (list) => renderToStaticMarkup(<PastReturns list={list} />);
const x = (reason, version) => ({ at: '2026-12-02T08:00:00Z', by: 'ليلى', reason, version });
describe('أُعيد من قبل', () => {
  it('لا سجل: لا شيء. وتعذّر القراءة يُقال', () => {
    expect([html([]), html(undefined)]).toEqual(['', '']);
    expect(html(null)).toContain('تعذّرت قراءة أسباب الإعادة السابقة');
  });
  it('السبب بنصه ومن أعاد، وما قبله مطوي بعدده، والإعادة بلا سبب تُقال', () => {
    const h = html([x('المؤشرات بلا خط أساس', 2), x(null, 1)]);
    expect(h.indexOf('المؤشرات بلا خط أساس')).toBeLessThan(h.indexOf('<details'));
    expect(h).toContain('ليلى');
    expect(h).toContain('النسخة 2');
    expect(h).toContain('أُعيد بلا سبب مكتوب');
    expect(html([x('سبب')])).not.toContain('النسخة');
  });
});
