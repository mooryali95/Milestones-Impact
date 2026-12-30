// الصندوق الواحد بلا تكرار (قرار المالك 2026-12-13): كل بند مرة واحدة من مصدره، والرأس و«يومك» والشرائح من عدّ واحد
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { expertQueue } from '../../supabase/functions/leaders-api/peer.js';
import { XP_INBOX_AR, XP_TODAY_AR } from '../../supabase/functions/leaders-api/labels.js';
import { DECISION_KINDS, INBOX_FROM_QUEUE, INBOX_KINDS, INBOX_NO_CHIP, bareAll, inboxChips, inboxKeys, inboxShows, inboxTally, panelCount, queueExtras, reviewKinds, reviewParts } from './xp-inbox.js';
import { reviewTally, todayLine } from './xp-today.js';

const NOW = Date.parse('2026-12-13T09:00:00Z');
const ago = (days) => new Date(NOW - days * 864e5).toISOString();
const card = (id, pid, days, test = false) => ({ id, participant_id: pid, status: 'submitted', submitted_at: ago(days), participants: { full_name: `م ${pid}`, is_test: test }, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [] } });
const note = (id, pid) => ({ id, participant_id: pid, status: 'submitted', submitted_at: ago(1), participants: { full_name: `م ${pid}` }, learning_models: { key: 'reflection', title_ar: 'تأمل', fields: [] } });
const src = readFileSync(join(__dirname, 'screens/ExpertPortal.jsx'), 'utf8');

// الحمولتان تحملان البنود نفسها: صندوق الخادم يعرف البطاقة والوثيقة والختامي والأقران والعروض والتقدير، و«راجع» يعرف ثلاثتها الأولى
const queue = expertQueue({
  people: [
    { id: 'p1', name: 'أ', src: { submissions: [{ status: 'submitted', submitted_at: ago(9), learning_models: { key: 'initiative-charter' } }], capstone: { status: 'submitted', submitted_at: ago(3) } } },
    { id: 'p2', name: 'ب', src: { final: { status: 'pending', submitted_at: ago(2) }, peerAnswers: [{ status: 'pending', created_at: ago(1) }], cardReopen: { created_at: ago(4) }, milestones: [{ done: true, done_at: ago(2), scores: {} }] } },
    { id: 'p3', name: 'ج', src: { capstone: { status: 'approved', pending_update: { sent_at: ago(5) } } } },
    { id: 't', name: 'اختبار', is_test: true, src: { cardReopen: { created_at: ago(1) } } },
  ],
  offers: [{ id: 'r1', participant_id: 'p4', role: 'coach' }],
  now: NOW,
});
const reviews = {
  success: true, advisor: true,
  items: [card('s1', 'p1', 9), card('s9', 'p9', 1, true), note('n1', 'p5'), note('n2', 'p5')],
  capstones: [{ participant_id: 'p1', status: 'submitted', submitted_at: ago(3), participants: { full_name: 'أ' } }],
  team_finals: [{ participant_id: 'p2', submitted_at: ago(2) }],
  team_items: [{ participant_id: 'p6', can_decide: true }, { participant_id: 'p7', can_decide: false }],
  to_read: 1, to_decide: 1,
  // إجماليات الخادم أكبر من المحمّل: القائمة مقطوعة، والعدّ الصادق منها
  gates_counted: 30, capstones_counted: 4, read_counted: 7, core_updates_counted: 1,
  gates_late_counted: 2, capstones_late_counted: 0, core_updates_late_counted: 1,
};

describe('مصدر واحد لكل نوع', () => {
  it('صندوق الخادم لا يساهم إلا بما ينفرد به: طلبات التعديل وتقييم المعيار، بلا حساب الاختبار', () => {
    const ex = queueExtras(queue);
    expect(ex.map((x) => [x.inbox, x.key, x.participant_id]).sort()).toEqual([
      ['change', 'card_reopen', 'p2'], ['change', 'core_update', 'p3'], ['rate', 'rubric', 'p2'],
    ]);
    expect(Object.keys(INBOX_FROM_QUEUE).every((k) => !['card', 'capstone', 'final', 'peer', 'offer', 'submissions'].includes(k))).toBe(true);
    expect(inboxKeys(ex)).toEqual([]);
  });
  it('الحارس يكشف البند المكرر', () => {
    expect(inboxKeys([{ inbox: 'change', key: 'card_reopen', participant_id: 'a' }, { inbox: 'change', key: 'card_reopen', participant_id: 'a' }])).toEqual(['change:card_reopen:a']);
  });
  it('أعداد «راجع» من إجماليات الخادم لا من المحمّل، والفريق بقرارك من to_decide', () => {
    expect(reviewKinds(reviews, NOW)).toEqual({ card: 30, doc: 4, final: 1, team: 1, reading: 7, core_update: 1, card_reopen: null, f360: 0 });
    expect(reviewKinds({ success: false })).toBeNull();
  });
});

