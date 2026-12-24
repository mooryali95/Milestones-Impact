// ════════════════════════════════════════════════════════════════
// سجل الرحلة في ملف المشارك للإدارة (ملف الرحلة الموحد، المرحلة 3)
// ════════════════════════════════════════════════════════════════
// خالصة بلا قاعدة: تجمع ما يُقرأ من مصادره القائمة في خط زمني واحد، الأحدث أولًا، ولا تُخزّن شيئًا:
// البطاقة والوثيقة من مسيرة المبادرة نفسها (cardItems/journeyItems عبر staffJourneyItems)، وكتاب القائد من model_submissions
// وقرارات submission.review، والمراحل من مراجعات البنود والتدخّلات (المصدران اللذان يقرؤهما journey-who.js)، ومعالم
// القياس والتسكين والراعي من سجل التدقيق. الفاعل اسمه وصفته من دليل الفريق (staffDirectory)، والبريد لا يخرج أبدًا.
import { JOURNEY_LEDGER_AR as T, JOURNEY_WHO_AR, DECIDER_AR, doerKind, JOURNEY_CONTROLS_AR, JOURNEY_DUE_EXT_AR } from './labels.js';
import { ACTOR_AR } from './capstone-journey.js';
import { withHidden } from './journey-who.js';

// معالم السجل من سجل التدقيق باستعلام موجّه بمعرّف المشارك (لا من الخط الزمني العام المقصوص عند 150 صفًا)
export const LEDGER_AUDIT_ACTIONS = Object.freeze(['capstone.sponsor-endorse', 'capstone.sponsor-decline', 'placement.approve', 'placement.open', 'placement.confirm-all', 'due.extend', 'panel.judge-change']);
// تحكم الإدارة المسجّل على الطلب أو التسليم لا على المشارك (admin.ts يقرؤه بمعرّفات طلبات خبرائه وتسليماته)
export const LEDGER_ENTITY_ACTIONS = Object.freeze(['card.reassign', 'expert-request.reassign']);
export const LEDGER_DOMAINS = Object.freeze(['all', 'card', 'doc', 'book', 'stage']);
const CARD_KEY = 'initiative-charter';
const low = (e) => String(e || '').trim().toLowerCase();
const isMail = (x) => typeof x === 'string' && x.includes('@');
const time = (x) => Date.parse(x || '') || 0;

/**
 * الفاعل اسمًا وصفة بلا بريد. raw بريد أو معرّف أو «sponsor:…».
 * participantEmail: بريد المشارك نفسه (capstone_versions.created_by يحفظ البريد)، يُطابَق قبل دليل الفريق ولا يُبحث عنه فيه.
 * @param {any} raw @param {{ type?: string|null, role?: string|null, participantId?: string|null, participantEmail?: string|null, people?: Map<string, any> }} [o]
 */
export function actorOf(raw, { type = null, role = null, participantId = null, participantEmail = null, people = new Map() } = {}) {
  const r = String(raw || '');
  if (type === 'sponsor' || role === 'sponsor' || r.startsWith('sponsor:')) return { name: T.actor.sponsor, role: null };
  if (type === 'participant' || (participantId && r === String(participantId)) || (participantEmail && low(r) === low(participantEmail))) return { name: T.actor.participant, role: null };
  if (isMail(r)) {
    const p = people?.get(low(r));
    return p ? { name: p.name, role: p.role || null } : { name: JOURNEY_WHO_AR.team, role: role || null };
  }
  if (type === 'system' || r === 'system' || r === 'ai') return { name: T.actor.system, role: null };
  if (!r && !type) return null;
  return { name: JOURNEY_WHO_AR.team, role: role || null };
}

/** البُرُد التي يلزم حلّ أسمائها من مصادر السجل (تُضاف إلى whoEmails). بريد الراعي وبريد المشارك لا يُرسلان إلى دليل الفريق
 * @param {{ capItems?: any[], reviews?: any[], history?: any[], participantEmail?: string|null }} [x] @returns {string[]} */
