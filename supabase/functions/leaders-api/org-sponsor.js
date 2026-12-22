// ════════════════════════════════════════════════════════════════
// سجل رعاية الجهة: المصدر الواحد لأرقام «سجّل» و«المقاعد» و«ينتظرك» في بطاقة الجهة وصفحتها وتبويب «سجل الرعاية»
// ════════════════════════════════════════════════════════════════
// منطق خالص بلا قراءة: يأخذ مشاركي الجهة كما تراهم (orgVisible في counting.ts، بلا الحساب المدموج) وإعفاءاتهم
// وطلبات رعايتهم، فيضع كل مشارك في فئة واحدة، فتجتمع الفئات إلى عدد المسجلين دائمًا:
//   inside     مقعد داخل مدة العقد (إعفاء راعٍ حي من الجهة بلا استثناء)
//   exception  مقعد بقبول استثنائي: after بعد نهاية العقد، before قبل بدئه، over_seats فوق مقاعده
//              (exception_kind، ترحيل 20261210100000). وما ثُبّت قبله بلا وسم يُحسب من تاريخ الإعفاء ومدة العقد (derived)
//   pending    له طلب رعاية معلق
//   covered    حقه في البندين حي من غير الجهة (دفع أو منحة أو جهة أخرى)
//   rejected   رُفض طلب رعايته أو سُحب إعفاؤه منها
//   other      ما سوى ذلك (غير مصنّف): يظهر باسمه فلا يختفي من المجموع
// القراءة في org-sponsor.ts، والعرض في Orgs.jsx يقرأ ما هنا وحده.

export const EXCEPTION_KINDS = ['after', 'before', 'over_seats'];
export const ITEMS = ['assessment', 'program'];
export const CATEGORIES = ['inside', 'exception', 'pending', 'covered', 'rejected', 'other'];

export const CATEGORY_AR = {
  inside: 'بمقعد داخل المدة',
  exception: 'استثناء',
  pending: 'رعاية معلّقة',
  covered: 'مغطّى بغير الجهة',
  rejected: 'مرفوضة أو مسحوبة',
  other: 'غير مصنّف',
};
export const EXCEPTION_AR = { after: 'بعد نهاية العقد', before: 'قبل بدء العقد', over_seats: 'فوق المقاعد' };

// يوم المنصة (الرياض UTC+3): تواريخ العقد يدخلها المالك بالتوقيت المحلي، فاليوم ويوم الإعفاء يُحسبان به
const RIYADH = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' });
export const localDay = (v = new Date()) => {
  if (!v) return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? (typeof v === 'string' ? v.slice(0, 10) : null) : RIYADH.format(d);
};
const day = (v) => (v ? localDay(v) : null);

/** حال العقد اليوم: in_term داخل المدة، before لم يبدأ، ended انتهى، none بلا تواريخ (مفتوح) */
export function contractState(o, today = localDay()) {
  const starts = o?.contract_starts || null, ends = o?.contract_ends || null;
  if (starts && today < starts) return { state: 'before', starts, ends };
  if (ends && today > ends) return { state: 'ended', starts, ends };
  return { state: starts || ends ? 'in_term' : 'none', starts, ends };
}

/** نوع الاستثناء لإعفاء بلا وسم (ثُبّت قبل المرحلة 1): من تاريخ إنشائه ومدة العقد. فوق المقاعد لا يُستنتج */
export function derivedKind(createdAt, o) {
  const d = day(createdAt);
  if (!d) return null;
  if (o?.contract_starts && d < o.contract_starts) return 'before';
  if (o?.contract_ends && d > o.contract_ends) return 'after';
  return null;
}

// تنبيه العقد قبل نهايته: قبل 30 يومًا ثم قبل 7. بعد النهاية لا تُمنح مقاعد تلقائيًا، فالتمديد يُحسم قبلها
export const CONTRACT_ALERT_DAYS = Object.freeze([30, 7]);
/** العقد الساري القريب من نهايته: left أيام باقية (صفر: اليوم آخر يوم)، stage حد التنبيه الذي بلغه. وإلا null */
export function contractEnding(o, today = localDay()) {
  const c = contractState(o, today);
  if (c.state !== 'in_term' || !c.ends) return null;
  const left = Math.round((Date.parse(c.ends) - Date.parse(today)) / 864e5);
  const stage = [...CONTRACT_ALERT_DAYS].reverse().find((d) => left <= d);
  return stage == null || !Number.isFinite(left) ? null : { ends: c.ends, left, stage };
}

const latest = (rows, k = 'created_at') => [...rows].sort((a, b) => String(b[k] || '').localeCompare(String(a[k] || '')))[0] || null;

/**
 * سجل رعاية جهة واحدة.
 * members: مشاركوها المرئيون { id, full_name?, created_at?, status? }
 * ents: إعفاءات هؤلاء (كل المصادر، حية ومسحوبة) { participant_id, item, source, organization_id, revoked_at, created_at, exception_kind?, exception_reason?, exception_by?, granted_by? }
 * reqs: طلبات الرعاية لهؤلاء أو بهذه الجهة { participant_id, organization_id, status, kind, decided_by, decided_at, reason, created_at }
 * cohortSeat: معرّفات من يشغل مقعدًا بإلحاقه في دفعة للجهة (org_seat_holders في القاعدة)، فيُوسم صفه المعلق بأنه يشغل مقعدًا
 * @param {{ org: any, members?: any[], ents?: any[], reqs?: any[], seatsUsed?: number | null, pendingApprovals?: number, today?: string, cohortSeat?: Set<string> | null }} p
 */
