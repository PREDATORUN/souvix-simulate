import { add, dot } from './projection'
import type { Glyph, V } from './types'
import { rotate, type Point, type View } from './projection'

type Context = CanvasRenderingContext2D
export type Body = Glyph & { material?: 'metal' | 'matte' | 'glass' }
export type Hit = { path: Path2D; id: string; stroke?: number }
const tau = Math.PI * 2

// Mix in sRGB, keeping the specified base hue recognisable at medium light.
export function tone(color: string, amount: number) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color
  const target = amount > 0 ? [255, 255, 255] : [12, 17, 40]
  const t = Math.min(1, Math.abs(amount))
  return (
    '#' +
    target
      .map((v, i) => {
        const a = parseInt(color.slice(i * 2 + 1, i * 2 + 3), 16)
        return Math.round(a * (1 - t) + v * t)
          .toString(16)
          .padStart(2, '0')
      })
      .join('')
  )
}

export function line(points: { x: number; y: number }[], close = false) {
  const path = new Path2D()
  points.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)))
  if (close) path.closePath()
  return path
}

// Principal axes of the projected ellipsoid. Using the camera's differential
// keeps non-uniformly scaled and rotated balls elliptical under foreshortening.
function ellipse(view: View, body: Body, centre: Point, local: ReturnType<typeof rotate>) {
  let xx = 0,
    xy = 0,
    yy = 0
  for (let i = 0; i < 3; i++) {
    const axis: V = [0, 0, 0]
    axis[i] = body.size[i]
    const direction = local(axis)
    const x = dot(direction, view.right) * centre.scale,
      y = -dot(direction, view.up) * centre.scale
    xx += x * x
    xy += x * y
    yy += y * y
  }
  const diff = Math.hypot(xx - yy, 2 * xy)
  const rx = Math.sqrt(Math.max(0.5, (xx + yy + diff) / 2)),
    ry = Math.sqrt(Math.max(0.5, (xx + yy - diff) / 2))
  const path = new Path2D()
  path.ellipse(centre.x, centre.y, rx, ry, 0.5 * Math.atan2(2 * xy, xx - yy), 0, tau)
  return { path, radius: rx }
}

function paintBall(
  ctx: Context,
  body: Body,
  centre: Point,
  path: Path2D,
  r: number,
  tint: (amount: number) => string,
) {
  const { x, y } = centre
  const fill = ctx.createRadialGradient(x - 0.39 * r, y - 0.49 * r, 0, x, y, r * 1.06)
  const stops =
    body.material === 'metal'
      ? [0.96, 0.47, -0.1, 0.6, -0.61, -0.38, 0.13]
      : body.material === 'glass'
        ? [1, 0.6, 0.35, -0.13, -0.21, 0.54, 0.87]
        : [0.87, 0.49, 0.22, -0.04, -0.33, -0.4, -0.02]
  ;[0, 0.15, 0.37, 0.6, 0.81, 0.93, 1].forEach((t, i) => fill.addColorStop(t, tint(stops[i])))
  ctx.fillStyle = fill
  ctx.fill(path)
  if (r < 8) return
  ctx.save()
  ctx.clip(path)
  const shine = ctx.createRadialGradient(x - 0.3 * r, y - 0.42 * r, 0, x - 0.3 * r, y - 0.42 * r, 0.36 * r)
  shine.addColorStop(0, '#ffffffba')
  shine.addColorStop(1, '#ffffff00')
  ctx.fillStyle = shine
  ctx.fill(path)
  ctx.restore()
}

function face(
  ctx: Context,
  points: Point[],
  normal: V,
  view: View,
  body: Body,
  tint: (amount: number) => string,
  path: Path2D,
) {
  const shape = line(points, true)
  if (!body.wire) {
    // Winding is reversed by screen-space Y. Cull the back-facing polygons.
    let twiceArea = 0
    points.forEach(({ x, y }, i) => {
      const next = points[(i + 1) % points.length]
      twiceArea += x * next.y - y * next.x
    })
    if (twiceArea >= 0) return
    const d = dot(normal, view.up) * 0.7 - dot(normal, view.right) * 0.5 + dot(normal, view.back) * 0.4
    const strength = 0.58 * d - 0.2
    const ys = points.map((p) => p.y)
    const fill = ctx.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys))
    fill.addColorStop(0, tint(strength + 0.19))
    if (body.material === 'metal') {
      fill.addColorStop(0.31, tint(strength + 0.45))
      fill.addColorStop(0.45, tint(strength - 0.32))
    }
    fill.addColorStop(1, tint(strength - 0.14))
    ctx.fillStyle = fill
    ctx.fill(shape)
    ctx.strokeStyle = body.shape === 'cylinder' ? fill : tint(strength + 0.35)
    ctx.lineWidth = 0.86
    ctx.stroke(shape)
  }
  path.addPath(shape)
}

