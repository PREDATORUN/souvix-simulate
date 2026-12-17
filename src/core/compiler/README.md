# Reality Compiler v0.1

This TypeScript subsystem accepts a string or structured data. It has no React, DOM, renderer, storage, network or model dependency. Its output uses the existing schema v1 scene, including ordinary parented meshes, materials, transforms and metadata.

## Public entry points

Import from `src/core/compiler`.

```ts
import { compileWorld, compileSpec, type WorldSpec } from './src/core/compiler'

const result = compileWorld('A 5 x 4 m office with a desk and a chair in front of the desk')
if (result.ok) {
  const next = compileWorld('paint the desk green', result.scene)
  if (next.ok) console.log(next.changedIds, next.scene)
} else {
  console.error(result.errors)
}

const request: WorldSpec = {
  action: 'create',
  items: [{ kind: 'sphere', count: 6, material: 'metal', layout: 'circle' }],
}
const ring = compileSpec(request)
```

- `compileWorld(text, current?, options?)` invokes the deterministic `englishProvider` or a supplied synchronous `IntentProvider.interpret(text)`. Its return value is untrusted data.
- `compileSpec(input, current?, stages?)` validates the exact allowed keys, dimensions, quantities and enums with `worldSpecSchema`. The actions are `create`, `add`, `change`, `count` and `remove`. Only creation works without a current scene.
- `CompilationResult` is discriminated by `ok`. Success returns `scene`, normalized `spec`, `changedIds` (including deletions) and `warnings`. Failure returns `errors` and `warnings` without a replacement scene. Each diagnostic has a code and message. Only dispatch a successful result. The application records one scene replacement and retains the camera reference for ordinary edits.
- For a future asynchronous AI provider, await its structured output outside this module, discard stale requests, then call `compileSpec`. Never evaluate generated source. Only trusted application code can register `CompilerStage` implementations for physics, engineering, science or AI. Each takes a specification and a private working graph and returns a scene for validation. These interfaces supply no solvers or model services.

## English subset

Use a single instruction per submission. Separate object groups with commas or “and”. Unknown words and unsupported relations can produce errors. Use explicit counts with plurals. Numbers may be digits or English count words up to twelve.

| Intent | Examples |
| --- | --- |
| Geometry | A row of 5 red cubes · 6 blue spheres in a circle · A grid of 9 cylinders · A stack of 4 blocks |
| Rooms | A 5 × 4 metre bedroom with a door, two windows, white walls and a wooden floor |
| Furniture | A bed, a desk, a chair beside the desk, a table and two shelves |
| Placement | A 20 cm cube on a table · A sphere behind a cylinder · Add a chair left of the desk |
| Finishes | A metal table · A green plastic chair · Paint the first chair #77aabb |
| Size | Resize the desk to 120 x 60 x 75 cm · Make the bed 1.4 m wide |
| Position | Move the chair forward 50 cm · Move the cube up 1 m · Move the sphere to (1, 2, 3) |
| Quantity | Add two chairs · Set the number of chairs to 3 · Remove the second chair · Delete all chairs |

Sizes use width × depth × optional height. A single unlabeled length sizes all three axes. Metric units include m, cm and mm. A trailing unit applies to preceding unlabeled lengths in the same tuple. Absolute positions are envelope centers in X, Y, Z order, in metres. Forward is +Z, right is +X and up is +Y. Room defaults are 5 × 4 × 2.8 m. The editable mesh used as an assembly root can have a different center from its full envelope.

## Construction and limits

`language.ts` interprets tokens into data. `spec.ts` validates the specification. `spatial.ts` resolves anchors and checks axis-aligned envelopes, then searches a bounded grid when no position is specified. `geometry.ts` builds dimensioned furniture from normalized parts. `room.ts` divides the back wall into actual panels around framed openings. `index.ts` assembles these parts, validates the resulting graph, checks byte limits and returns diagnostics.

Each assembly has a stable root ID and local child transforms. Root metadata records its kind and fractional size and offset within the envelope. Accents such as pillows retain their own finish. Resizing the root scales its children. Numbered selectors refer to the order of surviving roots of a kind. Removing an assembly removes its descendants. Increasing a count uses the first matching root's current size and finish. Existing objects keep their identifiers.

- Up to 2,000 input characters, 64 requested objects, 256 total meshes and 512 KiB per scene. One furniture item can use several meshes. Individual requested lengths span 0.1–30 m. Room widths and depths span 2–30 m and heights 2.3–10 m.
- One rectangular room with a floor, full left and back walls and low front and right trim for visibility. Openings are evenly spaced on the back wall. Recreate the room to change its dimensions or opening counts. Glass is tinted and opaque. Doors are static.
- A single new object can be placed beside, left or right of, behind, in front of or on a target. Relationships are resolved at placement time. They do not become persistent constraints. Default placement uses a finite search and can fail even when an alternative packing exists.
- Bounds checks use unrotated envelopes and do not simulate contact, support, physics or complex imported hierarchies. Manually rotating or reshaping individual components can invalidate the original envelope. Reset assembly rotation before text-based spatial edits. Direct manipulation remains unconstrained.
- Only text and validated data participate in compilation. The interpreter has no conversational memory beyond the supplied scene and does not support arbitrary English, pronoun resolution or compound edit commands.
