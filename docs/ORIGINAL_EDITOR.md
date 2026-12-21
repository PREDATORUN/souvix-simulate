# Original SOUVIX SIMULATE 3D editor

Open `?classic` for this workspace. See [Creator Studio](../README.md) for the default application.

SOUVIX SIMULATE is a browser workspace for exploring ideas as interactive, editable three-dimensional worlds. The editor combines a validated scene graph, a WebGL viewport and a pastel landscape. The starter scene contains a ground plane, cube, sphere and cylinder under hemisphere and directional lighting.

## Run locally

Use Node.js 22.12 or later in the 22.x release line, or Node.js 24 or later, with npm 10.5.1 or later. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. The editor is self-contained in the browser.

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

Vitest runs once under `npm test`. The production build is written to `dist/`. The preview command serves that build locally.

## Reality Compiler v0.1

Type a description in the top-center bar on Home or in the editor and press Enter. The compiler runs locally. Photo and microphone controls are placeholders.

Try these instructions in order.

1. Create a 5 × 4 metre bedroom with a wooden bed, two windows, a white desk and a chair beside the desk.
2. Make the desk blue.
3. Set the desk width to 110 cm.
4. Move the chair forward 50 cm.
5. Set the number of chairs to 2.

A new description replaces the working scene. Start with “add” to extend it. Each successful edit is one undo step. See the [compiler interface and supported grammar](../src/core/compiler/README.md) for limits, units and provider integration.

## Use the workspace

From Home, open the current scene, choose an editable template, create a scene with starting shapes, or import a scene JSON file. The browser keeps one working scene. Export before switching to keep a separate copy. Select the Souvix wordmark to return home.

| Task | Control |
| --- | --- |
| Add a shape | Drag a shape from World Explorer onto the grid or click it to add. |
| Move an object | Drag an object in Move mode to travel along the floor. Select Lift and drag up or down to move along Y, or hold Shift while dragging in Move mode. Drag an Explorer row by its dotted grip to reposition it. |
| Rotate or scale | Choose Rotate or Scale in the toolbar, then drag an object. Escape cancels an active viewport drag. |
| Set a material color | Drop a swatch onto a shape or click one to color the selection. |
| Adjust an axis | Drag the X, Y or Z label horizontally in the Inspector. |
| Orbit | Drag empty space with the primary mouse button or one finger. With the viewport focused, use W, A, S or D. |
| Zoom | Scroll over the viewport or pinch. With the viewport focused, use + or −. |
| Pan | Drag with the secondary mouse button or move two fingers together. With the viewport focused, use the arrow keys. |
| Select | Click or tap a primitive, or activate its row in the World Explorer |
| Clear selection | Click or tap empty viewport space, including the starter ground plane |
| Edit a transform | Choose an object and edit its Position, Rotation or Scale in the Inspector. Enter or moving focus commits a valid value. Escape cancels the edit. |
| Restore the camera or starter scene | Use Reset camera or Reset scene |
| Get more viewport space | Toggle either panel or enter Focus mode. Exit Focus mode to restore the previous panel layout. |
| Undo or redo an edit | Use Undo or Redo. Outside a text field, use Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y. |
| Move a scene between browsers | Export scene to a JSON file, then drop it onto Home or the editor in the other browser. |

The viewport stays mounted when panels open, close or enter Focus mode, preserving the current camera view and selection. Compact layouts present the panels as overlays so the viewport stays full-size. The Explorer and Inspector expose standard keyboard-focusable controls. The system reduced-motion setting disables camera damping.

Scene edits are saved locally for the current browser origin. A refresh restores the last saved scene and starts a new editor session. Export a JSON file to keep a portable copy. Importing or resetting the scene restores its configured camera.

## Architecture

The scene object is the persistent data model. Editor actions update that model, and the viewport reads it to construct or update render objects. Editor history, selection and panel visibility live outside scene JSON. Exploratory camera navigation lives in the viewport. The scene camera defines the view used when opening or resetting it.

