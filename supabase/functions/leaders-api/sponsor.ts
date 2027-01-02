// ════════════════════════════════════════════════════════════════
// طلبات الرعاية: من كتب اسم جهة دون رمز، تتحقق منه الإدارة ثم يُربط ويُعفى
// ════════════════════════════════════════════════════════════════
// المشارك لا يرى قائمة الجهات ولا نتيجة البحث: يُسجَّل طلبه فقط. الإدارة ترى أقرب الجهات
// المسجلة (sponsor-match.js) ونطاق بريده، فتربط أو ترفض، ويصله بريد بالقرار.
import { bdi, mailButton, mailShell, mailText } from '../_shared/mail.ts';
import { SITES } from '../_shared/sites.js';
import { audit, CONFIG, db, Fail, must, mailLater, sendMail } from './core.ts';
import { requireWrite } from './admin.ts';
import { ownerNoticeLater } from './notify.ts';
import { localDay } from './org-sponsor.js';
import { closeSeatRequests, coveredElsewhere, type ExceptionKind, holdsSeat, needsSeat, pinSponsorFor, type PinResult, seatAlerts, seatsUsed, seatsUsedByOrg, settings, tookSeat } from './entitlements.ts';
import { inProgram, isEmail, normalizeEmail } from './logic.js';
import { suggestOrgs } from './sponsor-match.js';
import { firstName } from './hall.js';

// قبول استثنائي من الإدارة (sponsor.ts adminDecide): لهذا المشارك وحده خارج مدة العقد أو فوق مقاعده، بلا تعديل العقد.
// البندان موسومان بنوع الاستثناء وسببه ومن قرره (leaders.pin_sponsor_exception، ترحيل 20261210100000). 'missing': الدالة
// غائبة (الترحيل لم يُطبَّق)، فيقرر المستدعي: رسالة «طبّق ترحيل الاستثناء أولًا»، أو المسار المعتاد لفوق المقاعد كما كان
export async function pinSponsorException(p: { id: string }, org: { id: string; name: string; contract_cents?: number | null }, kind: ExceptionKind, reason: string, by: string): Promise<PinResult | 'missing'> {
  const s: any = await settings();
  const value = org.contract_cents ?? (s.assessment_cents + s.program_cents);
  const { data, error } = await db.rpc('pin_sponsor_exception', {
    p_participant: p.id, p_org: org.id, p_program_value: value, p_currency: s.currency || 'USD', p_note: org.name, p_kind: kind, p_reason: reason.slice(0, 300), p_by: by,
  });
  if (error) {
    // 42703: الأعمدة غائبة والدالة قائمة (ترحيل مطبق جزئيًا)، فهو غياب الترحيل كذلك
    if (['PGRST202', '42883', '42703'].includes(String((error as any).code))) return 'missing';
    console.error('pin sponsor exception', error.code, error.message);
    throw new Fail('تعذّر تثبيت إعفاء الراعي', 503, 'seat_check_unavailable');
  }
  const r = String(data) as PinResult;
  if (r === 'granted') await seatAlerts(org).catch((e) => console.error('seat alerts', e));
  return r;
}

