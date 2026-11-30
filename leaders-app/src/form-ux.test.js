// سهولة النماذج 2: ملخص الأخطاء من حكم الاكتمال نفسه، والتراجع عن الحذف وحده، وحالة شريط الحفظ من الحفظ القائم
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { errorItems, isDestructive, saveStateOf, UNDO_MS } from './form-ux.js';
import { fieldFilled } from '../../supabase/functions/leaders-api/logic.js';

const fields = [
  { key: 'a', label: 'الأول', type: 'text' },
  { key: 'b', label: 'الثاني', type: 'textarea', required: false },
  { key: 't', label: 'الجدول', type: 'table', columns: ['س', 'ص'] },
];

describe('ملخص الأخطاء', () => {
  it('المطلوب الناقص وحده بترتيب النموذج وبالحكم الممرَّر', () => {
    const is = (f, v) => f.required === false || fieldFilled(f, v);
    expect(errorItems(fields, {}, is).map((x) => x.key)).toEqual(['a', 't']);
    expect(errorItems(fields, { a: 'نص كاف هنا', t: [['x', 'y']] }, is)).toEqual([]);
    expect(errorItems(fields, { a: 'نص كاف هنا' }, is)).toEqual([{ key: 't', label: 'الجدول' }]);
  });
  it('لا قاعدة جديدة: الحكم هو filledOf في Models.jsx', () => {
    const src = readFileSync('leaders-app/src/screens/Models.jsx', 'utf8');
    expect(src).toMatch(/errorItems\(req, answers, \(f, v\) => filledOf\(f, v, initiative, d\.objective\)\)/);
    expect(src).toContain('يوجد ما يحتاج إكمالًا');
    expect(src).toMatch(/className="alert err-summary" role="alert" tabIndex=\{-1\}/);
  });
});

describe('التراجع عن الحذف', () => {
  it('حذف صف فيه محتوى', () => {
    expect(isDestructive([['a', 'b'], ['c', '']], [['a', 'b']])).toBe(true);
    expect(isDestructive([['a', 'b'], ['', '']], [['a', 'b']])).toBe(false);
    expect(isDestructive([['a']], [['a'], ['']])).toBe(false);
    expect(isDestructive([['a']], [['b']])).toBe(false);
  });
  it('إفراغ حقل نصي دفعة واحدة، لا الحذف حرفًا حرفًا', () => {
    expect(isDestructive('نص طويل', '')).toBe(true);
    expect(isDestructive('نص طويل', '   ')).toBe(true);
    expect(isDestructive('ن', '')).toBe(false);
    expect(isDestructive('نص طويل', 'نص طوي')).toBe(false);
    expect(isDestructive(undefined, '')).toBe(false);
    expect(isDestructive('خيار', 'خيار آخر')).toBe(false);
  });
  it('نحو ثماني ثوان', () => { expect(UNDO_MS).toBe(8000); });
});

describe('حالة شريط الحفظ', () => {
  it('من حالة الحفظ القائمة بأولوية ثابتة', () => {
    expect(saveStateOf({ capLocked: true, saving: true })).toBe('cap-locked');
    expect(saveStateOf({ locked: true })).toBe('locked');
    expect(saveStateOf({ saving: true, saveErr: true })).toBe('saving');
    expect(saveStateOf({ saveErr: true, dirty: true })).toBe('error');
    expect(saveStateOf({ dirty: true, savedAt: new Date() })).toBe('dirty');
    expect(saveStateOf({ savedAt: new Date() })).toBe('saved');
    expect(saveStateOf({})).toBe('idle');
  });
});

import { isDestructive as _isD } from './form-ux.js';
import { it as _it, expect as _ex } from 'vitest';
_it('إلغاء خيار من خيارات متعددة ليس حذفًا', () => { _ex(_isD(['أ', 'ب'], ['أ'])).toBe(false); });
