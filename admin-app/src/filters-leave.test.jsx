// @vitest-environment jsdom
// مغادرة قائمة تمحو فلاترها من عنوانها، ولا تمحو سؤال الشاشة التالية (كان ?new= يضيع عند الانتقال من المشاركين والجهات)
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { useFilters } from './FilterBar.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const List = () => { useFilters(['q'], { q: 'سارة' }); return null; };
afterEach(() => { window.location.hash = ''; });
const leaveTo = async (hash) => {
  window.location.hash = '#/leaders/participants';
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<List />));
  expect(window.location.hash).toContain('participants?q=');
  if (hash) window.location.hash = hash;
  await act(async () => root.unmount());
  return window.location.hash;
};
describe('مغادرة قائمة بفلاتر', () => {
  it('سؤال الشاشة التالية يبقى', async () => { expect(await leaveTo('#/leaders/programs?new=')).toBe('#/leaders/programs?new='); });
  it('والعنوان نفسه يعود بلا فلاتر', async () => { expect(await leaveTo('')).toBe('#/leaders/participants'); });
});
