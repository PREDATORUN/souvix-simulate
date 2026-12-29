import {landscape} from './landscape'
import { emptyPlan, experimentPlan, plannedNode, type PlannedNode, type ScenePlan } from './planning'
import { modelFor } from './science'
import type { Project } from './project'
import type { V } from './types'
import { sampleSurface } from './formula'
import type { Geometry } from './composition'

const paints = ['#547bde', '#e78340', '#26a596', '#a46bd8', '#e6b73e', '#e66584']
export const colors: Record<string, string> = {
  red: '#de4f59', blue: '#3c79e3', green: '#30a773', yellow: '#f2c34d', orange: '#ea8240',
  purple: '#9068db', pink: '#e673a0', white: '#eef3fd', black: '#303748', silver: '#aebdce',
  golden: '#d4a63f', gold: '#d4a63f', stone: '#8b9199', copper: '#b86b42', grey: '#8793a3', gray: '#8793a3',
}
const counts: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 }
const uid = () => 'n-' + crypto.randomUUID()
const group = (name: string, position: V = [0, 0, 0]) => plannedNode(uid(), name, { kind: 'group' }, position, [1, 1, 1], '#8696ab')
const primitive = (name: string, shape: Extract<Geometry, {kind:'primitive'}>['shape'], pos: V, size: V, color: string, parentId?: string) =>
  plannedNode(uid(), name, { kind: 'primitive', shape }, pos, size, color, parentId)
const lathe = (name: string, radius: number, inside: number, length: number, color: string, parentId: string, y: number, sweep = 360) =>
  ({ ...plannedNode(uid(), name, { kind: 'lathe', sweep, profile: [[inside,-length/2],[radius,-length/2],[radius,length/2],[inside,length/2],[inside,-length/2]] }, [0,y,0], [1,1,1], color, parentId), material: 'metal' as const })

function cameraAndPresentation(text: string, plan: ScenePlan, current?: Project) {
  const duration = text.match(/\b(\d+(?:\.\d+)?)\s*[- ]?\s*(?:seconds?|sec\b|s\b)/)
  if (duration) plan.duration = Number(duration[1])
  if (/\b2d\b|two.dimensional/.test(text)) plan.view = '2D'
  if (/\b3d\b|three.dimensional/.test(text)) plan.view = '3D'
  for (const style of ['Pastel', 'Laboratory', 'Cinematic', 'Blueprint', 'Monochrome'] as const)
    if (text.includes(style.toLowerCase())) plan.style = style
  for (const [key, pattern] of [
    ['labels', /labels?/], ['vectors', /force vectors?|forces?|vectors?/], ['graph', /graphs?|compare|plots?/],
    ['equations', /equations?/], ['axes', /axes/], ['grid', /grid/], ['trails', /trajector|trails?/],
  ] as const) {
    const i = text.search(pattern)
    if (i >= 0) plan.overlays.push({ key, visible: !/(hide|remove|without|no) (the )?$/.test(text.slice(0, i)) })
  }
  if (/explod|disassembl|internal components|cross.section.*assembly/.test(text)) plan.animation = /reassembl|assembl.*step/.test(text) ? 'explode-reassemble' : 'explode'
  else if (/assembl.*step|reassembl/.test(text)) plan.animation = 'assemble'
  else if (/camera.*(?:orbit|mov|rotat)|(?:moving|orbiting) camera|camera transition/.test(text)) plan.animation = 'orbit'
  else if (/rotat|spin/.test(text) && (current?.objects.length || plan.nodes.length)) {
    plan.animation = 'rotate'
    const roots = plan.nodes.length ? plan.nodes : current!.objects
    plan.targets = roots.filter((o) => !o.parentId).map((o) => o.id)
  }
}

