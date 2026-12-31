// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { backHere, clearSeed, keepIds, keptForm, seedAudience, seedBroadcast, seeded, seededIds, SEND_HREF } from './broadcast-seed.js';
import { BROADCAST_MAX } from '../../supabase/functions/leaders-api/broadcast.js';

it('المحددون يصلون إلى النموذج مرة واحدة، وفوق الحد لا يُسلَّم أحد', () => {
  expect(seedBroadcast(['a', 'b'])).toBe(SEND_HREF);
  expect(seededIds()).toEqual(['a', 'b']);
  clearSeed();
  expect(seededIds()).toEqual([]);
  expect(seedBroadcast([])).toBeNull();
  expect(seedBroadcast(Array.from({ length: BROADCAST_MAX + 1 }, (_, i) => String(i)))).toBeNull();
  expect(seededIds()).toEqual([]);
});

it('الدفعة أو الجهة تصل باسمها وطريق العودة إلى الصفحة نفسها، وتسقط إن لم يُفتح النموذج', () => {
  window.location.hash = '#/leaders/programs/c1?view=team';
  const aim = { kind: 'cohort', id: 'c1', label: 'سفراء' };
  expect(seedAudience(aim, backHere('سفراء'))).toBe(SEND_HREF);
  expect(seeded()).toEqual({ ids: [], aim, back: { href: '#/leaders/programs/c1?view=team', label: 'سفراء' } });
  // آثر البقاء ثم انتقل إلى صفحة أخرى: لا يظهر ما سُلّم في النموذج لاحقًا
  window.location.hash = '#/leaders/orgs';
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  expect(seeded().aim).toBeNull();
  seedAudience(aim);
  window.location.hash = SEND_HREF;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  expect(seeded().aim).toEqual(aim);
  clearSeed();
});

it('ما تُرك في النموذج يعود كما كان: المستلمون وطريق العودة', () => {
  keepIds(['a'], { aim: null, back: { href: '#/x', label: 'س' } });
  expect(keptForm()).toMatchObject({ ids: ['a'], back: { label: 'س' } });
  keepIds([]);
  expect(keptForm()).toMatchObject({ ids: [], aim: null, back: null });
});
