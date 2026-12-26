// @vitest-environment jsdom
// الورقة على الهاتف: الرجوع يغلقها (ويسأل إن كان فيها تعديل)، والانتقال من داخلها إلى صفحة أخرى ليس رجوعًا فلا يسأل
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { useBackClose } from './ui.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const Sheet = ({ onClose }) => { useBackClose(onClose); return <p>ورقة</p>; };
beforeEach(() => {
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  document.documentElement.setAttribute('data-mobile-ui', 'on');
  window.history.replaceState(null, '', '#/leaders/programs?q=1');
  host = document.createElement('div'); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); document.documentElement.removeAttribute('data-mobile-ui'); });
const pop = (url) => { window.history.replaceState(null, '', url); window.dispatchEvent(new PopStateEvent('popstate')); };

describe('رجوع الورقة', () => {
  it('الرجوع إلى صفحة الورقة نفسها يطلب إغلاقها ويعيد علامتها', async () => {
    const onClose = vi.fn();
    await act(async () => root.render(<Sheet onClose={onClose} />));
    expect(window.history.state.adminSheet).toBeTruthy();
    pop('#/leaders/programs');
    expect(onClose).toHaveBeenCalledOnce();
    expect(window.history.state.adminSheet).toBeTruthy();
  });
  it('الانتقال إلى صفحة أخرى والورقة لم تُفكَّك بعد لا يطلب إغلاقها ولا يكتب علامتها', async () => {
    const onClose = vi.fn();
    await act(async () => root.render(<Sheet onClose={onClose} />));
    pop('#/leaders/programs/p9');
    expect(onClose).not.toHaveBeenCalled();
    expect(window.history.state?.adminSheet).toBeUndefined();
  });
});
