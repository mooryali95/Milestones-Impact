// «اقترحها موضوعًا لمبادرتي» من SSPDF (SSPDF/src/lib/ecoTopic.js): التوصية الأولى وحدها، اسمًا واحدًا في جزء رابط القادة،
// وبالعقد نفسه الذي يستقبل به القادة (eco-topic.js).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as S from '../../SSPDF/src/lib/ecoTopic.js';
import { ECO_PROOF_FRESH_MS } from '../../SSPDF/src/lib/ecoHub.js';
import * as L from './eco-topic.js';

const src = (f) => readFileSync(join(process.cwd(), f), 'utf8');
const HOME = { key: 'leaders', gate: 'home', url: 'https://leaders.example' };
const STATE = { success: true, ready: true, member: true, apps: [{ key: 'planner', gate: 'free', url: 'https://p.example' }, HOME] };
const PROOF = 'p'.repeat(60);

describe('العقد مع القادة', () => {
  it('الاسم والحد واحد، والتنظيف يعطي النتيجة نفسها', () => {
    expect(S.ECO_TOPIC_PARAM).toBe(L.ECO_TOPIC_PARAM);
    expect(S.ECO_TOPIC_MAX).toBe(L.ECO_TOPIC_MAX);
    for (const v of ['  خدمة\n\tأ ‮لشريحة‏ ب ', 'ا'.repeat(500), '<b>x</b>', '', null, 7]) expect(S.cleanTopic(v)).toBe(L.cleanTopic(v));
  });
  it('ما يرسله SSPDF يستقبله القادة كما هو', () => {
    for (const name of ['خدمة التوصيل × شريحة الشركات', 'A&B = C #1 100%', 'س'.repeat(300)]) {
      const href = S.topicHref(HOME, name);
      expect(L.takeEcoTopic(href.slice(href.indexOf('#')))).toEqual({ found: true, text: L.cleanTopic(name), rest: '' });
    }
    const withProof = S.topicHref(HOME, 'موضوع', { proof: PROOF, at: 1000, now: 1000 });
    expect(withProof).toBe(`https://leaders.example#eco-from=${PROOF}&eco-topic=${encodeURIComponent('موضوع')}`);
    expect(L.takeEcoTopic(withProof.slice(withProof.indexOf('#')))).toEqual({ found: true, text: 'موضوع', rest: `eco-from=${PROOF}` });
  });
});

describe('التوصية الأولى', () => {
  it('أول تركيبة في «أطلق» بترتيبها، ولا شيء بلا تركيبة فيها', () => {
    const ranked = [{ name: 'غير مقيّمة', bucket: 'unscored', isUnscored: true }, { name: 'تالية', bucket: 'next' }, { name: ' الأولى ', bucket: 'launch' }, { name: 'الثانية', bucket: 'launch' }];
    expect(S.topicOf(ranked)).toBe('الأولى');
    for (const r of [[], null, undefined, [{ name: 'x', bucket: 'next' }], [{ name: 'x', bucket: 'launch', isUnscored: true }], [{ bucket: 'launch' }]]) expect(S.topicOf(r)).toBe('');
  });
});

describe('رابط القادة', () => {
  it('القادة من سجل الخادم، للعضو وحده وبعنوان https', () => {
    expect(S.homeApp(STATE)).toBe(HOME);
    for (const s of [null, { ...STATE, member: false, invite: true }, { ...STATE, ready: false }, { ...STATE, success: false }, { ...STATE, apps: [STATE.apps[0]] }, { ...STATE, apps: [{ ...HOME, url: 'http://x.example' }] }, { ...STATE, apps: [{ ...HOME, url: 'javascript:alert(1)' }] }]) expect(S.homeApp(s)).toBeNull();
  });
  it('الإثبات القديم لا يُلحق، وبلا نص أو بلا وجهة لا رابط', () => {
    const enc = encodeURIComponent('م');
    expect(S.topicHref(HOME, 'م', { proof: PROOF, at: 0, now: ECO_PROOF_FRESH_MS })).toBe(`https://leaders.example#eco-topic=${enc}`);
    expect(S.topicHref(HOME, 'م', { proof: 'short', at: 5, now: 5 })).toBe(`https://leaders.example#eco-topic=${enc}`);
    for (const [a, t] of [[null, 'م'], [HOME, ''], [HOME, ' \n '], [{ ...HOME, url: 'http://x' }, 'م']]) expect(S.topicHref(a, t)).toBeNull();
  });
  it('لا ينتقل غير الاسم، ولا قراءة ولا كتابة لخادم من هذا الملف', () => {
    const lib = src('SSPDF/src/lib/ecoTopic.js').replace(/\/\/.*$/gm, '');
    expect(lib).not.toMatch(/fetch\(|\.from\(|\.rpc\(|adj|risk|scores|criteria|currentProject/);
    const screen = src('SSPDF/src/screens/decisionScreens.jsx');
    expect(screen).toContain('const topic = topicOf(p.ranked);');
    expect(screen).toContain('{home && topic && <button');
    expect(screen).toContain('topicHref(home.app, topic, { proof: home.proof, at: home.at })');
  });
});
