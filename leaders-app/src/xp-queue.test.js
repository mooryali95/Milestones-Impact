// تصور لوحة الخبير، المرحلة 1 («الطابور الفاخر، بلا أي تغيير في الخادم»): اختبارات الوحدات المعتمدة في القسم 7.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INBOX_KINDS } from '../../supabase/functions/leaders-api/inbox.js';
import { readingByModel, readingList } from '../../supabase/functions/leaders-api/model-review.js';
import { ORPHAN_REASON, REFERRED_AR, referredBadgeAr, XP_QUEUE_AR, XP_THEME_AR } from '../../supabase/functions/leaders-api/labels.js';
import { ageOf, decisionQueue, filterQueue, morePage, nextCard, QUEUE_PAGE, QUEUE_SLA, settleItem, sortQueue } from './xp-queue.js';
import { radioKeyIndex, radioKeys, rovingTab } from './radio-keys.js';
import { initialsOf } from './initials.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const NOW = Date.parse('2026-12-09T09:00:00Z');
const ago = (days) => new Date(NOW - days * 864e5).toISOString();
const card = (id, pid, days, extra = {}) => ({ id, participant_id: pid, status: 'submitted', submitted_at: ago(days), participants: { full_name: `م ${pid}`, organization_name: `جهة ${pid}` }, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [] }, ...extra });
const cap = (pid, days, extra = {}) => ({ participant_id: pid, status: 'submitted', submitted_at: ago(days), participants: { full_name: `م ${pid}`, organization_name: '' }, ...extra });
const src = read('./screens/ExpertPortal.jsx');
const css = read('./styles.css');

describe('المهلة والعمر من INBOX_KINDS (لا رقم أيام في الشاشة)', () => {
  it('مهلة كل نوع من صندوق الإدارة، والتقييم الختامي بلا مهلة', () => {
    expect(QUEUE_SLA.gate).toBe(INBOX_KINDS.model_gate.sla);
    expect(QUEUE_SLA.doc).toBe(INBOX_KINDS.capstone.sla);
    expect(QUEUE_SLA.final).toBeNull();
  });
  it('خطر بعد تجاوز المهلة، وتحذير بعد نصفها، وإلا هادئ', () => {
    const sla = QUEUE_SLA.gate;
    expect(ageOf(ago(sla + 2), sla, NOW)).toMatchObject({ late: 2, tone: 'bad', text: 'تجاوز المهلة بيومين' });
    expect(ageOf(ago(sla), sla, NOW)).toMatchObject({ late: 0, soon: true, tone: 'warn', left: 0 });
    expect(ageOf(ago(0), sla, NOW)).toMatchObject({ late: 0, soon: false, tone: '', text: 'اليوم' });
    expect(ageOf(ago(9), null, NOW)).toMatchObject({ late: 0, tone: '', text: 'منذ 9 أيام', left: null });
  });
  it('لا مهلة ولا عتبة أيام مكتوبة في الشاشة أو الطابور', () => {
    expect(read('./xp-queue.js')).not.toMatch(/sla:\s*\d|days\s*[<>]=?\s*\d/);
    const portal = src.slice(src.indexOf('function AdvisorReviews'), src.indexOf('// مشاركو الخبير'));
    expect(portal).not.toMatch(/\.days\s*[<>]=?\s*\d|منذ \d|\d+ أيام/);
  });
});

describe('ترتيب الطابور: المتأخر ثم الأقرب إلى مهلته ثم الأقدم', () => {
  it('قاعدة overviewOf نفسها عبر الأنواع', () => {
    const sla = QUEUE_SLA.gate;
    const q = decisionQueue({
      gates: [card('fresh', 'a', 0), card('late1', 'b', sla + 1), card('due', 'c', sla)],
      caps: [cap('docLate', QUEUE_SLA.doc + 3), cap('docFresh', 1)],
      finals: [{ participant_id: 'fin', submitted_at: ago(30), participants: { full_name: 'م fin' } }],
    }, NOW);
    expect(q.map((r) => r.key)).toEqual(['doc:docLate', 'gate:late1', 'gate:due', 'gate:fresh', 'doc:docFresh', 'final:fin']);
  });
  it('عند التساوي في المهلة الأقدم أولًا ثم الاسم', () => {
    const rows = sortQueue(decisionQueue({ gates: [card('x', 'b', 1), card('y', 'a', 1), card('z', 'c', 2)] }, NOW));
    expect(rows.map((r) => r.id)).toEqual(['z', 'y', 'x']);
  });
  it('الصف يحمل الجهة من organization_name والإحالة', () => {
    const [r] = decisionQueue({ gates: [card('1', 'p', 1, { referred: 'no_judge' })] }, NOW);
    expect(r).toMatchObject({ kind: 'gate', pid: 'p', org: 'جهة p', referred: 'no_judge' });
  });
});

