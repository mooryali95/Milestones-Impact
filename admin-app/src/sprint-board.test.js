// لوحة السبرنتات: كل عملية وتراجعها، وبقاء المعرّفات عند تغيير العدد، وما يراه كل مسار، وجسم الحفظ (على البرنامج الافتراضي ومحتواه)
import { describe, expect, it } from 'vitest';
import fx from '../../leaders-app/src/sprint.fixture.json';
import { boardFixture, savedBoard } from './sprint-board.fixture.js';
import {
  addRefusal, addSprint, afterSave, analyse, autoTitle, around, arranged, boardContext, draftFrom, duplicateSprint, emptySprint, fixIssue, homeOf, itemBy, libraryOf, lighten, marksAt, minutesOf, moveSprint, nudge, patchItem, patchSprint,
  payloadOf, place, pushHistory, redo, refusal, removeRefusal, removeSprint, sameContent, setCount, spanOf, setFor, setSettings, signature, SPRINT_MAX, sprintName, startHistory, TRACK_KEYS, toTracksAr, trackView, undo, unitCount,
} from './sprint-board.js';

const open = (o) => { const b = boardFixture(fx, o); const ctx = boardContext(b); return { b, ctx, d: draftFrom(b) }; };
const reads = (d) => d.sprints.flatMap((s) => s.reads);
const items = (d) => d.sprints.flatMap((s) => s.items);
const ids = (d) => items(d).map((x) => x.id).filter(Boolean).sort();
const keys = (d) => d.sprints.map((s) => s.key);
const coach = (d) => items(d).filter((x) => x.kind === 'coaching').map((x) => x.config.sessions_required);
const modelItem = (d, key) => items(d).find((x) => x.kind === 'model' && x.config.model_key === key);

describe('المسودة من رد الخادم', () => {
  const { ctx, d } = open();
  it('خمسة سبرنتات بأبوابها وفصولها، بلا خطأ، والعدد كما يحسبه المحرك', () => {
    const an = analyse(d, ctx);
    expect(d.sprints.map((s) => s.title_ar)).toEqual(['الجدوى', 'البناء', 'الضبط', 'الصمود', 'الدفاع']);
    expect(new Set(reads(d)).size).toBe(27);
    expect(an.errors).toEqual([]);
    expect(an.spread.map(([n]) => n)).toEqual([3, 4, 5]);
    expect(an.fors.slice(0, 3)).toEqual([null, null, null]);
    expect(d.settings).toEqual({ unit: 'سبرنت', cap: 4.5, min: 3, auto: true });
  });
  it('الحفظ بلا تعديل يعيد التوزيع نفسه: المفاتيح والمعرّفات والمتلقون', () => {
    const { b } = open();
    const p = payloadOf(d, ctx);
    expect(p.sprints.map((s) => s.key)).toEqual(b.stages.filter((s) => s.rules.sprint).map((s) => s.key));
    expect(p.sprints.map((s) => s.for)).toEqual(b.stages.filter((s) => s.rules.sprint).map((s) => s.rules.sprint.for || null));
    expect(p.sprints.flatMap((s) => s.items).every((x) => x.id && x.kind && x.title_ar)).toBe(true);
    expect(p.sprints.flatMap((s) => s.items).some((x) => 'uid' in x || 'code' in x)).toBe(false);
  });
  it('المراحل حول التأهيل: القبول ويوم الختام وما بعده والخدمات', () => {
    const a = around(ctx.stages);
    expect(a.admission.map((s) => s.key)).toEqual(['profile', 'assessment', 'approval']);
    expect(a.after[0].title_ar).toBe('يوم الختام');
    expect(a.service).toHaveLength(1);
  });
});

