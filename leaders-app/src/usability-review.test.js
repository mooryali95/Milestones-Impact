// مراجعة قابلية الاستخدام الخبيرة 2026-11 (docs/usability/heuristic-review-2026-11.md): إصلاحات الشدة 3 وما صغر من 2
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DRAFT_TTL_MS, clearDraft, firstMissing, jumpTo, leftHintAr, loadDraft, onlyKnown, saveDraft } from './form-guide.js';
import { participantsAr } from '../../supabase/functions/leaders-api/labels.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

describe('مسودة المقيّم (U1، شدة 3)', () => {
  it('تُحفظ وتُستعاد وتُمسح بمفتاح الرابط', () => {
    const s = mem();
    expect(loadDraft('t1', s)).toBeNull();
    saveDraft('t1', { answers: { q1: { now: 3 } }, contact: 'weekly' }, s);
    expect(loadDraft('t1', s)).toEqual({ answers: { q1: { now: 3 } }, contact: 'weekly' });
    expect(loadDraft('t2', s)).toBeNull();
    clearDraft('t1', s);
    expect(loadDraft('t1', s)).toBeNull();
  });
  it('لا تنكسر الصفحة إن حُجب التخزين أو فسد المحفوظ', () => {
    const bad = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(loadDraft('t', bad)).toBeNull();
    expect(() => saveDraft('t', {}, bad)).not.toThrow();
    expect(() => clearDraft('t', bad)).not.toThrow();
    const s = mem(); s.setItem('mi-rater-draft:t', '{oops');
    expect(loadDraft('t', s)).toBeNull();
  });
  it('شاشة المقيّم تحفظ المسودة وتمسحها بعد الإرسال', () => {
    const src = read('leaders-app/src/screens/Rater.jsx');
    expect(src).toContain('saveDraft(t,');
    expect(src).toContain('clearDraft(t)');
  });
});

describe('زر «بقي N» يدل ولا يُعطَّل صامتًا (U2، شدة 3)', () => {
  it('أول ما لم يُجب عنه بالترتيب', () => {
    expect(firstMissing(['a', 'b', 'c'], (x) => x === 'a')).toBe('b');
    expect(firstMissing(['a'], () => true)).toBeNull();
  });
  it('نص الإرشاد بالمطابقة العربية', () => {
    expect(leftHintAr(1)).toContain('سؤال واحد');
    expect(leftHintAr(2)).toContain('سؤالان');
    expect(leftHintAr(5)).toContain('5 أسئلة');
    expect(leftHintAr(12)).toContain('12 سؤالًا');
  });
  it('ينقل التركيز إلى العنصر', () => {
    document.body.innerHTML = '<div id="x"><button>خيار</button></div>';
    expect(jumpTo('x')).toBe(true);
    expect(document.activeElement?.textContent).toBe('خيار');
    expect(jumpTo('none')).toBe(false);
  });
  it('المقيّم وتقدير الذات في 360 لا يعطلان الزر بعدد ما بقي', () => {
    for (const f of ['leaders-app/src/screens/Rater.jsx', 'leaders-app/src/screens/Feedback360.jsx']) {
      const src = read(f);
      expect(src).not.toMatch(/(?<!aria-)disabled=\{[^}]*left > 0/);
      // أثناء الإرسال أيضًا aria-disabled لا disabled: التركيز يبقى على الزر
      expect(src).toContain('aria-disabled={busy || left > 0}');
      expect(src).toContain('leftHintAr(left)');
    }
  });
});

describe('سبب تعطيل «أنشئ حسابي» ظاهر (U4، شدة 2)', () => {
  it('سطر يقول ثلاثة أحرف على الأقل', () => {
    expect(read('leaders-app/src/screens/SignIn.jsx')).toContain('ثلاثة أحرف على الأقل');
  });
});

describe('عدد المشاركين في تأكيدات المنسق (U5، شدة 2)', () => {
  it('المطابقة العربية', () => {
    expect(participantsAr(1)).toBe('مشارك واحد');
    expect(participantsAr(2)).toBe('مشاركَين');
    expect(participantsAr(3)).toBe('3 مشاركين');
    expect(participantsAr(25)).toBe('25 مشاركًا');
  });
  it('لا «N مشارك» في الدفعات والجهات والمشاركين', () => {
    for (const f of ['admin-app/src/BulkPeople.jsx', 'admin-app/src/screens/Participants.jsx', 'admin-app/src/screens/Orgs.jsx']) {
      expect(read(f)).not.toMatch(/\$\{[^}]*\} مشارك[`$ ؟(]/);
    }
  });
});

describe('ملاحظات المراجعة على مسودة المقيّم وسطر الحالة', () => {
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
  it('المسودة تُهمل وتُمسح بعد 14 يومًا، وما لا تاريخ له يُهمل', () => {
    const s = mem();
    saveDraft('t', { contact: 'weekly' }, s, 1000);
    expect(loadDraft('t', s, 1000 + DRAFT_TTL_MS)).toEqual({ contact: 'weekly' });
    expect(loadDraft('t', s, 1001 + DRAFT_TTL_MS)).toBeNull();
    expect(s.getItem('mi-rater-draft:t')).toBeNull();
    s.setItem('mi-rater-draft:u', JSON.stringify({ contact: 'x' }));
    expect(loadDraft('u', s)).toBeNull();
  });
  it('لا يُرسل جواب عن سؤال لم يعد في النموذج', () => {
    expect(onlyKnown({ 1: { now: 3 }, old: { now: 2 } }, [1, 'q2'])).toEqual({ 1: { now: 3 } });
  });
  it('سطر الحالة يُحسب من العدد الحالي عند العرض، وتأكيد الجهات لا يطابق فعل الجمع بمفرد', () => {
    for (const f of ['leaders-app/src/screens/Rater.jsx', 'leaders-app/src/screens/Feedback360.jsx']) {
      expect(readFileSync(join(process.cwd(), f), 'utf8')).toMatch(/role="status"[^>]*>\{leftHintAr\(left\)\}/);
    }
    expect(readFileSync(join(process.cwd(), 'admin-app/src/screens/Orgs.jsx'), 'utf8')).not.toMatch(/participantsAr\(t\.n\)\} كتبوا/);
  });
});
