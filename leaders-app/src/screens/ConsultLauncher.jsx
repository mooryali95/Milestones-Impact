// ════════════════════════════════════════════════════════════════
// «استشارة»: المدخل الواحد للعون في كل شاشة من رحلة المشارك (تصور 2026-12-10، المرحلة م1)
// ════════════════════════════════════════════════════════════════
// لسان عمودي على حافة طرف السطر في الحاسوب، وحبة عائمة فوق شريط التنقل في الهاتف. يفتحان درج «التوجيه والإرشاد» نفسه
// (GuideDrawer في Guidance.jsx: <dialog> الأصلي بحبس التركيز وEsc، وورقة سفلية على الهاتف).
// الطرق الثلاث هي المكونات القائمة نفسها: GuideChat وChooseExpert وPeerRequests، ونقاطها القائمة نفسها. لا نقطة نهاية ولا بيانات جديدة.
// السياق من الشاشة الحالية (consult.js) يُكتب في أول نص الطلب، والمشارك يراه ويعدّله: لا يُرسل شيء إلا بإرساله هو.
// م2 «توحيد المداخل»: المداخل القائمة (زر «مبادرتي» وبطاقة التعثر وفحوصها وحقولها، ورابط «كتابي»، والنماذج، والمتابعة،
// و«رحلتي») تفتح هذا المدخل بسياقها بـopenConsult (consult.js)، ونسخة واحدة منه تُرسم. سياق المدخل أول اختيارات «تغيير»،
// والتركيز يعود عند الإغلاق إلى الزر الذي فتحه.
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { call, watchCall } from '../api.js';
import { useHistoryLayer } from '../history-layer.js';
import { GuideChat, GuideDrawer } from './Guidance.jsx';
import ChooseExpert, { replyWithin } from './ChooseExpert.jsx';
import PeerRequests from './PeerRequests.jsx';
import { NeedPicker } from './AskExpert.jsx';
import { CAPSTONE_AI_NOTE } from './Assistant.jsx';
import { roleForNeed } from '../../../supabase/functions/leaders-api/stuck.js';
import { initialsOf } from '../initials.js';
import { GUIDANCE_TEXT } from '../../../supabase/functions/leaders-api/guidance.js';
import { CONSULT_TEXT as T } from '../../../supabase/functions/leaders-api/labels.js';
import { aiCard, bindConsult, consultChoices, consultDot, consultNewsAr, consultReady, consultSeen, followUps, tellConsultNews, useConsultSpotValue, waitingAr, whenShort } from '../consult.js';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' };
const ICON = {
  consult: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z" /><path d="M12 6.6l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9z" fill="currentColor" stroke="none" /></>,
  ai: <><path d="M12 3l1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6L5.5 9.5l4.7-1.9z" /><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /></>,
  expert: <><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20.5c.9-3.6 4-5.8 7.5-5.8s6.6 2.2 7.5 5.8" /><path d="M15.8 13.8l1.4 1.6 2.6-3" /></>,
  team: <><circle cx="9" cy="8.5" r="3" /><circle cx="17" cy="9.5" r="2.4" /><path d="M3.5 19.5c.6-3 2.9-4.8 5.5-4.8s4.9 1.8 5.5 4.8" /><path d="M15 15c2.6-.4 5 1 5.6 4" /></>,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  pin: <path d="M5 4h14v16l-7-4-7 4z" />,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  back: <path d="M9.5 6l6 6-6 6" />,
};
const Svg = ({ name, size = 22, className }) => <svg className={className} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" {...P}>{ICON[name]}</svg>;
const PATTERN = (
  <svg className="cs-pat" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M50 5 95 50 50 95 5 50z" /><path d="M50 20 80 50 50 80 20 50z" /><path d="M50 35 65 50 50 65 35 50z" /></g></svg>
);

// الحرفان الأولان لصورة المتابعة الرمزية (initials.js، مصدر واحد مع اختيار الخبير)
const mark = (it) => (it.kind === 'expert' ? initialsOf(it.title) : it.kind === 'peer' ? 'ف' : null);

