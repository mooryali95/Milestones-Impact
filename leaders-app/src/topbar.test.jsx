// المرحلة 3 (اللغة والتوحيد): ترويسة واحدة لكل الأدوار. المشارك والخبير والجهة والصفحات المستقلة تُبنى على
// TopBar نفسه: الشعار أولًا، ثم اسم اللوحة، ثم أفعال الحساب («خروج» وتبديل الحساب) في آخر الترويسة دائمًا.
// الشاشة التي تملك أفعال حسابها (لوحة الخبير ولوحة الجهة) ترسلها إلى الترويسة بـ HeaderActions بدل بطاقة الترحيب.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import TopBar, { HeaderActions } from './TopBar.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const SRC = join(process.cwd(), 'leaders-app/src');
const code = (p) => readFileSync(join(SRC, p), 'utf8');

async function render(el) {
  const host = document.createElement('div'); document.body.appendChild(host);
  await act(async () => { createRoot(host).render(el); });
  await act(async () => {});
  return host;
}

describe('TopBar', () => {
  afterEach(() => { document.body.innerHTML = ''; });
  it('الشعار ثم الاسم ثم الأفعال في آخر الترويسة', async () => {
    const h = await render(<TopBar logo={<a href="/" className="topbar-logo">ش</a>} tag="لوحة الخبير" end={<button>خروج</button>} />);
    const inner = h.querySelector('header.topbar > .topbar-in');
    const kids = [...inner.children];
    expect(kids[0].className).toBe('topbar-logo');
    expect(inner.querySelector('.tag').textContent).toBe('لوحة الخبير');
    expect(kids.at(-1).className).toBe('topbar-end');
    expect(kids.at(-1).textContent).toBe('خروج');
  });
  it('HeaderActions من داخل الصفحة تظهر في آخر الترويسة لا في مكانها', async () => {
    const h = await render(<TopBar logo={<span />} tag="لوحة الجهة"><main><p>محتوى</p><HeaderActions><button>خروج</button></HeaderActions></main></TopBar>);
    expect(h.querySelector('.topbar-end').textContent).toBe('خروج');
    expect(h.querySelector('main').textContent).toBe('محتوى');
  });
  it('خارج الترويسة تُعرض في مكانها فلا يضيع «خروج»', async () => {
    const h = await render(<div><HeaderActions><button>خروج</button></HeaderActions></div>);
    expect(h.textContent).toBe('خروج');
  });
});

describe('ترويسة واحدة لكل الأدوار', () => {
  it('لا ترويسة مكتوبة باليد في App.jsx: المشارك والصفحات المستقلة على TopBar', () => {
    const app = code('App.jsx');
    expect(app).not.toMatch(/<header className="topbar"/);
    expect(app.match(/<TopBar\b/g) || []).toHaveLength(2);
  });
  it('خروج الخبير والجهة في الترويسة لا في بطاقة الترحيب', () => {
    for (const f of ['screens/ExpertPortal.jsx', 'screens/OrgPortal.jsx']) {
      const s = code(f);
      expect(s, f).toContain("import { HeaderActions } from '../TopBar.jsx'");
      const blocks = [...s.matchAll(/<HeaderActions>([\s\S]*?)<\/HeaderActions>/g)].map((m) => m[1]);
      expect(blocks.some((b) => b.includes('>خروج<')), f).toBe(true);
      expect(blocks.some((b) => b.includes('<AccountSwitch')), f).toBe(true);
    }
  });
});
