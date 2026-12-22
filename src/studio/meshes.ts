import * as THREE from 'three'
import type { ManualObject, Project } from './project'
import type { Geometry } from './composition'
import type { View } from './projection'
import type { V } from './types'
import type { Label } from './overlays'

const degree = Math.PI / 180
const vec = (v: V) => new THREE.Vector3(...v)

export function buildGeometry(g: Geometry): THREE.BufferGeometry | undefined {
  switch (g.kind) {
    case 'group': case 'text': return
    case 'primitive':
      switch (g.shape) {
        case 'box': return new THREE.BoxGeometry(1,1,1)
        case 'sphere': return new THREE.SphereGeometry(.5,32,20)
        case 'cylinder': return new THREE.CylinderGeometry(.5,.5,1,32)
        case 'cone': return new THREE.ConeGeometry(.5,1,32)
        case 'pyramid': return new THREE.ConeGeometry(Math.SQRT1_2,1,4).rotateY(Math.PI/4)
        case 'torus': return new THREE.TorusGeometry(.39,.11,12,48)
        case 'dodecahedron': return new THREE.DodecahedronGeometry(.5)
        case 'octahedron': return new THREE.OctahedronGeometry(.5)
      }
      break
    case 'lathe':
      return new THREE.LatheGeometry(g.profile.map(([r,y])=>new THREE.Vector2(r,y)),32,0,(g.sweep??360)*degree)
    case 'tube':
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(g.points.map(vec),false,'centripetal'), Math.min(128,Math.max(8,g.points.length*3)),g.radius,8,false)
    case 'surface': {
      const mesh = new THREE.BufferGeometry()
      mesh.setAttribute('position',new THREE.Float32BufferAttribute(g.points.flat(),3))
      const indices: number[] = []
      for(let y=0;y<g.rows-1;y++) for(let x=0;x<g.columns-1;x++) {
        const i=y*g.columns+x
        indices.push(i,i+g.columns,i+1,i+1,i+g.columns,i+g.columns+1)
      }
      mesh.setIndex(indices)
      mesh.computeVertexNormals()
      return mesh
    }
  }
}

function geometryOf(o: ManualObject): Geometry {
  return o.geometry ?? {kind:'primitive',shape:o.shape==='ring'?'torus':o.shape}
}

export function worldMatrices(objects: ManualObject[]) {
  const byId = new Map(objects.map(o=>[o.id,o]))
  const matrices = new Map<string,THREE.Matrix4>()
  function world(o: ManualObject): THREE.Matrix4 {
    const cached = matrices.get(o.id)
    if(cached) return cached
    const matrix = new THREE.Matrix4().compose(vec(o.position),new THREE.Quaternion().setFromEuler(new THREE.Euler(...o.rotation.map(n=>n*degree) as V)),vec(o.scale))
    if(o.parentId) matrix.premultiply(world(byId.get(o.parentId)!))
    matrices.set(o.id,matrix)
    return matrix
  }
  objects.forEach(world)
  return matrices
}

function localBounds(g: Geometry) {
  const box = new THREE.Box3()
  if(g.kind==='tube') {
    box.setFromPoints(g.points.map(vec)).expandByScalar(g.radius)
  } else if(g.kind==='surface') box.setFromPoints(g.points.map(vec))
  else if(g.kind==='lathe') {
    const r=Math.max(...g.profile.map(p=>p[0]))
    box.set(new THREE.Vector3(-r,Math.min(...g.profile.map(p=>p[1])),-r),new THREE.Vector3(r,Math.max(...g.profile.map(p=>p[1])),r))
  } else if(g.kind==='group'||g.kind==='text') box.set(new THREE.Vector3(),new THREE.Vector3())
  else box.set(new THREE.Vector3(-.5,-.5,-.5),new THREE.Vector3(.5,.5,.5))
  return box
}
export function geometryBounds(objects: ManualObject[]) {
  const matrices=worldMatrices(objects)
  const bounds=new THREE.Box3()
  for(const o of objects) bounds.union(localBounds(geometryOf(o)).applyMatrix4(matrices.get(o.id)!))
  return bounds
}

