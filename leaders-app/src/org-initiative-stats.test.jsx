// @vitest-environment jsdom
// إحصائيات المبادرات في بوابة الجهة (قرار المالك 2026-12-09، إذن initiative_stats): أرقام مجمّعة من الخادم وحده، بلا أسماء،
// والمتوسط مكتوم دون الحد بسطر يقوله، و«مكتملة» بعد «معتمدة» في سجل الجهة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
const { InitiativeStats } = await import('./screens/OrgPortal.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root; let el;
afterEach(() => { act(() => root?.unmount()); el?.remove(); });
const render = (node) => { el = document.createElement('div'); document.body.append(el); root = createRoot(el); act(() => root.render(node)); };
const S = {
  total: 12, by_stage: { not_started: 2, card: 4, chapters: 3, submitted: 0, returned: 0, accepted: 0, sponsor: 0, approved: 3 },
  card_states: { draft: 1, waiting: 2, approved: 1 }, approved: 3, complete: 1, ready_bands: null, avg_readiness: null, avg_suppressed: true, min_cohort: 5,
};

describe('إحصائيات المبادرات للجهة', () => {
  it('المراحل بأعدادها وتفصيل البطاقة، والمعتمدة مقابل المكتملة، والنطاقات، وكتم المتوسط', () => {
    render(<InitiativeStats s={S} />);
    const box = el.querySelector('[data-testid=org-initiative-stats]');
    expect(box.querySelector('h2').textContent).toBe('إحصائيات المبادرات');
    expect(box.querySelector('[data-stage=card]').textContent).toContain('البطاقة 4 (مسودة 1 · بانتظار الاعتماد 2 · معتمدة 1)');
    expect(box.querySelector('[data-stage=approved]').textContent).toContain('معتمدة 3');
    expect(box.querySelector('[data-testid=org-stats-complete]').textContent).toBe('مكتملة بكل بنودها 1');
    // المرحلة الخالية تُقرأ ولا تُرسم: عددها في data-n وتخفيها الأنماط
    expect(box.querySelector('[data-stage=submitted]').dataset.n).toBe('0');
    // دون الحد: النطاقات والمتوسط مكتومان معًا في الخادم، وسطر يقول ذلك
    expect(box.querySelector('[data-testid=org-stats-suppressed]').textContent).toContain('تُعرض النطاقات والمتوسط من 5 مشاركين فأكثر');
    expect(box.textContent).not.toContain('أقل من 50');
    expect(box.textContent).not.toContain('متوسط جاهزية التقديم');
  });
  it('المتوسط ظاهر من الحد فأكثر، ولا كتلة بلا إحصاء', () => {
    render(<InitiativeStats s={{ ...S, ready_bands: { lt50: 2, '50_79': 3, '80p': 2 }, avg_readiness: 64, avg_suppressed: undefined }} />);
    expect(el.textContent).toContain('أقل من 50: 2 · 50 إلى 79: 3 · 80 فأكثر: 2');
    expect(el.textContent).toContain('متوسط جاهزية التقديم 64٪');
    expect(el.querySelector('[data-testid=org-stats-suppressed]')).toBeNull();
    act(() => root.unmount()); el.remove();
    render(<InitiativeStats s={null} />);
    expect(el.querySelector('[data-testid=org-initiative-stats]')).toBeNull();
  });
});
