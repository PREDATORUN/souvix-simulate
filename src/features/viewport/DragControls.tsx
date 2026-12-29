import { useEffect, useEffectEvent } from 'react'
import { useThree } from '@react-three/fiber'
import { Plane, Raycaster, Vector2, Vector3, type Object3D } from 'three'
import type { SceneObject, Vec3 } from '../../core/scene'
import { limitVector, shapes, type SceneTools } from '../workspace/useSceneTools'

interface Props {
  selectedId: string | null
  tools: SceneTools
  onSelect: (id: string | null) => void
}

const up = new Vector3(0, 1, 0)

export function DragControls({ tools, onSelect, selectedId }: Props) {
  const { gl, camera, scene } = useThree()
  const current = useEffectEvent(() => ({ tools, onSelect, selectedId }))

  useEffect(() => {
    const canvas = gl.domElement
    const caster = new Raycaster()
    let cleanup: (() => void) | null = null

    function point(event: PointerEvent) {
      const rect = canvas.getBoundingClientRect()
      caster.setFromCamera(new Vector2(
        2 * (event.clientX - rect.left) / rect.width - 1,
        1 - 2 * (event.clientY - rect.top) / rect.height,
      ), camera)
      return caster.ray
    }

    function targets() {
      const meshes: Object3D[] = []
      scene.traverseVisible(node => {
        if (node.userData.editId) meshes.push(node)
      })
      return meshes
    }

    function pick(event: PointerEvent) {
      point(event)
      return caster.intersectObjects(targets(), false)[0]
    }

    function place(item: SceneObject, mesh: Object3D, event: PointerEvent) {
      const parent = mesh.parent?.parent
      const height = mesh.getWorldPosition(new Vector3()).y
      const target = point(event).intersectPlane(new Plane(up, -height), new Vector3())
      if (!parent || !target) return
      const position = limitVector('position', parent.worldToLocal(target).toArray())
      current().tools.update({ ...item, transform: { ...item.transform, position } })
    }

    function down(event: PointerEvent) {
      if (event.button !== 0 || cleanup || !event.isPrimary) return
      const tile = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-shape], [data-paint], [data-place]') : null
      if (event.target !== canvas && !tile) return
      const { tools, onSelect, selectedId } = current()
      const hit = tile ? undefined : pick(event)
      const part = tools.objects.find(item => item.id === hit?.object.userData.editId)
      // Move an entire generated assembly unless a component was explicitly selected.
      const assembly = part?.parentId && part.metadata?.assembly === part.parentId && part.id !== selectedId
        ? targets().find(mesh => mesh.userData.editId === part.parentId) : undefined
      const mesh = assembly ?? hit?.object
      const object = assembly ? tools.objects.find(item => item.id === part?.parentId) : part
      const parent = mesh?.parent?.parent
      const mode = tools.mode === 'lift' ? 'position' : tools.mode
      const normal = hit && Math.abs(caster.ray.direction.y) < 0.1 ? camera.getWorldDirection(new Vector3()) : up
      const plane = new Plane().setFromNormalAndCoplanarPoint(normal, hit?.point ?? new Vector3())
      const origin = mesh?.getWorldPosition(new Vector3())
      let draft: SceneObject | null = null
      let ghost: HTMLElement | null = null
      let moved = false

      // Claim the pointer before OrbitControls sees it. Empty canvas stays available for orbit.
      if (object) {
        event.stopPropagation()
        canvas.focus({ preventScroll: true })
        canvas.setPointerCapture(event.pointerId)
        onSelect(object.id)
      }

      function move(next: PointerEvent) {
        if (next.pointerId !== event.pointerId) return
        const dx = next.clientX - event.clientX
        const dy = next.clientY - event.clientY
        if (!moved && Math.hypot(dx, dy) < 4) return
        moved = true
        if (tile) {
          if (!ghost) {
            // Touch browsers implicitly capture the pointer, which would also click the tile on drop.
            if (event.target instanceof Element && event.target.hasPointerCapture(event.pointerId)) {
              event.target.releasePointerCapture(event.pointerId)
            }
            ghost = (tile.closest('.object-row') ?? tile).cloneNode(true) as HTMLElement
            ghost.classList.add('drag-ghost')
            ghost.setAttribute('aria-hidden', 'true')
            ghost.inert = true
            document.body.append(ghost)
          }
          ghost.style.transform = `translate(${next.clientX + 8}px, ${next.clientY + 8}px)`
          return
        }
        if (!object || !hit || !parent || !origin) return
        const transform = object.transform
        let value: Vec3
        if (mode === 'rotation') {
          const [x, y, z] = transform.rotation
          value = [x + dy * 0.012, y + dx * 0.012, z]
        } else if (mode === 'scale') {
          const factor = Math.exp((dx - dy) / 160)
          value = transform.scale.map(v => v * factor) as Vec3
        } else {
          const position = origin.clone()
          if (tools.mode === 'lift' || event.shiftKey) {
            position.y -= dy * camera.position.distanceTo(origin) / canvas.clientHeight
          } else {
            const target = point(next).intersectPlane(plane, new Vector3())
            if (!target || target.distanceTo(hit.point) > 100) return
            position.add(target.sub(hit.point))
          }
          value = parent.worldToLocal(position).toArray()
        }
        draft = { ...object, transform: { ...transform, [mode]: limitVector(mode, value) } }
        tools.update(draft, true)
      }

      function finish(next: PointerEvent) {
        if (next.pointerId !== event.pointerId) return
        if (draft) tools.update(draft)
        else if (!tile && !object && !moved && next.target === canvas) onSelect(null)
        else if (tile && moved && document.elementFromPoint(next.clientX, next.clientY) === canvas) {
          const shape = shapes.find(item => item.geometry === tile.dataset.shape)
          if (shape) {
            const ground = point(next).intersectPlane(new Plane(up, 0), new Vector3())
            tools.add(shape, ground ? [ground.x, shape.transform.scale[1] / 2, ground.z] : undefined)
          } else if (tile.dataset.place) {
            const item = tools.objects.find(item => item.id === tile.dataset.place)
            const mesh = targets().find(node => node.userData.editId === tile.dataset.place)
            if (item && mesh) place(item, mesh, next)
          } else if (tile.dataset.paint) {
            const id = pick(next)?.object.userData.editId
            if (id) tools.paint(id, tile.dataset.paint)
          }
        }
        clear()
      }

      function cancel() {
        if (draft) tools.cancel()
        clear()
      }
      function keydown(key: KeyboardEvent) {
        if (key.key === 'Escape' || key.ctrlKey || key.metaKey) cancel()
      }
      function clear() {
        ghost?.remove()
        if (object && canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
        window.removeEventListener('pointermove', move, true)
        window.removeEventListener('pointerup', finish, true)
        window.removeEventListener('pointercancel', cancel)
        window.removeEventListener('blur', cancel)
        window.removeEventListener('keydown', keydown)
        cleanup = null
      }
      cleanup = cancel
      window.addEventListener('pointermove', move, true)
      window.addEventListener('pointerup', finish, true)
      window.addEventListener('pointercancel', cancel)
      window.addEventListener('blur', cancel)
      window.addEventListener('keydown', keydown)
    }

    window.addEventListener('pointerdown', down, true)
    return () => {
      cleanup?.()
      window.removeEventListener('pointerdown', down, true)
    }
  }, [camera, gl, scene])
  return null
}
