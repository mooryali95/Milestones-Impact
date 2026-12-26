// @vitest-environment jsdom
// الهاتف: رأس قصير في غير التبويب الأول، وعروض الجهات الأقل استعمالًا في «تصفية» والمختار منها يبقى تبويبًا
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Stage } from './Stage.jsx';
import { ORG_PRESETS, orgTabs } from './screens/OrgStage.jsx';

const css = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

describe('الرأس القصير', () => {
  const tabs = [{ key: 'a', label: 'أول' }, { key: 'b', label: 'ثان' }];
  const html = (brief) => renderToStaticMarkup(<Stage title="ملف" say="اسم" sub="وصف" act={<button className="stg-go">افعل</button>} fig={<i />} tabs={tabs} on="b" brief={brief} />);
  it('يوسم به المشهد وحده، والوصف والفعل يبقيان في الصفحة', () => {
    expect(html(true)).toMatch(/class="stg[^"]* is-brief/);
    expect(html(false)).not.toContain('is-brief');
    expect(html(true)).toContain('افعل');
  });
  it('قواعده للهاتف وحده', () => {
    const s = css('./stage.css'), i = s.indexOf('.stg.is-brief');
    expect(s.lastIndexOf('@media', i)).toBe(s.lastIndexOf('@media (max-width: 640px)', i));
  });
});

describe('تبويبات الجهات', () => {
  const counts = Object.fromEntries(ORG_PRESETS.map((p) => [p.key, 2]));
  const keys = (o) => orgTabs({ total: 9, counts, unassigned: 1, on: 'all', ...o }).map((t) => t.key);
  it('كلها على الحاسوب، وثلاثة على الهاتف', () => {
    expect(keys({})).toEqual(['all', 'none', ...ORG_PRESETS.map((p) => p.key)]);
    expect(keys({ brief: true })).toEqual(['all', 'none', 'waiting']);
  });
  it('المختار من «تصفية» يظهر تبويبًا', () => {
    expect(keys({ brief: true, on: 'quiet' })).toEqual(['all', 'none', 'waiting', 'quiet']);
  });
});
