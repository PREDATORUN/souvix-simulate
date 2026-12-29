import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ComponentRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { PerspectiveCamera } from 'three'
import type { Scene } from '../../core/scene'

interface CameraNavigationProps {
  configuration: Scene['camera']
  resetKey: number
}

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

function subscribeToReducedMotion(onChange: () => void) {
  const preference = window.matchMedia(reducedMotionQuery)
  preference.addEventListener('change', onChange)
  return () => preference.removeEventListener('change', onChange)
}

function prefersReducedMotion() {
  return window.matchMedia(reducedMotionQuery).matches
}

export function CameraNavigation({ configuration, resetKey }: CameraNavigationProps) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const camera = useThree((state) => state.camera)
  const { width, height } = useThree(state => state.size)
  const eventTarget = useThree((state) => state.events.connected)
  const invalidate = useThree((state) => state.invalidate)
  const reduceMotion = useSyncExternalStore(subscribeToReducedMotion, prefersReducedMotion)
  const [positionX, positionY, positionZ] = configuration.position
  const [targetX, targetY, targetZ] = configuration.target
  const fov = configuration.fov
  const distance = Math.hypot(positionX - targetX, positionY - targetY, positionZ - targetZ)

  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    const panels = width < 900 ? 0 : width <= 1100 ? 494 : 576
    camera.zoom = Math.min(1, 1.18 * (width - panels) / height)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, width, height, invalidate])

  useLayoutEffect(() => {
    const orbit = controls.current
    if (!orbit || !(camera instanceof PerspectiveCamera)) return

    // Flush any momentum left over from a gesture before restoring the scene's view.
    const enableDamping = orbit.enableDamping
    orbit.enableDamping = false
    orbit.update()
    camera.fov = fov
    camera.far = Math.max(1600, distance * 3)
    camera.position.set(positionX, positionY, positionZ)
    camera.updateProjectionMatrix()
    orbit.target.set(targetX, targetY, targetZ)
    orbit.update()
    orbit.enableDamping = enableDamping
    invalidate()
  }, [camera, invalidate, fov, distance, positionX, positionY, positionZ, targetX, targetY, targetZ, resetKey])

  useEffect(() => {
    const orbit = controls.current
    if (!orbit || !(eventTarget instanceof HTMLElement)) return

    const rotateStep = Math.PI / 18
    const zoomStep = 1.16

    function zoom(factor: number) {
      if (!orbit) return
      const nextDistance = Math.min(orbit.maxDistance, Math.max(orbit.minDistance, orbit.getDistance() * factor))
      camera.position.sub(orbit.target).setLength(nextDistance).add(orbit.target)
      orbit.update()
    }

    function onKeyDown(event: KeyboardEvent) {
      if (!orbit || event.altKey || event.ctrlKey || event.metaKey) return
      switch (event.key.toLowerCase()) {
        case 'a': orbit.setAzimuthalAngle(orbit.getAzimuthalAngle() - rotateStep); break
        case 'd': orbit.setAzimuthalAngle(orbit.getAzimuthalAngle() + rotateStep); break
        case 'w': orbit.setPolarAngle(orbit.getPolarAngle() - rotateStep); break
        case 's': orbit.setPolarAngle(orbit.getPolarAngle() + rotateStep); break
        case '+':
        case '=': zoom(1 / zoomStep); break
        case '-': zoom(zoomStep); break
        default: return
      }
      event.preventDefault()
    }

    orbit.listenToKeyEvents(eventTarget)
    eventTarget.addEventListener('keydown', onKeyDown)
    return () => {
      orbit.stopListenToKeyEvents()
      eventTarget.removeEventListener('keydown', onKeyDown)
    }
  }, [camera, eventTarget])

  return (
    <OrbitControls
      ref={controls}
      dampingFactor={0.1}
      enableDamping={!reduceMotion}
      makeDefault
      maxDistance={Math.max(320, distance * 2)}
      minDistance={Math.min(0.25, distance)}
      zoomSpeed={0.85}
    />
  )
}
