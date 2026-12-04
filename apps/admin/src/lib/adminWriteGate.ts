import { assertWritableNotSample } from './adminDataMode';

/**
 * Gate for admin mutations.
 * - Mẫu: always throws (read-only reference)
 * - Thực tế: allows writes (mutable mock store, local KV, or Supabase when wired)
 */
export function assertAdminWritable(action = 'lưu thay đổi'): void {
  assertWritableNotSample(action);
}
