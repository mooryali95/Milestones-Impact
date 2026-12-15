// @vitest-environment jsdom
// سجل الرحلة المشترك (ملف الرحلة الموحد، المرحلة 5): العرض الواحد للإدارة والخبير والجهة، واللحظة بتوقيت المشاهد من مصدر واحد
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import JourneyLedgerList, { ledgerDomains } from '../../shared/ui/JourneyLedgerList.jsx';
import { localMoment } from '../../shared/ui/local-moment.js';
import { localMoment as adminMoment } from '../../admin-app/src/dates.js';
import { scopeLedger } from '../../supabase/functions/leaders-api/journey-scope.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
afterEach(() => { act(() => root?.unmount()); host?.remove(); });
const mount = async (el) => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); await act(async () => root.render(el)); return host; };

const RAW = [
  { at: '2026-11-07T08:00:00Z', domain: 'stage', kind: 'override_skip', text: 'أُعفي من مرحلة', who: { name: 'نورة', role: 'مدير', kind: 'admin', by: 'n@x.sa' }, note: 'سبب-التدخل' },
  { at: '2026-11-05T08:00:00Z', domain: 'doc', kind: 'approve', text: 'اعتُمدت الوثيقة', who: { name: 'خالد', role: 'مستشار', kind: 'expert', by: 'k@x.sa' }, note: 'داخلي', link: 'capstone' },
  { at: '2026-11-04T08:00:00Z', domain: 'book', kind: 'reviewed', text: 'روجع نموذج', who: { name: 'خالد', role: 'مستشار', kind: 'expert', by: 'k@x.sa' } },
];

describe('سجل الرحلة المشترك', () => {
  it('localMoment واحد: لوحة الإدارة تعيد تصدير المصدر المشترك', () => {
    expect(adminMoment).toBe(localMoment);
    expect(localMoment('2026-12-15T12:40:00Z', 'Asia/Riyadh').riyadh).toBe(null);
    expect(localMoment('2026-12-15T12:40:00Z', 'Asia/Kuala_Lumpur').riyadh).toBeTruthy();
  });

  it('المنسق: صفة بلا اسم ولا ملاحظة، والأبواب الظاهرة مما في السجل', async () => {
    const list = scopeLedger(RAW, 'coord', { perms: { list: true, activity: true }, vis: {}, docApprovedNow: true });
    expect(ledgerDomains(list)).toEqual(['all', 'doc', 'stage']);
    const el = await mount(<JourneyLedgerList list={list} testId="op-ledger" />);
    const txt = el.textContent;
    expect(txt).toContain('اعتُمدت الوثيقة');
    expect(txt).toContain('الإدارة');
    for (const k of ['نورة', 'خالد', 'سبب-التدخل', 'داخلي', '@', 'روجع نموذج']) expect(txt).not.toContain(k);
    expect(el.querySelectorAll('.jl-row time').length).toBe(2);
  });

  it('الخبير: اسمه فيما فعله وصفة غيره، والتصفية بالباب', async () => {
    const list = scopeLedger(RAW, 'expert', { viewerEmail: 'k@x.sa', advisor: true, docSees: true });
    const el = await mount(<JourneyLedgerList list={list} />);
    expect(el.textContent).toContain('خالد (مستشار)');
    expect(el.textContent).not.toContain('نورة');
    expect(el.textContent).not.toContain('سبب-التدخل');
    const book = el.querySelector('[data-domain="book"]');
    await act(async () => book.click());
    expect(el.querySelectorAll('.jl-row').length).toBe(1);
  });
});