describe('المدة كلها، والمعلم، وسؤال التوزيع', () => {
  it('المدة من أقصر مسار إلى أطوله، ومدة المسار المعروض وحدها', () => {
    const { ctx, d } = open();
    const an = analyse(d, ctx);
    const days = (n) => d.sprints.slice(0, n).reduce((a, s) => a + s.duration_days, 0);
    expect(spanOf(d, an)).toMatch(/^من \d+ إلى \d+ (أسابيع|أسبوعًا)$/);
    expect(spanOf(d, an, 'M3I3L3')).toBe(`${days(5) / 7} أسابيع`);
  });
  it('ما وزّعته اللوحة لا يُسأل عنه، وما نُقل باليد يُسأل عنه حتى يُوزع من جديد', () => {
    const { ctx, d } = open();
    expect(arranged(d, ctx)).toBe(false);
    expect(arranged(setCount(d, ctx, 7), ctx)).toBe(false);
    expect(arranged(setCount(setCount(d, ctx, 7), ctx, 3), ctx)).toBe(false);
    const doc = d.sprints[0].items.find((x) => x.kind === 'model');
    const moved = place(d, ctx, { type: 'item', uid: doc.uid }, d.sprints[1].uid);
    expect(arranged(moved, ctx)).toBe(true);
    expect(arranged(setCount(moved, ctx, 5), ctx)).toBe(false);
    // والترتيب داخل السبرنت من عمل اليد أيضًا
    const inside = { ...d, sprints: d.sprints.map((s, i) => (i === 1 ? { ...s, reads: [...s.reads].reverse() } : s)) };
    expect(d.sprints[1].reads.length).toBeGreaterThan(1);
    expect(arranged(inside, ctx)).toBe(true);
    expect(arranged({ ...d, sprints: [] }, ctx)).toBe(false);
  });
  it('رأي السابقين عن المحتوى المحفوظ وحده: لا يبقى على سبرنت تبدّل محتواه، قبل الحفظ ولا بعده', () => {
    const { b, ctx, d } = open();
    const k = d.sprints[1].key, seven = setCount(d, ctx, 7);
    expect(sameContent(d, d.sprints[1])).toBe(true);
    expect(sameContent(d, { ...d.sprints[1], title_ar: 'اسم آخر', reads: [...d.sprints[1].reads].reverse() })).toBe(true);
    expect(sameContent(d, seven.sprints.find((s) => s.key === k))).toBe(false);
    const pulse = Object.fromEntries(d.sprints.map((s) => [s.key, { useful: { n: 5, share: 'most' }, hours: null }]));
    const board = { ...b, pulse }, gone = d.sprints[0].items.find((x) => x.kind === 'model').id;
    const after = afterSave(board, { stamp: 'x', stages: b.stages, requirements: b.requirements.filter((r) => r.id !== gone) });
    expect(after.pulse[d.sprints[0].key]).toBeUndefined();
    expect(after.pulse[k]).toEqual(pulse[k]);
  });
  it('المعلم لسبرنته بمفتاحه، والجديد بلا معلم', () => {
    const b = { milestones: [{ id: 'm', stage_key: 'a', title_ar: 'قرار الجدوى' }] };
    expect(marksAt(b, 'a')).toEqual(['قرار الجدوى']);
    expect(marksAt(b, null)).toEqual([]);
    expect(marksAt({}, 'a')).toEqual([]);
  });
});

