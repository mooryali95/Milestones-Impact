// صفحات الأدوات: المنطق الصافي على الخادم (تصور استقبال الأدوات v2، T2)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { latestPublished, publishedCount, toolView, toolVisibleTo } from '../../supabase/functions/leaders-api/tools.js';
import { featureFlags, featureGate } from '../../supabase/functions/leaders-api/features.js';
import { DEFAULTS } from '../../supabase/functions/leaders-api/settings.js';
import { VISIBILITY_DEFAULTS } from '../../supabase/functions/leaders-api/visibility.js';

const row = (o = {}) => ({ tool_id: 'M-T-charter', version: 1, published: true,
  meta: { title: 'أ', dimension: 'milestone', chapters: ['initiative-charter'], min_level: 'beginner', program_only: false },
  body: '## ما هي {#what}\nللجميع\n\n:::min=intermediate\nللمتوسط\n:::\n\n:::when=leadership:advanced\nجسر\n:::', ...o });
const LV = { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' };

describe('صفحات الأدوات', () => {
  it('النافذة أعلى نسخة منشورة، وغير المنشور والمصطنع لا يُعرضان', () => {
    const rows = [row(), row({ version: 3, published: false }), row({ version: 2 }), row({ tool_id: 'T-FIXTURE', meta: { fixture: true } }),
      row({ tool_id: 'M-T-cost', meta: { fixture: true, dimension: 'milestone' } })];
    const m = latestPublished(rows);
    expect([...m.keys()]).toEqual(['M-T-charter']);
    expect(m.get('M-T-charter').version).toBe(2);
    expect(publishedCount(rows)).toBe(1);
    expect(publishedCount([row({ published: false })])).toBe(0);
  });
  it('المتن يُرشَّح بمستوى المشارك في إطار الأداة ومستوياته في الأطر الأخرى', () => {
    expect(toolView(row(), LV, 'project').md).toBe('## ما هي {#what}\nللجميع');
    const adv = toolView(row(), { ...LV, milestone: 'intermediate', leadership: 'advanced' }, 'project').md;
    expect(adv).toMatch(/للمتوسط/);
    expect(adv).toMatch(/جسر/);
  });
  it('مستوى الأداة ونطاقها', () => {
    const inter = row({ meta: { ...row().meta, min_level: 'intermediate' } });
    expect(toolVisibleTo(inter, LV, 'project')).toBe(false);
    expect(toolView(inter, { ...LV, milestone: 'advanced' }, 'project')).not.toBeNull();
    const prog = row({ meta: { ...row().meta, program_only: true } });
    expect(toolVisibleTo(prog, LV, 'project')).toBe(false);
    expect(toolVisibleTo(prog, LV, null)).toBe(false);
    expect(toolVisibleTo(prog, LV, 'program')).toBe(true);
    expect(toolVisibleTo(row(), {}, 'project')).toBe(false);
  });
  it('الافتراضي: العلم مطفأ، ومن الحقل مفعّل، ومن الكتاب مطفأ', () => {
    expect(DEFAULTS.features.tools).toBe(false);
    expect(featureFlags(DEFAULTS).tools).toBe(false);
    expect(featureGate('tools.get', featureFlags(DEFAULTS))?.fail?.code).toBe('tools_off');
    expect(VISIBILITY_DEFAULTS.par_tools_field).toBe(true);
    expect(VISIBILITY_DEFAULTS.par_tools_book).toBe(false);
  });
  it('الترحيل: إضافة فقط، وRLS بلا سياسة ولا منحة', () => {
    const sql = readFileSync('supabase/migrations/20261212130000_leaders_tool_pages.sql', 'utf8');
    expect(sql).toMatch(/before update or delete on leaders\.tool_pages/);
    expect(sql).toMatch(/enable row level security/);
    expect(sql).toMatch(/revoke all on leaders\.tool_pages from anon, authenticated/);
    expect(sql).not.toMatch(/create policy/i);
    expect(sql).not.toMatch(/\bgrant\b/i);
  });
  it('الخادم لا يسجّل فتح الأداة ولا يكتب شيئًا', () => {
    const ts = readFileSync('supabase/functions/leaders-api/tools.ts', 'utf8');
    expect(ts).not.toMatch(/\.(insert|update|upsert|delete)\(/);
    expect(ts).not.toMatch(/audit\(/);
  });
});
