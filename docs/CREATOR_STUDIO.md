# Creator Studio architecture and capabilities

> Historical milestone on `work/simulate-creator-studio`. See the [current architecture and model setup](ENGINEERING.md) and [release test report](RELEASE_VERIFICATION.md) for subsequent changes.

## A project from prompt to playback

The application loads the default Studio shell or the original editor in `src/main.tsx`. Hash navigation selects Home, Studio, Explore, My Projects and Settings. Studio, Explore, project tools, the Day 1 world bridge and media encoder load on demand. The classic editor continues to use its own scene store, Three.js renderer and compiler. The new source is in [src/studio](../src/studio/).

1. **Describe.** `Composer.tsx` calls `compiler.ts` for a bounded English grammar. It resolves model names, unit-bearing numbers, supported synonyms, display options, simple visual primitives and edits. It can ask for a model choice or reject invalid inputs. The grammar is deterministic and incomplete. Verify the interpreted values in Edit. An unrelated new model opens a separate project. Some room and furniture prompts use the existing `compileWorld` through `bridge.ts`. No generated code, arbitrary function evaluation or remote inference runs in Studio.
2. **Validate.** `types.ts`, `science.ts` and `project.ts` define two versioned, strict Zod contracts. A `simulate` v1 project contains a nullable `scientific` v1 scene, independent visual objects, camera, material overrides, lighting, background, labels, overlays, caption, timeline, export settings and optional reference. A scientific scene specifies the model ID, typed entities, relationships, parameters and assumptions. The registered model owns units, equations, solver method, bounds, time scale, topology and assumptions. Validation checks identities and constraints and reinstates authoritative assumptions. A change to solver semantics requires a schema or model revision to preserve playback.
3. **Compute.** Each model's `compute(scene, seconds)` returns a frame of quantities with units, equations, vector sources, points, paths, diagram geometry and optional plots. Only inputs are saved. Positions, forces, energies and other calculated data are recomputed at the requested time. Quantities vary by model. Missing or undefined values display as a dash. A scene has one solver. Combining unrelated models, arbitrary constraints and general rigid-body interactions is outside the registry.
4. **Compose.** `sample` interpolates camera, background, light, caption coordinates and colors, and manual object poses. Discrete changes such as caption text and material apply at the key. Only manual object IDs are accepted in transform tracks. The `Look` style controls affect drawing. Measurements come from `frameAt`, independent of style, camera or hand-authored poses.
5. **Draw.** `projection.ts`, `solids.ts`, `renderer.ts` and `overlays.ts` implement a software 3D camera, projection, shaded primitives, hit testing and annotations on Canvas 2D. A weak cache of scene bounds and samples keeps framing steady. The viewport caps pixel density and dimensions. Explore suspends offscreen animations. Rendering sorts solids by depth and uses approximate lighting. Intersecting or transparent objects may occlude imperfectly. Printed values carry units. Most glyph dimensions and arrows are schematic and force arrows encode direction, with magnitudes labeled. Vector addition preserves component scale. Free-body mode isolates one body's force vectors where available.
6. **Record.** `encoder.ts` draws each frame afresh at time `i / fps`, composites the video watermark on the same canvas, and passes it to Mediabunny and the browser encoder. Frame count is the ceiling of duration times FPS. Video length can exceed the requested duration by less than one frame. Export is silent. Preview speed never changes file timing. The dialog checks codec support, shows progress, cancels jobs, revokes object URLs and releases temporary surfaces.

## Model matrix

All 25 entries below calculate their displayed measurements. The study guide exposes each model's assumptions. The interval column uses **timeline seconds**. Static diagrams can still have camera and visual animation. A longer timeline holds the solver's final state. A shorter one samples only its opening interval. See the [model definitions](../src/studio/models/) for defaults and numerical limits and the [independent checks](../tests/models.test.ts) for reproducible examples.