describe('تغيير العدد', () => {
  it('5 ثم 3 ثم 7 ثم 5: لا باب ولا فصل ولا صف محفوظ يضيع، والسبرنتات تستعيد مفاتيحها', () => {
    const { ctx, d } = open();
    const at3 = setCount(d, ctx, 3);
    const at7 = setCount(at3, ctx, 7);
    const back = setCount(at7, ctx, 5);
    for (const [x, n] of [[at3, 3], [at7, 7], [back, 5]]) {
      expect(x.sprints).toHaveLength(n);
      expect(reads(x).slice().sort()).toEqual(reads(d).slice().sort());
      for (const id of ids(d)) expect(ids(x)).toContain(id);
      expect(new Set(ids(x)).size).toBe(ids(x).length);
      expect(coach(x).reduce((a, b) => a + b, 0)).toBe(7);
      expect(analyse(x, ctx).errors).toEqual([]);
      expect(new Set(x.sprints.map((s) => s.title_ar)).size).toBe(n);
    }
    expect(keys(at3)).toEqual(keys(d).slice(0, 3));
    expect(keys(at7).slice(0, 5)).toEqual(keys(d));
    expect(keys(at7).slice(5)).toEqual([null, null]);
    expect(keys(back)).toEqual(keys(d));
    expect(ids(back)).toEqual(ids(d));
    // الخمسة تعود بأسمائها ومحتواها كما كانت
    expect(back.sprints.map((s) => [s.title_ar, s.ask, [...s.reads].sort(), s.items.filter((x) => x.kind === 'model').map((x) => x.id).sort()]))
      .toEqual(d.sprints.map((s) => [s.title_ar, s.ask, [...s.reads].sort(), s.items.filter((x) => x.kind === 'model').map((x) => x.id).sort()]));
    expect(coach(back)).toEqual(coach(d));
  });
  it('كل عدد من 1 إلى 12 بلا سبرنت فارغ ولا خطأ', () => {
    const { ctx, d } = open();
    for (let n = 1; n <= SPRINT_MAX; n++) {
      const x = setCount(d, ctx, n);
      expect(x.sprints).toHaveLength(n);
      expect(analyse(x, ctx).errors, String(n)).toEqual([]);
      for (const id of ids(d)) expect(ids(x)).toContain(id);
    }
  });
  it('ما كتبه المدير يبقى: الاسم والسؤال والباب الذي أخرجه', () => {
    const { ctx, d } = open();
    const out = reads(d)[0];
    let x = patchSprint(d, d.sprints[0].uid, { title_ar: 'انطلاقتي', ask: 'من أين نبدأ؟' });
    x = place(x, ctx, { type: 'read', key: out }, null);
    x = setCount(x, ctx, 4);
    expect(x.sprints[0].title_ar).toBe('انطلاقتي');
    expect(x.sprints[0].ask).toBe('من أين نبدأ؟');
    expect(reads(x)).not.toContain(out);
  });
  it('الفارغ: سبرنتات فارغة بأسمائها، والتوزيع لا يضيف ما لم يضعه المدير', () => {
    const { ctx, d } = open({ template: 'blank' });
    const x = setCount(d, ctx, 5);
    expect(x.sprints).toHaveLength(5);
    expect(reads(x)).toEqual([]);
    expect(analyse(x, ctx).errors.filter((e) => e.code === 'empty')).toHaveLength(5);
  });
  it('بعد حفظ العدد الأصغر ثم زيادته: الفصول بصفوفها نفسها', () => {
    const { b, ctx, d } = open();
    const saved = savedBoard(b, payloadOf(setCount(d, ctx, 3), ctx));
    const ctx2 = boardContext(saved);
    const d2 = draftFrom(saved);
    expect(d2.sprints).toHaveLength(3);
    const x = setCount(d2, ctx2, 5);
    for (const id of ids(d)) expect(ids(x)).toContain(id);
  });
});

describe('عمليات السبرنت', () => {
  const { ctx, d } = open();
  const [s1, s2, s3] = d.sprints;
  it('إضافة في أي موضع، وعند الحد رفض بسببه وحله', () => {
    const x = addSprint(d, 1);
    expect(x.sprints).toHaveLength(6);
    expect(x.sprints[1]).toMatchObject({ key: null, title_ar: 'سبرنت 2', duration_days: 14 });
    expect(x.sprints[2].uid).toBe(s2.uid);
    let full = d;
    while (full.sprints.length < SPRINT_MAX) full = addSprint(full);
    expect(addSprint(full)).toBe(full);
    expect(addRefusal(d)).toBe(null);
    expect(addRefusal(full).fixes[0].label).toContain('ادمج الأخير');
  });
  it('نسخ البنية: المدة والمكونات المتكررة بلا أبواب ولا فصول، وبلا معرّفات محفوظة', () => {
    const x = duplicateSprint(patchSprint(d, s1.uid, { duration_days: 21 }), s1.uid);
    const c = x.sprints[1];
    expect(c.duration_days).toBe(21);
    expect(c.reads).toEqual([]);
    expect(c.items.map((i) => i.kind)).toEqual(expect.arrayContaining(['workshop', 'coaching']));
    expect(c.items.every((i) => i.id === null && !['model', 'lab'].includes(i.kind))).toBe(true);
    expect(ids(x)).toEqual(ids(d));
  });
  it('الحذف: إلى الجار بلا فقد، أو إلى المكتبة ويبقى ما يحسمه النظام', () => {
    const near = removeSprint(d, s2.uid, 'near');
    expect(near.sprints).toHaveLength(4);
    expect(near.sprints[0].reads).toEqual([...s1.reads, ...s2.reads]);
    expect(ids(near)).toEqual(ids(d));
    const first = removeSprint(d, s1.uid, 'near');
    expect(first.sprints[0].uid).toBe(s2.uid);
    expect(first.sprints[0].reads).toEqual([...s1.reads, ...s2.reads]);
    const lib = removeSprint(d, s1.uid, 'library');
    expect(libraryOf(lib, ctx).reads.map((r) => r.key).sort()).toEqual([...s1.reads].sort());
    expect(items(lib).some((i) => i.code === 'T-360')).toBe(true);
    const one = setCount(d, ctx, 1);
    expect(removeSprint(one, one.sprints[0].uid)).toBe(one);
    expect(removeRefusal(one).fixes).toHaveLength(1);
    expect(emptySprint(one, one.sprints[0].uid).sprints[0].reads).toEqual([]);
  });
  it('الترتيب والاسم والسؤال والمدة', () => {
    expect(moveSprint(d, s1.uid, 2).sprints.map((s) => s.uid).slice(0, 3)).toEqual([s2.uid, s3.uid, s1.uid]);
    expect(moveSprint(d, s1.uid, 0)).toBe(d);
    expect(patchSprint(d, s1.uid, { title_ar: 'بداية' }).sprints[0].title_ar).toBe('بداية');
    expect(patchSprint(d, s1.uid, { title_ar: s1.title_ar })).toBe(d);
    expect(d.sprints[0].title_ar).toBe('الجدوى');
  });
  it('اسم الوحدة للبرنامج كله: ما سُمّي بالرقم يتبعه، وما كتبه المدير يبقى', () => {
    const x = setSettings(addSprint(d), { unit: 'دورة' });
    expect(x.sprints[5].title_ar).toBe('دورة 6');
    expect(x.sprints[0].title_ar).toBe('الجدوى');
    expect(payloadOf(x, ctx).settings.unit).toBe('دورة');
    expect([unitCount(1, 'سبرنت'), unitCount(2, 'دورة'), unitCount(5, 'محطة'), unitCount(12, 'سبرنت'), unitCount(3, 'رحلة')]).toEqual(['سبرنت واحد', 'دورتان', '5 محطات', '12 سبرنت', '3 رحلات']);
  });
});

