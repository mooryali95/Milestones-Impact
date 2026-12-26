// دليل لوحة السبرنتات: كل ما يقوله السطر يصدّقه محرك اللوحة على برنامج حقيقي من القالب
import { describe, expect, it } from 'vitest';
import fx from '../../leaders-app/src/sprint.fixture.json';
import { boardFixture } from './sprint-board.fixture.js';
import { analyse, boardContext, draftFrom, setCount, setFor, setSettings } from './sprint-board.js';
import { firstTour, guideLines, readFlag, sprintLines, TOUR_KEY, tourSteps, writeFlag } from './sprint-guide.js';

const board = boardFixture(fx);
const ctx = boardContext(board);
const d0 = draftFrom(board);
const lines = (d) => guideLines(d, analyse(d, ctx));
const sum = (d) => Object.values(analyse(d, ctx).counts).reduce((a, b) => a + b, 0);
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); } }; };

describe('سطر كل قرار', () => {
  it('البرنامج من القالب كما هو: على الموصى به، والعدد باسم قالبه', () => {
    const l = lines(d0);
    for (const k of ['unit', 'cap', 'min']) expect(l[k], k).toContain('هذا هو الموصى به.');
    expect(l.count).toContain('أقل نصيب للمشارك 3 وأكثره 5، حسب مستواه. هذا عدد قالب «قيادي متكامل».');
    expect(lines(setCount(d0, ctx, 3)).count).toContain('هذا عدد قالب «مكثف».');
  });
  it('ما خرج عن الموصى به يُذكر رقمه، والأثر من المسودة المفتوحة', () => {
    const l = lines(setSettings(setCount(d0, ctx, 4), { cap: 6, min: 2, unit: 'محطة' }));
    expect(l.count).toContain('للمقارنة: 5 في قالب «قيادي متكامل» و3 في قالب «مكثف».');
    expect(l.cap).toContain('ساعات كل محطة ضمن السقف');
    expect(l.cap).toContain('الموصى به 4.5');
    expect(l.min).toContain('الموصى به 3.');
    expect(l.unit).toContain('الموصى به «سبرنت».');
  });
  it('العدد أقل من الحد الأدنى: كل مشارك يتلقى العدد كله، ولا يُقال إنه لا ينزل عنه', () => {
    const d = setCount(d0, ctx, 2);
    expect(new Set(Object.values(analyse(d, ctx).counts))).toEqual(new Set([2]));
    expect(lines(d).count).toContain('نصيب كل مشارك: سبرنتان.');
    expect(lines(d).min).toBe('العدد كله أقل من هذا الحد، فيتلقى كل مشارك العدد كله.');
  });
  it('السقف يُحسب منه النصيب، ولا يغيّره والمتلقون باليد', () => {
    expect(sum(setSettings(d0, { cap: 9 }))).not.toBe(sum(d0));
    const hand = setFor(d0, ctx, d0.sprints[4].uid, null);
    expect(hand.settings.auto).toBe(false);
    expect(sum(setSettings(hand, { cap: 9 }))).toBe(sum(hand));
    expect(sum(setSettings(hand, { min: 5 }))).toBe(sum(hand));
    expect(lines(hand).cap).toContain('المتلقون محددون باليد');
    expect(lines(hand).min).toContain('المتلقون محددون باليد');
  });
  it('قرارات السبرنت والجولة باسم الوحدة، وبلا شرطات', () => {
    const d = setSettings(d0, { unit: 'محطة' });
    expect(tourSteps(d, false)[0].text).toContain('المحطات');
    expect(sprintLines(d).find((x) => x.key === 'mix')?.text).toContain('كل محطة');
    const all = [...Object.values(lines(d)), ...sprintLines(d).map((x) => x.text), ...[true, false].flatMap((p) => tourSteps(d, p).map((x) => x.text))];
    for (const t of all) expect(t).not.toMatch(/[-–—]/);
  });
});

describe('الجولة مرة واحدة', () => {
  it('تظهر أول مرة وحدها، ثم لا تعود', () => {
    const s = memory();
    expect(firstTour(s)).toBe(true);
    expect(readFlag(TOUR_KEY, s)).toBe(true);
    expect(firstTour(s)).toBe(false);
  });
  it('تخزين محجوب: لا تظهر، فلا تعود مع كل فتح', () => {
    const no = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(firstTour(no)).toBe(false);
    expect(writeFlag('k', true, no)).toBe(false);
  });
});