| Model ID | Calculation and scope | Interval |
| --- | --- | --- |
| `motion` | Constant acceleration along one axis, net force, velocity and energy | 6 s |
| `projectile` | Uniform gravity, launch angle, initial height and speed, first impact, no drag | 5 s |
| `free-fall` | Release from rest in uniform gravity, stops at ground contact | 5 s |
| `two-blocks` | Two touching masses on a smooth table, constant horizontal push on A, contact pair | 4 s |
| `incline` | One block, Coulomb static and kinetic friction, uphill force, possible stop or reversal | 5 s |
| `atwood` | Two masses released from rest, ideal fixed pulley and inextensible rope, limited by clearance | 3 s |
| `collision` | One central impact in 1D with coefficient of restitution from zero to one, momentum and energy loss | 4 s |
| `pendulum` | Nonlinear pendulum released from rest. Fourth-order Runge–Kutta with a dimensionless step ≤0.015 and an arithmetic-geometric mean period for phase reduction | 8 s |
| `spring` | Undamped horizontal Hooke oscillator released from rest | 8 s |
| `circular` | Uniform circular motion and net inward force | 6 s |
| `rotation` | Uniform solid disk about a fixed axle, constant torque | 6 s |
| `orbit` | Elliptical two-body Kepler motion about the barycenter, gravitational field at satellite, Newton iteration for eccentric anomaly. Each second represents 300 s | 20 s |
| `planets` | Two noninteracting circular test-particle orbits around a fixed star. Eight seconds per Julian year | 16 s |
| `wave` | One-dimensional nondispersive transverse, longitudinal, superposed or standing waves. Longitudinal spacing is illustrative | 6 s |
| `snell` | One plane interface, reflection, refraction and total internal reflection. No intensity calculation | Static |
| `lens` | Thin convex or concave lens, paraxial ray construction, signed magnification and image distance, parallel rays at the focal point | Static |
| `interference` | Equal coherent point slits, far-field small-angle fringes without a diffraction envelope | Static |
| `charges` | Two vacuum point charges, Coulomb forces, sampled field directions and midpoint field | Static |
| `circuit` | Ideal DC source, one resistor or two in series or parallel, current, resistance and power | Static |
| `magnet` | Axial field of a circular current loop in vacuum | Static |
| `function` | Sine, cosine, square, cube and identity with amplitude and offset, analytic tangent and signed integral from zero | 8 s |
| `helix` | Parametric helix with radius, turns, height and arc length | 6 s |
| `surface` | Saddle, paraboloid and radial ripple, probe and cross section | Static |
| `vectors` | Cartesian addition, magnitude, dot product, included angle where defined | Static |
| `geometry` | Regular polygon or right prism, area, perimeter and volume | Static |

## Workspace and distribution matrix

