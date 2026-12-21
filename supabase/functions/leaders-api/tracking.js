// ════════════════════════════════════════════════════════════════
// متابعة تنفيذ المبادرة وأثرها بعد اعتماد وثيقتها: المنطق الصافي
// ════════════════════════════════════════════════════════════════
// الخطة لا تُكتب مرة ثانية: معالمها ومنافعها تُقرأ من لقطة الوثيقة
// المعتمدة (سجل المعالم وسجل المنافع)، فهي خط الأساس الذي لا يتغير.
// المتابعة تخزّن الفعلي وحده: حالة كل معلم، وقيمة كل مؤشر، وسردًا قصيرًا.
//   • تحديث واحد لكل شهر طوال ستة أشهر من الاعتماد.
//   • نقطتا مراجعة عند اليوم 90 واليوم 180: تُقاس فيهما كل المنافع،
//     ويؤكد راعي المبادرة في الجهة الأرقام برابط خاص.
//   • نسبة التحقق لكل منفعة: (الفعلي − خط الأساس) ÷ (المستهدف − خط الأساس).
// هذا هو المستوى الرابع في قياس الأثر (نتائج الجهة)، بجانب قياس
// كفاءات القائد قبل البرنامج وبعده (المستوى الثالث).
import { norm, parseDate, parseNumber, parseWhen } from './capstone.js';

// سقف سطر ممارسة خطة التطوير، ومصدره الواحد (doc-loop.js يعيد تصديره مع نصوصه)
export const PRACTICE_MAX = 600;

export const TRACK_DAYS = 185;
export const FIRST_UPDATE_DAY = 25;
export const CHECKPOINTS = [
  { key: 'd90', day: 90, title: 'مراجعة الأثر بعد 90 يومًا' },
  { key: 'd180', day: 180, title: 'مراجعة الختام بعد 180 يومًا' },
];
export const UPDATE_POINTS = 10;
export const VERIFIED_POINTS = 50;
export const M_STATUS = { on_track: 'في موعده', at_risk: 'معرّض للتأخر', late: 'متأخر', done: 'تحقق', dropped: 'أُلغي بقرار' };
export const HEALTH = { pending: 'لم تبدأ المتابعة', green: 'على المسار', amber: 'يحتاج انتباهًا', red: 'متعثر', stale: 'بلا تحديث', closed: 'اكتملت المتابعة' };
// حالة نقطة المراجعة (اليوم 90 و180) بالعربية: مصدر واحد للقائد ولوحة الإدارة والوثيقة وتقرير الإغلاق
export const CHECKPOINT_STATUS_AR = Object.freeze({ upcoming: 'لم يحن موعدها', due: 'حان موعدها', missed: 'فاتت', submitted: 'أُرسلت', verified: 'أكّدها الراعي', disputed: 'اعترض الراعي' });
export const VERIFY = { pending: 'بانتظار تأكيد الراعي', confirmed: 'أكّده الراعي', disputed: 'اعترض الراعي', expired: 'تحتاج إعادة إرسال إلى الراعي', none: 'بلا راعٍ للتأكيد' };

const DAY = 864e5;
export const periodOf = (t) => new Date(t).toISOString().slice(0, 7);

// جدول من لقطة الوثيقة بدلالة أعمدته، كما في محرك الاتساق
function tableOf(snapshot, sectionKey, fieldKey) {
  const s = (snapshot?.sections || []).find((x) => x.key === sectionKey);
  const f = (s?.fields || []).find((x) => x.key === fieldKey && x.type === 'table');
  if (!f) return null;
  const cols = (f.columns || []).map(norm);
  const rows = (Array.isArray(f.value) ? f.value : []).filter((r) => Array.isArray(r) && String(r[0] ?? '').trim());
  const col = (...words) => cols.findIndex((c) => words.some((w) => c.includes(norm(w))));
  return { rows, col, cell: (r, i) => (i >= 0 ? String(r[i] ?? '').trim() : '') };
}

