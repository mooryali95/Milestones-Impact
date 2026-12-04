// اتفاق التعلم مع مديرك، المرحلة 2: تأكيد المدير اختياري لا يوقف شيئًا، وحالته بلا بريد ولا رمز، والمفتاح يطفئه
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { agreementSummary, CONFIRM_MAX_SENDS, CONFIRM_POINTS, confirmState } from '../../supabase/functions/leaders-api/learning-agreement.js';
import { VISIBILITY_DEFAULTS, resolveVisibility } from '../../supabase/functions/leaders-api/visibility.js';

const read = (p) => readFileSync(resolve(__dirname, '../..', p), 'utf8');
const NOW = Date.parse('2026-12-03T10:00:00Z');

describe('agreement manager confirmation', () => {
  it('state never exposes the email or token, and allows one resend only', () => {
    expect(confirmState(null)).toEqual({ status: 'none', can_send: true, can_resend: false });
    const row = { manager_name: 'خالد', manager_email: 'b@x.sa', token_hash: 'h', sent_count: 1, sent_at: 'a', expires_at: '2026-12-10T00:00:00Z' };
    const s = confirmState(row, NOW);
    expect(s).toMatchObject({ status: 'pending', can_send: false, can_resend: true });
    expect(JSON.stringify(s)).not.toMatch(/b@x\.sa|"h"/);
    expect(confirmState({ ...row, sent_count: CONFIRM_MAX_SENDS }, NOW).can_resend).toBe(false);
    expect(confirmState({ ...row, expires_at: '2026-12-01T00:00:00Z' }, NOW).status).toBe('expired');
    expect(confirmState({ ...row, confirmed_at: 'x' }, NOW)).toMatchObject({ status: 'confirmed', can_send: false, can_resend: false });
    expect(CONFIRM_POINTS).toBe(10);
  });

  it('summary carries the behaviors, support and review date only', () => {
    expect(agreementSummary({ behaviors: 'أ', manager: 'ب', review: '2027-01-01', project: 'سر' })).toEqual({ behaviors: 'أ', manager: 'ب', review: '2027-01-01' });
  });

  it('is on by default and can be switched off per cohort', () => {
    expect(VISIBILITY_DEFAULTS.par_agreement_manager).toBe(true);
    expect(resolveVisibility(null, { par_agreement_manager: false }).par_agreement_manager).toBe(false);
  });

  it('never blocks: submit and the journey item do not read the confirmation', () => {
    const pt = read('supabase/functions/leaders-api/participant.ts');
    const save = pt.slice(pt.indexOf('export async function modelSave'), pt.indexOf('export async function achievements'));
    expect(save).not.toMatch(/agreement-confirm|manager_confirm|agreement_confirmations/);
    for (const f of ['journey.js', 'logic.js', 'programs.ts']) {
      let src = '';
      try { src = read(`supabase/functions/leaders-api/${f}`); } catch { continue; }
      expect(src).not.toMatch(/agreement_confirmations|agreement-confirm/);
    }
    const ag = read('supabase/functions/leaders-api/agreement-confirm.ts');
    // كل مدخل يفحص المفتاح، والتأكيد مشروط بعدم سبقه، والنقاط بالقيد الفريد
    expect(ag.match(/confirmOn\(/g).length).toBeGreaterThanOrEqual(4);
    expect(ag).toMatch(/\.is\('confirmed_at', null\)\.select/);
    expect(ag).not.toMatch(/model_submissions'\)\.update/);
  });

  it('migration only adds a table with RLS and no grants', () => {
    const m = read('supabase/migrations/20261203120100_leaders_agreement_manager_confirm.sql');
    expect(m).toMatch(/deploy-gate: tolerant/);
    expect(m).toMatch(/enable row level security/);
    expect(m).toMatch(/revoke all on leaders\.agreement_confirmations from anon, authenticated/);
    expect(m).not.toMatch(/\bdelete from\b|\balter table leaders\.(model_submissions|points_ledger)\b/i);
  });
});
