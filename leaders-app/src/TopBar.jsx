// ترويسة واحدة لكل الأدوار (المرحلة 3 من تصور سهولة الاستخدام)، بنسق «العلامة المؤيَّدة»: رمز العلامة الفرعية واسم اللوحة
// أولًا، ثم ما يمرره صاحبها (التنقل والوارد وملفي)، ثم أفعال الحساب، ثم فاصل رفيع وشعار المنظومة الأم صغيرًا في آخرها. الشاشة التي تملك أفعال حسابها (لوحة الخبير والجهة)
// ترسلها إلى آخر الترويسة بـ HeaderActions، فيجد كل دور «خروج» في الموضع نفسه.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PmLeadersSymbol } from './BrandMark.jsx';
import { PHONE_UI } from './labels.js';

// شارة غير المقروء على زر قائمة الحساب في الهاتف: العدد حتى 99 ثم «99+» (كشارة «الرسائل» في القائمة)
export const unreadBadge = (n) => (n > 99 ? '99+' : String(n));

const Slot = createContext(null);
const Lead = createContext(null);
const Who = createContext(null);

// قائمة الحساب على الهاتف والتابلت (حتى 1023 بكسل): زر واحد في آخر الترويسة يفتح لوحًا فيه الاسم والدور،
// وتبديل الحساب، والرسائل، والمنظومة الأم، والخصوصية والشروط، و«خروج». اللوح هو خانة الأفعال نفسها (topbar-end)
// فيصلها ما ترسله كل بوابة بـ HeaderActions دون تعديلها، وترتيب العناصر فيه بالأنماط. الحاسوب لا يتغير شيء فيه.
export const PHONE_MENU_QUERY = '(max-width: 1023px)';
export const MENU_LABEL = 'قائمة الحساب';
export const MASTER_ROW = 'Milestone Impact ← المنظومة الأم';

function usePhone() {
  const get = () => typeof matchMedia === 'function' && matchMedia(PHONE_MENU_QUERY).matches;
  const [on, setOn] = useState(get);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined;
    const m = matchMedia(PHONE_MENU_QUERY);
    const f = () => setOn(m.matches);
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, []);
  return on;
}

// الحرف الأول من الاسم في الزر، وإلا رمز الحساب
export function menuInitial(name) {
  const t = String(name || '').trim();
  return t ? t[0] : '';
}

// اسم صاحب الحساب لرأس القائمة من داخل البوابة (الخبير والجهة)؛ لا يُرسم شيئًا بنفسه
export function HeaderIdentity({ name }) {
  const set = useContext(Who);
  useEffect(() => { if (set) set(name || null); return () => set && set(null); }, [set, name]);
  return null;
}

export function HeaderActions({ children }) {
  const el = useContext(Slot);
  // خارج الترويسة (اختبار وحدة أو صفحة بلا TopBar) تُعرض الأفعال في مكانها فلا يضيع «خروج»
  if (el === null) return children;
  return el ? createPortal(children, el) : null;
}

// ما يلي رمز اللوحة من داخل البوابة: اسم الجهة وعروضها (لوحة الجهة، فتصير الترويسة على الحاسوب شريطًا جانبيًا)
export function HeaderLead({ children }) {
  const el = useContext(Lead);
  if (el === null) return children;
  return el ? createPortal(children, el) : null;
}

