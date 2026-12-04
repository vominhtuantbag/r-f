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
  ensureSupabaseSession,
  getCurrentAuthSession,
  getMockStore,
  IDS,
  onAuthStateChange,
  refreshSupabaseSession,
  signOut as supabaseSignOut,
} from '@ridefood/supabase';
import type { AuthTokens, Market, User } from '@ridefood/types';
import {
  loadJson,
  loadTokens,
  onlinePresenceKey,
  saveJson,
  saveTokens,
  USER_KEY,
  type StoredOnlinePresence,
} from '../lib/storage';

interface AuthContextValue {
  user: User | null;
  tokens: AuthTokens | null;
  market: Market | null;
  isReady: boolean;
  isAuthenticated: boolean;
  online: boolean;
  /** `skipRemote: true` khi caller đã POST /driver/presence. */
  setOnline: (online: boolean, opts?: { skipRemote?: boolean }) => void;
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
  const env = getEnv({ appVariant: 'driver' });
  const theme = useMemo(() => createTheme(), []);

  const [user, setUser] = useState<User | null>(null);
  const [tokens, setTokensState] = useState<AuthTokens | null>(null);
  const [market, setMarket] = useState<Market | null>(null);
  /** Default Offline — khôi phục từ storage; Online chỉ giữ nếu hồ sơ đã duyệt. */
  const [online, setOnlineState] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const restoredOnlineRef = React.useRef(false);

