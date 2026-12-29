import { fail, kinds, type IntentProvider, type Item, type Kind, type Relation, type Target, type WorldSpec } from './spec'
import type { Vec3 } from '../scene'

const colors = new Map(Object.entries({
  red: '#e44747', green: '#37ac70', blue: '#3973e8', purple: '#8856dd', pink: '#f58dbc',
  orange: '#f88e36', yellow: '#ffd653', white: '#ffffff', black: '#23232b', brown: '#915838',
  grey: '#9898a2', gray: '#9898a2', cyan: '#42cdda', teal: '#249897', beige: '#e8d3ac',
  lavender: '#c1abff', mint: '#8ce6bc', navy: '#24315e', gold: '#edb644', silver: '#c2cad4',
}))
const materials = new Map<string, Item['material']>([
  ['wooden', 'wood'], ['wood', 'wood'], ['oak', 'wood'], ['metal', 'metal'], ['metallic', 'metal'],
  ['steel', 'metal'], ['glass', 'glass'], ['plastic', 'plastic'], ['fabric', 'fabric'], ['stone', 'stone'],
])
const nouns = new Map<string, Kind>()
for (const kind of kinds) {
  nouns.set(kind, kind)
  nouns.set(kind === 'shelf' ? 'shelves' : kind + 's', kind)
}
for (const word of ['bookshelf', 'bookshelves', 'bookcase', 'bookcases']) nouns.set(word, 'shelf')
for (const word of ['box', 'boxes', 'block', 'blocks']) nouns.set(word, 'cube')
for (const word of ['ball', 'balls']) nouns.set(word, 'sphere')
const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const ordinals = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth']
const units = new Map([['m', 1], ['cm', 0.01], ['mm', 0.001]])
const directions = new Map<string, Relation['direction']>([
  ['beside', 'beside'], ['next to', 'beside'], ['to the left of', 'left'], ['left of', 'left'],
  ['to the right of', 'right'], ['right of', 'right'], ['behind', 'behind'], ['in front of', 'front'],
  ['on top of', 'on'], ['on', 'on'],
])

function normalize(text: string) {
  return text.toLowerCase().trim().replace(/[.!?]$/, '')
    .replace(/\bplease\b/g, '').replace(/\b(up|down|right|left|forward|backward) by /g, '$1 ').replace(/[×*]|\bby\b|(?<=\d)x(?=\d)/g, ' x ')
    .replace(/(\d)\s*-?\s*(centimet(?:er|re)s?|millimet(?:er|re)s?|met(?:er|re)s?|cm|mm|m)\b/g,
      (_, n, unit: string) => n + ' ' + (unit.startsWith('c') ? 'cm' : unit.startsWith('mill') ? 'mm' : unit === 'mm' ? 'mm' : 'm'))
    .replace(/\b[a-z]+\b/g, word => words.includes(word) ? String(words.indexOf(word)) : word)
    .replace(/\s+/g, ' ').trim()
}

function unsupported(text: string): never {
  return fail('unsupported', 'Cannot interpret “' + text.slice(0, 80) + '”. Try a shape, room or furniture description.')
}

function target(text: string): Target {
  const parts = text.replace(/^(?:the |a |an |all (?:the )?)/, '').split(' ')
  const ordinal = ordinals.indexOf(parts[0])
  if (ordinal >= 0) parts.shift()
  const kind = nouns.get(parts[0])
  if (!kind || parts.length > 2 || (parts[1] && !/^\d+$/.test(parts[1]))) unsupported(text)
  if (ordinal >= 0 && parts[1]) fail('ambiguous', 'Use just one object number.')
  return { kind, index: ordinal >= 0 ? ordinal + 1 : parts[1] ? Number(parts[1]) : undefined }
}

function splitRelation(text: string): [string, Relation?] {
  for (const [phrase, direction] of directions) {
    const at = (' ' + text).indexOf(' ' + phrase + ' ')
    if (at >= 0) return [text.slice(0, at).trim(), { direction, target: target(text.slice(at + phrase.length + 1)) }]
  }
  return [text]
}