describe('المتلقون', () => {
  const { ctx, d } = open();
  it('اليدوي يغيّر ما اختير وحده، والجميع قائمة غائبة، والعودة إلى التلقائي', () => {
    const last = d.sprints[4];
    const before = analyse(d, ctx).fors;
    const x = setFor(d, ctx, last.uid, ['M3I3L3', 'M1I1L1']);
    expect(x.settings.auto).toBe(false);
    expect(x.sprints[4].for).toEqual(['M1I1L1', 'M3I3L3']);
    expect(x.sprints[3].for).toEqual(before[3]);
    expect(setFor(x, ctx, last.uid, TRACK_KEYS).sprints[4].for).toBe(null);
    expect(setFor(x, ctx, last.uid, null).sprints[4].for).toBe(null);
    expect(analyse(setFor(x, ctx, last.uid, 'auto'), ctx).fors).toEqual(before);
  });
  it('الحد وأقل عدد يغيّران التوزيع فورًا', () => {
    const wide = analyse(setSettings(d, { cap: 40, min: 5 }), ctx);
    expect(wide.spread).toEqual([[5, 27]]);
  });
  it('تعطيل التلقائي يبقي كل سبرنت لمن كان يتلقاه', () => {
    const { fors } = analyse(d, ctx);
    expect(analyse(setSettings(d, { auto: false }, fors), ctx).fors).toEqual(fors);
  });
});

