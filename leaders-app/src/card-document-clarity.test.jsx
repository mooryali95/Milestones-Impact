// تصور البطاقة والوثيقة (اعتمده المالك 2026-12-12)، المرحلتان 1 و2: «بطاقة المبادرة» لاختيار المبادرة واعتمادها،
// و«وثيقة المبادرة» لبنائها وتقييمها، و«المستشار» من يعتمد. حالات البطاقة باسم واحد، والمساران من دالة واحدة،
// ولافتة «بطاقتك معتمدة، ابدأ وثيقتك» حتى يُحفظ أول فصل
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CARD_MAIL_AR, CARD_NEXT_AR, CARD_STATE_AR, TERMS } from '../../supabase/functions/leaders-api/labels.js';
import { CARD_STATE_KEYS, cardNextVisible, cardStateKey, initiativeStageLabel, initiativeTracks, stageCountRows } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { cardGate } from '../../supabase/functions/leaders-api/capstone.js';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

describe('المرحلة 1: المفردات', () => {
  it('حالات البطاقة الأربع باسم واحد، بلا «الخبير»', () => {
    expect(CARD_STATE_AR).toEqual({ draft: 'مسودة', waiting: 'بانتظار الاعتماد', returned: 'معادة', approved: 'معتمدة' });
    expect(CARD_STATE_KEYS).toEqual(['draft', 'waiting', 'returned', 'approved']);
    expect(Object.values(CARD_STATE_AR).join(' ')).not.toMatch(/الخبير/);
  });
  it('cardStateKey من cardGate نفسها: المعادة صارت حالة باسمها، والبوابة لم تتغير', () => {
    expect(cardStateKey('reviewed')).toBe('approved');
    expect(cardStateKey('submitted')).toBe('waiting');
    expect(cardStateKey('returned')).toBe('returned');
    expect(cardStateKey('draft')).toBe('draft');
    expect(cardStateKey(null)).toBe('draft');
    // لا تغيير في قاعدة التقديم
    expect(cardGate('submitted').ok).toBe(false);
    expect(cardGate('submitted', 'with_document').ok).toBe(true);
    expect(cardGate('returned', 'with_document').ok).toBe(false);
    expect(cardGate('reviewed').ok).toBe(true);
  });
  it('وسم المرحلة وتفصيل العدّ بالأسماء الجديدة', () => {
    expect(initiativeStageLabel('card', 'approved')).toBe('البطاقة: معتمدة');
    expect(initiativeStageLabel('card', 'returned')).toBe('البطاقة: معادة');
    const row = stageCountRows({ card: 4 }, { draft: 1, waiting: 1, returned: 1, approved: 1 }).find((r) => r.key === 'card');
    expect(row.sub).toBe('مسودة 1 · بانتظار الاعتماد 1 · معادة 1 · معتمدة 1');
  });
  it('بريد البطاقة: مؤنث وباسمها، والخطوة التالية وزر «مبادرتي»', () => {
    expect(CARD_MAIL_AR.approvedSubject).toBe('اعتُمدت بطاقة مبادرتك');
    expect(CARD_MAIL_AR.returnedSubject).toBe('ملاحظة على بطاقة مبادرتك');
    expect(CARD_MAIL_AR.button).toBe('افتح مبادرتي');
    expect(Object.values(CARD_MAIL_AR).join(' ')).not.toMatch(/نموذج/);
    const admin = read('supabase/functions/leaders-api/admin.ts');
    expect(admin).not.toMatch(/'اعتُمد نموذجك'/);
    expect(admin).toMatch(/reviewMail\(who\.full_name, title, status === 'returned', feedback, light, line, as, gate\)/);
  });
  it('ملف المشارك في الإدارة: شارة البطاقة من cardStateKey لا من حال الفصل العام («مقروء»)', () => {
    const src = read('admin-app/src/screens/PersonFile.jsx');
    expect(src).toMatch(/CARD_STATE_AR\[cardKey\]/);
    expect(src).not.toMatch(/البطاقة: \{card \? CHAPTER_STATUS_AR/);
  });
  it('خط الوثيقة: لا «قرأه مستشارك» على فصل البطاقة', () => {
    expect(read('leaders-app/src/screens/InitiativeMap.jsx')).toMatch(/x\.key !== CHARTER_KEY && readByExpert\(x\)/);
  });
  it('رأس قائمة الإدارة بالمسرد: البطاقة والوثيقة والمستشار، بلا «نماذج تعليمية»', () => {
    const src = read('admin-app/src/screens/Capstones.jsx');
    expect(src).not.toMatch(/فصول كل وثيقة نماذج تعليمية/);
    expect(src).toMatch(/\{TERMS\.card\} لاختيار المبادرة ويعتمدها \{TERMS\.advisor\}/);
  });
  it('التنزيل: «حالة الوثيقة» لمن عنده بطاقة وحدها تقول حالة بطاقته', () => {
    expect(read('supabase/functions/leaders-api/capstone.ts')).toMatch(/doc_stage: stage === 'card' \? initiativeStageLabel\('card', cardState\)/);
  });
  it('«البطاقة» في رحلة المشارك لبطاقة المبادرة وحدها: «ملخص مسارك»', () => {
    const src = read('leaders-app/src/screens/Journey.jsx');
    expect(src).toMatch(/<h4>ملخص مسارك<\/h4>/);
    expect(src).not.toMatch(/<h4>بطاقة مسارك<\/h4>/);
  });
});

describe('المرحلة 2: المساران «البطاقة ← الوثيقة»', () => {
  const titles = (t) => t.map((x) => `${x.title}: ${x.label}`);
  it('البطاقة مسودة والوثيقة لم تُقدَّم: الحالي البطاقة', () => {
    const t = initiativeTracks({ card: { state: 'none' }, doc: { status: 'draft' } });
    expect(titles(t)).toEqual([`${TERMS.card}: مسودة`, `${TERMS.capstone}: مسودة`]);
    expect(t.map((x) => x.current)).toEqual([true, false]);
  });
  it('البطاقة معتمدة: مكتملة، والحالي الوثيقة', () => {
    const t = initiativeTracks({ card: { state: 'approved' }, doc: { status: 'draft' } });
    expect(t[0]).toMatchObject({ key: 'card', state: 'approved', label: 'معتمدة', done: true, current: false });
    expect(t[1]).toMatchObject({ key: 'doc', current: true, done: false });
  });
  it('with_document: الوثيقة قُدّمت والبطاقة بانتظار، فالحالي الوثيقة', () => {
    const t = initiativeTracks({ card: { state: 'waiting' }, doc: { status: 'submitted' } });
    expect(t[0]).toMatchObject({ label: 'بانتظار الاعتماد', current: false });
    expect(t[1]).toMatchObject({ label: 'قيد المراجعة', current: true });
  });
  it('من حالة التسليم للإدارة (status) كما من حالة البوابة للمشارك (state)', () => {
    expect(initiativeTracks({ card: { status: 'reviewed' }, doc: { status: 'approved' } }).map((x) => [x.label, x.done, x.current]))
      .toEqual([['معتمدة', true, false], ['معتمدة', true, false]]);
    expect(initiativeTracks({ card: { status: 'returned' }, doc: null })[0].label).toBe('معادة');
  });
  it('بلا فصل بطاقة: الوثيقة وحدها', () => {
    expect(initiativeTracks({ card: null, doc: { status: 'draft' } }).map((x) => x.key)).toEqual(['doc']);
  });
});

describe('المرحلة 2: لافتة «بطاقتك معتمدة، ابدأ وثيقتك»', () => {
  const charter = { key: 'initiative-charter', status: 'reviewed', updated_at: '2026-12-01' };
  const empty = { key: 'problem', status: null, updated_at: null };
  it('تظهر: البطاقة معتمدة والوثيقة مسودة ولا فصل محفوظ غير البطاقة', () => {
    expect(cardNextVisible({ state: 'approved' }, 'draft', [charter, empty])).toBe(true);
    expect(cardNextVisible({ state: 'approved' }, null, [charter, empty])).toBe(true);
  });
  it('تُطوى بعد أول فصل يُحفظ، ولا تظهر قبل الاعتماد أو بعد التقديم', () => {
    expect(cardNextVisible({ state: 'approved' }, 'draft', [charter, { ...empty, updated_at: '2026-12-02' }])).toBe(false);
    expect(cardNextVisible({ state: 'approved' }, 'draft', [charter, { ...empty, status: 'draft' }])).toBe(false);
    expect(cardNextVisible({ state: 'waiting' }, 'draft', [charter, empty])).toBe(false);
    expect(cardNextVisible({ state: 'approved' }, 'submitted', [charter, empty])).toBe(false);
    expect(cardNextVisible(null, 'draft', [empty])).toBe(false);
  });
  it('النص من labels.js، والشاشة تقرأ الدالة الواحدة', () => {
    expect(CARD_NEXT_AR).toMatchObject({ title: 'بطاقتك معتمدة، ابدأ وثيقتك', start: 'ابدأ', next: 'الفصل التالي' });
    const src = read('leaders-app/src/screens/Capstone.jsx');
    expect(src).toMatch(/cardNextVisible\(d\.card, c\.status, d\.sections\)/);
    expect(src).toMatch(/initiativeTracks\(\{ card: d\.card, doc: c, stage \}\)/);
    expect(src).not.toMatch(/بطاقتك معتمدة، ابدأ وثيقتك/);
  });
});