describe('العدّ الواحد: الرأس = «يومك» = «الكل» = مجموع الشرائح', () => {
  const t = inboxTally({ reviews, queue, peers: 1, books: 2, offers: 1, rate: 2, second: 2, panel: 3, late: reviewTally(reviews, {}, NOW).late, now: NOW });
  it('كل نوع بعدده، وطلبات التعديل بلا تكرار تحديث الوثيقة بين المصدرين', () => {
    expect(t.by).toEqual({ card: 30, doc: 4, final: 1, team: 1, change: 2, f360: 0, second: 2, panel: 3, peer: 1, book: 2, offer: 1, rate: 3, reading: 7 });
    expect(t.total).toBe(30 + 4 + 1 + 1 + 2 + 2 + 3 + 1 + 2 + 1 + 3);
    expect(t.decisionsOnly).toBe(false);
    // ثلاثة من «راجع»، وطلب تعديل بطاقة متأخر لا تحمله حمولته فيؤخذ من بنود الصندوق (changeLate)
    expect(t.late).toBe(4);
  });
  it('مجموع الشرائح بلا القراءة هو الإجمالي، والقرارات تشمل عدّ «راجع» كله', () => {
    expect(INBOX_KINDS.filter((k) => k !== 'reading').reduce((n, k) => n + t.by[k], 0)).toBe(t.total);
    const rt = reviewTally(reviews, {}, NOW);
    // reviewTally (المستشار): البطاقات والوثائق والختامي وتحديث الوثيقة؛ الصندوق يزيد عليها ما كان خارجها
    expect(t.by.card + t.by.doc + t.by.final + 1).toBe(rt.decisions);
  });
  it('الشرائح: «الكل» بالإجمالي ثم الأنواع غير الفارغة بترتيبها، والمختار يبقى ولو صار صفرًا', () => {
    const chips = inboxChips(t, XP_INBOX_AR);
    expect(chips[0]).toEqual(['', `الكل ${t.total}`]);
    expect(chips.map(([k]) => k)).toEqual(['', ...INBOX_KINDS.filter((k) => !INBOX_NO_CHIP.includes(k))]);
    const empty = inboxTally({ reviews: { success: true, advisor: true, items: [] }, queue: null });
    expect(inboxChips(empty, XP_INBOX_AR, 'peer').map(([k]) => k)).toEqual(['', 'peer']);
  });
  it('بلا حمولة «راجع» بعد: غير جاهز، وطلبات التعديل من صندوق الخادم وحده', () => {
    const n = inboxTally({ reviews: undefined, queue });
    expect(n.ready).toBe(false);
    expect(n.by.change).toBe(2);
  });
  it('الأقسام تحت الشرائح: «راجع» يحمل البطاقات والوثائق والختامي والفريق والقراءة، وكل نوع غيرها قسمه', () => {
    expect(inboxShows('', 'peer')).toBe(true);
    expect(['card', 'doc', 'final', 'team', 'reading'].every((k) => inboxShows(k, 'reviews'))).toBe(true);
    expect(inboxShows('peer', 'reviews')).toBe(false);
    expect(inboxShows('offer', 'offer')).toBe(true);
    expect(inboxShows('offer', 'rate')).toBe(false);
  });
});

describe('الرأي الثاني والتحكيم في الصندوق', () => {
  it('عمل التحكيم: دعوة تنتظر قبولًا أو إقرارًا، وملخص الرئيس، والبنود المفتوحة من رأس التقدم لا الصفحة', () => {
    const calls = [{ can: { accept_invite: true } }, { can: { ack: true } }, { can: { volunteer: true } }];
    expect(panelCount(calls, { progress: { done: 2, total: 9, open: 5 }, summaries: [{ version_id: 'v' }], items: [{}] })).toBe(2 + 1 + 5);
    expect(panelCount(null, { progress: { done: 2, total: 9 } })).toBe(7);
    expect(panelCount(null, null)).toBe(0);
  });
  it('لكل منهما شريحة وقسمه وحده، ولا يدخلان «راجع»', () => {
    const t = inboxTally({ second: 1, panel: 2 });
    expect(inboxChips(t, XP_INBOX_AR).map(([k]) => k)).toEqual(['', 'second', 'panel']);
    expect(inboxChips(t, XP_INBOX_AR)[1]).toEqual(['second', 'آراء ثانية 1']);
    // الهاتف: الإجمالي في عنوان الشاشة، فلا يُعاد في «الكل»، وعدد كل نوع باقٍ
    expect(bareAll(inboxChips(t, XP_INBOX_AR), XP_INBOX_AR).slice(0, 2)).toEqual([['', 'الكل'], ['second', 'آراء ثانية 1']]);
    expect(inboxShows('second', 'second')).toBe(true);
    expect(inboxShows('second', 'reviews')).toBe(false);
    expect(inboxShows('panel', 'second')).toBe(false);
    expect(src).toMatch(/<div hidden=\{!shows\('second'\) \|\| !!cohort\}><Guard [^>]*?><SecondOpinionInbox [^>]*onCount=\{onSecond\}/s);
    expect(src).toMatch(/hidden=\{!shows\('panel'\) \|\| orgOn\}><Guard [^>]*?><PanelWork [^>]*onCount=\{onPanel\}/s);
    expect(src.match(/<SecondOpinionInbox /g)).toHaveLength(1);
    expect(src.match(/<PanelWork /g)).toHaveLength(1);
  });
});

