/**
 * One-shot helper notes — manual wiring preferred for complex APIs.
 * Softens remaining live-only throw blocks to assertAdminWritable.
 */
import fs from 'node:fs';
import path from 'node:path';

const replacements = [
  {
    file: 'ridersApi.ts',
    from: `  if (!isSupabaseMockMode()) {
    throw new Error(
      'Chế độ live chưa cấu hình tạo khách hàng. Bật VITE_MOCK_MODE=true để lưu thử nghiệm.',
    );
  }`,
    to: `  assertAdminWritable('lưu khách hàng');
  if (!isSupabaseMockMode()) {
    // Live: ghi vào bộ nhớ cục bộ admin (customRiders) cho đến khi profiles RPC sẵn sàng.
  } else {`,
    // This is too fragile — handle riders manually
  },
];

void replacements;
console.log('Use manual patches for entity APIs');
console.log(path.resolve('src/data'));
fs.existsSync(path.resolve('src/data/ridersApi.ts')) && console.log('ok');
