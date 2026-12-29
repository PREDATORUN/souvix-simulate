import { fmt, type Frame, type V } from './types'
import { dot } from './projection'
import type { View } from './projection'
import { line, tone, type Hit } from './solids'
import type { Project } from './project'

type Rect = { x: number; y: number; w: number; h: number }
type Plot = NonNullable<Frame['plot']>
export type Label = { text: string; color: string; x: number; y: number; id: string; gap: number }
const font = '"Urbanist Variable",sans-serif'
export function dark(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
  return r * 0.2126 + g * 0.7152 + b * 0.0722 < 145
}
const clamp = (value: number, a: number, b: number) => Math.min(Math.max(value, a), b)

export function overlays(
  ctx: CanvasRenderingContext2D,
  p: Project,
  view: View,
  width: number,
  height: number,
  labels: Label[],
  hits: Hit[],
  equation: string,
  plot?: Plot,
  cursor?: number,
  comparison: string[] = [],
) {
  const night = dark(p.background)
  const paper = night ? '#151b2d' : '#ffffff',
    ink = night ? '#ffffff' : '#111522',
    accent = night ? '#b9aeff' : '#5b46df'
  const occupied: Rect[] = [{ x: width * 0.51, y: height * 0.89, w: width * 0.49, h: height * 0.11 }]
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  function card(rect: Rect, radius = 12, fill = paper) {
    const path = new Path2D()
    path.roundRect(rect.x, rect.y, rect.w, rect.h, radius)
    ctx.fillStyle = fill
    ctx.strokeStyle = ink + '21'
    ctx.lineWidth = 1
    ctx.fill(path)
    ctx.stroke(path)
    occupied.push(rect)
    return path
  }
  const numerical=[p.scene?.model,...p.composition?.experiments.map(e=>e.scene.model)??[]].some(m=>m==='disks'||m==='gravity-system')
  if(p.version===2 || numerical){
    const kind=numerical?'Numerical approximation':p.scene || p.composition?.experiments.length
      ? (p.objects.length?'Computed experiments · illustrative geometry':'Computed experiment'+((p.composition?.experiments.length??0)>1?'s':''))
      : 'Conceptual illustration'
    ctx.font='700 11px '+font
    const w=Math.min(width*.54,ctx.measureText(kind).width+18)
    card({x:width*.035,y:height*.035,w,h:23},7)
    ctx.fillStyle=ink
    ctx.fillText(kind,width*.035+w/2,height*.035+11.5,w-12)
  }
  if (p.show.axes) {
    const x = width - 52,
      y = 55
    occupied.push({ x: x - 45, y: y - 45, w: 90, h: 90 })
    ctx.font = '800 12px ' + font
    for (let i = 0; i < (p.camera.view === '2D' ? 2 : 3); i++) {
      const axis: V = [0, 0, 0]
      axis[i] = 1
      const dx = dot(axis, view.right),
        dy = -dot(axis, view.up)
      const color = ['#c24065', '#03886b', '#5252d8'][i]
      ctx.fillStyle = ctx.strokeStyle = night ? tone(color, 0.55) : color
      ctx.lineWidth = 2
      ctx.stroke(
        line([
          { x, y },
          { x: x + dx * 26, y: y + dy * 26 },
        ]),
      )
      ctx.fillText('XYZ'[i], x + dx * 37, y + dy * 37)
    }
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.arc(x, y, 3, 0, 2 * Math.PI)
    ctx.fill()
  }
  if (equation && p.show.equations) {
    ctx.font = '18px "STIX Two Math", serif'
    const limit = width - (p.show.axes ? 135 : 48)
    const rows: string[] = []
    for (const word of equation.split(' ')) {
      const next = rows.at(-1) + ' ' + word
      if (!rows.length || ctx.measureText(next).width > limit) rows.push(word)
      else rows[rows.length - 1] = next
    }
    const w = Math.min(limit, Math.max(...rows.map((r) => ctx.measureText(r).width))) + 28
    const x = (width - w - (p.show.axes ? 88 : 0)) / 2,
      y = height * 0.04 + (p.version===2 || numerical ? 28:0)
    card({ x, y, w, h: rows.length * 22 + 14 })
    ctx.fillStyle = ink
    rows.forEach((row, i) => ctx.fillText(row, x + w / 2, y + 20 + i * 22, w - 28))
  }
  if (p.show.graph && plot) {
    const w = Math.min(260, width * 0.46),
      h = 130,
      x = width * 0.034,
      y = height * 0.964 - h
    const series = plot.series ?? [{label: plot.label,color: accent,points: plot.points}]
    const valid = series.flatMap(s => s.points).filter((v) => v[1] !== null && Number.isFinite(v[1])) as [number, number][]
    if (valid.length) {
      card({ x, y, w, h })
      const xs = valid.map((v) => v[0]),
        ys = valid.map((v) => v[1])
      const a = Math.min(...xs),
        b = Math.max(...xs),
        c = Math.min(...ys),
        d = Math.max(...ys)
      const left = x + 12,
        right = x + w - 12,
        top = y + 33,
        bottom = y + h - 31
      const tx = (u: number) => left + ((right - left) * (u - a)) / (b - a || 1)
      const ty = (v: number) => (d === c ? (top + bottom) / 2 : bottom - ((bottom - top) * (v - c)) / (d - c))
      ctx.strokeStyle = ink + '28'
      ctx.lineWidth = 1
      for (const v of [top, (top + bottom) / 2, bottom])
        ctx.stroke(
          line([
            { x: left, y: v },
            { x: right, y: v },
          ]),
        )
      for (const trace of series) {
        ctx.beginPath()
        let pen = false
        for (const [u, v] of trace.points) {
          if (v === null || !Number.isFinite(v)) { pen = false; continue }
          if (pen) ctx.lineTo(tx(u), ty(v))
          else ctx.moveTo(tx(u), ty(v))
          pen = true
        }
        ctx.strokeStyle = trace.color
        ctx.lineWidth = 2.25
        ctx.stroke()
        if (cursor !== undefined) {
          const samples = trace.points.filter((pt): pt is [number,number] => pt[1] !== null)
          if (samples.length) {
            const [u, v] = samples.reduce((a, b) => Math.abs(a[0] - cursor) < Math.abs(b[0] - cursor) ? a : b)
            ctx.fillStyle = trace.color
            ctx.beginPath()
            ctx.arc(tx(u), ty(v), 4, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }
      ctx.fillStyle = ink
      ctx.font = '700 13px ' + font
      ctx.fillText(
        plot.yLabel + '   ' + (c === d ? fmt(c) : fmt(c) + ' … ' + fmt(d)),
        x + w / 2,
        y + 17,
        w - 20,
      )
      ctx.font = '600 12px ' + font
      ctx.fillText((plot.series && plot.series.length > 1 ? plot.series.map(s=>s.label).join(' · ') + ' | ' : '') + plot.xLabel + '   ' + fmt(a) + ' … ' + fmt(b), x + w / 2, y + h - 15, w - 20)
    }
  }
  if (comparison.length && p.show.graph) {
    const lines = comparison.slice(0,6)
    const w=Math.min(260,width*.48),h=14+lines.length*20,x=width-w-width*.035,y=height*.035
    card({x,y,w,h})
    ctx.textAlign='left';ctx.fillStyle=ink;ctx.font='700 12px '+font
    lines.forEach((text,i)=>ctx.fillText(text,x+9,y+15+i*20,w-18))
    ctx.textAlign='center'
  }
  const annotation = p.annotation
  if (annotation.text.trim()) {
    ctx.font = '750 20px ' + font
    const w = Math.min(width - 40, ctx.measureText(annotation.text).width + 34),
      h = 40
    const x = clamp(annotation.x * width, 14 + w / 2, width - 14 - w / 2),
      y = clamp(annotation.y * height, 14 + h / 2, 0.885 * height - h / 2)
    card({ x: x - w / 2, y: y - h / 2, w, h }, 13, dark(annotation.color) ? '#ffffff' : '#111522')
    ctx.fillStyle = annotation.color
    ctx.fillText(annotation.text, x, y, w - 34)
  }
  if (p.show.labels || p.fbd) {
    ctx.font = '700 14px ' + font
    // Resolve projected label collisions, reserving export and overlay margins.
    for (const { text, id, x, y, gap, color } of labels) {
      if (x < 0 || x > width || y < 0 || y > height) continue
      const w = Math.min(width * 0.48, ctx.measureText(text).width + 33),
        h = 27
      for (const [i, j] of [
        [0, -1],
        [1, 0],
        [-1, 0],
        [0, 1],
        [1, -1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const box = { x: x + i * (w / 2 + gap) - w / 2, y: y + j * (h / 2 + gap) - h / 2, w, h }
        if (box.x < 5 || box.y < 5 || box.x + w > width - 5 || box.y + h > height - 5) continue
        if (
          occupied.some(
            (r) =>
              box.x + w + 3 > r.x && box.x < r.x + r.w + 3 && box.y + h + 3 > r.y && box.y < r.y + r.h + 3,
          )
        )
          continue
        const path = card(box, 9)
        hits.push({ path, id })
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(box.x + 12, box.y + h / 2, 3.7, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = ink
        ctx.fillText(text, box.x + w / 2 + 6, box.y + h / 2 + 0.5, w - 29)
        break
      }
    }
  }
  ctx.restore()
}
