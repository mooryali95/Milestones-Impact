// لجنة التحكيم، المرحلة الرابعة: ما يراه المشارك حالة واحدة، بلا هوية محكّم ولا عدد
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PanelResult } from './screens/Capstone.jsx';
import HowEvaluated from './screens/HowEvaluated.jsx';

describe('PanelResult', () => {
  it('pending line only', () => {
    expect(renderToStaticMarkup(<PanelResult panel={{ state: 'pending' }} />)).toContain('قيد تحكيم اللجنة');
  });
  it('closed: score and chair summary, no judge data', () => {
    const h = renderToStaticMarkup(<PanelResult panel={{ state: 'closed', score: 82, summary: 'مبادرة متينة' }} />);
    expect(h).toContain('82 من 100');
    expect(h).toContain('مبادرة متينة');
    expect(h).not.toMatch(/محكّم|رئيس/);
  });
  it('closed: advisory tag and line (T-04)', () => {
    const h = renderToStaticMarkup(<PanelResult panel={{ state: 'closed', advisory: true, score: 82, summary: null }} />);
    expect(h).toContain('data-testid="panel-advisory"');
    expect(h).toContain('استشارية');
    expect(h).toContain('تقييم اللجنة استشاري، والقرار في وثيقتك يصدره فريق البرنامج.');
  });
  it('pending: no advisory tag', () => {
    expect(renderToStaticMarkup(<PanelResult panel={{ state: 'pending' }} />)).not.toContain('panel-advisory');
  });
  it('nothing without a panel', () => {
    expect(renderToStaticMarkup(<PanelResult panel={null} />)).toBe('');
  });
  it('HowEvaluated: panel line only when panel is on', () => {
    const policy = { weights: { project: 50 }, thresholds: {}, version: '1' };
    expect(renderToStaticMarkup(<HowEvaluated policy={policy} />)).not.toContain('how-panel');
    expect(renderToStaticMarkup(<HowEvaluated policy={policy} panel />)).toContain('how-panel');
  });
});
