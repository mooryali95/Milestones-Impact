// تعليمة واحدة لكل سؤال (formux م4): سطر الإرشاد تحت السؤال معنى الحقل من دليله (fields.json) إن وُجد، وإلا تلميحه،
// فلا يجتمع hint وmeaning للحقل نفسه. وحالة «يُراجع» لا تمنح ✓ ما دام في الحقل تنبيه جودة.
import { describe, expect, it } from 'vitest';
import FIELDS from '../../supabase/content/initiative-guide/v1/fields.json';
import { guideFor } from './guide.js';
import { guideLine, hasIssue } from './screens/Models.jsx';

describe('سطر إرشاد واحد', () => {
  it('كل حقل له دليل: السطر هو المعنى بمستوى المشارك، لا التلميح، ولا يجتمعان', () => {
    let n = 0;
    for (const [mk, fs] of Object.entries(FIELDS)) {
      if (!fs || typeof fs !== 'object') continue;
      for (const fk of Object.keys(fs)) for (const lv of ['beginner', 'intermediate', 'advanced']) {
        const g = guideFor(mk, fk, lv);
        if (!g?.meaning) continue;
        const f = { key: fk, hint: `تلميح ${fk}` };
        const line = guideLine(f, g);
        expect(line).toBe(g.meaning);
        expect(line).not.toContain(f.hint);
        n++;
      }
    }
    expect(n).toBeGreaterThan(20);
  });
  it('بلا دليل: التلميح وحده، وبلا كليهما لا سطر', () => {
    expect(guideLine({ hint: 'ت' }, null)).toBe('ت');
    expect(guideLine({}, null)).toBe(null);
  });
});

describe('حالات الحقل', () => {
  it('عمود المصدر نص لا تاريخ، والعبث في خانة يجعل الحقل «يُراجع»', () => {
    const f = { type: 'table', columns: ['المؤشر', 'القيمة الحالية', 'المصدر والتاريخ'] };
    expect(hasIssue(f, [['مدة الانتظار', '9 أيام', 'نظام الطلبات 2025']])).toBe(false);
    expect(hasIssue(f, [['مدة الانتظار', 'asdfghjkl qwerty', 'نظام الطلبات 2025']])).toBe(true);
    expect(hasIssue({ type: 'text', key: 'x' }, 'ضصثقفغعهخ')).toBe(true);
    expect(hasIssue({ type: 'select' }, 'أ')).toBe(false);
  });
});
