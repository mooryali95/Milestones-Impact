// رأس «صندوقك» وجملته و«أنجزت ✓»، وعروض البوابة في شريط واحد، وقائمة الحساب، ونقل المتابعة إلى «مشاركوك»، وتصميم الهاتف.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INBOX_KINDS } from '../../supabase/functions/leaders-api/inbox.js';
import { XP_ACCOUNT_AR, XP_QUEUE_AR, XP_TODAY_AR, XP_VIEW_AR } from '../../supabase/functions/leaders-api/labels.js';
import { hallActive, repliesAnchor, reviewTally, sessionLive, sessionsActionable, todayLine } from './xp-today.js';
import { XP_VIEWS } from './xp-route.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const src = read('./screens/ExpertPortal.jsx');
const css = read('./styles.css');
const NOW = Date.parse('2026-12-09T09:00:00Z');
const ago = (days) => new Date(NOW - days * 864e5).toISOString();
const SLA = INBOX_KINDS.model_gate.sla;
const card = (id, pid, days) => ({ id, participant_id: pid, status: 'submitted', submitted_at: ago(days), participants: { full_name: `م ${pid}` }, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [] } });
const note = (id, pid, days) => ({ id, participant_id: pid, status: 'submitted', submitted_at: ago(days), participants: { full_name: `م ${pid}` }, learning_models: { key: 'reflection', title_ar: 'تأمل', fields: [] } });

describe('عدّ «يومك» من حمولة «راجع» نفسها', () => {
  it('القرارات والمتأخر وعمر أقدمه وللقراءة، والمهلة من INBOX_KINDS', () => {
    const d = { success: true, advisor: true, items: [card('a', 'p1', SLA + 3), card('b', 'p2', SLA + 1), card('c', 'p3', 0), note('n1', 'p4', 2), note('n2', 'p4', 1)], capstones: [] };
    expect(reviewTally(d, {}, NOW)).toEqual({ decisions: 3, late: 2, oldest: SLA + 3, reading: 2 });
  });
  it('لم تصل أو تعذّرت: null، وبلا قسم: أصفار، والفريق وحده قراراته بلا قراءة', () => {
    expect(reviewTally(undefined)).toBeNull();
    expect(reviewTally({ success: false, code: 'network' })).toBeNull();
    expect(reviewTally({ success: true, advisor: false })).toEqual({ decisions: 0, late: 0, oldest: null, reading: 0 });
    const team = { success: true, advisor: false, to_read: 1, to_decide: 2, team_items: [{ can_decide: true }, { can_decide: true }, { can_decide: false }], team_finals: [{ participant_id: 'f', submitted_at: ago(1) }] };
    expect(reviewTally(team, {}, NOW)).toMatchObject({ decisions: 3, reading: 0 });
    expect(reviewTally(team, { finals: false }, NOW)).toMatchObject({ decisions: 2 });
  });
});

describe('جملة اليوم و«أنجزت ✓»', () => {
  it('المتأخر أولًا بعدده وعمر أقدمه، ثم ما ينتظر، ثم ما لا يستعجل', () => {
    expect(todayLine({ decisions: 5, late: 3, oldest: 6 }).text).toBe('3 قرارات تجاوزت مهلتها، أقدمها منذ 6 أيام.');
    expect(todayLine({ decisions: 1, late: 1, oldest: 2 }).text).toBe('قرار واحد تجاوز مهلته، ينتظرك منذ يومين.');
    expect(todayLine({ decisions: 2, late: 2, oldest: 12 }).text).toBe('قراران تجاوزا مهلتهما، أقدمهما منذ 12 يومًا.');
    expect(todayLine({ decisions: 3, late: 2, oldest: 4 }).text).toBe('قراران تجاوزا مهلتهما، أقدمهما منذ 4 أيام.');
    expect(todayLine({ decisions: 4 }).text).toBe('4 قرارات تنتظرك، ولا شيء متأخر عن مهلته.');
    expect(todayLine({ decisions: 0, reading: 3 }).text).toBe(XP_TODAY_AR.lightLine);
    expect(todayLine({ decisions: 0, replies: 1 }).text).toBe(XP_TODAY_AR.lightLine);
    // جلسة تنتظر تأكيد حضورها أو قائمة مقيّمين: لم يكتمل يومه ولو خلا صندوقه
    expect(todayLine({ decisions: 0, aside: 1 })).toMatchObject({ text: XP_TODAY_AR.asideLine, done: false });
    expect(todayLine({ decisions: null }).text).toBe(XP_TODAY_AR.unknown);
  });
  it('لا شيء: «أنجزت ما عليك اليوم ✓» بنبرتها', () => {
    expect(todayLine({ decisions: 0, reading: 0, replies: 0 })).toEqual({ text: XP_QUEUE_AR.allDone, done: true, tone: 'ok' });
    expect(src).toContain("${line.done ? ' is-done' : ''}");
    expect(css).toContain('.xpp-today-line.is-done');
  });
  it('لا رقم أيام حرفي في الجملة: العمر من waitAgeAr والمهلة من الطابور', () => {
    const f = read('./xp-today.js');
    expect(f).not.toMatch(/\b(3|7|14)\s*\)/);
    expect(f).toContain('waitAgeAr(oldest)');
  });
});