// ── الخطة: من الوثيقة المعتمدة وحدها ──
// المعالم من سجل المعالم، وإن غاب فمن الجدول الزمني. المفاتيح بترتيب الصفوف
// في اللقطة. اللقطة تتغير بقبول تحديث للوثيقة، فلا تثبت المفاتيح إلا ما لم يُحذف صف أو يُدرج قبله؛
// خط أساس المنافع المعتمد يُحفظ لذلك مستقلًا في capstones.benefit_plan.
// approvedAt: مرساة الأسابيع حين تخلو البطاقة من تاريخ البدء (الخطة تبدأ يوم اعتمادها). التواريخ المكتوبة تُقرأ كما هي.
export function trackingPlan(snapshot, approvedAt = null) {
  const anchor = parseDate(snapshot?.meta?.start || '') ?? (approvedAt ? parseDate(String(approvedAt).slice(0, 10)) : null);
  const reg = tableOf(snapshot, 'milestone-register', 'milestones');
  const sched = reg && reg.rows.length ? null : tableOf(snapshot, 'schedule', 'activities');
  const t = reg && reg.rows.length ? reg : sched;
  const milestones = t ? t.rows.map((r, i) => {
    const due = reg === t ? t.cell(r, t.col('التاريخ')) : t.cell(r, t.col('النهايه'));
    return {
      key: `m${i}`, title: reg === t ? t.cell(r, 0) : t.cell(r, t.col('النشاط')) || t.cell(r, 0),
      type: reg === t ? t.cell(r, t.col('النوع')) || null : null,
      due: due || null, due_ts: parseWhen(due, { anchor, edge: 'end' }),
      criterion: reg === t ? t.cell(r, t.col('معيار')) || null : null,
      owner: reg === t ? t.cell(r, t.col('صاحب')) || null : null,
    };
  }) : [];
  const benefits = benefitsOf(snapshot);
  return { start: snapshot?.meta?.start || null, end: snapshot?.meta?.end || null, milestones, benefits };
}

// المنافع من سجل المنافع في اللقطة: المصدر الواحد لتحليل الجدول، تستعمله الخطة والتثبيت عند الاعتماد والتعبئة
export function benefitsOf(snapshot) {
  const b = tableOf(snapshot, 'benefits-register', 'benefits');
  return b ? b.rows.map((r, i) => {
    const baseline = b.cell(r, b.col('خط الاساس')), target = b.cell(r, b.col('المستهدف'));
    return {
      key: `b${i}`, title: b.cell(r, 0), indicator: b.cell(r, b.col('المؤشر')) || null,
      baseline: baseline || null, target: target || null, owner: b.cell(r, b.col('المالك')) || null,
      numeric: parseNumber(baseline) != null && parseNumber(target) != null && parseNumber(baseline) !== parseNumber(target),
    };
  }) : [];
}

// ── خط أساس المنافع المثبت عند الاعتماد (قرار المالك 2026-12-06) ──
// يُكتب مرة واحدة مع لقطة الاعتماد في capstones.benefit_plan، ولا يمسه قبول تحديث لاحق.
// origin: approval (من لقطة الاعتماد) | rebuilt (من اللقطة الحالية حين تعذّر المعتمد الأول في التعبئة)
export const BENEFIT_PLAN_V = 1;
export function pinBenefitPlan(snapshot, at, origin = 'approval') {
  return { v: BENEFIT_PLAN_V, origin, pinned_at: at || null, benefits: benefitsOf(snapshot) };
}

// نسخة الاعتماد المحفوظة (versionSnapshot) تحمل قيم الجداول بلا تعريف أعمدتها، فتُقرأ صفوف سجل المنافع منها
// بأعمدة اللقطة الحالية للقالب نفسه. null إن غاب الجدول من أيهما أو اختلف عدد الأعمدة، فلا يُخمَّن ترتيب
export function benefitsFromVersion(current, version) {
  const sec = (s) => (s?.sections || []).find((x) => x.key === 'benefits-register');
  const fld = (s) => (sec(s)?.fields || []).find((x) => x.key === 'benefits');
  const cur = fld(current), old = fld(version);
  if (!cur || cur.type !== 'table' || !old || !Array.isArray(old.value)) return null;
  const width = (cur.columns || []).length;
  if (!width || old.value.some((r) => Array.isArray(r) && r.length > width)) return null;
  return benefitsOf({ sections: [{ key: 'benefits-register', fields: [{ ...cur, value: old.value }] }] });
}