// children: ما بعد الترويسة مما قد يرسل أفعالًا إليها، ويُمرَّر في slot ما يُعرض داخلها قبل الفاصل
// tag: اسم اللوحة بجوار رمز العلامة الفرعية؛ tagHref/onTagClick تجعله رابط «بيت» اللوحة (tagLabel اسمه المقروء)
// logo: ما يلي الاسم في البداية (شعار الجهة مثلًا). master: شعار المنظومة الأم في آخر الترويسة بعد فاصل رفيع
// menuName/menuRole: رأس قائمة الهاتف (الدور افتراضًا اسم اللوحة). masterHref: رابط المنظومة الأم في القائمة (بلا رابط لا صف له،
// كصفحات الرمز التي لا مخرج منها). legalHref: صفحة الخصوصية والشروط
export default function TopBar({ logo = null, tag, tagHref, onTagClick, tagLabel, items = null, end = null, master = null, style, children,
  menuName = null, menuRole = null, masterHref = null, legalHref = null, unread = 0 }) {
  const [el, setEl] = useState(undefined);
  const [lead, setLead] = useState(undefined);
  const [who, setWho] = useState(null);
  const [open, setOpen] = useState(false);
  const phone = usePhone();
  const btn = useRef(null);
  const sheet = useRef(null);
  const name = menuName || who;
  const close = useCallback((refocus) => { setOpen(false); if (refocus) btn.current?.focus(); }, []);
  useEffect(() => { if (!phone) setOpen(false); }, [phone]);
  useEffect(() => {
    if (!open) return undefined;
    // لوح فوقها فتحه أحد أفعالها (لوح تبديل الحساب في بوابة خارج الترويسة) يبقيها مفتوحة، فيعود التركيز إلى زره عند إغلاقه
    const layer = (t) => !!t?.closest?.('[role="dialog"], [aria-modal="true"]');
    const down = (e) => { if (!sheet.current?.contains(e.target) && !btn.current?.contains(e.target) && !layer(e.target)) close(false); };
    const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !layer(e.target)) { e.preventDefault(); close(true); } };
    // الضغط على فعل داخل اللوح يغلقه، إلا ما يفتح قائمته الخاصة (تبديل الحساب) أو يبدّل خيارًا فيه (المظهر).
    // مستمع على العنصر نفسه: أفعال الصفحات تصل اللوح عبر بوابة، فلا يبلغه ضغطها بـonClick من React
    const el = sheet.current;
    const pick = (e) => { const t = e.target.closest?.('a, button'); if (t && !t.matches('[aria-haspopup], [aria-expanded], [role="radio"], summary')) setOpen(false); };
    el?.addEventListener('click', pick);
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    sheet.current?.querySelector('a[href], button:not([disabled])')?.focus();
    return () => { el?.removeEventListener('click', pick); document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [open, close]);
  const menu = phone ? { role: 'menu', 'aria-label': MENU_LABEL, id: 'topbar-menu' } : {};
  return (
    <Slot.Provider value={el}><Lead.Provider value={lead}><Who.Provider value={setWho}>
      <header className={`topbar${open ? ' menu-open' : ''}`} style={style}>
        <div className="topbar-in">
          {/* رمز العلامة الفرعية (المعيَّنات الثلاثة) قبل اسم اللوحة، زخرفيًا. على الهاتف والتابلت يبقى الرمز ويُطوى الاسم */}
          {tag && (tagHref
            ? <a className="tag topbar-home" href={tagHref} onClick={onTagClick} aria-label={tagLabel || tag}><PmLeadersSymbol /><span className="tag-text">{tag}</span></a>
            : <span className="tag"><PmLeadersSymbol /><span className="tag-text">{tag}</span></span>)}
          <span className="topbar-lead" ref={setLead} />
          {logo}
          {items}
          <span className="spacer" />
          <span className="topbar-end" ref={(n) => { setEl(n); sheet.current = n; }} {...menu}>
            {/* صفوف القائمة لا تُرسم إلا على الهاتف والتابلت، فالحاسوب كما كان تمامًا */}
            {phone && <span className="pm-head">
              {name && <strong className="pm-name">{name}</strong>}
              <span className="pm-role">{menuRole || tag}</span>
            </span>}
            {end}
            {phone && masterHref && <a className="pm-row pm-master" href={masterHref} target="_blank" rel="noopener" role="menuitem">{MASTER_ROW}</a>}
            {phone && legalHref && <a className="pm-row pm-legal" href={legalHref} role="menuitem">الخصوصية والشروط</a>}
          </span>
          {master && <span className="topbar-master"><span className="topbar-sep" aria-hidden="true" />{master}</span>}
          {phone && <button type="button" ref={btn} className="pm-btn" aria-label={unread > 0 ? PHONE_UI.unread(unread) : MENU_LABEL} aria-haspopup="menu" aria-expanded={open}
            aria-controls="topbar-menu" onClick={() => setOpen((v) => !v)}>
            <span className="avatar" aria-hidden="true">{menuInitial(name) || '☰'}</span>
            {unread > 0 && <span className="pm-unread" data-testid="pm-unread" aria-hidden="true">{unreadBadge(unread)}</span>}
          </button>}
        </div>
      </header>
      {children}
    </Who.Provider></Lead.Provider></Slot.Provider>
  );
}