function measurements(text: string, expression: RegExp): number[] {
  return [...text.matchAll(expression)].map((m) => Number(m[1]))
}
function comparison(text: string, plan: ScenePlan, current?: Project) {
  const pendulum = /pendulums?/.test(text)
  const projectile = /projectiles?|trajectories/.test(text)
  const wave = /waves?/.test(text) && /interference|superposition/.test(text) && !/light|slit/.test(text)
  const compare = /\b(?:two|three|four|multiple|compare|comparison|different|another)\b/.test(text)
  const namedOrbit = /\bearth\b/.test(text) && /\bmoon\b/.test(text) && /orbit/.test(text)
  if (namedOrbit && !current?.composition?.experiments.length) {
    const e = experimentPlan(uid(), 'orbit', 'Earth–Moon', { M: 5.972e24, mass: 7.342e22, axis: 384400000, eccentricity: 0.0549 }, [0,0,0], paints[0])
    e.rate = 2360591 / 12
    e.names = { primary: 'Earth', satellite: 'Moon' }
    plan.experiments.push(e)
    plan.title = 'Earth and Moon · orbital motion'
    plan.duration = 12
    plan.animation = 'orbit'
    plan.overlays.push({key:'trails',visible:true}, {key:'labels',visible:true}, {key:'vectors',visible:false})
    plan.notes.push('Isolated Newtonian two-body approximation. Body sizes and orbital distance are schematic; one playback second represents about 2.28 days.')
    return true
  }
  if (!((pendulum || projectile) && compare || wave)) return false
  if (pendulum && /spring|projectile|circuit|wave|lens|orbit/.test(text) || projectile && /pendulum|spring|circuit|wave|lens|orbit/.test(text)) return false
  if (/double pendulum|drag|air resistance|damped|three.body/.test(text)) return false
  const model = pendulum ? 'pendulum' : wave ? 'wave' : 'projectile'
  const key = pendulum ? 'length' : wave ? 'frequency' : 'angle'
  const units = pendulum ? /([+-]?\d+(?:\.\d+)?)\s*(cm|mm|m|meters?|metres?)\b/g : wave ? /([+-]?\d+(?:\.\d+)?)\s*hz\b/g : /([+-]?\d+(?:\.\d+)?)\s*(?:°|degrees?|deg\b)/g
  let values = [...text.matchAll(units)].map((m) => Number(m[1]) * (pendulum && m[2] === 'cm' ? 0.01 : pendulum && m[2] === 'mm' ? 0.001 : 1))
  if (values.length < 2) {
    const pair = text.match(pendulum ? /lengths?(?: of| at| are)?\s*(\d+(?:\.\d+)?)\s*(?:,|and)\s*(\d+(?:\.\d+)?)\s*m/ : wave ? /frequenc(?:ies|y)(?: of| at)?\s*(\d+(?:\.\d+)?)\s*(?:,|and)\s*(\d+(?:\.\d+)?)\s*hz/ : /angles?(?: of| at)?\s*(\d+(?:\.\d+)?)\s*(?:,|and)\s*(\d+(?:\.\d+)?)\s*(?:°|deg)/)
    if (pair) values = [Number(pair[1]), Number(pair[2])]
  }
  const previous = current?.composition?.experiments.filter((e) => e.scene.model === model) ?? []
  if (/another|add/.test(text) && (previous.length || current?.scene?.model === model)) {
    const reference = previous[0]?.scene ?? current!.scene!
    const factor = /twice|double/.test(text) ? 2 : /half/.test(text) ? 0.5 : 1
    values = [values[0] ?? reference.parameters[key] * factor]
    const offset: V = [previous.length ? Math.max(...previous.map(e=>e.offset[0])) + 4.5 : 4.5, 0, 0]
    if (!previous.length && current?.scene) plan.promotePrimary = true
    plan.experiments.push(experimentPlan(uid(), model, values[0] + (pendulum ? ' m' : wave ? ' Hz' : '°'), { ...reference.parameters, [key]: values[0] }, offset, paints[(previous.length + 1) % paints.length]))
    plan.notes.push('Independent runs share the playback clock. Each solver uses its own parameters.')
    plan.overlays.push({key:'graph',visible:true})
    return true
  }
  if (current) return false
  if (!values.length) values = pendulum ? [1,2] : wave ? [1,1.5] : [30,45,60]
  else if (values.length === 1) values.push(pendulum ? values[0] * 2 : wave ? values[0] * 1.5 : 60)
  if (values.length > 8) throw Error('Compare at most eight experiments.')
  if (wave && values.length !== 2) throw Error('Wave superposition uses exactly two component waves.')
  const speed = measurements(text, /([\d.]+)\s*m\/s\b/g)[0]
  const g = measurements(text, /\bg\s*=\s*([\d.]+)/g)[0]
  values.forEach((value, i) => {
    const parameters: Record<string, number> = { [key]: value }
    if (speed !== undefined && projectile) parameters.speed = speed
    if (speed !== undefined && wave) parameters.speed = speed
    if (g !== undefined && !wave) parameters.g = g
    if (wave) parameters.kind = 0
    const offset: V = wave ? [0, 2.5 - i * 2.5, 0] : pendulum ? [(i - (values.length - 1) / 2) * 4, 0, 0] : [0, (i - (values.length - 1) / 2) * 4.2, 0]
    plan.experiments.push(experimentPlan(uid(), model, value + (pendulum ? ' m' : wave ? ' Hz' : '°'), parameters, offset, paints[i % paints.length], projectile ? 0.85 : 1))
  })
  plan.title = pendulum ? 'Pendulum period comparison' : wave ? 'Wave interference' : 'Projectile range comparison'
  plan.duration = modelFor(model).duration
  plan.coupling = wave ? 'wave-superposition' : 'independent'
  plan.overlays.push({key:'graph',visible:true}, {key:'vectors',visible:false}, {key:'equations',visible:true})
  plan.notes.push(wave ? 'Linear superposition of two right-moving transverse waves with independently adjustable frequencies and amplitudes, in one shared medium.' : 'Independent experiments share playback time. Visual dimensions are schematic; measurements use SI units.')
  return true
}

