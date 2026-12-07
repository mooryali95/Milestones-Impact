#!/usr/bin/env node
// حارس طلب الدمج (T-31): لا يُسجَّل ترحيل مطبقًا في الطلب نفسه الذي يضيفه. السطر الجديد في applied-manifest.json
// يجب أن يكون ترحيله في قاعدة الدمج قبل الطلب، فلا يُسجَّل ما لم يُدمج ثم يُطبَّق من main (migrate.yml لا يطبّق إلا منه).
// يعمل على طلبات الدمج وحدها مقارنًا بقاعدة الدمج، ويُتخطى خارجها (الدفع إلى main). دمج main في الفرع يمر: ترحيلات main
// وأسطرها في القاعدة أصلًا. قراءة فقط، بلا أسرار ولا شبكة إلا جلب القاعدة.
//   node scripts/db/manifest-guard.mjs                 (في ci.yml: القاعدة من GITHUB_BASE_REF، يجلبها الحارس نفسه)
//   node scripts/db/manifest-guard.mjs --base=<مرجع>   (محليًا، مثل --base=origin/main)
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { MIGRATIONS, readManifest } from './applied-manifest.mjs';

// خالصة: أسماء سُجّلت في الطلب وترحيلها ليس في القاعدة
export function recordedWithoutBase(baseManifest, headManifest, baseNames) {
  const inBase = new Set(baseNames);
  return Object.keys(headManifest.migrations)
    .filter((n) => !(n in baseManifest.migrations) && !inBase.has(n))
    .sort();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8' });
  let base = process.argv.find((a) => a.startsWith('--base='))?.slice('--base='.length);
  const baseRef = process.env.GITHUB_BASE_REF; // يضبطه GitHub على طلبات الدمج وحدها
  if (!base && baseRef) { git('fetch', '--no-tags', '--depth=1', 'origin', baseRef); base = 'FETCH_HEAD'; }
  if (!base) { console.log('لا قاعدة دمج (ليس طلب دمج): الحارس متخطى'); process.exit(0); }
  const baseManifest = JSON.parse(git('show', `${base}:scripts/db/applied-manifest.json`));
  const baseNames = git('ls-tree', '--name-only', `${base}`, 'supabase/migrations/')
    .split('\n').filter((p) => p.endsWith('.sql')).map((p) => p.replace(/^.*\//, '').slice(0, -4));
  const bad = recordedWithoutBase(baseManifest, readManifest(), baseNames);
  for (const n of bad) console.error(`::error::${n}: سُجّل مطبقًا في الطلب الذي يضيفه. الترحيل يُدمج أولًا ثم يُطبَّق من main، ثم يُسجَّل في طلب لاحق.`);
  if (bad.length) process.exit(1);
  console.log(`لا تسجيل لترحيل يضيفه الطلب نفسه (${readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).length} ترحيلًا في الشجرة)`);
}
