// أعمدة الجهة بلا شعارها (ORG_COLS_NO_LOGO في core.ts): تطابق أعمدة leaders.organizations في لقطة المخطط ناقصًا logo،
// فعمود يُضاف بترحيل ولا يُضاف إلى القائمة يُكشف هنا، لا بقراءة ترد undefined في الإنتاج. ومن يحتاج الشعار يقرؤه بنفسه
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
const api = (f) => read(`supabase/functions/leaders-api/${f}`);

describe('قراءة الجهة بلا شعارها', () => {
  it('القائمة هي أعمدة الجدول كلها إلا logo', () => {
    const sql = read('supabase/schema/baseline.sql');
    const from = sql.indexOf('create table if not exists leaders.organizations (');
    const table = sql.slice(from, sql.indexOf('\n);', from));
    const cols = table.split('\n').slice(1).map((l) => l.trim()).filter((l) => l && !l.startsWith('constraint')).map((l) => l.split(/\s+/)[0]);
    expect(cols).toContain('logo');
    const listed = api('core.ts').match(/export const ORG_COLS_NO_LOGO = '([^']+)'/)[1].split(', ');
    expect([...listed].sort()).toEqual(cols.filter((c) => c !== 'logo').sort());
  });
  it('جلسة المنسق مع كل طلب، والتذكير، وبطاقة الأداء، والإسناد، والحجب، ومكتب اليوم: بلا الشعار', () => {
    expect(api('coordinator.ts')).toContain("select(`*, organizations(${ORG_COLS_NO_LOGO})`)");
    for (const f of ['nudges.ts', 'scorecard.ts', 'team.ts', 'capstone-ai.ts']) expect(api(f), f).not.toContain("from('organizations').select('*')");
    expect(api('today-desk.ts')).toContain('orgs({ logo: false })');
  });
  it('نموذج الجهة في الإدارة يبقى بشعاره: admin.orgs وadmin.org يقرآن الصف كاملًا', () => {
    const admin = api('admin.ts');
    expect(admin).toContain("select(logo ? '*' : ORG_COLS_NO_LOGO)");
    expect(admin).toContain("must(await db.from('organizations').select('*').eq('id', id).maybeSingle())");
    expect(api('index.ts')).toContain("'admin.orgs': () => A.orgs(),");
  });
});
