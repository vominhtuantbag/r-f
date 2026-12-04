/**
 * Xóa local store / mock bridge của Rider (Node + hướng dẫn Web).
 * Chạy: node apps/rider/scripts/clear-local-session.mjs
 *
 * Web Expo: mở console trình duyệt Rider và paste CLEAR_BROWSER_SNIPPET bên dưới,
 * hoặc dùng script này rồi hard-reload.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const KEYS = [
  'rf.rider.tokens',
  'rf.rider.user',
  'rf.rider.activeRideId',
  'hoatien_mock_rides_v1',
];

const CLEAR_BROWSER_SNIPPET = `
(() => {
  const keys = ${JSON.stringify(KEYS)};
  const extra = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k) continue;
    if (
      k.startsWith('rf.rider') ||
      k.startsWith('sb-') ||
      k.includes('supabase') ||
      k.includes('hoatien_mock') ||
      k.startsWith('EXPO_') ||
      keys.includes(k)
    ) {
      extra.push(k);
    }
  }
  const all = [...new Set([...keys, ...extra])];
  for (const k of all) {
    try { localStorage.removeItem(k); } catch {}
    try { sessionStorage.removeItem(k); } catch {}
  }
  try {
    document.cookie = 'hoatien_mock_rides_v1=;path=/;max-age=0';
    document.cookie.split(';').forEach((c) => {
      const n = c.split('=')[0]?.trim();
      if (n && (n.startsWith('sb-') || n.includes('hoatien'))) {
        document.cookie = n + '=;path=/;max-age=0';
      }
    });
  } catch {}
  try { indexedDB.deleteDatabase('AsyncStorage'); } catch {}
  console.log('[Hỏa Tiễn Rider] Đã xóa local keys:', all);
  location.reload();
})();
`.trim();

// Ghi snippet ra file để paste nhanh
const out = path.join(root, 'scripts', 'clear-browser-console.js');
fs.writeFileSync(out, CLEAR_BROWSER_SNIPPET + '\n', 'utf8');

console.log('Đã tạo:', out);
console.log('');
console.log('Cách xóa trên Web Rider (localhost Expo):');
console.log('1. Mở tab Rider → F12 → Console');
console.log('2. Paste nội dung scripts/clear-browser-console.js rồi Enter');
console.log('   (hoặc copy snippet dưới đây)');
console.log('');
console.log(CLEAR_BROWSER_SNIPPET);
console.log('');
console.log('Keys mục tiêu:', KEYS.join(', '), '+ sb-* supabase auth');
