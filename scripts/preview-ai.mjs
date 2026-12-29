// Private Cloud preview. Keep the inference server on loopback and use the
// preview's authenticated origin for browser requests.
import { spawn } from 'node:child_process'
import { access } from 'node:fs/promises'
import { preview } from 'vite'

const [binary, weights] = process.argv.slice(2)
if (!binary || !weights) throw Error('Usage: node scripts/preview-ai.mjs <llama-server path> <GGUF path>')
await Promise.all([access(binary), access(weights)])

const model = 'qwen3-0.6b'
const upstream = 'http://127.0.0.1:11435'
const pathPrefix = '/_souvix-ai'
const modelProcess = spawn(
  binary,
  [
    '-m',
    weights,
    '--host',
    '127.0.0.1',
    '--port',
    '11435',
    '-c',
    '8192',
    '-t',
    '2',
    '-ngl',
    '0',
    '--parallel',
    '1',
    '--reasoning',
    'off',
    '--alias',
    model,
  ],
  { stdio: ['ignore', 'ignore', 'inherit'] },
)
let modelRunning = true
let activeGeneration = false
modelProcess.on('error', (error) => {
  modelRunning = false
  console.error('Could not start the Cloud AI process.', error.message)
})
modelProcess.on('exit', () => {
  modelRunning = false
})
process.on('exit', () => modelProcess.kill())
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(0))

const inference = {
  name: 'souvix-preview-inference',
  configurePreviewServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const path = req.url?.split('?')[0]
      if (!path?.startsWith(pathPrefix + '/')) return next()
      res.setHeader('cache-control', 'no-store')
      res.setHeader('x-souvix-inference', 'llama.cpp')
      res.setHeader('content-type', 'application/json')
      const fail = (status, message) => {
        res.statusCode = status
        res.end(JSON.stringify({ error: message }))
      }

      const site = req.headers['sec-fetch-site']
      if (site && site !== 'same-origin') return fail(403, 'Use the SOUVIX preview to access its model.')
      const isList = path === pathPrefix + '/v1/models' && req.method === 'GET'
      const isChat = path === pathPrefix + '/v1/chat/completions' && req.method === 'POST'
      if (!isList && !isChat) return fail(404, 'Unknown inference route.')
      if (!modelRunning) return fail(503, 'Cloud AI process is unavailable.')
      if (isChat && activeGeneration) return fail(429, 'Cloud AI is busy. Try again shortly.')

      const abort = new AbortController()
      res.once('close', () => abort.abort())
      const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(isList ? 5000 : 110000)])
      if (isChat) activeGeneration = true
      try {
        let body
        if (isChat) {
          if (req.headers['content-type'] !== 'application/json') return fail(415, 'Expected JSON.')
          // Pause on overflow rather than accumulating an unbounded request body.
          const chunks = []
          let size = 0
          for await (const chunk of req.iterator({ destroyOnReturn: false })) {
            size += chunk.length
            if (size > 192000) {
              res.setHeader('connection', 'close')
              return fail(413, 'Scene context exceeds the model request limit.')
            }
            chunks.push(chunk)
          }
          let input
          try {
            input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          } catch {
            return fail(400, 'Invalid JSON.')
          }
          if (
            !Array.isArray(input?.messages) ||
            input.messages.length !== 2 ||
            !input.messages.every(
              (m, i) => m?.role === ['system', 'user'][i] && typeof m.content === 'string',
            ) ||
            input.response_format?.type !== 'json_schema'
          )
            return fail(400, 'Expected a structured Studio planning request.')
          body = JSON.stringify({
            model,
            stream: false,
            temperature: 0,
            max_tokens: 3072,
            messages: input.messages.map(({ role, content }) => ({ role, content })),
            response_format: input.response_format,
          })
        }
        const result = await fetch(upstream + path.slice(pathPrefix.length), {
          method: req.method,
          signal,
          redirect: 'error',
          ...(body ? { headers: { 'content-type': 'application/json' }, body } : {}),
        })
        if (!result.ok) return fail(result.status, 'Cloud model could not complete the request.')
        res.end(await result.text())
      } catch {
        if (!abort.signal.aborted) fail(503, 'Cloud AI is starting or temporarily unavailable.')
      } finally {
        if (isChat) activeGeneration = false
      }
    })
  },
}

try {
  const server = await preview({
    plugins: [inference],
    preview: { host: '0.0.0.0', port: 4173, strictPort: true },
  })
  server.printUrls()
} catch (error) {
  modelProcess.kill()
  throw error
}
