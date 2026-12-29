// @vitest-environment jsdom
// كتاب الإدارة المفتوح (OpenBook.jsx): متن الباب بمستواه وأداة كل قسم
import { describe, expect, it } from 'vitest';
import { masterText, withTools } from '../../shared/master-book/OpenBook.jsx';

const MD = ['## الأول', 'نص عام.', '::: min=advanced', 'للمتقدم وحده.', '## قسم متقدم', 'متنه.', ':::', '## الأخير', 'خاتمة.'].join('\n\n');

describe('متن الكتاب الأم للعرض', () => {
  it('كل المستويات: ما خُص بمستوى في كتلته باسمه، والعناوين على مستوى المتن فتُعرف الأقسام بترتيبها', () => {
    const { html, keys } = masterText(MD, 'all');
    expect(keys).toEqual(['الأول', 'قسم متقدم', 'الأخير']);
    const box = document.createElement('div');
    box.innerHTML = html;
    expect(box.querySelectorAll(':scope > h3')).toHaveLength(3);
    expect(box.querySelectorAll('.ob-tier').length).toBeGreaterThan(0);
    expect(box.textContent).not.toMatch(/[◆◇]|:::/);
    expect(box.querySelector('.ob-tier').textContent).toContain('للمتقدم وحده.');
  });
  it('مستوى أدنى لا يرى ما فوقه، والمفاتيح للظاهر وحده', () => {
    const { html, keys } = masterText(MD, 'beginner');
    expect(keys).toEqual(['الأول', 'الأخير']);
    expect(html).not.toContain('للمتقدم وحده');
  });
  it('أداة القسم: عدد ما ينتظر، واسمها يُقرأ ومُهرَّب', () => {
    const out = withTools('<h3>أ</h3><p>x</p><h3>ب</h3>', ['أ', 'ب"<'], (k) => (k === 'أ' ? 2 : 0));
    expect(out).toContain('data-ob="0"');
    expect(out).toContain('أدوات القسم: أ، 2 بانتظار النظر');
    expect(out).toContain('>2</button>');
    expect(out).not.toContain('ب"<');
  });
});
