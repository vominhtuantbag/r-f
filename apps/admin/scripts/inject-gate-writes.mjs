import fs from 'node:fs';

const p = 'src/data/settingsExtendedApi.ts';
let s = fs.readFileSync(p, 'utf8');
const names = [
  'saveCurrenciesSettings',
  'savePaymentsSettings',
  'saveNotificationTemplate',
  'saveEmailSettings',
  'saveSmsSettings',
  'saveSupportSlaSettings',
  'saveIntegrationsSettings',
  'saveRealtimeSettings',
  'saveSecuritySettings',
];

for (const name of names) {
  const marker = `export async function ${name}`;
  const idx = s.indexOf(marker);
  if (idx < 0) {
    console.log('missing', name);
    continue;
  }
  const brace = s.indexOf('{', idx);
  const after = s.slice(brace + 1, brace + 120);
  if (after.includes('gateWrite(')) {
    console.log('already', name);
    continue;
  }
  const delayMatch = after.match(/\r?\n\s*await delay\([^)]*\);/);
  if (!delayMatch) {
    console.log('no delay', name);
    continue;
  }
  const insertAt = brace + 1 + delayMatch.index + delayMatch[0].length;
  s = s.slice(0, insertAt) + '\n  gateWrite();' + s.slice(insertAt);
  console.log('injected', name);
}

fs.writeFileSync(p, s);