// القبول الاستثنائي في معاملة واحدة (leaders.approve_sponsor_exception، ترحيل 20261211100000): قفل الجهة، وفحص المقاعد بقاعدة
// seatsUsed تحت القفل، وحجز الطلب إن بقي قيد المراجعة، وتثبيت البندين موسومين، أو لا شيء. 'missing': الدالة غائبة فيعود المستدعي
// إلى المسار السابق (حجز الطلب ثم pinSponsorException)
export type ApproveExceptionResult = PinResult | 'already_decided' | 'missing';
export async function approveSponsorException(requestId: string, p: { id: string }, org: { id: string; name: string; contract_cents?: number | null }, kind: ExceptionKind, reason: string, by: string, decidedAt: string): Promise<ApproveExceptionResult> {
  const s: any = await settings();
  const value = org.contract_cents ?? (s.assessment_cents + s.program_cents);
  const { data, error } = await db.rpc('approve_sponsor_exception', {
    p_request: requestId, p_participant: p.id, p_org: org.id, p_program_value: value, p_currency: s.currency || 'USD', p_note: org.name, p_kind: kind,
    p_reason: reason.slice(0, 300), p_by: by, p_decided_at: decidedAt,
  });
  if (error) {
    if (['PGRST202', '42883', '42703'].includes(String((error as any).code))) return 'missing';
    console.error('approve sponsor exception', error.code, error.message);
    throw new Fail('تعذّر تثبيت إعفاء الراعي', 503, 'seat_check_unavailable');
  }
  const r = String(data) as ApproveExceptionResult;
  if (r === 'granted') await seatAlerts(org).catch((e) => console.error('seat alerts', e));
  return r;
}

type Body = Record<string, any>;
type Admin = import('./admin.ts').Admin;
const shell = (t: string, b: string) => mailShell(t, b);