export function solid(ctx: Context, view: View, body: Body, light: number, selected: boolean, hits: Hit[]) {
  const { size, position, shape, color } = body
  const centre = view.project(position)
  if (!view.visible(centre)) return
  const tint = (value: number) => tone(color, value + (light - 1) * 0.42)
  const local = rotate(body.rotation3 ?? [shape === 'cylinder' ? Math.PI / 2 : 0, 0, body.rotation ?? 0])
  function point(x: number, y: number, z: number) {
    return view.project(add(position, local([x * size[0], y * size[1], z * size[2]])))
  }
  ctx.save()
  ctx.globalAlpha = (body.opacity ?? 1) * (body.material === 'glass' ? 0.64 : 1)
  let path = new Path2D()
  let stroke = body.wire ? 1.6 : 0
  if (shape === 'sphere') {
    const ball = ellipse(view, body, centre, local)
    path = ball.path
    if (!body.wire) paintBall(ctx, body, centre, path, ball.radius, tint)
  } else if (shape === 'box') {
    const corners = Array.from({ length: 8 }, (_, i) =>
      point((i & 1) - 0.5, ((i >> 1) & 1) - 0.5, ((i >> 2) & 1) - 0.5),
    )
    const faces: [number[], V][] = [
      [
        [0, 4, 6, 2],
        [-1, 0, 0],
      ],
      [
        [1, 3, 7, 5],
        [1, 0, 0],
      ],
      [
        [0, 1, 5, 4],
        [0, -1, 0],
      ],
      [
        [2, 6, 7, 3],
        [0, 1, 0],
      ],
      [
        [0, 2, 3, 1],
        [0, 0, -1],
      ],
      [
        [4, 5, 7, 6],
        [0, 0, 1],
      ],
    ]
    for (const [indices, normal] of faces)
      face(
        ctx,
        indices.map((i) => corners[i]),
        local(normal),
        view,
        body,
        tint,
        path,
      )
  } else if (shape === 'ring') {
    path = line(
      Array.from({ length: 72 }, (_, i) => point(Math.cos((i * tau) / 72), Math.sin((i * tau) / 72), 0)),
      true,
    )
    stroke = Math.max(2, centre.scale * Math.min(size[0], size[1]) * 0.099)
  } else {
    const count = centre.scale * size[0] > 40 ? 64 : 24
    const rim = (y: number) =>
      Array.from({ length: count }, (_, i) =>
        point(Math.cos((i * tau) / count), y, Math.sin((i * tau) / count)),
      )
    const top = rim(0.5),
      bottom = rim(-0.5)
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count
      const a = ((i + 0.5) * tau) / count
      face(
        ctx,
        [bottom[i], top[i], top[j], bottom[j]],
        local([Math.cos(a), 0, Math.sin(a)]),
        view,
        body,
        tint,
        path,
      )
    }
    face(ctx, bottom, local([0, -1, 0]), view, body, tint, path)
    face(ctx, top.reverse(), local([0, 1, 0]), view, body, tint, path)
  }
  if (stroke) {
    ctx.lineWidth = stroke
    ctx.strokeStyle = tint(-0.22)
    ctx.stroke(path)
    if (stroke > 2) {
      ctx.lineWidth = stroke * 0.66
      ctx.strokeStyle = tint(0.2)
      ctx.stroke(path)
    }
  }
  if (selected) {
    ctx.globalAlpha = 1
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = stroke + 3.4
    ctx.stroke(path)
    ctx.strokeStyle = '#6558e5'
    ctx.lineWidth = stroke + 1.65
    ctx.stroke(path)
  }
  hits.push({ path, id: body.entity, stroke })
  ctx.restore()
}