describe('شرائح «راجع» تصفّي نوعها وحده', () => {
  it('«فريقي» ما يقرّره وحده في الطابور، و«قراءة» المجموعات وحدها، والباقي الطابور وحده', () => {
    expect(reviewParts('')).toEqual({ queue: true, teamDecideOnly: false, reading: true });
    expect(reviewParts('team')).toEqual({ queue: true, teamDecideOnly: true, reading: false });
    expect(reviewParts('reading')).toEqual({ queue: false, teamDecideOnly: false, reading: true });
    for (const k of ['card', 'doc', 'final', 'change']) expect(reviewParts(k)).toEqual({ queue: true, teamDecideOnly: false, reading: false });
  });
  it('كل نوع في قسم واحد: لا شريحة تعرض نوعًا في قسمين', () => {
    for (const k of INBOX_KINDS.filter((x) => !INBOX_NO_CHIP.includes(x))) {
      const parts = ['reviews', 'second', 'panel', 'peer', 'book', 'offer', 'rate'].filter((p) => inboxShows(k, p));
      // rate يجمع التقديرات وتقييم المعيار تحت شريحته، وكلاهما من مصدر مختلف
      expect(parts.length, k).toBe(1);
    }
  });
});

describe('جملة اليوم: «قرار» للقرارات وحدها و«بند» حين تختلط', () => {
  it('القرارات وحدها: قرار بالمعدود العربي', () => {
    const t = inboxTally({ reviews, queue: null, now: NOW });
    expect(t.decisionsOnly).toBe(true);
    expect(todayLine({ decisions: 1, decisionsOnly: true }).text).toMatch(/^قرار واحد ينتظرك/);
  });
  it('مختلطة: بند بالمعدود العربي', () => {
    const line = (n) => todayLine({ decisions: n, decisionsOnly: false }).text;
    expect(line(1)).toMatch(/^بند واحد ينتظرك،/);
    expect(line(2)).toMatch(/^بندان ينتظرانك،/);
    expect(line(3)).toMatch(/^3 بنود تنتظرك،/);
    expect(line(10)).toMatch(/^10 بنود تنتظرك،/);
    expect(line(11)).toMatch(/^11 بندًا ينتظرك،/);
    expect(line(5)).not.toMatch(/قرار/);
  });
  it('عرض واحد أو تقدير أو رأي ثانٍ أو تحكيم يجعل الجملة «بنود»', () => {
    for (const k of ['offers', 'rate', 'peers', 'second', 'panel']) expect(inboxTally({ [k]: 1 }).decisionsOnly, k).toBe(false);
    expect(inboxTally({}).decisionsOnly).toBe(true);
    expect(DECISION_KINDS).not.toContain('second');
  });
  it('البوابة تمرر decisionsOnly، والنص بلا شرطات', () => {
    expect(src).toContain('decisionsOnly: inbox.decisionsOnly');
    for (const n of [1, 2, 3, 11]) expect(XP_TODAY_AR.dueItemsLine(n)).not.toMatch(/[-–—]/);
  });
});

describe('البوابة تعرض الصندوق الواحد', () => {
  it('لا «مطلوب منك الآن» ولا عدّ ثانٍ: الرأس وعدد التبويب وشريحة «الكل» من inboxTally نفسه', () => {
    expect(src).not.toMatch(/<TriageBoard/);
    expect(src).not.toContain('d.queue.total');
    // عدد واحد لكل مفهوم: لا «ينتظرك الآن» ثانية في قائمة الحساب ولا «راجع N» في عنوان القسم
    expect(src).not.toContain('xp-queue-total');
    expect(src).toContain('total={at ? undefined : counted ? inbox.total : null}');
    expect(src).toContain('const chips = inboxChips(inbox, XP_INBOX_AR, inboxK);');
    expect(XP_TODAY_AR.tiles.inbox).toBe('في صندوقك');
  });
  it('مبادرات الفريق داخل الصندوق تحت شريحتها، والشريحة في العنوان', () => {
    expect(inboxShows('team', 'reviews')).toBe(true);
    expect(src).toContain("replaceXpQuery({ k })");
    expect(src).toMatch(/<div hidden=\{!shows\('reviews'\)\}><Guard [^>]*?><AdvisorReviews .*kind=\{inboxK\}/);
  });
  it('النص بلا شرطات', () => {
    for (const v of Object.values(XP_INBOX_AR)) for (const s of typeof v === 'object' ? Object.values(v) : typeof v === 'string' ? [v] : [v(3)]) expect(s).not.toMatch(/[-–—]/);
  });
});

describe('الختامي المرفوع لغير المستشار', () => {
  it('صف في الطابور الواحد نفسه، للمستشار ولغيره', () => {
    expect(src).toContain('const finalsIn = shownAny && onFile ? (d.team_finals || []).filter((x) => !onlyRef || !!x.referred) : [];');
    expect(src).not.toContain('team-reviews');
  });
});
