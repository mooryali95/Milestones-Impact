import { describe, expect, it } from 'vitest';
import { cbmCheck, topicIssues } from '../../supabase/functions/leaders-api/katon.js';
import { firstTab, gap, GROUPS, katonSay, stancesLine, thresholdsSay, topicLine, verdictsLine } from './katon-view.js';

const S = (key, text_ar = 'نص جملة كاملة') => ({ key, text_ar, answers: 0 });
const T = (status, sentences) => ({ status, sentences, issues: topicIssues(sentences) });
const full = [S('true'), S('true'), S('false'), S('false')], few = [S('true'), S('false')], cue = [S('true'), S('false'), S('false', 'المعلم مهمة تُنجز فقط')];
const flat = (t) => t.replace(/\u00a0/g, ' ');

describe('جملة صدر البنك', () => {
  it('ما ينتظر النشر وما ينقصه', () => {
    expect(katonSay([T('draft', full), T('draft', full), T('draft', few), T('published', full)])).toBe('3 موضوعات تنتظر النشر، وواحد منها ناقص الجمل');
    expect(katonSay([T('draft', full)])).toBe('موضوع واحد ينتظر النشر');
    expect(katonSay([T('draft', few)])).toBe('موضوع واحد ينتظر النشر، وهو ناقص الجمل');
    expect(katonSay([T('draft', few), T('draft', few)])).toBe('موضوعان ينتظران النشر، وكلاهما ناقص الجمل');
    expect(katonSay([T('draft', few), T('draft', few), T('draft', full)])).toBe('3 موضوعات تنتظر النشر، واثنان منها ناقصا الجمل');
  });
  it('الصياغة ليست نقصًا في الجمل', () => {
    expect([full, few, cue].map((s) => gap(T('draft', s)))).toEqual([null, 'short', 'wording']);
    expect(katonSay([T('draft', cue), T('draft', full)])).toBe('موضوعان ينتظران النشر، وواحد منهما يحتاج إكمالًا');
  });
  it('بلا مسودات، وبلا منشور، وبلا موضوعات', () => {
    expect(katonSay([T('published', full), T('published', full)])).toBe('موضوعان منشوران، ولا مسودة تنتظر');
    expect(katonSay([T('archived', full)])).toBe('لا موضوع منشورًا الآن، والمؤرشف موضوع واحد');
    expect(katonSay([])).toBe('لا موضوعات في البنك بعد');
  });
});

it('التبويب الأول ما فيه موضوع، والحال غير المعروفة مسودة لا تضيع', () => {
  expect(firstTab([T('archived', full)])).toBe('off');
  expect(firstTab([])).toBe('draft');
  expect(GROUPS.filter(([, , test]) => test({ status: 'x' })).map(([k]) => k)).toEqual(['draft']);
});

it('سطر الموضوع بما وصل وحده', () => {
  expect(topicLine({})).toBe('');
  expect(flat(topicLine({ dimension: 'milestone', sentences: [{ ...S('false'), answers: 12 }, S('true')], source: 'ملف 2-3' }))).toBe('إدارة المشروعات، جملة واحدة خاطئة، 12 إجابة، ملف 2-\u20603');
  expect(topicLine({ sentences: [S('true')] })).toBe('بلا جملة خاطئة');
});

it('الأحكام كلمات بلا رموز، وما لم يُختر لا يُذكر', () => {
  expect(flat(verdictsLine({ true1: 1, true2: 0, true3: 4, false2: 2, none: 3 }))).toBe('حكموا بأنها صحيحة 5 (أرجّح 1، متيقن 4)، خاطئة 2 (واثق 2)، بلا حكم 3');
  expect(flat(verdictsLine({ none: 3 }))).toBe('بلا حكم 3');
  expect(verdictsLine(undefined)).toBe('');
  expect(flat(stancesLine({ question: 2, idea: 0 }, [{ key: 'question', ar: 'لدي سؤال' }, { key: 'idea', ar: 'لدي فكرة' }]))).toBe('لدي سؤال 2');
  expect(stancesLine({ question: 2 }, undefined)).toBe('');
});

it('متى تربح كل درجة: من التقاطع، وجدول غير سليم لا يُقال عنه رقم', () => {
  expect(thresholdsSay(cbmCheck(null))).toBe('يكسب «واثق» أكثر من «أرجّح» حين يكون توقع الصواب فوق 67٪، ويكسب «متيقن» أكثر منهما فوق 80٪.');
  expect(thresholdsSay(cbmCheck({ right: { 1: 1, 2: 2, 3: 3 }, wrong: { 1: 0, 2: 0, 3: -1 } }))).toBe('');
  expect(thresholdsSay(undefined)).toBe('');
});
