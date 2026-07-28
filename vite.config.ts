import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      workbox: {
        // The ONNX model is large; cache it explicitly so the app works offline after first load.
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        // onnxruntime-web's webgpu build pulls a ~24MB WASM fallback binary into the bundle via a
        // static import.meta.url reference, even though we load WASM from a CDN at runtime (see the
        // TODO in src/inference/session.ts). It's unused dead weight -- exclude it from precaching
        // rather than raising the limit further to precache something the app never fetches locally.
        globIgnores: ['**/*.wasm'],
      },
      manifest: {
        name: 'VarroDetector',
        short_name: 'VarroDetector',
        description: 'Detect and count Varroa mites in sticky-sheet photos, entirely in the browser.',
        theme_color: '#1a73e8',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [],
      },
    }),
  ],
  server: {
    // Required for cross-origin isolation, which onnxruntime-web needs for
    // multi-threaded WASM (SharedArrayBuffer) when the WebGPU EP isn't available.
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
})
