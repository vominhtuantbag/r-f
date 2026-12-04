import type { AuthChangeEvent, Session, Subscription } from '@supabase/supabase-js';
import type { AuthSession, AuthTokens } from '@ridefood/types';
import { getSupabase, isSupabaseMockMode } from '../client';
import { resolveUserFromSession, tokensFromSession } from './profile';

function isMockToken(value: string | null | undefined): boolean {
  return Boolean(value && value.startsWith('mock-'));
}

/** Single-flight refresh — tránh song song refreshSession làm hỏng refresh_token. */
let refreshInFlight: Promise<AuthTokens | null> | null = null;

/**
 * Nhận diện JWT hết hạn / không hợp lệ / PGRST301 / 401 auth.
 * Dùng trước khi quyết định hiện «Phiên đăng nhập đã hết hạn».
 */
export function isJwtAuthFailure(error: unknown): boolean {
  if (error == null) return false;

  const status =
    typeof error === 'object' && error && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : NaN;
  const code =
    typeof error === 'object' && error && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : String(error);

  if (status === 401) return true;
  if (/^PGRST301$/i.test(code)) return true;
  if (
    /jwt expired|invalid jwt|invalid token|not authenticated|session.*expired|refresh_token_not_found|invalid claim|AuthSessionMissing|chưa đăng nhập|vui lòng đăng nhập|hết hạn/i.test(
      message,
    )
  ) {
    return true;
  }
  return false;
}

/**
 * refreshSession một lần (single-flight). Trả về AuthTokens mới hoặc null nếu
 * refresh_token không còn / session bị thu hồi.
 */
