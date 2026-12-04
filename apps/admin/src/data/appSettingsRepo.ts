import { getSupabase } from '@ridefood/supabase';
import type { Json } from '@ridefood/supabase';
import { adminUsesSupabase } from '../lib/adminDataMode';

/** True when Thực tế + configured Supabase — prefer `app_settings` over local KV. */
export function canUseAppSettings(): boolean {
  return adminUsesSupabase();
}

export async function fetchAppSetting<T>(key: string): Promise<T | null> {
  const { data, error } = await getSupabase()
    .from('app_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) {
    throw new Error(`Không đọc được cài đặt «${key}»: ${error.message}`);
  }
  if (!data?.value) return null;
  return data.value as T;
}

export async function upsertAppSetting(key: string, value: unknown): Promise<void> {
  const { error } = await getSupabase()
    .from('app_settings')
    .upsert(
      {
        key,
        value: value as Json,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    );
  if (error) {
    throw new Error(`Không lưu cài đặt «${key}»: ${error.message}`);
  }
}
