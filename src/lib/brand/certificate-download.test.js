// @vitest-environment jsdom
// «تحميل PDF» في الشهادة سلوكًا لا نصًا (فحص التصدير 2026-12-01): بتذكرة وعامل سليم يُحفظ ملف المولّد المتجهي،
// وحين يتعذر العامل أو لا تذكرة (صفحة التحقق العامة) تُفتح الطباعة بعد الخطوط، ولا يُحفظ شيء.
import { afterEach, describe, expect, it, vi } from 'vitest';

const saved = vi.fn();
vi.mock('./pdf.js', () => ({ embedAssets: async (h) => h, fetchAsset: vi.fn(), saveBlob: saved }));
const { downloadCertificate } = await import('./certificate.js');

const cert = { kind: 'completion_success', serial: 'MI-LDR-2026-7K3QX9', name_ar: 'سارة الأحمد', program_ar: 'برنامج القادة', program_en: 'Leaders Program',
  issued_at: '2026-10-23T09:00:00Z', signatories: [], verify_url: 'https://leaders.example/v/MI-LDR-2026-7K3QX9' };
const popup = () => ({ document: { fonts: { ready: Promise.resolve() } }, print: vi.fn() });
const ticket = async () => ({ url: 'https://pdf.example.test', ticket: 't1' });

afterEach(() => { saved.mockClear(); vi.unstubAllGlobals(); });

describe('downloadCertificate', () => {
  it('بتذكرة: يرسل HTML الطباعة للعامل ويحفظ ملف PDF باسم الشهادة', async () => {
    const fetch = vi.fn(async () => new Response(new Blob(['%PDF-1.7']), { status: 200, headers: { 'content-type': 'application/pdf' } }));
    vi.stubGlobal('fetch', fetch);
    const win = popup();
    expect(await downloadCertificate(win, cert, '', { pdf: ticket })).toBe('server');
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://pdf.example.test/pdf');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ ticket: 't1', name: 'شهادة إتمام بنجاح - سارة الأحمد - 2026-10-23 - MI-LDR-2026-7K3QX9' });
    expect(body.html).toContain('سارة الأحمد');
    expect(saved).toHaveBeenCalledTimes(1);
    expect(saved.mock.calls[0][1]).toEqual({ title: 'شهادة إتمام بنجاح - سارة الأحمد - 2026-10-23 - MI-LDR-2026-7K3QX9' });
    expect(win.print).not.toHaveBeenCalled();
  });

  it('العامل يرد بغير PDF أو يتعذر: الطباعة بدل ملف فارغ', async () => {
    for (const reply of [async () => new Response('busy', { status: 503 }), async () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }), async () => { throw new TypeError('offline'); }]) {
      vi.stubGlobal('fetch', vi.fn(reply));
      const win = popup();
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(await downloadCertificate(win, cert, '', { pdf: ticket })).toBe('print');
      expect(win.print).toHaveBeenCalledTimes(1);
      warn.mockRestore();
    }
    expect(saved).not.toHaveBeenCalled();
  });

  it('بلا تذكرة: الطباعة مباشرة ولا طلب للعامل', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const win = popup();
    expect(await downloadCertificate(win, cert, '', { pdf: async () => null })).toBe('print');
    expect(fetch).not.toHaveBeenCalled();
    expect(win.print).toHaveBeenCalledTimes(1);
  });
});