describe('المكونات', () => {
  const { ctx, d } = open();
  const [s1, s2] = d.sprints;
  it('الباب ينتقل ولا يتكرر، ويدخل في موضعه من الكتاب', () => {
    const id = s2.reads[0];
    const x = place(d, ctx, { type: 'read', key: id }, s1.uid);
    expect(x.sprints[0].reads).toContain(id);
    expect(x.sprints[1].reads).not.toContain(id);
    expect(homeOf(x, { type: 'read', key: id })).toBe(s1.uid);
    const order = place(x, ctx, { type: 'read', key: s1.reads[0] }, s1.uid).sprints[0].reads;
    expect(order[0]).toBe(s1.reads[0]);
    const all = place(d, ctx, { type: 'stack', uid: s2.uid }, s1.uid);
    expect(all.sprints[1].reads).toEqual([]);
    expect(all.sprints[0].reads).toHaveLength(s1.reads.length + s2.reads.length);
  });
  it('الفصل إلى المكتبة ثم منها يعود بصفه المحفوظ', () => {
    const doc = modelItem(d, 'wbs');
    const out = place(d, ctx, { type: 'item', uid: doc.uid }, null);
    const entry = libraryOf(out, ctx).docs.find((x) => x.key === 'wbs');
    expect(entry).toBeTruthy();
    expect(analyse(out, ctx).issues.find((x) => x.code === 'unplaced_docs').msg).toContain('فصل واحد');
    const back = place(out, ctx, entry, s1.uid);
    expect(modelItem(back, 'wbs').id).toBe(doc.id);
    expect(libraryOf(back, ctx).docs.some((x) => x.key === 'wbs')).toBe(false);
  });
  it('المكتبة بلا ما هو في مراحل أخرى، وما أُخرج يعود بمعرّفه', () => {
    expect(libraryOf(d, ctx).docs.some((x) => ['impact-report', 'transformation-story'].includes(x.key))).toBe(false);
    const day = s1.items.find((x) => x.kind === 'workshop');
    const out = place(d, ctx, { type: 'item', uid: day.uid }, null);
    const gone = libraryOf(out, ctx).gone.find((x) => x.key === day.id);
    expect(place(out, ctx, gone, s2.uid).sprints[1].items.some((x) => x.id === day.id)).toBe(true);
  });
  it('كل نوع يُضاف بإعداده، والجلسات بعددها', () => {
    for (const kind of ['workshop', 'coaching', 'upload', 'survey', 'check', 'video', 'meeting']) {
      const x = place(d, ctx, { type: 'part', key: kind }, s1.uid);
      expect(x.sprints[0].items.filter((i) => i.kind === kind && !i.id)).toHaveLength(1);
    }
    const x = place(d, ctx, { type: 'part', key: 'coaching', init: { title_ar: 'مرافقة', config: { sessions_required: 3 } } }, s1.uid);
    expect(x.sprints[0].items.find((i) => i.title_ar === 'مرافقة').config.sessions_required).toBe(3);
    const lab = libraryOf(d, ctx).labs[0];
    const y = place(d, ctx, lab, s1.uid);
    expect(y.sprints[0].items.find((i) => i.kind === 'lab' && i.config.lab_key === lab.key)).toMatchObject({ required: false, id: null });
  });
  it('التحرير لا يمس المعرّف، والترتيب داخل الفعل نفسه', () => {
    const it0 = s1.items[0];
    const x = patchItem(d, it0.uid, { title_ar: 'اسم آخر', required: false, id: 'zz' });
    expect(itemBy(x, it0.uid)).toMatchObject({ title_ar: 'اسم آخر', required: false, id: it0.id });
    const docs = s1.items.filter((i) => i.kind === 'model');
    const y = nudge(d, { type: 'item', uid: docs[1].uid }, -1);
    expect(y.sprints[0].items.filter((i) => i.kind === 'model').map((i) => i.uid)).toEqual([docs[1].uid, docs[0].uid, ...docs.slice(2).map((i) => i.uid)]);
    expect(nudge(d, { type: 'item', uid: docs[0].uid }, -1)).toBe(d);
    const z = place(d, ctx, { type: 'item', uid: docs[2].uid }, s1.uid, docs[0].uid);
    expect(z.sprints[0].items.filter((i) => i.kind === 'model')[0].uid).toBe(docs[2].uid);
    expect(nudge(d, { type: 'read', key: s1.reads[0] }, 1).sprints[0].reads[1]).toBe(s1.reads[0]);
  });
});

describe('الرفض بسببه وحله', () => {
  const { ctx, d } = open();
  const an = analyse(d, ctx);
  it('اليوم الحي فيما لا يصل الجميع: ضعه في آخر مشترك أو هنا لمن يتلقاه', () => {
    const day = d.sprints[0].items.find((x) => x.kind === 'workshop');
    const r = refusal(d, ctx, an, { type: 'item', uid: day.uid }, d.sprints[4].uid);
    expect(r.no).toMatch(/لا يصل \d+ مسارًا من 27/);
    expect(r.fixes[0]).toMatchObject({ to: d.sprints[2].uid });
    expect(r.fixes[1].force).toBe(true);
    expect(refusal(d, ctx, an, { type: 'part', key: 'workshop' }, d.sprints[4].uid).no).toBeTruthy();
    expect(refusal(d, ctx, an, { type: 'item', uid: day.uid }, d.sprints[1].uid)).toEqual({});
  });
  it('القبول وما بعد التأهيل، وما يحسمه النظام: لكل منها حل', () => {
    const doc = { type: 'item', uid: modelItem(d, 'wbs').uid };
    for (const to of ['admission', 'impact']) expect(refusal(d, ctx, an, doc, to).fixes[0].to).toBeTruthy();
    const sys = items(d).find((x) => x.code === 'T-360');
    expect(refusal(d, ctx, an, { type: 'item', uid: sys.uid }, null).fixes[0].sheet).toBe(true);
    expect(refusal(d, ctx, an, doc, null)).toEqual({});
  });
});

