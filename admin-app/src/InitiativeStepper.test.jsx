// المرحلة 2.5: مسار المبادرة في رأس صفحتها وفي ملف المشارك، والتقييم الختامي بإعداد البرنامج
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import InitiativeStepper, { stepLine } from './InitiativeStepper.jsx';
import { capstonePath } from '../../supabase/functions/leaders-api/capstone-path.js';
import { METRIC_TIP_AR } from '../../supabase/functions/leaders-api/labels.js';
import { capstoneConfig } from '../../supabase/functions/leaders-api/capstone.js';

const path = capstonePath({
  capstone: { status: 'approved', submitted_at: '2026-11-02T08:00:00Z', approved_at: '2026-11-03T08:00:00Z', approved_by: 'boss@mi.sa', score: 82 },
  card: { id: 'c1', status: 'reviewed', reviewed_at: '2026-10-20T08:00:00Z' }, readiness: 100, cfg: null,
  events: [
    { action: 'capstone.accept', created_at: '2026-11-03T08:00:00Z', entity_id: 'p', actor_type: 'admin', actor: 'boss@mi.sa', after: { as: 'admin' } },
    { action: 'capstone.approve-pending', created_at: '2026-11-03T08:00:00Z', entity_id: 'p', actor_type: 'admin', actor: 'boss@mi.sa', after: {} },
  ],
  participant: { full_name: 'سارة' },
});

describe('InitiativeStepper', () => {
  it('الكامل: كل خطوة بتاريخها ومن وبأي صفة، والاعتماد بطريقته', () => {
    const html = renderToStaticMarkup(<InitiativeStepper path={path} />);
    for (const l of ['بطاقة المبادرة', 'الفصول', 'التقديم', 'القبول', 'الاعتماد']) expect(html).toContain(l);
    expect(html).not.toContain('تأييد الراعي');
    expect(html).toContain('القائد');
    expect(html).toContain('سارة');
    expect(html).toContain('الإدارة');
    // البريد لا يظهر أبدًا (مسار المبادرة بلا بريد): الفريق اسمًا وصفة، و«فريق البرنامج» لمن لم يُعرف
    expect(html).not.toContain('@');
    expect(html).toContain('اعتُمدت ضمن دفعة');
    expect(html).toContain('data-testid="initiative-stepper"');
  });
  it('المختصر: سطر واحد والخطوة الحالية معلنة، والتفاصيل في التلميح', () => {
    const draft = capstonePath({ capstone: { status: 'submitted', submitted_at: '2026-11-02T08:00:00Z' }, card: { status: 'reviewed' }, cfg: { sponsor_endorsement: true } });
    const html = renderToStaticMarkup(<InitiativeStepper path={draft} compact />);
    expect(html).toContain('الخطوة الحالية: القبول');
    expect(html).toContain('تأييد الراعي');
    expect(html).toContain('aria-current="step"');
  });
  it('بلا مسار لا شيء', () => {
    expect(renderToStaticMarkup(<InitiativeStepper path={null} />)).toBe('');
    expect(stepLine({ at: null, by_role: 'القائد', by: null })).toBe('القائد');
  });
});

describe('التلميحات والإعداد', () => {
  it('تلميح الجاهزية بحد البرنامج', () => expect(METRIC_TIP_AR.readiness(85)).toBe('جاهزية التقديم: نصفها اكتمال الفصول المطلوبة ونصفها فحوص الاتساق. التقديم يتطلب 85٪'));
  it('الإعداد مفتوح افتراضيًا، والمفتاح في شاشة إعداد الوثيقة', () => {
    expect(capstoneConfig(null).show_final_before_submit).toBe(true);
    const src = readFileSync('admin-app/src/screens/CapstoneSettings.jsx', 'utf8');
    expect(src).toContain('إظهار التقييم الختامي قبل تقديم الوثيقة');
    expect(src).toContain('لهذا البرنامج');
  });
  it('مصدر واحد للحجب في الخادم: وثيقة الإدارة وملف المشارك وختامي المستشار', () => {
    const cap = readFileSync('supabase/functions/leaders-api/capstone.ts', 'utf8');
    expect(cap).toMatch(/finalScoreView\(raw, c, state\.cfg\)/);
    const file = readFileSync('supabase/functions/leaders-api/file.ts', 'utf8');
    expect(file.match(/finalGated\(/g).length).toBeGreaterThanOrEqual(3);
    expect(file).toContain("import { finalScoreView } from './capstone-path.js'");
  });
});

describe('حارس العرض: لا بريد في شريط المسار ولو وصل من حمولة قديمة', () => {
  it('الكامل والتلميح بلا «@»', () => {
    const old = [{ key: 'approved', label: 'الاعتماد', state: 'done', at: '2026-11-03T08:00:00Z', by: 'boss@mi.sa', by_role: 'الإدارة' }];
    expect(renderToStaticMarkup(<InitiativeStepper path={old} />)).not.toContain('@');
    expect(renderToStaticMarkup(<InitiativeStepper path={old} compact />)).not.toContain('@');
    expect(stepLine(old[0])).not.toContain('@');
  });
});

describe('المرحلة 6: الخطوة زر يفتح لوحًا واحدًا', () => {
  it('بلا onSelect الشريط ثابت كما كان، والمختصر بلا أزرار', () => {
    expect(renderToStaticMarkup(<InitiativeStepper path={path} />)).not.toContain('<button');
    expect(renderToStaticMarkup(<InitiativeStepper path={path} compact onSelect={() => {}} />)).not.toContain('<button');
  });
  it('كل خطوة زر بـaria-expanded وaria-controls، ولوح واحد للمختارة', () => {
    const html = renderToStaticMarkup(<InitiativeStepper path={path} selected="accepted" onSelect={() => {}} renderPanel={(s) => <p>لوح {s.key}</p>} />);
    expect(html.match(/<button/g).length).toBe(path.length);
    expect(html.match(/aria-expanded="true"/g).length).toBe(1);
    // aria-controls على الخطوة المفتوحة وحدها، فلا مرجع لعنصر غائب
    expect(html.match(/aria-controls="ist-panel"/g).length).toBe(1);
    expect(renderToStaticMarkup(<InitiativeStepper path={path} onSelect={() => {}} renderPanel={() => null} />)).not.toContain('aria-controls');
    expect(html.match(/role="region"/g).length).toBe(1);
    expect(html).toContain('aria-labelledby="ist-step-accepted"');
    expect(html).toContain('لوح accepted');
    expect(html).not.toContain('@');
  });
});
