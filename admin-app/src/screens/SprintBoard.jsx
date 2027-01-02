// ════════════════════════════════════════════════════════════════
// لوحة السبرنتات: بناء البرنامج كله في شاشة واحدة (#/leaders/programs/board/<البرنامج>)
// ════════════════════════════════════════════════════════════════
// المكتبة والسبرنتات وما حولها جنبًا إلى جنب. كل عملية بالسحب أو بلوحة المفاتيح أو بنافذة «انقل» على الهاتف، وكلها تُتراجع.
// الحساب والعمليات في sprint-board.js (على محرك الخادم نفسه)، وهنا العرض والتفاعل والحفظ الواحد (admin.sprint-save) ثم «راجع وانشر».
// اختيار مستوى يعرض ما يصل ذلك المسار بعينه، وكل رفض يقول سببه ويعرض حله.
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { useRecordName } from '../PageHeader.jsx';
import { formToReq, REQ_GROUPS_AR, reqFields, reqPanelFields, reqToForm, stagesAr } from '../methodology.js';
import Form from '../Form.jsx';
import { LoadError, Spinner, useBeforeUnload, useUI, useWide } from '../ui.jsx';
import { useUnsavedFlag } from '../../../shared/ui/unsaved-registry.js';
import { MoreMenu } from './PersonShell.jsx';
import { AddSheet, MoveSheet, PublishSheet, WhoSheet } from './SprintBoardSheets.jsx';
import { cleanConfig } from '../../../supabase/functions/leaders-api/logic.js';
import { SPRINT_ASK_MAX, SPRINT_DIM_AR, SPRINT_UNIT_MAX, SPRINT_UNITS } from '../../../supabase/functions/leaders-api/sprint.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { pulseLine } from '../../../supabase/functions/leaders-api/sprint-pulse.js';
import {
  addRefusal, addSprint, afterSave, analyse, around, arranged, marksAt, spanOf, autoTitle, boardContext, daysAr, draftFrom, duplicateSprint, emptySprint, FIX_AR, FIXED_AR, fixIssue, fixOf, homeOf, hoursAr, isSystemItem, itemBy, levelAr, libraryCount, libraryOf, lighten,
  minutesOf, moveSprint, nearOf, nudge, ofTracksAr, othersChanges, PARTS, patchItem, patchSprint, payloadOf, place, pushHistory, redo, refusal, removeRefusal, removeSprint, sameContent, sessions, setCount, setFor, setSessions, setSettings, signature,
  SPRINT_CAP_SLACK, SPRINT_MAX, sprintName, startHistory, titleOf, TRACK_KEYS, trackOf, toTracksAr, trackView, tracksAr, undo, unitCount, unitPlural, verbOf, VERBS,
} from '../sprint-board.js';
import { firstTour, GUIDE_KEY, guideLines, readFlag, sprintLines, tourSteps, writeFlag } from '../sprint-guide.js';
import { Beside, EachSprint, Tour } from './SprintGuide.jsx';
import { lazyRetry } from '../lazy-retry.js';
import '../sprint-board.css';
import { unitAr } from '../../../supabase/functions/leaders-api/count-ar.js';

const BuildDemo = lazyRetry(() => import('./BuildDemo.jsx'));

const DIMS = Object.entries(SPRINT_DIM_AR);
const DAYS = [7, 14, 21, 28, 42];
const keyOf = (w) => (w.type === 'read' ? `r:${w.key}` : w.type === 'stack' ? `k:${w.uid}` : w.uid);
const sessionsAr = (n) => countAr(n, 'جلسة واحدة', 'جلستان', 'جلسات', 'جلسة');
const chaptersAr = (n) => countAr(n, 'باب واحد', 'بابان', 'أبواب', 'بابًا');

// نص يُحرَّر في مكانه: يُحفظ في المسودة عند الخروج منه أو Enter، وEsc يعيده كما كان
function Inline({ value, onSave, label, placeholder, max, area = false, ro = false, id, className = '' }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const esc = useRef(false);
  const Tag = area ? 'textarea' : 'input';
  if (ro) return value ? <span className={className}>{value}</span> : null;
  return (
    <Tag id={id} className={`sb-in ${className}`} value={v} aria-label={label} placeholder={placeholder} maxLength={max} {...(area ? { rows: 1 } : { type: 'text' })}
      onChange={(e) => setV(area ? e.target.value.replace(/\n/g, ' ') : e.target.value)}
      onBlur={() => { if (esc.current) { esc.current = false; return; } const t = v.trim(); if (t !== value) onSave(t); if (t !== v) setV(t); }}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } if (e.key === 'Escape') { e.preventDefault(); esc.current = true; setV(value); e.currentTarget.blur(); } }} />
  );
}

function Stepper({ label, value, text = value, min, max, step = 1, onChange, ro, testid }) {
  return (
    <div className="sb-step" role="group" aria-label={label} data-testid={testid}>
      <span className="sb-k">{label}</span>
      <span className="sb-step-c">
        {!ro && <button type="button" aria-label={`أنقص ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, Math.round((value - step) * 10) / 10))}>−</button>}
        <b aria-live="polite">{text}</b>
        {!ro && <button type="button" aria-label={`زد ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, Math.round((value + step) * 10) / 10))}>+</button>}
      </span>
    </div>
  );
}