/**
 * @param {{ me: any, view: string, onHandbook?: () => void }} props
 * view: القسم المعروض (navView في App.jsx)، ومنه سياق «عن:» وموضع الطلب.
 */
export default function ConsultLauncher({ me, view, onHandbook }) {
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState('home');      // home | ai | expert | team | all
  const [peers, setPeers] = useState(null);
  const [experts, setExperts] = useState(null);
  const [guide, setGuide] = useState(null);
  const [failed, setFailed] = useState(false);
  const [mini, setMini] = useState(false);
  const [pick, setPick] = useState(null);         // مفتاح السياق المختار بـ«تغيير»، وبلا اختيار أدقّها
  const [choosing, setChoosing] = useState(false);
  const [seen, setSeen] = useState(consultSeen.get);
  const [aiNote, setAiNote] = useState('');       // «أريد التأكد» من المساعد يملأ طلب الخبير بالسؤال
  const [entry, setEntry] = useState(null);       // سياق المدخل الذي فتحه (openConsult)، أول اختيارات «تغيير»
  const [need, setNeed] = useState('method');     // نوع الحاجة في طريق الخبير لسياق فصل من الوثيقة (NeedPicker)
  const [owner, setOwner] = useState(() => !consultReady());
  const back = useRef(null);                      // الزر الذي فتح المدخل من الشاشة، يعود إليه التركيز
  const tab = useRef(null);
  const fab = useRef(null);
  const sheet = useRef(null);
  const hid = useId();
  const spot = useConsultSpotValue();
  const demo = !!me?.participant?.is_demo;
  const ai = !!me?.guidance?.ai;
  const ready = me?.guidance ? !!me.guidance.ready : true;

  // الشارة والمتابعات من peer.list وexperts.suggest: ما تجلبه الشاشات نفسها يصل هنا (watchCall)، وما لم يُجلب بعد استقرار
  // الإقلاع يُطلب مرة، ثم عند كل فتح. guide.state يُطلب عند الفتح وحده ولمن فُتح له المساعد
  const seenRef = useRef(new Set());
  useEffect(() => {
    const take = (a, set) => (r) => { seenRef.current.add(a); if (r?.success) { set(r); setFailed(false); } };
    const offs = [watchCall('peer.list', take('peer.list', setPeers)), watchCall('experts.suggest', take('experts.suggest', setExperts)),
      watchCall('guide.state', (r) => { if (r?.success) setGuide(r); })];
    return () => offs.forEach((f) => f());
  }, []);
  const load = useCallback(async (only = null) => {
    const want = ['peer.list', 'experts.suggest'].filter((a) => !only || only.includes(a));
    if (!want.length) return;
    const got = await Promise.all(want.map((a) => call(a).catch(() => null)));
    if (got.every((r) => !r?.success)) setFailed(true);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => load(['peer.list', 'experts.suggest'].filter((a) => !seenRef.current.has(a))), 1200);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => {
    if (!open) return;
    load();
    if (ai && !demo) call('guide.state').catch(() => {});
  }, [open, ai, demo, load]);

  // الحبة تصغر إلى دائرة أثناء التمرير إلى أسفل وتعود عند الصعود، فلا تغطي ما يقرؤه المشارك
  useEffect(() => {
    let y = window.scrollY; let raf = 0;
    const on = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const n = window.scrollY;
        if (n > y + 6 && n > 120) setMini(true); else if (n < y - 6 || n < 60) setMini(false);
        y = n;
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); if (raf) cancelAnimationFrame(raf); };
  }, []);

  // القسم تغيّر: يعود الاختيار إلى أدق سياق في القسم الجديد
  useEffect(() => { setPick(null); setChoosing(false); }, [view, spot?.title]);

  const screenChoices = consultChoices(view, spot);
  const choices = entry ? [entry, ...screenChoices] : screenChoices;
  const ctx = choices.find((c) => c.key === pick) || choices[0];
  const dot = consultDot({ experts, peers });
  const card = aiCard({ demo, ai, state: guide });
  const items = followUps({ experts, peers, guide });
  const within = replyWithin(Number(experts?.offer_hours) || 48);
  const label = `${T.name}${dot.fresh ? `، ${T.fresh}` : dot.waiting ? `، ${waitingAr(dot.waiting)}` : ''}`;

  const show = () => {
    setPath('home'); setAiNote(''); setEntry(null); setPick(null); setNeed('method'); back.current = null; setOpen(true);
    if (!seen) consultSeen.set();
  };
  // من مدخل في الشاشة (openConsult): سياقه أولًا، والطريق الذي طلبه إن كان متاحًا (المساعد لمن فُتح له وحده)
  const fromEntry = ({ context, path: want }) => {
    const el = document.activeElement;
    back.current = el && el !== document.body && !el.closest?.('dialog') ? el : null;
    setEntry(context); setPick(null); setChoosing(false); setAiNote(''); setNeed('method');
    setPath(want === 'ai' && card.kind !== 'open' ? 'home' : want);
    setOpen(true);
    if (!seen) consultSeen.set();
  };
  // مدخل واحد في الصفحة: النسخة الأولى تربط نفسها، وما بعدها لا يُرسم
  const entryRef = useRef(fromEntry);
  entryRef.current = fromEntry;
  useEffect(() => {
    const off = bindConsult((o) => entryRef.current(o));
    setOwner(!!off);
    return off || undefined;
  }, []);
  const close = () => {
    setOpen(false); setChoosing(false);
    if (!seen && consultSeen.get()) setSeen(true);
    // التركيز يعود إلى المدخل الظاهر (المتصفح يعيده كذلك، وهذا يضمنه بعد إعادة الرسم)
    // offsetParent فارغ دائمًا للعنصر الثابت (position: fixed)، فالظاهر منهما ما له مستطيل مرسوم
    const from = back.current;
    requestAnimationFrame(() => { const el = [from, tab.current, fab.current].find((b) => b && b.isConnected && b.getClientRects().length > 0); el?.focus({ preventScroll: true }); });
  };
  // الدرج مدخل في سجل المتصفح (history-layer.js): زر الرجوع في أندرويد يغلقه ولا يتنقل بالصفحة التي تحته، والتقدم يعيده
  useHistoryLayer('consult', owner && open ? 1 : null, (v) => { if (!owner) return; if (v && !open) show(); else if (!v && open) close(); });
  const go = (p) => { setPath(p); setChoosing(false); requestAnimationFrame(() => sheet.current?.querySelector('.cs-body')?.scrollTo?.({ top: 0 })); };

  // سحب المقبض إلى أسفل يغلق الورقة على الهاتف، وما دونه يعيدها مكانها
  const drag = useRef(null);
  const onDown = (e) => { drag.current = { y: e.clientY, dy: 0 }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const onMove = (e) => {
    if (!drag.current) return;
    const dy = Math.max(0, e.clientY - drag.current.y);
    drag.current.dy = dy;
    const box = sheet.current?.closest('dialog');
    if (box) box.style.transform = dy ? `translateY(${dy}px)` : '';
  };
  const onUp = () => {
    const box = sheet.current?.closest('dialog');
    const far = (drag.current?.dy || 0) > 90;
    drag.current = null;
    if (box) box.style.transform = '';
    if (far) close();
  };

  // بادئة أسئلة الفريق ثابتة ما دام السياق واحدًا: PeerRequests يعيد نصه إلى البادئة كلما تغيّر preset، فلا يُمحى ما يكتبه المشارك بإعادة رسم
  const teamPreset = useMemo(() => ({ text: ctx.prefill, source: 'free' }), [ctx.prefill]);
  const titleOf = { ai: T.ai.title, expert: T.expert.title, team: T.team.title, all: T.follow };
  const aiBest = card.kind === 'open';
  const paths = [
    card.kind !== 'hidden' && {
      key: 'ai', icon: 'ai', ...T.ai, best: aiBest, meta: card.message,
      tagOk: true, disabled: card.kind === 'line', to: card.kind === 'spent' ? 'expert' : 'ai',
    },
    { key: 'expert', icon: 'expert', ...T.expert, best: !aiBest, meta: `${T.expert.within} ${within}`, to: 'expert' },
    { key: 'team', icon: 'team', ...T.team, meta: waitingAr(dot.waiting), to: 'team' },
  ].filter(Boolean);

  const news = consultNewsAr(dot);
  useEffect(() => { if (owner) tellConsultNews(news); }, [owner, news]);
  useEffect(() => () => tellConsultNews(''), []);

  if (!owner) return null;
  // العدد على الشارة: ردود جديدة وما ينتظر في أسئلة الفريق (عدّاد زر «مبادرتي» القديم انتقل إلى هنا)
  const count = dot.fresh + dot.waiting;
  const badge = dot.dot && <span className={`cs-dot${count > 0 ? ' n' : ''}`} aria-hidden="true" data-consult-count={count || undefined}>{count > 0 ? (count > 9 ? '9+' : count) : null}</span>;
  return (
    <>
      <button ref={tab} type="button" className="cs-tab" onClick={show} aria-haspopup="dialog" aria-expanded={open} aria-label={label} data-consult="tab">
        {badge}
        <Svg name="consult" size={24} className="cs-ic" />
        <span className="cs-tab-label" aria-hidden="true">{T.name}</span>
      </button>
      <button ref={fab} type="button" className={`cs-fab${mini ? ' is-mini' : ''}`} onClick={show} aria-haspopup="dialog" aria-expanded={open} aria-label={label} data-consult="fab">
        {badge}
        <Svg name="consult" size={22} className="cs-ic" />
        <span className="cs-fab-label" aria-hidden="true">{T.name}</span>
      </button>

      {/* الدرج يُركَّب مفتوحًا وحده: لا <dialog> ثانٍ خفي بجانب درج «التوجيه والإرشاد» في الشاشات التي فيها الاثنان */}
      {open && (
        <GuideDrawer open onClose={close} className="cs-drawer" aria-label={T.name} data-consult="drawer" data-consult-from={ctx.key === 'entry' ? ctx.from : undefined}>
          <div className="cs-panel" ref={sheet}>
            <header className="cs-head">
              <span className="cs-handle" aria-hidden="true" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
              {PATTERN}
              <div className="cs-top">
                <span className="cs-eyebrow">{path === 'home' ? T.name : <button type="button" className="cs-back" onClick={() => go('home')}><Svg name="back" size={16} />{T.back}</button>}</span>
                <button type="button" className="cs-x" onClick={close} aria-label={T.close}><Svg name="x" size={16} /></button>
              </div>
              <h2 id={hid} className="cs-title">{path === 'home' ? T.title : titleOf[path]}</h2>
              {path !== 'all' && (
                <div className="cs-ctx">
                  <span className="cs-chip">
                    <span className="cs-pin" aria-hidden="true"><Svg name="pin" size={11} /></span>
                    <span className="cs-chip-text">{T.about}: {ctx.label}</span>
                    {choices.length > 1 && <button type="button" className="cs-change" aria-expanded={choosing} onClick={() => setChoosing((c) => !c)}>{T.change}</button>}
                  </span>
                  {choosing && (
                    <div className="cs-choices" role="group" aria-label={T.about}>
                      {choices.map((c) => (
                        <button key={c.key} type="button" aria-pressed={c.key === ctx.key} onClick={() => { setPick(c.key); setChoosing(false); }}>{c.label}</button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </header>
  
            <div className="cs-body">
              {path === 'home' && (
                <>
                  {!seen && <p className="cs-first" data-consult-first>{T.first}</p>}
                  {!ready && (
                    <div className="cs-start" role="status">
                      <p><b>{GUIDANCE_TEXT.start}</b></p>
                      {/* ما كان في قسم «التوجيه والإرشاد» بـ«رحلتي» قبل اختصاره (م2): لماذا لا توجيه بعد، والخبير متاح الآن */}
                      <p className="small muted">{GUIDANCE_TEXT.start_hint}</p>
                      {onHandbook && <button type="button" className="btn gold sm" onClick={() => { close(); onHandbook(); }}>{T.open_book}</button>}
                    </div>
                  )}
                  <section aria-labelledby={`${hid}-p`}>
                    <h3 id={`${hid}-p`} className="cs-sec">{T.pick}</h3>
                    <ul className="cs-paths">
                      {paths.map((p) => (
                        <li key={p.key}>
                          <button type="button" className={`cs-path${p.best ? ' best' : ''}`} data-path={p.key} aria-disabled={p.disabled || undefined}
                            onClick={() => { if (!p.disabled) go(p.to); }}>
                            <span className="cs-pi"><Svg name={p.icon} /></span>
                            <span className="cs-pt">
                              <b>{p.title}</b>
                              <small>{p.lead}</small>
                              {p.meta && <span className="cs-meta"><i aria-hidden="true" />{p.meta}</span>}
                            </span>
                            <span className={`cs-tag${p.tagOk ? ' ok' : ''}`}>{p.tag}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section aria-labelledby={`${hid}-f`}>
                    <div className="cs-sec-row">
                      <h3 id={`${hid}-f`} className="cs-sec">{T.follow}</h3>
                      {items.length > 0 && <button type="button" className="cs-all" onClick={() => go('all')}>{T.all}</button>}
                    </div>
                    {failed ? (
                      <div className="cs-fail" role="alert">{T.failed} <button type="button" className="cs-all" onClick={() => { setFailed(false); load(); }}>{T.retry}</button></div>
                    ) : items.length ? (
                      <ul className="cs-thread">
                        {items.map((it) => (
                          <li key={it.key}>
                            <button type="button" className={`cs-item${it.fresh ? ' fresh' : ''}`} data-follow={it.kind} onClick={() => go(it.kind === 'ai' ? 'ai' : it.kind === 'peer' ? 'team' : 'all')}>
                              <span className={`cs-av ${it.kind}`} aria-hidden="true">{mark(it) || <Svg name="ai" size={16} />}</span>
                              <span className="cs-it">
                                <b>{it.title}{it.fresh ? <span className="cs-new">{T.fresh}</span> : it.status ? <span className="cs-st">{it.status}</span> : null}</b>
                                {it.text && <span className="cs-line">{it.text}</span>}
                              </span>
                              {it.kind !== 'expert' && <time className="cs-time">{whenShort(it.at)}</time>}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : experts || peers ? <p className="cs-none">{T.none}</p> : null}
                  </section>
                </>
              )}
              {path === 'ai' && (
                <div className="cs-inner">
                  <GuideChat key={ctx.key} context={ctx.guide} chapterId={ctx.chapterId} initialText={ctx.prefill} autoFocus note={ctx.guide === 'capstone' ? CAPSTONE_AI_NOTE : null}
                    onConfirm={(q) => { setAiNote(`${ctx.prefill}${ctx.prefill && !/\s$/.test(ctx.prefill) ? ' ' : ''}سألت المساعد الذكي: «${q}» وأريد التأكد من خبير.`); go('expert'); }} />
                </div>
              )}
              {path === 'expert' && (
                <div className="cs-inner">
                  {ctx.need && (
                    <div className="cs-need" data-consult-need>
                      <NeedPicker value={need} onChange={setNeed} />
                      <p className="small muted">{T.need_hint}</p>
                    </div>
                  )}
                  <ChooseExpert key={`${ctx.key}${aiNote ? '-ai' : ''}`} context={ctx.expert} title={T.expert.title} note={aiNote || ctx.prefill} dimension={ctx.dimension}
                    {...(ctx.need ? { role: roleForNeed(need) } : {})} open />
                </div>
              )}
              {path === 'team' && (
                <div className="cs-inner">
                  <PeerRequests key={ctx.key} preset={teamPreset} onDone={load} />
                </div>
              )}
              {path === 'all' && (
                <div className="cs-inner">
                  <ChooseExpert context={ctx.expert} title={T.expert.title} />
                  <PeerRequests compact onDone={load} />
                </div>
              )}
            </div>
            <footer className="cs-foot"><Svg name="lock" size={15} />{T.privacy}</footer>
          </div>
        </GuideDrawer>
      )}
    </>
  );
}
