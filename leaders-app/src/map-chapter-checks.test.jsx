// @vitest-environment jsdom
// تقرير المالك 2026-12-06: شارة «ملاحظة للتحسين» على فصول لم تبدأ في خط الوثيقة، وفتح الفصل لا يُظهر شيئًا.
// الحارس: الشارة حيث يُعمل بها وحدها (chapterChecks)، وما تعدّه يظهر داخل الفصل بعينه، من مصدر واحد للخط والفصل.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { Spine } from './screens/InitiativeMap.jsx';
import ChapterChecks from './screens/ChapterChecks.jsx';
import { capstoneChecks } from '../../supabase/functions/leaders-api/capstone.js';
import { chapterCheckGroups, chapterChecks, checkDetailAr, checkOtherChapters, checksOn } from '../../supabase/content/initiative-guide/v1/spine.js';
import { CHECK_CHAPTERS } from '../../supabase/functions/leaders-api/stuck.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const render = (el) => { const div = document.createElement('div'); document.body.appendChild(div); const r = createRoot(div); act(() => r.render(el)); return div; };

// النماذج من الهجرة نفسها (كما في capstone.test.js)، فتُحسب الفحوص كما يحسبها الخادم
const sql = readFileSync(resolve(process.cwd(), 'supabase/migrations/20261029120000_leaders_capstone.sql'), 'utf8');
const MODELS = {};
for (const m of sql.matchAll(/\('(\w+)', '([a-z-]+)', \d+, \$q\$[^$]*\$q\$[\s\S]*?\$q\$(\[[\s\S]*?\])\$q\$::jsonb\)/g)) MODELS[m[2]] = { key: m[2], dimension: m[1], fields: JSON.parse(m[3]) };
MODELS['benefits-register'] = { key: 'benefits-register', dimension: 'impact', fields: [{ key: 'benefits', type: 'table', columns: ['المنفعة', 'المؤشر وطريقة القياس', 'خط الأساس', 'المستهدف', 'المالك بعد التسليم'] }] };

// وثيقة المالك في اللقطة: البطاقة والمبرر منتهيان (المبرر بلا «عدم التدخل»)، وسجل المنافع وهيكل التجزئة والحوكمة والتكلفة والجدول لم تبدأ
const KEYS = ['initiative-charter', 'options-analysis', 'benefits-register', 'governance', 'wbs', 'schedule', 'cost-plan'];
const STARTED = { 'initiative-charter': 'submitted', 'options-analysis': 'submitted' };
const SECTIONS = KEYS.map((k, i) => ({ id: `m${i + 1}`, key: k, title: `فصل ${k}`, n: i + 1, complete: !!STARTED[k], status: STARTED[k] || null, updated_at: STARTED[k] ? '2026-12-01T00:00:00Z' : null }));
const answers = {
  'initiative-charter': { title: 'مبادرة', start: '2026-01-01', end: '2026-12-31' },
  'options-analysis': { options: [['منصة موحدة', '', '', '', '']] },
};
const CHECKS = capstoneChecks({ scope: 'project', models: Object.fromEntries(KEYS.map((k) => [k, MODELS[k]])), answers });
const sec = (k) => SECTIONS.find((s) => s.key === k);
const keysOn = (k, secs = SECTIONS) => chapterChecks(CHECKS, secs.find((s) => s.key === k), secs).map((c) => c.key);