export async function refreshSupabaseSession(
  refreshToken?: string | null,
): Promise<AuthTokens | null> {
  if (isSupabaseMockMode()) return null;
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const supabase = getSupabase();
      const usableRefresh =
        refreshToken && !isMockToken(refreshToken) ? refreshToken : undefined;
      const { data, error } = usableRefresh
        ? await supabase.auth.refreshSession({ refresh_token: usableRefresh })
        : await supabase.auth.refreshSession();
      if (error || !data.session?.access_token || !data.session.user?.id) {
        const msg = error?.message ?? 'no session';
        console.warn('[@ridefood/supabase] refreshSupabaseSession failed', msg);
        // refresh_token_not_found / invalid refresh → null (UI buộc đăng nhập lại)
        return null;
      }
      return tokensFromSession(data.session);
    } catch (e) {
      console.warn('[@ridefood/supabase] refreshSupabaseSession error', e);
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Đảm bảo Supabase client có session (auth.uid()) trước RPC / PostgREST / Storage.
 * Ưu tiên session persist của supabase-js; refresh khi JWT hết hạn; cuối cùng
 * hydrate từ app tokens nếu còn refresh_token hợp lệ.
 */
export async function ensureSupabaseSession(
  tokens: AuthTokens | null | undefined,
): Promise<boolean> {
  if (isSupabaseMockMode()) return true;
  const supabase = getSupabase();
  try {
    const { data } = await supabase.auth.getSession();
    const existing = data.session;

    if (existing?.user?.id) {
      // Fast path: JWT còn hạn >45s → tin cache local, không gọi getUser() mạng
      // (tránh làm chậm Trực tuyến/Ngoại tuyến và mọi RPC ngay sau đăng nhập).
      const expiresAtSec = existing.expires_at;
      const msLeft =
        typeof expiresAtSec === 'number' ? expiresAtSec * 1000 - Date.now() : 0;
      if (msLeft > 45_000) {
        return true;
      }

      // Sắp hết hạn / đã hết — xác nhận server hoặc refresh
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (!userErr && userData.user?.id) return true;

      const refreshed = await refreshSupabaseSession(
        existing.refresh_token ?? tokens?.refreshToken,
      );
      if (refreshed) return true;

      console.warn(
        '[@ridefood/supabase] ensureSupabaseSession stale session',
        userErr?.message,
      );
    }

    const access = tokens?.accessToken;
    const refresh = tokens?.refreshToken;
    if (!access || isMockToken(access)) {
      // Vẫn thử refresh nếu chỉ còn refresh_token
      if (refresh && !isMockToken(refresh)) {
        const rotated = await refreshSupabaseSession(refresh);
        return Boolean(rotated);
      }
      console.warn(
        '[@ridefood/supabase] ensureSupabaseSession: no live session and no usable app tokens',
      );
      return false;
    }

    const { data: setData, error } = await supabase.auth.setSession({
      access_token: access,
      refresh_token: refresh && !isMockToken(refresh) ? refresh : access,
    });
    if (error) {
      console.warn('[@ridefood/supabase] ensureSupabaseSession setSession', error.message);
      if (refresh && !isMockToken(refresh)) {
        const rotated = await refreshSupabaseSession(refresh);
        return Boolean(rotated);
      }
      return false;
    }

    if (setData.session?.user?.id) {
      // Access có thể đã hết hạn ngay sau setSession — xác nhận / refresh
      const { error: userErr } = await supabase.auth.getUser();
      if (!userErr) return true;
      const rotated = await refreshSupabaseSession(
        setData.session.refresh_token ?? refresh,
      );
      return Boolean(rotated);
    }
    return false;
  } catch (e) {
    console.warn('[@ridefood/supabase] ensureSupabaseSession error', e);
    return false;
  }
}

export type AuthStateListener = (payload: {
  event: AuthChangeEvent | 'MOCK_SESSION';
  session: AuthSession | null;
}) => void;

/**
 * Subscribe to Supabase auth state. In mock mode, immediately emits a null
 * session (apps seed demo users separately) and returns a no-op unsubscribe.
 */
export function onAuthStateChange(listener: AuthStateListener): {
  data: { subscription: Subscription | { unsubscribe: () => void } };
} {
  if (isSupabaseMockMode()) {
    queueMicrotask(() => listener({ event: 'MOCK_SESSION', session: null }));
    return {
      data: {
        subscription: {
          unsubscribe: () => undefined,
        },
      },
    };
  }

  const supabase = getSupabase();
  return supabase.auth.onAuthStateChange((event, session) => {
    void (async () => {
      if (!session) {
        listener({ event, session: null });
        return;
      }
      try {
        const user = await resolveUserFromSession(session);
        listener({
          event,
          session: { user, tokens: tokensFromSession(session) },
        });
      } catch (err) {
        console.warn('[@ridefood/supabase] profile sync failed', err);
        // Vẫn phát tokens để TOKEN_REFRESHED không bị nuốt khi profile chậm
        listener({
          event,
          session: {
            user: {
              id: session.user.id,
              role: 'driver',
              email: session.user.email ?? null,
              phone: session.user.phone ?? '',
              phoneVerified: Boolean(session.user.phone),
              firstName: '',
              lastName: '',
              avatarUrl: null,
              locale: 'vi',
              marketId: null,
              walletBalanceMinor: 0,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            tokens: tokensFromSession(session),
          },
        });
      }
    })();
  });
}

export async function getCurrentAuthSession(): Promise<AuthSession | null> {
  if (isSupabaseMockMode()) return null;
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) return null;
  const user = await resolveUserFromSession(data.session);
  return { user, tokens: tokensFromSession(data.session) };
}

export async function buildAuthSessionFromSupabase(
  session: Session,
): Promise<AuthSession> {
  const user = await resolveUserFromSession(session);
  return { user, tokens: tokensFromSession(session) };
}

export async function signOut(): Promise<void> {
  if (isSupabaseMockMode()) {
    const { getMockStore } = await import('../mock');
    getMockStore().currentUserId = '';
    return;
  }
  const { error } = await getSupabase().auth.signOut();
  if (error) throw error;
}