describe('البحث والشرائح، و25 صفًّا ثم «المزيد»', () => {
  const q = decisionQueue({ gates: Array.from({ length: 60 }, (_, i) => card(`g${i}`, `p${i}`, i % 9, i % 4 ? {} : { referred: 'no_judge' })), caps: [cap('d1', 1)] }, NOW);
  it('البحث بالاسم أو الجهة، والنوع والمحال والمتأخر', () => {
    expect(filterQueue(q, { q: 'p12' }).map((r) => r.id)).toContain('g12');
    expect(filterQueue(q, { q: 'جهة p3' }).length).toBeGreaterThan(0);
    expect(filterQueue(q, { kind: 'doc' }).map((r) => r.key)).toEqual(['doc:d1']);
    expect(filterQueue(q, { ref: true }).every((r) => r.referred)).toBe(true);
    expect(filterQueue(q, { late: true }).every((r) => r.age.late > 0)).toBe(true);
  });
  it('الصفحة 25 ثم دفعة بحجمها، والأخيرة بما بقي', () => {
    expect(QUEUE_PAGE).toBe(25);
    expect(morePage(25, q.length)).toEqual({ page: 25, left: q.length - 25 });
    expect(morePage(50, q.length)).toEqual({ page: q.length - 50, left: q.length - 50 });
    expect(morePage(61, 61)).toEqual({ page: 0, left: 0 });
    expect(XP_QUEUE_AR.more(25, 36)).toBe('اعرض 25 أخرى (بقي 36)');
    expect(src).toContain('rows.slice(0, limit)');
    expect(src).toContain('setLimit((n) => n + QUEUE_PAGE)');
  });
});

describe('القرار: إخراج محلي بعد النجاح، و«التالي» للبطاقة', () => {
  const d = { success: true, advisor: true, items: [card('a', 'p1', 4), card('b', 'p2', 3), { id: 'old', status: 'reviewed', participant_id: 'p9' }], pending_total: 2, pending_shown: 2, pending_counted: 2 };
  it('التسليم يأخذ حالته ويخرج من المنتظر، وتنقص الأعداد واحدًا، و«آخر ما قُرئ» يبدأ به', () => {
    const out = settleItem(d, 'a', { status: 'reviewed', rating: 4 }, new Date(NOW));
    expect(readingList(out.items, undefined, 'oldest').gates.map((x) => x.id)).toEqual(['b']);
    expect(out.items.filter((x) => x.status !== 'submitted').map((x) => x.id)).toEqual(['a', 'old']);
    expect(out).toMatchObject({ pending_total: 1, pending_shown: 1, pending_counted: 1 });
    expect(out.items.find((x) => x.id === 'a').reviewed_at).toBe(new Date(NOW).toISOString());
  });
  it('ما ليس منتظرًا أو غير موجود لا يغيّر شيئًا (والفشل لا يصل إليه أصلًا)', () => {
    expect(settleItem(d, 'old', { status: 'reviewed' })).toBe(d);
    expect(settleItem(d, 'none', { status: 'reviewed' })).toBe(d);
    expect(src).toContain("if (!r.success) { say(r.message, true); return; }");
    expect(src.indexOf("if (!r.success) { say(r.message, true); return; }")).toBeLessThan(src.indexOf('setD((cur) => settleItem(cur'));
  });
  it('«التالي» البطاقة التي تليها في الطابور، ثم ما قبلها إن كانت الأخيرة، ولا وثيقة', () => {
    const q = decisionQueue({ gates: [card('1', 'a', 6), card('2', 'b', 5), card('3', 'c', 1)], caps: [cap('d', 4)] }, NOW);
    const keys = q.map((r) => r.key);
    expect(nextCard(q, keys[0])?.kind).toBe('gate');
    expect(nextCard(q, 'gate:1')?.key).toBe('gate:2');
    expect(nextCard(q, 'gate:3')?.key).toBe('gate:1');
    expect(nextCard(decisionQueue({ gates: [card('1', 'a', 1)] }, NOW), 'gate:1')).toBeNull();
  });
  it('بعد القرار تُفتح البطاقة التالية، ولا يُعاد جلب اللوحة إلا حين يُغلق التدفق', () => {
    expect(src).toContain('if (gate) openFocus(nextGate);');
    // المرحلة 3، البند 7: المزامنة تعيد رأس اللوحة وأقسامها الشقيقة، والقسم نفسه يتخطى إعادة قراءة قائمته مرة
    expect(src).toContain('const sync = () => { if (dirty.current) { dirty.current = false; if (onChanged) { skipRev.current = true; onChanged(); } } };');
    expect(src).toContain('if (skipRev.current) { skipRev.current = false; return Promise.resolve(); }');
  });
});