// الفرق بين خطتين للمنافع (للتعبئة: ما سيتغير على الشاشة إن ثُبّت المعتمد الأول بدل اللقطة الحالية)
export function benefitPlanDiff(from, to) {
  const a = from || [], b = to || [];
  const out = [];
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] || null, y = b[i] || null;
    if (!x || !y) { out.push({ key: (x || y).key, title: (x || y).title, change: x ? 'removed' : 'added' }); continue; }
    if (x.title !== y.title || x.baseline !== y.baseline || x.target !== y.target) out.push({ key: x.key, title: y.title, change: 'changed', baseline: [x.baseline, y.baseline], target: [x.target, y.target] });
  }
  return out;
}

// نسبة تحقق المنفعة: 0 عند خط الأساس، و1 عند المستهدف، وتصلح للمؤشر الذي
// يُراد خفضه (المستهدف أقل من خط الأساس). تُقص بين −1 و2 كي لا يطغى رقم شاذ.
export function realization(baseline, target, value) {
  const b = parseNumber(baseline), t = parseNumber(target), v = parseNumber(value);
  if (b == null || t == null || v == null || t === b) return null;
  return Math.round(Math.max(-1, Math.min(2, (v - b) / (t - b))) * 100) / 100;
}

// ── الحالة الراهنة: آخر ما سُجّل لكل معلم ومنفعة ──
export function latestState(plan, updates) {
  const ms = {}, bs = {};
  const ordered = [...(updates || [])].sort((a, b) => String(a.period).localeCompare(String(b.period)));
  for (const u of ordered) {
    for (const [k, x] of Object.entries(u.milestones || {})) if (x?.status) ms[k] = { ...x, period: u.period };
    for (const [k, x] of Object.entries(u.benefits || {})) if (String(x?.value ?? '').trim()) bs[k] = { ...x, period: u.period };
  }
  return {
    milestones: plan.milestones.map((m) => ({ ...m, status: ms[m.key]?.status || null, actual: ms[m.key]?.date || null, note: ms[m.key]?.note || null, period: ms[m.key]?.period || null })),
    benefits: plan.benefits.map((x) => {
      const v = bs[x.key];
      return { ...x, value: v?.value ?? null, note: v?.note || null, evidence: v?.evidence || null, period: v?.period || null, realization: v ? realization(x.baseline, x.target, v.value) : null };
    }),
  };
}

// حالة تأكيد الراعي. «expired» مشتقة لا تُخزَّن: طلب معلّق انقضت مهلة رابطه، أو لم يصل بريده
// فأُغلق رابطه فورًا. كلاهما يعيد المراجعة إلى القائد ليرسلها من جديد، بدل «بانتظار الراعي» إلى الأبد.
export const verifyOf = (u, now = Date.now()) => (u.verify_status === 'pending' && u.verify_expires_at && Date.parse(u.verify_expires_at) <= now
  ? 'expired' : u.verify_status || (u.checkpoint ? 'none' : null));

