// سطر الجهة والدفعة في القوائم المشتركة، وما يُقال حين لا يكتمل طابور الدفعة أو تتعذر مواضع البنود
import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RatersAwaiting } from './PortalConsent.jsx';
import Advisor360 from './screens/Advisor360.jsx';
import { narrowQueue, narrowReviews, scopeFailed } from './xp-scope.js';
import { queueShort } from './xp-queue.js';
import { inboxTally } from './xp-inbox.js';

const HZ = { org_id: 'o1', org_name: 'جهة الأفق', cohort_id: 'cA', cohort_name: 'دفعة أ' };
const ONE = { org_id: null, org_name: null, cohort_id: 'cB', cohort_name: 'دفعة ب' };
const html = (el) => renderToStaticMarkup(el);
const scopes = (s) => [...s.matchAll(/data-testid="xp-scope">([^<]*)</g)].map((m) => m[1]);

it('المقيّمون المنتظرون: السطر لبوابة الخبير، ومسؤول الجهة لا تصله الحقول فلا سطر', () => {
  const x = { id: 'r1', participant: 'خالد', relation_ar: 'مدير', email: 'r@example.test', flags_ar: ['بريد عام'] };
  expect(scopes(html(<RatersAwaiting items={[{ ...x, ...HZ }, { ...x, id: 'r2', ...ONE }]} onDecide={() => {}} />))).toEqual(['جهة الأفق · دفعة أ', 'أفراد · دفعة ب']);
  expect(html(<RatersAwaiting items={[x]} onDecide={() => {}} />)).not.toContain('xp-scope');
});

it('تقييم 360: السطر تحت اسم المشارك في «بانتظار اعتمادك» وفي التقارير', () => {
  const c = { participant: 'منى', nominees: [], counts: {} };
  const s = html(<Advisor360 initial={{ success: true, approvals: [{ ...c, id: 'a', ...HZ }], reports: [{ ...c, id: 'b', status: 'closed', ...ONE }] }} />);
  expect(scopes(s)).toEqual(['جهة الأفق · دفعة أ', 'أفراد · دفعة ب']);
});

describe('دفعة لم يصل كل طابورها', () => {
  const D = { success: true, items: [], capstones: [], queue_total: 40, scopes: [{ ...HZ, card: 38, card_all: 38 }, { ...ONE, card: 2, card_all: 2 }] };
  it('queueShort: إجمالي الدفعة أكبر من محمّلها، وبلا دفعة أو باكتمالها لا', () => {
    const b = narrowReviews(D, 'cB');
    expect([b.queue_total, queueShort(b, 'cB'), queueShort(D, ''), queueShort(narrowReviews({ ...D, scopes: [D.scopes[0]] }, 'cB'), 'cB')]).toEqual([2, true, false, false]);
  });
});

it('تعذّر مواضع البنود: لا يُصفّى بها، فالأعداد أعداد العمل كله', () => {
  const D = { success: true, advisor: true, scope_error: true, items: [{ id: 'g1', status: 'submitted', learning_models: { key: 'initiative-charter' } }], capstones: [], gates_counted: 1, queue_total: 1 };
  expect([scopeFailed(null, undefined, {}), scopeFailed({}, D)]).toEqual([false, true]);
  expect(narrowReviews(D, 'cA')).toBe(D);
  expect(inboxTally({ reviews: narrowReviews(D, 'cA') }).by.card).toBe(1);
  const q = { scope_error: true, items: [{ key: 'rubric', n: 2 }] };
  expect(narrowQueue(q, 'cA')).toBe(q);
});

it('الختامي مع «المحال إليّ»، والرسالة تفتح بندها بلا دفعة مختارة في الحال والعنوان معًا', () => {
  const src = readFileSync('leaders-app/src/screens/ExpertPortal.jsx', 'utf8');
  expect(src).toMatch(/const finalsIn = [^\n]*\(d\.team_finals \|\| \[\]\)\.filter\(\(x\) => !onlyRef \|\| !!x\.referred\)/);
  expect(src).toMatch(/const refCount = [^\n]*team_finals/);
  expect(src).toMatch(/onAction=\{\(anchor\) => \{[^\n]*setCohortQ\(''\); replaceXpQuery\(\{ k: null, cohort: null, by_org: null \}\)/);
});
