import { modelFor } from './science'
import { fmt } from './types'
import { frameAt, type Project } from './project'
import { createRenderer } from './renderer'
import shell from './player.html?raw'

// The file is a sampled presentation. No solver, third-party script or network
// request is needed to inspect the snapshots. The original parameters and
// tracks remain editable by downloading the embedded project back into Studio.
export async function standalone(
  project: Project,
  signal: AbortSignal,
  progress: (fraction: number) => void,
) {
  const copy = { ...project, reference: '' }
  const model = copy.scene && modelFor(copy.scene.model)
  const canvas = document.createElement('canvas')
  canvas.width = 864
  canvas.height = 486
  const renderer = createRenderer(canvas)
  const steps = Math.min(119, Math.ceil(copy.duration * 8))
  const frames = []
  try {
    for (let i = 0; i <= steps; ++i) {
      signal.throwIfAborted()
      const time = (copy.duration * i) / steps
      renderer.draw(copy, time)
      const metrics = frameAt(copy, time).metrics.map((m) => m.label + '  ' + fmt(m.value) + ' ' + m.unit)
      const image = canvas.toDataURL('image/webp', 0.88)
      if (image === 'data:,') throw Error('This browser could not render a snapshot.')
      frames.push({ image, metrics })
      if (i % 3 === 0) {
        progress((i + 1) / (steps + 1))
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
    }
  } finally {
    renderer.dispose()
  }
  signal.throwIfAborted()
  // Imported titles and labels must never be parsed as HTML, even inside a
  // script data block. A replacer function also preserves literal dollar signs.
  const assumptions = [...(model?.assumptions ?? []),...(copy.composition?.notes??[]),
    ...(copy.composition?.experiments.flatMap(e=>e.scene.assumptions.map(a=>e.label+' · '+(e.rate?a.replace('One playback second represents 300 seconds.','One playback second represents '+fmt(e.rate)+' model seconds.'):a)))??[])]
  const data = JSON.stringify({ copy, frames, assumptions })
  return shell.replace('__PRESENTATION__', () => data.replaceAll('<', '\\u003c'))
}
