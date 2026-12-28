// أسئلة الاختبار وتقييماتها: طلباتها وتشغيلها واعتمادها. فوق الألسنة، لأن المسار والزر الذهبي في رأس الصفحة يقرآن منها
import { useEffect, useRef, useState } from 'react';
import { L } from './leaders.js';
import { useUI } from './ui.jsx';
import { questionsAr } from './guidance-view.js';

// نص لاتيني (رقم النسخة) داخل جملة عربية في نص خام (تأكيد، تنبيه): يُعزل بـ FSI/PDI فلا يقلبه الاتجاه
export const iso = (t) => `\u2068${t}\u2069`;

/** onGate: يُنادى بعد ما يغيّر شروط الفتح (اعتماد، تقييم، تعديل)، فتُقرأ لوحة التوجيه من جديد */
export function useGuideEval({ onGate }) {
  const { toast, confirm } = useUI();
  const [s, setS] = useState(null);
  const [c, setC] = useState(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(null);
  const [results, setResults] = useState(null);
  const alive = useRef(true);
  // رد سابق يصل بعد أحدث منه لا يكتب فوقه، وتعذّر إعادة القراءة لا يمحو الأسئلة وما كُتب في محرراتها
  const turn = useRef({}), got = useRef({});
  const read = (action, set) => { const n = (turn.current[action] || 0) + 1; turn.current[action] = n;
    return L(action).then((r) => { if (!alive.current || turn.current[action] !== n) return;
      if (!r.success && got.current[action]) { toast(r.message, 'error'); return; }
      got.current[action] = r.success; set(r); }); };
  const loadRuns = () => read('admin.guide-eval', setS);
  const loadCases = () => read('admin.guide-eval-cases', setC);
  useEffect(() => { alive.current = true; loadRuns(); loadCases(); return () => { alive.current = false; }; }, []);
  const changed = () => { loadCases(); loadRuns(); onGate(); };

  const showResults = async (run) => {
    setResults({ run, loading: true, n: Date.now() });
    const r = await L('admin.guide-eval-results', { run_id: run.id });
    if (alive.current) setResults((x) => (x?.run.id === run.id ? { run, n: x.n, ...r } : x));
  };
  const run = async (mode) => {
    setBusy(mode || 'full');
    const r = await L('admin.guide-eval-start', mode ? { mode } : {});
    if (!r.success) { setBusy(false); toast(r.message, 'error'); return; }
    if (r.resumed) toast('يُستأنف التشغيل القائم من حيث توقف');
    // الدفعات من اللوحة حتى ينتهي التشغيل: كل طلب بضع حالات، فلا يتجاوز حد زمن الدالة
    let last = null;
    for (let i = 0; i < 200; i += 1) {
      const st = await L('admin.guide-eval-step', { run_id: r.run_id });
      if (!st.success) { toast(st.message, 'error'); break; }
      last = st.run;
      if (alive.current) setLive(st.run);
      if (st.done) break;
    }
    if (!alive.current) return;
    setBusy(false);
    setLive(null);
    loadRuns();
    onGate();
    if (mode) showResults({ ...last, id: r.run_id, diagnostic: true });
  };
  const set = Array.isArray(c?.set?.cases) ? c.set : null;
  const approve = async () => {
    if (!(await confirm(`اعتماد المجموعة ${iso(set.version)} (${questionsAr(set.cases.length)}) باسمك؟ بعد الاعتماد لا تتغير، وأي تعديل يبدأ مسودة جديدة ويلزمه تقييم جديد.`, { ok: 'اعتمد المجموعة' }))) return;
    const r = await L('admin.guide-eval-approve', { version: set.version, hash: set.hash });
    if (!r.success) { toast(r.message, 'error'); if (r.code === 'stale' || /تغيرت/.test(String(r.message || ''))) loadCases(); return; }
    toast(`اعتُمدت المجموعة ${iso(set.version)}`);
    changed();
  };
  // المرحلة أ: الأسئلة المقترحة في المستودع تُضاف بزر إلى مسودة، ثم يراجعها المالك ويعتمدها، ثم يُشغَّل تقييم جديد
  const importProposed = async () => {
    if (!(await confirm(`إضافة ${questionsAr(c.proposed)} إلى ${set.status === 'approved' ? 'مسودة جديدة' : 'المسودة الحالية'}؟ تُغلق بوابة المساعد حتى تراجع المجموعة وتعتمدها ثم ينجح تقييم كامل عليها.`, { ok: 'أضفها' }))) return;
    const r = await L('admin.guide-eval-import', {});
    if (!r.success) { toast(r.message, 'error'); return; }
    toast(r.added ? `أُضيف إلى المسودة ${iso(r.version)}: ${questionsAr(r.added)}. راجعها ثم اعتمدها` : 'لا أسئلة مقترحة جديدة');
    changed();
  };
  return { s, c, set, busy, live, results, run, showResults, closeResults: () => setResults(null), approve, importProposed, changed, reload: () => { got.current = {}; setS(null); setC(null); loadRuns(); loadCases(); } };
}