type Dimensions = NonNullable<Item['size']>
const numeric = /^\d+(?:\.\d+)?$/
function dimensions(tokens: string[]): Dimensions {
  const sizes: Dimensions = {}
  function set(axis: keyof Dimensions, value: number) {
    if (sizes[axis] !== undefined) fail('contradiction', 'Multiple values for ' + axis + '.')
    sizes[axis] = value
  }
  const axes = new Map<string, keyof Dimensions>([
    ['wide', 'width'], ['width', 'width'], ['deep', 'depth'], ['long', 'depth'],
    ['depth', 'depth'], ['length', 'depth'], ['tall', 'height'], ['high', 'height'], ['height', 'height'],
  ])
  while (tokens.length) {
    const prefix = axes.get(tokens[0])
    if (prefix) tokens.shift()
    const lengths: { n: number; factor?: number }[] = []
    do {
      if (lengths.length) tokens.shift()
      const value = tokens.shift()
      if (!value || !numeric.test(value)) unsupported(value ?? 'missing dimension')
      const factor = units.get(tokens[0])
      if (factor) tokens.shift()
      lengths.push({ n: Number(value), factor })
    } while (tokens[0] === 'x')
    const factor = lengths.at(-1)?.factor ?? 1
    const values = lengths.map(v => v.n * (v.factor ?? factor))
    const suffix = axes.get(tokens[0])
    if (suffix) tokens.shift()
    if (prefix && suffix && prefix !== suffix) fail('contradiction', 'Conflicting dimension labels.')
    if (values.length > 3 || ((prefix || suffix) && values.length !== 1)) unsupported('dimension list')
    if (prefix || suffix) set((prefix ?? suffix)!, values[0])
    else {
      set('width', values[0])
      set('depth', values[1] ?? values[0])
      if (values.length !== 2) set('height', values[2] ?? values[0])
    }
  }
  return sizes
}

