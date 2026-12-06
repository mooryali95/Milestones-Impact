// T-09: حارس restore-drill.sh يرفض توجيه DRILL_DB_URL إلى Supabase قبل أي قراءة، ويطلب إذنًا صريحًا لمضيف غير محلي
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCRIPT = join(import.meta.dirname, 'restore-drill.sh');
// مجلد محلي فارغ: إن تجاوز الحارس سقط السكربت عند «لا بيان»، فلا شبكة ولا R2 في الاختبار
const empty = mkdtempSync(join(tmpdir(), 'drill-guard-'));
const run = (url, extra = {}) => spawnSync('bash', [SCRIPT, empty], { env: { ...process.env, DRILL_DB_URL: url, DRILL_ALLOW_REMOTE: '', ...extra }, encoding: 'utf8' });

describe('restore-drill.sh: حارس القاعدة الهدف (T-09)', () => {
  for (const url of [
    'postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres',
    'postgresql://postgres.abc:x@aws-0-eu-central-1.pooler.supabase.com:6543/postgres',
    'postgres://u:p@DB.ABC.SUPABASE.CO/postgres',
  ]) {
    it(`يرفض Supabase حتى مع DRILL_ALLOW_REMOTE=1: ${url.split('@')[1]}`, () => {
      const r = run(url, { DRILL_ALLOW_REMOTE: '1' });
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('يشير إلى Supabase');
    });
  }
  it('يرفض مضيفًا غير محلي بلا إذن صريح', () => {
    const r = run('postgresql://u:p@10.0.0.5:5432/postgres');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('مضيف غير محلي');
  });
  it('يرفض رابطًا غير صالح', () => {
    const r = run('not a url');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('ليس رابط اتصال صالحًا');
  });
  for (const url of ['postgresql://postgres:drill@localhost:54329/postgres', 'postgresql://p:d@127.0.0.1:5432/postgres', 'postgresql://p:d@[::1]:5432/postgres']) {
    it(`يمر بالمحلي فيصل إلى قراءة البيان: ${url.split('@')[1]}`, () => {
      const r = run(url);
      expect(r.stderr).not.toContain('DRILL_DB_URL');
    });
  }
  it('يمر بمضيف غير محلي مع DRILL_ALLOW_REMOTE=1', () => {
    expect(run('postgresql://u:p@10.0.0.5:5432/postgres', { DRILL_ALLOW_REMOTE: '1' }).stderr).not.toContain('DRILL_DB_URL');
  });
});
