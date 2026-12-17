// Bygger webudgaven til docs/. Kør: npm install --no-save esbuild react-dom@19.3.0 && node web/build.mjs
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const w = root + 'web/';
const native = w + 'native.jsx';
// Adressen og nøglen er offentlige. Databasens regler afgør, hvad man må.
const env = {
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://qcyvzgkeywcpkssymcqm.supabase.co',
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_W5TR-izl4GQHVgKqJ5WFuQ_Dbtd-3i8',
  EXPO_PUBLIC_TURN_URL: '', EXPO_PUBLIC_TURN_USER: '', EXPO_PUBLIC_TURN_PASSWORD: '', NODE_ENV: 'production',
};
mkdirSync(root + 'docs', { recursive: true });
await build({
  entryPoints: [w + 'main.jsx'], outfile: root + 'docs/app.js', bundle: true, minify: true, target: 'es2020', jsx: 'automatic', tsconfigRaw: '{}',
  nodePaths: (process.env.NODE_PATH ?? '').split(':').filter(Boolean),
  alias: { 'react-native': w + 'react-native.jsx', 'react-native-svg': w + 'svg.jsx', 'react-native-webrtc': w + 'webrtc.jsx', '@supabase/supabase-js': w + 'supabase.js', 'expo-sqlite/localStorage/install': w + 'supabase.js', 'expo-status-bar': native, 'expo-haptics': native, 'react-native-incall-manager': native, 'react-native-safe-area-context': native },
  define: Object.fromEntries(Object.entries(env).map(([k, v]) => [`process.env.${k}`, JSON.stringify(v)])),
});
copyFileSync(w + 'index.html', root + 'docs/index.html');
copyFileSync(root + 'assets/icon.png', root + 'docs/icon.png');
