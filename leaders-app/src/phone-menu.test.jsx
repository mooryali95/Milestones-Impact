// قائمة الحساب على الهاتف (TopBar.jsx): زر واحد يفتح لوحًا فيه الاسم والدور والأفعال والمنظومة الأم والخصوصية و«خروج»،
// يُغلق بالنقر خارجه وبـ Escape ويعيد التركيز إلى الزر. على الحاسوب لا دور قائمة ولا تغيير.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import TopBar, { HeaderActions, HeaderIdentity, MASTER_ROW, MENU_LABEL, menuInitial } from './TopBar.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const realMM = globalThis.matchMedia;
function setPhone(on) {
  globalThis.matchMedia = () => ({ matches: on, addEventListener() {}, removeEventListener() {} });
}
async function render(el) {
  const host = document.createElement('div'); document.body.appendChild(host);
  await act(async () => { createRoot(host).render(el); });
  await act(async () => {});
  return host;
}
const bar = (extra = {}) => (
  <TopBar tag="رحلة القادة" menuName="سارة أحمد" menuRole="مشارك" masterHref="https://mi.example" legalHref="/legal" {...extra}
    end={<><button className="msgs-btn">الرسائل</button><button className="link small logout">خروج</button></>} />
);

afterEach(() => { document.body.innerHTML = ''; globalThis.matchMedia = realMM; });

describe('قائمة الحساب على الهاتف', () => {
  it('الحرف الأول من الاسم في الزر', () => {
    expect(menuInitial(' سارة')).toBe('س');
    expect(menuInitial('')).toBe('');
  });

  it('تفتح وتغلق، وفيها الاسم والدور والمنظومة الأم في تبويب جديد والخصوصية وخروج', async () => {
    setPhone(true);
    const h = await render(bar());
    const btn = h.querySelector('button.pm-btn');
    expect(btn.getAttribute('aria-label')).toBe(MENU_LABEL);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    await act(async () => { btn.click(); });
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(h.querySelector('header').classList.contains('menu-open')).toBe(true);
    const menu = h.querySelector('[role="menu"]');
    expect(menu.textContent).toContain('سارة أحمد');
    expect(menu.textContent).toContain('مشارك');
    const m = menu.querySelector('a.pm-master');
    expect(m.textContent).toBe(MASTER_ROW);
    expect(m.getAttribute('target')).toBe('_blank');
    expect(m.getAttribute('rel')).toBe('noopener');
    expect(menu.querySelector('a.pm-legal').getAttribute('href')).toBe('/legal');
    expect(menu.querySelector('.logout').textContent).toBe('خروج');
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(btn);
  });

  it('النقر خارج اللوح يغلقه، والضغط على فعل فيه يغلقه', async () => {
    setPhone(true);
    const h = await render(bar());
    const btn = h.querySelector('button.pm-btn');
    await act(async () => { btn.click(); });
    await act(async () => { document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    await act(async () => { btn.click(); });
    await act(async () => { h.querySelector('.msgs-btn').click(); });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  it('اسم الخبير يصل رأس القائمة من داخل البوابة', async () => {
    setPhone(true);
    const h = await render(<TopBar tag="لوحة الخبير"><HeaderActions><HeaderIdentity name="د. خالد" /><button className="logout">خروج</button></HeaderActions></TopBar>);
    expect(h.querySelector('.pm-name').textContent).toBe('د. خالد');
    expect(h.querySelector('.pm-role').textContent).toBe('لوحة الخبير');
    expect(h.querySelector('.pm-btn .avatar').textContent).toBe('د');
  });

  it('على الحاسوب: لا زر ولا دور قائمة ولا صفوف، والخانة كما كانت', async () => {
    setPhone(false);
    const h = await render(bar());
    expect(h.querySelector('[role="menu"]')).toBeNull();
    expect(h.querySelector('.pm-btn, .pm-head, .pm-row')).toBeNull();
    expect(h.querySelector('.topbar-end').textContent).toBe('الرسائلخروج');
  });

  it('صفحة الرمز بلا رابط للمنظومة الأم لا صف لها', async () => {
    setPhone(true);
    const h = await render(<TopBar tag="تقييم" legalHref="/legal" />);
    expect(h.querySelector('a.pm-master')).toBeNull();
  });
});
