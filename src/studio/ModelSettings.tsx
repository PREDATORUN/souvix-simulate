import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Cpu } from 'lucide-react'
import {
  cloudPath,
  cloudConfig,
  defaultConfig,
  listModels,
  saveConfig,
  usesServer,
  type Config,
} from './inference'
import { modelAvailability, prepareBrowserModel } from './planner-provider'

export default function ModelSettings({ config, close }: { config: Config; close: (next?: Config) => void }) {
  const [draft, set] = useState(config),
    [models, list] = useState<string[]>([]),
    [status, report] = useState('')
  const [busy, wait] = useState(false),
    [ready, verified] = useState(false)
  const task = useRef<AbortController | null>(null)
  const panel = useRef<HTMLDialogElement>(null)
  const network = usesServer(draft)
  const cloud = draft.kind === 'cloud'
  const wasm = draft.kind === 'wasm'
  const hosted = location.protocol === 'https:' || location.protocol === 'http:'
  function change(next: Config) {
    set(next)
    report('')
    verified(false)
    list([])
  }
  useEffect(() => {
    const dialog = panel.current!
    dialog.showModal()
    return () => {
      dialog.close()
      task.current?.abort()
    }
  }, [])
  async function test() {
    const controller = new AbortController()
    task.current = controller
    wait(true)
    report('Checking connection…')
    verified(false)
    const timer = network ? setTimeout(() => controller.abort(), 8000) : undefined
    try {
      if (network) {
        const names = await listModels(draft, controller.signal)
        list(names)
        set({ ...draft, model: names.includes(draft.model) ? draft.model : names[0] })
        report(
          (cloud ? 'Cloud AI ready · ' : 'Connected · ') +
            names.length +
            (names.length === 1 ? ' model' : ' models') +
            ' detected. The first request loads the selected weights.',
        )
      } else if (wasm) {
        const { prepareOnDeviceModel } = await import('./on-device-model')
        await prepareOnDeviceModel(controller.signal, report)
        report('Qwen3 0.6B is ready on this device.')
      } else {
        const available = await modelAvailability()
        if (available === 'unavailable')
          throw Error('This browser has no compatible on-device model. Try a local server.')
        if (available !== 'available')
          await prepareBrowserModel(
            (n) => report('Downloading model · ' + Math.round(n * 100) + '%'),
            controller.signal,
          )
        if ((await modelAvailability()) !== 'available') throw Error('Browser model is still unavailable.')
        report('On-device model ready.')
      }
      verified(true)
    } catch (e) {
      report(
        controller.signal.aborted
          ? 'Check cancelled or timed out.'
          : e instanceof TypeError
            ? cloud
              ? 'Cloud AI is unreachable. Check that the preview is running.'
              : wasm
                ? 'The model download failed. Check that this browser can reach Hugging Face and try again.'
                : 'Server unreachable. Start it, then check its URL and allowed browser origins.'
            : (e as Error).message.slice(0, 220),
      )
    } finally {
      clearTimeout(timer)
      wait(false)
    }
  }
  return createPortal(
    <dialog className="model-dialog" ref={panel} onCancel={() => close()} aria-label="AI settings">
      <header>
        <Cpu />
        <h2>Reality Compiler</h2>
        <button className="circle" onClick={() => close()} aria-label="Close AI settings">
          <X />
        </button>
      </header>
      <label>
        Planning provider
        <select
          disabled={busy}
          value={draft.kind}
          onChange={(e) =>
            change(
              e.target.value === 'cloud'
                ? cloudConfig
                : e.target.value === 'wasm'
                  ? { ...defaultConfig, kind: 'wasm', focused: true }
                  : {
                      kind: e.target.value as Config['kind'],
                      model: '',
                      address: e.target.value === 'llama' ? 'http://127.0.0.1:11435' : defaultConfig.address,
                    },
            )
          }
        >
          <option value="local">Local compiler · deterministic</option>
          {(hosted || cloud) && <option value="cloud">Cloud AI · llama.cpp</option>}
          {hosted && <option value="wasm">On-device AI · Qwen3 (download)</option>}
          <option value="browser">Browser AI · built-in model</option>
          <option value="ollama">Ollama</option>
          <option value="llama">llama.cpp</option>
        </select>
      </label>
      {network ? (
        <>
          {cloud ? (
            <label>
              Server address
              <input type="url" readOnly value={location.origin + cloudPath} />
            </label>
          ) : (
            <label>
              Server address
              <input
                type="url"
                disabled={busy}
                value={draft.address}
                onChange={(e) => change({ ...draft, address: e.target.value })}
              />
            </label>
          )}
          {cloud ? (
            <p>
              This option requires a Cloud AI server on the app’s address. Choose Test connection to check
              this deployment.
            </p>
          ) : (
            <p>
              Start this model server before testing. A loopback address points to the device running your
              browser. Only use a trusted server. Testing requests its model list. Once enabled, prompts,
              object names, scene settings and measurements go to this server. Reference images and project
              files stay here.
            </p>
          )}
        </>
      ) : (
        <p>
          {wasm
            ? 'Downloads about 397 MB of model weights. Inference runs in this browser using device memory and CPU. Prompts stay on this device.'
            : draft.kind === 'local'
              ? 'Use supported English commands, templates and equations offline. No AI is active.'
              : 'Compatible browsers may download several GB. Prompts and scene data stay on this device.'}
        </p>
      )}
      {(network || wasm) && (
        <>
          <label className="focused">
            <input
              type="checkbox"
              checked={!!draft.focused}
              onChange={(e) => set({ ...draft, focused: e.target.checked })}
            />
            Simulation inputs only · small models
          </label>
          {draft.focused && (
            <p>
              Creates one experiment or edits its parameters. Use full planning for objects, comparisons and
              explanations.
            </p>
          )}
          {models.length > 0 && (
            <label>
              Model
              <select
                value={draft.model}
                disabled={busy}
                onChange={(e) => set({ ...draft, model: e.target.value })}
              >
                {models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
      {draft.kind !== 'local' && (
        <>
          <p>
            Check AI suggestions before applying them. If inference fails, Studio tries the local compiler and
            identifies the fallback.
          </p>
          <button className="pill" onClick={() => (busy ? task.current?.abort() : void test())}>
            {busy
              ? 'Cancel'
              : network
                ? 'Test connection'
                : wasm
                  ? 'Download and prepare model'
                  : 'Check and prepare model'}
          </button>
        </>
      )}
      {status && <p role="status">{status}</p>}
      <footer>
        <button
          className="pill primary"
          disabled={busy || (!ready && draft.kind !== 'local')}
          onClick={() => {
            try {
              saveConfig(draft)
              close(draft)
            } catch {
              report('Could not save preferences. Allow storage in this browser.')
            }
          }}
        >
          Use provider
        </button>
      </footer>
    </dialog>,
    document.body,
  )
}
