import { localPlan } from './local-planner'
import { applyPlan, emptyPlan, experimentPlan } from './planning'
import { evaluate, makeScene, modelFor, validateScientific } from './science'
import { newProject, validateProject, type Project, type ManualObject } from './project'
import type { Parameter, ScienceScene } from './types'

export class Clarify extends Error {
  constructor(
    message: string,
    public choices: string[] = [],
  ) {
    super(message)
  }
}
const extended: [RegExp, string][] = [
  [
    /interacting planets|three[- ]body|(?:planet|solar).*?(?:interact|gravit|mutual)|mutual gravitation/,
    'gravity-system',
  ],
  [/suspension bridge|suspended bridge/, 'bridge'],
  [/\bgears?\b|geartrain/, 'gears'],
  [/pipe flow|poiseuille|pipe.*(?:flow|fluid|water)|(?:flow|fluid|water).*pipe/, 'pipe'],
  [/cooling|heat exchange/, 'cooling'],
  [/first.order reaction|chemical reaction|reaction kinetics/, 'reaction'],
  [/stacked blocks|friction between .*blocks/, 'stack'],
  [/rigid (?:body|dis[ck])|disk collisions|bouncing dis[ck]s/, 'disks'],
]
const models: [RegExp, string][] = [
  [/atwood|pulley|hanging masses/, 'atwood'],
  [/colli(?:de|sion)|inelastic|elastic impact/, 'collision'],
  [
    /(?:two|2)[- ](?:(?:frictionless|touching|smooth|rough|contacting) )?blocks?|block\b.*\bblock\b|blocks? (?:in contact|touching)|contact force|newton['’]?s third law|2 blocks/,
    'two-blocks',
  ],
  [/incline|ramp|\bfriction\b|block on|horizontal (?:surface|plane)/, 'incline'],
  [
    /projectile|parabolic (?:arc|trajectory|motion)|launch|throw[n]? (?:a )?ball|ball (?:launched|thrown|fired)|horizontal launch|cannonball/,
    'projectile',
  ],
  [/free[- ]?fall|falling |drop (?:a |an )?/, 'free-fall'],
  [/pendulum|swinging bob/, 'pendulum'],
  [/spring|harmonic motion|\bshm\b/, 'spring'],
  [/solar system|planetary|planets/, 'planets'],
  [/orbit|satellite|kepler|two[- ]body|gravitational field/, 'orbit'],
  [/circular|centripetal/, 'circular'],
  [/rotat(?:ion|ing disk)|torque|spinning (?:disk|disc)/, 'rotation'],
  [
    /newton['’]?s (?:first|second) law|linear motion|uniform motion|constant acceleration|1d motion|one[- ]dimensional/,
    'motion',
  ],
  [/double[- ]slit|light interference|young.s/, 'interference'],
  [/lens|focal length/, 'lens'],
  [/refra(?:ction|ctive)|reflection|snell/, 'snell'],
  [/wave|superposition|interference|longitudinal/, 'wave'],
  [/electric field|charges?|coulomb/, 'charges'],
  [/circuit|resist(?:or|ance)|ohm/, 'circuit'],
  [/magnet|current loop/, 'magnet'],
  [/helix|helical|parametric/, 'helix'],
  [/mathematical surface|3d surface|^surface|saddle|paraboloid|ripple/, 'surface'],
  [/polygon|prism|hexagon|pentagon|triangle|geometry/, 'geometry'],
  [
    /function|tangent line|plot (?:y\s*=\s*|x\b)|sin\s*\(?x|cos\s*\(?x|x(?:\^?[23]|²|³)|derivative|integral|calculus/,
    'function',
  ],
  [
    /vector addition|^vectors?$|coordinate (?:system|axes)|\b(?:two|2) vectors?\b|\bvectors? [ab]\b/,
    'vectors',
  ],
]
const aliases: Record<string, string[]> = {
  pressure: ['pressure'],
  mu: ['coefficient of friction'],
  count: ['number of gears'],
  load: ['load'],
  initial: ['temperature', 'concentration'],
  ambient: ['ambient'],
  viscosity: ['viscosity'],
  density: ['density'],
  v0: ['initial velocity', 'speed', 'velocity'],
  vA: ['velocity a', 'speed a'],
  vB: ['velocity b', 'speed b'],
  g: ['gravity', 'gravitational acceleration'],
  massA: ['block a', 'body a', 'first mass', 'mass a', 'm1'],
  massB: ['block b', 'body b', 'second mass', 'mass b', 'm2'],
  mass: ['weight', 'bob mass', 'secondary mass'],
  M: ['primary mass', 'central mass'],
  angle: ['launch angle', 'release angle', 'amplitude', 'angle'],
  speed: ['velocity', 'launch speed'],
  a: ['acceleration'],
  x0: ['initial position'],
  incline: ['angle', 'slope'],
  height: ['altitude', 'initial height'],
  k: ['spring constant', 'stiffness'],
  muS: ['static friction', 'mu_s', 'μs'],
  muK: ['kinetic friction', 'mu_k', 'μk'],
  axis: ['semi-major axis', 'orbit radius', 'radius'],
  r1: ['first resistor', 'resistance', 'resistor a'],
  r2: ['second resistor'],
  focal: ['focal length'],
  objectDistance: ['object distance'],
  q1: ['first charge', 'charge a'],
  q2: ['second charge', 'charge b'],
  n1: ['index 1'],
  n2: ['index 2'],
  aperture: ['slit separation', 'slit spacing'],
  separation: ['distance'],
  omega0: ['angular speed', 'angular velocity'],
  restitution: ['coefficient of restitution'],
}
const units: Record<string, [string, number]> = {
  km: ['m', 1000],
  m: ['m', 1],
  cm: ['m', 0.01],
  mm: ['m', 0.001],
  nm: ['m', 1e-9],
  au: ['m', 149597870700],
  kg: ['kg', 1],
  g: ['kg', 0.001],
  'km/h': ['m/s', 1 / 3.6],
  'm/s': ['m/s', 1],
  'cm/s': ['m/s', 0.01],
  'm/s²': ['m/s²', 1],
  'm/s^2': ['m/s²', 1],
  'm/s2': ['m/s²', 1],
  '°': ['°', 1],
  rad: ['°', 180 / Math.PI],
  hz: ['hz', 1],
  khz: ['hz', 1000],
  n: ['n', 1],
  'n/m': ['n/m', 1],
  v: ['v', 1],
  a: ['a', 1],
  μc: ['c', 1e-6],
  c: ['c', 1],
  ω: ['ω', 1],
}
function unit(s: string) {
  return s
    .toLowerCase()
    .replace(/µ|uc/g, (m) => (m === 'uc' ? 'μc' : 'μ'))
    .replace(/degrees?|deg/, '°')
    .replace(/ohms?/, 'ω')
}
export function convert(value: number, from: string, to: string) {
  if (!from || unit(from) === unit(to)) return value
  const a = units[unit(from)],
    b = units[unit(to)]
  if (!a || !b || a[0] !== b[0])
    throw new Clarify('Expected ' + (to || 'a dimensionless value') + ' here. Check the units.')
  return (value * a[1]) / b[1]
}
export const numberWithUnit =
  /(?<![\w.])([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(?:[ -]?(m\/s(?:²|\^2|2)?|km\/h|cm\/s|n\/m|rad\/s|n·m|rpm|pa·s|pa|kg\/m³|mol\/m³|°c|degrees?|deg|rad|kg|km|cm|mm|nm|au|khz|hz|ohms?|[μµu]c|[nmvgcaω])(?![a-z])|\s*(°))?/gi
function readParameters(text: string, s: ScienceScene, selected: string) {
  const params = [...modelFor(s.model).parameters]
  if (s.model === 'motion')
    params.push({ key: 'force', label: 'Net force', unit: 'N', value: 0, min: -1e4, max: 1e4 })
  const used = new Set<string>()
  const names = params
    .flatMap((p) => [p.key, p.label, ...(aliases[p.key] ?? [])].map((name) => ({ p, name })))
    .sort((a, b) => b.name.length - a.name.length)
  const canUse = (p: Parameter, u: string) => {
    try {
      convert(1, u, p.unit)
      return true
    } catch {
      return false
    }
  }
  for (const match of text.matchAll(numberWithUnit)) {
    const value = Number(match[1]),
      u = match[2] ?? match[3] ?? ''
    const before = text
      .slice(0, match.index)
      .trim()
      .replace(/(?:=|:|\b(?:to|of|is|at|by))$/i, '')
      .trimEnd()
    const after = text.slice(match.index! + match[0].length)
    if (
      !u &&
      (/^(?:d\b|\s*(?:blocks|masses|bodies|planets|resistors)\b)/i.test(after) || before.endsWith('^'))
    )
      continue
    if (
      !u &&
      /^\s*(?:ft|feet|inches?|mph|kmh|lb|pounds?|miles?|yards?|kilos?|mins?|seconds?|s\b)/i.test(after)
    )
      throw new Clarify('Use SI units such as kg, m, m/s or degrees.')
    if (
      s.model === 'two-blocks' &&
      u === 'kg' &&
      used.has('massA') &&
      used.has('massB') &&
      /^\s*block/i.test(after)
    ) {
      if (value !== s.parameters.massA)
        throw new Clarify('This model pushes block A toward B. Enter the pushed mass first.')
      continue
    }
    let key = names.find(
      ({ name }) =>
        before === name.toLowerCase() ||
        before.endsWith(' ' + name.toLowerCase()) ||
        before.endsWith(',' + name.toLowerCase()),
    )?.p
    if (key?.key === 'a' && u && !canUse(key, u)) key = undefined
    const options = params.filter((p) => !used.has(p.key) && u && canUse(p, u))
    if (!key && u) {
      const preferred = options.find((p) =>
        s.entities.find((e) => e.id === selected)?.parameters.includes(p.key),
      )
      key = preferred ?? options[0]
      if (s.model === 'orbit' && unit(u) === 'kg' && options.length === 2 && !preferred)
        throw new Clarify('Specify primary mass or secondary mass.')
    }
    if (!key) throw new Clarify('Which quantity should “' + match[0] + '” set? Include its name and unit.')
    if (used.has(key.key)) throw new Clarify('Specify one value for ' + key.label + '.')
    used.add(key.key)
    s.parameters[key.key] = convert(value, u, key.unit)
  }
  return used
}
export function compileScience(raw: string, current?: ScienceScene, selected = '') {
  const text = raw
    .trim()
    .toLowerCase()
    .replace(/\bmet(?:er|re)s?\b/g, 'm')
    .replace(/kilograms?/g, 'kg')
    .replace(/\bgrams?\b/g, 'g')
    .replace(/per second squared/g, '/s²')
    .replace(/per second/g, '/s')
    .replace(/m \/s/g, 'm/s')
    .replace(/\b3d surface/g, 'mathematical surface')
    .replace(/\b([23])d\b/g, '')
    .replace(/\bx\^?([23])\b/g, (_, power) => (power === '2' ? 'x²' : 'x³'))
    .replace(/\b(?:ignore|ignoring|without|no) (?:air resistance|drag)\b/g, '')
    .replace(/\b(?:without|no) friction\b/g, 'frictionless')
    .replace(/(\d)\s*newtons?\b/g, '$1 n')
    .replace(/\bvolts?\b/g, 'v')
    .replace(/\bcentimet(?:er|re)s?\b/g, 'cm')
    .replace(/\bkilomet(?:er|re)s?\b/g, 'km')
    .replace(/\b(?:microcoulombs?|µc)\b/g, 'μc')
  const specialized = extended.find(([pattern]) => pattern.test(text))?.[1]
  if (/turbulen/.test(text)) throw new Clarify('The pipe solver supports laminar flow only.')
  if (
    /double pendulum|chaotic|air resistance|\bdrag\b|quantum|relativistic|double pulley|damped|magnetic monopole/.test(
      text,
    )
  )
    throw new Clarify('That model is outside the available solvers. Explore lists the supported assumptions.')
  if (/(?:two|2) (?:masses|blocks).*rope/.test(text) && !/pulley|atwood/.test(text))
    throw new Clarify('Which connection do you mean?', ['Atwood machine', 'Two blocks in contact'])
  if (!specialized && /fluid|three.body/.test(text))
    throw new Clarify('Choose a laminar pipe or interacting planets.')
  const matches = specialized
    ? [specialized]
    : models.filter(([pattern]) => pattern.test(text)).map(([, id]) => id)
  // A more specific phrase may contain the name of a more general model.
  const candidates = matches.filter((id) => {
    if (id === 'circular' && matches.includes('orbit')) return false
    if (id === 'wave' && matches.includes('interference')) return false
    if (id === 'incline' && matches.includes('two-blocks')) return false
    if (id === 'two-blocks' && matches.some((n) => n === 'atwood' || n === 'collision')) return false
    return true
  })
  if (candidates.length > 1)
    throw new Clarify(
      'Choose a single model for this scene. You can add independent visual objects in Studio.',
      candidates.map((id) => modelFor(id).name),
    )
  const found = candidates[0]
  if (
    found === 'two-blocks' &&
    /\brough\b|kinetic friction|static friction|\bfriction\b|\bincline\b|\bstacked\b/.test(text)
  )
    throw new Clarify(
      'Two-block contact requires a smooth level surface. For friction, choose a single block on an incline.',
    )
  if (
    found === 'function' &&
    (/\b(?:exp|tan|log|ln|sqrt)\b|x\s*\^|sin\s*\(\s*[^x\s]|cos\s*\(\s*[^x\s]|[x²³)]\s*[-+*/]|=\s*(?!\s*(?:sin|cos|x))\S/.test(
      text,
    ) ||
      (text.match(/\b(?:cos|sin)\b|x[²³]/g)?.length ?? 0) > 1)
  )
    throw new Clarify('Supported functions include sin(x), cos(x), x², x³ and x.')
  if (
    found === 'circuit' &&
    ((/\bseries\b/.test(text) && /\bparallel\b/.test(text)) || /\b(?:three|3) resistors/.test(text))
  )
    throw new Clarify('Choose a single resistor or a pair in series or parallel.')
  const editing =
    current &&
    (!found ||
      current.model === found ||
      (current.model === 'orbit' && found === 'circular' && /^(make|change|set)/.test(text)))
  if (!editing && !found)
    throw new Clarify('Which model would you like? Try a template or include a supported scientific term.', [
      'Pendulum of length 1 m',
      'Projectile at 20 m/s and 45°',
      'Two blocks with 10 N',
    ])
  const s = editing ? structuredClone(current) : makeScene(found!)
  const p = s.parameters
  const quantities =
    s.model === 'gears'
      ? text.replace(
          /\b(two|three|four|five|\d+) (?:interconnected |meshing |connected )?gears?\b/g,
          (_, n) =>
            'gear count ' +
            (['two', 'three', 'four', 'five'].includes(n)
              ? ['two', 'three', 'four', 'five'].indexOf(n) + 2
              : n),
        )
      : text
  const used = readParameters(quantities, s, selected)
  const has = (re: RegExp) => re.test(text)
  switch (s.model) {
    case 'motion': {
      const uniform = has(/uniform motion|newton['’]?s first law/)
      if (used.has('force')) {
        const a = p.force / p.mass
        if (used.has('a') && Math.abs(p.a - a) > 1e-8)
          throw new Clarify('The net force must equal mass times acceleration.')
        p.a = a
        delete p.force
      }
      if (uniform) {
        if ((used.has('a') || used.has('force')) && p.a !== 0)
          throw new Clarify('Uniform motion requires zero net force.')
        p.a = 0
      }
      break
    }
    case 'projectile':
      if (has(/horizontally|horizontal launch/)) p.angle = 0
      break
    case 'incline':
      if (has(/horizontal|flat surface/)) p.incline = 0
      if (has(/smooth|frictionless|no friction/)) p.muS = p.muK = 0
      break
    case 'orbit':
      if (has(/circular/) && !used.has('eccentricity')) p.eccentricity = 0
      break
    case 'pendulum':
      if (has(/small[- ]angle/) && !used.has('angle')) p.angle = 2
      break
    case 'collision':
      if (has(/inelastic/)) p.restitution = used.has('restitution') ? p.restitution : 0
      else if (has(/elastic/)) p.restitution = 1
      break
    case 'wave':
      if (has(/longitudinal/)) p.kind = 1
      else if (has(/superposition|interference/)) p.kind = 2
      else if (has(/standing/)) p.kind = 3
      else if (has(/transverse/)) p.kind = 0
      break
    case 'lens':
      if (has(/concave|diverging/)) p.focal = -Math.abs(p.focal)
      else if (has(/convex|converging/)) p.focal = Math.abs(p.focal)
      break
    case 'circuit':
      if (used.has('r2') && !has(/series|parallel/) && p.kind === 0)
        throw new Clarify('How are the two resistors connected? Specify series or parallel.')
      if (has(/series/)) p.kind = 1
      else if (has(/parallel/)) p.kind = 2
      else if (has(/ohm.s law/)) p.kind = 0
      break
    case 'surface':
      if (has(/saddle/)) p.form = 0
      else if (has(/paraboloid/)) p.form = 1
      else if (has(/ripple/)) p.form = 2
      break
    case 'geometry':
      if (has(/polygon|triangle|pentagon|hexagon/) && !has(/prism|depth/)) p.depth = 0
      if (has(/triangle/)) p.sides = 3
      else if (has(/hexagon/)) p.sides = 6
      else if (has(/pentagon/)) p.sides = 5
      break
    case 'function':
      if (has(/sin/)) p.form = 0
      else if (has(/cos/)) p.form = 1
      else if (has(/x²/)) p.form = 2
      else if (has(/x³/)) p.form = 3
      else if (has(/(?:=|plot)\s*x\b/)) p.form = 4
      else if (has(/\(|=|\^/)) throw new Clarify('Supported functions include sin(x), cos(x), x², x³ and x.')
  }
  if (
    editing &&
    JSON.stringify(p) === JSON.stringify(current.parameters) &&
    !used.size &&
    !/\b[23]d\b/i.test(raw) &&
    !has(/labels?|vectors?|graph|plot|equations?|forces?|axes|grid|trails?|fbd|free.body/)
  )
    throw new Clarify(
      'Name a parameter to change, for example “set ' +
        modelFor(s.model).parameters[0].label +
        ' to ' +
        modelFor(s.model).parameters[0].value +
        '”.',
    )
  return { scene: validateScientific(s), edit: Boolean(editing) }
}

export const palette = ['#8476ec', '#ec8652', '#389e93', '#4799e6', '#dc669a']
export function createObject(shape: ManualObject['shape'], index: number): ManualObject {
  return {
    id: 'obj-' + crypto.randomUUID(),
    name: shape.charAt(0).toUpperCase() + shape.slice(1) + ' ' + (index + 1),
    shape,
    position: [(index % 5) * 1.25 - 2 * Math.floor((index % 5) / 3), Math.floor(index / 5) % 4, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    color: palette[index % palette.length],
    material: 'matte',
  }
}
const colors: Record<string, string> = {
  red: '#eb4a4a',
  green: '#31a773',
  blue: '#3d79f1',
  purple: '#865cd6',
  yellow: '#f8c939',
  orange: '#ff8e3c',
}
function reviseObject(text: string, project: Project, selected: string): Project | undefined {
  const match =
    /^(make|paint|color|move|rotate) (?:the )?(box|cube|ball|sphere|ring|cylinder|it|selection|selected object) (.+?)\.?$/.exec(
      text.trim().toLowerCase(),
    )
  if (!match) return
  const [, action, subject, tail] = match
  const shape = subject === 'cube' ? 'box' : subject === 'ball' ? 'sphere' : subject
  const useSelection = /^(it|selection|selected object)$/.test(shape)
  const targets = project.objects.filter((o) =>
    useSelection
      ? o.id === selected
      : (o.geometry?.kind === 'primitive' ? o.geometry.shape : o.geometry ? '' : o.shape) === shape,
  )
  const target = targets.length === 1 ? targets[0] : targets.find((o) => o.id === selected)
  if (!target)
    throw new Clarify(
      'Select one visual object in the scene and try again. Physics positions come from the solver.',
    )
  const revised = structuredClone(target)
  const move = /^(left|right|up|down|forward|backward) (?:by )?(\d*\.?\d+)\s*(m|cm|mm)$/.exec(tail)
  const turn = /^(?:by )?([+-]?\d*\.?\d+)\s*(°|deg|degrees?|rad)(?: (?:around|about) ([xyz]))?$/.exec(tail)
  if (action === 'move' && move) {
    const axis = ['left', 'right', 'down', 'up', 'backward', 'forward'].indexOf(move[1])
    revised.position[Math.floor(axis / 2)] += (axis % 2 ? 1 : -1) * convert(Number(move[2]), move[3], 'm')
  } else if (action === 'rotate' && turn) {
    revised.rotation['xyz'.indexOf(turn[3] ?? 'z')] += convert(Number(turn[1]), turn[2], '°')
  } else if (['make', 'paint', 'color'].includes(action) && Object.hasOwn(colors, tail)) {
    revised.color = colors[tail]
  } else throw new Clarify('Try “make it blue”, “move it right 25 cm” or “rotate it by 45 degrees”.')
  return { ...project, objects: project.objects.map((o) => (o.id === target.id ? revised : o)) }
}

function compileLegacyPrompt(text: string, current?: Project, selected = '') {
  if (!text.trim() || text.length > 800)
    throw new Clarify('Describe one simulation in 800 characters or fewer.')
  const revised = current && reviseObject(text, current, selected)
  if (revised) return revised
  const manual =
    /^(?:add |create |draw |make )?(?:a |an )?(?:(red|green|blue|purple|yellow|orange) )?(cube|box|cylinder|ring|sphere|ball)\.?$/i.exec(
      text.trim(),
    )
  if (manual) {
    const p = current ?? newProject(null)
    const shape = manual[2].toLowerCase()
    const o = createObject(
      shape === 'cube' ? 'box' : shape === 'ball' ? 'sphere' : (shape as ManualObject['shape']),
      p.objects.length,
    )
    if (manual[1]) o.color = colors[manual[1].toLowerCase()]
    return { ...p, objects: [...p.objects, o] }
  }
  const { scene, edit } = compileScience(text, current?.scene ?? undefined, selected)
  const p = edit ? { ...current!, scene, show: { ...current!.show } } : newProject(scene)
  const overlays: Record<keyof Project['show'], RegExp> = {
    labels: /labels?/i,
    vectors: /forces?|vectors?/i,
    graph: /graphs?|plots?/i,
    equations: /equations?/i,
    axes: /axes/i,
    grid: /grid/i,
    trails: /trails?|trajector/i,
  }
  for (const key of Object.keys(overlays) as (keyof Project['show'])[]) {
    const i = text.search(overlays[key])
    if (i >= 0) p.show[key] = !/(?:hide|without|no|remove) (?:the )?$/i.test(text.slice(0, i))
  }
  if (/free.body|fbd/i.test(text)) {
    const forces = evaluate(scene, 0).vectors.filter((v) => v.unit === 'N')
    if (!forces.length) throw new Clarify('This model has no force diagram. Choose a mechanics example.')
    const named = /\b(?:body|block|mass) ([ab])\b/i.exec(text)?.[1].toUpperCase()
    const target = named ?? selected
    p.fbd = /hide|remove/i.test(text)
      ? ''
      : forces.some((v) => v.entity === target)
        ? target
        : forces[0].entity
  }
  if (/\b2d\b/i.test(text)) p.camera = { ...p.camera, view: '2D' }
  if (/\b3d\b/i.test(text)) p.camera = { ...p.camera, view: '3D' }
  return p
}

// Plan complex requests before passing individual scientific clauses to the
// existing validated solvers. A simple model or object retains the old entry point.
export function compilePrompt(text: string, current?: Project, selected = ''): Project {
  if (!text.trim() || text.length > 800) throw new Clarify('Describe a scene in 800 characters or fewer.')
  const clauses = text.trim().split(/(?:;|,?\s+(?:and\s+)?then)\s+/i)
  if (clauses.length > 1) {
    if (clauses.length > 8) throw new Clarify('Use at most eight instructions per request.')
    let next = current
    for (const clause of clauses) {
      const change = compilePrompt(clause, next, selected)
      if (next && next.id !== change.id)
        throw new Clarify('Use “add” for another experiment in this project.')
      next = change
    }
    return validateProject(next)
  }
  if (current) {
    const plan = emptyPlan()
    const q = current.scene?.parameters
    if (current.scene?.model === 'gears' && /add (?:another |a |one )?gear/i.test(text)) {
      const teeth = text.match(/(\d+)\s*(?:teeth|tooth)/i)
      const count = q!.count + 1
      if (count > 5) throw new Clarify('A train supports up to five gears.')
      plan.edits.push({
        id: 'primary',
        parameters: { count, ...(teeth ? { ['teeth' + count]: Number(teeth[1]) } : {}) },
      })
    }
    if (
      current.scene?.model === 'gravity-system' &&
      /(?:twice|double|half|triple)/i.test(text) &&
      /planet/i.test(text)
    ) {
      const key = /second|outer/i.test(text) ? 'massB' : /first|inner/i.test(text) ? 'massA' : undefined
      if (!key) throw new Clarify('Choose the inner or outer planet.')
      plan.edits.push({
        id: 'primary',
        parameters: { [key]: q![key] * (/half/i.test(text) ? 0.5 : /triple/i.test(text) ? 3 : 2) },
      })
    }
    if (current.scene?.model === 'stack' && /(?:increase|decrease).*friction/i.test(text)) {
      const factor =
        1 + ((/increase/i.test(text) ? 1 : -1) * Number(text.match(/(\d+(?:\.\d+)?)\s*%/)?.[1] ?? 10)) / 100
      plan.edits.push({ id: 'primary', parameters: { muS: q!.muS * factor, muK: q!.muK * factor } })
    }
    if (/floor.*marble/i.test(text)) {
      const floors = current.objects.filter((o) => /floor/i.test(o.name))
      if (floors.length !== 1) throw new Clarify('Choose a scene with one floor.')
      plan.edits.push({ id: floors[0].id, color: '#efecea', texture: 'marble', material: 'matte' })
    }
    const angle = /camera.*?(yaw|pitch|angle|zoom)\s*(?:to|by|=)?\s*(-?[\d.]+)/i.exec(text)
    if (angle) {
      const key =
        angle[1].toLowerCase() === 'pitch' ? 'pitch' : angle[1].toLowerCase() === 'zoom' ? 'zoom' : 'yaw'
      plan.camera = {
        [key]:
          (/\bby\b/i.test(text) ? current.camera[key] : 0) +
          Number(angle[2]) * (key === 'zoom' ? 1 : Math.PI / 180),
      }
      plan.view = '3D'
    }
    if (plan.edits.length || plan.camera) return applyPlan(plan, current)
  }
  const context =
    current && (current.scene || current.objects.length || current.composition?.experiments.length)
      ? current
      : undefined
  const simple =
    /^(?:add |create |draw |make )?(?:a |an )?(?:(?:red|green|blue|purple|yellow|orange) )?(?:cube|box|cylinder|ring|sphere|ball)\.?$/i.test(
      text.trim(),
    )
  if (simple) return compileLegacyPrompt(text, current, selected)
  if (context) {
    const revised = reviseObject(text, context, selected)
    if (revised) {
      if (context.version === 2 && context.keys.length) {
        revised.keys = context.keys.map((k) => ({
          ...k,
          poses: Object.fromEntries(
            Object.entries(k.poses).map(([id, pose]) => {
              const before = context.objects.find((o) => o.id === id),
                after = revised.objects.find((o) => o.id === id)
              if (!before || !after) return [id, pose]
              return [
                id,
                {
                  ...pose,
                  color: before.color === after.color ? pose.color : after.color,
                  position: pose.position.map(
                    (n, i) => n + after.position[i] - before.position[i],
                  ) as ManualObject['position'],
                  rotation: pose.rotation.map(
                    (n, i) => n + after.rotation[i] - before.rotation[i],
                  ) as ManualObject['rotation'],
                },
              ]
            }),
          ),
        }))
      }
      return validateProject(revised)
    }
  }
  const compound =
    /terrain|pavilion|courtyard|atrium|hills?|mountain|landscape|pendulum.*(?:gravities|different gravit|earth.*moon)|compare|different lengths|different angles|interference|\b(?:two|three|multiple|another) pendulums?\b|earth.*moon|moon.*earth|motor|molecul|atoms? and bonds?|h2o|co2|ch4|surface.*=|diagram|flowchart|spiral|\barch\b|\b(?:cinematic|blueprint|monochrome|pastel|laboratory)\b|camera.*(?:orbit|mov)|assembl|\d+\s*-?\s*seconds?/i
  if (
    compound.test(text) ||
    (context?.composition &&
      (!context.scene || context.composition.experiments.length || context.objects.length))
  ) {
    const plan = localPlan(text, context, selected)
    if (plan) {
      plan.overlays = [...new Map(plan.overlays.map((o) => [o.key, o])).values()]
      return applyPlan(plan, current)
    }
  }
  if (context && /^add (?:a |an |another )?/i.test(text)) {
    try {
      const scene = compileScience(text).scene
      if (context.scene?.model !== scene.model || context.composition?.experiments.length) {
        const plan = emptyPlan()
        plan.promotePrimary = !!context.scene
        plan.experiments.push(
          experimentPlan(
            'experiment-' + crypto.randomUUID(),
            scene.model,
            scene.title,
            scene.parameters,
            [Math.max(0, ...(context.composition?.experiments.map((e) => e.offset[0]) ?? [])) + 8, 0, 0],
            palette[1],
          ),
        )
        plan.notes.push(
          'Independent scientific component. It shares playback time with the other scene elements.',
        )
        return applyPlan(plan, current)
      }
    } catch {
      /* Visual additions and invalid requests continue through the other interpreters. */
    }
  }
  try {
    const p = compileLegacyPrompt(text, current, selected)
    if (
      context &&
      p.id !== context.id &&
      /^(?:set|increase|decrease|change|make|replace|adjust|double|halve)\b/i.test(text)
    )
      throw new Clarify('Name a parameter on the current model. Choose a new project to change solvers.')
    if (p.scene?.model === 'surface' && /cross.section/i.test(text)) {
      p.show.graph = p.show.equations = true
      p.camera.view = '3D'
      p.version = 2
      p.composition = {
        version: 2,
        source: 'local',
        experiments: [],
        coupling: 'independent',
        notes: [
          'Analytic surface sampled into a mesh. The highlighted curve and graph are computed cross sections through the probe coordinate.',
        ],
      }
    }
    return p
  } catch (error) {
    // Independent model clauses must each pass their original solver validator.
    if (!context && /compare|alongside|side.by.side|independent|\band\b/i.test(text)) {
      const clauses = text.replace(/^compare\s+/i, '').split(/\s+(?:alongside|versus|vs\.?|and|with)\s+/i)
      if (clauses.length >= 2 && clauses.length <= 4) {
        try {
          const scenes = clauses.map((clause) => compileScience(clause).scene)
          const plan = emptyPlan()
          plan.title = 'Independent experiments'
          plan.duration = Math.max(
            ...scenes.map((s) => modelFor(s.model).duration / (modelFor(s.model).rate ?? 1)),
          )
          plan.experiments = scenes.map((s, i) =>
            experimentPlan(
              'experiment-' + i,
              s.model,
              s.title,
              s.parameters,
              [(i - (scenes.length - 1) / 2) * 8, 0, 0],
              palette[i],
            ),
          )
          plan.notes = [
            'Each experiment is independently computed. The components do not exchange forces or energy.',
          ]
          plan.overlays.push({ key: 'graph', visible: true })
          return applyPlan(plan, current)
        } catch {
          /* Retain the original diagnostic if decomposition fails. */
        }
      }
    }
    const plan = localPlan(text, context, selected)
    if (plan) {
      plan.overlays = [...new Map(plan.overlays.map((o) => [o.key, o])).values()]
      return applyPlan(plan, current)
    }
    throw error
  }
}
