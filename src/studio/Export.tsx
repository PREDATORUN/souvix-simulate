import { useEffect, useRef, useState } from 'react'
import { Download, Image, Film, X, RectangleHorizontal, RectangleVertical, Square } from 'lucide-react'
import type { Project } from './project'
import { createRenderer } from './renderer'
import { codecs, dimensions, encode, watermark, type Settings } from './encoder'
import './export.css'

type Props = {
  project: Project
  website: string
  time: number
  onClose: () => void
  onSettings?: (settings: Settings) => void
}

const shapes = [
  ['16:9', RectangleHorizontal, 'Landscape'],
  ['9:16', RectangleVertical, 'Portrait'],
  ['1:1', Square, 'Square'],
] as const

export default function Export({ project, website, time, onClose, onSettings }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const preview = useRef<HTMLCanvasElement>(null)
  const job = useRef<AbortController | null>(null)
  const [settings, setSettings] = useState(project.export)
  const [support, setSupport] = useState<Awaited<ReturnType<typeof codecs>>>()
  const [result, setResult] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const { aspect, format, fps, resolution } = settings
  const { width, height } = dimensions(settings)
  const image = format === 'png'
  const busy = progress !== null

  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => {
      node.close()
      job.current?.abort()
    }
  }, [])

  useEffect(() => {
    if (result) return () => URL.revokeObjectURL(result)
  }, [result])

  useEffect(() => {
    let active = true
    setSupport(undefined)
    codecs(settings).then((caps) => {
      if (!active) return
      setSupport(caps)
      if (format !== 'png' && !caps[format]) {
        setSettings((s) => ({ ...s, format: caps.webm ? 'webm' : caps.mp4 ? 'mp4' : 'png' }))
      }
    })
    return () => {
      active = false
    }
  }, [settings])

  useEffect(() => {
    const canvas = preview.current
    if (!canvas) return
    Object.assign(canvas, dimensions({ ...settings, resolution: 720 }))
    const renderer = createRenderer(canvas)
    try {
      renderer.draw(project, time)
      watermark(canvas, website)
    } catch {
      setError('Preview unavailable. Check the scene or try a different size.')
    } finally {
      renderer.dispose()
    }
  }, [project, time, website, settings, image, result])

  function change(patch: Partial<Settings>) {
    setResult('')
    setError('')
    setSettings({ ...settings, ...patch })
  }

  async function start() {
    if (job.current) return
    const controller = new AbortController()
    job.current = controller
    setError('')
    setProgress(0)
    try {
      onSettings?.(settings)
      const blob = await encode(project, settings, time, website, controller.signal, setProgress)
      if (!controller.signal.aborted) setResult(URL.createObjectURL(blob))
    } catch (e) {
      if (!controller.signal.aborted)
        setError((e instanceof Error ? e.message : 'Export interrupted.') + ' Try another size or format.')
    } finally {
      job.current = null
      setProgress(null)
    }
  }

  function cancel() {
    if (busy) job.current?.abort()
    else onClose()
  }

  const filename = project.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Souvix'
  return (
    <dialog
      className="sx-export"
      ref={dialog}
      aria-labelledby="sx-export-title"
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
    >
      <header>
        <h2 id="sx-export-title">Export scene</h2>
        <button type="button" aria-label={busy ? 'Stop rendering' : 'Close export'} onClick={cancel}>
          <X size={20} />
        </button>
      </header>
      <div className="sx-export-layout">
        <figure>
          {result ? (
            image ? (
              <img src={result} alt="Exported scene" />
            ) : (
              <video
                key={result}
                aria-label="Video preview"
                controls
                playsInline
                src={result}
                onError={() => {
                  setResult('')
                  setError('The browser could not play this file. Try a different format.')
                }}
              />
            )
          ) : (
            <canvas ref={preview} aria-label="Frame preview" />
          )}
          <figcaption>
            {width} × {height} px ·{' '}
            {image ? 'Frame at ' + time.toFixed(2) + ' s' : project.duration + ' s · ' + fps + ' fps'}
          </figcaption>
        </figure>
        <fieldset disabled={busy}>
          <legend>Format</legend>
          <div>
            {(['mp4', 'webm', 'png'] as const).map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={format === type}
                disabled={type !== 'png' && !support?.[type]}
                onClick={() => change({ format: type })}
              >
                {type === 'png' ? <Image size={16} /> : <Film size={16} />}
                {type === 'webm' ? 'WebM' : type.toUpperCase()}
              </button>
            ))}
          </div>
          <span>Aspect ratio</span>
          <div>
            {shapes.map(([ratio, Icon, label]) => (
              <button
                type="button"
                key={ratio}
                aria-pressed={aspect === ratio}
                title={label}
                onClick={() => change({ aspect: ratio })}
              >
                <Icon size={18} />
                {ratio}
              </button>
            ))}
          </div>
          <div className="sx-export-sizes">
            <label>
              Resolution
              <select
                value={resolution}
                onChange={(e) => change({ resolution: Number(e.target.value) as Settings['resolution'] })}
              >
                <option value="720">720p</option>
                <option value="1080">1080p</option>
                <option value="2160">2160p (4K)</option>
              </select>
            </label>
            {!image && (
              <label>
                Frame rate
                <select
                  value={fps}
                  onChange={(e) => change({ fps: Number(e.target.value) as Settings['fps'] })}
                >
                  <option value="30">30 fps</option>
                  <option value="60">60 fps</option>
                </select>
              </label>
            )}
          </div>
          <p>
            {support && !support.mp4 && !support.webm
              ? 'Video encoding is unavailable here. Try a smaller size or use a browser with WebCodecs over HTTPS.'
              : image
                ? 'PNG captures the current frame with the SOUVIX SIMULATE watermark.'
                : 'Video includes the SOUVIX SIMULATE watermark. ' +
                  (website || 'Add a website in Settings before publishing.')}
          </p>
        </fieldset>
      </div>
      {error && <p role="alert">{error}</p>}
      <footer>
        {busy ? (
          <>
            <progress aria-label="Export progress" max="1" value={progress} />
            <span>{Math.floor(progress * 100)}%</span>
            <button onClick={cancel}>Cancel export</button>
          </>
        ) : result ? (
          <a href={result} download={filename + '.' + format}>
            <Download size={18} />
            Download {format.toUpperCase()}
          </a>
        ) : (
          <button disabled={!image && !support?.[format]} onClick={start}>
            {image ? <Image size={18} /> : <Film size={18} />}
            {image ? 'Create PNG' : 'Render video'}
          </button>
        )}
      </footer>
    </dialog>
  )
}