export function ledgerEmails({ capItems = [], reviews = [], history = [], participantEmail = null } = {}) {
  const staffHist = (history || []).filter((h) => ['placement.approve', 'due.extend', 'panel.judge-change', ...LEDGER_ENTITY_ACTIONS].includes(h?.action));
  const me = low(participantEmail);
  return [...new Set([
    ...(capItems || []).map((x) => x?.by), ...(reviews || []).map((x) => x?.actor), ...staffHist.map((h) => h?.actor),
  ].filter((x) => isMail(x) && !String(x).startsWith('sponsor:')).map(low).filter((x) => !me || x !== me))];
}
// صفة من راجع نموذجًا ولم يُعرف في دليل الفريق: صفة القرار (after.as) ثم نوع الفاعل
const reviewRole = (r) => (r?.after?.as ? DECIDER_AR[doerKind(r.after.as)] : ACTOR_AR[r?.actor_type] || null);
const near = (a, b) => Math.abs(time(a) - time(b)) <= 120e3;

const ev = (domain, kind, at, text, who, extra = {}) => ({ at, domain, kind, text, who: who || null, note: extra.note || null, ...(extra.shown !== undefined ? { shown: extra.shown || null } : {}), link: extra.link || null, tags: extra.tags?.length ? extra.tags : undefined });
const CAP_LINK = 'capstone';
const BOOK_LINK = 'learning'; // تبويب «التعلم» في ملف المشارك نفسه، حيث تُراجع نماذجه

/**
 * السجل كاملًا، الأحدث أولًا. لا يحمل بريدًا ولا نص إجابات المشارك: العناوين والحالات والأسباب التي تراها الإدارة أصلًا.
 * history: صفوف LEDGER_AUDIT_ACTIONS للمشارك. returnNotes: ملاحظة الإعادة الأخيرة لكل تسليم مُعاد (feedback_ar) بمعرّفه.
 * @param {{ participantId?: string, participantEmail?: string|null, capItems?: any[], submissions?: any[], reviews?: any[], reqs?: any[], overrides?: any[], journey?: any[], assessments?: any[], history?: any[], returnNotes?: Map<string, string>, people?: Map<string, any> }} src
 */
