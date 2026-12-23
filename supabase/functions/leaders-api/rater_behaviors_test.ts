// اتفاق التعلم، المرحلة 3: السلوكان سياقًا لمدير قياس الأثر في دعوته ونموذجه قبل البرنامج وبعده، بلا سؤال جديد،
// ولا يصلان زميلًا ولا مقيّم 360 للتطوير ولا يكشفان غير السلوكين؛ وعدّاد الدفعة يعدّ المسلَّم والمؤكَّد معرّفات بلا نص.
import './_test_env.ts';
const { installFake } = await import('./_fake_db.ts');
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { hash, raterMail } = await import('./core.ts');
const AG = await import('./agreement-confirm.ts');
const AC = await import('./agreement-counts.ts');
const { raterGet } = await import('./impact.ts');
const { resetSettingsCache } = await import('./settings.ts');

const PID = '00000000-0000-4000-8000-0000000000a1';
const OTHER = '00000000-0000-4000-8000-0000000000a2';
const ANSWERS = { behaviors: 'أفوض المهام بوضوح\n\nأستمع حتى النهاية', manager: 'لقاء شهري سري', review: '2027-01-10', project: 'مبادرة سرية' };
const TOKEN = 'T'.repeat(43);

async function setup(status = 'submitted', rater: Record<string, unknown> = {}) {
  const tables: Record<string, any[]> = {
    participants: [{ id: PID, full_name: 'سارة' }],
    learning_models: [{ id: 'm1', key: 'learning-agreement' }, { id: 'm2', key: 'other' }],
    model_submissions: [
      { id: 's1', participant_id: PID, model_id: 'm1', status, answers: ANSWERS },
      { id: 's2', participant_id: OTHER, model_id: 'm2', status: 'submitted', answers: { behaviors: 'ليس اتفاقًا' } },
    ],
    agreement_confirmations: [], app_settings: [], questions: [], audit_log: [],
    raters: [{ id: 'r1', participant_id: PID, instrument_id: 'i1', email: 'boss@x.sa', full_name: 'أحمد', relation: 'manager', phase: 'pre', status: 'invited',
      token_hash: await hash(TOKEN), token_hashes: [], expires_at: new Date(Date.now() + 864e5).toISOString(), opened_at: 'x', ...rater }],
  };
  installFake(tables, {
    embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((m) => m.id === r.model_id) || null }
      : t === 'raters' ? { participants: all.participants.find((p) => p.id === r.participant_id) || null } : null),
  });
  resetSettingsCache();
  return tables;
}

Deno.test('السلوكان لمدير قياس الأثر قبل البرنامج وبعده، سطورًا بلا غيرهما', async () => {
  await setup();
  assertEquals(await AG.behaviorsFor({ participant_id: PID, relation: 'manager', phase: 'pre' }), ['أفوض المهام بوضوح', 'أستمع حتى النهاية']);
  assertEquals(await AG.behaviorsFor({ participant_id: PID, relation: 'manager', phase: 'post' }), ['أفوض المهام بوضوح', 'أستمع حتى النهاية']);
  const g: any = await raterGet({ t: TOKEN });
  assertEquals(g.behaviors, ['أفوض المهام بوضوح', 'أستمع حتى النهاية']);
  const text = JSON.stringify(g);
  for (const secret of ['لقاء شهري سري', 'مبادرة سرية', '2027-01-10']) assert(!text.includes(secret), secret);
});

Deno.test('لا سلوكين لزميل ولا لمقيّم 360 للتطوير ولا لاتفاق لم يُسلَّم', async () => {
  await setup();
  assertEquals(await AG.behaviorsFor({ participant_id: PID, relation: 'peer', phase: 'post' }), []);
  assertEquals(await AG.behaviorsFor({ participant_id: PID, relation: 'manager', phase: 'f360' }), []);
  assertEquals(await AG.behaviorsFor({ participant_id: OTHER, relation: 'manager', phase: 'pre' }), []);
  await setup('submitted', { relation: 'peer', phase: 'post' });
  assertEquals('behaviors' in (await raterGet({ t: TOKEN }) as any), false);
  await setup('draft');
  assertEquals(await AG.behaviorsFor({ participant_id: PID, relation: 'manager', phase: 'pre' }), []);
  assertEquals('behaviors' in (await raterGet({ t: TOKEN }) as any), false);
});

Deno.test('لا سلوكين لزميل أعلى يشغل خانة المدير: أُخبر المشارك أن مديره وحده يراهما', async () => {
  const t = await setup();
  t.participants[0].no_manager = 'senior';
  assertEquals(await AG.behaviorsFor({ participant_id: PID, relation: 'manager', phase: 'pre' }), []);
  assertEquals(await AG.behaviorsFor({ participant_id: PID, relation: 'manager', phase: 'post' }), []);
  assertEquals('behaviors' in (await raterGet({ t: TOKEN }) as any), false);
  t.participants[0].no_manager = null;
  assertEquals(await AG.behaviorsFor({ participant_id: PID, relation: 'manager', phase: 'pre' }), ['أفوض المهام بوضوح', 'أستمع حتى النهاية']);
});

Deno.test('دعوة المدير تحمل السلوكين مرمّزين، وبلاهما كما كانت', () => {
  const plain = raterMail('أحمد', 'سارة', 'https://x/rate?t=1', 'pre');
  const withB = raterMail('أحمد', 'سارة', 'https://x/rate?t=1', 'pre', undefined, ['أفوض <b>بوضوح</b>']);
  assert(!plain.includes('سلوكين'));
  assert(withB.includes('سلوكين يعمل عليهما'));
  assert(withB.includes('&lt;b&gt;'));
  assert(!withB.includes('<b>بوضوح'));
  assert(raterMail('أحمد', 'سارة', 'https://x', 'post', undefined, ['أفوض']).includes('فانتبه لهما'));
});

Deno.test('عدّاد الدفعة: المسلَّم غير المسودة، والمؤكَّد من التأكيدات، معرّفات فقط', async () => {
  const t = await setup();
  t.agreement_confirmations.push({ participant_id: PID, confirmed_at: '2026-12-03T10:00:00Z' }, { participant_id: OTHER, confirmed_at: null });
  const s = await AC.agreementSets();
  assertEquals([...s.submitted], [PID]);
  assertEquals([...s.confirmed], [PID]);
  await setup('draft');
  assertEquals((await AC.agreementSets()).submitted.size, 0);
});

// صدق السرية (2026-12-23): المشارك يرى متوسط المقيّم لكل إطار (managerView)، فالدعوة تقوله. ووعد 360 يأتي من الخادم وحده
Deno.test('دعوة المقيّم تقول إن المشارك يرى المتوسط لا الإجابات، ودعوة 360 بوعد مجموعته وحده', () => {
  const sees = 'يرى المشارك متوسط تقديرك لكل إطار، ولا يرى إجاباتك.';
  for (const phase of ['pre', 'post'] as const) {
    const h = raterMail('أحمد', 'سارة', 'https://x/rate?t=1', phase);
    assert(h.includes(sees));
    assert(!h.includes('منفردًا'));
  }
  const f = raterMail('أحمد', 'سارة', 'https://x/rate?t=1', 'f360', { promise: 'تقديرك يظهر للمشارك باسم دورك (المدير المباشر)، ولا يظهر اسمك.', closes: 'الأحد' });
  assert(f.includes('باسم دورك'));
  assert(!f.includes(sees));
});
