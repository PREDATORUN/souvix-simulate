import { modelFor } from './science'
import { fmt, type Frame, type ScienceScene, type V, type VectorGlyph } from './types'
import { sample, frameAt, modelTime, type Project } from './project'
import { add, mul, projection, type View } from './projection'
import { line, solid, tone, type Body, type Hit } from './solids'
import { dark, overlays, type Label } from './overlays'
import { geometryBounds, meshRenderer } from './meshes'
import { experimentFrame } from './composition'
import type { ManualObject } from './project'

type Context = CanvasRenderingContext2D
type Extents = { lo: V; hi: V }
function include(bounds: Extents, v: V) {
  v.forEach((n, i) => {
    if (!Number.isFinite(n)) return
    bounds.lo[i] = Math.min(bounds.lo[i], n)
    bounds.hi[i] = Math.max(bounds.hi[i], n)
  })
}

function arrowTip(v: VectorGlyph) {
  if (v.unit === '') return add(v.origin, v.vector)
  const mag = Math.hypot(...v.vector)
  return mag === 0 ? v.origin : add(v.origin, mul(v.vector, 1.23 / mag))
}

// A fixed framing envelope prevents a camera chasing a moving body. Sample the
// model on its own clock. No dependence on previous draws, wall time or FPS.
function analyse(project: Project) {
  const bounds: Extents = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }
  const tracks = new Map<string, { time: number; position: V }[]>()
  let plot: Frame['plot']
  const initial = frameAt(project, 0),
    first = initial.metrics[0]
  const count = (project.scene && modelFor(project.scene.model).dynamic) || project.composition?.experiments.length ? 64 : 0
  if (count && first && !initial.plot && !project.composition?.experiments.length) {
    plot = {
      label: first.label,
      xLabel: 'Time (s)',
      yLabel: first.label + (first.unit ? ' (' + first.unit + ')' : ''),
      points: [],
    }
  }
  for (let i = 0; i <= count; i++) {
    const t = (project.duration * i) / (count || 1)
    const frame = i ? frameAt(project, t) : initial
    for (const body of frame.objects) {
      const ext = body.shape === 'box' ? mul(body.size, 0.5) : body.size
      include(bounds, add(body.position, ext))
      include(bounds, add(body.position, mul(ext, -1)))
      if (frame.objects.length > 12 || /probe/.test(body.id)) continue
      let track = tracks.get(body.id)
      if (!track) tracks.set(body.id, (track = []))
      track.push({ time: t, position: body.position })
    }
    for (const vector of frame.vectors) {
      include(bounds, vector.origin)
      include(bounds, arrowTip(vector))
    }
    for (const path of frame.paths) for (const point of path.points) include(bounds, point)
    plot?.points.push([modelTime(project, t), frame.metrics.find((m) => m.key === first.key)?.value ?? null])
  }
  if (project.version === 2 && project.objects.length) {
    const poses = [project, ...project.keys.map((k) => ({ ...project, objects: project.objects.map((o) => ({ ...o, ...k.poses[o.id] })) }))]
    for (const pose of poses) {
      const box = geometryBounds(pose.objects)
      if (!box.isEmpty()) { include(bounds, box.min.toArray()); include(bounds, box.max.toArray()) }
    }
  }
  if (project.composition?.experiments.length) {
    const runs = project.composition.experiments
    const initial = experimentFrame(runs[0], 0)
    const metric = runs[0].scene.model === 'pendulum' ? 'theta' : runs[0].scene.model === 'projectile' ? 'y' : runs[0].scene.model === 'wave' ? 'd' : initial.metrics[0]?.key
    if (metric) {
      const quantity = initial.metrics.find((m) => m.key === metric)
      const series = runs.filter((e) => experimentFrame(e,0).metrics.some((m) => m.key === metric))
        .map((e) => ({ label: e.label, color: e.color, points: Array.from({length:81}, (_,i): [number,number|null] => {
          const t = project.duration*i/80
          return [t, experimentFrame(e,t).metrics.find((m) => m.key===metric)?.value ?? null]
        }) }))
      plot = { label: quantity?.label ?? 'Comparison', xLabel: 'Playback time (s)', yLabel: (quantity?.label ?? '') + ' (' + (quantity?.unit ?? '') + ')', points: series[0].points, series }
    }
  }
  if (!Number.isFinite(bounds.lo[0])) {
    bounds.lo = [-3, -2, -1]
    bounds.hi = [3, 2, 1]
  }
  return { bounds, tracks, plot, duration: project.duration }
}