describe('إصلاح الملاحظات', () => {
  it('المكرر والفارغ ومن لا يتلقى وما خرج، كل منها بنقرة', () => {
    const { ctx, d } = open();
    const issue = (x, code) => analyse(x, ctx).issues.find((i) => i.code === code);
    const dup = structuredClone(d);
    dup.sprints[1].reads.push(dup.sprints[0].reads[0]);
    dup.sprints[1].items.push({ ...dup.sprints[0].items.find((x) => x.kind === 'model'), uid: 'zz', id: null });
    expect(analyse(fixIssue(dup, ctx, issue(dup, 'duplicate')), ctx).errors).toEqual([]);
    const empty = addSprint(d);
    expect(fixIssue(empty, ctx, issue(empty, 'empty')).sprints).toHaveLength(5);
    const nobody = structuredClone(setFor(d, ctx, d.sprints[4].uid, ['M1I1L1']));
    nobody.sprints[4].for = [];
    expect(fixIssue(nobody, ctx, issue(nobody, 'nobody')).sprints[4].for).toBe(null);
    let out = place(d, ctx, { type: 'stack', uid: d.sprints[1].uid }, null);
    out = place(out, ctx, { type: 'item', uid: modelItem(out, 'wbs').uid }, null);
    expect([...fixIssue(out, ctx, issue(out, 'unplaced')).sprints[1].reads].sort()).toEqual([...d.sprints[1].reads].sort());
    expect(homeOf(fixIssue(out, ctx, issue(out, 'unplaced_docs')), { type: 'item', uid: modelItem(fixIssue(out, ctx, issue(out, 'unplaced_docs')), 'wbs').uid })).toBe(d.sprints[1].uid);
  });
});

describe('ما يراه المسار', () => {
  const { ctx, d } = open();
  const an = analyse(d, ctx);
  it('لكل مسار من الـ27: عدده، وكل ما يخصه مرة واحدة، ولا شيء مما لا يخصه', () => {
    for (const k of TRACK_KEYS) {
      const v = trackView(d, ctx, an, k);
      const on = [...v.sprints.values()].filter((s) => s.on);
      expect(on).toHaveLength(an.counts[k]);
      expect(on.flatMap((s) => s.reads.map((r) => r.id)).sort()).toEqual(Object.keys(fx.loads[k].read).sort());
      expect(on.reduce((a, s) => a + s.hours, 0)).toBeCloseTo(v.hours, 6);
    }
  });
  it('المنضم يُذكر مصدره، والدقائق للمسار أو لأثقله', () => {
    const v = trackView(d, ctx, an, 'M1I1L1');
    const folded = [...v.sprints.values()].flatMap((s) => [...s.reads, ...s.items]).filter((x) => x.from);
    expect(folded.length).toBeGreaterThan(0);
    expect(minutesOf(ctx, 'model', 'wbs', 'M1I1L1')).toBe(null);
    expect(minutesOf(ctx, 'model', 'wbs')).toBe(Math.max(...TRACK_KEYS.map((k) => fx.loads[k].write.wbs || 0)));
  });
});

describe('التراجع والإعادة', () => {
  it('كل عملية تُتراجع إلى المسودة نفسها، والإعادة تعيدها، وعملية جديدة تمسح الإعادة', () => {
    const { ctx, d } = open();
    const doc = { type: 'item', uid: modelItem(d, 'wbs').uid };
    const ops = [
      (x) => addSprint(x, 2), (x) => duplicateSprint(x, x.sprints[0].uid), (x) => removeSprint(x, x.sprints[1].uid, 'near'), (x) => removeSprint(x, x.sprints[1].uid, 'library'),
      (x) => moveSprint(x, x.sprints[0].uid, 2), (x) => patchSprint(x, x.sprints[0].uid, { title_ar: 'أول' }), (x) => setCount(x, ctx, 3), (x) => setSettings(x, { unit: 'محطة' }),
      (x) => setFor(x, ctx, x.sprints[0].uid, ['M1I1L1']), (x) => place(x, ctx, doc, x.sprints[0].uid), (x) => place(x, ctx, doc, null), (x) => patchItem(x, doc.uid, { required: false }),
      (x) => place(x, ctx, { type: 'part', key: 'survey' }, x.sprints[0].uid),
    ];
    for (const op of ops) {
      const before = signature(d, ctx);
      const h = pushHistory(startHistory(d), op(d));
      expect(signature(h.now, ctx)).not.toBe(before);
      expect(signature(d, ctx)).toBe(before);       // المسودة القديمة لا تُمس
      const u = undo(h);
      expect(u.now).toBe(d);
      expect(redo(u).now).toBe(h.now);
      expect(pushHistory(u, addSprint(d)).next).toEqual([]);
    }
    const h = startHistory(d);
    expect(undo(h)).toBe(h);
    expect(pushHistory(h, d)).toBe(h);
  });
});