// ── ملخص المتابعة: مصدر واحد لكل شاشة وتقرير ──
export function trackingSummary(plan, updates, approvedAt, now = Date.now()) {
  if (!approvedAt) return null;
  const list = updates || [];
  const day = Math.floor((now - Date.parse(approvedAt)) / DAY);
  const state = latestState(plan, list);
  const due = state.milestones.filter((m) => m.status !== 'dropped' && m.due_ts != null && m.due_ts <= now);
  const late = due.filter((m) => m.status !== 'done');
  const flagged = state.milestones.filter((m) => m.status === 'late' && !late.includes(m));
  const atRisk = state.milestones.filter((m) => m.status === 'at_risk' && !late.includes(m));
  const done = state.milestones.filter((m) => m.status === 'done');
  const measured = state.benefits.filter((b) => b.value != null);
  const rs = measured.map((b) => b.realization).filter((r) => r != null);
  const avg = rs.length ? Math.round((rs.reduce((a, r) => a + Math.max(0, Math.min(1.5, r)), 0) / rs.length) * 100) : null;
  const current = periodOf(now);
  const thisPeriod = list.find((u) => u.period === current) || null;
  const active = day < TRACK_DAYS;
  // مراجعة فات موعدها وحلّت التي بعدها تُحسب فائتة، فلا تُطلب مراجعتان معًا
  const checkpoints = CHECKPOINTS.map((c, i) => {
    const u = list.find((x) => x.checkpoint === c.key);
    const next = CHECKPOINTS[i + 1];
    const v = u ? verifyOf(u, now) : null;
    const open = !(next && day >= next.day);
    const status = u ? (v === 'confirmed' ? 'verified' : v === 'disputed' ? 'disputed' : 'submitted')
      : !open ? 'missed' : day >= c.day ? 'due' : 'upcoming';
    // اعتراض الراعي أو انقضاء رابطه يعيدها إلى القائد في أي شهر، إلى أن تحل المراجعة التالية
    const resubmit = open && (v === 'disputed' || v === 'expired');
    return { ...c, status, resubmit, verify: v, verify_title: v ? VERIFY[v] : null, period: u?.period || null };
  });
  // مراجعة الختام تبقى متاحة شهرًا بعد انتهاء المتابعة، ومعها إعادة إرسالها
  const checkpointDue = day < TRACK_DAYS + 30 ? checkpoints.find((c) => c.status === 'due' || c.resubmit) || null : null;
  const lastAt = list.reduce((a, u) => (!a || String(u.updated_at || u.created_at) > a ? String(u.updated_at || u.created_at) : a), null);
  const reviewed = checkpoints.some((c) => ['submitted', 'verified', 'disputed'].includes(c.status));

  let health;
  if (!checkpointDue && !active) health = 'closed';
  else if (!list.length) health = day >= FIRST_UPDATE_DAY + 10 ? 'stale' : 'pending';
  else if (lastAt && now - Date.parse(lastAt) > 45 * DAY) health = 'stale';
  else if ((due.length && late.length / due.length >= 1 / 3) || (reviewed && avg != null && avg < 50)) health = 'red';
  else if (late.length || flagged.length || atRisk.length || (reviewed && avg != null && avg < 80)) health = 'amber';
  else health = 'green';

  return {
    day, active, current, health, health_title: HEALTH[health],
    // القيمة النقدية التي أكّدها الراعي (المرحلة 5): تقدير متحفظ لقيمة الجهة، من آخر مراجعة مؤكدة وحدها
    value: verifiedValue(plan, list),
    milestones: {
      total: plan.milestones.length, done: done.length, due: due.length, late: late.length + flagged.length, at_risk: atRisk.length,
      on_time: due.length ? Math.round(((due.length - late.length) / due.length) * 100) : null,
    },
    benefits: { total: plan.benefits.length, measured: measured.length, realization: avg },
    updates: list.length, last_at: lastAt,
    due: {
      update: active && day >= FIRST_UPDATE_DAY && !thisPeriod,
      checkpoint: checkpointDue ? checkpointDue.key : null,
      resubmit: !!checkpointDue?.resubmit,
    },
    can_update: (active || !!checkpointDue) && !(thisPeriod && thisPeriod.verify_status === 'confirmed'),
    checkpoints,
  };
}

