import { describe, expect, it } from 'vitest'
import { compilePrompt } from '../src/studio/compiler'
import { frameAt, newProject, sample, validateProject } from '../src/studio/project'
import { applyPlan, emptyPlan, plannedNode } from '../src/studio/planning'
import { buildGeometry, geometryBounds, worldMatrices } from '../src/studio/meshes'
import { generatePrompt } from '../src/studio/planner-provider'
import { makeScene } from '../src/studio/science'

const prompts = [
  'Create two pendulums of different lengths and compare their periods with synchronized graphs.',
  'Visualize Earth and Moon orbital motion with trajectories, labels and a moving camera.',
  'Demonstrate a three-dimensional motor assembly through an exploded view and animated reassembly.',
  'Create an interactive molecular illustration with atoms, bonds, labels and rotation.',
  'Compare projectile trajectories at different angles and display their ranges.',
  'Visualize wave interference with adjustable frequencies.',
  'Create a three-dimensional mathematical surface with cross sections.',
  'Create a sculpture with three golden rings around a blue sphere above a stone pedestal.',
]

describe('Reality Compiler 2.0 benchmarks', () => {
  it.each(prompts)('generates a valid portable scene for %s', (prompt) => {
    const p = compilePrompt(prompt)
    expect(validateProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
    expect(p.scene || p.composition?.experiments.length || p.objects.length).toBeTruthy()
    for (const t of [0,p.duration/2,p.duration]) {
      const frame=frameAt(p,t)
      expect(frame.objects.every(o=>o.position.every(Number.isFinite))).toBe(true)
      expect(frame.metrics.every(m=>m.value===null||Number.isFinite(m.value))).toBe(true)
      const sampled=sample(p,t)
      if(sampled.objects.length) expect(geometryBounds(sampled.objects).isEmpty()).toBe(false)
    }
  })
  it('uses independent nonlinear pendulum periods and a shared clock',()=>{
    const p=compilePrompt(prompts[0])
    expect(p.composition?.experiments.map(e=>e.scene.parameters.length)).toEqual([1,2])
    const periods=frameAt(p,0).metrics.filter(m=>m.key.endsWith('-period')).map(m=>m.value!)
    expect(periods[1]/periods[0]).toBeCloseTo(Math.SQRT2,5)
    expect(frameAt(p,1).objects).not.toEqual(frameAt(p,0).objects)
    const revised=compilePrompt('Add another pendulum with twice the length',p)
    expect(revised.composition?.experiments).toHaveLength(3)
    expect(revised.composition?.experiments.slice(0,2)).toEqual(p.composition?.experiments)
  })
  it('promotes a legacy pendulum into a comparison without losing its parameters',()=>{
    const p=newProject(makeScene('pendulum',{length:1.5}))
    const revised=compilePrompt('Add another pendulum with twice the length',p)
    expect(revised.id).toEqual(p.id)
    expect(revised.scene).toBeNull()
    expect(revised.composition?.experiments.map(e=>e.scene.parameters.length)).toEqual([1.5,3])
  })
  it('uses a named two-body orbit with accelerated time and camera keys',()=>{
    const p=compilePrompt(prompts[1])
    const e=p.composition!.experiments[0]
    expect(e.scene.parameters.mass).toBe(7.342e22)
    expect(frameAt(p,0).objects.map(o=>o.label)).toEqual(['Earth','Moon'])
    expect(frameAt(p,3).objects).not.toEqual(frameAt(p,0).objects)
    expect(sample(p,6).camera.yaw).not.toEqual(sample(p,0).camera.yaw)
  })
  it('builds reusable mesh parts, nested motor groups and reassembly tracks',()=>{
    const p=compilePrompt(prompts[2])
    expect(p.objects.some(o=>o.geometry?.kind==='lathe')).toBe(true)
    expect(p.objects.some(o=>o.parentId && p.objects.find(a=>a.id===o.parentId)?.parentId)).toBe(true)
    expect(sample(p,p.duration*.4).objects).not.toEqual(sample(p,0).objects)
    expect(sample(p,p.duration).objects).toEqual(sample(p,0).objects)
    for(const o of p.objects) if(o.geometry?.kind!=='group') {
      const geometry=buildGeometry(o.geometry!)
      expect(geometry?.getAttribute('position').count).toBeGreaterThan(3)
      geometry?.dispose()
    }
  })
  it('creates named molecular topology and rotates the hierarchy',()=>{
    const p=compilePrompt('Create a water molecule with atoms, bonds, labels and rotation')
    expect(p.objects.filter(o=>o.geometry?.kind==='primitive')).toHaveLength(3)
    expect(p.objects.filter(o=>o.geometry?.kind==='tube')).toHaveLength(2)
    const hydrogen=p.objects.find(o=>o.name==='H')!
    expect(worldMatrices(sample(p,1).objects).get(hydrogen.id)).not.toEqual(worldMatrices(sample(p,0).objects).get(hydrogen.id))
  })
  it('displays correct projectile ranges and independently adjustable wave frequencies',()=>{
    const p=compilePrompt('Compare projectiles at 30 degrees and 45 degrees with speed 20 m/s and g = 10')
    const ranges=frameAt(p,0).metrics.filter(m=>m.key.endsWith('-range')).map(m=>m.value!)
    expect(ranges[0]).toBeCloseTo(40*Math.sin(Math.PI/3))
    expect(ranges[1]).toBeCloseTo(40)
    const w=compilePrompt('Visualize wave interference with frequencies 1 Hz and 2 Hz')
    const e=w.composition!.experiments[1]
    const changed=compilePrompt('Set frequency to 3',w,e.id)
    expect(changed.composition!.experiments.map(e=>e.scene.parameters.frequency)).toEqual([1,3])
    expect(frameAt(changed,.1).paths.find(p=>p.id==='sum-wave')).not.toEqual(frameAt(w,.1).paths.find(p=>p.id==='sum-wave'))
  })
  it('composes previously unseen geometry and retains unrelated scene data in revisions',()=>{
    const p=compilePrompt(prompts[7])
    expect(p.objects.filter(o=>o.geometry?.kind==='primitive')).toHaveLength(5)
    const sphere=p.objects.find(o=>o.name.includes('sphere'))!
    const rings=p.objects.filter(o=>o.name.includes('ring'))
    expect(rings.every(o=>o.position.every(n=>n===0))).toBe(true)
    expect(p.objects.find(o=>o.name.includes('pedestal'))!.position[1]).toBeLessThan(sphere.position[1])
    const cinematic=compilePrompt('Change the visual style to cinematic',p)
    expect(cinematic.style).toBe('Cinematic')
    expect(cinematic.objects).toEqual(p.objects)
    const orbit=compilePrompt('Make the camera orbit the object',cinematic)
    const long=compilePrompt('Turn this into a 30-second educational animation',orbit)
    expect(long.duration).toBe(30)
    expect(long.keys.at(-1)?.time).toBe(30)
    expect(long.objects).toEqual(p.objects)
  })
  it('supports independent mixed scientific components',()=>{
    const p=compilePrompt('Compare a spring and a pendulum')
    expect(p.composition?.experiments.map(e=>e.scene.model)).toEqual(['spring','pendulum'])
  })
})

describe('declarative planning security',()=>{
  const group=plannedNode('group','Group',{kind:'group'},[0,0,0],[1,1,1],'#aabbcc')
  const sphere=plannedNode('sphere','Sphere',{kind:'primitive',shape:'sphere'},[0,0,0],[1,1,1],'#aa5577','group')
  it('rejects unknown fields and unsafe relationships',()=>{
    expect(()=>applyPlan({...emptyPlan(),code:'alert(1)'})).toThrow()
    expect(()=>applyPlan({...emptyPlan(),nodes:[{...group,parentId:'sphere'},sphere]})).toThrow(/hierarchy/)
    expect(()=>applyPlan({...emptyPlan(),nodes:[sphere]})).toThrow(/hierarchy/)
    expect(()=>applyPlan({...emptyPlan(),nodes:Array(161).fill(sphere)})).toThrow()
    expect(()=>applyPlan({...emptyPlan(),nodes:[{...sphere,parentId:undefined,geometry:{kind:'surface',rows:10,columns:10,points:[[0,0,0],[1,0,0],[0,1,0],[1,1,0]]}}]})).toThrow(/dimensions/)
  })
  it('validates the provider contract and preserves scene state on rejection',async()=>{
    const p=applyPlan({...emptyPlan(),nodes:[group,sphere]})
    const before=structuredClone(p)
    const next=await generatePrompt('Design a mysterious device',p,'',{plan:async()=>({...emptyPlan(),nodes:[plannedNode('cone','Cone',{kind:'primitive',shape:'cone'},[2,0,0],[1,2,1],'#124567')]})})
    expect(next.composition?.source).toBe('model')
    expect(next.objects.slice(0,2)).toEqual(p.objects)
    await expect(generatePrompt('Design a mysterious device',p,'',{plan:async()=>({code:'alert(1)'})})).rejects.toThrow()
    expect(p).toEqual(before)
  })
  it('rejects a claimed wave coupling with unrelated models',()=>{
    const p=compilePrompt('Compare a spring and a pendulum')
    expect(()=>validateProject({...p,composition:{...p.composition,coupling:'wave-superposition'}})).toThrow(/Superposition/)
  })
})

import { parseFormula } from '../src/studio/formula'

describe('Procedural geometry and expression bounds',()=>{
  it('interprets a new sampled function without executing code',()=>{
    expect(parseFormula('-x^2 + sin(pi / 2)')(2,0)).toBeCloseTo(-3)
    expect(parseFormula('2^2^3 / 16')(0,0)).toBeCloseTo(16)
  })
  it('constructs a mesh and matching cross section for an arbitrary bounded formula',()=>{
    const p=compilePrompt('Create a 3D surface y = sin(x)*cos(z) with cross sections')
    const g=p.objects.find(o=>o.geometry?.kind==='surface')?.geometry
    expect(g?.kind).toBe('surface')
    if(g?.kind==='surface')expect(g.points[0][1]).toBeCloseTo(Math.sin(-2)*Math.cos(-2))
    expect(p.objects.some(o=>o.geometry?.kind==='tube')).toBe(true)
    expect(()=>parseFormula('alert(1)')).toThrow()
    expect(()=>parseFormula('1 / (x - x)')(0,0)).toThrow(/undefined/)
    expect(()=>parseFormula('2^3^2')(0,0)).toThrow(/range/)
  })
  it('retains nested geometry and procedural textures in a portable scene',()=>{
    const p=compilePrompt('Build a striped pyramid beside a blue sphere')
    expect(p.objects.some(o=>o.geometry?.kind==='primitive'&&o.geometry.shape==='pyramid')).toBe(true)
    expect(p.objects.some(o=>o.texture==='stripes')).toBe(true)
    expect(validateProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
  })
})
