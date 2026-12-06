import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(join(__dirname, 'screens/CapstoneReview.jsx'), 'utf8');
const dj = src.slice(src.indexOf('export function DocJourney'), src.indexOf('function CompareChapters'));

describe('مسيرة الوثيقة عند الخبير من مصدر الإدارة نفسه (detail-view.js)', () => {
  it('تستورد قواعد العرض من الوحدة المشتركة لا قاعدة محلية', () => {
    expect(src).toMatch(/import \{ canResetBaseline, journeyEmptyAr \} from '..\/..\/..\/supabase\/functions\/leaders-api\/detail-view\.js'/);
  });
  it('المسيرة الفارغة سطر واحد، ولا سطر «لا خط أساس» منفصل', () => {
    expect(dj).toMatch(/journeyEmptyAr\(j, JOURNEY_AR\)[^\n]*data-testid="journey-empty"/);
    expect(dj).not.toMatch(/j && !j\.baseline && <p/);
  });
  it('تقييم خط الأساس مطوي تحت «أدوات خط الأساس» ولا يظهر قبل وجوده، ولا أداة إعادة تحديد للخبير', () => {
    const tools = dj.indexOf('data-testid="baseline-tools"');
    expect(tools).toBeGreaterThan(0);
    expect(dj.lastIndexOf('canResetBaseline(j)', tools)).toBeGreaterThan(0);
    expect(dj.indexOf('data-testid="baseline-assess"')).toBeGreaterThan(tools);
    expect(dj).toMatch(/JOURNEY_AR\.tools/);
    expect(dj).not.toMatch(/baseline-reset/);
  });
});
