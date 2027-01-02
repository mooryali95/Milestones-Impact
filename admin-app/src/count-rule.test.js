// قاعدة العدد الواحدة (count-ar.js) وقاموس أسماء الإدارة: لا معدود يُصاغ بقاعدة أخرى، ولا اسم متروك يعود إلى شاشة
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { countAr, unitAr } from '../../supabase/functions/leaders-api/count-ar.js';
import { daysAr } from './dates.js';
import { ITEM_KIND_AR, PARTICIPANT_STATUS, QUEUE_KIND_AR } from '../../supabase/functions/leaders-api/labels.js';

const list = (...dirs) => execFileSync('git', ['ls-files', ...dirs], { encoding: 'utf8', cwd: process.cwd() }).split('\n')
  .filter((f) => /\.(js|jsx|ts)$/.test(f) && !/(\.test\.jsx?|_test\.ts)$/.test(f));
const read = (f) => readFileSync(`${process.cwd()}/${f}`, 'utf8');
// السطور المعروضة وحدها: التعليق ليس نصًا على الشاشة
const shown = (s) => s.split('\n').map((l, i) => [i + 1, /^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l) ? '' : l.replace(/\s\/\/ .*$/, '')]);

it('المعدود بعد المئة يتبع آحاده وعشراته', () => {
  const days = (n) => countAr(n, 'يوم واحد', 'يومان', 'أيام', 'يومًا');
  expect([1, 2, 3, 10, 11, 99, 100, 101, 102, 103, 108, 110, 111, 200, 1000, 0].map(days)).toEqual(['يوم واحد', 'يومان', '3 أيام', '10 أيام', '11 يومًا', '99 يومًا',
    '100 يوم', '101 يوم', '102 يوم', '103 أيام', '108 أيام', '110 أيام', '111 يومًا', '200 يوم', '1000 يوم', '0 يوم']);
  expect(daysAr(108)).toBe('108 أيام');
  // الصفة تتبع موصوفها، والظرف يبقى منونًا
  expect(unitAr(100, 'حقول ناقصة', 'حقلًا ناقصًا')).toBe('حقل ناقص');
  expect(unitAr(100, 'جاهزين معًا', 'جاهزًا معًا')).toBe('جاهز معًا');
  for (const [many, hundred] of [['عملًا ينتظر قرارًا', 'عمل ينتظر قرارًا'], ['بابًا آخر متاحًا', 'باب آخر متاح'], ['محددًا، لا يظهرون', 'محدد، لا يظهرون'], ['مشاركة', 'مشاركة']]) expect(unitAr(100, 'x', many)).toBe(hundred);
  expect(unitAr(2.5, 'نقاط', 'نقطة')).toBe('نقطة');
});

it('لا قاعدة عدد ثانية في الإدارة والخادم', () => {
  const bad = [];
  for (const f of list('admin-app/src', 'supabase/functions/leaders-api')) {
    if (f.endsWith('count-ar.js')) continue;
    for (const [n, l] of shown(read(f))) if (/<= 10 \? (`[^`]*|')[^'`]*[\u0600-\u06ff]/.test(l) || /< 11 \? '/.test(l)) bad.push(`${f}:${n}`);
  }
  expect(bad).toEqual([]);
});

it('النسبة بالعلامة العربية في نصوص الإدارة', () => {
  const bad = [];
  for (const f of [...list('admin-app/src'), 'src/lib/AnswersPanel.jsx']) for (const [n, l] of shown(read(f))) {
    // العلامة وحدها في عنصرها (>%<) أو وحدةً لرقم (unit: '%') نص معروض أيضًا
    if (/>%<|unit: '%'|pct\w* = .*\}%`/i.test(l)) bad.push(`${f}:${n}`);
    if (/[\u0600-\u06ff][^'"`<>{}]*(\$\{[^}]*\}|\d+)%(?![0-9A-F]{2})/.test(l.replace(/style=\{\{.*?\}\}/g, '').replace(/'--\w+': `[^`]*`/g, ''))) bad.push(`${f}:${n}`);
  }
  expect(bad).toEqual([]);
});

// الاسم المتروك: ما حلّ محله. «الدفعة» للمجموعة وحدها، والمال «عملية دفع»
const GONE = [[/دفعة مالية|دفعات? معلّقة|دفعة وصل/, 'عملية دفع'], [/قبول المشاركين|طلب(ات)? القبول|اعتماد القبول|اعتماد المشاركين/, 'اعتماد المسار'],
  [/إعادة إرسال الدعوة|إرسال دعوة/, 'أعد الدعوة'], [/رابط الدعوة/, 'رابط التسجيل'], [/القياس القبلي/, 'القياس المبدئي'], [/المتدرب/, 'المشارك'],
  [/>قبول استثنائي|'قبول استثنائي'/, 'اقبل استثناءً']];
it('الأسماء المتروكة لا تعود إلى الإدارة', () => {
  const SEARCH = /^admin-app\/src\/leaders-tabs\.js$/; // كلمات بحث Ctrl K: يُوجد بها القسم باسمه القديم
  const bad = [];
  for (const f of [...list('admin-app/src'), 'supabase/functions/leaders-api/payments-ledger.js', 'supabase/functions/leaders-api/cohort-readiness.js', 'supabase/functions/leaders-api/org-readiness.js',
    'supabase/functions/leaders-api/insight.js', 'supabase/functions/_shared/notify-routing.js', 'supabase/functions/_shared/alert-copy.js', 'supabase/content/library/v1/operator-guide.md']) {
    if (SEARCH.test(f)) continue;
    for (const [n, l] of shown(read(f))) for (const [re, now] of GONE) if (re.test(l)) bad.push(`${f}:${n} ← ${now}`);
  }
  expect(bad).toEqual([]);
});

it('لكل نوع اسم واحد لا يشاركه غيره، ونص الجهة لا يتغير معه', () => {
  for (const names of [Object.values(QUEUE_KIND_AR), Object.values(ITEM_KIND_AR).map((x) => x.name)]) expect(new Set(names).size).toBe(names.length);
  expect(ITEM_KIND_AR.payment_held.name).toBe('عملية دفع معلّقة');
  // هذا القاموس يصل بوابة الجهة وملفاتها، فلا يُعدَّل مع أسماء الإدارة
  expect(PARTICIPANT_STATUS.pending_approval).toBe('بانتظار الاعتماد');
});
