// @vitest-environment jsdom
// «ما تغيّر منذ الإعادة» في البطاقة المعاد تسليمها (20261214090000، قرار المالك 2026-12-14): مع النسخة المعادة يظهر الفرق بمكوّن
// المقارنة الواحد بدل سطر «لا تُحفظ»، وبلاها السطر كما كان
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import PrevNote from './screens/PrevNote.jsx';
import { XP_PREV_NOTE_AR } from '../../supabase/functions/leaders-api/labels.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root; let el;
const show = (p) => { el = document.createElement('div'); document.body.append(el); root = createRoot(el); act(() => root.render(<PrevNote p={p} />)); return el; };
afterEach(() => { act(() => root?.unmount()); el?.remove(); });

describe('PrevNote: ما تغيّر', () => {
  it('بلا نسخة سابقة: الملاحظة وسطر «لا تُحفظ»', () => {
    const n = show({ note: 'وضّح', at: '2026-12-08T08:00:00Z', mine: true });
    expect(n.textContent).toContain(XP_PREV_NOTE_AR.noDiff);
    expect(n.querySelector('[data-testid="xp-prev-changes"]')).toBeNull();
  });
  it('مع النسخة السابقة: الفرق بالحقل بدل السطر', () => {
    const n = show({ note: 'وضّح', at: '2026-12-08T08:00:00Z', mine: false, changes: { at: null, fields: [{ key: 'goal', label: 'الهدف', before: 'هدف', after: 'هدف أوضح' }] } });
    expect(n.textContent).not.toContain(XP_PREV_NOTE_AR.noDiff);
    expect(n.textContent).toContain(XP_PREV_NOTE_AR.changes);
    expect(n.textContent).toContain('الهدف');
    expect(n.querySelectorAll('[data-testid="field-diff"]').length).toBe(1);
    expect(n.querySelector('ins')?.textContent).toContain('أوضح');
  });
  it('نسخة سابقة بلا تغيير: يقال ذلك', () => {
    const n = show({ note: 'وضّح', at: null, changes: { at: null, fields: [] } });
    expect(n.textContent).toContain(XP_PREV_NOTE_AR.noChange);
  });
});
