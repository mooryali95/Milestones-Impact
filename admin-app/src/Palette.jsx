// ════════════════════════════════════════════════════════════════
// البحث الشامل: Ctrl+K (أو ⌘K) من أي شاشة
// ════════════════════════════════════════════════════════════════
// المشارك يُوجد بجواله أيضًا بأي صيغة (search-text.js)، ونص هذا البحث لا يُكتب في عنوان الصفحة ولا يُحفظ.
// يبحث في المشاركين والجهات والخبراء والدفعات والمبادرات والمسارات والأبواب والنماذج وأقسام اللوحة،
// والأسهم تتنقل وEnter يفتح. البيانات تُحمَّل عند أول فتح، وتُجدَّد في الخلفية إن مضى عليها INDEX_AGE_MS.
// ما تعذّرت قراءته يُسمّى مع «حاول مرة أخرى»، فلا يُقال «لا نتائج» لما لم يُقرأ (تحليل الإدارة 2026-12-23).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { L } from './leaders.js';
import { navigate } from './route.js';
import { groupHits, KIND_LABEL, rank } from './search.js';
import { noteRecent, recentList } from './recent.js';
import { phoneMatches } from '../../supabase/functions/leaders-api/search-text.js';
import { featureFlags } from '../../supabase/functions/leaders-api/features.js';
import { AI_TABS, CONTACTS, dailyKeys, EXTRA_TABS, FEATURE_TABS, GROUP_OF, groupOf, OWNER_TABS, PLATFORMS, TAB_KEYWORDS, TAB_WAS, TABS } from './leaders-tabs.js';
import { ADMIN_NAV_AR } from '../../supabase/functions/leaders-api/labels.js';
import { lazyRetry } from './lazy-retry.js';
import { useInbox } from './pending.js';
import { actionsFor, askable, nudgeable, waitingFor } from './search-actions.js';
import { useEscape, useUI, useWide } from './ui.jsx';
import { DEMO_MATCH_AR, DEMO_MATCH_HINT_AR, demoMatch } from './demo-match.js';
import { ltrDigits } from './filters.js';

// السياقات خارج تطبيق القادة من مصدر القائمة الجانبية نفسه، فكل ما فيها يجده البحث
const place = ([k, title, lang]) => ({ kind: 'tab', id: k, title, lang, to: { ctx: k } });
const sections = (isHidden) => [place(CONTACTS), ...PLATFORMS.map((p) => ({ ...place(p), sub: ADMIN_NAV_AR.platforms })),
  // كل قسم باسم مجموعته في الشريط (المرحلة 2)، ويُوجد باسمها أيضًا
  ...TABS.map(([k, l]) => ({ kind: 'tab', id: k, title: l, sub: groupOf(k, isHidden), was: TAB_WAS[k], keys: [groupOf(k, isHidden), ...(TAB_KEYWORDS[k] || [])], to: { ctx: 'leaders', tab: k } })),
  // أقسام بلا بند في الشريط (المراجعة والقائمة الكاملة والمتوقفون): تُوجد هنا باسمها، ومجموعتها مجموعة الرئيسية
  ...EXTRA_TABS.map(([k, l]) => ({ kind: 'tab', id: k, title: l, sub: GROUP_OF.overview, was: TAB_WAS[k], keys: TAB_KEYWORDS[k] || [], to: { ctx: 'leaders', tab: k } })),
  // تبويبات «المساعد الذكي» الداخلية: كل اسم يفتح تبويبه، ومعرّفها يبدأ بمفتاح القسم فتحجبها OWNER_TABS مثله
  ...AI_TABS.map(([k, l, keys]) => ({ kind: 'tab', id: `ai/${k}`, title: l, sub: `${GROUP_OF.ai}، المساعد الذكي`, keys, to: { ctx: 'leaders', tab: 'ai', id: k } }))];
