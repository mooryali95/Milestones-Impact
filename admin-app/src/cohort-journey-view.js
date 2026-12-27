// ════════════════════════════════════════════════════════════════
// تبويب «الرحلة»: ما يُعرض على المحور الواحد، نقي بلا واجهة
// ════════════════════════════════════════════════════════════════
// لا حساب تاريخ ثانٍ هنا: النوافذ والنهايات واليوم من مقياس الخط نفسه (model.scale من cohortPlan)، وهذا الملف يصوغها جملًا
// ومواضع. المحور خطي: كل يوم بالعرض نفسه، ومنطق السحب (dropToEdit) يعمل على المقياس الخطي بلا تغيير (dragScale).
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { addDays, daysBetween } from '../../supabase/functions/leaders-api/milestones.js';
import { dayOnly, daysAr, riyadhDay, riyadhTime } from './dates.js';

/** «ينتهي بعد …»: اليوم وغدًا بلفظهما، وما بعدهما بعدده */
export const afterAr = (n) => (n <= 0 ? 'اليوم' : n === 1 ? 'غدًا' : `بعد ${daysAr(n)}`);
// حرف الباء يلتصق بالكلمة ويُفصل عن الرقم بمدة
const byAr = (n) => (/^\d/.test(daysAr(n)) ? `بـ${daysAr(n)}` : `ب${daysAr(n)}`);
const stageAr = (t) => (/^(المرحلة|مرحلة|السبرنت|سبرنت|المحطة|محطة|الأسبوع)/.test(t) ? `«${t}»` : `مرحلة ${t}`);

/** مقياس السحب على المحور الخطي: خانة بين كل حدّين متتاليين، فموضع اليوم عليها هو موضعه المرسوم نفسه (timelineAxis)
 * @param {any} model نموذج cohortTimeline بمقياسه */
export function dragScale(model) {
  const sc = model?.scale;
  if (!sc || model.empty) return null;
  const wins = Object.values(sc.windows || {});
  const total = Math.max(1, sc.end, sc.dated && sc.ends_on ? sc.journey_end : 0, ...wins.map((w) => w[1]));
  const cuts = [...new Set([0, total, ...wins.flat()])].filter((d) => d >= 0 && d <= total).sort((a, b) => a - b);
  const slots = cuts.slice(1).map((to, i) => ({ key: `d${cuts[i]}`, from: cuts[i], to, days: to - cuts[i], at: (cuts[i] / total) * 100, width: ((to - cuts[i]) / total) * 100 }));
  return { slots, spans: { ...sc.windows }, journey_end: sc.journey_end, phase_ends: sc.phase_ends, total };
}