describe('«حسب النموذج» يحترم «المحال إليّ» (العلة 1)', () => {
  it('المصدر القائمة المصفّاة نفسها لا d.items', () => {
    expect(src).not.toContain('readingByModel(d.items)');
    expect(src).toContain('const items = ready ? (d.items || []).filter(keep) : [];');
    expect(src).toContain("readingByModel(items)");
  });
  it('النموذج يعدّ ما بقي بعد التصفية وحده', () => {
    const items = [card('c', 'x', 1, { learning_models: { key: 'm', title_ar: 'م' }, referred: 'no_judge' }), card('d', 'y', 1, { learning_models: { key: 'm', title_ar: 'م' } })];
    const onlyRef = items.filter((x) => !!x.referred);
    expect(readingByModel(onlyRef)[0].items.map((x) => x.id)).toEqual(['c']);
  });
});

describe('لا letter-spacing على النص العربي في بوابات الخبير', () => {
  it('عناوين .xp و.xo و.xpp الصغيرة بلا تباعد يفك وصل الحروف', () => {
    for (const sel of ['.xp .eyebrow', '.xo .eyebrow', '.xpp .eyebrow']) {
      const rule = css.match(new RegExp(`${sel.replace(/\./g, '\\.')}[^{]*\\{([^}]*)\\}`))?.[1] || '';
      expect(rule, sel).not.toContain('letter-spacing');
    }
    const xpp = css.slice(css.indexOf('/* ══ لوحة الخبير: طابور'));
    expect(xpp).not.toContain('letter-spacing');
  });
});

