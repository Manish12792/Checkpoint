import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const publicFirebaseKeys = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_FIREBASE_MEASUREMENT_ID'
]

export default defineConfig(({ mode }) => {
  const env = mode === 'offline' ? {} : loadEnv(mode, process.cwd(), 'VITE_FIREBASE_')
  return {
    plugins: [react(), {
      name: 'checkpoint-share-image',
      transformIndexHtml(html) {
        const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
        return host ? html.replace('content="/checkpoint-share.png"', `content="https://${host}/checkpoint-share.png"`) : html
      }
    }],
    envPrefix: [],
    define: Object.fromEntries(publicFirebaseKeys.map(key => [
      'import.meta.env.' + key, JSON.stringify(env[key]) ?? 'undefined'
    ])),
    // Isolate offline build checks from the existing Firebase environment.
    envDir: mode === 'offline' ? false : undefined,
    server: { proxy: { '/api/catalog': 'http://127.0.0.1:8787' } },
    preview: { proxy: { '/api/catalog': 'http://127.0.0.1:8787' } }
  }
})