// أمر «جهّز حسابًا مطابقًا» (المرحلة 2 من «اعرض كما يراه»): يختاره المدير ثم يختار المشارك، فلا قائمة عامة في الترويسة
export const MATCH_COMMAND = { kind: 'command', id: 'demo-match', title: `${DEMO_MATCH_AR} لمشارك`, sub: DEMO_MATCH_HINT_AR, keys: ['حساب تجريبي', 'مطابق', 'اعرض كما يراه'] };
// «ابحث أو أضف»: ما يُضاف من أي شاشة، لمن يكتب وحده. كانا رابطين في النظرة العامة، ووجهتاهما هما
const addCommand = (id, title, sub, keys, to) => ({ kind: 'command', id, title, sub, keys, to, write: true });
export const ADD_COMMANDS = [
  addCommand('new-cohort', 'دفعة جديدة', 'يفتح نافذة الدفعة الجديدة', ['أضف دفعة', 'إنشاء دفعة', 'إضافة'], { ctx: 'leaders', tab: 'programs', query: 'new=' }),
  addCommand('add-people', 'أضف مشاركين', 'بالاسم أو من ملف', ['مشارك جديد', 'استيراد', 'إضافة'], { ctx: 'leaders', tab: 'participants' }),
];
// حساب المدير نفسه (نافذة الترس): الاسم ووسائل الدخول والأجهزة. يفتحها App.jsx عند سماع الحدث
export const ACCOUNT_EVENT = 'mi:account';
const ACCOUNT_COMMAND = { kind: 'command', id: 'account', title: 'حسابي والدخول', sub: 'اسمك ووسائل دخولك وأجهزتك', event: ACCOUNT_EVENT,
  keys: ['إعدادات الحساب', 'زر الإعدادات', 'كلمة المرور', 'كلمة السر', 'مفتاح المرور', 'تطبيق المصادقة', 'رمز الدخول', 'المستخدمون', 'حسابي'] };
const COMMANDS = [...ADD_COMMANDS, MATCH_COMMAND, ACCOUNT_COMMAND];
const SECTIONS = [...sections(), ...COMMANDS];
// قبل الكتابة: أقسام العمل اليومي بترتيب القائمة
const DAILY_SECTIONS = dailyKeys().map((k) => SECTIONS.find((x) => x.kind === 'tab' && x.id === k));
const ownerOnly = (x) => x.kind === 'tab' && OWNER_TABS.has(String(x.id).split('/')[0]);

export const INDEX_AGE_MS = 3 * 60 * 1000;
const at = (tab, id) => ({ ctx: 'leaders', tab, id });
const personItem = (x) => ({ kind: 'participant', id: x.id, title: x.full_name, sub: x.organization_name || x.email, keys: [x.email, x.organization_name, x.job_title], phone: x.phone || null, to: at('participants', x.id) });

async function loadIndex() {
  // الخبراء والدفعات والمبادرات كانت خارج البحث (تحليل لوحة الإدارة 2026-11-13). تعذّر مصدر لا يُسقط الفهرس، ويُسمّى للمدير
  const safe = (x) => x.catch(() => ({ success: false }));
  const [p, o, c, e, g, k] = await Promise.all([safe(L('admin.participants', { brief: true })), safe(L('admin.orgs')), safe(L('admin.catalog')),
    safe(L('admin.experts')), safe(L('admin.programs', {})), safe(L('admin.capstones', {}))]);
  // مجموعة القسم من مفاتيح الميزات نفسها التي يقرؤها الشريط (groupOf)، فلا يظهر قسم في «تجريبي» هناك وفي غيرها هنا
  const st = await L('admin.settings').catch(() => null);
  const flags = st?.success ? featureFlags(st.values) : null;
  const failed = [[p, 'المشاركين'], [o, 'الجهات'], [e, 'الخبراء'], [g, 'الدفعات'], [k, 'المبادرات'], [c, 'المسارات والأبواب']].filter(([r]) => r?.success === false).map(([, l]) => l);
  const items = [
    ...(flags ? [...sections((k) => !flags[FEATURE_TABS[k]]), ...COMMANDS] : SECTIONS),
    ...(p.participants || []).map(personItem),
    ...(o.orgs || []).map((x) => ({ kind: 'org', id: x.id, title: x.name, sub: x.short_name, keys: [x.short_name], to: at('orgs', x.id) })),
    ...(e.experts || []).map((x) => ({ kind: 'expert', id: x.id, title: x.full_name, sub: x.title || x.email, keys: [x.email, x.title, ...(x.sectors || [])], to: at('experts', x.id) })),
    ...(g.cohorts || []).map((x) => ({ kind: 'cohort', id: x.id, title: x.name, sub: 'البرامج والدفعات', keys: [], to: at('programs', x.id) })),
    ...(k.capstones || []).map((x) => ({ kind: 'capstone', id: x.participant_id, title: x.initiative || `مبادرة ${x.full_name || ''}`.trim(), sub: x.full_name || '', keys: [x.full_name, x.organization], to: at('capstones', x.participant_id) })),
    ...(c.tracks || []).map((x) => ({ kind: 'track', id: x.key, title: x.title_ar || x.key, sub: x.key, keys: [x.key], to: at('tracks', x.key) })),
    ...(c.handbook_modules || []).map((x) => ({ kind: 'chapter', id: x.id, title: x.title_ar, sub: x.dimension, to: at('handbook') })),
    ...(c.learning_models || []).map((x) => ({ kind: 'model', id: x.id, title: x.title_ar, sub: x.dimension, to: at('handbook') })),
  ];
  // القائمة بسقف: من لم يصل إلى الفهرس يُسأل عنه الخادم
  return { items, failed, partial: !!p.capped || p.success === false, at: Date.now() };
}

