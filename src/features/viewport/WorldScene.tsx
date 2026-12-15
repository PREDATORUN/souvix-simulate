import { Edges, Grid, Outlines } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  FrontSide,
  PlaneGeometry,
  SphereGeometry,
  type MeshStandardMaterial,
} from 'three'
import type { GeometryType, Scene, SceneObject } from '../../core/scene'

type SceneGeometries = ReturnType<typeof createGeometries>
type SelectObject = (id: string | null) => void

function createGeometries() {
  return {
    cube: new BoxGeometry(1, 1, 1),
    cylinder: new CylinderGeometry(0.5, 0.5, 1, 48),
    plane: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    sphere: new SphereGeometry(0.5, 48, 24),
  } satisfies Record<GeometryType, unknown>
}

// Preserve standard-material lighting and shadows while fading the editor's reference surface.
const fadeReferenceSurface: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 stageWorldPosition;')
    .replace('#include <worldpos_vertex>', `
      #include <worldpos_vertex>
      stageWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
    `)
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 stageWorldPosition;')
    .replace('#include <alphatest_fragment>', `
      diffuseColor.a *= 1.0 - smoothstep(14.0, 52.0, length(stageWorldPosition.xz));
      #include <alphatest_fragment>
    `)
}

interface SceneNodeProps {
  object: SceneObject
  childrenByParent: Map<string | undefined, SceneObject[]>
  geometries: SceneGeometries
  selectedId: string | null
  onSelect: SelectObject
}

function SceneNode({ object, childrenByParent, geometries, selectedId, onSelect }: SceneNodeProps) {
  const referenceSurface = object.geometry === 'plane' && object.metadata?.referenceSurface === true
  const isSelected = selectedId === object.id
  const { position, rotation, scale } = object.transform

  if (!object.visible) return null

  function selectFromPointer(event: ThreeEvent<MouseEvent>) {
    if (event.delta > 5) return
    event.stopPropagation()
    onSelect(referenceSurface ? null : object.id)
  }

  return (
    <group name={object.name} position={position} rotation={rotation} scale={scale}>
      <mesh
        castShadow={!referenceSurface}
        geometry={geometries[object.geometry]}
        onClick={selectFromPointer}
        receiveShadow
      >
        <meshStandardMaterial
          key={referenceSurface ? 'reference-surface' : 'object'}
          color={object.material.color}
          fog={referenceSurface}
          metalness={object.material.metalness}
          roughness={object.material.roughness}
          opacity={referenceSurface ? 0.94 : 1}
          side={object.geometry === 'plane' && !referenceSurface ? DoubleSide : FrontSide}
          transparent={referenceSurface}
          onBeforeCompile={referenceSurface ? fadeReferenceSurface : undefined}
        />
        {isSelected && (object.geometry === 'plane' ? (
          <Edges color="#e9d9ff" />
        ) : (
          <Outlines color="#e9d9ff" thickness={3} toneMapped={false} />
        ))}
      </mesh>
      {childrenByParent.get(object.id)?.map((child) => (
        <SceneNode
          key={child.id}
          object={child}
          childrenByParent={childrenByParent}
          geometries={geometries}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </group>
  )
}

interface WorldSceneProps {
  scene: Scene
  selectedId: string | null
  onSelect: SelectObject
}

export function WorldScene({ scene, selectedId, onSelect }: WorldSceneProps) {
  const geometries = useMemo(createGeometries, [])
  useEffect(() => () => {
    Object.values(geometries).forEach((geometry) => geometry.dispose())
  }, [geometries])

  const childrenByParent = useMemo(() => {
    const relationships = new Map<string | undefined, SceneObject[]>()
    for (const object of scene.objects) {
      const siblings = relationships.get(object.parentId)
      if (siblings) siblings.push(object)
      else relationships.set(object.parentId, [object])
    }
    return relationships
  }, [scene.objects])

  const { background, ambientIntensity, directionalIntensity, directionalPosition } = scene.environment

  return (
    <>
      <fog attach="fog" args={[background, 22, 95]} />
      <hemisphereLight args={['#f0edff', '#514864', ambientIntensity]} />
      <directionalLight
        position={directionalPosition}
        color="#fff2ed"
        intensity={directionalIntensity}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={0.1}
        shadow-camera-far={50}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-normalBias={0.024}
        shadow-bias={-0.00015}
      />
      <Grid
        args={[100, 100]}
        position={[0, 0.008, 0]}
        renderOrder={2}
        cellColor="#65507f"
        cellSize={1}
        cellThickness={0.55}
        sectionColor="#9b75b0"
        sectionSize={5}
        sectionThickness={0.85}
        fadeDistance={28}
        fadeStrength={1.6}
      />
      {childrenByParent.get(undefined)?.map((object) => (
        <SceneNode
          key={object.id}
          object={object}
          childrenByParent={childrenByParent}
          geometries={geometries}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </>
  )
}
