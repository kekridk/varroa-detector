import * as ort from 'onnxruntime-web/webgpu'
import { logDebug } from '../debug/debugLog'

// TODO(deploy step): self-host these instead of a CDN so the app works fully
// offline as a PWA. Vite's dev server refuses to let onnxruntime-web's
// internal dynamic import() reach into /public (files there "should not be
// imported from source code"); solve properly with an asset-import (`?url`)
// or custom static middleware when wiring up Step 12 deployment/PWA caching.
ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.27.0/dist/'

let sessionPromise: Promise<{ session: ort.InferenceSession; backend: 'webgpu' | 'wasm' }> | null = null

async function createSession(): Promise<{ session: ort.InferenceSession; backend: 'webgpu' | 'wasm' }> {
  const modelUrl = `${import.meta.env.BASE_URL}model/best.onnx`
  logDebug(`Loading ONNX model from ${modelUrl}...`)

  const webgpuAvailable = typeof navigator !== 'undefined' && 'gpu' in navigator
  logDebug(`WebGPU available: ${webgpuAvailable}`)
  if (webgpuAvailable) {
    try {
      const session = await ort.InferenceSession.create(modelUrl, {
        executionProviders: ['webgpu'],
        graphOptimizationLevel: 'all',
      })
      logDebug('ONNX session created with WebGPU backend.')
      return { session, backend: 'webgpu' }
    } catch (err) {
      const message = err instanceof Error ? (err.stack ?? err.message) : String(err)
      logDebug(`WebGPU execution provider unavailable, falling back to WASM. ${message}`)
    }
  }

  ort.env.wasm.numThreads = navigator.hardwareConcurrency || 4
  ort.env.wasm.simd = true
  logDebug(`Creating WASM session (numThreads=${ort.env.wasm.numThreads})...`)
  const session = await ort.InferenceSession.create(modelUrl, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  })
  logDebug('ONNX session created with WASM backend.')
  return { session, backend: 'wasm' }
}

export function getSession(): Promise<{ session: ort.InferenceSession; backend: 'webgpu' | 'wasm' }> {
  if (!sessionPromise) {
    sessionPromise = createSession()
  }
  return sessionPromise
}

export { ort }