function properties(text: string): Pick<Item, 'color' | 'material' | 'size'> {
  const result: Pick<Item, 'color' | 'material' | 'size'> = {}
  const lengths: string[] = []
  for (const token of text.split(' ').filter(Boolean)) {
    const color = colors.get(token) ?? (/^#[\da-f]{6}$/.test(token) ? token : undefined)
    if (color) {
      if (result.color) fail('contradiction', 'Specify one color per object group.')
      result.color = color
    } else if (materials.has(token)) {
      if (result.material) fail('contradiction', 'Specify one material per object group.')
      result.material = materials.get(token)
    } else lengths.push(token)
  }
  if (lengths.length) result.size = dimensions(lengths)
  return result
}

function item(text: string): Item {
  const [description, relation] = splitRelation(text)
  const layout = description.match(/(?:^| )(?:in a |arranged in a )?(row|grid|circle|stack)(?: of |$)/)
  const parts = description.replace(layout?.[0] ?? '', ' ').trim().replace(/^(a|an|the) /, '').split(' ')
  let count = 1
  let explicitCount = false
  if (/^\d+$/.test(parts[0]) && parts[1] !== 'x' && !units.has(parts[1])) {
    explicitCount = true
    count = Number(parts.shift())
    if (parts[0] === 'more') parts.shift()
    if (numeric.test(parts[0]) && parts[1] !== 'x' && !units.has(parts[1])) {
      fail('ambiguous', 'Use a unit after the size to distinguish it from the quantity.')
    }
  }
  const index = parts.findIndex(word => nouns.has(word))
  if (index < 0) unsupported(text)
  const noun = parts.splice(index, 1)[0]
  const kind = nouns.get(noun)!
  if (!explicitCount && noun.endsWith('s') && noun !== 'walls') fail('ambiguous', 'How many ' + noun + ' should there be?')
  if (parts.some((part, i) => numeric.test(part) && i > 0 && numeric.test(parts[i - 1]))) fail('contradiction', 'Conflicting quantities.')
  const style = properties(parts.join(' ').replace(/made (?:of|from) /, ''))
  return { ...style, kind, count, relation, layout: layout?.[1] as Item['layout'] }
}

function edit(text: string): WorldSpec | undefined {
  const count = text.replace(/ (?:count|quantity) to /, ' to ').match(/^(?:set|change|make) (?:the )?(?:number of |quantity of )?(\w+) (?:to )?(\d+)$/)
  if (count && nouns.has(count[1])) return { action: 'count', kind: target(count[1]).kind, count: Number(count[2]) }
  const total = text.match(/^(?:make it|set|make|change to) (\d+) (\w+)$/)
  if (total && nouns.has(total[2])) return { action: 'count', kind: target(total[2]).kind, count: Number(total[1]) }
  const command = text.match(/^(change|make|set|move|place|resize|paint|recolor|colour|color|remove|delete) (.+)$/)
  if (!command) return
  const [, verb, args] = command
  const cleaned = args.replace(/^(?:the )?(?:colou?r|size|dimensions|position) of /, '')
    .replace(/'s\b/, '').replace(/\b(colou?r|size|dimensions|position) to /, 'to ')
  const match = cleaned.match(/^((?:all |all the |the |a |an )?(?:(?:first|second|third|fourth|fifth|sixth) )?(\w+)(?: \d+(?=$| (?:to|beside|behind|on|left of|right of|in front of|up|down|forward|backward)))?)(?: (.+))?$/)
  if (!match || !nouns.has(match[2])) {
    if (verb === 'make') return
    unsupported(text)
  }
  const subject = target(match[1])
  // An object number in a paint command cannot be a dimension.
  if (['paint', 'recolor', 'color', 'colour'].includes(verb) && /^\d+ /.test(match[3] ?? '')) {
    if (subject.index) fail('ambiguous', 'Use just one object number.')
    subject.index = Number(match[3].split(' ')[0])
    match[3] = match[3].replace(/^\d+ /, '')
  }
  const all = match[1].startsWith('all ') || match[2].endsWith('s')
  if (verb === 'delete' || verb === 'remove') {
    if (match[3]) unsupported(text)
    return { action: 'remove', target: subject, all }
  }
  let rest = match[3] ?? ''
  if (!rest && verb === 'make') return
  const change = { action: 'change' as const, target: subject, all }
  if (verb === 'move' || verb === 'place' || args.includes('position')) {
    const coords = rest.match(/^to \(?(-?[\d.]+),\s*(-?[\d.]+),\s*(-?[\d.]+)\)?(?: m)?$/)
    if (coords) return { ...change, position: coords.slice(1).map(Number) as Vec3 }
    const [left, relation] = splitRelation(rest)
    if (relation && !left) return { ...change, relation }
    const shift = rest.replace(/to the /, '').replace(/^x /, '').match(/^(?:(left|right|up|down|forward|backward) )?([\d.]+)(?: (m|cm|mm))?(?: (left|right|up|down|forward|backward))?$/)
    if (!shift || !!shift[1] === !!shift[4]) unsupported(rest)
    const direction = shift[1] || shift[4]
    const index = ['left', 'right', 'down', 'up', 'backward', 'forward'].indexOf(direction)
    const offset: Vec3 = [0, 0, 0]
    offset[Math.floor(index / 2)] = Number(shift[2]) * (units.get(shift[3]) ?? 1) * (index % 2 ? 1 : -1)
    return { ...change, offset }
  }
  rest = rest.replace(/^to /, '').replace(/^(width|height|depth|length) to /, '$1 ')
  if (!rest) unsupported(text)
  const props = properties(rest)
  if (['paint', 'recolor', 'color', 'colour'].includes(verb) && (!props.color || props.size)) unsupported(rest)
  if (verb === 'resize' && !props.size) unsupported(rest)
  return { ...change, ...props }
}

export const englishProvider: IntentProvider = {
  interpret(raw): WorldSpec {
    const text = normalize(raw)
    const modification = edit(text)
    if (modification) return modification
    const adding = text.startsWith('add ')
    let body = text.replace(/^(?:create|build|generate|design|make|add) /, '')
    body = body.replace(/^(?:a |an )?(bedroom|room|office|living room|studio) (?:measuring |of )?([\d.]+(?: (?:mm|cm|m))? x [\d.]+(?: (?:mm|cm|m))?(?: x [\d.]+(?: (?:mm|cm|m))?)?)(?= with |$)/, '$2 $1')
    let room
    const found = body.match(/^(?:a |an )?(.+? )?(bedroom|room|office|living room|studio)(?: (?:with|containing) |, |$)/)
    if (found) {
      if (adding) fail('unsupported', 'Create a new room instead of adding a second room.')
      const dims = found[1] ? dimensions(found[1].trim().split(' ')) : {}
      room = { name: found[2][0].toUpperCase() + found[2].slice(1), width: 5, depth: 4, height: 2.8, ...dims }
      body = body.slice(found[0].length)
    }
    const items = body ? body.split(/\s*,\s*(?:and )?|\s+and\s+|;\s*/).map(item) : []
    return adding ? { action: 'add', items } : { action: 'create', room, items }
  },
}
