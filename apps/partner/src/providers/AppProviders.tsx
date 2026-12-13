import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { ActivityIndicator, View } from 'react-native';
import {
  ApiClient,
  createApiClient,
  createRealtimeClient,
  createRideFoodApi,
  type RealtimeClient,
  type RideFoodApi,
} from '@ridefood/api';
import { createTheme, getEnv, type AppTheme } from '@ridefood/config';
import {
  getSupabase,
  isSupabaseMockMode,
  signOut as supabaseSignOut,
} from '@ridefood/supabase';
import type { AuthTokens, Market, User } from '@ridefood/types';
import {
  clearPartnerAuthStorage,
  loadJson,
  loadTokens,
  saveJson,
  saveTokens,
  USER_KEY,
} from '../lib/storage';
import { BRAND } from '../theme/brand';

interface AuthContextValue {
  user: User | null;
  tokens: AuthTokens | null;
  market: Market | null;
  isReady: boolean;
  isAuthenticated: boolean;
  setSession: (user: User, tokens: AuthTokens) => Promise<void>;
  setMarket: (market: Market | null) => void;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

interface ApiContextValue {
  client: ApiClient;
  api: RideFoodApi;
  realtime: RealtimeClient;
}

interface ThemeContextValue {
  theme: AppTheme;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ApiContext = createContext<ApiContextValue | null>(null);
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth requires AppProviders');
  return ctx;
}

export function useApi(): ApiContextValue {
  const ctx = useContext(ApiContext);
  if (!ctx) throw new Error('useApi requires AppProviders');
  return ctx;
}

export function useTheme(): AppTheme {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme requires AppProviders');
  return ctx.theme;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const env = getEnv({ appVariant: 'partner' });
  const theme = useMemo(() => createTheme(), []);

  const [user, setUser] = useState<User | null>(null);
  const [tokens, setTokensState] = useState<AuthTokens | null>(null);
  const [market, setMarket] = useState<Market | null>(null);
  const [isReady, setIsReady] = useState(false);

  const tokenRef = React.useRef<AuthTokens | null>(null);
  tokenRef.current = tokens;

  const client = useMemo(
    () =>
      createApiClient({
        baseUrl: env.apiBaseUrl,
        locale: env.defaultLocale,
        getTokens: async () => tokenRef.current,
        setTokens: async (next) => {
          tokenRef.current = next;
          setTokensState(next);
          await saveTokens(next);
        },
        refreshTokens: async (refreshToken) => {
          const res = await createApiClient({ baseUrl: env.apiBaseUrl }).post<{
            data: AuthTokens;
          }>('/auth/refresh', { refreshToken }, false);
          return res.data;
        },
      }),
    [env.apiBaseUrl, env.defaultLocale],
  );

  const api = useMemo(() => createRideFoodApi(client), [client]);

  const realtime = useMemo(
    () =>
      createRealtimeClient({
        driver: env.realtimeDriver,
        authTokenGetter: async () => tokenRef.current?.accessToken ?? null,
        poll: async (channel) => {
          try {
            const res = await client.get<{ data: import('@ridefood/types').RealtimeEnvelope[] }>(
              '/realtime/poll',
              { channel },
            );
            return res.data ?? [];
          } catch {
            return [];
          }
        },
      }),
    [client, env.realtimeDriver],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isSupabaseMockMode()) {
        try {
          const sb = getSupabase();
          const { data } = await sb.auth.getSession();
          const sbSession = data.session;
          if (sbSession?.access_token && sbSession.user) {
            const nextTokens: AuthTokens = {
              accessToken: sbSession.access_token,
              refreshToken: sbSession.refresh_token ?? '',
              tokenType: 'Bearer',
              expiresIn: sbSession.expires_in ?? 3600,
            };
            const storedUser = await loadJson<User>(USER_KEY);
            const resolvedUser: User =
              storedUser && storedUser.id === sbSession.user.id
                ? storedUser
                : {
                    id: sbSession.user.id,
                    role: 'partner',
                    email: sbSession.user.email ?? null,
                    phone: sbSession.user.phone ?? '',
                    phoneVerified: true,
                    firstName: '',
                    lastName: '',
                    avatarUrl: null,
                    locale: 'vi',
                    marketId: null,
                    walletBalanceMinor: 0,
                    createdAt: sbSession.user.created_at ?? new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  };
            if (!cancelled) {
              tokenRef.current = nextTokens;
              setTokensState(nextTokens);
              setUser(resolvedUser);
              client.setLocale('vi');
            }
          } else {
            await Promise.all([saveTokens(null), saveJson(USER_KEY, null)]);
          }
        } catch {
          await Promise.all([saveTokens(null), saveJson(USER_KEY, null)]);
        }
      } else {
        const [storedTokens, storedUser] = await Promise.all([
          loadTokens(),
          loadJson<User>(USER_KEY),
        ]);
        if (!cancelled && storedTokens && storedUser) {
          tokenRef.current = storedTokens;
          setTokensState(storedTokens);
          setUser(storedUser);
        }
      }

      try {
        const markets = await api.markets.list();
        const first = markets.data[0];
        if (!cancelled && first) setMarket(first);
      } catch {
        // ignore
      }

      if (!cancelled) setIsReady(true);
      void realtime.connect();
    })();
    return () => {
      cancelled = true;
      realtime.disconnect();
    };
  }, [api.markets, client, realtime]);

  const setSession = useCallback(
    async (nextUser: User, nextTokens: AuthTokens) => {
      tokenRef.current = nextTokens;
      setUser(nextUser);
      setTokensState(nextTokens);
      await Promise.all([saveTokens(nextTokens), saveJson(USER_KEY, nextUser)]);
      client.setLocale(nextUser.locale || env.defaultLocale);
    },
    [client, env.defaultLocale],
  );

  const signOut = useCallback(async () => {
    try {
      if (!isSupabaseMockMode()) {
        try {
          await supabaseSignOut();
        } catch {
          // Đảm bảo vẫn xóa phiên cục bộ ngay cả khi mạng gián đoạn
          await getSupabase().auth.signOut({ scope: 'local' });
        }
      }
    } catch {
      // ignore
    }
    try {
      await api.auth.logout();
    } catch {
      // ignore
    }
    tokenRef.current = null;
    setUser(null);
    setTokensState(null);
    await clearPartnerAuthStorage();
  }, [api.auth]);

  const refreshMe = useCallback(async () => {
    const res = await api.auth.me();
    setUser(res.data);
    await saveJson(USER_KEY, res.data);
  }, [api.auth]);

  const authValue = useMemo<AuthContextValue>(
    () => ({
      user,
      tokens,
      market,
      isReady,
      isAuthenticated: Boolean(user && tokens?.accessToken),
      setSession,
      setMarket,
      signOut,
      refreshMe,
    }),
    [user, tokens, market, isReady, setSession, signOut, refreshMe],
  );

  const apiValue = useMemo<ApiContextValue>(
    () => ({ client, api, realtime }),
    [client, api, realtime],
  );

  if (!isReady) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: BRAND.bg }}>
        <ActivityIndicator color={BRAND.tealDark} size="large" />
      </View>
    );
  }

  return (
    <ThemeContext.Provider value={{ theme }}>
      <ApiContext.Provider value={apiValue}>
        <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
      </ApiContext.Provider>
    </ThemeContext.Provider>
  );
}
