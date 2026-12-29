import { Wllama } from '@wllama/wllama'
import wasm from '@wllama/wllama/esm/wasm/wllama.wasm?url'
import { structuredPlanner } from './inference'

export const modelUrl =
  'https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/50968a4468ef4233ed78cd7c3de230dd1d61a56b/Qwen3-0.6B-Q4_K_M.gguf'
let loadedModel: Wllama | undefined
let loading = false
let generating = false

export function onDeviceModelReady() {
  return !!loadedModel?.isModelLoaded()
}

export async function prepareOnDeviceModel(signal: AbortSignal, progress?: (status: string) => void) {
  signal.throwIfAborted()
  if (loadedModel?.isModelLoaded()) return loadedModel
  if (loading) throw Error('The on-device model is loading in this tab. Try again shortly.')
  loading = true
  let model: Wllama | undefined
  try {
    model = new Wllama({ default: wasm })
    progress?.('Loading Qwen3 0.6B…')
    await model.loadModelFromUrl(modelUrl, {
      n_ctx: 4096,
      n_threads: crossOriginIsolated ? Math.min(2, navigator.hardwareConcurrency || 1) : 1,
      n_gpu_layers: 0,
      useCache: true,
      signal,
      progressCallback: ({ loaded, total }) => {
        if (total > 0)
          progress?.('Downloading model · ' + Math.min(100, Math.round((loaded / total) * 100)) + '%')
      },
    })
    signal.throwIfAborted()
    loadedModel = model
    return model
  } catch (error) {
    await model?.exit().catch(() => {})
    throw error
  } finally {
    loading = false
  }
}

export function onDevicePlanner(focus: boolean, progress?: (status: string) => void) {
  return structuredPlanner(focus, async (turns, schema, signal) => {
    if (generating) throw Error('The on-device model is busy. Try again shortly.')
    generating = true
    try {
      const model = await prepareOnDeviceModel(signal, progress)
      progress?.('Planning on this device…')
      const result = await model.createChatCompletion({
        messages: turns.map(({ role, content }) => ({
          role: role === 'system' ? 'system' : 'user',
          content,
        })),
        temperature: 0,
        abortSignal: signal,
        max_tokens: 1024,
        response_format: { type: 'json_schema', json_schema: { name: 'scene', schema } },
      })
      return result.choices[0]?.message.content ?? ''
    } finally {
      generating = false
    }
  })
}
