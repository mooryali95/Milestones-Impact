// صفحة المبادرة: عند من هي الآن وخطوات مسارها، والتقييم بشكل الأسطر يحفظ قواعد القرار نفسها
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { capPath, capTurn } from './screens/CapHead.jsx';
import { leftAr } from './DecisionStage.jsx';

const ago = (d) => new Date(Date.now() - d * 864e5 - 6e4).toISOString();
const path = (cur) => ['card', 'chapters', 'submitted', 'accepted', 'approved'].map((key, i) => ({ key, label: key, state: i < cur ? 'done' : i === cur ? 'current' : 'todo', at: i < cur ? ago(9 - i) : null }));
const mk = (o) => ({ sections: [], capstone: { status: 'submitted' }, path: path(3), ...o });

describe('capTurn: عند من المبادرة', () => {
  const at = (n) => mk({ decision_state: { stage: 'submitted', waiting_on: 'reviewer', since: ago(n) } });
  it('قرارك حين لا مراجع، وقرار المراجع حين تُسند إليه، والمثنى مجرور', () => {
    expect(capTurn(at(12))).toMatchObject({ hot: true, text: 'تنتظر قرارك منذ 12 يومًا' });
    expect(capTurn(at(2)).text).toBe('تنتظر قرارك منذ يومين');
    expect(capTurn(at(0)).text).toBe('تنتظر قرارك');
    expect(capTurn(at(3), { reviewer: { state: 'assigned', name: 'خبير' } }).text).toBe('تنتظر قرار المراجع منذ ثلاثة أيام');
    expect(capTurn(at(3), { reviewer: { state: 'none' } }).text).toBe('تنتظر قرارك منذ ثلاثة أيام');
  });
  it('عند المشارك والراعي بلا تنبيه، والمعتمدة بتاريخها إن لم يكن في سطر الاعتماد', () => {
    expect(capTurn(mk({ decision_state: { stage: 'returned', waiting_on: 'participant', since: ago(4) } }))).toEqual({ text: 'عند المشارك منذ أربعة أيام' });
    expect(capTurn(mk({ decision_state: { stage: 'accepted', waiting_on: 'sponsor', since: ago(1) } })).hot).toBeUndefined();
    const s = { decision_state: { stage: 'approved', waiting_on: 'none', since: '2026-12-01T10:00:00Z' } };
    expect(capTurn(mk(s)).text).toMatch(/^اعتُمدت /);
    expect(capTurn(mk({ ...s, approval: { at: '2026-12-01T10:00:00Z' } }))).toBe(null);
    expect(capTurn({})).toBe(null);
  });
});

describe('capPath: خطوات المشهد', () => {
  it('خطوات الخادم ثم التنفيذ، والحالية تقول عند من', () => {
    const p = capPath(mk({ decision_state: { stage: 'submitted', waiting_on: 'reviewer', since: ago(1) } }));
    expect(p.map((x) => x.key)).toEqual(['card', 'chapters', 'submitted', 'accepted', 'approved', 'run']);
    expect(p[3]).toMatchObject({ st: 'now', note: 'عندك الآن', title: 'المراجعة' });
    expect(p[4].note).toBe('بعد القرار');
    expect(p[5]).toMatchObject({ st: 'next', note: 'بعد الاعتماد', tab: true });
  });
  it('المعتمدة: التنفيذ هو الآن. وبلا مسار لا خطوات', () => {
    const p = capPath(mk({ capstone: { status: 'approved' }, path: path(5), decision_state: { stage: 'approved', waiting_on: 'none' } }));
    expect(p.filter((x) => x.st === 'now').map((x) => x.key)).toEqual(['run']);
    expect(capPath(mk({ path: null }))).toEqual([]);
  });
});

describe('leftAr: ما بقي من الأبعاد', () => {
  it('العدد بصيغته', () => {
    for (const n of [1, 2, 3, 6]) expect(renderToStaticMarkup(<p>{leftAr(n)}</p>)).toContain('لتعتمد');
    expect(leftAr(2)).toBe('قيّم بُعدين لتعتمد');
  });
});
