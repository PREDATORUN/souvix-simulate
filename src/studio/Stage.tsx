import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Vector3 } from 'three'
import { worldMatrices } from './meshes'
import { createRenderer } from './renderer'
import type { Project, ManualObject } from './project'
import type { V } from './types'

export type Tool = 'Move' | 'Rotate' | 'Scale' | 'Pan'
interface Props {
  project: Project
  current: Project
  time: number
  selected: string
  select: (id: string) => void
  tool: Tool
  quality: string
  stop: () => void
  change: (patch: Partial<Project>) => void
}
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(n, a))
interface Point {
  x: number
  y: number
}
function centre(points: Map<number, Point>) {
  const [a, b] = Array.from(points.values())
  return b
    ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(0.01, Math.hypot(b.x - a.x, b.y - a.y)) }
    : { ...a, span: 0 }
}

// A gesture previews directly on the surface and commits one validated edit at release.
export default function Stage(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<ReturnType<typeof createRenderer> | null>(null)
  const latest = useRef(props)
  const [error, setError] = useState('')
  latest.current = props
  useLayoutEffect(() => {
    const el = canvas.current!
    let r: ReturnType<typeof createRenderer>
    try {
      r = createRenderer(el, true)
    } catch {
      setError('Canvas rendering is unavailable in this browser.')
      return
    }
    renderer.current = r
    const pointers = new Map<number, Point>()
    let start: ReturnType<typeof centre>, initial: Project, target: ManualObject | undefined
    let from: V,
      worldZ=0,
      pan = false,
      patch: Partial<Project> | undefined,
      hit: string | null
    const coords = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect()
      return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height }
    }
    function draw(p: Project) {
      try {
        r.draw({ ...p, keys: [] }, latest.current.time, latest.current.selected)
      } catch (e) {
        setError((e as Error).message)
      }
    }
    function resize() {
      const { project, quality } = latest.current
      const cap = quality === 'High' ? 2 : quality === 'Economy' ? 1 : innerWidth < 800 ? 1.25 : 1.6
      const ratio = Math.min(devicePixelRatio, cap, 2400 / Math.max(el.clientWidth, el.clientHeight))
      el.width = Math.max(1, Math.round(el.clientWidth * ratio))
      el.height = Math.max(1, Math.round(el.clientHeight * ratio))
      r.draw(project, latest.current.time, latest.current.selected)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    function down(e: PointerEvent) {
      if (pointers.size >= 2) return
      latest.current.stop()
      el.setPointerCapture(e.pointerId)
      el.focus({ preventScroll: true })
      pointers.set(e.pointerId, coords(e))
      start = centre(pointers)
      hit = r.pick(start.x, start.y)
      initial = { ...latest.current.current, ...patch }
      pan = !!start.span || e.button !== 0 || latest.current.tool === 'Pan'
      target = pan ? undefined : initial.objects.find((o) => o.id === hit)
      worldZ=target?new Vector3().setFromMatrixPosition(worldMatrices(initial.objects).get(target.id)!).z:0
      from = r.unproject(start.x,start.y,worldZ)
    }
    function drag(e: PointerEvent) {
      if (!pointers.has(e.pointerId)) return
      pointers.set(e.pointerId, coords(e))
      const point = centre(pointers)
      const dx = point.x - start.x,
        dy = point.y - start.y
      if (!patch && Math.hypot(dx, dy) < 0.004 && !point.span) return
      const camera = { ...initial.camera }
      if (target) {
        const obj = { ...target }
        const tool = latest.current.tool
        if (tool === 'Scale') {
          obj.scale = obj.scale.map((n) => clamp(n * Math.exp((dx - dy) * 2), 0.01, 100)) as V
        } else if (tool === 'Rotate') {
          const [a, b, c] = obj.rotation
          obj.rotation = [clamp(a + dy * 180, -3600, 3600), b, clamp(c + dx * 360, -3600, 3600)]
        } else if (e.shiftKey) {
          const [x, y, z] = obj.position
          obj.position = [x, y, clamp(z - dy * 7, -100, 100)]
        } else {
          const to = r.unproject(point.x, point.y, worldZ)
          let delta = to.map((n,i)=>n-from[i]) as V
          if(obj.parentId){
            const inverse=worldMatrices(initial.objects).get(obj.parentId)!.clone().invert()
            delta=new Vector3(...to).applyMatrix4(inverse).sub(new Vector3(...from).applyMatrix4(inverse)).toArray()
          }
          obj.position = obj.position.map((n, i) => clamp(n + delta[i], -100, 100)) as V
        }
        patch = { objects: initial.objects.map((o) => (o.id === obj.id ? obj : o)) }
      } else {
        if (pan || camera.view === '2D') {
          const scale = 7 / camera.zoom
          camera.x = clamp(camera.x - (dx * scale * el.clientWidth) / el.clientHeight, -100, 100)
          camera.y = clamp(camera.y + dy * scale, -100, 100)
          if (start.span) camera.zoom = clamp((camera.zoom * point.span) / start.span, 0.15, 8)
        } else {
          camera.yaw = clamp(camera.yaw - dx * 5, -100, 100)
          camera.pitch = clamp(camera.pitch + dy * 3, -1.5, 1.5)
        }
        patch = { camera }
      }
      draw({ ...initial, ...patch })
    }
    function end(e: PointerEvent) {
      if (!pointers.has(e.pointerId)) return
      pointers.clear()
      if (e.type === 'pointercancel') draw(latest.current.current)
      else if (patch) {
        latest.current.change(patch)
        if (target) latest.current.select(target.id)
      } else if (!pan) latest.current.select(hit ?? '')
      patch = undefined
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && pointers.size) {
        pointers.clear()
        patch = undefined
        draw(latest.current.current)
      }
    }
    function wheel(e: WheelEvent) {
      e.preventDefault()
      if (pointers.size) return
      const { camera } = latest.current.current
      latest.current.stop()
      latest.current.change({
        camera: { ...camera, zoom: clamp(camera.zoom * Math.exp(-e.deltaY * 0.0015), 0.15, 8) },
      })
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', drag)
    el.addEventListener('pointerup', end)
    el.addEventListener('pointercancel', end)
    el.addEventListener('keydown', key)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', drag)
      el.removeEventListener('pointerup', end)
      el.removeEventListener('pointercancel', end)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('keydown', key)
      observer.disconnect()
      r.dispose()
      renderer.current = null
    }
  }, [])
  useLayoutEffect(() => {
    try {
      renderer.current?.draw(props.project, props.time, props.selected)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [props.project, props.time, props.selected])
  useEffect(() => {
    setError('')
  }, [props.current.scene?.model])
  return (
    <>
      <canvas
        aria-label="Simulation viewport"
        ref={canvas}
        tabIndex={0}
        onContextMenu={(e) => e.preventDefault()}
      />
      {error && <p role="alert">{error}</p>}
    </>
  )
}
