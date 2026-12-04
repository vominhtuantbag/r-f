import { getEnv, isClientPublishableKey } from '@ridefood/config';
import { isSupabaseMockMode } from '@ridefood/supabase';

export type AdminBackendKind = 'mock_env' | 'supabase' | 'unconfigured';

/** @deprecated Sample view removed — always live operations. */
export type AdminDataView = 'live';

export function getAdminBackendKind(): AdminBackendKind {
  if (isSupabaseMockMode()) return 'mock_env';
  const env = getEnv({ appVariant: 'admin' });
  const keyOk = isClientPublishableKey(env.supabaseAnonKey);
  if (!keyOk || env.supabaseUrl.includes('mock://') || !env.supabaseUrl) {
    return 'unconfigured';
  }
  if (
    env.supabaseUrl.includes('supabase') ||
    env.supabaseUrl.includes('127.0.0.1') ||
    env.supabaseUrl.startsWith('http')
  ) {
    return 'supabase';
  }
  return 'unconfigured';
}

/** Always live — sample reference mode has been removed. */
export function getAdminDataView(): AdminDataView {
  return 'live';
}

/** No-op kept for call-site compatibility. */
export function setAdminDataView(_view: AdminDataView): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('hoatien-admin-data-view');
  }
}

export function subscribeAdminDataMode(_listener: () => void): () => void {
  return () => undefined;
}

/** Sample mode removed — always false. */
export function adminUsesSampleData(): boolean {
  return false;
}

export function adminUsesSupabase(): boolean {
  return getAdminBackendKind() === 'supabase';
}

export function adminUsesMutableMock(): boolean {
  return getAdminBackendKind() === 'mock_env';
}

export function adminUsesLocalPersist(): boolean {
  return getAdminBackendKind() !== 'mock_env';
}

export function adminBackendLabelVi(): string {
  const kind = getAdminBackendKind();
  if (kind === 'mock_env') return 'Môi trường mock (seed demo)';
  if (kind === 'supabase') return 'Supabase thật';
  return 'Supabase chưa cấu hình';
}

export function adminDataViewLabelVi(_view?: AdminDataView): string {
  return 'Dữ liệu thực';
}

/** Sample mode removed — writes are always allowed at this gate. */
export function assertWritableNotSample(_action = 'lưu'): void {
  // no-op
}