const cache = new WeakMap<ScienceScene, ReturnType<typeof analyse>>()
function analysis(project: Project) {
  if (!project.scene || project.version === 2) return analyse(project)
  const cached = cache.get(project.scene)
  if (cached && cached.duration === project.duration) return cached
  const result = analyse(project)
  cache.set(project.scene, result)
  return result
}

function camera(p: Project, bounds: Extents, width: number, height: number, frame: Frame) {
  const { x, y, zoom, yaw, pitch } = p.camera,
    { lo, hi } = bounds
  const centre = mul(add(hi, lo), 0.5)
  const skew = hi[2] - lo[2]
  let span = Math.max(4.8, hi[1] - lo[1] + skew * 0.4, ((hi[0] - lo[0] + skew * 0.4) * height) / width)
  let target = centre
  if (p.fbd) {
    target =
      frame.objects.find((o) => o.entity === p.fbd)?.position ??
      frame.vectors.find((v) => v.entity === p.fbd)?.origin ??
      centre
    span = 4.2 * Math.max(1, height / width)
  }
  const orbit = p.camera.view === '3D'
  return projection(
    width,
    height,
    add(target, [x, y, 0]),
    orbit ? yaw : 0,
    orbit ? pitch : 0,
    (span * 1.27) / zoom,
    orbit,
  )
}

const palette: Record<string, string> = {
  weight: '#dd4059',
  normal: '#078a7e',
  friction: '#b85e11',
  tension: '#8152c9',
  applied: '#2959d6',
  spring: '#bf3486',
  electric: '#b8650d',
  magnetic: '#493bd3',
  velocity: '#1375c2',
  momentum: '#287a40',
  acceleration: '#ae43a2',
  contact: '#337a97',
}
function styleColor(p: Project, color: string) {
  switch (p.style) {
    case 'Monochrome': {
      const n = parseInt(color.slice(1), 16)
      const grey = Math.round((n >> 16) * 0.22 + ((n >> 8) & 255) * 0.7 + (n & 255) * 0.08)
      return '#' + grey.toString(16).padStart(2, '0').repeat(3)
    }
    case 'Blueprint':
      return tone(color, 0.42)
    case 'Laboratory':
      return tone(color, -0.13)
    case 'Cinematic':
      return tone(color, 0.15)
    default:
      return color
  }
}

function grid(ctx: Context, p: Project, view: View, width: number, height: number) {
  const vertical = p.camera.view === '2D'
  const step = Math.pow(2, Math.round(Math.log2(60 / view.unit)))
  const limit = Math.ceil(Math.max(width, height) / view.unit / step) * step
  const cx = Math.round(p.camera.x / step) * step,
    cy = Math.round(p.camera.y / step) * step
  const origin = vertical ? cy : 0
  const position = (x: number, y: number): V => (vertical ? [x, y, 0] : [x, -1.1, y])
  const shade = dark(p.background) ? '#cbd6ff' : '#313964'
  ctx.save()
  ctx.lineWidth = 1
  function segment(a: V, b: V, strong: boolean) {
    const start = view.project(a),
      end = view.project(b)
    if (!view.visible(start) && !view.visible(end)) return
    ctx.strokeStyle = shade + (strong ? '2a' : '13')
    ctx.stroke(line([start, end]))
  }
  for (let d = -limit; d <= limit; d += step) {
    segment(position(cx + d, origin - limit), position(cx + d, origin + limit), !(cx + d))
    segment(position(cx - limit, origin + d), position(cx + limit, origin + d), !(origin + d))
  }
  ctx.restore()
}

function drawVector(ctx: Context, p: Project, view: View, v: VectorGlyph, hits: Hit[], labels: Label[]) {
  const mag = Math.hypot(...v.vector)
  if (mag === 0) return
  const start = view.project(v.origin),
    end = view.project(arrowTip(v))
  if (!view.visible(start) || !view.visible(end)) return
  const color = styleColor(p, palette[v.family] ?? '#6359be')
  const dx = end.x - start.x,
    dy = end.y - start.y
  const len = Math.hypot(dx, dy)
  const path = new Path2D()
  if (len > 4) {
    const a = dx / len,
      b = dy / len,
      r = Math.min(len * 0.48, 12)
    path.moveTo(start.x, start.y)
    path.lineTo(end.x - 0.72 * r * a, end.y - 0.72 * r * b)
    const head = line(
      [
        end,
        { x: end.x - r * (a - 0.43 * b), y: end.y - r * (b + 0.43 * a) },
        { x: end.x - r * (a + 0.43 * b), y: end.y - r * (b - 0.43 * a) },
      ],
      true,
    )
    ctx.fillStyle = color
    ctx.fill(head)
  } else {
    // A vector normal to the image plane points outward (dot) or inward (cross).
    path.arc(end.x, end.y, 8, 0, Math.PI * 2)
    if (end.depth > start.depth) {
      path.moveTo(end.x + 1, end.y)
      path.arc(end.x, end.y, 1, 0, Math.PI * 2)
    } else {
      path.moveTo(end.x - 5, end.y - 5)
      path.lineTo(end.x + 5, end.y + 5)
      path.moveTo(end.x - 5, end.y + 5)
      path.lineTo(end.x + 5, end.y - 5)
    }
  }
  ctx.strokeStyle = color
  ctx.lineWidth = 3
  ctx.stroke(path)
  hits.push({ id: v.entity, path, stroke: 4 })
  const quantity = v.magnitudeKnown === false ? '?' : fmt(mag) + ' ' + v.unit
  labels.push({ id: v.entity, text: v.label + '  ' + quantity, color, x: end.x, y: end.y, gap: 7 })
}