  const tokenRef = React.useRef<AuthTokens | null>(null);
  tokenRef.current = tokens;
  const userRef = React.useRef<User | null>(null);
  userRef.current = user;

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
        // Live: refresh qua Supabase Auth (không còn /auth/refresh HTTP).
        refreshTokens: async (refreshToken) => {
          const tokens = await refreshSupabaseSession(refreshToken);
          if (!tokens) {
            throw new Error('Phiên đăng nhập đã hết hạn');
          }
          return tokens;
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

  const persistOnline = useCallback(async (userId: string, next: boolean) => {
    await saveJson<StoredOnlinePresence>(onlinePresenceKey(userId), {
      online: next,
      updatedAt: new Date().toISOString(),
    });
  }, []);

  const setOnline = useCallback(
    (next: boolean, opts?: { skipRemote?: boolean }) => {
      setOnlineState(next);
      const uid = userRef.current?.id;
      if (uid) void persistOnline(uid, next);
      if (!opts?.skipRemote) {
        void api.driver.setOnline(next).catch((e) => {
          console.warn('[driver] setOnline remote failed', e);
        });
      }
    },
    [api.driver, persistOnline],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [storedTokens, storedUser] = await Promise.all([
        loadTokens(),
        loadJson<User>(USER_KEY),
      ]);
      if (cancelled) return;

      // Restore persisted session only — do not auto-login so the sign-in screen can show.
      if (storedTokens && storedUser) {
        if (env.isMockMode) {
          tokenRef.current = storedTokens;
          setTokensState(storedTokens);
          setUser(storedUser);
          getMockStore().currentUserId = storedUser.id;
          client.setLocale(storedUser.locale || env.defaultLocale);
          const presence = await loadJson<StoredOnlinePresence>(
            onlinePresenceKey(storedUser.id),
          );
          if (!cancelled && presence?.online) {
            setOnlineState(true);
            restoredOnlineRef.current = true;
          }
        } else {
          // Auth Gate: hydrate / refresh trước — refresh chết → xóa local → Đăng nhập
          let ok = await ensureSupabaseSession(storedTokens);
          let nextTokens = storedTokens;
          if (!ok) {
            const rotated = await refreshSupabaseSession(storedTokens.refreshToken);
            if (rotated) {
              nextTokens = rotated;
              ok = await ensureSupabaseSession(rotated);
            }
          }
          if (!ok) {
            tokenRef.current = null;
            setTokensState(null);
            setUser(null);
            setOnlineState(false);
            restoredOnlineRef.current = false;
            await Promise.all([saveTokens(null), saveJson(USER_KEY, null)]);
            try {
              await supabaseSignOut();
            } catch {
              /* ignore */
            }
          } else {
            try {
              const live = await getCurrentAuthSession();
              if (live?.tokens) nextTokens = live.tokens;
            } catch {
              /* giữ token đã hydrate */
            }
            if (cancelled) return;
            tokenRef.current = nextTokens;
            setTokensState(nextTokens);
            setUser(storedUser);
            await saveTokens(nextTokens);
            client.setLocale(storedUser.locale || env.defaultLocale);
            const presence = await loadJson<StoredOnlinePresence>(
              onlinePresenceKey(storedUser.id),
            );
            if (!cancelled && presence?.online) {
              setOnlineState(true);
              restoredOnlineRef.current = true;
            }
            restoredOnlineRef.current = true;
          }
        }
      } else if (storedTokens) {
        // Có token nhưng thiếu user — vẫn phải hydrate; fail → clear
        if (env.isMockMode) {
          tokenRef.current = storedTokens;
          setTokensState(storedTokens);
        } else {
          let ok = await ensureSupabaseSession(storedTokens);
          let nextTokens = storedTokens;
          if (!ok) {
            const rotated = await refreshSupabaseSession(storedTokens.refreshToken);
            if (rotated) {
              nextTokens = rotated;
              ok = await ensureSupabaseSession(rotated);
            }
          }
          if (!ok) {
            tokenRef.current = null;
            setTokensState(null);
            setUser(null);
            await Promise.all([saveTokens(null), saveJson(USER_KEY, null)]);
          } else if (!cancelled) {
            tokenRef.current = nextTokens;
            setTokensState(nextTokens);
            await saveTokens(nextTokens);
          }
        }
      } else if (env.isMockMode) {
        getMockStore().currentUserId = '';
      }

      try {
        const markets = await api.markets.list();
        const first = markets.data[0];
        if (!cancelled && first) setMarket(first);
      } catch {
        if (env.isMockMode && !cancelled) {
          setMarket({
            id: IDS.marketHcm,
            name: 'TP. Hồ Chí Minh',
            slug: 'ho-chi-minh',
            countryCode: 'VN',
            timezone: 'Asia/Ho_Chi_Minh',
            currency: {
              code: 'VND',
              symbol: '₫',
              decimalPlaces: 0,
              name: 'Vietnamese Dong',
            },
            pricingMode: 'bidding',
            otpTripStartEnabled: true,
            biddingEnabled: true,
            surgeEnabled: true,
            isActive: true,
            bounds: null,
            center: { lat: 10.7769, lng: 106.7009 },
          });
        }
      }

      setIsReady(true);
      void realtime.connect();
    })();
    return () => {
      cancelled = true;
      realtime.disconnect();
    };
  }, [api.markets, client, env.defaultLocale, env.isMockMode, realtime]);

  // Đồng bộ JWT khi Supabase auto-refresh / đăng nhập — tránh tokenRef cũ hết hạn.
  useEffect(() => {
    if (env.isMockMode) return;
    const { data } = onAuthStateChange(({ event, session }) => {
      if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
        if (session?.tokens) {
          tokenRef.current = session.tokens;
          setTokensState(session.tokens);
          void saveTokens(session.tokens);
        }
        // Không ghi đè hồ sơ đầy đủ bằng stub rỗng khi chỉ refresh token
        if (
          event === 'SIGNED_IN' &&
          session?.user &&
          (session.user.firstName || session.user.lastName || session.user.phone)
        ) {
          setUser(session.user);
          void saveJson(USER_KEY, session.user);
        }
      }
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, [env.isMockMode]);

  // Sau login / F5 / app kill: hydrate presence từ server, giữ Trực tuyến nếu còn trên DB
  useEffect(() => {
    if (!isReady || !user?.id || !restoredOnlineRef.current) return;
    restoredOnlineRef.current = false;
    let cancelled = false;
    void (async () => {
      try {
        const res = await api.driver.getPresence();
        if (cancelled) return;
        const serverOnline = Boolean(res.data.online) && Boolean(res.data.canGoOnline);
        const local = await loadJson<StoredOnlinePresence>(onlinePresenceKey(user.id));
        const localOnline = Boolean(local?.online);

        if (!res.data.canGoOnline) {
          setOnlineState(false);
          await persistOnline(user.id, false);
          if (res.data.online) {
            try {
              await api.driver.setOnline(false, market?.center ?? undefined);
            } catch {
              /* ignore */
            }
          }
          return;
        }

        // Ưu tiên server; nếu local còn Trực tuyến mà server offline → khẳng định lại
        const wantOnline = serverOnline || localOnline;
        setOnlineState(wantOnline);
        await persistOnline(user.id, wantOnline);

        if (wantOnline) {
          try {
            await api.driver.setOnline(true, market?.center ?? undefined);
          } catch (e) {
            console.warn('[driver] restore presence failed', e);
            // Giữ UI theo local nếu mạng lỗi — VerificationContext sẽ reconcile sau
          }
          // GPS tinh chỉnh nền — không chặn UI
          void (async () => {
            try {
              const { getDriverPosition } = await import('../lib/geolocation');
              const point = await getDriverPosition({
                timeoutMs: 4_000,
                maximumAgeMs: 60_000,
                enableHighAccuracy: false,
                fallback: market?.center ?? null,
              });
              if (cancelled) return;
              await api.driver.setOnline(true, point);
            } catch {
              /* giữ presence đã ghi */
            }
          })();
        }
      } catch (e) {
        console.warn('[driver] hydrate presence failed', e);
        // Fallback: local cache đã áp lúc boot
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api.driver, isReady, market?.center, persistOnline, user?.id]);

  const setSession = useCallback(
    async (nextUser: User, nextTokens: AuthTokens) => {
      tokenRef.current = nextTokens;
      setUser(nextUser);
      setTokensState(nextTokens);
      if (env.isMockMode) getMockStore().currentUserId = nextUser.id;
      else await ensureSupabaseSession(nextTokens);
      await Promise.all([saveTokens(nextTokens), saveJson(USER_KEY, nextUser)]);
      client.setLocale(nextUser.locale || env.defaultLocale);

      // Instant từ local — reconcile server qua restoredOnlineRef effect
      const presence = await loadJson<StoredOnlinePresence>(
        onlinePresenceKey(nextUser.id),
      );
      const nextOnline = Boolean(presence?.online);
      setOnlineState(nextOnline);
      restoredOnlineRef.current = true;
    },
    [client, env.defaultLocale, env.isMockMode],
  );

  const signOut = useCallback(async () => {
    const uid = userRef.current?.id;
    // Xóa local trước — luôn thoát được dù JWT chết / mạng lỗi
    tokenRef.current = null;
    setUser(null);
    setTokensState(null);
    setOnlineState(false);
    restoredOnlineRef.current = false;
    if (env.isMockMode) getMockStore().currentUserId = '';
    await Promise.all([
      saveTokens(null),
      saveJson(USER_KEY, null),
      uid
        ? saveJson<StoredOnlinePresence>(onlinePresenceKey(uid), {
            online: false,
            updatedAt: new Date().toISOString(),
          })
        : Promise.resolve(),
    ]);
    try {
      if (!env.isMockMode) await supabaseSignOut();
    } catch {
      // ignore
    }
    try {
      await api.auth.logout();
    } catch {
      // ignore
    }
  }, [api.auth, env.isMockMode]);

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
      online,
      setOnline,
      setSession,
      setMarket,
      signOut,
      refreshMe,
    }),
    [user, tokens, market, isReady, online, setOnline, setSession, signOut, refreshMe],
  );

  const apiValue = useMemo<ApiContextValue>(
    () => ({ client, api, realtime }),
    [client, api, realtime],
  );

  if (!isReady) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={theme.colors.primary} size="large" />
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