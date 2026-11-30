import { describe, expect, it } from 'vitest';
import { lengthCue, lintQuiz, itemAnalysis } from '../../supabase/functions/leaders-api/logic.js';
import { labLengthCues, publicSpec } from '../../supabase/functions/leaders-api/lab.js';

const long = 'أن يجمع الأدلة من الفريق ويوازن البدائل ثم يقرر ويشرح سبب قراره للراعي';
describe('lengthCue (R1, T8)', () => {
  it('flags a correct answer clearly longer than every wrong one', () => {
    expect(lengthCue(['يؤجل', long, 'يقرر وحده'], [false, true, false])).toBe(true);
    expect(lengthCue(['يؤجل القرار حتى يكتمل كل شيء', 'يجمع الأدلة ثم يقرر', 'يقرر وحده دون سؤال أحد'], [false, true, false])).toBe(false);
    expect(lengthCue(['أ', long], [false, true])).toBe(false);
  });
  it('is the rule behind the book quiz lint', () => {
    const md = `س: ما الأفضل؟\n- يؤجل\n* ${long}\n- يقرر وحده\nلماذا: لأن`;
    expect(lintQuiz(md).some((x) => x.msg.includes('أطول الخيارات'))).toBe(true);
  });
  it('flags assessment items from text alone, before any answers', () => {
    const q = { id: 'q1', dimension: 'm', kind: 'sjt', options: [{ label: 'يؤجل', score: 0 }, { label: long, score: 3 }, { label: 'يقرر وحده', score: 1 }] };
    expect(itemAnalysis([q], []).items[0].flags).toContain('length_cue');
  });
  it('lists lab choice steps with a length cue, and shuffles choice options per attempt', () => {
    const spec = { steps: [{ type: 'choice', prompt_ar: 'ماذا تفعل؟', options: [{ id: 'a', label: 'يؤجل', score: 0 }, { id: 'b', label: long, score: 2 }, { id: 'c', label: 'يقرر وحده', score: 1 }] }] };
    expect(labLengthCues(spec)).toEqual([{ step: 1, prompt: 'ماذا تفعل؟' }]);
    const rev = publicSpec(spec, (list) => [...list].reverse());
    expect(rev.steps[0].options.map((o) => o.id)).toEqual(['c', 'b', 'a']);
  });
});

import { preSubmitHints } from './presubmit.js';
describe('preSubmitHints (R6, T5)', () => {
  it('does not ask for a number because the hint mentions a goal or value', () => {
    const fields = [
      { key: 'name', type: 'text', label: 'ما اسم مبادرتك؟', hint: 'مثال: مكتب لإدارة المشاريع يرفع نسبة الإنجاز' },
      { key: 'fund', type: 'textarea', label: 'من أين يأتي المال ومن يوافق عليه؟', hint: 'اذكر قيمة الميزانية إن عرفتها' },
    ];
    const hints = preSubmitHints(fields, { name: 'تأسيس مكتب إدارة المشاريع', fund: 'من ميزانية التشغيل السنوية للجمعية، ويوافق عليها مجلس الإدارة بعد عرض الخطة.' });
    expect(hints.filter((h) => h.text.includes('رقمًا'))).toEqual([]);
  });
  it('still asks when the question itself asks for a number', () => {
    const hints = preSubmitHints([{ key: 'k', type: 'text', label: 'ما نسبة الإنجاز المستهدفة؟' }], { k: 'عالية جدًا' });
    expect(hints.some((h) => h.text.includes('رقمًا أو نسبة'))).toBe(true);
  });
});

import { readFileSync } from 'node:fs';
describe('«افتح النموذج» (T1)', () => {
  it('opens the model itself by its key, and the initiative document stays on «مبادرتي»', () => {
    const src = readFileSync('leaders-app/src/screens/Activities.jsx', 'utf8');
    expect(src).toContain("onCapstone(a.type === 'model' && a.model_key ? { model_key: a.model_key } : undefined)");
    const app = readFileSync('leaders-app/src/App.jsx', 'utf8');
    expect(app).toContain("t?.model_key ? openBook({ model_key: t.model_key }) : go('capstone')");
  });
});

import { localPhone } from './screens/Profile.jsx';
import { normalizePhone } from '../../supabase/functions/leaders-api/logic.js';
describe('localPhone (M5)', () => {
  it('shows a saved Saudi number in the hinted 05 format, and round trips', () => {
    expect(localPhone('+966551234567')).toBe('0551234567');
    expect(normalizePhone(localPhone('+966551234567'))).toBe('+966551234567');
    expect(localPhone('+201001234567')).toBe('+201001234567');
    expect(localPhone(null)).toBe('');
  });
});
