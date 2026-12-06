// القادم من أداة إلى القادة (المرحلة 3 من علاج التباس الهوية): الإثبات يُمسح من العنوان، يُسأل عنه مرة، ولا يُدخل أحدًا.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetEcoFrom, askEcoFrom, ECO_FROM_RE, ECO_FROM_TEXT, ecoFromPending, stashEcoFrom, takeEcoFrom } from './eco-from.js';
import { ECO_PROOF_RE as SERVER_RE } from '../../supabase/functions/leaders-api/eco.js';
import { ECO_PROOF_FRESH_MS, ECO_PROOF_RE as TOOL_RE, homeHref } from '../../SSPDF/src/lib/ecoHub.js';

const P = 'A'.repeat(60);
const winOf = (hash, search = '') => {
  const w = { location: { hash, pathname: '/', search }, history: { state: { k: 1 }, replaceState: vi.fn((s, t, u) => { w.url = u; }) } };
  return w;
};

describe('القادم من أداة: الإثبات في العنوان', () => {
  beforeEach(() => _resetEcoFrom());

  it('الشكل واحد في الخادم والأداة والقادة', () => {
    expect(ECO_FROM_RE.source).toBe(SERVER_RE.source);
    expect(TOOL_RE.source).toBe(SERVER_RE.source);
  });

  it('يُفصل عن بقية الجزء، والفاسد والمكرر يُمسح ولا يُستعمل', () => {
    expect(takeEcoFrom('#eco-from=' + P)).toEqual({ proof: P, found: true, rest: '' });
    expect(takeEcoFrom('#a=1&eco-from=' + P + '&b=2')).toEqual({ proof: P, found: true, rest: 'a=1&b=2' });
    expect(takeEcoFrom('#eco-from=short')).toEqual({ proof: null, found: true, rest: '' });
    expect(takeEcoFrom('#eco-from=' + P + '&eco-from=' + P)).toEqual({ proof: null, found: true, rest: '' });
    expect(takeEcoFrom('#eco-from=%E0%A4%A')).toEqual({ proof: null, found: true, rest: '' });
    expect(takeEcoFrom('#tab=x')).toEqual({ proof: null, found: false, rest: 'tab=x' });
    expect(takeEcoFrom('')).toEqual({ proof: null, found: false, rest: '' });
  });

  it('يُمسح من العنوان قبل الرسم ويبقى الباقي كما هو', () => {
    const w = winOf('#eco-from=' + P + '&x=1', '?tab=profile');
    expect(stashEcoFrom(w)).toBe(true);
    expect(w.url).toBe('/?tab=profile#x=1');
    expect(w.url).not.toContain(P);
    expect(ecoFromPending()).toBe(true);
    const clean = winOf('#x=1');
    _resetEcoFrom();
    expect(stashEcoFrom(clean)).toBe(false);
    expect(clean.history.replaceState).not.toHaveBeenCalled();
    const bad = winOf('#eco-from=nope');
    expect(stashEcoFrom(bad)).toBe(false);
    expect(bad.url).toBe('/');
  });

  it('بجلسة: يُسأل بجلسة المشارك، والحساب نفسه لا يعرض شيئًا، والمختلف يعيد بريد المصدر', async () => {
    stashEcoFrom(winOf('#eco-from=' + P));
    const viaSession = vi.fn(async () => ({ success: true, known: true, same: false, email: 'b@x.sa' }));
    const open = vi.fn();
    expect(await askEcoFrom(true, { viaSession, open })).toEqual({ conflict: 'b@x.sa' });
    expect(viaSession).toHaveBeenCalledWith('eco.from.me', { proof: P });
    expect(open).not.toHaveBeenCalled();
    // مرة واحدة: بعدها لا إثبات ولا سؤال
    expect(ecoFromPending()).toBe(false);
    expect(await askEcoFrom(true, { viaSession, open })).toBe(null);
    expect(viaSession).toHaveBeenCalledTimes(1);
    stashEcoFrom(winOf('#eco-from=' + P));
    expect(await askEcoFrom(true, { viaSession: async () => ({ success: true, known: true, same: true }), open })).toBe(null);
  });

  it('بلا جلسة: يُسأل بلا رمز، ويُعاد البريد لتعبئة حقل الدخول وحده', async () => {
    stashEcoFrom(winOf('#eco-from=' + P));
    const open = vi.fn(async () => ({ success: true, known: true, email: 'b@x.sa', from: 'sspdf' }));
    const viaSession = vi.fn();
    expect(await askEcoFrom(false, { viaSession, open })).toEqual({ prefill: 'b@x.sa' });
    expect(open).toHaveBeenCalledWith('eco.from', { proof: P });
    expect(viaSession).not.toHaveBeenCalled();
  });

  it('أي تعذّر: لا شيء', async () => {
    for (const r of [null, { success: false }, { success: true, known: false }, { success: true, known: true }, { success: true, known: true, email: '' }]) {
      stashEcoFrom(winOf('#eco-from=' + P));
      expect(await askEcoFrom(false, { open: async () => r })).toBe(null);
    }
    stashEcoFrom(winOf('#eco-from=' + P));
    expect(await askEcoFrom(true, { viaSession: async () => { throw new Error('x'); } })).toBe(null);
  });

  it('القادة لا يُدخل بالإثبات: لا يُكتب في مخزن ولا يُنشئ جلسة، والخروج ثم الدخول المعتاد وحده', () => {
    const src = readFileSync('leaders-app/src/eco-from.js', 'utf8');
    expect(src).not.toMatch(/localStorage|sessionStorage|session\.set|auth\.verify|auth\.start/);
    const app = readFileSync('leaders-app/src/App.jsx', 'utf8');
    expect(app).toMatch(/const ecoSwitch = async \(\) => \{[\s\S]{0,200}await signOut\('participant'\);[\s\S]{0,300}setEcoMail\(email \|\| ''\);/);
    expect(app).toContain('initialEmail={ecoMail}');
    expect(ECO_FROM_TEXT.stay).toBe('ابقَ في الحساب الحالي');
    expect(ECO_FROM_TEXT.go).toBe('أكمل بحساب المصدر');
  });
});

describe('رابط القادة في الأداة', () => {
  const home = { key: 'leaders', gate: 'home', url: 'https://leaders.example/' };
  it('يحمل الإثبات بعد # لمصدر الهوية وحده، وبلا إثبات صالح الرابط كما كان', () => {
    expect(homeHref(home, P)).toBe('https://leaders.example/#eco-from=' + P);
    expect(homeHref({ ...home, url: 'https://leaders.example/#old' }, P)).toBe('https://leaders.example/#eco-from=' + P);
    expect(homeHref(home, null)).toBe(home.url);
    expect(homeHref(home, 'bad proof')).toBe(home.url);
    expect(homeHref({ key: 'matrix', gate: 'free', url: 'https://m.example/' }, P)).toBe('https://m.example/');
    expect(homeHref({ ...home, url: 'http://leaders.example/' }, P)).toBe('http://leaders.example/');
    expect(ECO_PROOF_FRESH_MS).toBeLessThan(10 * 60 * 1000);
  });
});