describe('chapterChecks: الملاحظة حيث يُعمل بها', () => {
  it('الخادم يفشّل فحوص الجداول الفارغة (سبب الشارات)، والعرض القديم يضعها على فصول لم تبدأ', () => {
    const failing = CHECKS.filter((c) => !c.ok).map((c) => c.key);
    expect(failing).toEqual(expect.arrayContaining(['do-nothing', 'wbs-owner', 'raci-cover', 'cost-cover', 'dates', 'benefit-owner']));
    // ما كان يعرضه الخط قبل الإصلاح (checksOn وحده): 2 أو أكثر على هيكل التجزئة وهو لم يبدأ
    expect(checksOn(CHECKS, 'wbs', CHECK_CHAPTERS).length).toBeGreaterThanOrEqual(2);
    expect(checksOn(CHECKS, 'benefits-register', CHECK_CHAPTERS).length).toBe(1);
  });
  it('فصل لم يبدأ: لا ملاحظة عليه', () => {
    for (const k of ['benefits-register', 'wbs', 'schedule', 'governance', 'cost-plan']) expect(keysOn(k), k).toEqual([]);
  });
  it('فصل بدأه وفيه خلل حقيقي: ملاحظته باقية', () => {
    expect(keysOn('options-analysis')).toEqual(['do-nothing']);
  });
  it('فحص يقرأ فصلين لا يظهر ما دام أحدهما لم يبدأ: المصفوفة لا تُطالب بتغطية هيكل لم يُكتب', () => {
    const secs = SECTIONS.map((s) => (s.key === 'governance' ? { ...s, status: 'draft', updated_at: '2026-12-02T00:00:00Z' } : s));
    expect(keysOn('governance', secs)).not.toContain('raci-cover');
    const both = secs.map((s) => (s.key === 'wbs' ? { ...s, status: 'draft', updated_at: '2026-12-02T00:00:00Z' } : s));
    expect(keysOn('governance', both)).toContain('raci-cover');
    expect(keysOn('wbs', both)).toContain('raci-cover');
    // والفصل الآخر غائب عن وثيقة المشارك في مستواه: لا يمنع الفحص
    expect(keysOn('governance', both.filter((s) => s.key !== 'cost-plan'))).toContain('raci-cover');
  });
  it('فصل خارج طلب التعديل أو مؤجل لا يُكتب الآن: لا ملاحظة عليه', () => {
    expect(chapterChecks(CHECKS, { ...sec('options-analysis'), outside: true }, SECTIONS)).toEqual([]);
    expect(chapterChecks(CHECKS, { ...sec('options-analysis'), deferred: true }, SECTIONS)).toEqual([]);
  });
  it('التفصيل بقائمة فارغة لا يُعرض، والفصل الآخر للفحص يُعرض زرًا', () => {
    expect(checkDetailAr('حزم بلا مالك: ')).toBeNull();
    expect(checkDetailAr('حزم بلا مالك: W1')).toBe('حزم بلا مالك: W1');
    expect(checkDetailAr(null)).toBeNull();
    expect(checkOtherChapters({ key: 'raci-cover' }, sec('governance'), SECTIONS).map((s) => s.key)).toEqual(['wbs']);
  });
});