export async function mine(p: any) {
  const { data } = await db.from('sponsor_requests').select('id, typed_name, status, created_at, reason').eq('participant_id', p.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data || null;
}

// كل طلب ينبّه المالك، والإلغاء يفتح طلبًا جديدًا، فدورة طلب وإلغاء بلا حد كانت تستنزف نصيب الإشعارات (server-sec-2).
// ثلاثة طلبات في اليوم تكفي من يصحح اسم جهته. طلبات المقاعد والعقد (kind) يفتحها الخادم فلا تُحتسب
export const SPONSOR_REQUESTS_PER_DAY = 3;
export async function request(p: any, b: Body) {
  if (p.organization_id) throw new Fail('حسابك مرتبط بجهة راعية', 409);
  const typed = String(b.typed_name || '').trim().slice(0, 200);
  if (typed.length < 2) throw new Fail('اكتب اسم الجهة التي رشّحتك');
  const contact = b.contact_email ? normalizeEmail(b.contact_email) : null;
  if (contact && !isEmail(contact)) throw new Fail('بريد مسؤول الجهة غير صحيح');
  const { count } = await db.from('sponsor_requests').select('id', { count: 'exact', head: true })
    .eq('participant_id', p.id).eq('kind', 'claim').gte('created_at', new Date(Date.now() - 864e5).toISOString());
  if ((count ?? 0) >= SPONSOR_REQUESTS_PER_DAY) throw new Fail('أرسلت طلبات رعاية كثيرة اليوم، حاول غدًا', 429, 'rate');
  const { data, error } = await db.from('sponsor_requests').insert({ participant_id: p.id, typed_name: typed, contact_email: contact }).select('id').single();
  if (error) throw new Fail(error.code === '23505' ? 'لديك طلب رعاية قيد المراجعة' : 'تعذّر إرسال الطلب', error.code === '23505' ? 409 : 500);
  await audit('participant', p.id, 'sponsor.request', 'sponsor_requests', data.id, null, { typed });
  // سطر Slack «طلب رعاية جديد» ورابطه وحده: اسم المشارك واسم الجهة كما كتبه يبقيان في البريد الاحتياطي (sponsor_request)
  ownerNoticeLater('sponsor_request', {
    line: '🤝 طلب رعاية جديد', ref: `sponsor_request:${data.id}`,
    mail: { subject: `طلب رعاية: ${p.full_name} · ${typed}`, html: shell('طلب رعاية جديد',
      mailText(`${bdi(p.full_name)} (${bdi(p.email)}) يذكر أن «${bdi(typed)}» رشّحته للبرنامج.`) + mailButton(`${SITES.admin}/#/leaders/payments`, 'راجع الطلب')) },
  });
  return { success: true, request: await mine(p) };
}

export async function cancel(p: any) {
  await db.from('sponsor_requests').update({ status: 'cancelled', decided_at: new Date().toISOString(), decided_by: 'participant' }).eq('participant_id', p.id).eq('status', 'pending');
  return { success: true };
}

// ── الإدارة ──
// سبب انتظار طلب المقعد أو العقد كما يحكمه القبول (adminDecide): قبل بدء العقد، أو بعد نهايته، أو مقاعده ممتلئة. به تعرض
// الإدارة القبول الاستثنائي وسببه المطلوب. null: داخل المدة وفي العقد متسع، فالقبول معتاد
export function exceptionFor(kind: string | null | undefined, o: { seats?: number | null; contract_starts?: string | null; contract_ends?: string | null } | null | undefined, used: number, today = localDay() as string) {
  if (!o || (kind !== 'seats' && kind !== 'contract')) return null;
  if (o.contract_starts && today < o.contract_starts) return 'before';
  if (o.contract_ends && today > o.contract_ends) return 'after';
  if (o.seats != null && used >= o.seats) return 'over_seats';
  return null;
}

export async function adminList() {
  const [{ data: reqs }, { data: orgs }, used] = await Promise.all([
    db.from('sponsor_requests').select('*, participants(full_name, email, organization_name, organization_id)').order('created_at', { ascending: false }).limit(500),
    db.from('organizations').select('id, name, short_name, domains, status, seats, contract_starts, contract_ends').eq('status', 'active'),
    seatsUsedByOrg().catch((e) => { console.error('sponsor requests seats', e); return {} as Record<string, number>; }),
  ]);
  const byId = new Map((orgs || []).map((o: any) => [o.id, o]));
  return {
    success: true, orgs: (orgs || []).map((o: any) => ({ id: o.id, name: o.name })),
    requests: (reqs || []).map((r: any) => {
      const o: any = r.status === 'pending' && r.organization_id ? byId.get(r.organization_id) : null;
      const contract = o && (r.kind === 'seats' || r.kind === 'contract')
        ? { starts: o.contract_starts ?? null, ends: o.contract_ends ?? null, seats: o.seats ?? null, used: used[o.id] || 0 } : null;
      return {
        ...r, suggestions: r.status === 'pending' ? suggestOrgs(r.typed_name, orgs || [], String(r.participants?.email || '').split('@')[1] || '') : [],
        contract, exception: contract ? exceptionFor(r.kind, o, contract.used) : null,
      };
    }),
  };
}

// إغلاق الطلب مشروط ببقائه قيد المراجعة (status='pending')، فإن سبق إليه قرار آخر يُرد بلا كتابة
async function claimPending(id: string, patch: Record<string, unknown>) {
  const rows = must(await db.from('sponsor_requests').update(patch).eq('id', id).eq('status', 'pending').select('id')) as any[] | null;
  if (!rows?.length) throw new Fail('سبق إلى الطلب قرار آخر، فلم يعد قيد المراجعة', 409, 'already_decided');
}

export async function adminDecide(a: Admin, b: Body) {
  requireWrite(a);
  const r = must(await db.from('sponsor_requests').select('*, participants(id, full_name, email, organization_id, status, is_test)').eq('id', String(b.id || '')).maybeSingle()) as any;
  if (!r || r.status !== 'pending') throw new Fail('لم يعد الطلب قيد المراجعة', 409);
  const now = new Date().toISOString();
  const p = r.participants;
  if (b.approve) {
    const org = must(await db.from('organizations').select('id, name, status, seats, contract_starts, contract_ends, contract_cents').eq('id', String(b.organization_id || r.organization_id || '')).maybeSingle()) as any;
    if (!org || org.status !== 'active') throw new Fail('اختر جهة نشطة');
    if (p.organization_id && p.organization_id !== org.id) throw new Fail('المشارك مرتبط بجهة أخرى؛ غيّرها من ملفه', 409);
    // خارج البرنامج (inProgram) لا تُثبَّت رعايته: يُرد قبل أي كتابة، فلا مقعد يُضاف ولا ربط (P1-06)
    if (!inProgram(p.status)) throw new Fail('المشارك خارج البرنامج (منسحب أو موقوف)، فلا تُثبَّت رعايته. أعده إلى البرنامج من ملفه ثم اعتمد الطلب', 409, 'out_of_program');
    // القرار يُحجز بشرط أن الطلب ما زال قيد المراجعة: قراران متزامنان لا يكتبان معًا، وأي تعذّر بعده يعيده قيد المراجعة.
    // القبول الاستثنائي يحجزه في معاملة التثبيت نفسها (approveSponsorException)، وما سواه يحجزه قبل الربط
    let claimed = false;
    // نتيجة التثبيت لإدخاله دفعة جهته بعد القبول (org-move.ts)
    let pin: PinResult = 'granted';
    const claim = async () => { await claimPending(r.id, { status: 'approved', organization_id: org.id, decided_by: a.email, decided_at: now }); claimed = true; };
    try {
    const contractMsg = 'مدة العقد لا تشمل اليوم. عدّل تاريخي العقد في ملف الجهة ثم اعتمد';
    // طلب مقعد أو عقد خارج مدة العقد أو فوق مقاعده: القبول استثناء صريح لهذا المشارك وحده بسبب مكتوب، وتواريخ العقد كما هي
    // (اعتماد المالك). ومدة العقد بيوم المنصة (الرياض، localDay) كما يُدخل المالك تاريخيه ويعرضها سجل الرعاية
    const today = localDay() as string;
    const term: ExceptionKind | null = org.contract_starts && today < org.contract_starts ? 'before' : org.contract_ends && today > org.contract_ends ? 'after' : null;
    const held = r.kind === 'seats' || r.kind === 'contract';
    let exKind: ExceptionKind | null = held ? term : null;
    // D20: رعاية بانتظار الاعتماد لامتلاء المقاعد: القبول مقعد يُضاف إلى العقد بتعليل مكتوب وتدقيق
    // مقاعد العقد كما قُرئت قبل أي كتابة: بها يُرد المقعد المضاف إن لم يُستهلك
    let added = false;
    const why = String(b.reason || '').trim();
    const cap = org.seats as number | null;
    if (exKind && why.length < 5) throw new Fail('اكتب سبب القبول الاستثنائي (خمسة أحرف فأكثر)', 400, 'exception_reason');
    // طلب العقد كطلب المقعد حين يُقبل: مقاعد ممتلئة يُضاف لها مقعد بسبب مكتوب، ولو خارج المدة، فلا تتجاوز الجهة مقاعدها بلا وسم ولا تدقيق
    // ومن يشغل مقعدًا سلفًا بالتعريف الواحد (holdsSeat، كإلحاقه في دفعة الجهة) لا يحتاج مقعدًا جديدًا
    // وحساب الاختبار لا يشغل مقعدًا ولا يُمنع به (org_seat_room في القاعدة)
    const newSeat = cap != null && !p.is_test && (await needsSeat(p.id, org.id)) && !(await holdsSeat(p.id, org.id));
    const seatFull = held && newSeat && (await seatsUsed(org.id)) >= cap;
    if (r.kind === 'seats' || seatFull) {
      if (why.length < 5) throw new Fail(r.kind === 'seats' ? 'اكتب سبب إضافة المقعد إلى العقد' : 'اكتب سبب القبول الاستثنائي (خمسة أحرف فأكثر)', 400, r.kind === 'seats' ? 'seat_reason' : 'exception_reason');
      // المقعد يُضاف حين لا يتسع العقد له وحده: لا لمن له إعفاء حي منها أو حقه حي من غيرها، ولا حين تحرر مقعد يأخذه
      if (newSeat) {
        const used = await seatsUsed(org.id);
        if (used > cap) throw new Fail(`المقاعد المستهلكة (${used}) فوق مقاعد العقد (${cap})، فلا يكفيه مقعد واحد. عدّل مقاعد الجهة من ملفها ثم اعتمد`, 409, 'seats_over');
        if (used === cap) {
          const { data: bumped } = await db.from('organizations').update({ seats: org.seats + 1 }).eq('id', org.id).eq('seats', org.seats).select('seats');
          if (!bumped?.length) throw new Fail('تغيّرت مقاعد الجهة للتو، أعد المحاولة', 409, 'seats_changed');
          added = true;
          exKind ||= 'over_seats';
        }
      }
    }
    // المقعد المضاف لهذا القبول يُرد إن لم يأخذه (تعذّر عابر، أو سبق إليه تسجيل آخر): لا مقعد في العقد بلا قرار يستهلكه
    const rollback = async () => {
      if (!added) return;
      const { data: back } = await db.from('organizations').update({ seats: cap }).eq('id', org.id).eq('seats', (cap as number) + 1).select('id');
      if (!back?.length) console.error('seat rollback: seats changed meanwhile', org.id);
    };
    // الاستثناء يُثبَّت قبل الربط: ترحيل غائب لا يترك مشاركًا مربوطًا بلا إعفاء. ومن حقه حي من غيرها (دفع أو منحة) لا استثناء له
    let viaException = false;
    if (exKind && !(await coveredElsewhere(p.id, org.id))) {
      let res: ApproveExceptionResult;
      try {
        res = await approveSponsorException(r.id, p, org, exKind, why, a.email, now);
        if (res === 'missing') { await claim(); res = await pinSponsorException(p, org, exKind, why, a.email); }
        else if (tookSeat(res as PinResult)) claimed = true;
      } catch (e) { await rollback(); throw e; }
      if (res === 'already_decided') { await rollback(); throw new Fail('سبق إلى الطلب قرار آخر، فلم يعد قيد المراجعة', 409, 'already_decided'); }
      if (res === 'full') { await rollback(); throw new Fail('امتلأت مقاعد الجهة للتو، فلا مقعد لهذا القبول. راجع مقاعدها ثم اعتمد', 409, 'seat_full'); }
      if (res === 'missing' && exKind !== 'over_seats') { await rollback(); throw new Fail('طبّق ترحيل الاستثناء أولًا', 409, 'not_migrated'); }
      if (res !== 'missing') {
        if (!tookSeat(res as PinResult)) { await rollback(); throw new Fail('تعذّر تثبيت الرعاية، راجع مقاعد الجهة وحالتها', 409, 'seat_blocked'); }
        viaException = true;
      }
    }
    if (!claimed) { try { await claim(); } catch (e) { await rollback(); throw e; } }
    try {
      must(await db.from('participants').update({ organization_id: org.id, org_via: p.organization_id ? undefined : 'admin' }).eq('id', p.id));
    } catch (e) {
      // تعذّر الربط بعد تثبيت الاستثناء: يُسحب الإعفاء المثبت للتو ويُرد المقعد، فلا إعفاء حي لمشارك غير مربوط بالجهة
      if (viaException) {
        const { error: undo } = await db.from('entitlements').update({ revoked_at: new Date().toISOString(), revoked_by: 'exception-rollback' })
          .eq('participant_id', p.id).eq('organization_id', org.id).eq('source', 'sponsor').eq('exception_kind', exKind as string).is('revoked_at', null);
        if (undo) console.error('exception rollback', undo.code, undo.message);
      }
      await rollback();
      throw e;
    }
    // القبول فعل صريح: يتخطى سحبًا سابقًا أو رفضًا لهذه الجهة إلى فحص المقاعد والعقد (P1-06). ومن حقه في البندين حي من
    // غيرها (دفع أو منحة) يُربط بها ولا يأخذ مقعدًا. وفوق المقاعد بلا الترحيل: المسار المعتاد كما كان (المقعد أُضيف)
    if (!viaException && !(await pinSponsorFor(p.id))) {
      if (await coveredElsewhere(p.id, org.id)) pin = 'covered';
      else {
        await rollback();
        throw new Fail(r.kind === 'contract' ? contractMsg : 'تعذّر تثبيت الرعاية، راجع مقاعد الجهة وحالتها', 409, 'seat_blocked');
      }
    }   // الإعفاء يُثبَّت لحظة القبول
    if (added) await audit('admin', a.email, 'sponsor.seat-added', 'organizations', org.id, { seats: cap }, { seats: (cap as number) + 1, participant: p.id, reason: why.slice(0, 300) });
    // قرار صريح في سجله (ORG_DECISIONS): بعده لا يقف التثبيت الآلي عند سحب أو رفض قبله في هذه الجهة
    await audit('admin', a.email, 'sponsor.approve', 'participants', p.id, p.organization_id && p.organization_id !== org.id ? { org: p.organization_id } : null, { org: org.id, typed: r.typed_name, ...(why ? { reason: why.slice(0, 300) } : {}), ...(viaException ? { exception: exKind } : {}) });
    // طلبات مقعد أخرى معلقة له في الجهة نفسها حُسمت بهذا القبول
    await closeSeatRequests(p.id, org.id, viaException ? 'exception' : 'granted');
    } catch (e) {
      if (!claimed) throw e;
      const { error: back } = await db.from('sponsor_requests').update({ status: 'pending', organization_id: r.organization_id, decided_by: null, decided_at: null }).eq('id', r.id).eq('status', 'approved').eq('decided_at', now);
      if (back) console.error('sponsor claim undo', back.code, back.message);
      throw e;
    }
    mailLater(sendMail(p.email, `تأكدت رعايتك من ${org.name}`, shell(`أهلًا ${firstName(p.full_name)}`,
      mailText(`تأكدنا من ترشيحك للبرنامج برعاية ${bdi(org.name)}. رسوم القياس والبرنامج مغطاة من جهتك، وما دفعته من قبل لا يُطلب منك بعده شيء.`)
      + mailButton(CONFIG.appUrl, 'تابع رحلتك')), [], { category: 'essential', topic: 'sponsor-approved' }), 'sponsor mail');
    // من في المنصة العامة يدخل دفعة جهته بعد قبول رعايته، بشروط الترقية نفسها. القبول تم، فتعذّر الإلحاق لا يرده
    const { afterCohortMove, moveResult, placeAfterLink } = await import('./org-move.ts');
    const got = await placeAfterLink(p.id, a.email, pin);
    if (got.cohort_id && ['moved', 'placed'].includes(got.outcome)) await afterCohortMove(a, [p.id], got.cohort_id);
    const result = await moveResult([p.id], org.id, new Map([[p.id, pin]])).catch((e) => { console.error('move result:', e); return null; });
    return { success: true, organization: org.name, ...(result ? { result } : {}) };
  }
  const reason = b.reason ? String(b.reason).trim().slice(0, 300) : null;
  await claimPending(r.id, { status: 'rejected', decided_by: a.email, decided_at: now, reason });
  await audit('admin', a.email, 'sponsor.reject', 'participants', p.id, null, { typed: r.typed_name, reason });
  mailLater(sendMail(p.email, 'بخصوص طلب الرعاية', shell(`أهلًا ${firstName(p.full_name)}`,
    mailText(`لم نتمكن من تأكيد رعاية «${bdi(r.typed_name)}» لك${reason ? `: ${bdi(reason)}` : ''}. يمكنك متابعة البرنامج مشاركًا فرديًا، أو طلب رمز الجهة من منسقها.`)
    + mailButton(CONFIG.appUrl, 'ادخل إلى رحلتك')), [], { category: 'journey', topic: 'sponsor-declined' }), 'sponsor mail');
  return { success: true };
}