describe('جسم الحفظ', () => {
  it('الجديد بلا معرّف، والاسم مقصوص، والقائمة بترتيب اللوحة', () => {
    const { ctx, d } = open();
    let x = addSprint(d, 0, { title_ar: '  تهيئة ' });
    x = place(x, ctx, { type: 'part', key: 'upload' }, x.sprints[0].uid);
    const p = payloadOf(x, ctx);
    expect(p.sprints[0]).toMatchObject({ key: null, title_ar: 'تهيئة', reads: [] });
    expect(p.sprints[0].items).toEqual([{ id: null, kind: 'upload', title_ar: 'رفع ملف', required: true, config: {}, dimension: null, level: null, needs_review: false, help_ar: null }]);
    expect(sprintName(x, 1)).toBe('الجدوى');
  });
});

describe('ما كشفته التجربة بالتطبيق الحقيقي على خادم حقيقي', () => {
  it('بعد الحفظ تُقرأ الإعدادات من الصفوف المحفوظة: لا يعود اسم الوحدة ولا السقف القديم مع الحفظ التالي', () => {
    const { b, ctx, d } = open();
    const x = setSettings(d, { unit: 'محطة', cap: 6, min: 2 });
    const { stages, requirements, stamp } = savedBoard(b, payloadOf(x, ctx));
    const next = afterSave(b, { stamp, stages, requirements });   // رد admin.sprint-save لا يحمل الإعدادات
    expect(draftFrom(next).settings).toEqual({ unit: 'محطة', cap: 6, min: 2, auto: true });
    expect(payloadOf(patchSprint(draftFrom(next), draftFrom(next).sprints[0].uid, { ask: 'لماذا؟' }), boardContext(next)).settings.unit).toBe('محطة');
  });
  it('تغيير العدد ثم الرجوع إليه يعيد «محفوظ»، والترتيب داخل القسم الواحد تعديل', () => {
    const { ctx, d } = open();
    expect(signature(setCount(setCount(d, ctx, 4), ctx, 5), ctx)).toBe(signature(d, ctx));
    const docs = d.sprints[0].items.filter((x) => x.kind === 'model');
    expect(signature(nudge(d, { type: 'item', uid: docs[0].uid }, 1), ctx)).not.toBe(signature(d, ctx));
  });
  it('تخفيف الثقيل: عدد يكفي فعلًا، ومخرج بالسقف حين لا يكفي أي عدد', () => {
    const { ctx, d } = open({ template: 'blank', count: 1 });
    let x = d;
    for (const fix of ['place', 'place_docs']) x = fixIssue(x, ctx, { fix });
    const heavy = (y) => analyse(y, ctx).issues.filter((i) => i.code === 'heavy').length;
    const to = lighten(x, ctx);
    expect(heavy(setCount(x, ctx, to.count))).toBe(0);
    expect(heavy(setCount(x, ctx, to.count - 1))).toBeGreaterThan(0);
    const tight = setSettings(x, { cap: 0.5 });
    const out = lighten(tight, ctx);
    expect(heavy(setSettings(tight, { cap: out.cap }))).toBe(0);
  });
  it('الاسم الذي وضعته اللوحة يُعرف، والمعدود مجرورًا', () => {
    expect([autoTitle('سبرنت 2', 'سبرنت'), autoTitle('البناء 2', 'سبرنت'), autoTitle('سبرنت البناء', 'سبرنت')]).toEqual([true, false, false]);
    expect([1, 2, 7, 12].map(toTracksAr)).toEqual(['لمسار واحد', 'لمسارين', 'لـ7 مسارات', 'لـ12 مسارًا']);
  });
});
