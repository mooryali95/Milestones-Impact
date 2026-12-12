// @vitest-environment node
// حارس العلنية (تصور استقبال الأدوات v2، الخيار أ): نص الأدوات مصدره المستودع الخاص، ويصل الخادم من القاعدة وحدها.
// فلا أداة في هذا المستودع العام غير الأداة المصطنعة، بأي امتداد وبترويسة أو بلاها، ولا أثر لها في الحزمة المبنية.
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseTool } from './validate.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const tracked = execSync('git ls-files -z', { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).split('\0').filter(Boolean);
const BINARY = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.woff', '.woff2', '.ttf', '.otf', '.eot', '.pdf', '.mp4', '.webm',
  '.mp3', '.wav', '.ogg', '.zip', '.gz', '.br', '.pptx', '.docx', '.xlsx', '.wasm', '.avif', '.psd', '.ai', '.sketch', '.bin', '.lock']);
const MAX = 4 * 1024 * 1024;
// متن أداة: ثلاثة عناوين بنود فأكثر بمراسيها الثابتة، أو ترويسة tool_id في أول الملف (بأي صيغة، ومنها JSON)
const ANCHOR_HEAD = /^#{2,3}\s+.+\{#(?:what|flow|how|example|mistakes|good|consult|source)\}\s*$/gm;
const FRONT = /^(?:---\s*\n(?:#.*\n)*\s*["']?tool_id["']?\s*[:=]|\s*\{\s*"tool_id"\s*:)/;
const looksLikeTool = (s) => FRONT.test(s) || new Set([...s.matchAll(ANCHOR_HEAD)].map((m) => m[0].match(/\{#(\w+)\}/)[1])).size >= 3;
const text = (p) => { try { const st = statSync(p); return st.isFile() && st.size <= MAX && !BINARY.has(extname(p).toLowerCase()) ? readFileSync(p, 'utf8') : null; } catch { return null; } };
const FIXTURE = 'scripts/tools/fixtures/T-FIXTURE.md';

describe('حارس العلنية', () => {
  it('لا أداة في الملفات المتتبعة غير الأداة المصطنعة', () => {
    const hits = tracked.filter((f) => !/^(leaders|admin)\//.test(f)).filter((f) => { const s = text(join(ROOT, f)); return s !== null && looksLikeTool(s); });
    expect(hits).toEqual([FIXTURE]);
    expect(parseTool(readFileSync(join(ROOT, FIXTURE), 'utf8')).meta.fixture).toBe(true);
  }, 180_000);

  it('الحارس يكشف متنًا بلا ترويسة، وترويسة JSON، ولا يكشف ذكر المراسي في نص', () => {
    expect(looksLikeTool('## أ {#what}\nx\n## ب {#how}\ny\n## ج {#mistakes}\nz')).toBe(true);
    expect(looksLikeTool('{ "tool_id": "M-T-charter" }')).toBe(true);
    expect(looksLikeTool('---\ntool_id: M-T-x\n---')).toBe(true);
    expect(looksLikeTool('المراسي `{#what}` و`{#how}` و`{#mistakes}` في الصيغة.\n```\ntool_id: M-T-x\n```')).toBe(false);
  });

  it('لا مجلد محتوى أدوات في المستودع العام', () => {
    expect(tracked.some((f) => /(^|\/)(?:content\/(?:initiative-guide\/)?tools|tool-pages)\//.test(f))).toBe(false);
  });

  it('الحزمة المبنية لا تحمل أداة', () => {
    for (const dir of ['leaders', 'admin']) {
      const p = join(ROOT, dir);
      if (!existsSync(p)) continue;
      const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
      for (const f of walk(p)) {
        const s = text(f);
        if (s === null) continue;
        expect(s.includes('T-FIXTURE'), f).toBe(false);
        expect(looksLikeTool(s), f).toBe(false);
      }
    }
  }, 120_000);

  it('التطبيقان لا يستوردان قواعد الأدوات', () => {
    const src = tracked.filter((f) => /^(leaders-app|admin-app|src)\/.*\.(js|jsx)$/.test(f) && !f.endsWith('.test.js'));
    for (const f of src) expect(/scripts\/tools\//.test(readFileSync(join(ROOT, f), 'utf8')), f).toBe(false);
  });
});