// نافذة التذكير نفسها من القوائم: المعاينة بنصها ثم الإرسال. تُحمَّل عند الطلب
const NudgeSheet = lazyRetry(() => import('./screens/Nudges.jsx').then((m) => ({ default: m.NudgeSheet })));

// owner: المدير العام أو المالك. غيرهما لا يرى تبويبات المالك (ai) فلا يختارها ليصل بصمت إلى «نظرة عامة»
// canWrite: من يقرأ وحده لا يرى «دفعة جديدة» و«أضف مشاركين»
export default function Palette({ owner = false, canWrite = true }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [index, setIndex] = useState(null);
  const [loading, setLoading] = useState(false);
  // من وجدهم الخادم لنص البحث: { q, people, failed }
  const [remote, setRemote] = useState(null);
  const [i, setI] = useState(0);
  // match: اختير أمر الحساب المطابق، فالقائمة مشاركون وحدهم وEnter يجهّز حساب من اختير
  const [match, setMatch] = useState(false);
  const { prompt, toast } = useUI();
  const input = useRef(null);
  // أفعال المشارك من حاله: من يصله تذكير الآن بخطوته، لمجموعة النتائج المعروضة ({ key, steps })
  const [box] = useInbox();
  const [steps, setSteps] = useState(null);
  const [remind, setRemind] = useState(null);
  // على الهاتف لا مفاتيح ولا Esc: زر «إغلاق» مكان تلميحها
  const phone = useWide('(max-width: 640px)');

  useEffect(() => {
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((x) => !x); }
    };
    const show = () => setOpen(true);
    window.addEventListener('keydown', key);
    window.addEventListener('mi:search', show);
    const note = () => noteRecent(window.location.hash);
    note();
    window.addEventListener('hashchange', note);
    return () => { window.removeEventListener('hashchange', note); window.removeEventListener('keydown', key); window.removeEventListener('mi:search', show); };
  }, []);
  const load = () => {
    setLoading(true);
    return loadIndex().then(setIndex).catch(() => setIndex((x) => x || { items: SECTIONS, failed: ['بيانات البحث'], partial: true, at: 0 })).finally(() => setLoading(false));
  };
  const items = useMemo(() => {
    if (!index) return null;
    const extra = remote?.people || [];
    const have = new Set(index.items.filter((x) => x.kind === 'participant').map((x) => x.id));
    return extra.some((x) => !have.has(x.id)) ? [...index.items, ...extra.filter((x) => !have.has(x.id))] : index.items;
  }, [index, remote]);
  useEffect(() => {
    if (!open) return;
    setQ(''); setI(0); setMatch(false);
    setSteps(null);   // من ذُكّر قبل قليل لا يُعرض تذكيره ثانية
    requestAnimationFrame(() => input.current?.focus());
    if (!loading && (!index || index.failed.length || Date.now() - index.at > INDEX_AGE_MS)) load();
  }, [open]); // eslint-disable-line

  const groups = useMemo(() => {
    const list = (() => {
      const seen = (xs) => xs.filter((x) => (owner || !ownerOnly(x)) && (canWrite || !x.write));
      if (match) return q.trim() ? rank(q, (items || []).filter((x) => x.kind === 'participant')) : [];
      if (q.trim()) return rank(q, seen(items || SECTIONS));
      // قبل الكتابة: آخر ما فتحه في هذه الجلسة، ثم أمرا الإضافة والأقسام اليومية
      const last = items ? recentList().map((r) => items.find((x) => x.kind === r.kind && x.id === r.id)).filter(Boolean).slice(0, 4).map((x) => ({ ...x, recent: true })) : [];
      return [...last, ...seen([...ADD_COMMANDS, ...DAILY_SECTIONS])].slice(0, 8);
    })();
    return groupHits(list);
  }, [q, items, owner, match, canWrite, open]); // eslint-disable-line
  // من يُعرض فعله: أول المشاركين في نتائج نص مكتوب، لا فيما فُتح حديثًا ولا عند اختيار حساب للمطابقة
  const ids = useMemo(() => (open && !match && q.trim().length >= 2 ? askable(groups.flatMap((g) => g.items)) : []), [groups, open, match, q]);
  const waits = useMemo(() => waitingFor(box, ids), [box, ids]);
  const quiet = canWrite ? nudgeable(box, ids).join(',') : '';
  useEffect(() => {
    if (!quiet || steps?.key === quiet) return undefined;
    let live = true;
    const t = setTimeout(() => L('admin.nudge-preview', { participant_ids: quiet.split(',') }).catch(() => null).then((r) => {
      if (live && r?.success) setSteps({ key: quiet, steps: new Map((r.groups || []).flatMap((g) => g.people.map((p) => [p.id, p.step || g.step || '']))) });
    }), 400);
    return () => { live = false; clearTimeout(t); };
  }, [quiet]); // eslint-disable-line
  // ترتيب الأسهم هو ترتيب الصفوف على الشاشة، وفعل المشارك صف تحته. وصول الفعل بعد الصفوف لا يحرّك الاختيار عن صفه
  const shown = useMemo(() => groups.map((g) => ({ ...g, items: g.items.flatMap((h) => (ids.includes(h.id) && h.kind === 'participant' ? [h, ...actionsFor(h, { waits, steps: steps?.key === quiet ? steps.steps : null, canWrite })] : [h])) })), [groups, ids, waits, steps, quiet, canWrite]);
  const hits = useMemo(() => shown.flatMap((g) => g.items), [shown]);
  const at0 = useRef('');
  useEffect(() => { const k = hits.findIndex((h) => `${h.kind}:${h.id}` === at0.current); if (k > 0 && k !== i && i > 0) setI(k); }, [hits]); // eslint-disable-line
  useEffect(() => { at0.current = hits[i] ? `${hits[i].kind}:${hits[i].id}` : ''; }, [i, hits]);
  // الخادم يُسأل حين لا يجد الفهرس مشاركًا، أو حين لا يحمل الفهرس كل المشاركين
  const text = q.trim();
  const ask = open && !!index && text.length >= 2 && (index.partial || !hits.some((h) => h.kind === 'participant'));
  const asked = remote?.q === text;
  useEffect(() => {
    if (!ask || asked) return undefined;
    let live = true;
    const t = setTimeout(() => {
      L('admin.participants', { brief: true, search: text }).catch(() => ({ success: false }))
        .then((r) => { if (live) setRemote({ q: text, people: (r.participants || []).map(personItem), failed: r.success === false }); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [ask, asked, text]);
  // الصف المختار يبقى ظاهرًا حين تبلغ الأسهم آخر ما يُرى
  useEffect(() => { if (open) document.getElementById(`pal-${i}`)?.scrollIntoView?.({ block: 'nearest' }); }, [i, open]);
  // Esc من المستند لا من عنصر النافذة: كان لا يغلقها إن خرج التركيز منها (والتركيز وعودته إلى ما فتحها من ui.jsx)
  useEscape(() => setOpen(false), open);
  if (remind) return <React.Suspense fallback={null}><NudgeSheet ids={[remind]} onClose={() => setRemind(null)} /></React.Suspense>;
  if (!open) return null;
  const go = (h) => {
    if (!h) return;
    if (h.nudge) { setOpen(false); setRemind(h.nudge); return; }
    if (h.event) { setOpen(false); window.dispatchEvent(new Event(h.event)); return; }
    if (h.kind === 'command' && !h.to) { setMatch(true); setQ(''); setI(0); input.current?.focus(); return; }
    if (match) { setOpen(false); demoMatch({ id: h.id, prompt, toast }); return; }
    setOpen(false); navigate(h.to); window.scrollTo({ top: 0 }); };
  // ما لم يُقرأ: مصادر الفهرس، أو سؤال الخادم عن هذا النص
  const missing = [...new Set([...(index?.failed || []), ...(asked && remote.failed ? ['المشاركين'] : [])])];
  const key = (e) => {
    if (e.target !== input.current) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(x + 1, hits.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(hits[i]); }
  };

  return (
    <div className="mid-ov pal-ov" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="pal" role="dialog" aria-modal="true" aria-label="البحث الشامل" onKeyDown={key}>
        <input ref={input} className="pal-in" value={q} placeholder={match ? `${DEMO_MATCH_AR}: ابحث عن المشارك بالاسم أو الجوال` : 'ابحث عن مشارك (بالاسم أو الجوال) أو جهة أو مسار أو باب…'} aria-label="البحث الشامل" {...ltrDigits(q)}
          role="combobox" aria-expanded="true" aria-controls="pal-list" aria-activedescendant={hits[i] ? `pal-${i}` : undefined}
          onChange={(e) => { setQ(e.target.value); setI(0); }} />
        <ul className="pal-list" id="pal-list" role="listbox">
          {!hits.length && text.length === 1 && <li className="pal-empty">اكتب حرفين على الأقل</li>}
          {!hits.length && text.length > 1 && (!items || (ask && !asked)) && <li className="pal-empty">يبحث…</li>}
          {!hits.length && text.length > 1 && items && !(ask && !asked) && !missing.length && <li className="pal-empty">لا نتائج لـ«{q}»</li>}
          {shown.map((g) => (
            <React.Fragment key={g.title}>
              <li className="pal-group" role="presentation">{g.title}</li>
              {g.items.map((h) => {
                const k = hits.indexOf(h);
                return (
                  <li key={`${h.kind}:${h.id}`} id={`pal-${k}`} role="option" aria-selected={k === i} className={`pal-hit${h.kind === 'act' ? ' pal-act' : ''}${k === i ? ' on' : ''}`}
                    onMouseMove={() => k !== i && setI(k)} onMouseDown={(e) => { e.preventDefault(); go(h); }}>
                    {!h.recent && <span className="sr-only">{h.kind === 'act' ? h.of : KIND_LABEL[h.kind]}، </span>}
                    <b lang={h.lang}>{h.title}</b>
                    {phoneMatches(q, h.phone) ? <small dir="ltr">{h.phone}</small> : h.sub && <small><bdi>{h.sub}</bdi></small>}
                    {h.recent && <small className="pal-what">{KIND_LABEL[h.kind]}</small>}
                  </li>
                );
              })}
            </React.Fragment>
          ))}
        </ul>
        {missing.length > 0 && (
          <p className="pal-miss" role="alert">تعذّرت قراءة {missing.join('، ')}، فالنتائج ناقصة.
            {' '}<button type="button" className="btn-sm ghost" disabled={loading} onClick={() => { setRemote(null); load(); input.current?.focus(); }}>{loading ? 'لحظة…' : 'حاول مرة أخرى'}</button></p>
        )}
        <div className="pal-foot">{phone ? <button type="button" className="pal-x" onClick={() => setOpen(false)}>إغلاق</button>
          : <><span><kbd>↑ ↓</kbd> للتنقل</span><span><kbd>Enter</kbd> يفتح</span><span><kbd>Esc</kbd> يغلق</span></>}</div>
      </div>
    </div>
  );
}
