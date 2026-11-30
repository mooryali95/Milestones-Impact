// م4 وم5 من تصور وثيقة المبادرة الموحد: إعداد الوثيقة لكل برنامج بافتراض واحد مطابق للثوابت، فبلا إعداد لا يتغير شيء لأحد،
// وحماية مفاتيح الحقول في محرر النموذج، والوقت المستهدف لكل مستوى
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  BLOCKABLE_CHECKS, BLOCKING, blockingFor, canSubmit, CAPSTONE_DEFAULTS, capstoneConfig, capstoneSettingsDiff, CHARTER_KEY, CHECK_FIELD_KEYS,
  DOC_TARGET_MINUTES, docOverTarget, fieldKeyChange, lockedFieldKeys, MAX_REVISIONS, READY_MIN, returnKind, SPONSOR_REQUIRED_AR, submitTasks,
} from '../../supabase/functions/leaders-api/capstone.js';
import { FINAL_DEFAULTS } from '../../supabase/functions/leaders-api/final.js';

const sec = (key, over = {}) => ({ key, title: `فصل ${key}`, complete: true, missing: [], ...over });
const base = (over = {}) => ({ status: 'draft', scope: 'project', initiative: 'مبادرة', card: { status: 'reviewed' }, sections: [sec(CHARTER_KEY), sec('wbs')], checks: [], readiness: 100, ...over });
const STATES = [
  base(), base({ scope: null }), base({ initiative: null }), base({ card: { status: 'submitted' } }), base({ status: 'submitted' }), base({ status: 'returned' }),
  base({ sections: [sec(CHARTER_KEY), sec('wbs', { complete: false, missing: ['a'] })] }),
  base({ checks: [{ key: 'raci-a', title: 'محاسب', ok: false, blocking: true }] }),
  base({ readiness: 79 }), base({ readiness: 80 }), base({ readiness: 50, checks: [{ key: 'x', title: 'س', ok: false }] }),
  base({ sponsor: false }), base({ sponsor: true, readiness: 60 }),
];

describe('بلا إعداد لا يتغير شيء لأحد (اختبار المطابقة)', () => {
  it('الافتراض هو الثوابت نفسها', () => {
    expect(CAPSTONE_DEFAULTS).toMatchObject({ ready_min: READY_MIN, max_revisions: MAX_REVISIONS, sponsor_required: false });
    expect(new Set(CAPSTONE_DEFAULTS.blocking)).toEqual(BLOCKING);
    expect(READY_MIN).toBe(80);
    expect(FINAL_DEFAULTS.capstone_grace_days).toBe(14);
    for (const raw of [undefined, null, {}, [], 'x', { ready_min: 'z', blocking: 'no' }]) expect(capstoneConfig(raw)).toEqual(capstoneConfig(null));
    expect(capstoneSettingsDiff({})).toEqual({});
    expect(capstoneSettingsDiff(capstoneConfig(null))).toEqual({});
  });
  it('الزر وقائمة المهام ونوع الإعادة: بلا إعداد = بالإعداد الفارغ = بالافتراض صريحًا', () => {
    for (const st of STATES) {
      for (const cfg of [{}, CAPSTONE_DEFAULTS, { blocking: [...CAPSTONE_DEFAULTS.blocking].reverse() }]) {
        expect(canSubmit(st, cfg)).toEqual(canSubmit(st));
        expect(submitTasks(st, cfg)).toEqual(submitTasks(st));
      }
    }
    for (const c of [{ revisions: 0 }, { revisions: 1 }, { revisions: 1, exceptional: true }, { sponsor_status: 'declined' }, { sponsor_status: 'declined', sponsor_round_used: true, revisions: 1 }]) {
      expect(returnKind(c, {})).toBe(returnKind(c));
    }
    const M = { governance: { dimension: 'milestone' }, 'cost-plan': { dimension: 'milestone' }, raid: { dimension: 'milestone' }, 'benefits-register': { dimension: 'impact' } };
    for (const k of ['raci-a', 'cost-envelope', 'benefit-owner', 'risk-owner', 'do-nothing', 'sponsor']) for (const content of [null, { milestone: 'beginner' }, { milestone: 'advanced', impact: 'intermediate' }]) {
      expect(blockingFor(k, M, content, capstoneConfig({}).blocking)).toBe(blockingFor(k, M, content));
    }
  });
});

