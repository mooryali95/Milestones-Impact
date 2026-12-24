import { expect, it } from 'vitest';
import { clearSeed, seedBroadcast, seededIds, SEND_HREF } from './broadcast-seed.js';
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