describe('الهاتف: الجملة تحت العدد لما يغيّر العمل وحده (brief)', () => {
  it('لا «ولا شيء متأخر» ولا جملة قراءة، ويبقى المتأخر والتعذّر وما هو خارج العدد', () => {
    expect(todayLine({ decisions: 4, brief: true })).toMatchObject({ text: '', done: false });
    expect(todayLine({ decisions: 0, reading: 3, brief: true })).toMatchObject({ text: '', done: false });
    expect(todayLine({ decisions: 5, late: 3, oldest: 6, brief: true })).toEqual(todayLine({ decisions: 5, late: 3, oldest: 6 }));
    expect(todayLine({ decisions: 0, aside: 1, brief: true }).text).toBe(XP_TODAY_AR.asideLine);
    expect(todayLine({ decisions: 2, failed: true, brief: true })).toEqual(todayLine({ decisions: 2, failed: true }));
    expect(todayLine({ decisions: null, brief: true }).text).toBe(XP_TODAY_AR.unknown);
  });
  it('اكتمل: العنوان قالها، والجملة ما يأتي بعدها', () => {
    expect(todayLine({ decisions: 0, brief: true })).toMatchObject({ text: XP_QUEUE_AR.allDoneHint, done: true });
  });
});

describe('الرأس: جملة واحدة وزر، وشريط العروض وحده لاصق', () => {
  it('لا مربعات: العدد في التبويب والشريحة، وتعريف الرقمين مطوي', () => {
    expect(Object.keys(XP_TODAY_AR.tiles)).toEqual(['inbox', 'reading']);
    expect(src).not.toMatch(/xpp-tile|TodayTiles/);
    expect(src).toContain('data-testid="xp-open-first" onClick={openFirst}>{XP_STAGE_AR.start}</button>');
    expect(src).toContain('line.done && fresh ? XP_TODAY_AR.newLine : line.text');
  });
  it('repliesAnchor باقٍ للتوافق: أول قسم فيه رد بترتيب الصفحة', () => {
    expect(repliesAnchor({ offers: 1, peers: 2 })).toBe('xp-offers');
    expect(repliesAnchor({ peers: 2, rate: 1 })).toBe('xp-peer');
    expect(repliesAnchor({ rate: 1 })).toBe('xp-rate');
    expect(repliesAnchor({})).toBeNull();
    expect(src).toContain("{ id: 'xp-offers', title: XP_INBOX_AR.offerSoonTitle, urgent: true }");
    for (const id of ['id="xp-peer"', 'id="xp-rate"', 'id="xp-sessions"', 'id="xp-groups"', 'id="xp-reading"']) expect(src, id).toContain(id);
  });
  it('القفز يفتح المقطع المطوي ثم يمرّر وينقل التركيز', () => {
    expect(src).toMatch(/if \(p\.tagName === 'DETAILS' && !p\.open\) p\.open = true;/);
    expect(src).toContain("el.focus?.({ preventScroll: true })");
  });
  it('الشريط لاصق تحت الترويسة، وعلى الهاتف وحده لاصق، والمراسي تقف تحته', () => {
    expect(css).toMatch(/:is\(\.xpp, \.op\) > \.xs-tabs \{ position: sticky; top: var\(--xq-top, 0px\);/);
    expect(css).toContain(':root:has(:is(.xpp, .op) > .xs-tabs) .topbar, :root:has(.page.xd) .topbar { position: static; }');
    expect(css).toContain('scroll-margin-top: calc(var(--xq-top, 0px) + 64px)');
    expect(src).toContain("style={topH ? { '--xq-top': `${topH}px` } : undefined}");
  });
});

describe('قائمة الحساب: المظهر والأرقام والشهادة والكتاب', () => {
  it('في الترويسة، تُغلق بـEscape وبالضغط خارجها، وأهداف لمس 44px', () => {
    expect(XP_ACCOUNT_AR).toMatchObject({ menu: 'حسابي', certificate: 'شهادة ساعات الخبرة', book: 'الكتاب الأم' });
    const head = src.slice(src.indexOf('const headActions = ('), src.indexOf('  if (center) return <>{headActions}'));
    expect(head).toContain('<AccountMenu theme={theme} onTheme={onTheme}>');
    expect(src).toContain("if (ev.key === 'Escape' && el?.open)");
    expect(src).toContain("document.addEventListener('pointerdown', out)");
    expect(css).toMatch(/\.xpp-acct > summary \{[^}]*min-height: 44px/);
    expect(css).toMatch(/\.xpp-acct-item \{[^}]*min-height: 44px/);
  });
  it('الشهادة المعطلة بسبب ظاهر مربوط بها، لا title وحده', () => {
    expect(src).toContain("aria-describedby={d.stats.hours ? undefined : 'xp-cert-hint'}");
    expect(src).toContain('<small id="xp-cert-hint" className="xpp-acct-why">{XP_ACCOUNT_AR.certWhy}</small>');
  });
});

describe('عروض البوابة', () => {
  it('شريط واحد لكل العروض، و«الإشراف» للمشرف العام، و«المتابعة» في «مشاركوك»', () => {
    for (const v of XP_VIEWS) expect(XP_VIEW_AR.tab[v], v).toBeTruthy();
    expect(src.match(/<PortalTabs /g)).toHaveLength(1);
    expect(read('./screens/SupervisorOverview.jsx')).not.toContain('role="tablist"');
    const people = src.slice(src.indexOf("if (at === 'people')"), src.indexOf("if (at === 'sessions')"));
    expect(people).toContain('<FollowUp queue={d.queue} onOpen={openFile} said={reminded} same={same} />');
    expect(people).toContain('<MyParticipants');
  });
  it('أزرار الترويسة في كل صفحة: الرسائل والملف والقرار وكل عرض', () => {
    expect(src).toContain('if (center) return <>{headActions}{said}<div className="xpp xp-msgs">{center}</div></>;');
    const page = src.slice(src.indexOf('  if (view || decide || card) {\n    return ('));
    expect(page.indexOf('{headActions}')).toBeLessThan(page.indexOf('<ExpertFile id={view}'));
    expect(src.slice(src.indexOf('  const shell = (body)'))).toMatch(/^.*\n.*\n\s+\{headActions\}/);
  });
});

describe('الهاتف: لا تمرير أفقي، وأهداف لمس، ولا قائمة داخل قائمة', () => {
  it('التبويبات تتقاسم العرض بهوامش صغيرة، وقائمة الحساب مبسوطة في قائمة الترويسة', () => {
    expect(css).toMatch(/@media \(max-width: 620px\) \{[^@]*\.xs-tabs a \{ flex: 1 1 auto; padding-inline: var\(--xq-1\);/);
    // وحيث الترويسة نفسها قائمة تُعرض بنود الحساب فيها مباشرة، فلا ورقة داخل قائمة
    expect(src).toContain('if (flat) return <div className="xpp-acct xpp-acct-flat"');
  });
  it('لا تباعد أحرف على العربية في الرأس الجديد', () => {
    const block = css.slice(css.indexOf('/* ── رأس «صندوقك»'), css.indexOf('.xpp-count {'));
    expect(block).not.toContain('letter-spacing');
  });
});

describe('sessionLive: يوم الجلسة يقوله الشريط و«صندوقك»', () => {
  const now = Date.parse('2026-12-09T10:00:00Z');
  const at = (h) => new Date(now + h * 36e5).toISOString();
  it('الرمز المفتوح، أو بدء خلال 12 ساعة، أو جارية، أو انتهت قبل أقل من 12 ساعة', () => {
    expect(sessionLive({ open: true, starts_at: at(100) }, now)).toBe(true);
    expect(sessionLive({ starts_at: at(3), ends_at: at(9) }, now)).toBe(true);
    expect(sessionLive({ starts_at: at(-30), ends_at: at(2) }, now)).toBe(true);
    expect(sessionLive({ starts_at: at(-16), ends_at: at(-10) }, now)).toBe(true);
  });
  it('بعيدة قبلًا أو بعدًا، أو بلا تواريخ: لا', () => {
    expect(sessionLive({ starts_at: at(48), ends_at: at(54) }, now)).toBe(false);
    expect(sessionLive({ starts_at: at(-40), ends_at: at(-34) }, now)).toBe(false);
    expect(sessionLive({}, now)).toBe(false);
    expect(sessionLive(null, now)).toBe(false);
  });
  it('تقوله اللوحة من الورش المجمّعة ومن قسم الحضور نفسه', () => {
    expect(src).toContain('onLive={hallLive}');
    expect(src).toContain('live={dayLive}');
    expect(src).toContain('data-testid="xp-point-day"');
  });
});

// ما فيه عمل الآن يُقال في الشريط و«صندوقك»: «جلساتك» حين تنتظر جلسة حضورها أو تحل في نافذة اليوم، و«القاعة» حين تقوم لدفعته
describe('sessionsActionable وhallActive: في «الجلسات والحضور» ما ينتظر الخبير اليوم', () => {
  const now = Date.parse('2026-12-09T10:00:00Z');
  const at = (h) => new Date(now + h * 36e5).toISOString();
  it('جماعية تنتظر تأكيد الحضور ولو انتهت أمس، أو جلسة في نافذة اليوم: نعم', () => {
    expect(sessionsActionable({ groups: [{ starts_at: at(-26), ends_at: at(-24.5), ended: true, awaiting: true }] }, now)).toBe(true);
    expect(sessionsActionable({ groups: [{ starts_at: at(3), ends_at: at(4) }] }, now)).toBe(true);
    expect(sessionsActionable({ sessions: [{ status: 'booked', starts_at: at(2), ends_at: at(3) }] }, now)).toBe(true);
  });
  it('بعيدة بلا ما ينتظر، أو فردية ملغاة، أو لا شيء: لا', () => {
    expect(sessionsActionable({ groups: [{ starts_at: at(48), ends_at: at(49.5), awaiting: false }] }, now)).toBe(false);
    expect(sessionsActionable({ sessions: [{ status: 'cancelled', starts_at: at(2), ends_at: at(3) }] }, now)).toBe(false);
    expect(sessionsActionable({ sessions: [{ status: 'booked', starts_at: at(72), ends_at: at(73) }] }, now)).toBe(false);
    expect(sessionsActionable({ sessions: null, groups: undefined }, now)).toBe(false);
    expect(sessionsActionable(undefined, now)).toBe(false);
  });
  it('القاعة: جلسة قائمة في رد ناجح وحده', () => {
    expect(hallActive({ success: true, session: { id: 's1' } })).toBe(true);
    expect(hallActive({ success: true, session: null })).toBe(false);
    expect(hallActive({ success: false })).toBe(false);
    expect(hallActive(null)).toBe(false);
  });
  it('وتتقدم القاعة القائمة في عرضها بمفاتيح ثابتة', () => {
    expect(src).toContain('sessionsActionable({ sessions: d.sessions, groups: d.groups })');
    expect(src).toContain('{[hallOn && hall,');
    expect(src).toContain('!hallOn && hall].filter(Boolean)}');
  });
});

describe('تحديثات الوثائق المعتمدة في عدّاد «يومك» (المرحلة أ من إعادة الفتح)', () => {
  const base = { success: true, advisor: true, items: [], capstones: [], gates_counted: 0, capstones_counted: 0, gates_late_counted: 0, capstones_late_counted: 0, read_counted: 0 };
  it('تحديث مرسل وحده لا يُقال معه «أنجزت كل شيء»', () => {
    const t = reviewTally({ ...base, core_updates_counted: 1, core_updates_late_counted: 0 }, { finals: false });
    expect(t.decisions).toBe(1);
    expect(todayLine(t).done).toBe(false);
  });
  it('المتأخر منها يدخل المتأخر، ولمن لا مشاركين له أيضًا', () => {
    expect(reviewTally({ ...base, core_updates_counted: 2, core_updates_late_counted: 1 }, { finals: false }).late).toBe(1);
    const t = reviewTally({ success: true, advisor: false, items: [], team_items: [], core_updates_counted: 1, core_updates_late_counted: 1 }, { finals: false });
    expect(t.decisions).toBe(1);
  });
  it('حمولة أقدم بلا الحقل: كما كانت', () => {
    expect(reviewTally(base, { finals: false }).decisions).toBe(0);
  });
});