describe('الخط وداخل الفصل من مصدر واحد', () => {
  it('الخط لا يضع شارة على فصل لم يبدأ، ويضعها على الفصل الذي فيه الخلل', () => {
    const el = render(<Spine sections={SECTIONS} checks={CHECKS} status="draft" onOpen={() => {}} />);
    expect(el.querySelectorAll('[data-state="empty"] .sp-check')).toHaveLength(0);
    expect(el.querySelector('[data-chapter="wbs"] .sp-check')).toBeNull();
    expect(el.querySelector('[data-chapter="benefits-register"] .sp-check')).toBeNull();
    expect(el.querySelector('[data-chapter="options-analysis"] .sp-check').textContent).toContain('ملاحظة للتحسين');
  });
  it('داخل الفصل: ما تعدّه الشارة بعينه، بعنوانه وما يُفعل به', () => {
    const el = render(<ChapterChecks sections={SECTIONS} checks={CHECKS} current={sec('options-analysis').id} />);
    const box = el.querySelector('[data-chapter-checks]');
    expect(box.getAttribute('data-chapter-checks')).toBe('1');
    expect(box.querySelector('[data-check="do-nothing"]').textContent).toContain('عدم التدخل');
    expect(box.textContent).toContain('ملاحظة للتحسين في هذا الفصل');
    expect(box.textContent).not.toMatch(/[–—]/);
    expect(render(<ChapterChecks sections={SECTIONS} checks={CHECKS} current={sec('wbs').id} />).querySelector('[data-chapter-checks]')).toBeNull();
  });
  it('بند «ما بقي» يقفز إلى فصل لم يبدأ أو ينتظر فصلًا آخر: يجد بنده فيه بما ينتظره، لا فراغًا', () => {
    // taskTarget في صفحة الوثيقة يقفز إلى أول فصل في CHECK_CHAPTERS، فكل فحص مفتوح يظهر داخل ذلك الفصل نشطًا أو منتظرًا
    const govOnly = SECTIONS.map((s) => (s.key === 'governance' ? { ...s, status: 'draft', updated_at: '2026-12-02T00:00:00Z' } : s));
    for (const secs of [SECTIONS, govOnly]) {
      for (const c of CHECKS.filter((x) => !x.ok)) {
        const first = secs.find((s) => (CHECK_CHAPTERS[c.key] || []).includes(s.key));
        if (!first) continue;
        const g = chapterCheckGroups(CHECKS, first, secs);
        expect([...g.active, ...g.waiting.map((w) => w.check)].map((x) => x.key), `${c.key} في ${first.key}`).toContain(c.key);
      }
    }
    // الحوكمة بدأت والهيكل فارغ: تغطية المصفوفة منتظرة باسم الهيكل وزر يفتحه، والشارة لا تعدّها
    const opened = [];
    const el = render(<ChapterChecks sections={govOnly} checks={CHECKS} current={sec('governance').id} onOpen={(id) => opened.push(id)} />);
    const box = el.querySelector('[data-chapter-waiting]');
    expect(box.querySelector('[data-chapter-checks]')).toBeNull();
    const li = box.querySelector('[data-checks-waiting] [data-check="raci-cover"]');
    expect(li.textContent).toContain('يُحتسب حين تبدأ فصل: فصل wbs');
    act(() => li.querySelector('button').click());
    expect(opened).toEqual([sec('wbs').id]);
    expect(box.textContent).not.toMatch(/[–—]/);
    // فصل لم يبدأ: بنده منتظر بهذا الفصل نفسه، بلا تفصيل قائمته الفارغة
    const ben = render(<ChapterChecks sections={SECTIONS} checks={CHECKS} current={sec('benefits-register').id} />);
    expect(ben.querySelector('[data-chapter-checks]')).toBeNull();
    expect(ben.querySelector('[data-check="benefit-owner"]').textContent).toContain('يُحتسب حين تكتب في هذا الفصل.');
    expect(ben.querySelector('#ch-checks-h').textContent).toBe('فحص يُحتسب بعد أن تبدأ الكتابة');
  });
  it('ChapterChecks بلا أنماط ولا خريطة: كتاب القائد يستورد Models فلا يجرّ spine.css ولا الخط', () => {
    const src = readFileSync(resolve(process.cwd(), 'leaders-app/src/screens/ChapterChecks.jsx'), 'utf8');
    expect(src).not.toMatch(/import\s+['"][^'"]+\.css['"]/);
    expect(src).not.toMatch(/InitiativeMap|v1\/spine\.js/);
    const models = readFileSync(resolve(process.cwd(), 'leaders-app/src/screens/Models.jsx'), 'utf8');
    expect(models).not.toMatch(/from '\.\/InitiativeMap\.jsx'/);
  });
  it('الفصل الآخر للفحص زر يفتحه', () => {
    const secs = SECTIONS.map((s) => (['governance', 'wbs'].includes(s.key) ? { ...s, status: 'draft', updated_at: '2026-12-02T00:00:00Z' } : s));
    const opened = [];
    const el = render(<ChapterChecks sections={secs} checks={CHECKS} current={sec('governance').id} onOpen={(id) => opened.push(id)} />);
    const btn = [...el.querySelectorAll('[data-check="raci-cover"] button')].find((b) => b.textContent.includes('فصل wbs'));
    act(() => btn.click());
    expect(opened).toEqual([sec('wbs').id]);
  });
  it('ModelView يعرض ملاحظات الفصل من فحوص الخط نفسها', () => {
    const src = readFileSync(resolve(process.cwd(), 'leaders-app/src/screens/Models.jsx'), 'utf8');
    expect(src).toMatch(/<ChapterChecks sections=\{nav\.props\.sections\} checks=\{nav\.props\.checks\} current=\{nav\.props\.current\}/);
  });
});