export function journeyLedger({ participantId = null, participantEmail = null, returnNotes = new Map(), capItems = [], submissions = [], reviews = [], reqs = [], overrides = [], journey = [], assessments = [], history = [], people = new Map() } = {}) {
  // by (الفاعل الخام مصغّرًا) وkind داخليان لنطاق كل جمهور (journey-scope.js scopeLedger)، ويُحذفان قبل الخروج لأي جمهور
  const kindOf = (raw, a, o) => {
    const r = String(raw || '');
    if (!a) return null;
    if (a.name === T.actor.sponsor) return 'sponsor';
    if (a.name === T.actor.participant) return 'participant';
    if (a.name === T.actor.system) return 'system';
    return (isMail(r) && people?.get(low(r))?.kind) || (o.type === 'admin' ? 'admin' : 'team');
  };
  const who = (raw, o = {}) => {
    const a = actorOf(raw, { participantId, participantEmail, people, ...o });
    return a ? withHidden({ ...a }, { kind: kindOf(raw, a, o), by: low(raw) || null }) : a;
  };
  const out = [];
  // ملاحظة الإعادة الأخيرة: تُلحق بآخر إعادة لكل تسليم حالته الآن «مُعاد» (القرارات الأقدم لا تحفظ ملاحظتها)
  const charter = (submissions || []).find((s) => s?.learning_models?.key === CARD_KEY);
  const lastReturn = (rows) => rows.reduce((m, x) => (!m || time(x.at) > time(m.at) ? x : m), null);
  const cardReturned = lastReturn((capItems || []).filter((x) => x?.card_item && x.key === 'card_returned' && x.at));
  const sponsorApprovals = [];
  // البطاقة والوثيقة: من مسيرة المبادرة كما هي (المعلّق بلا تاريخ لا يُعدّ حدثًا)
  for (const it of capItems || []) {
    if (!it?.at || it.pending) continue;
    if (it.card_item) {
      const kind = String(it.key || '').replace(/^card_/, '');
      const note = it.reason || (it === cardReturned && charter?.id ? returnNotes?.get(String(charter.id)) : null) || null;
      out.push(ev('card', kind, it.at, T.card[kind] || it.label, kind === 'submit' ? who(participantId) : who(it.by, { role: it.role }), { note, tags: it.tags, link: CAP_LINK }));
      continue;
    }
    const kind = it.decision_item ? 'decision' : 'version';
    // تأييد الراعي يكتب اعتمادًا باسمه (approve بفاعل sponsor:…) وقيد capstone.sponsor-endorse معًا: حدث واحد هو التأييد
    if (it.decision_item && it.key === 'approve' && String(it.by || '').startsWith('sponsor:')) {
      sponsorApprovals.push(it.at);
      out.push(ev('doc', 'sponsor-endorse', it.at, T.doc['sponsor-endorse'], { name: T.actor.sponsor, role: null }, { note: it.reason, tags: it.tags, link: CAP_LINK }));
      continue;
    }
    const text = T.doc[it.key] || T.docOther(it.label || it.key);
    const actor = it.by ? who(it.by, { role: it.role || null }) : (it.key === 'submit' || it.key === 'resubmit' ? who(participantId) : null);
    out.push(ev('doc', it.key || kind, it.at, it.version_item && it.version ? `${text} (${T.version(it.version)})` : text, actor, { note: it.reason, tags: it.tags, link: CAP_LINK }));
  }
  // تأييد الراعي ورفضه: من سجل التدقيق (لا اسم للراعي، صفته وحدها)
  // فتح الرحلة وثبات المستوى مرة واحدة لكل منهما: إعادة القياس تكتب سطرًا جديدًا والرحلة مفتوحة من قبل
  const firstAt = (action) => (history || []).filter((h) => h?.action === action).map((h) => String(h.created_at)).sort()[0];
  const once = { 'placement.open': firstAt('placement.open'), 'placement.confirm-all': firstAt('placement.confirm-all') };
  for (const h of history || []) {
    const a = String(h?.action || '');
    if (a in once) { if (String(h.created_at) !== once[a]) continue; once[a] = null; }
    if (a === 'capstone.sponsor-endorse' && sponsorApprovals.some((t) => near(t, h.created_at))) continue;
    if (a === 'capstone.sponsor-endorse' || a === 'capstone.sponsor-decline') {
      out.push(ev('doc', a.slice(9), h.created_at, T.doc[a.slice(9)], { name: T.actor.sponsor, role: null }, { link: CAP_LINK }));
    } else if (a === 'placement.approve') {
      out.push(ev('milestone', 'placement', h.created_at, T.milestone.placement, who(h.actor, { type: h.actor_type })));
    } else if (a === 'placement.open' || a === 'placement.confirm-all') {
      // فتحها النظام، وثبّتها قارئ كل إطار: لا اسم هنا، والمستويات لا تُذكر
      out.push(ev('milestone', a === 'placement.open' ? 'level-open' : 'level-confirmed', h.created_at, T.milestone[a === 'placement.open' ? 'opened' : 'confirmed'], null));
    } else if (a === 'due.extend') {
      // تحكم الإدارة من تبويب الرحلة (المرحلة 6): الموعدان والسبب، بلا معرّفات
      const to = String(h.after?.due_date || '').slice(0, 10);
      const what = h.after?.kind === 'stage' && h.after?.title ? JOURNEY_DUE_EXT_AR.ledgerStage(h.after.title) : JOURNEY_CONTROLS_AR.ledger.extend(h.after?.kind);
      out.push(ev('stage', 'due-extend', h.created_at, `${what}${to ? ` إلى ${to}` : ''}`, who(h.actor, { type: h.actor_type }), { note: h.after?.reason || null }));
    } else if (a === 'panel.judge-change') {
      out.push(ev('stage', 'judge-change', h.created_at, JOURNEY_CONTROLS_AR.ledger.judge(h.after?.op), who(h.actor, { type: h.actor_type }), { note: h.after?.reason || null }));
    } else if (a === 'card.reassign') {
      out.push(ev('card', 'card-reassign', h.created_at, JOURNEY_CONTROLS_AR.ledger.cardReassign, who(h.actor, { type: h.actor_type }), { note: h.after?.reason || null }));
    } else if (a === 'expert-request.reassign') {
      out.push(ev('stage', 'advisor-change', h.created_at, JOURNEY_CONTROLS_AR.ledger.advisor, who(h.actor, { type: h.actor_type }), { note: h.after?.reason || null }));
    }
  }
  // كتاب القائد: التسليم من صف الإجابة، والقرار من submission.review. البطاقة لها مجالها فلا تتكرر هنا
  const subOf = new Map();
  for (const s of submissions || []) {
    const key = s?.learning_models?.key;
    if (!s?.id || key === CARD_KEY) continue;
    subOf.set(String(s.id), s);
    const title = s.learning_models?.title_ar || T.book.untitled;
    if (s.status && s.status !== 'draft' && s.submitted_at) out.push(ev('book', 'submitted', s.submitted_at, T.book.submitted(title), who(participantId), { link: BOOK_LINK }));
  }
  const lastBookReturn = new Map();
  for (const r of reviews || []) {
    const id = String(r?.entity_id);
    if (r?.after?.status === 'returned' && subOf.get(id)?.status === 'returned' && (!lastBookReturn.get(id) || time(r.created_at) > time(lastBookReturn.get(id).created_at))) lastBookReturn.set(id, r);
  }
  for (const r of reviews || []) {
    const s = subOf.get(String(r?.entity_id));
    const st = r?.after?.status;
    if (!s || (st !== 'reviewed' && st !== 'returned')) continue;
    const note = st === 'returned' && r === lastBookReturn.get(String(s.id)) ? returnNotes?.get(String(s.id)) || null : null;
    out.push(ev('book', st, r.created_at, T.book[st](s.learning_models?.title_ar || T.book.untitled), who(r.actor, { type: r.actor_type, role: reviewRole(r) }), { note, link: BOOK_LINK }));
  }
  // المراحل: مراجعة البنود اليدوية، والتدخّل في المرحلة بسببه
  const titleOf = new Map(), stageOf = new Map();
  for (const s of journey || []) {
    stageOf.set(s.key, s.title_ar || s.key);
    for (const it of s.items || []) titleOf.set(String(it.id), { title: it.title_ar || '', note: it.note || null });
  }
  for (const r of reqs || []) {
    if (!r?.reviewed_by || !r.reviewed_at) continue;
    // إنجاز لاحق للمراجعة لا يُنسب إلى من راجع (القاعدة نفسها في annotateJourney): حالة الصف ليست قراره
    if (r.status === 'done' && r.completed_at && String(r.reviewed_at) < String(r.completed_at)) continue;
    const st = r.status === 'done' ? 'approved' : r.status === 'returned' ? 'returned' : r.status === 'pending' ? 'missing' : null;
    if (!st) continue;
    const t = titleOf.get(String(r.requirement_id));
    out.push(ev('stage', `req_${st}`, r.reviewed_at, T.stage.req[st](t?.title || ''), who(r.reviewed_by), { note: st === 'returned' ? r.note || t?.note || null : null, ...(st === 'returned' ? { shown: r.note || null } : {}) }));
  }
  for (const o of overrides || []) {
    if (!o?.created_at) continue;
    out.push(ev('stage', `override_${o.action}`, o.created_at, T.stage.override(o.action, stageOf.get(o.stage_key) || o.stage_key || ''), who(o.by_email), { note: o.note }));
  }
  // القياس: تسليمه من صفه (المستوى المعتمد من سجل التدقيق أعلاه)
  for (const a of assessments || []) {
    if (a?.status === 'submitted' && a.submitted_at) out.push(ev('milestone', 'assessment', a.submitted_at, T.milestone.assessment, who(participantId)));
  }
  return out.filter((x) => x.at).sort((a, b) => time(b.at) - time(a.at));
}

/** ما يُعرض تحت الشريحة: «المراحل» تضم معالم القياس والتسكين @param {any[]} list @param {string} domain */
export function filterLedger(list, domain = 'all') {
  if (!domain || domain === 'all') return list || [];
  return (list || []).filter((x) => x.domain === domain || (domain === 'stage' && x.domain === 'milestone'));
}

/** «فلان (الصفة)» أو '' */
export const ledgerWho = (w) => (w?.name ? `${w.name}${w.role ? ` (${w.role})` : ''}` : '');
