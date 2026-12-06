// بنود العرض (تصور ZIP 2026-12-06، المرحلة 4): الفهرس والفصول المخفية في institutionalReport وfinalDocument، وما لا يُمرَّر كما كان
import { describe, expect, it } from 'vitest';
import { docView, DOC_VIEW_KEYS, EXPORT_PRESETS, finalDocument, institutionalReport } from './institutional.js';
import { freezeIssued } from '../../../supabase/functions/leaders-api/doc-quality.js';
import { docFormFor } from '../../../supabase/functions/leaders-api/doc-form.js';
import { DOC_OMITTABLE } from '../../../supabase/functions/leaders-api/docs-bundle.js';
import { EXAMPLES } from '../../../supabase/content/initiative-guide/v1/examples.js';
import { exampleDoc } from '../../../leaders-app/src/guide.js';

const doc = (track = 'M2I2L2') => {
  const d0 = exampleDoc(EXAMPLES[0]);
  const d = { ...d0, review: null, sponsor: null, meta: { ...d0.meta, example: false, status: 'approved', approved_at: '2026-11-20T10:00:00Z', version: 1, ref: 'MI-CP-VIEW04',
    org: { name: 'هيئة تجريبية', logo: null, color: '#1F6F5C' }, participant: { name: 'سارة' }, track_key: track, doc_form: docFormFor({ track }) } };
  return { ...d, issued: freezeIssued(d) };
};
const doors = (body) => [...body.matchAll(/<section class="in-sec[^"]*" id="(in-[a-z-]+)"/g)].map((m) => m[1]);

describe('docView', () => {
  it('الافتراض الوثيقة كاملة بفهرسها، وomit من القائمة المسموحة وحدها', () => {
    expect(DOC_VIEW_KEYS).toEqual(['toc', 'omit']);
    expect(docView()).toEqual({ toc: true, omit: [] });
    expect(docView({ toc: false, omit: ['Plan', 'Approval', 'Overview', 'x'] })).toEqual({ toc: false, omit: ['Plan'] });
    expect(DOC_OMITTABLE.includes('Approval')).toBe(false);
  });
});

describe('institutionalReport وfinalDocument', () => {
  const base = finalDocument(doc(), EXPORT_PRESETS.send);
  it('بلا بنود: كما كان', () => {
    expect(finalDocument(doc(), { ...EXPORT_PRESETS.send, toc: true, omit: [] }).body).toBe(base.body);
  });
  it('كل فصل مسموح يُخفى وحده، والاعتماد يبقى، والترتيب كما هو', () => {
    const all = doors(base.body);
    expect(all).toContain('in-approval');
    expect(all.length).toBeGreaterThan(3);
    for (const en of DOC_OMITTABLE) {
      const id = `in-${en.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')}`;
      if (!all.includes(id)) continue;
      const got = doors(finalDocument(doc(), { ...EXPORT_PRESETS.send, omit: [en] }).body);
      expect(got).toEqual(all.filter((x) => x !== id));
    }
  });
  it('toc: false يسقط صفحة المحتويات وفهرس صفحة القرار', () => {
    expect(base.body).toMatch(/in-contents|in-toc/);
    expect(finalDocument(doc(), { ...EXPORT_PRESETS.send, toc: false }).body).not.toMatch(/id="in-contents"|class="in-toc"/);
    const full = institutionalReport(doc(), { decision: true, toc: false });
    expect(full.body).not.toMatch(/class="in-toc"/);
    expect(institutionalReport(doc(), { decision: true }).body).toMatch(/class="in-toc"/);
  });
});
