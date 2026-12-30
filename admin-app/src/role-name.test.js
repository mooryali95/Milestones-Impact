// اسم الدور واحد في كل نص: «المدير العام». كان له ثلاثة أسماء بحسب الشاشة، فلا يعرف القارئ أنها لشخص واحد
import { execSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { ROLE_LABELS } from './api.js';

it('لا اسم آخر لدور المدير العام في الشاشات والخادم والدليل', () => {
  expect(ROLE_LABELS.super_admin).toBe('المدير العام');
  const old = ['المدير', 'للمدير', 'مدير', 'مديرًا'].map((w) => `${w} ${w.includes('لم') || w.includes('الم') ? 'الأعلى' : 'أعلى'}`);
  const hits = execSync(`git grep -lE "${old.join('|')}" -- admin-app/src leaders-app/src shared supabase/functions supabase/content/library e2e ':!admin-app/src/role-name.test.js' || true`, { encoding: 'utf8' });
  expect(hits).toBe('');
});