export function orgSponsorBreakdown({ org, members = [], ents = [], reqs = [], seatsUsed = null, pendingApprovals = 0, today = localDay(), cohortSeat = null }) {
  const ids = new Set(members.map((m) => m.id));
  /** @type {Map<string, any[]>} */
  const entsBy = new Map();
  for (const e of ents) if (ids.has(e.participant_id)) (entsBy.get(e.participant_id) || entsBy.set(e.participant_id, []).get(e.participant_id)).push(e);
  /** @type {Map<string, any[]>} */
  const reqsBy = new Map();
  for (const r of reqs) (reqsBy.get(r.participant_id) || reqsBy.set(r.participant_id, []).get(r.participant_id)).push(r);

  const rows = members.map((m) => {
    const mine = entsBy.get(m.id) || [];
    const live = mine.filter((e) => !e.revoked_at);
    const seat = live.filter((e) => e.source === 'sponsor' && e.organization_id === org.id);
    const myReqs = reqsBy.get(m.id) || [];
    const decided = latest(myReqs.filter((r) => r.status === 'approved' && (!r.organization_id || r.organization_id === org.id)), 'decided_at');
    const base = { id: m.id, full_name: m.full_name || '', created_at: m.created_at || null, status: m.status || null, exception_kind: null, derived: false, approved_by: null, reason: null, decided_at: null };
    if (seat.length) {
      const tagged = seat.find((e) => e.exception_kind);
      const first = latest(seat);
      let kind = tagged?.exception_kind || null, derived = false;
      if (!kind) { kind = derivedKind(first.created_at, org); derived = !!kind; }
      return { ...base, category: kind ? 'exception' : 'inside', exception_kind: kind, derived,
        approved_by: tagged?.exception_by || decided?.decided_by || first.granted_by || null,
        reason: tagged?.exception_reason || decided?.reason || null,
        decided_at: decided?.decided_at || first.created_at || null };
    }
    const pend = latest(myReqs.filter((r) => r.status === 'pending'));
    // المُلحق بدفعة الجهة ورعايته معلقة يبقى في مقعده (الإلحاق لا يعني قبول الرعاية)، ويُوسم فلا يُقرأ المقعد مقبولًا
    if (pend) return { ...base, category: 'pending', reason: pend.reason || null, decided_at: null, holds_seat: !!cohortSeat?.has(m.id) };
    if (ITEMS.every((i) => live.some((e) => e.item === i))) {
      const src = latest(live);
      return { ...base, category: 'covered', approved_by: src?.granted_by || null, decided_at: src?.created_at || null };
    }
    const rej = latest(myReqs.filter((r) => r.status === 'rejected'), 'decided_at');
    const revoked = latest(mine.filter((e) => e.revoked_at && e.source === 'sponsor' && e.organization_id === org.id), 'revoked_at');
    if (rej || revoked) {
      return { ...base, category: 'rejected', approved_by: rej?.decided_by || revoked?.revoked_by || null, reason: rej?.reason || null,
        decided_at: rej?.decided_at || revoked?.revoked_at || null };
    }
    return { ...base, category: 'other' };
  });

  const n = (c) => rows.filter((r) => r.category === c).length;
  const exN = (k) => rows.filter((r) => r.category === 'exception' && r.exception_kind === k).length;
  const ex = { after: exN('after'), before: exN('before'), over_seats: exN('over_seats') };
  // الطلبات المعلقة للجهة: أعضاؤها، ومن طلب مقعدها أو عقدها ولم يُربط بعد، مشاركون مميزون
  // members: أعضاء الجهة ذوو طلب معلق (ومنهم من له مقعد أو غطاء فلا يقعون في فئة pending)، unlinked: غير المرتبطين بها
  // ومن له إعفاء راعٍ حي من الجهة (صفه inside أو exception) فطلب المقعد أو العقد المعلق منه لهذه الجهة قديم حسمه المقعد، فلا يُعد في «ينتظرك».
  // يُستثنى ما يغلقه closeSeatRequests وحده (الجهة نفسها، seats/contract)، فيبقى غيره معدودًا كما يظهر في طلبات الدفع
  const seated = new Set(rows.filter((r) => r.category === 'inside' || r.category === 'exception').map((r) => r.id));
  const settled = (r) => r.organization_id === org.id && (r.kind === 'seats' || r.kind === 'contract') && seated.has(r.participant_id);
  const pendingIds = new Set(reqs.filter((r) => r.status === 'pending' && !settled(r) && (ids.has(r.participant_id) || r.organization_id === org.id)).map((r) => r.participant_id));
  const pendingMembers = [...pendingIds].filter((id) => ids.has(id)).length;
  const c = { ...contractState(org, today), ending: contractEnding(org, today) };
  const summary = {
    total: rows.length,
    seat_inside: n('inside'),
    seat_exception: { ...ex, total: n('exception') },
    derived: rows.filter((r) => r.derived).length,
    pending_sponsorship: n('pending'),
    pending_holding_seat: rows.filter((r) => r.category === 'pending' && r.holds_seat).length,
    covered_elsewhere: n('covered'),
    rejected_or_revoked: n('rejected'),
    other: n('other'),
    contract: { ...c, seats: org.seats ?? null, seats_used: seatsUsed },
    pending: { approvals: pendingApprovals || 0, sponsorship: pendingIds.size, members: pendingMembers, unlinked: pendingIds.size - pendingMembers },
  };
  return { summary, rows };
}

/** يجتمع المجموع من فئاته دائمًا (حارس الاختبار والعرض) */
export const breakdownAddsUp = (s) => s.seat_inside + s.seat_exception.total + s.pending_sponsorship + s.covered_elsewhere + s.rejected_or_revoked + s.other === s.total;