function motor(plan: ScenePlan, text: string) {
  const root = group('Motor assembly')
  const parts: PlannedNode[] = [root,
    lathe('Rear end cap', 1.45, 0.28, 0.25, '#819ab7', root.id, -1.58),
    lathe('Stator housing', 1.45, 1.23, 1.65, '#467eb2', root.id, 0, 270),
    lathe('Stator core', 1.2, 0.88, 1.46, '#8794a5', root.id, 0, 270),
    { ...primitive('Rotor', 'cylinder', [0,0,0], [1.55,1.5,1.55], '#8d9aab', root.id), material: 'metal' },
    { ...primitive('Shaft', 'cylinder', [0,0.4,0], [.38,3.9,.38], '#c2cddd', root.id), material: 'metal' },
    lathe('Front bearing', .58, .24, .18, '#d4dee8', root.id, 1.12),
    lathe('Front end cap', 1.45, .35, .25, '#819ab7', root.id, 1.55),
  ]
  const windings = group('Copper windings')
  windings.parentId = root.id
  parts.push(windings)
  for (let i = 0; i < 9; i++) {
    const angle = i * Math.PI / 6
    parts.push({ ...primitive('Coil ' + (i + 1), 'torus', [1.03*Math.cos(angle),0,1.03*Math.sin(angle)], [.43,1.5,.43], '#cf7843', windings.id), rotation: [90,0,0], label: false, material: 'metal' })
  }
  plan.nodes.push(...parts)
  plan.title = 'Electric motor · assembly'
  plan.style = 'Cinematic'
  plan.overlays.push({key:'grid',visible:false})
  plan.duration = 10
  plan.targets = parts.filter((o) => o.parentId === root.id).map((o) => o.id)
  plan.notes.push('Conceptual cutaway of an electric motor. Components and motion are illustrative; electromagnetic behavior and manufacturing clearances are not computed.')
  if (/explod|assembl|internal/.test(text)) plan.animation = 'explode-reassemble'
}

