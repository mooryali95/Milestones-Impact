// @vitest-environment jsdom
// صف مبادرة لم تبدأ (بلا بطاقة ولا وثيقة): لا «عرض» ولا «تحميل»، والسبب مكتوب مكانهما (قرار المالك 2026-12-21)
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RowDoc, ROW_NO_DOC_AR } from './screens/Capstones.jsx';
import { UIProvider } from './ui.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const draw = (props) => act(() => root.render(<UIProvider><RowDoc id="p1" name="مبادرة" status="draft" {...props} /></UIProvider>));

describe('عمود «الوثيقة» في صف المبادرة', () => {
  it('لم يبدأ: السبب نصًا، ولا زر يُضغط', async () => {
    await draw({ stage: 'not_started' });
    expect(host.querySelector('[data-testid="row-nodoc"]').textContent).toBe(ROW_NO_DOC_AR);
    expect(host.querySelectorAll('button').length).toBe(0);
  });
  it('له بطاقة أو وثيقة: الزران كما كانا', async () => {
    for (const stage of ['card', 'chapters', 'approved', undefined]) {
      await draw({ stage });
      expect(host.querySelector('[data-testid="row-view"]'), String(stage)).toBeTruthy();
      expect(host.querySelector('[data-testid="row-pdf"]'), String(stage)).toBeTruthy();
      expect(host.querySelector('[data-testid="row-nodoc"]')).toBeNull();
    }
  });
});