describe('إعداد البرنامج حين يُخصص', () => {
  it('ready_min والتحسينات واشتراط الراعي والفحوص المانعة', () => {
    expect(canSubmit(base({ readiness: 85 }), { ready_min: 90 })).toMatchObject({ ok: false, reason: expect.stringContaining('90') });
    expect(submitTasks(base({ readiness: 85 }), { ready_min: 90 }).required[0].title).toContain('90');
    expect(canSubmit(base({ sponsor: false }), { sponsor_required: true })).toEqual({ ok: false, reason: SPONSOR_REQUIRED_AR });
    expect(canSubmit(base({ sponsor: true }), { sponsor_required: true }).ok).toBe(true);
    expect(submitTasks(base({ sponsor: false }), { sponsor_required: true }).required.map((x) => x.key)).toEqual(['sponsor']);
    expect(returnKind({ revisions: 1 }, { max_revisions: 2 })).toBe('counted');
    expect(returnKind({ revisions: 0 }, { max_revisions: 0 })).toBe('exhausted');
    expect(blockingFor('raci-a', {}, null, capstoneConfig({ blocking: ['cost-envelope'] }).blocking)).toBe(false);
    expect(capstoneConfig({ blocking: ['do-nothing', 'risk-owner'] }).blocking).toEqual(['risk-owner']);
    expect(capstoneConfig({ ready_min: 10, max_revisions: 99 })).toMatchObject({ ready_min: 50, max_revisions: 5 });
    expect(capstoneSettingsDiff({ ready_min: 90, max_revisions: 1 })).toEqual({ ready_min: 90 });
    expect(Object.keys(BLOCKABLE_CHECKS).sort()).toEqual([...BLOCKING].sort());
  });
});

describe('حماية مفاتيح الحقول (م4)', () => {
  it('كل حقل يقرؤه فحص بمفتاحه مسجل في CHECK_FIELD_KEYS', () => {
    const src = readFileSync('supabase/functions/leaders-api/capstone.js', 'utf8');
    const body = src.slice(src.indexOf('export function capstoneChecks'));
    const used = [...body.matchAll(/table\(M(?:\.([a-z]+)|\['([a-z-]+)'\]), A(?:\.[a-z]+|\['[a-z-]+'\]), '([a-z_]+)'\)/g)].map((m) => [m[1] || m[2], m[3]]);
    expect(used.length).toBeGreaterThan(5);
    for (const [model, field] of used) expect(CHECK_FIELD_KEYS[model], `${model}.${field}`).toContain(field);
  });
  const models = [{ key: 'raid', fields: [{ key: 'items' }] }, { key: 'x', title_ar: 'سجل', fields: [{ key: 't', import: { model: 'wbs', field: 'packages2' } }] }];
  it('نموذج بلا مفتاح أو حقل بلا استيراد لا يُسقط الحساب', () => {
    expect(lockedFieldKeys(undefined, [{ fields: [{ key: 'a' }] }])).toEqual({});
    expect(lockedFieldKeys('zz', [{ fields: [{ key: 'a' }, null] }])).toEqual({});
  });
  it('المقفل بفحص أو استيراد لا يُحذف ولا يُغيَّر مفتاحه، والمجاب لا يُحذف إلا بتأكيد', () => {
    expect(lockedFieldKeys('wbs', models)).toMatchObject({ packages: expect.any(String), packages2: expect.stringContaining('سجل') });
    const before = [{ key: 'packages' }, { key: 'packages2' }, { key: 'note' }, { key: 'free' }];
    expect(fieldKeyChange({ before, after: before, modelKey: 'wbs', models, answered: ['note'] })).toBeNull();
    expect(fieldKeyChange({ before, after: [{ key: 'pk' }, { key: 'packages2' }, { key: 'note' }, { key: 'free' }], modelKey: 'wbs', models, answered: [] }).code).toBe('field_locked');
    expect(fieldKeyChange({ before, after: before.filter((f) => f.key !== 'packages2'), modelKey: 'wbs', models, answered: [] }).code).toBe('field_locked');
    const noNote = before.filter((f) => f.key !== 'note');
    expect(fieldKeyChange({ before, after: noNote, modelKey: 'wbs', models, answered: ['note'] }).code).toBe('field_answered');
    expect(fieldKeyChange({ before, after: noNote, modelKey: 'wbs', models, answered: ['note'], drop: ['note'] })).toBeNull();
    expect(fieldKeyChange({ before, after: before.filter((f) => f.key !== 'free'), modelKey: 'wbs', models, answered: ['note'] })).toBeNull();
  });
  it('الوقت المستهدف وتحذير تجاوزه بأكثر من 20%', () => {
    expect(DOC_TARGET_MINUTES).toEqual({ beginner: 120, intermediate: 240, advanced: 480 });
    expect(docOverTarget(144, 'beginner')).toBe(false);
    expect(docOverTarget(145, 'beginner')).toBe(true);
  });
});
