import { Component, useEffect, useState, type ReactNode } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import type { Scene } from '../../core/scene'
import { CameraNavigation } from './CameraNavigation'
import { DragControls } from './DragControls'
import type { SceneTools } from '../workspace/useSceneTools'
import { WorldScene } from './WorldScene'
import './viewport.css'

interface ViewportProps {
  tools: SceneTools
  scene: Scene
  selectedId: string | null
  onSelect: (id: string | null) => void
  cameraResetKey: number
}

function GraphicsUnavailable() {
  return (
    <div className="viewport-message" role="status">
      <strong>3D viewport unavailable</strong>
      <span>Enable WebGL in your browser to view the scene.</span>
    </div>
  )
}

class GraphicsBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <GraphicsUnavailable /> : this.props.children
  }
}

function GraphicsLifecycle({ onContextChange }: { onContextChange: (lost: boolean) => void }) {
  const canvas = useThree((state) => state.gl.domElement)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    const onLoss = (event: Event) => {
      event.preventDefault()
      onContextChange(true)
    }
    const onRestore = () => {
      onContextChange(false)
      invalidate()
    }
    canvas.addEventListener('webglcontextlost', onLoss)
    canvas.addEventListener('webglcontextrestored', onRestore)
    return () => {
      canvas.removeEventListener('webglcontextlost', onLoss)
      canvas.removeEventListener('webglcontextrestored', onRestore)
    }
  }, [canvas, invalidate, onContextChange])

  return null
}

export function Viewport({ tools, scene, selectedId, onSelect, cameraResetKey }: ViewportProps) {
  const [contextLost, setContextLost] = useState(false)

  return (
    <div className="scene-viewport" data-testid="scene-viewport">
      <GraphicsBoundary>
        <Canvas
          aria-label="Interactive 3D scene"
          aria-description="Use W, A, S, and D to orbit, arrow keys to pan, and plus or minus to zoom."
          camera={{ near: 0.05, far: 1600 }}
          dpr={[1, 1.5]}
          fallback={<GraphicsUnavailable />}
          frameloop="demand"
          gl={{ alpha: true, antialias: true }}
          role="region"
          shadows
          style={{ touchAction: 'none' }}
          tabIndex={0}
        >
          <GraphicsLifecycle onContextChange={setContextLost} />
          <CameraNavigation configuration={scene.camera} resetKey={cameraResetKey} />
          <DragControls selectedId={selectedId} tools={tools} onSelect={onSelect} />
          <WorldScene scene={scene} selectedId={selectedId} />
        </Canvas>
      </GraphicsBoundary>
      {contextLost && (
        <div className="viewport-message" role="status">
          <strong>Graphics connection interrupted</strong>
          <span>Waiting for the browser to restore WebGL.</span>
        </div>
      )}
    </div>
  )
}
