// مصدر بنك baseline-v4 وpost-v2 يساوي ما في الإنتاج بعد الترحيلات المطبّقة. ترحيل قرينة الطول 20261130800000 غيّر خيارات
// L-K7B في الأداتين على الإنتاج ولم يُحدَّث المصدر، فاحمرّ فحص المحتوى الليلي منذ 2026-12-01 (schema-check.yml، وظيفة content،
// التشغيل 47817028005: «baseline-v4/L-K7B و post-v2/L-K7B مختلف، مُقاس، options»). قرار المالك 2026-12-07: الحي هو المعتمد.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { QUESTION_SOURCES, diffContent, repoContent } from '../content/live.mjs';
import { applyEdits, build, questionEdits } from '../questions/build-v4_3.mjs';

const ROOT = join(__dirname, '../..');
const items = (v) => JSON.parse(readFileSync(join(ROOT, `supabase/content/questions/${v}/items.json`), 'utf8'));
// خيارات L-K7B في الإنتاج: v4.2 بعد الترحيل (خياران طالا، والآخران كما هما لأن نص الترحيل الثالث لا يطابق v4.2)
const LIVE_K7B = [
  { label: 'مكافآت أكبر مرتبطة بأهداف أعلى، يعلنها لكل عضو في بداية كل ربع', score: 0 },
  { label: 'متابعة أدق للانحرافات قبل وقوعها، مع تصحيح فوري لكل تراجع في الأداء', score: 0 },
  { label: 'ربط العمل بمعنى أكبر والاهتمام بنمو كل فرد', score: 4 },
  { label: 'تقليل المتابعة ليشعر الفريق بالثقة', score: 0 },
];

describe('بنك القياس في المستودع يساوي الإنتاج', () => {
  it('L-K7B في baseline-v4 وpost-v2 بخيارات الإنتاج', () => {
    const repo = repoContent();
    const k7b = [...repo.questions.values()].filter((q) => q.code === 'L-K7B' && ['baseline-v4', 'post-v2'].includes(q.instrument));
    expect(k7b.map((q) => q.instrument).sort()).toEqual(['baseline-v4', 'post-v2']);
    for (const q of k7b) expect(q.options).toEqual(LIVE_K7B);
  });

  it('فحص المحتوى الليلي نظيف على إنتاج طُبّق عليه الترحيل: لا فرق في فقرات القياس', () => {
    const before = items('v4.2').filter((q) => ['baseline-v4', 'post-v2'].includes(q.instrument));
    const live = { questions: applyEdits(before).map((q) => ({ ...q, instrument_key: q.instrument })) };
    const diffs = diffContent(live, repoContent()).filter((d) => d.kind === 'question');
    expect(diffs.filter((d) => d.status !== 'same')).toEqual([]);
    expect(diffs.length).toBe(before.length);
  });

  it('v4.3 مولّد من v4.2 والترحيل المطبّق وحده: الفرق L-K7B في الأداتين وخياراتها فقط', () => {
    expect(readFileSync(join(ROOT, 'supabase/content/questions/v4.3/items.json'), 'utf8')).toBe(build());
    const a = items('v4.2'), b = items('v4.3');
    expect(b.length).toBe(a.length);
    const changed = b.filter((q, i) => JSON.stringify(q) !== JSON.stringify(a[i]));
    expect(changed.map((q) => `${q.instrument}/${q.code}`).sort()).toEqual(['baseline-v4/L-K7B', 'post-v2/L-K7B']);
    for (const q of changed) {
      const o = a.find((x) => x.id === q.id);
      expect({ ...q, options: null }).toEqual({ ...o, options: null });
      expect(q.options.map((x) => x.score)).toEqual(o.options.map((x) => x.score)); // المفتاح والدرجات كما هي
    }
    const e = questionEdits();
    expect(e.labels.size).toBe(3);
    expect(e.text_ar.startsWith('قائد يوضح لكل عضو ما المتوقع منه')).toBe(true);
  });

  it('المصدر المقارن لـ baseline-v4 وpost-v2 هو v4.3، وv5 وv6 من مصدريهما', () => {
    expect(QUESTION_SOURCES).toEqual({ 'baseline-v4': 'v4.3', 'post-v2': 'v4.3', 'baseline-v5': 'v5.2', 'post-v3': 'v5.2', 'baseline-v6': 'v6', 'post-v4': 'v6' });
  });
});