describe('مفاتيح الأسهم في المبدّلات (نمط ARIA)', () => {
  it('في RTL السهم الأيسر التالي والأيمن السابق، والطرفان، والالتفاف', () => {
    expect(radioKeyIndex('ArrowLeft', 0, 3)).toBe(1);
    expect(radioKeyIndex('ArrowRight', 0, 3)).toBe(2);
    expect(radioKeyIndex('ArrowDown', 2, 3)).toBe(0);
    expect(radioKeyIndex('ArrowUp', 0, 3)).toBe(2);
    expect(radioKeyIndex('Home', 2, 3)).toBe(0);
    expect(radioKeyIndex('End', 0, 3)).toBe(2);
    expect(radioKeyIndex('Enter', 0, 3)).toBeNull();
    expect(radioKeyIndex('ArrowRight', 0, 5, false)).toBe(1);
    expect(radioKeyIndex('ArrowLeft', -1, 2)).toBe(1);
  });
  it('tabindex متنقل: المختار وحده، أو الأول بلا اختيار', () => {
    expect(['a', 'b'].map((v) => rovingTab(['a', 'b'], 'b', v))).toEqual([-1, 0]);
    expect(['a', 'b'].map((v) => rovingTab(['a', 'b'], null, v))).toEqual([0, -1]);
  });
  it('المعالج يختار وينقل التركيز إلى زر القيمة الجديدة', () => {
    const btns = [{ focus() { this.f = true; } }, { focus() { this.f = true; } }];
    let picked = null;
    let prevented = false;
    radioKeys(['a', 'b'], 'a', (v) => { picked = v; })({ key: 'ArrowLeft', preventDefault: () => { prevented = true; }, currentTarget: { closest: () => ({ querySelectorAll: () => btns }) } });
    expect(picked).toBe('b');
    expect(prevented).toBe(true);
    expect(btns[1].f).toBe(true);
  });
  it('كل مجموعة role="radio" في اللوحة ومجمّع الإجراءات تحمل المعالج', () => {
    for (const f of ['./screens/ExpertPortal.jsx', './screens/XpBulk.jsx']) {
      const s = read(f);
      const radios = s.match(/role="radio"/g) || [];
      expect(radios.length, f).toBeGreaterThan(0);
      expect((s.match(/onKeyDown=\{/g) || []).length, f).toBeGreaterThanOrEqual(radios.length);
    }
  });
});

describe('نصوص الأفعال مصدرها labels.js', () => {
  it('لا «اعتمد أو أعد» ولا «اقبل أو أعد» ولا «قرأتها كلها» حرفيًا في الشاشة', () => {
    for (const t of ['اعتمد أو أعد', 'اقبل أو أعد', 'قرأتها كلها', "'راجع وقرر'", '>اعتمد<', '>أعده بملاحظة<']) expect(src, t).not.toContain(t);
    for (const k of ['XP_QUEUE_AR.review', 'XP_QUEUE_AR.approve', 'XP_QUEUE_AR.returnNote', 'XP_QUEUE_AR.readAll(', 'XP_QUEUE_AR.decisions', 'XP_QUEUE_AR.reading']) expect(src, k).toContain(k);
  });
  it('فعلان منفصلان للبطاقة، وعنوانان حقيقيان h3 للطبقتين', () => {
    expect(XP_QUEUE_AR.approve).toBe('اعتمد');
    expect(XP_QUEUE_AR.returnNote).toBe('أعد بملاحظة');
    expect(src).toContain('<h3 id="xp-decisions">');
    expect(src).toContain('<h3 id="xp-reading">');
  });
  it('شارة الإحالة تقول لماذا وصله، والسبب الطويل في title', () => {
    expect(referredBadgeAr('no_judge')).toBe('وصلك: دفعته بلا محكّم');
    expect(referredBadgeAr('غريب')).toBe(REFERRED_AR.badge);
    expect(Object.keys(ORPHAN_REASON).every((k) => referredBadgeAr(k).startsWith('وصلك: '))).toBe(true);
    expect(src).toContain('title={ORPHAN_REASON[x.referred] || undefined} data-testid="xp-referred">{referredBadgeAr(x.referred)}');
  });
  it('الصورة الرمزية بالحرفين الأولين بعد اللقب', () => {
    expect(initialsOf('م عمر عبدالحميد')).toBe('ع ع');
  });
});

describe('المظهر: لا تعتيم قسري، والداكن بما يختاره الخبير', () => {
  it('الوسم والجذر يمنعان تعتيم المتصفح', () => {
    expect(read('../index.html')).toContain('<meta name="color-scheme" content="only light" />');
    expect(css).toMatch(/:root \{[^}]*color-scheme: only light;/);
  });
  // السمة الداكنة وتفضيل المظهر الثلاثي وحفظه وسكربت الإقلاع وقياس التباين: xp-theme.test.js (المرحلة 2)
  it('المبدّل في قائمة الحساب بالخيارات الثلاثة', () => {
    expect(src).toContain('<ThemeSwitch value={theme} onChange={onTheme} />');
    expect(XP_THEME_AR).toMatchObject({ light: 'فاتح', dark: 'داكن', system: 'حسب الجهاز' });
  });
  it('زر الرسائل بنمط زر الترويسة، لا نص mist فوق خلفية mist (العلة 4)، والشهادة في قائمة الحساب', () => {
    expect(src).not.toContain("style={{ color: 'var(--brand-mist)' }}");
    expect((src.match(/xpp-head-btn/g) || []).length).toBeGreaterThanOrEqual(1);
    expect(src).toContain('className="xpp-acct-item" onClick={certificate}');
    expect(css).toContain('.btn.xpp-head-btn:hover { background: rgba(var(--rgb-brand-white), .08); }');
  });
});
