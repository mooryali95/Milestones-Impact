// حماية التكرار: الكشف بمفتاح الاسم نفسه (nameKey) الذي يحذّر به الإضافة والاستيراد، والقناع الجزئي للجوال في «قارن»
import { describe, expect, it } from 'vitest';
import { dupPairKey, duplicatePeers, maskPhoneTail, nameKey } from '../../supabase/functions/leaders-api/phone-key.js';
import { DUP_VIEW, isMaybeDup } from './screens/Participants.jsx';

const p = (id, full_name, extra = {}) => ({ id, full_name, organization_id: 'o1', cohort_id: 'c1', status: 'pending_approval', is_demo: false, ...extra });

describe('duplicatePeers', () => {
  it('يطابق بالاسم المطبَّع نفسه (الهمزة والمسافات والتشكيل)', () => {
    expect(nameKey('يوسف أبو بكر شريف')).toBe(nameKey('يُوسف ابوبكر  شريف'));
    const m = duplicatePeers([p('a', 'يوسف أبو بكر شريف'), p('b', 'يوسف ابوبكر شريف'), p('c', 'منى')]);
    expect(m.get('a')).toEqual(['b']);
    expect(m.get('b')).toEqual(['a']);
    expect(m.has('c')).toBe(false);
  });
  it('جهة أو دفعة مختلفة لا تُعد تكرارًا', () => {
    expect(duplicatePeers([p('a', 'سامر نوفل'), p('b', 'سامر نوفل', { organization_id: 'o2' })]).size).toBe(0);
    expect(duplicatePeers([p('a', 'سامر نوفل'), p('b', 'سامر نوفل', { cohort_id: 'c2' })]).size).toBe(0);
  });
  it('المنسحب والموقوف والتجريبي خارج الكشف، والاسم القصير لا يُقارن', () => {
    expect(duplicatePeers([p('a', 'سامر نوفل'), p('b', 'سامر نوفل', { status: 'withdrawn' })]).size).toBe(0);
    expect(duplicatePeers([p('a', 'سامر نوفل'), p('b', 'سامر نوفل', { is_demo: true })]).size).toBe(0);
    expect(duplicatePeers([p('a', 'س'), p('b', 'س')]).size).toBe(0);
  });
  it('«ليس مكررًا» يُسقط الزوج بمفتاحه في أي ترتيب', () => {
    expect(dupPairKey('b', 'a')).toBe(dupPairKey('a', 'b'));
    expect(duplicatePeers([p('a', 'سامر نوفل'), p('b', 'سامر نوفل')], new Set([dupPairKey('b', 'a')])).size).toBe(0);
  });
});

describe('قائمة المشاركين', () => {
  it('الوسم من maybe_duplicate_of', () => {
    expect(DUP_VIEW).toBe('dup');
    expect(isMaybeDup({ maybe_duplicate_of: ['x'] })).toBe(true);
    expect(isMaybeDup({})).toBe(false);
  });
  it('الجوال مقنَّع بآخر ثلاثة أرقام', () => {
    expect(maskPhoneTail('+966551234567')).toBe('•••••••••567');
    expect(maskPhoneTail('')).toBe('');
  });
});