const Grip = () => <svg className="sb-grip" viewBox="0 0 6 14" width="6" height="14" aria-hidden="true">{[2, 7, 12].flatMap((y) => [1.2, 4.8].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.1" />))}</svg>;

/** بطاقة عنصر. الزر كلها، وأفعالها تحتها حين تُختار */
function Card({ what, title, meta, sub, from, sel, onSel, ro, drag, children, expanded, tone = '' }) {
  return (
    <div className={`sb-card${sel ? ' sel' : ''}${tone ? ` ${tone}` : ''}`} data-card={keyOf(what)}>
      <button type="button" className="sb-card-m" data-ukey={keyOf(what)} aria-expanded={expanded ?? sel} onPointerDown={ro ? undefined : (e) => drag(e, what)} onClick={() => onSel(what)}
        aria-keyshortcuts={ro ? undefined : 'Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown Delete'}>
        {!ro && <Grip />}
        <span className="sb-card-t">{title}</span>
        {meta && <small className="sb-card-n">{meta}</small>}
        {(sub || from) && <em>{sub}{sub && from ? '، ' : ''}{from && <span className="from">من «{from}»</span>}</em>}
      </button>
      {sel && children}
    </div>
  );
}

// مغادرة الشاشة وفيها ما لم يُحفظ: يُسأل قبل أن يغيّر الموجّه الشاشة، ثم يكمل إلى حيث أراد
function useLeaveGuard(dirty, confirm) {
  const now = useRef(dirty);
  now.current = dirty;
  useUnsavedFlag(dirty);
  useBeforeUnload(dirty);
  const ask = useRef(confirm);
  ask.current = confirm;
  useEffect(() => {
    // popstate يسبق hashchange الذي يقرؤه الموجّه، فالعنوان يعود قبل أن يراه. (الالتقاط على hashchange لا يكفي: مستمعو
    // window يُنادَون بترتيب تسجيلهم، والموجّه أولهم.)
    const here = window.location.href;
    let pass = false, asking = false;
    const on = () => {
      const to = window.location.href;
      if (pass || !now.current || to.split('?')[0] === here.split('?')[0]) return;
      window.history.pushState(null, '', here);
      if (asking) return;
      asking = true;
      ask.current('في اللوحة تعديلات لم تُحفظ. تخرج بلا حفظ؟', { danger: true, ok: 'اخرج بلا حفظ' }).then((yes) => { asking = false; if (yes) { pass = true; window.location.href = to; } });
    };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
}

export default function SprintBoard({ programId, canWrite, onBack, onCohort }) {
  const { confirm, prompt } = useUI();
  const [board, setBoard] = useState(null);
  const [h, setH] = useState(null);
  const [saved, setSaved] = useState('');
  const [view, setView] = useState(null);         // مستويات المسار المعروض [مشاريع، أثر، قيادة]، أو null لكل المحتوى
  const [sel, setSel] = useState(null);
  const [open, setOpen] = useState({});           // أبواب السبرنت المفتوحة بابًا بابًا
  const [sheet, setSheet] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [allIssues, setAllIssues] = useState(false);
  const [q, setQ] = useState('');
  const [drag, setDrag] = useState(null);         // { what, to, before } أثناء السحب
  const [typing, setTyping] = useState(false);    // حقل يُكتب فيه الآن: الحفظ متاح والمغادرة محروسة قبل أن يغادر المؤشر الحقل
  const phone = useWide('(max-width: 760px)');
  const [guide, setGuide] = useState(() => readFlag(GUIDE_KEY));
  const [demo, setDemo] = useState(false);       // «شاهد كيف تُبنى رحلة»
  const [tour, setTour] = useState(null);         // { i, auto } أثناء الجولة
  const root = useRef(null);
  const guideBtn = useRef(null);

  const load = useCallback(async () => {
    setBoard(null); setConflict(false);
    const r = await L('admin.sprint-board', { program_id: programId });
    if (r.success) { const d = draftFrom(r); setH(startHistory(d)); setSaved(signature(d, boardContext(r))); }
    setBoard(r);
  }, [programId]);
  useEffect(() => { load(); }, [load]);

  const ok = !!board?.success && !!h;
  const d = ok ? h.now : null;
  const ctx = useMemo(() => (board?.success ? boardContext(board) : null), [board]);
  const an = useMemo(() => (d && ctx ? analyse(d, ctx) : null), [d, ctx]);
  const lib = useMemo(() => (d && ctx ? libraryOf(d, ctx) : null), [d, ctx]);
  const tv = useMemo(() => (view && an ? trackView(d, ctx, an, trackOf(view)) : null), [view, an, d, ctx]);
  // رأي السابقين عن محتوى السبرنت المحفوظ: يختفي حين يتغيّر محتواه في المسودة
  const savedDraft = useMemo(() => (board?.success && board.pulse ? draftFrom(board) : null), [board]);
  const dirty = useMemo(() => !!d && !!ctx && signature(d, ctx) !== saved, [d, ctx, saved]);
  const named = useRecordName(board?.program?.name ? `لوحة ${board.program.name}` : null);
  const ro = !canWrite || !board?.ready || !!board?.program?.archived_at;
  useLeaveGuard((dirty || typing) && !ro, confirm);
  // الجولة تظهر وحدها أول مرة يفتح فيها اللوحة من يحررها، ثم بطلبه وحده
  const editable = ok && !ro;
  useEffect(() => { if (editable && firstTour()) setTour({ i: 0, auto: true }); }, [editable]);
  // ما تعرضه اللوحة الآن، لأزرار الرسالة ولوحة المفاتيح: يقرؤون الحال لحظة النقر لا لحظة رسمها
  const cur = useRef({});
  cur.current = { d, ctx, an, h, ro, sheet };

  // ── الرسالة أسفل الشاشة: ما حدث، أو سبب الرفض، ومعه زره ──
  const timer = useRef(0);
  const say = useCallback((text, actions = [], tone = '') => {
    clearTimeout(timer.current);
    setMsg({ text, actions, tone, id: Date.now() + Math.random() });
    timer.current = setTimeout(() => setMsg(null), actions.length ? 9000 : 5000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  const hold = () => clearTimeout(timer.current);
  const release = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setMsg(null), 5000); };

  // التركيز يبقى مع العنصر بعد نقله إلى عمود آخر
  const refocus = useRef(null);
  useEffect(() => {
    const k = refocus.current;
    if (!k) return;
    refocus.current = null;
    const el = root.current?.querySelector(`[data-ukey="${CSS.escape(k)}"]`);
    if (el) { el.focus({ preventScroll: true }); el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
  });

  // الرسالة عن الخطوة الأخيرة وحدها: تُغلق مع كل تراجع أو تعديل بعدها، فلا يلغي زرها خطوة غير المكتوبة فيها
  const back1 = useCallback(() => { setMsg(null); setH((x) => undo(x)); }, []);
  const fwd1 = useCallback(() => { setMsg(null); setH((x) => redo(x)); }, []);
  const commit = useCallback((next, text = '', more = []) => {
    const { d: was, ctx: c, an: a } = cur.current;
    if (!next || next === was) return false;
    const b = analyse(next, c);
    const moved = TRACK_KEYS.filter((k) => a.counts[k] !== b.counts[k]).length;
    setH((x) => pushHistory(x, next));
    if (!text) setMsg(null);
    else say(`${text}${moved && next.sprints.length === was.sprints.length ? ` وتغيّر العدد عند ${ofTracksAr(moved)}.` : ''}`, [{ label: 'تراجع', run: back1 }, ...more]);
    return true;
  }, [say, back1]);

  // ── العمليات ──
  const drop = useCallback((what, to, before = null, force = false) => {
    const { d: x, ctx: c, an: a, ro: locked } = cur.current;
    if (locked) return;
    const home = homeOf(x, what);
    if (what.type !== 'part' && home === (to || null) && !before) return;
    const no = force || home === to ? {} : refusal(x, c, a, what, to);
    if (no.no) {
      say(no.no, no.fixes.map((f) => ({ label: f.label, run: () => {
        if (f.sheet) setSheet({ kind: 'move', what });
        else if (f.all) commit(place(setFor(cur.current.d, c, f.all, null), c, what, f.all), `صار «${sprintName(cur.current.d, f.all)}» للجميع، ووُضع فيه.`);
        else if (!f.keep) drop(what, f.to, null, true);
      } })), 'no');
      return;
    }
    const part = what.type === 'part' ? PARTS.find((p) => p.kind === what.key) : null;
    if (part?.form && !what.init) { setSheet({ kind: 'new', what, to }); return; }
    const title = titleOf(x, c, what);
    if (home) refocus.current = keyOf(what);
    commit(place(x, c, what, to, before), !to ? `«${title}» في المكتبة الآن.` : home === to ? `رُتّب «${title}» في مكانه الجديد.` : `«${title}» في «${sprintName(x, to)}» الآن.`);
  }, [commit, say]);
  const shift = useCallback((what, dir) => { refocus.current = keyOf(what); if (!commit(nudge(cur.current.d, what, dir))) say(dir < 0 ? 'هو أول ما في قسمه.' : 'هو آخر ما في قسمه.'); }, [commit, say]);
  const add = (index, init) => {
    const no = addRefusal(d);
    if (no) { say(no.no, [{ label: no.fixes[0].label, run: () => commit(removeSprint(cur.current.d, cur.current.d.sprints[SPRINT_MAX - 1].uid), 'دُمج الأخير فيما قبله.') }], 'no'); return; }
    const n = init ? duplicateSprint(d, init) : addSprint(d, index);
    const at = init ? d.sprints.findIndex((s) => s.uid === init) + 1 : index;
    refocus.current = `t:${n.sprints[at].uid}`;
    commit(n, init ? 'نُسخت البنية. ضع فيها المحتوى الذي تريد.' : `أُضيف «${n.sprints[at].title_ar}».`);
  };
  const remove = (uid, to) => {
    const no = removeRefusal(d);
    if (no) { say(no.no, [{ label: no.fixes[0].label, run: () => commit(emptySprint(cur.current.d, uid), 'أُفرغ إلى المكتبة.') }], 'no'); return; }
    commit(removeSprint(d, uid, to), `حُذف «${sprintName(d, uid)}»، ومحتواه في ${to === 'near' ? `«${sprintName(d, nearOf(d, uid))}»` : 'المكتبة'}.`);
  };
  const nameIt = (uid) => { const el = root.current?.querySelector(`[data-ukey="t:${uid}"]`); el?.focus(); el?.select?.(); };
  // تغيير العدد يوزع المحتوى، وما لا اسم له في القوالب يُسمّى من الرسالة نفسها
  const mayDeal = async (why) => !arranged(cur.current.d, ctx) || await confirm(`رتّبت محتوى ال${unitPlural(unit)} بيدك، ${why}`, { ok: 'وزّع من جديد' });
  const count = async (n, text) => {
    if (!(await mayDeal(`وتغيير العدد إلى ${n} يوزعه كله من جديد. لتبقي ترتيبك استعمل «أضف بعده» أو «احذفه» من قائمة ال${unit}.`))) return;
    const next = setCount(cur.current.d, ctx, n);
    const bare = next.sprints.find((s) => autoTitle(s.title_ar, unit));
    commit(next, text || `صار العدد ${n}، ووُزّع المحتوى كله.`, bare ? [{ label: `سمِّ «${bare.title_ar}»`, run: () => nameIt(bare.uid) }] : []);
  };
  const fix = async (x) => {
    const uid = x.at != null ? d.sprints[x.at]?.uid : null;
    const kind = fixOf(x);
    if (kind === 'title' || kind === 'same_title') { nameIt(uid); return; }
    if (kind === 'heavy') {
      const to = lighten(d, ctx);
      if (to.again) {
        if (await mayDeal('وموازنة التوزيع تعيده كله من جديد. لتبقي ترتيبك انقل ما يزيد إلى عمود آخر.')) commit(setCount(cur.current.d, ctx, cur.current.d.sprints.length), 'وُزّع المحتوى من جديد على العدد نفسه.');
      }
      else if (to.count) say(`المحتوى أكثر من أن يسعه ${unitCount(d.sprints.length, unit)}. أقل عدد يبقى ضمن السقف ${to.count}.`, [{ label: `اجعلها ${to.count}`, run: () => count(to.count) }], 'no');
      else say(`لا يخف بزيادة العدد. ارفع السقف، أو أخرج من «${sprintName(d, x.at)}» ما يزيد.`, [{ label: `اجعل السقف ${hoursAr(to.cap)}`, run: () => commit(setSettings(cur.current.d, { cap: to.cap }), `صار السقف ${hoursAr(to.cap)} لكل ${unit}.`) }], 'no');
      return;
    }
    commit(fixIssue(d, ctx, x), FIXED_AR[kind]);
  };
  const pickUnit = async (v) => {
    let u = v;
    if (v === '…') u = String((await prompt('اسم الوحدة في هذا البرنامج، مفردًا', d.settings.unit)) || '').trim().slice(0, SPRINT_UNIT_MAX);
    if (u) commit(setSettings(cur.current.d, { unit: u }), `صار اسمها «${u}» في البرنامج كله.`);
  };
  const editItem = (uid) => setSheet({ kind: 'edit', uid });

  // ── الحفظ والنشر ──
  const save = async (stamp = board.stamp) => {
    if (an.errors.length) { setAllIssues(true); say(`لا يُحفظ قبل إصلاح ${countAr(an.errors.length, 'ملاحظة واحدة', 'ملاحظتين', 'ملاحظات', 'ملاحظة')}: ${an.errors[0].msg}.`, fixOf(an.errors[0]) ? [{ label: FIX_AR[fixOf(an.errors[0])], run: () => fix(an.errors[0]) }] : [], 'no'); return false; }
    setBusy(true);
    const r = await L('admin.sprint-save', { program_id: programId, stamp, ...payloadOf(d, ctx) });
    setBusy(false);
    if (!r.success) {
      if (r.code === 'conflict') { setConflict(true); return false; }
      say(r.issues?.length ? r.issues.map((x) => x.msg).slice(0, 2).join('. ') : r.message || 'تعذّر الحفظ، ولم يتغير شيء.', [], 'no');
      return false;
    }
    const next = afterSave(board, r);
    const nd = draftFrom(next);
    setBoard(next); setH(startHistory(nd)); setSaved(signature(nd, boardContext(next))); setSel(null); setConflict(false);
    return true;
  };
  // التعارض: نسختي تُحفظ فوق الأحدث بعد أن أرى ما غيّره غيري، ببصمة ما قُرئ الآن
  const saveOver = async () => {
    const r = await L('admin.sprint-board', { program_id: programId });
    if (!r.success) { say(r.message || 'تعذّرت قراءة النسخة الأحدث، ولم يتغير شيء.', [], 'no'); return; }
    const list = othersChanges(board, r);
    if (!(await confirm(`${list.length ? `غيرك ${list.join('، و')}.` : 'لم يغيّر غيرك محتوى السبرنتات.'} تُعتمد نسختك مكانها، وما أضافه غيرك يخرج من البرنامج.`, { danger: true, ok: 'اعتمد نسختي' }))) return;
    if (await save(r.stamp)) say('حُفظت نسختك. تصل المشاركين حين تنشرها.');
  };
  const saveOnly = async () => { if (await save()) say('حُفظ. يصل المشاركين حين تنشره.'); };
  const publish = async () => { if (dirty && !(await save())) return; if (an.errors.length) { save(); return; } setMsg(null); setSheet({ kind: 'publish' }); };

  // ── لوحة المفاتيح ──
  useEffect(() => {
    const on = (e) => {
      const { d: x, h: hist, ro: locked, sheet: up } = cur.current;
      if (!x || locked || up || document.querySelector('[aria-modal="true"]') || e.target.closest?.('input,textarea,select')) return;
      if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyZ' || e.code === 'KeyY')) {
        e.preventDefault();
        if (e.code === 'KeyY' || e.shiftKey) { if (hist.next.length) fwd1(); } else if (hist.past.length) back1();
        return;
      }
      const el = e.target.closest?.('[data-ukey]');
      if (!el || !root.current?.contains(el)) return;
      const k = el.dataset.ukey;
      const side = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
      const up1 = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (k.startsWith('g:')) {
        if (!e.altKey || !side) return;
        e.preventDefault();
        const i = x.sprints.findIndex((s) => s.uid === k.slice(2));
        refocus.current = k;
        commit(moveSprint(x, k.slice(2), i + side), `«${sprintName(x, i)}» صار رقم ${Math.max(1, Math.min(x.sprints.length, i + side + 1))}.`);
        return;
      }
      const what = whatOf(k, cur.current);
      if (!what) return;
      if (e.altKey && side) {
        e.preventDefault();
        const i = x.sprints.findIndex((s) => s.uid === homeOf(x, what));
        const to = x.sprints[i < 0 ? 0 : i + side];
        if (to) drop(what, to.uid);
      } else if (e.altKey && up1 && what.type !== 'stack') { e.preventDefault(); shift(what, up1); }
      else if (e.key === 'Delete' && homeOf(x, what)) { e.preventDefault(); drop(what, null); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [commit, drop, shift, back1, fwd1]);

  // ── السحب بالفأرة ──
  // عتبة 6 بكسل تفرقه عن النقر. المناطق المقبولة تُحدَّد وغيرها يبهت، والإفلات عليها يقول سببه
  const start = useRef(null);
  const skip = useRef(false);
  const grab = useCallback((e, what) => { if (e.button || e.pointerType !== 'mouse' || cur.current.ro) return; start.current = { what, x: e.clientX, y: e.clientY, el: e.currentTarget.closest('.sb-card, .sb-lib-i, .sb-col') }; }, []);
  useEffect(() => {
    let raf = 0;
    const at = (e, what) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const zone = el?.closest?.('[data-zone]');
      if (!zone || !root.current?.contains(zone)) return { to: undefined, before: null };
      const card = what.type === 'sprint' ? null : el.closest('[data-card]');
      const key = card && zone.contains(card) ? card.dataset.card : null;
      const over = key ? whatOf(key, cur.current) : null;
      const same = over && over.type === what.type && keyOf(over) !== keyOf(what)
        && (what.type === 'read' || (what.type === 'item' && verbOf(itemBy(cur.current.d, over.uid)?.kind) === verbOf(itemBy(cur.current.d, what.uid)?.kind)));
      return { to: zone.dataset.zone, before: same ? (over.type === 'read' ? over.key : over.uid) : null };
    };
    const move = (e) => {
      const s = start.current;
      if (!s) return;
      if (!s.ghost) {
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
        const g = (s.what.type === 'sprint' ? s.el.querySelector('.sb-col-h') : s.el).cloneNode(true);
        g.classList.add('sb-ghost'); g.setAttribute('aria-hidden', 'true');
        document.body.append(g); document.body.classList.add('sb-dragging');
        s.ghost = g; setSel(null); setMsg(null);
      }
      s.e = e;
      s.ghost.style.transform = `translate(${e.clientX - 190}px, ${e.clientY - 18}px) rotate(-1.2deg)`;
      const p = at(e, s.what);
      setDrag((x) => (x && x.to === p.to && x.before === p.before ? x : { what: s.what, ...p }));
      if (!raf) raf = requestAnimationFrame(edge);
    };
    // حافة الأعمدة والصفحة تتحرك وحدها ما دامت البطاقة عندها
    const edge = () => {
      raf = 0;
      const s = start.current;
      if (!s?.ghost) return;
      const box = root.current?.querySelector('.sb-cols');
      const b = box?.getBoundingClientRect();
      let on = false;
      if (b && s.e.clientY > b.top && s.e.clientX > b.left - 60 && s.e.clientX < b.left + 44) { box.scrollLeft -= 12; on = true; }
      if (b && s.e.clientY > b.top && s.e.clientX < b.right + 60 && s.e.clientX > b.right - 44) { box.scrollLeft += 12; on = true; }
      if (s.e.clientY > window.innerHeight - 48) { window.scrollBy(0, 14); on = true; }
      if (s.e.clientY < 90) { window.scrollBy(0, -14); on = true; }
      if (on) raf = requestAnimationFrame(edge);
    };
    const end = (e) => {
      const s = start.current;
      start.current = null;
      if (!s?.ghost) return;
      s.ghost.remove(); document.body.classList.remove('sb-dragging'); setDrag(null);
      skip.current = true; setTimeout(() => { skip.current = false; }, 0);
      if (e.type !== 'pointerup') return;
      const { to, before } = at(e, s.what);
      if (to === undefined) return;
      const { d: x } = cur.current;
      if (s.what.type === 'sprint') {
        const i = x.sprints.findIndex((v) => v.uid === to);
        if (i >= 0) commit(moveSprint(x, s.what.uid, i), `«${sprintName(x, s.what.uid)}» صار رقم ${i + 1}.`);
      } else drop(s.what, to === 'library' ? null : to, before);
    };
    const esc = (e) => { if (e.key === 'Escape' && start.current?.ghost) { e.preventDefault(); end(e); } };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('keydown', esc, true);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); window.removeEventListener('keydown', esc, true); cancelAnimationFrame(raf); start.current?.ghost?.remove(); document.body.classList.remove('sb-dragging'); };
  }, [commit, drop]);
  const select = (what) => { if (skip.current) return; const k = keyOf(what); setSel((x) => (x === k ? null : k)); if (what.type === 'stack') setOpen((o) => ({ ...o, [what.uid]: !o[what.uid] })); };

  if (!board) return <Spinner />;
  if (!board.success) return <><button type="button" className="la-link" onClick={onBack}>→ البرامج</button><LoadError message={board.message} onRetry={load} /></>;

  const { unit, cap, min, auto } = d.settings;
  const zones = around(ctx.stages);
  // حال كل منطقة أثناء السحب: مقبولة أو لا، والتي تحت المؤشر
  const zoneCls = (z) => {
    if (!drag) return '';
    if (drag.what.type === 'sprint') return z === 'library' || z === 'admission' || z === 'impact' ? ' no' : drag.to === z ? ' hot' : '';
    const no = !!refusal(d, ctx, an, drag.what, z === 'library' ? null : z).no;
    return `${no ? ' no' : ' yes'}${drag.to === z ? (no ? ' bad' : ' hot') : ''}`;
  };
  const acts = (what, it) => (
    <div className="sb-acts">
      <button type="button" onClick={() => setSheet({ kind: 'move', what })}>انقل</button>
      {it && <button type="button" onClick={() => editItem(it.uid)}>عدّل</button>}
      {homeOf(d, what) && <button type="button" onClick={() => drop(what, null)}>أخرجه</button>}
      {it?.kind === 'coaching' && <span className="sb-mini"><button type="button" aria-label="جلسة أقل" disabled={sessions(it) < 2} onClick={() => commit(setSessions(d, it.uid, sessions(it) - 1))}>−</button><b>{sessions(it)}</b><button type="button" aria-label="جلسة أكثر" onClick={() => commit(setSessions(d, it.uid, sessions(it) + 1))}>+</button></span>}
    </div>
  );
  const track = view ? trackOf(view) : null;
  const min1 = (n) => (n ? `${Math.max(1, Math.round(n))} د` : null);
  const itemCard = (r) => {
    const it = itemBy(d, r.uid) || r;
    const m = it.kind === 'model' ? ctx.model.get(it.config?.model_key) : it.kind === 'lab' ? ctx.lab.get(it.config?.lab_key) : null;
    const dim = m?.dimension || it.dimension;
    const n = sessions(it);
    const meta = it.kind === 'model' ? min1(minutesOf(ctx, 'model', it.config?.model_key, track)) : it.kind === 'workshop' && n > 1 ? daysAr(n) : null;
    const sub = [dim && SPRINT_DIM_AR[dim], it.kind === 'coaching' && sessionsAr(n), !it.required && 'اختياري', isSystemItem(it) && 'يحسمه النظام'].filter(Boolean).join('، ');
    const what = { type: 'item', uid: it.uid };
    return <Card key={it.uid} what={what} title={it.title_ar} meta={meta} sub={sub} from={r.from ? sprintName(d, r.from) : null} sel={sel === it.uid} onSel={select} ro={ro} drag={grab}
      tone={drag?.before === it.uid ? 'before' : drag && keyOf(drag.what) === it.uid ? 'lifted' : ''}>{!ro && acts(what, it)}</Card>;
  };
  const readsCard = (s, list) => {
    const mins = list.reduce((a, r) => a + (minutesOf(ctx, 'read', r.id, track) || 0), 0);
    const dims = [...new Set(list.map((r) => ctx.mod.get(r.id)?.dimension).filter(Boolean))];
    const what = { type: 'stack', uid: s.uid };
    const on = !!open[s.uid];
    return (
      <React.Fragment key="reads">
        <Card what={what} title={chaptersAr(list.length)} meta={min1(mins)} sub={dims.length === 3 ? 'الأطر الثلاثة' : dims.map((x) => SPRINT_DIM_AR[x]).join('، ')} sel={on} expanded={on} onSel={select} ro={ro} drag={grab}>
          {!ro && <div className="sb-acts"><button type="button" onClick={() => setSheet({ kind: 'move', what })}>انقلها كلها</button><button type="button" onClick={() => drop(what, null)}>أخرجها</button></div>}
        </Card>
        {on && <div className="sb-chapters">{list.map((r) => {
          const w = { type: 'read', key: r.id };
          const k = keyOf(w);
          return <Card key={k} what={w} title={ctx.mod.get(r.id)?.title_ar || 'باب محذوف'} sub={SPRINT_DIM_AR[ctx.mod.get(r.id)?.dimension]} from={r.from ? sprintName(d, r.from) : null} sel={sel === k} onSel={select} ro={ro} drag={grab}
            tone={drag?.before === r.id ? 'before' : ''}>{!ro && acts(w)}</Card>;
        })}</div>}
      </React.Fragment>
    );
  };
  const column = (s, i) => {
    const mine = tv?.sprints.get(s.uid);
    const off = !!mine && !mine.on;
    const list = mine ? mine.reads : s.reads.map((id) => ({ id }));
    const its = mine ? mine.items : s.items;
    const f = an.fors[i];
    const r = an.range[i];
    const hrs = mine ? mine.hours : r.hi;
    const over = hrs > cap + SPRINT_CAP_SLACK;   // حد الملاحظة نفسه، فلا يحمرّ ما تقول اللوحة إنه جاهز
    const who = !f ? 'للجميع' : f.length ? tracksAr(f.length) : 'لا أحد';
    const name = sprintName(d, i);
    return (
      <section key={s.uid} className={`sb-zone sb-col${off ? ' off' : ''}${zoneCls(s.uid)}`} data-zone={s.uid} aria-label={`${i + 1}. ${name}`}>
        <header className="sb-col-h">
          <div className="sb-col-t">
            {!ro && <button type="button" className="sb-move-h" data-ukey={`g:${s.uid}`} title="اسحبه لترتيبه، أو Alt مع السهمين" aria-label={`رتّب «${name}»: Alt مع السهم الأيمن أو الأيسر`} onPointerDown={(e) => grab(e, { type: 'sprint', uid: s.uid })}><Grip /></button>}
            <span className="sb-n">{i + 1}.</span>
            <TitleIn s={s} ro={ro} onSave={(t) => commit(patchSprint(cur.current.d, s.uid, { title_ar: t }))} unit={unit} />
            {!ro && <MoreMenu label={`إجراءات «${name}»`} items={[
              i > 0 && { label: 'قدّمه', run: () => commit(moveSprint(d, s.uid, i - 1), `«${name}» صار رقم ${i}.`) },
              i < d.sprints.length - 1 && { label: 'أخّره', run: () => commit(moveSprint(d, s.uid, i + 1), `«${name}» صار رقم ${i + 2}.`) },
              { label: 'أضف قبله', run: () => add(i) }, { label: 'أضف بعده', run: () => add(i + 1) },
              { label: 'كرّر بنيته', sub: 'اليوم والجلسات والمدة، بلا الأبواب والفصول', run: () => add(i, s.uid) },
              { label: 'احذفه', sub: d.sprints.length > 1 ? `ومحتواه إلى «${sprintName(d, nearOf(d, s.uid))}»` : null, danger: true, run: () => remove(s.uid, 'near') },
              d.sprints.length > 1 && (s.reads.length > 0 || s.items.length > 0) && { label: 'احذفه وأفرغه', sub: 'ومحتواه إلى المكتبة', danger: true, run: () => remove(s.uid, 'library') },
            ]} />}
          </div>
          {marksAt(board, s.key).map((t) => <p key={t} className="sb-mark">مَعلمه: {t}</p>)}
          <Inline area className="sb-ask" value={s.ask} ro={ro} max={SPRINT_ASK_MAX} label={`سؤال «${name}»`} placeholder="ما سؤاله؟" onSave={(t) => commit(patchSprint(cur.current.d, s.uid, { ask: t }))} />
          <div className="sb-facts">
            {ro ? <span className={f ? '' : 'all'}>{who}</span> : <button type="button" className={`sb-who${f ? '' : ' all'}`} aria-label={`من يتلقى «${name}»: ${who}`} onClick={() => setSheet({ kind: 'who', uid: s.uid })}>{who}</button>}
            {ro ? <span>{daysAr(s.duration_days)}</span> : (
              <select value={s.duration_days} aria-label={`مدة «${name}»`} onChange={async (e) => {
                let v = Number(e.target.value);
                if (!v) v = Math.round(Number(await prompt('المدة بالأيام، من 1 إلى 365', String(s.duration_days))));
                if (v >= 1 && v <= 365) commit(patchSprint(cur.current.d, s.uid, { duration_days: v }));
              }}>{[...new Set([...DAYS, s.duration_days])].sort((a, b) => a - b).map((v) => <option key={v} value={v}>{daysAr(v)}</option>)}<option value="">مدة أخرى…</option></select>
            )}
          </div>
          <div className="sb-load" title={`السقف ${hoursAr(cap)}`}>
            <span className={over ? 'over' : ''}>{mine ? (off ? '' : hoursAr(hrs)) : r.hi - r.lo > 0.15 ? `من ${Math.round(r.lo * 10) / 10} إلى ${hoursAr(r.hi)}` : hoursAr(r.hi)}</span>
            <i><b className={over ? 'over' : ''} style={{ inlineSize: `${Math.min(100, (hrs / cap) * 100)}%` }} /></i>
          </div>
          {!tv && board.pulse?.[s.key] && sameContent(savedDraft, s) && <p className="sb-mark" data-testid="sb-pulse">{pulseLine(board.pulse[s.key])}</p>}
        </header>
        {off ? <p className="sb-out">خارج رحلة هذا المسار، ومحتواه المشترك ينضم إلى ما قبله.</p> : (
          <div className="sb-body">
            {VERBS.map(([v, ar]) => {
              const cards = its.filter((x) => verbOf(x.kind) === v);
              const rd = v === 'read' && list.length > 0;
              return (rd || cards.length > 0) && <div key={v} className="sb-group"><h4>{ar}</h4>{rd && readsCard(s, list)}{cards.map(itemCard)}</div>;
            })}
            {!list.length && !its.length && <p className="sb-out">فارغ. أضف إليه من المكتبة.</p>}
          </div>
        )}
        {!ro && !off && <button type="button" className="sb-plus" aria-label={`أضف إلى «${name}»`} onClick={() => setSheet({ kind: 'add', uid: s.uid })}>+ أضف</button>}
      </section>
    );
  };

  // ثلاث حالات: لم يُحفظ، ومحفوظ ولم يُنشر، ومنشور. وخادم قبل هذه الدفعة لا يرسل published فيبقى «محفوظ»
  const pub = board.published;
  const state = dirty || typing ? { text: 'تعديلات لم تُحفظ', tone: ' warn' } : ro ? { text: 'للعرض', tone: ' ok' } : !pub ? { text: 'محفوظ', tone: ' ok' }
    : pub.same ? { text: `منشور، النسخة ${pub.number}`, tone: ' ok' } : { text: 'محفوظ ولم يُنشر', tone: '' };
  // البرنامج الفارغ كله يبدأ بزر يضع محتواه، قبل «احذفه» لكل عمود
  const places = (x) => Number(String(fixOf(x) || '').startsWith('place'));
  const issues = d.sprints.every((s) => !s.reads.length && !s.items.length) ? [...an.issues].sort((a, b) => places(b) - places(a)) : an.issues;
  const shownIssues = allIssues ? issues : issues.slice(0, 2);
  const lvl = view || [null, null, null];
  const View = phone ? 'details' : 'div';
  const hit = (t) => String(t || '').includes(q.trim());
  const found = q.trim() ? d.sprints.flatMap((s) => [
    ...s.reads.filter((id) => hit(ctx.mod.get(id)?.title_ar)).map((id) => ({ k: `r:${id}`, t: ctx.mod.get(id).title_ar, uid: s.uid, open: true })),
    ...s.items.filter((x) => hit(x.title_ar)).map((x) => ({ k: x.uid, t: x.title_ar, uid: s.uid })),
  ]) : [];
  const jump = (x) => { setView(null); if (x.open) setOpen((o) => ({ ...o, [x.uid]: true })); setSel(x.k); refocus.current = x.k; };
  const libItem = (x) => <button key={x.uid} type="button" className="sb-lib-i" data-ukey={x.uid} onPointerDown={ro ? undefined : (e) => grab(e, x)} onClick={() => { if (!skip.current && !ro) setSheet({ kind: 'move', what: x }); }}>{!ro && <Grip />}<span>{x.title}</span>{x.dim && <em>{SPRINT_DIM_AR[x.dim]}</em>}</button>;
  const libGroups = [['أبواب', lib.reads], ['فصول ونماذج', lib.docs], ['أدوات', lib.labs], ['أُخرج من قبل', lib.gone]].map(([t, l]) => [t, l.filter((x) => hit(x.title))]).filter(([, l]) => l.length);
  const stageList = (list) => <ul>{list.map((s) => <li key={s.key}>{s.title_ar}</li>)}</ul>;
  const editing = sheet?.kind === 'edit' ? itemBy(d, sheet.uid) : null;
  const say1 = guide ? guideLines(d, an) : {};
  const steps = tour ? tourSteps(d, phone) : [];
  const endTour = () => { setTour(null); guideBtn.current?.focus({ preventScroll: true }); guideBtn.current?.parentElement?.scrollIntoView?.({ block: 'nearest' }); };
  const stop = (at) => steps[tour?.i]?.at === at && <Tour steps={steps} i={tour.i} auto={tour.auto} onStep={(i) => setTour({ i, auto: false })} onClose={endTour} />;

  return (
    <div className="sb" ref={root} data-testid="sprint-board" data-tour={steps[tour?.i]?.at} onInput={(e) => { if (e.target.closest('.sb-in')) setTyping(true); }} onBlur={() => setTyping(false)}>
      <div className="sb-top">
        <div className="sb-name">
          <button type="button" className="la-link" onClick={onBack}>→ البرامج</button>
          <h2 aria-level={named ? 1 : undefined}>{board.program.name}</h2>
          <span className={`la-chip${state.tone}`} role="status" data-testid="sb-state">{state.text}</span>
        </div>
        {!ro && (
          <div className="sb-actions">
            <button type="button" className="sb-icon" aria-label="تراجع" title="تراجع (Ctrl+Z)" disabled={!h.past.length} onClick={back1}>↶</button>
            <button type="button" className="sb-icon" aria-label="إعادة" title="إعادة (Ctrl+Shift+Z)" disabled={!h.next.length} onClick={fwd1}>↷</button>
            <button type="button" className="btn-sm ghost" disabled={(!dirty && !typing) || busy} onClick={saveOnly}>{busy ? 'يحفظ…' : 'حفظ'}</button>
            <button type="button" className="btn-sm primary" disabled={busy} onClick={publish}>راجع وانشر</button>
          </div>
        )}
      </div>

      {stop('top')}

      {!board.ready && <div className="la-note warn" role="note">{board.message || 'اللوحة للعرض الآن. الحفظ يعمل بعد تطبيق ترحيل القاعدة.'}</div>}
      {board.program.archived_at && <div className="la-note warn" role="note">البرنامج مؤرشف. أعده إلى البرامج الفعالة لتحرره.</div>}
      {conflict && (
        <div className="la-err sb-conflict" role="alert" data-testid="sb-conflict">
          <span>عدّل غيرك هذا البرنامج بعد أن فتحته. تعديلاتك باقية هنا ولم تُحفظ.</span>
          <button type="button" className="btn-sm primary" onClick={async () => { if (await confirm('تُحمَّل النسخة الأحدث وتضيع تعديلاتك هنا؟', { danger: true, ok: 'حمّل الأحدث' })) { setSaved(signature(d, ctx)); load(); } }}>حمّل الأحدث</button>
          <button type="button" className="btn-sm ghost" onClick={saveOver}>اعتمد نسختي فوقها</button>
        </div>
      )}

      <div className={`sb-set${guide ? ' guide' : ''}`}>
        <Beside line={say1.count}><Stepper testid="sb-count" label={`عدد ال${unitPlural(unit)}`} value={d.sprints.length} min={1} max={SPRINT_MAX} ro={ro} onChange={(n) => count(n)} /></Beside>
        <span className="sb-step" data-testid="sb-span"><span className="sb-k">{tv ? 'مدة هذا المسار' : 'المدة كلها'}</span><b>{spanOf(d, an, view ? trackOf(view) : null)}</b></span>
        <Beside line={say1.unit}><label className="sb-step"><span className="sb-k">اسم الوحدة</span>
          {ro ? <b>{unit}</b> : <select value={unit} onChange={(e) => pickUnit(e.target.value)}>{[...new Set([...SPRINT_UNITS, unit])].map((u) => <option key={u} value={u}>{u}</option>)}<option value="…">اسم آخر…</option></select>}
        </label></Beside>
        <Beside line={say1.cap}><Stepper testid="sb-cap" label="سقف الساعات" value={cap} min={0.5} max={40} step={0.5} ro={ro} onChange={(v) => commit(setSettings(d, { cap: v }), `صار السقف ${hoursAr(v)} لكل ${unit}.`)} /></Beside>
        <Beside line={say1.min}><Stepper testid="sb-min" label="أقل عدد للمشارك" value={min} min={1} max={SPRINT_MAX} ro={ro} onChange={(v) => commit(setSettings(d, { min: v }), `أقل ما يتلقاه المشارك ${unitCount(v, unit)}.`)} /></Beside>
        {!ro && !auto && <button type="button" className="btn-sm ghost" onClick={() => commit(setSettings(d, { auto: true }), 'عاد التوزيع على المسارات تلقائيًا بالساعات.')}>أعد التوزيع التلقائي على المسارات</button>}
        <span className="sg-open">
          <button ref={guideBtn} type="button" className="sg-link" aria-expanded={guide} onClick={() => { setGuide(!guide); writeFlag(GUIDE_KEY, !guide); }}>{guide ? 'أخفِ الشرح' : 'اشرح القرارات'}</button>
          {!ro && !tour && <button type="button" className="sg-link" onClick={() => setTour({ i: 0, auto: false })}>الجولة</button>}
          <button type="button" className="sg-link" onClick={() => setDemo(true)}>شاهد كيف تُبنى</button>
        </span>
      </div>
      {stop('set')}

      <View className="sb-view" {...(phone ? {} : { role: 'group', 'aria-label': 'المسار المعروض' })}>
        {phone && <summary>{view ? DIMS.map(([, t], j) => `${t} ${levelAr(view[j])}`).join('، ') : 'اعرض ما يصل مسارًا بعينه'}</summary>}
        <div className="sb-view-in">
          <button type="button" className="sb-chip" aria-pressed={!view} onClick={() => setView(null)}>كل المحتوى</button>
          {DIMS.map(([dim, t], j) => (
            <div key={dim} className="sb-seg" role="group" aria-label={`مستوى ${t}`}><span>{t}</span><div>{[0, 1, 2].map((l) => (
              <button key={l} type="button" aria-pressed={lvl[j] === l} onClick={() => setView(view ? view.map((x, y) => (y === j ? l : x)) : [l, l, l])}>{levelAr(l)}</button>
            ))}</div></div>
          ))}
          <p className="sb-res" role="status" data-testid="sb-result">{tv ? <>لهذا المشارك <b className="big">{tv.count}</b> من {d.sprints.length}، و<b>{hoursAr(tv.hours)}</b></>
            : <>{an.spread.map(([n, k], x) => <span key={n}>{x > 0 && <i aria-hidden="true"> · </i>}{x > 0 || n > 2 ? <b className="big">{n}</b> : <b>{unitCount(n, unit)}</b>} {x === 0 && n > 2 && `${unitAr(n, unitPlural(unit), unit)} `}{toTracksAr(k)}</span>)}</>}</p>
        </div>
      </View>
      {stop('view')}

      {an.issues.length ? (
        <div className={`sb-iss${an.errors.length ? ' bad' : ''}`} role="region" aria-label="ملاحظات" data-testid="sb-issues">
          <ul>{shownIssues.map((x, i) => (
            <li key={`${x.code}${x.at}${i}`} className={x.level}><span>{x.msg}</span>{!ro && fixOf(x) && <button type="button" onClick={() => fix(x)}>{FIX_AR[fixOf(x)]}</button>}</li>
          ))}</ul>
          {an.issues.length > 2 && <button type="button" className="la-link" aria-expanded={allIssues} onClick={() => setAllIssues(!allIssues)}>{allIssues ? 'أقل' : `و${countAr(an.issues.length - 2, 'ملاحظة أخرى', 'ملاحظتان أخريان', 'ملاحظات أخرى', 'ملاحظة أخرى')}`}</button>}
        </div>
      ) : <p className="sb-good" data-testid="sb-issues">جاهز للنشر: كل باب وفصل في مكان واحد، وساعات كل {unit} ضمن السقف.</p>}

      {stop('iss')}
      {guide && <EachSprint unit={unit} lines={sprintLines(d)} />}
      {stop('board')}

      <div className={`sb-board${drag ? ' dragging' : ''}`}>
        {!phone && (
          <aside className={`sb-zone sb-lib${zoneCls('library')}`} data-zone="library" aria-label="المكتبة">
            <header><h3>المكتبة</h3><span>لم يوضع بعد: {libraryCount(lib)}</span></header>
            <input type="search" className="sb-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث" aria-label="ابحث في المحتوى كله" />
            {found.length > 0 && <div className="sb-group"><h4>موضوع في البرنامج</h4>{found.slice(0, 8).map((x) => <button key={x.k} type="button" className="sb-lib-i" onClick={() => jump(x)}><span>{x.t}</span><em>{sprintName(d, x.uid)}</em></button>)}</div>}
            {!ro && !q.trim() && <div className="sb-group"><h4>مكوّن جديد</h4>{PARTS.map((p) => libItem({ type: 'part', key: p.kind, uid: `p:${p.kind}`, title: p.title }))}</div>}
            {libGroups.map(([t, l]) => <div key={t} className="sb-group"><h4>{t}</h4>{l.map(libItem)}</div>)}
            {q.trim() && !found.length && !libGroups.length && <p className="sb-out">لا شيء بهذا الاسم.</p>}
          </aside>
        )}
        {!phone && zones.admission.length > 0 && <aside className={`sb-zone sb-fix${zoneCls('admission')}`} data-zone="admission" aria-label="القبول"><header><h3>القبول</h3><span>ثابت</span></header>{stageList(zones.admission)}</aside>}
        <div className="sb-cols" tabIndex={-1}>
          {d.sprints.map(column)}
          {!ro && <button type="button" className="sb-new" aria-label={`أضف ${unit} في الآخر`} onClick={() => add(d.sprints.length)}><span>+</span><b>{unit}</b></button>}
        </div>
        {phone && zones.admission.length > 0 && <aside className="sb-zone sb-fix" aria-label="القبول"><header><h3>القبول</h3><span>ثابت</span></header>{stageList(zones.admission)}</aside>}
        {zones.after.length > 0 && <aside className={`sb-zone sb-fix after${zoneCls('impact')}`} data-zone="impact" aria-label="بعد التأهيل"><header><h3>بعد التأهيل</h3><span>{stagesAr(zones.after.length)}</span></header>{stageList(zones.after)}</aside>}
      </div>
      {zones.service.length > 0 && <p className="sb-strip"><b>بجانب الرحلة لمن يريد:</b> {zones.service.map((s) => s.title_ar).join('، ')}</p>}
      {!ro && !phone && <p className="sb-hint">اسحب البطاقة إلى مكانها، أو انقرها ثم «انقل». وبلوحة المفاتيح: مفتاح البديل مع الأسهم ينقلها، ومفتاح الحذف يخرجها.</p>}

      {msg && (
        <div className={`sb-msg${msg.tone ? ` ${msg.tone}` : ''}`} role={msg.tone === 'no' ? 'alert' : 'status'} data-testid="sb-msg" onPointerEnter={hold} onPointerLeave={release} onFocus={hold} onBlur={release}>
          <p>{msg.text}</p>
          {msg.actions.map((a) => <button key={a.label} type="button" onClick={() => { setMsg(null); a.run(); }}>{a.label}</button>)}
        </div>
      )}

      {sheet?.kind === 'move' && <MoveSheet d={d} ctx={ctx} an={an} what={sheet.what} onMove={(w, to) => drop(w, to)} onNudge={shift} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'add' && <AddSheet d={d} ctx={ctx} uid={sheet.uid} onClose={() => setSheet(null)} onAdd={(x, to) => { if (refusal(d, ctx, an, x, to).no || PARTS.find((p) => p.kind === x.key && x.type === 'part')?.form) setSheet(null); drop(x, to); }} />}
      {sheet?.kind === 'who' && <WhoSheet d={d} an={an} uid={sheet.uid} onSet={(uid, w) => commit(setFor(d, ctx, uid, w), w === 'auto' ? 'المتلقون بالحساب التلقائي في البرنامج كله.' : `«${sprintName(d, uid)}» ${w ? toTracksAr(w.length) : 'للجميع'} الآن.`)} onClose={() => setSheet(null)} />}
      {demo && <Suspense fallback={null}><BuildDemo onClose={() => setDemo(false)} end={{ label: 'ارجع إلى اللوحة', run: () => setDemo(false) }} /></Suspense>}
      {sheet?.kind === 'publish' && <PublishSheet pid={programId} board={board} d={d} an={an} onDone={(x) => setBoard((b) => ({ ...b, published: { number: x.version?.number ?? (b.published?.number || 0) + 1, same: true } }))} onClose={() => setSheet(null)} onCohort={() => { setSheet(null); onCohort(); }} />}
      {(editing || sheet?.kind === 'new') && <ItemForm key={editing?.uid || sheet.what.key} item={editing} part={sheet?.kind === 'new' ? PARTS.find((p) => p.kind === sheet.what.key) : null} ctx={ctx} board={board}
        onClose={() => setSheet(null)} onSave={(v) => { if (editing) commit(patchItem(d, editing.uid, v), `حُدّث «${v.title_ar}».`); else drop({ ...sheet.what, init: v }, sheet.to, null, true); }} />}
    </div>
  );
}

// ما يدل عليه مفتاح البطاقة (data-ukey)
function whatOf(k, { d, ctx }) {
  if (k.startsWith('r:')) return { type: 'read', key: k.slice(2) };
  if (k.startsWith('k:')) return { type: 'stack', uid: k.slice(2) };
  if (k.startsWith('p:')) return { type: 'part', key: k.slice(2) };
  if (k.startsWith('l:')) return Object.values(libraryOf(d, ctx)).flat().find((x) => x.uid === k) || null;
  return itemBy(d, k) ? { type: 'item', uid: k } : null;
}

function TitleIn({ s, ro, onSave, unit }) {
  const ref = useRef(null);
  // العمود الجديد يُركَّز اسمه (refocus) فيُكتب فوقه مباشرة
  useEffect(() => { ref.current?.querySelector('.sb-in')?.setAttribute('data-ukey', `t:${s.uid}`); }, [s.uid]);
  return <span ref={ref} className="sb-title"><Inline area className="sb-title-in" value={s.title_ar} ro={ro} max={120} label={`اسم الـ${unit}`} placeholder="الاسم" onSave={onSave} /></span>;
}

// تحرير عنصر بنموذج المتطلبات نفسه في محرر الرحلة. موضعه ونوعه ورمزه من اللوحة لا من النموذج، والنموذج أو الأداة نفسها لا تُبدَّل
const HIDDEN = new Set(['code', 'stage_key', 'kind', 'active', 'cfg_model_key', 'cfg_lab_key']);
function ItemForm({ item, part, ctx, board, onSave, onClose }) {
  const row = item || { kind: part.kind, title_ar: part.title, required: part.required !== false, config: part.config, dimension: null, level: null, needs_review: false, help_ar: null };
  const fields = reqPanelFields(reqFields(ctx.stages, board.library.models || [], board.library.labs || []).filter((f) => !HIDDEN.has(f.name)))
    .filter((f) => f.group !== 'kind' || !f.show || f.show({ ...reqToForm(row), kind: row.kind })).map((f) => ({ ...f, show: f.show ? (v) => f.show({ ...v, kind: row.kind }) : undefined, help: f.name === 'help_ar' ? 'سطر يقرؤه المشارك تحت الاسم.' : typeof f.help === 'function' ? (v) => f.help({ ...v, kind: row.kind }) : f.help }));
  const has = (g) => fields.some((f) => f.group === g);
  return (
    <Form panel title={item ? `تعديل «${item.title_ar}»` : part.title} fields={fields} values={reqToForm(row)} saveLabel="اعتمد"
      groups={['basics', 'kind', 'audience', 'advanced'].filter(has).map((g) => ({ key: g, title: REQ_GROUPS_AR[g], ...(g === 'advanced' ? { open: false } : {}) }))}
      onClose={onClose} onSave={async (v) => {
        const { config, ...x } = formToReq(v);
        if (!x.title_ar) return { success: false, message: 'اكتب اسمه', field: 'title_ar' };
        let clean;
        try { clean = cleanConfig(row.kind, { ...(row.kind === 'model' || row.kind === 'lab' ? row.config : {}), ...config }, row.config || {}); } catch (e) { return { success: false, message: e.message, field: fields.find((f) => f.group === 'kind' && (!f.show || f.show(v)))?.name }; }
        onSave({ title_ar: x.title_ar, help_ar: x.help_ar || null, required: x.required, needs_review: x.needs_review ?? false, dimension: x.dimension || null, level: x.dimension ? x.level || null : null, config: clean });
        return { success: true, silent: true };
      }} />
  );
}
