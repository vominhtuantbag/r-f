import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, path.resolve(__dirname, '../..'), [
    'VITE_',
    'EXPO_PUBLIC_',
    'NEXT_PUBLIC_',
  ]);
  const localEnv = loadEnv(mode, __dirname, ['VITE_', 'EXPO_PUBLIC_', 'NEXT_PUBLIC_']);
  const env = { ...rootEnv, ...localEnv };

  // Live-by-default. Explicit MOCK_MODE=true only for offline CMS demo.
  const mockRaw = (env.VITE_MOCK_MODE ?? env.EXPO_PUBLIC_MOCK_MODE ?? 'false')
    .trim()
    .toLowerCase();
  const mock =
    mockRaw === '1' || mockRaw === 'true' || mockRaw === 'yes' ? 'true' : 'false';

  const supabaseUrl =
    env.VITE_SUPABASE_URL ??
    (mock === 'false' ? env.EXPO_PUBLIC_SUPABASE_URL ?? '' : '');
  const supabaseAnon =
    env.VITE_SUPABASE_ANON_KEY ??
    (mock === 'false'
      ? env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
        env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
        ''
      : '');

  const brand = env.VITE_BRAND_NAME ?? env.EXPO_PUBLIC_BRAND_NAME ?? 'Hỏa Tiễn';

  return {
    plugins: [react()],
    envPrefix: ['VITE_', 'EXPO_PUBLIC_', 'NEXT_PUBLIC_'],
    define: {
      'process.env.EXPO_PUBLIC_MOCK_MODE': JSON.stringify(mock),
      'process.env.EXPO_PUBLIC_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY': JSON.stringify(supabaseAnon),
      'process.env.EXPO_PUBLIC_APP_VARIANT': JSON.stringify('landing'),
      'process.env.EXPO_PUBLIC_BRAND_NAME': JSON.stringify(brand),
      'process.env.EXPO_PUBLIC_DEFAULT_LOCALE': JSON.stringify('vi'),
      'process.env.EXPO_PUBLIC_DEFAULT_CURRENCY': JSON.stringify('VND'),
      'process.env.NODE_ENV': JSON.stringify(mode === 'production' ? 'production' : 'development'),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
        '@ridefood/config': path.resolve(__dirname, '../../packages/config/src'),
        '@ridefood/types': path.resolve(__dirname, '../../packages/types/src'),
        '@ridefood/supabase': path.resolve(__dirname, '../../packages/supabase/src'),
        'react-native': path.resolve(__dirname, '../admin/src/shims/react-native.ts'),
        'expo-secure-store': path.resolve(__dirname, '../admin/src/shims/empty.ts'),
        '@react-native-async-storage/async-storage': path.resolve(
          __dirname,
          '../admin/src/shims/empty.ts',
        ),
      },
    },
    optimizeDeps: {
      exclude: ['react-native', 'expo-secure-store', '@react-native-async-storage/async-storage'],
    },
    server: {
      port: 3000,
      host: true,
    },
    preview: {
      port: 3000,
    },
    build: {
      outDir: 'dist',
      sourcemap: true,
      emptyOutDir: true,
    },
  };
});