/** نافذة المرحلة كما تُقرأ في سطرها: «10 إلى 13 نوفمبر»، أو أسابيعها النسبية إن كانت الدفعة بلا تواريخ */
export function windowAr(model, key) {
  const sc = model?.scale;
  const w = sc?.windows?.[key];
  if (!w) return '';
  const [f, e] = w;
  if (!sc.dated) {
    if (e <= f) return '';
    const a = Math.floor(f / 7) + 1, b = Math.ceil(e / 7);
    return a >= b ? `الأسبوع ${a}` : `الأسابيع ${a} إلى ${b}`;
  }
  const from = addDays(sc.start, f), to = addDays(sc.start, Math.max(f, e - 1));
  if (from === to) return dayOnly(from);
  const a = dayOnly(from), b = dayOnly(to);
  return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))} إلى ${b}` : `${a} إلى ${b}`;
}

/**
 * أين تُكتب مدة الشريط: بعده، أو قبله، أو تحته حين لا يسعها جانب أو كان فيه يوم ورشة خارج مرحلته فتغطيه.
 * العرض مقدّر على أضيق هاتف (346px). وover: تقع على علامة اليوم، فينزلها الهاتف تحت الشريط
 */
export function labelPlace(row, label = '', today = null) {
  // علامات التشكيل لا تأخذ عرضًا
  const need = (String(label).replace(/[\u064B-\u0652]/g, '').length * 7 + 14) / 3.46;
  const end = row.at + row.width;
  const free = (from, to) => from >= 0 && to <= 100 && !(row.dots || []).some((d) => d.at >= from && d.at <= to && (d.at < row.at || d.at > end));
  const side = free(end, end + need) ? 'after' : free(row.at - need, row.at) ? 'before' : 'in';
  const from = side === 'after' ? end : row.at - need;
  return { side, over: side !== 'in' && today != null && today >= from && today <= from + need };
}

/** أسماء الأشهر أو الأسابيع فوق المحور، بلا تزاحم بينها ولا مع كلمة «اليوم»
 * @param {any} axis نموذج timelineAxis */
export function axisTicks(axis) {
  if (!axis) return { ticks: [], flip: false };
  let list;
  if (axis.months.length) list = axis.months.map((m) => ({ at: m.at, label: m.label.replace(/\s*\d{4}$/, ''), room: m.width }));
  else {
    const step = Math.max(1, Math.ceil(axis.weeks.length / 8));
    list = axis.weeks.filter((w) => (w.n - 1) % step === 0).map((w) => ({ at: w.at, label: w.label, room: w.width * step }));
  }
  const t = axis.today?.at;
  // «اليوم» قبل خطه، وينتقل إلى ما بعده حين يقع قبله اسم شهر
  const near = (a, b) => list.some((x) => x.at > a && x.at < b);
  const flip = t != null && (t < 7 || (near(t - 15, t + 0.01) && !near(t, t + 9)));
  return { flip, ticks: list.map((x) => ({ at: x.at, label: x.room < 8 || (t != null && (flip ? x.at <= t && x.at > t - 2 : x.at <= t && x.at > t - 14)) ? '' : x.label })) };
}

const winsOf = (model) => [...(model?.stages || []), ...(model?.tracks || [])].map((s) => ({ s, w: model.scale?.windows?.[s.key] })).filter((x) => x.w);

/** جملة الصدر من حال الدفعة، وسطر تحتها. stage: المرحلة التي تتحدث عنها الجملة
 * impact: متابعة الأثر بعد نهاية الدفعة مقصودة (impactTail)، فلا يُقال إنها تجاوزتها
 * @param {any} model @param {any} cohort @param {{ impact?: boolean }} [o] @returns {{ kind: string, line: string, small: string, stage?: string }} */
export function journeyLead(model, cohort, { impact = false } = {}) {
  if (!model || model.empty) return { kind: 'empty', line: 'لا مراحل في رحلة هذه الدفعة بعد', small: 'تُضاف المراحل من برنامجها، ثم تظهر هنا بمددها.' };
  const total = model.total_label && model.total_label !== '—' ? model.total_label : '';
  if (cohort?.is_default) return { kind: 'open', line: 'المدد تبدأ من يوم دخول كل مشارك', small: `دفعة مفتوحة بلا تواريخ${total ? `، ومدة الرحلة ${total}` : ''}` };
  const sc = model.scale;
  if (!model.dated || !sc) return { kind: 'undated', line: 'الدفعة بلا تاريخ بداية', small: `المدد تظهر بالأسابيع إلى أن يُحدد${total ? `، ومدة الرحلة ${total}` : ''}` };
  const t = sc.today;
  const last = Math.max(0, sc.end - 1);
  const start_ar = dayOnly(addDays(sc.start, 0)), end_ar = dayOnly(addDays(sc.start, last));
  const over = sc.ends_on && !impact ? sc.end - sc.journey_end : 0;
  const tail = over > 0 ? `، بعد نهاية الدفعة ${byAr(over)}` : '';
  if (t < 0) return { kind: 'before', line: `تبدأ الدفعة ${afterAr(-t)}`, small: `من ${start_ar} إلى ${end_ar}${tail}${total ? `، ومدتها ${total}` : ''}` };
  if (t > last) return { kind: 'ended', line: `انتهت الرحلة ${end_ar}`, small: `بدأت ${start_ar}${total ? `، واستمرت ${total}` : ''}${tail}` };
  const week = `الأسبوع ${Math.floor(t / 7) + 1} من ${Math.ceil(sc.end / 7)}`;
  const all = winsOf(model).filter((x) => x.s.lane_kind !== 'track');
  const now = all.filter((x) => x.w[0] <= t && t < Math.max(x.w[1], x.w[0] + 1));
  const lead = (now.some((x) => !x.s.optional) ? now.filter((x) => !x.s.optional) : now).sort((a, b) => a.w[1] - b.w[1])[0];
  if (!lead) {
    const next = all.filter((x) => x.w[0] > t).sort((a, b) => a.w[0] - b.w[0])[0];
    return { kind: 'between', stage: next?.s.key, line: next ? `تبدأ ${stageAr(next.s.title)} ${afterAr(next.w[0] - t)}` : `تنتهي الرحلة ${afterAr(last - t)}`, small: `${week}، وتنتهي الرحلة ${end_ar}${tail}` };
  }
  const others = now.filter((x) => x !== lead);
  const with_ar = !others.length ? '' : others.length === 1 ? `، ومعها الآن «${others[0].s.title}»` : `، ومعها الآن ${countAr(others.length, 'مرحلة', 'مرحلتان', 'مراحل', 'مرحلة')}`;
  return { kind: 'now', stage: lead.s.key, line: `تنتهي ${stageAr(lead.s.title)} ${afterAr(Math.max(lead.w[1] - 1, lead.w[0]) - t)}`, small: `${week}${with_ar}، وتنتهي الرحلة ${end_ar}${tail}` };
}

const editsAr = (n) => `${countAr(n, 'تعديل واحد', 'تعديلان', 'تعديلات', 'تعديلًا')} غير ${n === 1 ? 'محفوظ' : n === 2 ? 'محفوظين' : 'محفوظة'}`;
/** جملة وضع التعديل: ماذا يحدث لنهاية الرحلة بما في المسودة
 * @param {{ draft: any, model: any, saved: any }} o model: الخط من المسودة، وsaved: الخط من المحفوظ */
export function editLead({ draft, model, saved }) {
  if (draft?.errors?.length) return { line: 'الخطة لا تُحفظ بهذا التعديل', small: draft.errors[0].msg, bad: true };
  if (!draft?.edits) return { line: 'عدّل مدة أي مرحلة', small: 'لا تعديل بعد. التعديل لهذه الدفعة وحدها، ولا يُحفظ شيء قبل المراجعة.' };
  const a = saved?.scale, b = model?.scale;
  const count = `${editsAr(draft.edits)}${draft.ends ? `، ونهاية الدفعة تصير ${dayOnly(draft.ends.after)}` : ''}.`;
  if (!a || !b) return { line: 'التعديل في المسودة', small: count };
  if (!b.dated) {
    const d = b.end - a.end;
    return { line: d ? `${d > 0 ? 'تطول' : 'تقصر'} الرحلة ${daysAr(Math.abs(d))}` : 'مدة الرحلة لا تتغير', small: count };
  }
  const endA = addDays(a.start, Math.max(0, a.end - 1)), endB = addDays(b.start, Math.max(0, b.end - 1));
  const d = daysBetween(endA, endB);
  const over = b.ends_on ? b.end - b.journey_end : 0;
  return { line: d ? `${d > 0 ? 'تتأخر' : 'تتقدم'} نهاية الرحلة ${daysAr(Math.abs(d))}` : 'نهاية الرحلة لا تتغير',
    small: `تنتهي ${dayOnly(endB)}${over > 0 ? `، بعد نهاية الدفعة ${byAr(over)}` : ''}. ${count}` };
}

/** ما يُفتح أول مرة: الجارية التي فيها أيام حضور، وإلا الجارية، وإلا أول قادمة فيها أيام قبل أن تبدأ الدفعة
 * @param {any} lanes نموذج journeyLanes @param {(k: string) => boolean} hasDays */
export function openDefault(lanes, hasDays) {
  const all = [...(lanes?.phases || []).flatMap((p) => p.groups.flatMap((g) => g.stages)), ...(lanes?.tracks || [])].filter((s) => !s.off);
  const now = all.filter((s) => s.status === 'active');
  const s = now.find((x) => hasDays(x.key)) || now[0] || (all.some((x) => x.status === 'done') ? all.find((x) => x.status === 'upcoming' && hasDays(x.key)) : all.find((x) => hasDays(x.key)));
  return s ? [s.key] : [];
}

/** معالم الرحلة كلها في قائمة واحدة بترتيب مواعيدها: معالم المراحل والمسارات والخدمات والدفعة */
export function journeyMilestones(lanes) {
  const out = [...(lanes?.phases || []).flatMap((p) => p.groups.flatMap((g) => g.stages)), ...(lanes?.tracks || []), ...(lanes?.services || [])]
    .flatMap((s) => (s.milestones || []).map((m) => ({ ...m, stage: s.key, stage_title: s.title })));
  const seen = new Set();
  return [...out, ...(lanes?.cohort_milestones || [])].filter((m) => !seen.has(m.id) && seen.add(m.id))
    .sort((a, b) => (a.due ? 0 : 1) - (b.due ? 0 : 1) || String(a.due || '').localeCompare(String(b.due || '')));
}

/** بم يرتبط موعد المعلم: مرحلته أو الدفعة، ومصدره إن لم يكن محسوبًا من المدد. ما يقوله اسم المعلم لا يُكرر */
export function milestoneFrom(m) {
  const from = String(m.anchor_ar || '').replace(/^(نهاية|بداية) مرحلة/, m.stage_title ? `$1 ${m.stage_title}` : '$&');
  const src = m.source && !['window', 'cohort', 'date'].includes(m.source) ? m.source_ar : '';
  return [from === m.title ? '' : from, src].filter(Boolean).join('، ');
}

/** أيام الورش الخارجة عن مرحلتها: سطر لكل نشاط في مرحلته بأيامه كلها، فلا تتكرر الجملة لكل يوم
 * @param {any[]} list ناتج outsideSessions */
export function outsideLines(list) {
  const by = new Map();
  for (const x of list) { const k = `${x.stage}|${x.activity}`; by.set(k, [...(by.get(k) || []), x]); }
  return [...by.entries()].map(([key, xs]) => {
    const x = xs[0];
    const days = [...new Set(xs.map((d) => String(d.date).slice(0, 10)))].sort();
    if (days.length < 2) return { key, stage: x.stage, text: x.text };
    const months = new Map();
    for (const d of days) { const [n, ...m] = dayOnly(d).split(' '); const t = m.join(' '); months.set(t, [...(months.get(t) || []), n]); }
    const when = [...months].map(([m, ns]) => `${ns.join(' و')} ${m}`).join(' و');
    return { key, stage: x.stage, text: `«${x.activity}» في ${when}، خارج نافذة «${x.stage_title}»${x.window_ar ? ` (${x.window_ar})` : ''}` };
  });
}

/** مكان اليوم كما يعني المدير: الرابط الناقص يُقال هنا، لا «يصلك الرابط» التي يقرؤها المشارك */
export const dayPlace = (row) => (row.mode === 'online' ? `عن بعد${row.raw.join_url ? '' : '، بلا رابط بعد'}` : row.place_ar);

/** تاريخ اليوم في سطره: الرقم واسم الشهر، و«اليوم» بوقته، وما لم يُحدد يُقال */
export function dayParts(row, today = riyadhDay(new Date())) {
  if (row.undated) return { big: '', small: 'بلا موعد', today: false };
  const d = riyadhDay(row.raw.starts_at);
  if (d === today) return { big: 'اليوم', small: riyadhTime(row.raw.starts_at), today: true };
  const [n, ...rest] = dayOnly(d).split(' ');
  return { big: n, small: rest.join(' '), today: false };
}

/** أفعال يوم الورشة: ما ينتظر فعلًا الآن ظاهر في سطره، وبقيتها في قائمته. gold: ينتظر المدير
 * @param {any} row صف workshopDays @param {{ canWrite?: boolean, today?: string }} [o] */
export function dayActions(row, { canWrite = false, today = riyadhDay(new Date()) } = {}) {
  const all = [];
  if (row.qr && row.active) all.push({ key: 'qr', label: 'رمز الحضور', aria: 'اعرض رمز الحضور' });
  if (row.expected != null) all.push({ key: 'attendance', label: 'قائمة الحضور', aria: 'قائمة الحضور' });
  if (canWrite && row.can_invite) all.push({ key: 'invite', label: row.invited ? 'أُرسلت الدعوة' : 'أرسل الدعوة', aria: row.invited ? 'أُرسلت الدعوة' : 'أرسل الدعوة', title: 'بريد بالموعد والمكان وملف تقويم لأعضاء الدفعة. التذكير قبل يوم وقبل ساعة يُرسل آليًا.' });
  if (canWrite) all.push({ key: 'edit', label: 'حرّر', aria: 'حرّر' });
  if (canWrite) all.push(row.active ? { key: 'cancel', label: 'ألغِ اليوم', aria: 'ألغِ اليوم', danger: true } : { key: 'restore', label: 'أعده', aria: 'أعده' });
  const has = (k) => all.some((x) => x.key === k);
  const isToday = !row.undated && riyadhDay(row.raw.starts_at) === today;
  const main = !row.active && has('restore') ? 'restore' : row.undated && has('edit') ? 'edit'
    : isToday && !row.held && has('qr') ? 'qr' : !row.started && !row.invited && has('invite') ? 'invite'
      : has('attendance') ? 'attendance' : has('qr') ? 'qr' : has('edit') ? 'edit' : '';
  const m = all.find((x) => x.key === main) || null;
  return { main: m ? { ...m, gold: ['restore', 'edit', 'invite'].includes(main) || (main === 'qr' && isToday) } : null, rest: all.filter((x) => x.key !== main) };
}

/** عدد الواقفين في المرحلة ومتأخريها، كما يُقرأ في اسم زر العدد */
export const hereAria = (title, p) => `المشاركون في ${stageAr(title)} الآن: ${p.here}${p.late > 0 ? `، منهم ${countAr(p.late, 'متأخر واحد', 'متأخران', 'متأخرين', 'متأخرًا')}` : ''}. اعرضهم`;
export const lateAr = (n) => countAr(n, 'متأخر واحد', 'متأخران', 'متأخرين', 'متأخرًا');