// ── قيمة الجهة بعملة صاحب القرار (تقرير خبراء الوثيقة، المرحلة 5، القيمة المنهجية 8): تقدير متحفظ ──
// منافع سجل المنافع التي وحدتها نقدية (ريال) وحدها، وقيمتها من آخر مراجعة أثر أكّدها الراعي وحدها (لا تحديث شهري غير مؤكد)،
// والمحسوب من كل منفعة ما تحقق نحو مستهدفها فقط: لا يتجاوز الفرق بين خط الأساس والمستهدف، ولا يُحسب ما سار عكسه.
// لا عزل لأثر البرنامج هنا، فالقيمة «منافع أكّدها الرعاة» لا «عائد البرنامج»، ويقولها النص كذلك
const MONEY = /ريال|ر\.?\s?س|﷼|\bSAR\b/i;
export const isMonetary = (b) => MONEY.test([b?.indicator, b?.baseline, b?.target, b?.title].filter(Boolean).join(' '));
/** @param {{ benefits: any[] }} plan @param {any[]} updates */
export function verifiedValue(plan, updates) {
  const money = (plan?.benefits || []).filter((b) => b.numeric && isMonetary(b));
  if (!money.length) return { amount: null, monetary: 0, verified: false };
  const confirmed = [...(updates || [])].filter((u) => u.checkpoint && u.verify_status === 'confirmed')
    .sort((a, b) => String(b.period).localeCompare(String(a.period)) || String(b.updated_at || '').localeCompare(String(a.updated_at || '')))[0];
  if (!confirmed) return { amount: null, monetary: money.length, verified: false };
  let amount = 0;
  for (const b of money) {
    const v = parseNumber(confirmed.benefits?.[b.key]?.value), base = parseNumber(b.baseline), target = parseNumber(b.target);
    if (v == null || base == null || target == null || target === base) continue;
    const span = Math.abs(target - base);
    amount += Math.max(0, Math.min(span, (v - base) * Math.sign(target - base)));
  }
  return { amount: Math.round(amount), monetary: money.length, verified: true };
}

// ── أين يُكتب تحديث القائد ──
// صف الشهر الجاري، إلا مراجعةً تُعاد إلى الراعي: تُصحَّح في صفها نفسه ولو كان من شهر سابق،
// فلكل مراجعة صف واحد (فهرس participant_id, checkpoint) ورابط واحد صالح.
export function saveTarget(summary, updates, wantsCheckpoint) {
  const list = updates || [];
  const redo = wantsCheckpoint && summary.due.resubmit ? list.find((u) => u.checkpoint === summary.due.checkpoint) || null : null;
  const period = redo?.period || summary.current;
  const existing = redo || list.find((u) => u.period === period) || null;
  const locked = !redo && ['pending', 'confirmed'].includes(existing?.verify_status) ? existing.verify_status : null;
  return { period, existing, redo: !!redo, locked, checkpoint: existing?.checkpoint || (wantsCheckpoint && summary.due.checkpoint) || null };
}