| Location | Responsibility |
| --- | --- |
| `src/core/scene/` | Versioned types, runtime validation, immutable transform updates, JSON import and export |
| `src/core/compiler/` | English interpretation, validated specifications, layout, parametric builders and scene compilation |
| `src/core/state/` | Editor actions and state history |
| `src/scenes/` | Deterministic starter scene |
| `src/features/viewport/` | React Three Fiber and Drei rendering, hierarchy, selection and camera controls |
| `src/features/workspace/` | World Explorer, Inspector, toolbar and responsive panel layout |
| `src/features/atmosphere/`, `src/styles/` | Procedural atmosphere and workspace presentation |
| `tests/` | Scene validation, serialization and editing tests |

Live Three.js objects stay in the renderer. The landscape uses SVG hills and a CSS sky behind the transparent viewport. The scene environment configures the viewport's distance fog and lights independently of the atmosphere.

## Scene graph v1

A scene is a JSON object with `schemaVersion: 1`. The schema is renderer-independent and can be validated before constructing graphics resources.

| Data | Fields |
| --- | --- |
| Scene | `id`, `schemaVersion`, `name`, `objects`, `environment`, `camera`, optional `simulation` and `metadata` |
| Object | `id`, `name`, `geometry`, `transform`, `material`, `visible`, optional `parentId`, `physics` and `metadata` |
| Transform | Three-number `position`, `rotation` and `scale` arrays ordered X, Y, Z |
| Material | `color`, `roughness` and `metalness` |
| Environment | `background`, `ambientIntensity`, `directionalIntensity` and `directionalPosition` |
| Camera | `position`, `target` and `fov` |
| Physics | Optional `rigidBody` (`fixed`, `dynamic` or `kinematic`), `mass` in kilograms, `friction` and `restitution` |
| Simulation | Optional `gravity` in m/s² and `fixedTimeStep` in seconds |

The engine uses a right-handed coordinate system with +Y up and an XZ ground plane. Positions are in metres, Euler angles are stored in radians in XYZ order, and scale is a unitless multiplier. The Inspector displays rotation in degrees. Camera field of view is in degrees. Objects with parents store their transforms in parent-local space.

`plane`, `cube`, `sphere` and `cylinder` are the supported geometries. The plane is a unit square centred on the XZ plane. The volume primitives are centred at their local origins, with a unit edge length or diameter and a unit cylinder height before scaling.

Object IDs are unique within a scene and survive edits and round trips. A parent ID must refer to another object in the same scene. Validation rejects cycles, dangling parents, duplicate IDs, extra fields outside the schema, unsupported geometry and non-finite numbers. Imports allow up to 512 KiB of UTF-8 JSON, 256 objects and 32 hierarchy levels. Edits that would push a scene over the JSON size limit are rejected. Each local transform axis accepts positions from −1,000 to 1,000 m, rotations from −20π to 20π rad and scales from 0.001 to 1,000. Camera field of view is bounded to 15–100°.

Colour fields use six-digit hexadecimal values. Material roughness and metalness range from 0 to 1. Metadata accepts bounded JSON values. The editor recognizes `referenceSurface: true` as a pointer interaction hint. Physics and simulation fields are reserved data for a future solver.

## Current scope and future work

The milestone edits primitive scenes with a limited material model and a perspective camera. WebGL is required for viewport rendering, and a fallback message appears if it cannot initialize. Rendering uses capped pixel density and bounded shadow maps. Device and driver performance vary.

Transform gizmos and object and material authoring are natural extensions of the existing edit history. Larger worlds would benefit from adaptive rendering and additional camera controls.

Future physics can read validated body parameters from the scene graph and advance Rapier at an independent fixed time step. Future natural-language features can compile requests to structured scene data for the same validator before construction or editing. Both systems can build on the scene contract without coupling their logic to React or Three.js.
