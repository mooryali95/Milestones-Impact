// الوسم في الخادم (وثيقة المبادرة، المرحلة 4، 2026-12-09): العامل لا يطبع وثيقة مبادرة بلا ختم حالتها إلا بتذكرة نظيفة مأذونة أو معتمدة
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { CLEAN_OK, STAMP_MARKS, stampAllowed, signTicket, ticketClaims } from '../../supabase/functions/_shared/pdf-ticket.js';
import { DOC_SEND_STAMP_AR, DOC_LIVE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { capstoneStage } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { finalDocument } from '../../src/lib/brand/institutional.js';
import { stampByStage } from '../../src/lib/brand/stage-stamp.js';
import { documentHtml } from '../../src/lib/brand/doc.js';

const FULL = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
const html = (status, clean = false) => {
  const d = structuredClone(FULL);
  d.meta.status = status;
  const out = stampByStage(finalDocument(d), capstoneStage({ status }), { clean });
  return documentHtml(out.meta, out.body, { print: true });
};

describe('أختام الحالة من مصدرها الواحد', () => {
  it('STAMP_MARKS تحوي ختم الإرسال وختم الحية وكل أختام المراحل', () => {
    const stages = ['draft', 'submitted', 'returned', 'accepted'].map((s) => capstoneStage({ status: s }).stamp);
    expect(STAMP_MARKS).toEqual(expect.arrayContaining([DOC_SEND_STAMP_AR, DOC_LIVE_AR, ...stages, capstoneStage({ status: 'returned' }, { resubmission: { used: true } }).stamp]));
  });
});

describe('stampAllowed', () => {
  for (const s of ['draft', 'submitted', 'accepted']) {
    it(`${s}: الموسومة تُطبع بأي تذكرة، والنظيفة بتذكرة مأذونة وحدها`, () => {
      expect(stampAllowed(html(s), 'participant-1')).toBe(true);
      expect(stampAllowed(html(s, true), 'participant-1')).toBe(false);
      expect(stampAllowed(html(s, true), `admin-1${CLEAN_OK}`)).toBe(true);
    });
  }
  it('ما ليس وثيقة مبادرة لا يمسه الشرط', () => {
    expect(stampAllowed('<!doctype html><p>كتاب</p>', 'participant-1')).toBe(true);
  });
  it('لاحقة الإذن تبقى في صاحب التذكرة الموقعة', async () => {
    const t = await signTicket('s'.repeat(40), `admin-1${CLEAN_OK}`);
    expect((await ticketClaims('s'.repeat(40), t)).sub.endsWith(CLEAN_OK)).toBe(true);
  });
  it('العامل يفحص الوسم بعد البصمة', () => {
    const src = readFileSync('workers/pdf-render/index.js', 'utf8');
    expect(src.indexOf('stampAllowed(html, sub)')).toBeGreaterThan(src.indexOf('fingerprintAllowed(html, claims.fp)'));
  });
});
