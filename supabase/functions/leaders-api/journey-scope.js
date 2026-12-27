// ════════════════════════════════════════════════════════════════
// نطاق ملف الرحلة لكل جمهور (ملف الرحلة الموحد، المرحلة 5)
// ════════════════════════════════════════════════════════════════
// خالصة بلا قاعدة: المصدر الواحد لما يخرج من سجل الرحلة (journey-ledger.js) ومن «من اعتمد ومتى» (journey-who.js annotateJourney)
// للإدارة والخبير ومنسق الجهة. الحقول بقائمة صريحة لكل جمهور فلا يتسرب حقل جديد، والفاعل الخام (by) لا يخرج لأحد، والإدارة نفسها.
// الخبير: اسمه هو إن كان الفاعل، ولغيره الصفة وحدها؛ وأبواب السجل بنطاقه (المستشار كلها، والمسند المراحل والمعالم وما راجعه هو،
// والبطاقة والوثيقة لمن يرى المبادرة بفريق الدفعة). ملاحظات الإعادة التي يراها المشارك أصلًا تبقى، وأسباب التدخّل اليدوي لا تخرج.
// المنسق: المراحل والمعالم، والمبادرة بإذن «كل الحالات» ومفتاح الرؤية، والصفة وحدها بلا ملاحظة ولا رابط ولا وسم.
import { JOURNEY_LEDGER_AR as T, JOURNEY_SCOPE_AR as S } from './labels.js';

const low = (e) => String(e || '').trim().toLowerCase();
const NAMED = new Set([T.actor.participant, T.actor.sponsor, T.actor.system]);
// ملاحظات الإعادة التي يراها المشارك نفسه (إعادة بند، ونموذج، وبطاقة، ووثيقة)
const RETURN_KINDS = new Set(['req_returned', 'returned', 'return']);
const INITIATIVE = new Set(['card', 'doc', 'book']);

/** الصفة بلا اسم: المشارك والراعي والنظام بأسمائهم العامة، والإدارة «الإدارة»، والخبير صفته، وغيرهم «فريق البرنامج» */
export function roleWord(w) {
  if (!w) return null;
  if (w.kind === 'participant' || w.kind === 'sponsor' || w.kind === 'system' || (!w.kind && NAMED.has(w.name))) return { name: w.name, role: null };
  if (w.kind === 'admin') return { name: S.admin, role: null };
  if (w.kind === 'expert') return { name: S.expert(w.role), role: null };
  return { name: S.team, role: null };
}
const plain = (w) => (w ? { name: w.name, role: w.role || null } : null);
/** الفاعل كما يراه الجمهور */
function whoFor(w, audience, me) {
  if (!w) return null;
  if (audience === 'admin') return plain(w);
  if (audience === 'expert' && me && w.by && low(w.by) === me) return plain(w);
  return roleWord(w);
}

/**
 * @param {any[]} list ناتج journeyLedger
 * @param {'admin'|'expert'|'coord'} audience
 * @param {{ viewerEmail?: string|null, advisor?: boolean, docSees?: boolean, levels?: boolean, work?: boolean, perms?: any, vis?: any, docApprovedNow?: boolean }} [ctx]
 */
