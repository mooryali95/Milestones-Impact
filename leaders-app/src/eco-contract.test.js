// عقد العبور (contracts/eco-crossing.json): القادة وSSPDF والخادم على القواعد نفسها. المخطِّط يفحص نسخته من العقد في مستودعه
// (tests/ecoContract.test.js) بالبصمة نفسها، فأي تعديل في العقد يُلزم تعديل الطرفين معًا.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as LEADERS from './eco-cross.js';
import * as SSPDF from '../../SSPDF/src/lib/ecoSso.js';
import * as SERVER from '../../supabase/functions/leaders-api/eco.js';

const read = (p) => readFileSync(join(process.cwd(), p), 'utf8');
const RAW = read('contracts/eco-crossing.json');
const C = JSON.parse(RAW);
// بصمة العقد. تتغير مع أي تعديل فيه، وعندها تُحدَّث هنا وفي اختبار المخطِّط ونسخته معًا
const CONTRACT_SHA256 = '1a174e52f4d15dd15afa91d834b97798f3c396f769eaed45313359a3db435bfa';
const lit = (re) => '/' + re + '/';

describe('عقد العبور', () => {
  it('الملف هو النسخة المثبتة', () => {
    expect(createHash('sha256').update(RAW).digest('hex')).toBe(CONTRACT_SHA256);
  });

  it('القادة: المصدر ونيّة العبور وأشكال الطلب وجملة التعذّر', () => {
    expect(LEADERS.ECO_FROM).toBe(C.apps.source);
    expect(LEADERS.ECO_INTENT_KEY).toBe(C.storage.intent.key);
    expect(LEADERS.ECO_INTENT_TTL).toBe(C.storage.intent.ttlMs);
    expect(LEADERS.ECO_CROSS_FAIL).toBe(C.failLine);
    const ask = read('leaders-app/src/eco-ask.js'), cross = read('leaders-app/src/eco-cross.js');
    for (const k of ['app', 'challenge', 'ticket']) expect(ask).toContain(lit(C.shapes[k]));
    for (const k of ['go', 'ask']) expect(ask).toContain("'" + C.hash[k] + "'");
    expect(ask).toContain('#' + C.hash.ticket);
    expect(cross).toContain('#' + C.hash.go);
    expect(cross).toContain('#' + C.hash.ticket);
  });

  it('SSPDF: مفتاحه ومخازنه وأشكال الطلب وبصمة السر وجملة التعذّر', async () => {
    expect(C.apps.destinations).toContain(SSPDF.ECO_APP);
    expect(SSPDF.ECO_INTENT_KEY).toBe(C.storage.intent.key);
    expect(SSPDF.ECO_INTENT_TTL).toBe(C.storage.intent.ttlMs);
    expect(SSPDF.ECO_PKCE_KEY).toBe(C.storage.pkce.key);
    expect(SSPDF.ECO_PKCE_TTL).toBe(C.storage.pkce.ttlMs);
    expect(SSPDF.ECO_HOP_FAIL).toBe(C.failLine);
    expect(await SSPDF.ecoChallenge(C.vector.verifier)).toBe(C.vector.challenge);
    expect(SSPDF.newEcoVerifier()).toMatch(new RegExp(C.shapes.verifier));
    const src = read('SSPDF/src/lib/ecoSso.js');
    for (const k of ['app', 'challenge', 'ticket', 'verifier']) expect(src).toContain(lit(C.shapes[k]));
    for (const k of ['go', 'ask']) expect(src).toContain('"' + C.hash[k] + '"');
    for (const k of ['ask', 'ticket']) expect(src).toContain('#' + C.hash[k]);
    const hub = read('SSPDF/src/lib/ecoHub.js');
    expect(hub).toContain('#' + C.hash.go);
  });

  it('الخادم: أشكال التذكرة والبصمة والسر، وسر الأدوات مقبول عنده', () => {
    expect(SERVER.ECO_TICKET_RE.source).toBe(C.shapes.ticket);
    expect(SERVER.ECO_CHALLENGE_RE.source).toBe(C.shapes.challenge);
    expect(SERVER.ECO_VERIFIER_RE.source).toBe(C.shapes.verifierServer);
    expect(C.vector.verifier).toMatch(SERVER.ECO_VERIFIER_RE);
    expect(C.vector.challenge).toMatch(SERVER.ECO_CHALLENGE_RE);
    const ts = read('supabase/functions/leaders-api/eco.ts');
    expect(ts).toContain("const ECO_SOURCE = '" + C.apps.source + "'");
    for (const d of C.apps.destinations) expect(ts).toMatch(new RegExp('ECO_REDEEM[^\\n]*\\b' + d + ':'));
    expect(ts).toContain(lit(C.shapes.app));
  });
});