// The same Three.js meshes feed the viewport, presentation and encoder. The
// renderer composites into the existing Canvas2D surface so overlays and the
// mandatory encoder watermark retain their original behavior.
export function meshRenderer() {
  let gpu: THREE.WebGLRenderer | undefined
  let tried=false
  const geometries=new Map<string,THREE.BufferGeometry>()
  const textures = new Map<string,THREE.DataTexture>()
  function texture(kind: NonNullable<ManualObject['texture']>) {
    let map=textures.get(kind)
    if(!map){
      const pixels=new Uint8Array(16*16*4)
      for(let y=0;y<16;y++)for(let x=0;x<16;x++){
        const light=kind==='checker'?(Math.floor(x/4)+Math.floor(y/4))%2===0:Math.floor(x/3)%2===0
        const i=(x+y*16)*4
        pixels.set(light?[255,255,255,255]:[118,128,150,255],i)
      }
      map=new THREE.DataTexture(pixels,16,16);map.colorSpace=THREE.SRGBColorSpace;map.needsUpdate=true
      map.magFilter=THREE.NearestFilter;textures.set(kind,map)
    }
    return map
  }
  const scene=new THREE.Scene()
  const root=new THREE.Group()
  const ambient=new THREE.HemisphereLight('#e8f2ff','#6e7890',2)
  const key=new THREE.DirectionalLight('#fff4dc',3)
  key.position.set(-4,7,5)
  const rim=new THREE.DirectionalLight('#a7cfff',1.5)
  rim.position.set(5,2,-6)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShadowMaterial({opacity:.19}))
  floor.rotation.x=-Math.PI/2
  floor.receiveShadow=true
  floor.visible=false
  key.castShadow=true
  key.shadow.mapSize.set(1024,1024)
  key.shadow.bias=-.001
  scene.add(root,ambient,key,rim,floor)
  let camera: THREE.Camera | undefined
  const ray=new THREE.Raycaster()
  const get = (g: Geometry) => {
    const code=JSON.stringify(g)
    let geometry=geometries.get(code)
    if(!geometry) {
      geometry=buildGeometry(g)
      if(geometry) geometries.set(code,geometry)
    }
    return geometry
  }
  function clear() {
    for(const object of root.children) if(object instanceof THREE.Mesh) (object.material as THREE.Material).dispose()
    root.clear()
  }
  function draw(ctx: CanvasRenderingContext2D,p:Project,view:View,width:number,height:number,factor:number,selected:string,labels:Label[]) {
    clear()
    const matrices=worldMatrices(p.objects)
    const used=new Set<string>()
    for(const o of p.objects){
      const g=geometryOf(o), matrix=matrices.get(o.id)!
      const centre=new THREE.Vector3().setFromMatrixPosition(matrix)
      const q=view.project(centre.toArray())
      if(g.kind==='text'){
        if(view.visible(q)) {
          ctx.fillStyle=o.color
          ctx.font='700 '+Math.max(12, Math.min(36,q.scale*o.scale[0]*.3))+'px Urbanist Variable, sans-serif'
          ctx.textAlign='center'
          ctx.fillText(g.text,q.x,q.y,width*.8)
        }
        continue
      }
      if(g.kind==='group') continue
      const geometry=get(g)
      if(!geometry)continue
      used.add(JSON.stringify(g))
      const tint=new THREE.Color(o.color)
      if(p.style==='Monochrome'){const gray=tint.r*.22+tint.g*.7+tint.b*.08;tint.setRGB(gray,gray,gray)}
      const material=new THREE.MeshStandardMaterial({
        color:tint, map:o.texture?texture(o.texture):null, metalness:o.material==='metal'?.65:0,
        roughness:o.material==='metal'?.27:o.material==='glass'?.15:.65,
        side:THREE.DoubleSide, transparent:(o.opacity??1)<1||o.material==='glass',
        opacity:o.opacity??(o.material==='glass'?.47:1),
        emissive:selected===o.id?'#4b4390':'#000000',emissiveIntensity:.38,
      })
      const mesh=new THREE.Mesh(geometry,material)
      mesh.castShadow=mesh.receiveShadow=o.material!=='glass'
      mesh.matrixAutoUpdate=false
      mesh.matrix.copy(matrix)
      mesh.userData.id=o.id
      root.add(mesh)
      if(o.label!==false && view.visible(q)) labels.push({id:o.id,text:o.name,color:o.color,x:q.x,y:q.y,gap:Math.min(75,Math.max(8,q.scale*o.scale[1]*.35))})
    }
    for(const [code,g] of geometries) if(!used.has(code)){g.dispose();geometries.delete(code)}
    const span=height/view.unit
    camera=view.perspective ? new THREE.PerspectiveCamera(38,width/height,Math.max(.001,view.distance*.005),Math.max(100,view.distance*100)) :
      new THREE.OrthographicCamera(-width/view.unit/2,width/view.unit/2,span/2,-span/2,.001,Math.max(100,view.distance*100))
    camera.position.copy(vec(view.target)).addScaledVector(vec(view.back),view.distance)
    camera.up.copy(vec(view.up))
    camera.lookAt(vec(view.target))
    camera.updateMatrixWorld()
    floor.visible=false
    const bounds=geometryBounds(p.objects)
    if(!bounds.isEmpty() && p.camera.view==='3D'){
      const centre=bounds.getCenter(new THREE.Vector3()), size=bounds.getSize(new THREE.Vector3()), extent=Math.max(3,size.x,size.y,size.z)
      floor.position.set(centre.x,bounds.min.y-.02,centre.z)
      floor.scale.set(extent*2.2,extent*2.2,1)
      floor.visible=true
      key.position.copy(centre).add(new THREE.Vector3(-extent,extent*1.7,extent))
      key.target.position.copy(centre);scene.add(key.target)
      key.shadow.camera.left=key.shadow.camera.bottom=-extent
      key.shadow.camera.right=key.shadow.camera.top=extent
      key.shadow.camera.far=extent*6
      key.shadow.camera.updateProjectionMatrix()
    }
    scene.updateMatrixWorld(true)
    ambient.intensity=1+p.light
    key.intensity=1+p.light*2
    if(!tried){
      tried=true
      const canvas=document.createElement('canvas')
      const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true})
      if(gl) try {gpu=new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true,preserveDrawingBuffer:true});gpu.setClearColor(0,0);gpu.shadowMap.enabled=true;gpu.shadowMap.type=THREE.PCFSoftShadowMap} catch { /* Use CPU projection below. */ }
    }
    if(gpu){
      const w=Math.max(1,Math.round(width*factor)),h=Math.max(1,Math.round(height*factor))
      if(gpu.domElement.width!==w||gpu.domElement.height!==h)gpu.setSize(w,h,false)
      gpu.render(scene,camera)
      ctx.drawImage(gpu.domElement,0,0,width,height)
    } else {
      // Software fallback uses the same actual geometry, world matrices and
      // picking ray. Depth-sort faces for browsers without WebGL2.
      const faces:{points:ReturnType<View['project']>[],depth:number,paint:string,opacity:number}[]=[]
      const light=new THREE.Vector3(-.5,.8,1).normalize()
      for(const child of root.children){
        const mesh=child as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>
        const positions=mesh.geometry.getAttribute('position'), index=mesh.geometry.getIndex()
        const n=index?.count??positions.count
        for(let i=0;i<n;i+=3){
          const world=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(positions,index?index.getX(i+j):i+j).applyMatrix4(mesh.matrixWorld))
          const points=world.map(v=>view.project(v.toArray()))
          if(points.some(q=>!view.visible(q)))continue
          const normal=world[1].clone().sub(world[0]).cross(world[2].clone().sub(world[0])).normalize()
          const shade=.47+.53*Math.abs(normal.dot(light))*Math.min(1.5,p.light+.25)
          const paint='#'+mesh.material.color.clone().multiplyScalar(shade).getHexString()
          faces.push({points,depth:points.reduce((v,q)=>v+q.depth,0)/3,paint,opacity:mesh.material.opacity})
        }
      }
      faces.sort((a,b)=>a.depth-b.depth)
      for(const f of faces){
        ctx.globalAlpha=f.opacity;ctx.fillStyle=ctx.strokeStyle=f.paint;ctx.lineWidth=.4
        ctx.beginPath();f.points.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();ctx.fill();ctx.stroke()
      }
      ctx.globalAlpha=1
    }
  }
  function pick(x:number,y:number){
    if(!camera)return null
    ray.setFromCamera(new THREE.Vector2(x*2-1,1-y*2),camera)
    return ray.intersectObjects(root.children)[0]?.object.userData.id as string|undefined
  }
  return {draw,pick,clear,dispose(){clear();for(const g of geometries.values())g.dispose();geometries.clear();for(const texture of textures.values())texture.dispose();floor.geometry.dispose();floor.material.dispose();gpu?.dispose();gpu?.forceContextLoss()}}
}
