// فتح ورقة طلب الحذف من الشريط لا يضيع إن أُلغي الرسم الأول لملف المشارك وأُعيد (شاشة كسولة)، ثم يُمسح الطلب
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { act, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import { askOpen, dropOpen, wantsOpen } from './screens/Erasure.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; sessionStorage.clear(); });

it('الورقة تُفتح ولو أُعيد الرسم الأول، والطلب يبقى حتى يثبت ثم يُمسح', async () => {
  askOpen('p1');
  let ready = false, arrive;
  const wait = new Promise((ok) => { arrive = () => { ready = true; ok(); }; });
  const Late = () => { if (!ready) throw wait; return null; };
  const File = () => { const [open] = useState(() => wantsOpen('p1')); useEffect(() => { dropOpen('p1'); }, []); return <b>{open ? 'مفتوحة' : 'ضاعت'}</b>; };
  const el = document.body.appendChild(document.createElement('div'));
  root = createRoot(el);
  await act(async () => { root.render(<Suspense fallback="ينتظر"><File /><Late /></Suspense>); });
  expect([el.textContent, wantsOpen('p1')]).toEqual(['ينتظر', true]);
  await act(async () => { arrive(); await wait; });
  expect([el.textContent, wantsOpen('p1')]).toEqual(['مفتوحة', false]);
});

it('ملف شخص آخر لا يفتح ولا يمسح، والملف يقرأ ثم يمسح بعد الرسم', () => {
  askOpen('p1');
  dropOpen('p2');
  expect([wantsOpen('p2'), wantsOpen('p1')]).toEqual([false, true]);
  const src = readFileSync(join(__dirname, 'screens/Participants.jsx'), 'utf8');
  expect(src).toContain('useState(() => wantsOpen(id) ||');
  expect(src).toContain('useEffect(() => { dropOpen(id); }, [id]);');
});