// ── تحديث المشارك: قيم معروفة فقط، ومراجعة الأثر تقيس كل المنافع ──
const clip = (v, n) => String(v ?? '').trim().slice(0, n);
export function cleanUpdate(plan, body, checkpoint = null) {
  const milestones = {}, benefits = {};
  for (const m of plan.milestones) {
    const x = body?.milestones?.[m.key];
    if (!x || !x.status) continue;
    if (!(x.status in M_STATUS)) throw new Error(`حالة غير معروفة للمَعلم «${m.title}»`);
    const date = clip(x.date, 20);
    if (x.status === 'done' && date && parseDate(date) == null) throw new Error(`اكتب تاريخ تحقق «${m.title}» هكذا 2026-03-15`);
    if (x.status === 'dropped' && !clip(x.note, 500)) throw new Error(`اكتب سبب إلغاء «${m.title}» ومن قرّره`);
    milestones[m.key] = { status: x.status, ...(date ? { date } : {}), ...(clip(x.note, 500) ? { note: clip(x.note, 500) } : {}) };
  }
  for (const b of plan.benefits) {
    const x = body?.benefits?.[b.key];
    const value = clip(x?.value, 60);
    if (!value) {
      if (checkpoint) throw new Error(`مراجعة الأثر تقيس كل المنافع: اكتب القيمة الحالية لـ«${b.title}»`);
      continue;
    }
    if (b.numeric && parseNumber(value) == null) throw new Error(`القيمة الحالية لـ«${b.title}» رقم، مثل خط أساسها ${b.baseline}`);
    const evidence = clip(x?.evidence, 300);
    if (evidence && !/^https:\/\/\S+$/.test(evidence)) throw new Error(`رابط دليل «${b.title}» يبدأ بـ https`);
    benefits[b.key] = { value, ...(clip(x?.note, 500) ? { note: clip(x.note, 500) } : {}), ...(evidence ? { evidence } : {}) };
  }
  const narrative = clip(body?.narrative, 2000);
  // سطر ممارسة خطة التطوير (المرحلة 5، doc-loop.js PRACTICE_AR): في نقطتي المراجعة وحدهما، واختياري
  const practice = checkpoint ? clip(body?.practice, PRACTICE_MAX) : '';
  if (checkpoint && narrative.length < 40) throw new Error('اكتب في مراجعة الأثر ما الذي تغيّر فعلًا في الجهة، وما دليله (40 حرفًا على الأقل)');
  if (!Object.keys(milestones).length && !Object.keys(benefits).length && !narrative) throw new Error('حدّث مَعلمًا أو منفعة، أو اكتب ما جرى هذا الشهر');
  return { milestones, benefits, narrative: narrative || null, blockers: clip(body?.blockers, 1000) || null, support: clip(body?.support, 1000) || null, ...(practice ? { practice } : {}) };
}

// ── محفظة: إجمالي مبادرات دفعة أو جهة ──
// حالات النجاح لتقرير الجهة: مبادرات أكّد الراعي مراجعة ختامها (اليوم 180)، الأعلى تحققًا أولًا، ثلاث على الأكثر
export const SUCCESS_CASES_MAX = 3;
export function portfolioOutcomes(rows) {
  const tracked = rows.filter((r) => r.summary);
  const by = {};
  for (const r of tracked) by[r.summary.health] = (by[r.summary.health] || 0) + 1;
  const mean = (xs) => { const v = xs.filter((x) => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  return {
    approved: tracked.length,
    reporting: tracked.filter((r) => r.summary.updates > 0).length,
    health: by,
    on_time: mean(tracked.map((r) => r.summary.milestones.on_time)),
    realization: mean(tracked.map((r) => r.summary.benefits.realization)),
    verified: tracked.reduce((a, r) => a + r.summary.checkpoints.filter((c) => c.status === 'verified').length, 0),
    cost: tracked.reduce((a, r) => a + (Number(r.cost) || 0), 0) || null,
    ...valueRollup(tracked),
  };
}
// تجميع القيمة: مجموع ما أكّده الرعاة نقدًا، ونسبته إلى تكلفة المبادرات التقديرية نفسها (لا تكلفة البرنامج)، وحالات النجاح
function valueRollup(tracked) {
  const valued = tracked.filter((r) => r.summary.value?.verified && r.summary.value.amount != null);
  const value = valued.reduce((a, r) => a + r.summary.value.amount, 0);
  const cost = valued.reduce((a, r) => a + (Number(r.cost) || 0), 0);
  const success = tracked.filter((r) => r.summary.checkpoints?.some((c) => c.key === 'd180' && c.status === 'verified'))
    .sort((a, b) => (b.summary.benefits.realization ?? -1) - (a.summary.benefits.realization ?? -1))
    .slice(0, SUCCESS_CASES_MAX)
    .map((r) => ({ title: r.title || null, realization: r.summary.benefits.realization, value: r.summary.value?.verified ? r.summary.value.amount : null }));
  return {
    value: valued.length ? value : null, value_count: valued.length, value_cost: valued.length && cost ? cost : null,
    value_ratio: valued.length && cost ? Math.round((value / cost) * 100) / 100 : null,
    success_cases: success,
  };
}
