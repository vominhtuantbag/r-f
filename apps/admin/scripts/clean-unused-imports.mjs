import fs from 'node:fs';

const files = [
  'badgesApi.ts',
  'campaignsApi.ts',
  'documentsApi.ts',
  'financeOpsApi.ts',
  'foodCatalogApi.ts',
  'levelsApi.ts',
  'referralsApi.ts',
  'supportApi.ts',
  'vehicleRequirementsApi.ts',
];

for (const f of files) {
  const p = `src/data/${f}`;
  let s = fs.readFileSync(p, 'utf8');
  const before = s;
  s = s.replace(/import \{ isSupabaseMockMode \} from '@ridefood\/supabase';\r?\n/, '');
  if (s === before) {
    // check if still used
    const uses = (s.match(/isSupabaseMockMode/g) || []).length;
    if (uses <= 1) {
      s = s.replace(
        /import \{ ([^}]*), isSupabaseMockMode \} from '@ridefood\/supabase';/,
        "import { $1 } from '@ridefood/supabase';",
      );
      s = s.replace(
        /import \{ isSupabaseMockMode, ([^}]*) \} from '@ridefood\/supabase';/,
        "import { $1 } from '@ridefood/supabase';",
      );
    }
  }
  fs.writeFileSync(p, s);
  console.log('cleaned', f);
}

let w = fs.readFileSync('src/data/websiteApi.ts', 'utf8');
w = w.replace(
  /import \{ createAdminModuleStore, cloneJson \} from '\.\.\/lib\/adminModuleStore';\r?\n/,
  '',
);
fs.writeFileSync('src/data/websiteApi.ts', w);
console.log('cleaned websiteApi');