function bodies(p: Project, frame: Frame): Body[] {
  const list: Body[] = frame.objects
    .filter((o) => !p.fbd || o.entity === p.fbd)
    .map((o) => ({ ...o, ...p.appearance[o.entity] }))
  if (!p.fbd && p.version === 1)
    for (const obj of p.objects) {
      const { id, name, shape, scale, position, rotation, color, material } = obj
      const size: V =
        shape === 'box'
          ? scale
          : shape === 'cylinder'
            ? [scale[0] / 2, scale[1], scale[2] / 2]
            : mul(scale, 0.5)
      list.push({
        id,
        entity: id,
        position,
        shape,
        size,
        color,
        material,
        label: name,
        rotation3: mul(rotation, Math.PI / 180),
      })
    }
  return list
}

function drawPath(ctx: Context, view: View, points: V[], color: string, dashed: boolean, weight: number) {
  const path = new Path2D()
  let pen = false
  for (const v of points) {
    const q = view.project(v)
    if (!view.visible(q)) {
      pen = false
      continue
    }
    if (pen) path.lineTo(q.x, q.y)
    else path.moveTo(q.x, q.y)
    pen = true
  }
  ctx.setLineDash(dashed ? [5, 6] : [])
  ctx.lineWidth = weight
  ctx.strokeStyle = color
  ctx.stroke(path)
  ctx.setLineDash([])
  return path
}