function molecule(plan: ScenePlan, text: string) {
  const root = group('Molecular structure')
  const atoms: { name: string; pos: V; color: string; size: number }[] = []
  const atom = (name: string, pos: V, color: string, size: number) => atoms.push({name,pos,color,size})
  let bonds: [number,number][] = []
  if (/water|h2o/.test(text)) {
    atom('O', [0,0,0], '#e75255', .9)
    for (const sign of [-1,1]) atom('H', [sign*.85,-.65,0], '#e8edf8', .55)
    bonds = [[0,1],[0,2]]
  } else if (/carbon dioxide|co2/.test(text)) {
    atom('C',[0,0,0],'#526171',.78)
    atom('O',[-1.3,0,0],'#e75255',.9)
    atom('O',[1.3,0,0],'#e75255',.9)
    bonds = [[0,1],[0,2]]
  } else if (/methane|ch4/.test(text)) {
    atom('C',[0,0,0],'#526171',.8)
    for (const p of [[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]] as V[]) atom('H',p.map(n=>n*.65) as V,'#eef1fa',.55)
    bonds = [[0,1],[0,2],[0,3],[0,4]]
  } else {
    const n = Number(text.match(/(\d+)\s+atoms/)?.[1] ?? 6)
    if (n < 2 || n > 24) throw Error('Choose between two and 24 atoms.')
    for (let i=0;i<n;i++) {
      const a = i * Math.PI * 2 / n
      atom('Atom ' + (i+1),[Math.cos(a)*1.6, Math.sin(a)*1.6, i%2*.3],paints[i%paints.length],.65)
      bonds.push([i,(i+1)%n])
    }
    plan.notes.push('Generic ball-and-stick network with illustrative connectivity. Specify water, carbon dioxide or methane for a named molecular topology.')
  }
  plan.nodes.push(root,...atoms.map((a)=>primitive(a.name,'sphere',a.pos,[a.size,a.size,a.size],a.color,root.id)),
    ...bonds.map(([a,b],i)=>({...plannedNode(uid(),'Bond '+(i+1),{kind:'tube',points:[atoms[a].pos,atoms[b].pos],radius:.09},[0,0,0],[1,1,1],'#a8b9ca',root.id),label:false})))
  plan.title = 'Molecular illustration'
  plan.targets = [root.id]
  plan.animation = 'rotate'
  plan.notes.push('Ball-and-stick illustration. Bond lengths, atom sizes and forces are schematic.')
}

