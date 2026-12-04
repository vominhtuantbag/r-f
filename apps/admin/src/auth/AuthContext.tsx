import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@ridefood/types';
import {
  ensureStaffSessionUser,
  getCurrentAuthSession,
  isStaffRole,
  isSupabaseMockMode,
  onAuthStateChange,
  signInStaffWithPassword,
  signOut as supabaseSignOut,
} from '@ridefood/supabase';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'denied';

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  deniedMessage: string | null;
  signIn: (identifier: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearDenied: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SESSION_KEY = 'goxe-admin-mock-user-id';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [deniedMessage, setDeniedMessage] = useState<string | null>(null);

  const applyUser = useCallback((next: User | null, denied?: string) => {
    if (denied) {
      setUser(null);
      setDeniedMessage(denied);
      setStatus('denied');
      return;
    }
    if (next && isStaffRole(next.role)) {
      setUser(next);
      setDeniedMessage(null);
      setStatus('authenticated');
      return;
    }
    if (next && !isStaffRole(next.role)) {
      setUser(null);
      setDeniedMessage('Tài khoản không có quyền Quản trị viên');
      setStatus('denied');
      return;
    }
    setUser(null);
    setDeniedMessage(null);
    setStatus('unauthenticated');
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        if (isSupabaseMockMode()) {
          const saved = localStorage.getItem(SESSION_KEY);
          if (saved) {
            const profile = await ensureStaffSessionUser(saved);
            if (!cancelled) applyUser(profile);
            return;
          }
          if (!cancelled) applyUser(null);
          return;
        }

        const session = await getCurrentAuthSession();
        if (cancelled) return;
        if (!session?.user) {
          applyUser(null);
          return;
        }
        try {
          const profile = await ensureStaffSessionUser(session.user.id);
          applyUser(profile);
        } catch (e) {
          await supabaseSignOut();
          applyUser(
            null,
            e instanceof Error ? e.message : 'Tài khoản không có quyền Quản trị viên',
          );
        }
      } catch {
        if (!cancelled) applyUser(null);
      }
    }

    void boot();

    const { data } = onAuthStateChange(({ session }) => {
      if (isSupabaseMockMode()) return;
      if (!session?.user) {
        applyUser(null);
        return;
      }
      void ensureStaffSessionUser(session.user.id)
        .then((profile) => applyUser(profile))
        .catch(async (e) => {
          await supabaseSignOut();
          applyUser(
            null,
            e instanceof Error ? e.message : 'Tài khoản không có quyền Quản trị viên',
          );
        });
    });

    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, [applyUser]);

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      setDeniedMessage(null);
      try {
        const session = await signInStaffWithPassword({ identifier, password });
        if (isSupabaseMockMode()) {
          localStorage.setItem(SESSION_KEY, session.user.id);
        }
        applyUser(session.user);
      } catch (e) {
        const message =
          e instanceof Error ? e.message : 'Tài khoản không có quyền Quản trị viên';
        if (message.includes('quyền')) {
          applyUser(null, message);
          return;
        }
        throw e instanceof Error ? e : new Error('Đăng nhập thất bại');
      }
    },
    [applyUser],
  );

  const signOut = useCallback(async () => {
    if (isSupabaseMockMode()) {
      localStorage.removeItem(SESSION_KEY);
    }
    await supabaseSignOut();
    applyUser(null);
  }, [applyUser]);

  const clearDenied = useCallback(() => {
    setDeniedMessage(null);
    setStatus('unauthenticated');
  }, []);

  const value = useMemo(
    () => ({ status, user, deniedMessage, signIn, signOut, clearDenied }),
    [status, user, deniedMessage, signIn, signOut, clearDenied],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
