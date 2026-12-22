import type { V } from './types'

export type Point = { x: number; y: number; depth: number; scale: number }
export type View = ReturnType<typeof projection>

// Intrinsic XYZ Euler rotation in radians.
export function rotate([x, y, z]: V) {
  const a = Math.cos(x),
    b = Math.sin(x),
    c = Math.cos(y),
    d = Math.sin(y),
    e = Math.cos(z),
    f = Math.sin(z)
  return ([i, j, k]: V): V => [
    c * e * i - c * f * j + d * k,
    (a * f + b * d * e) * i + (a * e - b * d * f) * j - b * c * k,
    (b * f - a * d * e) * i + (b * e + a * d * f) * j + a * c * k,
  ]
}

// Canvas is the final render target for both the editor and encoder, including on
// systems without WebGL. Keep the projection and its picking inverse together.
export function projection(
  width: number,
  height: number,
  target: V,
  yaw: number,
  pitch: number,
  span: number,
  perspective: boolean,
) {
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw),
    a = Math.sin(pitch),
    b = Math.cos(pitch)
  const right: V = [cos, 0, -sin],
    up: V = [-sin * a, b, -cos * a],
    back: V = [sin * b, a, cos * b]
  const distance = span / (2 * Math.tan((19 * Math.PI) / 180)),
    unit = height / span
  function project(point: V): Point {
    const offset: V = [point[0] - target[0], point[1] - target[1], point[2] - target[2]]
    const depth = dot(offset, back)
    const scale = perspective ? (unit * distance) / Math.max(0.01 * distance, distance - depth) : unit
    return {
      x: width / 2 + dot(offset, right) * scale,
      y: height / 2 - dot(offset, up) * scale,
      depth,
      scale,
    }
  }
  function unproject(x: number, y: number, z: number): V {
    const shift = add(mul(right, ((x - 0.5) * width) / unit), mul(up, ((0.5 - y) * height) / unit))
    const origin = add(target, shift)
    const ray = perspective ? add(back, mul(shift, -1 / distance)) : back
    if (Math.abs(ray[2]) < 0.001) return [origin[0], origin[1], z]
    return add(origin, mul(ray, (z - origin[2]) / ray[2]))
  }
  return {
    target,
    perspective,
    right,
    up,
    back,
    project,
    unproject,
    unit,
    distance,
    visible: (point: Point) => !perspective || point.depth < distance * 0.99,
  }
}

export function add(a: V, b: V): V {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
export function mul(a: V, k: number): V {
  return [k * a[0], k * a[1], k * a[2]]
}
export function dot(a: V, b: V) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