const aliases: Record<string, Extract<Geometry,{kind:'primitive'}>['shape']> = {
  cube:'box', box:'box', block:'box', platform:'box', pedestal:'box', slab:'box', plate:'box', panel:'box', beam:'box', base:'box', wall:'box', pillar:'cylinder', column:'cylinder', rod:'cylinder', cylinder:'cylinder', disc:'cylinder', disk:'cylinder',
  sphere:'sphere', ball:'sphere', globe:'sphere', orb:'sphere', ring:'torus', torus:'torus', hoop:'torus', cone:'cone', pyramid:'pyramid', crystal:'octahedron', diamond:'octahedron', dodecahedron:'dodecahedron', octahedron:'octahedron',
}
type Part = { noun: string; count: number; paint: string; material: PlannedNode['material']; relation: string; size: number; name: string }
function partsFrom(text: string): Part[] {
  const re = new RegExp('\\b(' + Object.keys(aliases).join('|') + ')(?:es|s)?\\b', 'g')
  const matches = [...text.matchAll(re)]
  return matches.map((m, i) => {
    const previous = i ? matches[i-1].index! + matches[i-1][0].length : 0
    const start = text.slice(previous, m.index)
    const modifiers = start.split(/\b(?:and|with|around|above|below|beneath|beside|behind|under|on top of|on|left of|right of|inside|in front of)\b|[,;]/).at(-1) ?? ''
    const quantity = modifiers.match(/\b(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\b/)?.[1] ?? '1'
    const count = counts[quantity] ?? Number(quantity)
    if (count < 1 || count > 32) throw Error('Use between 1 and 32 copies of a component.')
    const paint = Object.keys(colors).find((c) => new RegExp('\\b'+c+'\\b').test(modifiers))
    const material = /glass|transparent/.test(modifiers) ? 'glass' : /metal|gold|silver|copper|steel/.test(modifiers) ? 'metal' : 'matte'
    const relation = start.match(/\b(around|above|below|beneath|beside|behind|under|on top of|on|left of|right of|inside|in front of)\b/)?.[1] ?? ''
    const size = /tiny|small/.test(modifiers) ? .6 : /large|big|giant/.test(modifiers) ? 2 : 1
    return {noun:m[1], count, paint:paint ? colors[paint] : paints[i%paints.length], material, relation, size, name:(paint ? paint+' ' : '')+m[1]}
  })
}
function procedural(plan: ScenePlan, text: string) {
  const root = group('Procedural composition')
  const nodes: PlannedNode[] = []
  const radius = 1.4
  if (/\b(?:spiral|helix|helical|arch|curve|sine wave path)\b/.test(text)) {
    const arch = /\barch\b/.test(text)
    const helix = /helix|helical/.test(text)
    const points: V[] = Array.from({length:97},(_,i)=>{
      const t=i/96
      const a=t*(arch?Math.PI:Math.PI*6)
      const r=arch||helix?radius:.3+radius*t
      return arch?[r*Math.cos(a),r*Math.sin(a),0]:helix?[r*Math.cos(a),t*3-1.5,r*Math.sin(a)]:[r*Math.cos(a),r*Math.sin(a),0]
    })
    nodes.push(plannedNode(uid(),arch?'Arch':helix?'Helix':'Spiral',{kind:'tube',points,radius:.085},[0,0,0],[1,1,1],paints[0],root.id))
  }
  if (/\b(?:diagram|flowchart)\b/.test(text)) {
    const labels=[...text.matchAll(/"([^"]{1,80})"/g)].map(m=>m[1])
    if(labels.length>=2 && labels.length<=12){
      labels.forEach((label,i)=>{
        const y=(labels.length-1-i)*1.3-(labels.length-1)*.65
        nodes.push(primitive(label,'box',[0,y,0],[2.6,.8,.12],paints[i%paints.length],root.id))
        if(i)nodes.push({...plannedNode(uid(),'Connection',{kind:'tube',points:[[0,y+.4,0],[0,y+.9,0]],radius:.035},[0,0,0],[1,1,1],'#8194ad',root.id),label:false})
      })
      plan.view='2D'
    }
  }
  if(!nodes.length)return false
  plan.nodes.push(root,...nodes)
  plan.title='Procedural illustration'
  plan.notes.push('Conceptual geometry sampled along bounded curves and explicit connections.')
  return true
}

function construct(plan: ScenePlan, text: string) {
  const parts = partsFrom(text)
  if (!parts.length) return procedural(plan,text)
  const root = group('Composition')
  plan.nodes.push(root)
  let last: PlannedNode[] = []
  for (const p of parts) {
    const relation = p.relation
    const size: V = /platform|pedestal|slab|plate|base/.test(p.noun) ? [2.6,.35,2.6] : /panel|wall/.test(p.noun) ? [2,2,.15] : /beam/.test(p.noun) ? [3,.3,.3] : /pillar|column|rod/.test(p.noun) ? [.4,2.2,.4] : aliases[p.noun] === 'torus' ? [2,2,.45] : [1,1,1]
    const made = Array.from({length:p.count},(_,j)=>{
      const pos: V = [(j-(p.count-1)/2)*1.45, 0, 0]
      const a = j * 2*Math.PI/p.count
      if (/circle|circular|around|radial/.test(text) && p.count>1) { pos[0]=2*Math.cos(a);pos[2]=2*Math.sin(a) }
      else if (/stack|tower/.test(text)) {pos[0]=0;pos[1]=j*1.1}
      else if (/grid/.test(text)) {pos[0]=(j%Math.ceil(Math.sqrt(p.count)))*1.4;pos[2]=Math.floor(j/Math.ceil(Math.sqrt(p.count)))*1.4}
      const o = primitive(p.name+(p.count>1?' '+(j+1):''), aliases[p.noun], pos, size.map(n=>n*p.size) as V, p.paint, root.id)
      o.material = p.material
      if (o.material==='glass') o.opacity=.42
      if (/checkered|checkerboard/.test(text)) o.texture='checker'
      if (/striped/.test(text)) o.texture='stripes'
      if (aliases[p.noun]==='torus' && p.count>1 && /around/.test(text)) o.rotation=[j*45,j*60,0]
      return o
    })
    if (last.length) {
      const prev = last[0]
      if (relation==='around') {
        // The preceding copies surround this central component.
        made.forEach(o=>o.position=[0,0,0])
        last.forEach((o,j)=>{if(o.geometry?.kind==='primitive' && o.geometry.shape==='torus'){o.position=[0,0,0];o.scale=[2.4+j*.5,2.4+j*.5,2.4+j*.5];o.rotation=[j*53,j*61,0]}else{o.position=[2*Math.cos(j*2*Math.PI/last.length),0,2*Math.sin(j*2*Math.PI/last.length)]}})
      } else if (/above|on/.test(relation)) {
        // "A above B" places B below the preceding part.
        made.forEach(o=>{const lowest=Math.min(...plan.nodes.filter(n=>n.geometry.kind!=='group'&&n.geometry.kind!=='text').map(n=>n.position[1]-Math.max(...n.scale)/2));o.position[1]=lowest-o.scale[1]/2-.18})
      } else if (/below|beneath|under/.test(relation)) {
        made.forEach(o=>{o.position[1]=prev.position[1]+(prev.scale[1]+o.scale[1])/2+.18})
      } else if (relation==='inside') {
        made.forEach(o=>{o.position=[...prev.position];o.scale=o.scale.map(n=>n*2.4) as V})
      } else {
        const axis = /behind|in front/.test(relation)?2:0
        const sign = /right of|in front/.test(relation)?-1:1
        made.forEach(o=>{o.position[axis]+=prev.position[axis]+sign*(prev.scale[axis]+o.scale[axis]+1)})
      }
    }
    plan.nodes.push(...made)
    last=made
  }
  const captions = [...text.matchAll(/(?:label|text|caption)(?:ed| saying| reading)?\s*["']([^"']{1,120})["']/g)]
  captions.forEach((m,i)=>plan.nodes.push(plannedNode(uid(),'Label '+(i+1),{kind:'text',text:m[1]},[0,2+i*.45,0],[1,1,1],'#5365a2',root.id)))
  plan.title = text.replace(/^(create|build|make|design|show|visualize|draw)\s+/,'').slice(0,100)
  plan.notes.push('Conceptual geometry assembled from described parts. Unspecified dimensions and placements are illustrative.')
  if (parts.length > 1) plan.overlays.push({key:'labels',visible:true})
  return true
}

export function localPlan(raw: string, current?: Project, selected = ''): ScenePlan | undefined {
  const text = raw.toLowerCase().trim()
  const plan = emptyPlan()
  const formula = raw.match(/\bsurface\b.*?(?:y|f\(x,z\))\s*=\s*([^;]+?)(?=\s+(?:with|and show|showing|cross.sections?)\b|$)/i)
  if (formula) {
    const {points,section}=sampleSurface(formula[1])
    const root=group('Mathematical surface')
    plan.nodes.push(root, {...plannedNode(uid(),'y = '+formula[1].slice(0,70),{kind:'surface',rows:33,columns:33,points},[0,0,0],[1,1,1],'#548fda',root.id),opacity:.8},
      {...plannedNode(uid(),'Cross section z = 0',{kind:'tube',points:section,radius:.026},[0,0,0],[1,1,1],'#e98140',root.id),label:true})
    plan.title='Sampled mathematical surface'
    plan.notes.push('Computed samples on x,z ∈ [−2,2]. The orange curve is the section z = 0. The expression is evaluated by a bounded arithmetic parser.')
    plan.view='3D'
    cameraAndPresentation(text,plan,current)
    return plan
  }
  // Explicit presentation revisions may also be applied to legacy projects.
  if (current) {
    const caption = raw.match(/(?:add|set|change) (?:the )?(?:caption|annotation|label) (?:to |saying )?["']([^"']{1,160})["']/i)
    if (caption) {plan.caption=caption[1];return plan}
    const target = current.objects.find(o=>o.id===selected) ?? current.objects.find(o=>text.includes(o.name.toLowerCase()))
    const paint = Object.keys(colors).find(c=>new RegExp('\\b'+c+'\\b').test(text))
    if(target && paint && /^(paint|color|make)\b/.test(text) && !/style|camera/.test(text)){
      plan.edits.push({id:target.id,color:colors[paint]});return plan
    }
    const e = current.composition?.experiments.find((e)=>e.id===selected || selected.startsWith(e.id+'-')) ?? current.composition?.experiments[0]
    const param = e && modelFor(e.scene.model).parameters.find((p) => text.includes(p.label.toLowerCase()) || text.includes(p.key.toLowerCase()+' to '))
    const value = text.match(/(?:to|=|of)\s*([+-]?\d+(?:\.\d+)?)/)
    if (e && param && value && /^(set|change|make|adjust)/.test(text)) {
      plan.edits.push({id:e.id,parameters:{[param.key]:Number(value[1])}})
      return plan
    }
    if (/^(make|change|set|show|hide|add|turn|animate|rotate|compare|explode|assemble)/.test(text) && /camera|cinematic|blueprint|monochrome|pastel|laboratory|internal components|assembl|explod|\d+\s*-?\s*seconds?|compare.*period|force vectors|equations|rotate.*(?:scene|object|molecule)/.test(text) && !/another|pendulum.*length|projectile.*angle/.test(text)) {
      cameraAndPresentation(text,plan,current)
      if (plan.animation || plan.duration || plan.style || plan.overlays.length) return plan
    }
  }
  if(!current && /pendulum/.test(text) && /different gravit|gravities|earth.*moon|moon.*earth/.test(text)){
    const values=measurements(text, /([\d.]+)\s*m\/s(?:²|2|\^2)/g)
    const lengths=measurements(text,/([\d.]+)\s*m\b(?!\/)/g)
    const fields=values.length>=2?values:[9.81,1.62]
    plan.title='Pendulums under different gravity'
    plan.duration=8
    plan.experiments=fields.map((g,i)=>experimentPlan(uid(),'pendulum',g+' m/s²',{g,length:lengths[0]??1},[(i-(fields.length-1)/2)*4,0,0],paints[i%paints.length]))
    plan.overlays.push({key:'graph',visible:true})
    return plan
  }
  if (comparison(text,plan,current)) {
    cameraAndPresentation(text,plan,current)
    // Explicit requests take precedence, including duration and camera motion.
    return plan
  }
  if (current && !/^(add|create|build|design|make a|show a)/.test(text)) return undefined
  if (landscape(plan,text)) {cameraAndPresentation(text,plan,current);return plan}
  if (/\bmotor\b/.test(text) && /assembl|explod|internal|3d|cutaway/.test(text)) motor(plan,text)
  else if (/molecul|atoms? and bonds?|\bh2o\b|\bco2\b|\bch4\b/.test(text)) molecule(plan,text)
  else {
    // Preserve the existing scientific validation path for physical requests.
    if (/pendulum|projectile|friction|gravity|force|collision|orbit|wave|spring|circuit|lens|surface|function|quantum|fluid|rope|pulley|atwood|kinematics/.test(text)) return undefined
    if (/\b(?:room|bedroom|office|desk|chair|bed|shelf|table|window|door)\b/.test(text)) return undefined
    if (!construct(plan,text)) return undefined
  }
  cameraAndPresentation(text,plan,current)
  if (plan.title && !current) plan.view ??= '3D'
  return plan
}