| Area | Implemented behavior | Boundaries |
| --- | --- | --- |
| Prompt compiler | Try “two blocks of 2 kg and 3 kg pushed by 10 N”, “set gravity to 10”, “show a free-body diagram of block B”, “a 75 cm pendulum” or “plot sin(x)”. Select a shape and try “move it up 50 cm” or “rotate it by 30 degrees”. | Explicit vocabulary and compatible unit conversion. Use parameter names for ambiguous quantities. Unsupported physics and arbitrary expressions need a different model. Review any default values. |
| Manual composition | Boxes, spheres, cylinders and rings. Drag to translate, rotate or scale, use Shift for depth, or edit numeric properties. Duplicate, delete and reset. | Up to 50 visual objects. No collisions or inferred physics. The flywheel assembly and Home illustrations demonstrate motion only. |
| Camera and workspace | Perspective orbit, orthographic 2D, pan, zoom, reset, grid, axes, labels, vectors, trails, graphs, focus and fullscreen. Resizable side docks can swap or collapse. Narrow screens use bottom sheets. | Native fullscreen depends on browser support. Focus mode is the fallback. Some layers apply only to specific models. Labels can be omitted to prevent overlaps. |
| Educator | Edit parameters, inspect measurements, use step-by-step Study text, toggle equations, show available free-body diagrams, step and present. | Lessons and equations are authored per model. |
| Creator | Camera composition, one caption, label visibility, lighting, matte/metal/glass finishes, background, Pastel, Laboratory, Cinematic, Blueprint and Monochrome looks. | Add a key, move the playhead, then change a tracked property to create the next key. Up to 120 keys and 0.1–120 seconds. Text and visibility step at keys. No audio track. |
| Research | Select a dynamic metric, inspect graph samples, export CSV, pin a same-model comparison and edit parameters. Save the configuration as JSON. | A pinned baseline and undo history are session state. Reopen a saved project to replay from zero. Plots sample finite intervals and can miss rapid changes. These educational models have no external scientific certification. |
| References and imports | PNG, JPEG and WebP guides up to 1,490,000 bytes, Studio JSON up to 8 MiB, original editor v1 JSON up to 512 KiB. | Guides are visible in the editor and included in editable JSON. No image inference. The bridge composes parent transforms and flattens visible geometry, excluding reference surfaces. Materials, camera and plane thickness are approximations. Studio limits still apply. |
| Local projects | Create, rename, duplicate, filter, search, confirm deletion, import and export. IndexedDB stores a current and previous revision per project. Corrupt records fall back to the previous valid revision or are skipped with a warning. | Browser and origin specific. No remote backup, sync or collaboration. A later save timestamp wins. Avoid concurrent edits in multiple tabs. Saved preferences use localStorage. |
| Explore and links | Curated examples with interactive previews, open, remix and share. URL-safe base64 payloads in `#share=` open as independent local copies. | 12,000 payload characters maximum. Some messengers truncate long URLs. Reference images are excluded. Recipients can read titles, captions and parameters. Share only non-sensitive work and use the deployed origin for remote recipients. |
| Standalone HTML | Download a self-contained 864 × 486 sampled presentation. Play, scrub, inspect recorded metrics and retrieve editable JSON. | Up to 120 snapshots at about eight samples per second or fewer. The presentation omits image references. Parameter editing requires Studio. |
| PNG and video | PNG at playhead. Landscape 16∶9, portrait 9∶16 or square, short side 720, 1080 or 2160 pixels. MP4/AVC and WebM/VP9 or VP8 at 30 or 60 fps where supported. | HTTPS or localhost, device codecs and available memory determine support. 4K means 3840 × 2160 in landscape. All videos have an embedded branded mark with a configurable HTTPS address. Preview before sharing. |

## Storage, safety and interaction

Use Space to play or pause, arrows to step, F for focus, Ctrl/⌘+Z to undo, Ctrl/⌘+Shift+Z to redo, Ctrl/⌘+D to duplicate and Delete to remove a visual object. The last 40 editor changes are available during a Studio session. The inspector supplies text and numbers alongside the rendering. Settings includes dark mode and quality controls. Decorative animation respects reduced motion. Simulation playback and export remain user-controlled.

Project files and links are data. Validation rejects unknown fields, invalid versions, non-finite parameters, dangling references and manual transform keys targeting solver bodies. Imported projects get new local IDs. The offline player escapes the embedded JSON and builds text using DOM text content. No service receives the scene. Use JSON as the editable backup and keep a copy outside browser storage.

## Distribution notes

The header reuses the layered symbol from this repository. The video mark uses a matching drawn emblem. Redistribution and web-embedding rights for Rany could not be verified. The UI therefore uses the open-source Urbanist variable font. Formulas use STIX Two Math. Both are bundled locally through Fontsource, with [Urbanist](../public/fonts/urbanist-OFL.txt) and [STIX](../public/fonts/stix-two-math-OFL.txt) license texts included in the build.

The encoder uses unmodified [Mediabunny 1.66.8](https://www.npmjs.com/package/mediabunny/v/1.66.8), available under the Mozilla Public License 2.0. The npm package includes the corresponding source and license. Keep the distribution notices with hosted builds.
