import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('src/data');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('Api.ts'));
const importLine = "import { assertAdminWritable } from '../lib/adminWriteGate';\n";

const re =
  /function assertMockWritable\(\): void \{\r?\n  if \(!isSupabaseMockMode\(\)\) \{\r?\n    throw new Error\(\r?\n      '[^']*',\r?\n    \);\r?\n  \}\r?\n\}/g;

const re2 =
  /function assertMockWritable\(\): void \{\r?\n  if \(!isSupabaseMockMode\(\)\) \{\r?\n    throw new Error\([^)]+\);\r?\n  \}\r?\n\}/g;

const replacement = `function assertMockWritable(): void {
  assertAdminWritable();
}`;

let n = 0;
for (const f of files) {
  const p = path.join(dir, f);
  let s = fs.readFileSync(p, 'utf8');
  const before = s;
  s = s.replace(re, replacement);
  s = s.replace(re2, replacement);
  if (s === before) continue;
  if (!s.includes("from '../lib/adminWriteGate'")) {
    const m = s.match(/^import .+;\r?\n/);
    s = m ? s.replace(m[0], m[0] + importLine) : importLine + s;
  }
  fs.writeFileSync(p, s);
  n += 1;
  console.log('patched', f);
}
console.log('total', n);