export function createRenderer(canvas: HTMLCanvasElement, compactLabels = false) {
  const context = canvas.getContext('2d')
  if (!context) throw Error('The browser could not create a drawing surface.')
  const ctx = context
  let width = 1,
    height = 1,
    view: View | undefined
  const hits: Hit[] = []
  const mesh = meshRenderer()
  let meshActive = false
  let surfaceScene: ScienceScene | null | undefined
  let surfaceVersion = 0
  let surface: ManualObject | undefined
  let cachedProject: Project | undefined
  let cachedAnalysis: ReturnType<typeof analyse> | undefined
  function draw(project: Project, time: number, selected = '') {
    if (!canvas.width || !canvas.height) return
    const p = sample(project, time)
    const frame = frameAt(p, time)
    if (!cachedAnalysis || !cachedProject || cachedProject.scene !== project.scene || cachedProject.composition !== project.composition ||
        cachedProject.objects !== project.objects || cachedProject.keys !== project.keys || cachedProject.duration !== project.duration) {
      cachedAnalysis = analysis(project)
      cachedProject = project
    }
    const { bounds, tracks, plot } = cachedAnalysis
    const factor =
      Math.min(canvas.width, canvas.height) / (compactLabels && canvas.clientWidth < 500 ? 405 : 510)
    width = canvas.width / factor
    height = canvas.height / factor
    const cameraView = camera(p, bounds, width, height, frame)
    view = cameraView
    const labels: Label[] = []
    hits.length = 0
    if (p.scene !== surfaceScene || p.version !== surfaceVersion) {
      surfaceScene = p.scene
      surfaceVersion = p.version
      surface = undefined
      if (p.version===2 && p.scene?.model==='surface') {
        const {form,amplitude:A}=p.scene.parameters
        const points:V[]=Array.from({length:33*33},(_,i)=>{
          const x=(i%33)/8-2,z=Math.floor(i/33)/8-2
          return [x,A*(form===0?x*x-z*z:form===1?x*x+z*z:Math.cos(4*Math.hypot(x,z))),z]
        })
        surface={id:'computed-surface',name:'Analytic surface',shape:'box',geometry:{kind:'surface',rows:33,columns:33,points},position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#659ae8',material:'matte',opacity:.65,label:false}
      }
    }
    meshActive = p.version === 2 && !p.fbd && (!!p.objects.length || !!surface)
    ctx.save()
    try {
      ctx.setTransform(factor, 0, 0, factor, 0, 0)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.fillStyle = p.background
      ctx.fillRect(0, 0, width, height)
      if (p.show.grid && !p.fbd) grid(ctx, p, cameraView, width, height)
      const night = dark(p.background)
      if (meshActive) mesh.draw(ctx, surface ? {...p,objects:[...p.objects,surface]} : p,cameraView,width,height,factor,selected,labels)
      if (!p.fbd) {
        for (const l of frame.paths) {
          if (!p.show.trails && /trajectory|trail|trace|orbit/.test(l.id)) continue
          const id = p.scene?.entities.find((e) => e.id === l.id)?.id ?? p.scene?.entities[0]?.id ?? ''
          const color = styleColor(p, p.appearance[id]?.color ?? l.color)
          const path = drawPath(
            ctx,
            cameraView,
            l.points,
            tone(color, night ? 0.19 : -0.21),
            !!l.dashed,
            frame.paths.length > 18 ? 1.5 : 2.6,
          )
          if (id) hits.push({ path, id, stroke: 3 })
          if(l.label && l.points.length){
            const q=cameraView.project(l.points[Math.floor(l.points.length*.65)])
            if(cameraView.visible(q)) labels.push({id:l.id,text:l.label,color:l.color,x:q.x,y:q.y,gap:10})
          }
        }
        if(surface && p.scene?.model==='surface'){
          const {z}=p.scene.parameters
          const points=(surface.geometry as Extract<NonNullable<ManualObject['geometry']>,{kind:'surface'}>).points
          const {form,amplitude:A}=p.scene.parameters
          const section=points.slice(0,33).map(([x]):V=>[x,A*(form===0?x*x-z*z:form===1?x*x+z*z:Math.cos(4*Math.hypot(x,z))),z])
          drawPath(ctx,cameraView,section,'#eb8246',false,3.5)
        }
        if (p.show.trails)
          for (const body of frame.objects) {
            const points = tracks
              .get(body.id)
              ?.filter((k) => k.time < time)
              .map((k) => k.position)
            if (!points?.length) continue
            const color = styleColor(p, p.appearance[body.entity]?.color ?? body.color)
            drawPath(ctx, cameraView, [...points, body.position], tone(color, night ? 0.1 : -0.28), false, 3)
          }
      }
      const list = bodies(p, frame)
      list.sort((a, b) => cameraView.project(a.position).depth - cameraView.project(b.position).depth)
      for (const body of list) {
        const centre = cameraView.project(body.position)
        if (!cameraView.visible(centre)) continue
        body.color = styleColor(p, body.color)
        solid(ctx, cameraView, body, p.light, selected === body.entity, hits)
        if (body.label)
          labels.push({
            id: body.entity,
            text: body.label,
            color: body.color,
            x: centre.x,
            y: centre.y,
            gap: centre.scale * body.size[1] * (body.shape === 'box' ? 0.5 : 1) + 8,
          })
      }
      if (p.show.vectors || p.fbd)
        for (const v of frame.vectors) {
          if (p.fbd && (v.entity !== p.fbd || v.unit !== 'N')) continue
          drawVector(ctx, p, cameraView, v, hits, labels)
        }
      overlays(
        ctx,
        p,
        cameraView,
        width,
        height,
        labels,
        hits,
        frame.equations[0]?.text ?? '',
        frame.plot ?? plot,
        frame.plot ? undefined : p.composition?.experiments.length ? time : modelTime(p, time),
        frame.metrics.filter(m=>p.composition?.experiments.length && /-(period|range|lambda)$/.test(m.key)).map(m=>m.label+' = '+fmt(m.value)+' '+m.unit),
      )
    } finally {
      ctx.restore()
    }
  }

  return {
    draw,
    pick(x: number, y: number) {
      ctx.save()
      try {
        ctx.resetTransform()
        for (let i = hits.length - 1; i >= 0; i--) {
          const hit = hits[i]
          ctx.lineWidth = (hit.stroke ?? 0) + 11
          if (
            (!hit.stroke && ctx.isPointInPath(hit.path, x * width, y * height)) ||
            ctx.isPointInStroke(hit.path, x * width, y * height)
          )
            return hit.id
        }
        const picked = meshActive ? mesh.pick(x,y) : null
        return picked === 'computed-surface' ? 'surface' : picked ?? null
      } finally {
        ctx.restore()
      }
    },
    unproject(x: number, y: number, z: number): V {
      return view?.unproject(x, y, z) ?? [0, 0, z]
    },
    projectPoint(position: V): [number, number] {
      const q = view?.project(position)
      return q ? [q.x / width, q.y / height] : [0.5, 0.5]
    },
    dispose() {
      hits.length = 0
      mesh.dispose()
      view = undefined
    },
  }
}
