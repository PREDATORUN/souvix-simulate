import { z } from 'zod'
import { colors } from './local-planner'
import { plannedNode, type PlannedNode } from './planning'
import type { V } from './types'

// Place each axis-aligned primitive relative to the last. The model selects
// the relationship and dimensions, and the compiler solves face contact.
const shape = z.enum(['box', 'cylinder', 'cone', 'sphere', 'pyramid', 'octahedron', 'dodecahedron'])
const placement = z.enum(['origin', 'above', 'below', 'left', 'right', 'behind', 'front'])
const color = z.enum(Object.keys(colors))
const part = z.strictObject({
  shape,
  color,
  placement,
  size: z.array(z.number().min(0.01).max(30)).length(3),
})
const parts = z.strictObject({ parts: z.array(part).min(1).max(24) })
const layoutSchema = {
  type: 'object',
  required: ['parts'],
  additionalProperties: false,
  properties: {
    parts: {
      type: 'array',
      minItems: 1,
      maxItems: 24,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['shape', 'color', 'placement', 'size'],
        properties: {
          shape: { enum: shape.options },
          color: { enum: color.options },
          placement: { enum: placement.options },
          size: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        },
      },
    },
  },
}
function explicitPair(text: string) {
  const shapes = text.match(
    /\b(?:box|cone|sphere|pyramid|cylinder|cylindrical|octahedron|dodecahedron|cube)\b/gi,
  )
  return (
    shapes?.length === 2 &&
    !/\b(?:\d+|two|three|four|several|many|more|pair|each|both|multiple)\b/i.test(text)
  )
}
export function assemblySchema(text: string) {
  if (!explicitPair(text)) return layoutSchema
  return {
    ...layoutSchema,
    properties: { parts: { ...layoutSchema.properties.parts, minItems: 2, maxItems: 2 } },
  }
}

// Resolve an explicit two-part relation even when a model reverses its list.
// Leave implicit references and larger assemblies in the proposed order.
function constrainPair(items: z.infer<typeof parts>['parts'], text: string) {
  if (items.length !== 2) return
  const relation =
    /\b(on top of|on|atop|above|under|beneath|below|to the left of|to the right of|in front of|behind)\b/i.exec(
      text,
    )
  if (!relation) return
  const a = text.slice(0, relation.index).toLowerCase(),
    b = text.slice(relation.index + relation[0].length).toLowerCase()
  function score(i: number, description: string) {
    const { color, shape } = items[i]
    return (
      Number(description.includes(color)) +
      Number(description.includes(shape === 'cylinder' ? 'cylind' : shape))
    )
  }
  const order = score(0, a) + score(1, b) - score(1, a) - score(0, b)
  if (!order) return
  if (order > 0) items.reverse()
  const word = relation[0].toLowerCase()
  items[1].placement = word.includes('left')
    ? 'left'
    : word.includes('right')
      ? 'right'
      : word.includes('front')
        ? 'front'
        : word === 'behind'
          ? 'behind'
          : /under|beneath|below/.test(word)
            ? 'below'
            : 'above'
}
export function arrange(raw: unknown, text = '') {
  const { parts: items } = parts.parse(raw)
  if (explicitPair(text) && items.length !== 2) throw Error('Return exactly two requested parts.')
  constrainPair(items, text)
  const newId = () => 'part-' + crypto.randomUUID()
  const group = plannedNode(newId(), 'Assembly', { kind: 'group' }, [0, 0, 0], [1, 1, 1], '#ffffff')
  const nodes: PlannedNode[] = [group]
  for (const [index, { shape, color, placement, size }] of items.entries()) {
    const last = nodes.at(-1)!
    const position: V = [...last.position]
    if (index) {
      if (placement === 'origin') throw Error('Only the first part starts at the origin.')
      const axis =
        placement === 'left' || placement === 'right'
          ? 0
          : placement === 'above' || placement === 'below'
            ? 1
            : 2
      const sign = ['left', 'below', 'behind'].includes(placement) ? -1 : 1
      position[axis] += (sign * (last.scale[axis] + size[axis])) / 2
    }
    nodes.push(
      plannedNode(
        newId(),
        color + ' ' + shape,
        { kind: 'primitive', shape },
        position,
        size as V,
        colors[color],
        group.id,
      ),
    )
  }
  return {
    nodes,
    notes: ['Visual assembly. Parts touch along bounding faces. No contact forces are computed.'],
  }
}