export function scopeLedger(list, audience, ctx = {}) {
  const me = low(ctx.viewerEmail);
  const out = [];
  for (const e of list || []) {
    if (!e) continue;
    if (audience === 'admin') {
      out.push({ at: e.at, domain: e.domain, kind: e.kind, text: e.text, who: plain(e.who), note: e.note || null, link: e.link || null, tags: e.tags });
      continue;
    }
    if (audience === 'expert') {
      const mine = !!me && low(e.who?.by) === me;
      if ((e.domain === 'card' || e.domain === 'doc') && (ctx.blind || !(ctx.docSees || ctx.advisor))) continue;
      // مفاتيح رؤية الدفعة نفسها التي تحجب بقية الملف عن المسند: المستويات (asg_levels) والنماذج (asg_models). لم تُمرَّر: مفتوحة كما كانت
      if (e.domain === 'book' && (ctx.work === false || (!ctx.advisor && !mine))) continue;
      if (e.domain === 'milestone' && ctx.levels === false) continue;
      // ملاحظة إعادة البند كما رآها المشارك (shown) لا الوسم الآلي للبند، وسبب التدخّل اليدوي لا يخرج
      const raw = 'shown' in e ? e.shown : e.note;
      const note = RETURN_KINDS.has(e.kind) || (mine && !String(e.kind).startsWith('override_')) ? raw || null : null;
      // بلا رابط: ملف الخبير بلا تبويبات ينقل إليها، والأفعال في مواضعها
      out.push({ at: e.at, domain: e.domain, kind: e.kind, text: e.text, who: whoFor(e.who, 'expert', me), note, tags: e.tags });
      continue;
    }
    if (audience === 'coord') {
      if (INITIATIVE.has(e.domain)) {
        const visOk = ctx.vis?.coord_initiatives !== false;
        const all = !!(ctx.perms?.list && ctx.perms?.initiatives) && visOk;
        // بلا إذن «كل الحالات»: الوثيقة المعتمدة وحدها، كقاعدة محفظة المبادرات (المعتمدة وحدها)
        // والاعتماد يظهر ما دامت الوثيقة معتمدة الآن (docApprovedNow)، فلا يُعرف اعتماد سابق أُعيد أو استُبدل
        if (!all && !(visOk && ctx.docApprovedNow === true && e.domain === 'doc' && e.kind === 'approve')) continue;
      }
      out.push({ at: e.at, domain: e.domain, kind: e.kind, text: e.text, who: roleWord(e.who) });
    }
  }
  return out;
}

/** «من اعتمد ومتى» على المراحل والبنود بنطاق الجمهور. المنسق لا يصله شيء منه (participantJourneyView قائمة صريحة) */
export function scopeJourney(journey, audience, ctx = {}) {
  if (!Array.isArray(journey)) return journey;
  const me = low(ctx.viewerEmail);
  // keepNote: سبب التدخّل للإدارة وحدها
  const strip = (r, keepNote) => {
    const w = whoFor(r, audience, me);
    const { kind: _k, by: _b, note, ...rest } = r;
    return { ...rest, name: w?.name || null, role: w?.role || null, ...(note !== undefined ? { note: keepNote ? note : null } : {}) };
  };
  return journey.map((s) => {
    const items = (s.items || []).map((it) => (it?.reviewed ? { ...it, reviewed: audience === 'coord' ? undefined : strip(it.reviewed, false) } : it));
    const o = s.override_by;
    const next = { ...s, items };
    if (o) {
      if (audience === 'coord') delete next.override_by;
      else next.override_by = strip(o, audience === 'admin');
    }
    // سبب تجاوز البند الآلي (it.note) يُعرض في سطر «من وكيف»: للإدارة وحدها
    if (audience !== 'admin') next.items = next.items.map((it) => (it?.reviewed && it.auto ? { ...it, note: null } : it));
    return next;
  });
}

/** رحلة بلا إجابات استبانات الرأي: حالتها تبقى، وما كتبه صاحبها لا يخرج باسمه إلى من يراجعه أو يتابعه @param {any[]} journey */
export const withoutAnswers = (journey) => (journey || []).map((s) => ({
  ...s, items: (s.items || []).map((i) => (i?.kind === 'survey' && i.answers ? { ...i, answers: undefined } : i)),
}));
/** صفوف المتطلبات نفسها بلا إجابات الاستبانات (stage_requirements.kind)، وما سواها كوصف الملف المرفوع يبقى @param {any[]} rows */
export const rowsWithoutAnswers = (rows) => (rows || []).map((r) => (r?.stage_requirements?.kind === 'survey' && r.answers ? { ...r, answers: null } : r));
