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
  it('العلامة المؤيَّدة: الرمز والاسم أولًا، ثم الأفعال، ثم فاصل وشعار المنظومة الأم آخرًا', async () => {
    const h = await render(<TopBar tag="لوحة الخبير" tagHref="/" end={<button>خروج</button>} master={<a href="https://x" className="topbar-mi">ش</a>} />);
    const inner = h.querySelector('header.topbar > .topbar-in');
    const kids = [...inner.children];
    expect(kids[0].matches('a.tag.topbar-home')).toBe(true);
    expect(kids[0].querySelector('.pm-symbol')).not.toBeNull();
    expect(kids[0].querySelector('.tag-text').textContent).toBe('لوحة الخبير');
    expect(kids.at(-2).className).toBe('topbar-end');
    expect(kids.at(-2).textContent).toBe('خروج');
    expect(kids.at(-1).className).toBe('topbar-master');
    expect(kids.at(-1).querySelector('.topbar-sep').getAttribute('aria-hidden')).toBe('true');
    expect(kids.at(-1).lastElementChild.className).toBe('topbar-mi');
  });
  it('بلا رابط: الاسم نص، وبلا master لا فاصل', async () => {
    const h = await render(<TopBar tag="لوحة الجهة" end={<button>خروج</button>} />);
    expect(h.querySelector('span.tag .tag-text').textContent).toBe('لوحة الجهة');
    expect(h.querySelector('.topbar-master')).toBeNull();
    expect([...h.querySelector('.topbar-in').children].at(-1).className).toBe('topbar-end');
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
  it('شعار المنظومة الأم في الترويستين رابط الموقع الأم في تبويب جديد، بلمعة لا تعمل مع تقليل الحركة', () => {
    const app = code('App.jsx'), brand = code('../../shared/brand/MasterLink.jsx'), css = code('../../shared/css/master-glint.css');
    // المكوّن ولمعته مشتركان مع تطبيق المصفوفة، والقادة يستوردهما ولا ينسخهما
    expect(code('BrandMark.jsx')).toContain("from '../../shared/brand/MasterLink.jsx'");
    expect(code('main.jsx')).toContain("import '../../shared/css/master-glint.css';");
    expect(app).toContain('<MasterLink src={logo} href={SITE_URL} />');
    // صفحات الرمز (لا بيت لها ولا رجوع) تُبقي الشعار صورة بلا رابط
    expect(app).toContain('<MasterLink src={logo} href={home || back ? SITE_URL : null} />');
    expect(brand).toContain('target="_blank" rel="noopener" aria-label={MASTER_LABEL}');
    expect(brand).toContain("'Milestone Impact — المنظومة الأم (يفتح في تبويب جديد)'");
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.topbar-mi::after/);
    expect(css).not.toMatch(/mi-glint[^;]*infinite/);
  });
  it('خروج الخبير والجهة في الترويسة لا في بطاقة الترحيب', () => {
    for (const f of ['screens/ExpertPortal.jsx', 'screens/OrgPortal.jsx']) {
      const s = code(f);
      expect(s, f).toMatch(/import \{ HeaderActions(, HeaderIdentity)?(, HeaderLead)?(, PHONE_MENU_QUERY)? \} from '..\/TopBar.jsx'/);
      const blocks = [...s.matchAll(/<HeaderActions>([\s\S]*?)<\/HeaderActions>/g)].map((m) => m[1]);
      expect(blocks.some((b) => b.includes('>خروج<')), f).toBe(true);
      expect(blocks.some((b) => b.includes('<AccountSwitch')), f).toBe(true);
    }
  });
});
