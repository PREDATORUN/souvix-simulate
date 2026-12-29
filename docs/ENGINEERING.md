# Engineering SOUVIX SIMULATE

This guide follows a request from the text box to an exported frame. It covers the 2.0.0 application on `release/reality-compiler-2`. The app version is separate from the saved project and scientific scene formats. See [verification](RELEASE_VERIFICATION.md) for the exact test setup, results and remaining gaps.

## Start with an experiment

Use Node.js 24 and npm 10.5.1 or newer. From the repository root run

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Visit [Studio](http://127.0.0.1:4173/). For fast changes to source files use `npm run dev`. The production build also generates the service worker, icons, previews, library and individual pages. Opening an HTML file directly from disk skips the server context that the app needs.

1. With **Local compiler** selected, enter “Compare a 2 m pendulum on Earth and the Moon”. Inspect the two gravity values, 9.81 and 1.62 m/s². Both swings start together. At the same amplitude, the Moon period divided by the Earth period is √(9.81 / 1.62), about 2.46.
2. Open a new scene with “Create three meshing gears”. Follow with “Add another gear with 36 teeth”. Inspect the fourth shaft and undo. The same mechanism keeps its identity. At 12 rpm on an 18-tooth driver, the fourth shaft runs at −6 rpm.
3. Try “A hill landscape with a pavilion and 12 columns”. Replace the floor with marble, move a column, then change the camera. These are visual operations. The building has no load-bearing calculation.
4. To try inference, follow the next section. Ask for a playground swing with ropes 2.4 metres long, verify the proposed length and angle, and choose **Apply scene**. Change the length in a follow-up. The solver recomputes the period from the edited parameters.

## Connect a model

The default compiler runs in the app. It needs no model or account. Choosing a provider is an explicit per-browser preference. The release contains no weights, API credential, hosted service or background scan of local ports. Free local inference still uses disk, RAM, CPU or GPU, and electricity.

### Cloud preview with AI

When a private Codex HTTP preview serves the app with a model, **AI settings** lists **Cloud AI · llama.cpp**. Select it, choose **Test connection**, then **Use provider**. Prompts and relevant scene context go to the same Cloud workspace through the preview origin. Standalone and standard static builds do not include an inference server. A loopback server address in the Ollama or llama.cpp option belongs to the device running your browser.

Run the production build first. From the repository root, use the verified binary and weights described below.

```sh
node scripts/preview-ai.mjs /path/to/llama-server /path/to/Qwen3-0.6B-Q4_K_M.gguf
```

Use this launcher only on a private preview. It serves the production build on port 4173 and binds llama.cpp to loopback port 11435. The application accepts model discovery and a bounded structured planning call. The preview platform supplies access control. To check real inference through the UI, run `LIVE_AI=cloud npm run test:browser:release` while the launcher is running.

### llama.cpp on the same computer

This is the path exercised with real weights. Use a current [llama.cpp release](https://github.com/ggml-org/llama.cpp/releases) for your OS, with `llama-server` on PATH. The test used build b12892 on Linux x64. Save the [Qwen3 0.6B Q4_K_M GGUF](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/50968a4468ef4233ed78cd7c3de230dd1d61a56b/Qwen3-0.6B-Q4_K_M.gguf) in your current directory, outside the Git checkout. The test file's SHA-256 was `ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a`. Run this command in a separate terminal.

```sh
llama-server -m Qwen3-0.6B-Q4_K_M.gguf --host 127.0.0.1 --port 11435 -c 8192 -t 2 -ngl 0 --parallel 1 --reasoning off --alias qwen3-0.6b
```

1. Leave the server running. Check `curl http://127.0.0.1:11435/v1/models`. The list should contain `qwen3-0.6b`.
2. Open **AI settings** beside the Studio prompt. Select **llama.cpp**, address `http://127.0.0.1:11435`. Do not append `/v1`. Choose **Test connection**, select the detected model and check **Simulation inputs only · small models**. Choose **Use provider**.
3. Focused mode constrains the model to one registered solver or the selected experiment's parameters. Use explicit digits and units. For objects, multiple experiments, questions or presentation controls, uncheck the box, retest if needed and apply. A larger instruction-tuned model with good structured output is preferable for complex plans. This small CPU model can miss objects, infer poor sizes or select an irrelevant reading.
4. Check for **AI** on the proposal, inspect the scene data and apply or dismiss it. **Connected** means the configured model was found. The first generation may still load weights or fail. A server can list models without supporting the required schema dialect.
5. Switch to **Local compiler** to disable model requests. Stop the server with Ctrl+C. Keep the server on loopback, restrict browser origins where supported and avoid untrusted sites while a permissive local inference server is running.

### Ollama

Install [Ollama](https://ollama.com/download) and start the app or run `ollama serve`. In a separate terminal use a locally downloadable instruction model. The following is an example configuration.

```sh
ollama pull qwen2.5:3b
ollama list
curl http://127.0.0.1:11434/api/tags
```

Select **Ollama** and `http://127.0.0.1:11434`. Test, choose the installed tag and apply. If a local browser origin is rejected, stop the existing Ollama process and restart with the precise preview origin allowed. On a POSIX shell use

```sh
OLLAMA_ORIGINS=http://127.0.0.1:4173,http://localhost:4173 ollama serve
```

For a managed service, set the variable on the service and restart it. Test with the browser as well as curl, since curl does not enforce browser origin restrictions. The adapter uses [Ollama's documented API](https://github.com/ollama/ollama/blob/main/docs/api.md) and [structured outputs](https://docs.ollama.com/capabilities/structured-outputs). Its transport was tested with controlled responses. A local Ollama installation was not available for live validation.

### Browser AI and tablets

Choose **Browser AI · on device**, then **Check and prepare model**. The [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) must report an available or downloadable model. A user gesture can initiate a browser-managed download with progress. Use provider after preparation. Sessions use [structured output constraints](https://developer.chrome.com/docs/ai/structured-output-for-prompt-api) and are destroyed after the request. Availability depends on browser, platform, device resources and policy. The test browser reported unavailable.

On Android, start with the deterministic editor, Economy viewport quality and a short 720p export. A model may run on another trusted computer behind a private HTTPS gateway with an appropriate origin policy. Loopback always refers to the device running the browser. A tablet's `127.0.0.1` cannot reach a desktop server. Avoid exposing an unauthenticated model port on a LAN or the public internet. This client omits credentials and cannot connect to gateways requiring cookies or bearer tokens. Local network permissions and mixed-content policy can also block requests. An HTTPS site does not itself supply inference.

### Why these providers

| Option | Decision and practical cost |
| --- | --- |
| llama.cpp | Quantized GGUF, CPU support, model list and schema-constrained responses through the [server API](https://github.com/ggml-org/llama.cpp/tree/master/tools/server). Permits a small, separately installed runtime. |
| Ollama | Local model management and an alternative HTTP adapter. Model quality and available memory determine useful context size. |
| Browser Prompt API | Uses a browser-managed model where supported, with no inference server. Availability is checked on the device. |
| WebLLM or Transformers.js | Possible future adapters. WebGPU availability and large downloads vary on mobile. WASM can run some models but sustained generation consumes memory and battery. Neither runtime ships with this build. |
| Hosted APIs | No essential feature depends on a third-party account, quota or personal key. A configured server receives data and must be trusted by the user. |

## Follow a request through the code

The application uses React 19, TypeScript, Vite, Three.js, Zod and Mediabunny. Paths below are relative to [src/studio](../src/studio/) unless indicated.

| Stage | Owner | Result |
| --- | --- | --- |
| Route | [main.tsx](../src/main.tsx), Simulate.tsx | Lazy entry points for Studio, the classic editor, and public or shared players. The Studio shell owns navigation, preferences, project persistence and recovery. |
| Capture | Home.tsx, Composer.tsx, ModelSettings.tsx | Text, active project, selected identifier, playhead time, provider, cancellation signal. |
| Interpret | planner-provider.ts, inference.ts | The chosen planner returns data. Requests can produce a proposal, an explanation, a clarification or a labeled fallback. |
| Local planning | compiler.ts, local-planner.ts, landscape.ts, bridge.ts | Unit-aware commands, comparisons, geometry, visual assemblies, presentation tracks and import of classic visual scenes. |
| Validate and construct | planning.ts, arrangement.ts, composition.ts, project.ts, science.ts | Declarative edits applied to a copy. Known solver definitions own the topology and allowed values. |
| Commit | Studio.tsx, Inspector.tsx, Timeline.tsx, storage.ts | One revision, undo/redo history and an autosave under the current project ID. |
| Sample | project.ts, composition.ts, models/ | A frame of computed quantities, diagrams, paths, equations, measurements and optional plots at the requested time. |
| Present | renderer.ts, projection.ts, meshes.ts, overlays.ts | WebGL geometry and canvas layers shared by playback, the viewer and export. |
| Distribute | Export.tsx, encoder.ts, Projects.tsx, standalone.ts, Viewer.tsx, scripts/site.mjs | Local files, an editable copy, an interactive URL or a static public example. |

### Intention and evidence

`ScenePlanner.plan(text, context, signal, feedback)` returns unknown data. `planContext` captures the current selection, active models, parameter values, object names and transforms, playhead, measurements, equations and a limited set of vectors. It excludes reference image bytes, project files, undo history and provider preferences. A prompt can contain sensitive text. A remote provider sees the submitted prompt and relevant scene data. The app cannot control a provider's logging.

The browser and HTTP planners share request construction. Full planning offers a catalog of solver IDs, parameter names and units. Specialized schemas narrow the possible outputs for certain requests. In focused mode, unit-aware matching rejects unmatched numeric inputs and drops ungrounded numeric guesses for new experiments. The guard checks values. Only the user can confirm that the model matched their intent. Relative edits with no digits rely on the model's arithmetic. A full planner can infer values, so review the complete data.

For recognized scientific questions, the model selects a measurement key from the current frame. Studio looks up its numeric value and renders the solver's teaching note, assumptions and equations. Requested display layers can be enabled. The model does not compute the measurement. This method can select evidence only from available measurements. A question about an unmodeled mechanism may require a different experiment.

The HTTP adapters use `GET /api/tags` and `POST /api/chat` for Ollama, or `GET /v1/models` and `POST /v1/chat/completions` for llama.cpp. Both send non-streaming structured requests. Discovery has an eight-second timeout. A generation has a 120-second cancellation budget including a single repair attempt. The client rejects credentials and query strings in server URLs, requires HTTPS off loopback, follows no redirects, omits credentials and referrer, and limits response bytes to 512,000. Cancel interrupts fetch and prevents a late commit. A provider may still spend time finishing server-side work.

Malformed or out-of-range output can receive one bounded diagnostic for repair. A dedicated `clarify` response asks the user to resolve ambiguity before any edit. On transport failure or unresolved invalid output, Studio attempts its deterministic compiler and displays the reason. If that fails too, the editor shows an error or choices. Applying a reviewed proposal is explicit. The source label distinguishes inference from deterministic interpretation.

### Plans, safety and state

A full request can use a compact reply. This example requests a simulation with one input and an overlay.

```json
{
  "model": "pendulum",
  "parameters": { "length": 2.4 },
  "overlays": [{ "key": "graph", "visible": true }]
}
```

`normalizeReply` expands the shorthand into an experiment with a generated ID, label, offset, presentation scale and color. Missing parameters come from the registry. The single experiment can become the primary scene, which retains native entity IDs such as `bob`. A revision can instead target that experiment directly.

```json
{
  "edits": [{ "id": "primary", "parameters": { "length": 1.2 } }],
  "camera": { "yaw": 0.7 },
  "overlays": [{ "key": "vectors", "visible": true }]
}
```

1. `decodeReply` parses JSON, optionally removing a reasoning prefix and code fences. The wire schema helps the model generate a small subset of possible plans. Strict local Zod contracts check the complete data even if the provider ignores the wire schema.
2. `applyPlan` validates the plan, clones the previous project and applies only named changes. A numeric edit merges values into the referenced experiment. A visual edit retains its ID and updates relevant keyed poses. Replacing a model through the local editor can create a separate project. A failed AI request cannot silently use fallback to replace an existing project.
3. `validateScientific` checks the exact parameter set, bounds, options, entity and relationship definitions, and model-specific constraints. Solver assumptions are restored from source. `validateProject` checks namespaced identities, parents, transforms, hierarchy depth, surface dimensions, track times and the rendering budget. Code, arbitrary URLs and unknown object keys are outside the plan contract.
4. Studio validates the proposed result and samples a frame before persisting it. Undo retains up to 40 earlier revisions in memory. A new edit clears redo. The local compiler can chain up to eight clauses separated by “then” or a semicolon. A failed clause prevents the whole proposed edit from committing. There is no persistent chat transcript. The current project is the memory for subsequent edits.
5. A version 1 project supports the original single scientific scene and manual objects. Version 2 adds a composition, geometry, hierarchy and richer visual attributes. The current limits include 160 visual objects, up to eight composition experiments, eight hierarchy levels, 120 keys, 12,000 keyed poses and a weighted geometry budget of 100,000. The budget can reject a project below the object limit. Reference images are locally bounded data URLs. Plan and file inputs cannot define new solver code.

A valid numeric input can still be a poor interpretation. Inspect the proposal, assumptions and units. The local path supports a bounded English vocabulary. An unavailable language model cannot make this path understand arbitrary requests.

## Physics and mathematics

A `Model` defines parameters, units, bounds, entities, relationships, duration, optional clock rate, assumptions, a teaching note, optional validation and a computation function. `makeScene` constructs a validated instance. `evaluate` samples model time, checks finite output and returns a `Frame`. No AI request occurs inside a solver or rendering loop.

`frameAt(project, playbackTime)` combines primary and comparison frames. The usual clock is `min(duration, playbackTime × rate)`. Extending a timeline holds the last state for finite-duration models. A periodic two-body orbit supports a custom clock. The Inspector and graph use the values with physical units. Body radii, tracks, arrow lengths and some displacements are deliberately scaled for legibility. Do not infer physical distances from screen pixels.

### New computational models

| Model | Method | Main limitation |
| --- | --- | --- |
| `gravity-system` | Direct pairwise gravity for one star and two planets, all three accelerated. Velocity Verlet in the center-of-mass frame. | Two Julian years in a plane, initially opposed radii. Eight playback seconds per year. No contact, close encounters or relativistic corrections. |
| `disks` | Two solid disks, gravity, impact restitution, rotational impulses, friction, side walls and floor. | Discrete planar approximation. Instantaneous impulses, fixed radius 0.34 m and no deformation. |
| `bridge` | Static equilibrium of one weightless cable supporting a uniform load per horizontal metre. | Equal-height towers and prescribed sag. No structural design, wind, material strength, deck bending or anchorage check. |
| `gears` | Two to five ideal external gears on fixed axes with common pitch and integer tooth counts. | Kinematic ratios. Rectangular teeth are schematic. No inertia, power loss, stress or backlash calculation. |
| `pipe` | Steady laminar pressure-driven flow and tracers along a straight circular pipe. | Fully developed incompressible Newtonian flow, constant viscosity and no slip. Rejects Re ≥ 2300. |
| `stack` | Horizontal pull on the lower block. A static-friction test selects sticking or sliding. | Smooth ground, no tipping and an effectively infinite support. |
| `cooling` | Uniform sample exchanging heat with a constant-temperature environment. | Constant coefficient, no internal temperature field or phase change. |
| `reaction` | Irreversible, first-order one-to-one conversion A → B. | Ideal, isothermal, well-mixed, constant volume. No mechanism, reverse reaction or molecular dynamics. |

**Gravity.** For a pair separated by **r** = **r**ⱼ − **r**ᵢ, body i receives acceleration Gmⱼ **r** / |**r**|³. The opposite contribution to j uses mᵢ. Initial circular two-body velocities are shifted to zero total momentum. At each step, kick the velocity for half a step, drift the position for a full step, recompute accelerations and finish the kick. The solver uses 2,048 steps per Julian year in SI units, with 1 AU = 149,597,870,700 m and G = 6.67430 × 10⁻¹¹ m³ kg⁻¹ s⁻². The outer initial radius must be at least 1.45 times the inner one. A separation below 0.05 AU raises an error. Inspect total energy and angular momentum to assess drift. The independent circular `planets` model remains available.

**Contact.** The disk integrator updates velocities before positions at 480 Hz and performs four sequential contact passes. Overlap correction is weighted by inverse mass. For closing normal velocity vₙ, Jₙ = −(1 + e)vₙ / (1/m₁ + 1/m₂). A fixed wall contributes zero inverse mass. The tangent impulse accounts for I = mR²/2 and is limited by |Jₜ| ≤ μJₙ. Low-speed contacts below 0.045 m/s use zero normal restitution to reduce chatter. Penetration correction and time discretization can change energy. For the stacked blocks, the candidate sticking acceleration is F/(mₐ + mᵦ). Above μₛg the top receives kinetic friction μₖmₐg. The lower block receives the opposite force.

**Random access.** Both numerical solvers cache a snapshot every 16 fixed steps in a WeakMap associated with the scene and parameter signature. Seeking restores a copy of the nearest earlier checkpoint and integrates the remainder. A partial display step never alters the cache. Replaying, seeking backwards and exporting at a different frame rate therefore use the same integration grid.

**Statics and kinematics.** In a horizontal span L under load w, symmetry gives vertical reaction wL/2 per support. Horizontal tension H is constant. Integrating H y″ = w and applying midpoint sag d gives H = wL²/(8d). The largest resultant tension is √(H² + (wL/2)²). In an external gear pair, equal tangential speeds imply ω₂ = −ω₁N₁/N₂. Each additional shaft reverses direction. An intermediate idler changes direction without changing the magnitude of the end ratio.

**Flow and decay.** With pressure drop Δp, dynamic viscosity μ and radius R, u(r) = Δp(R² − r²)/(4μL). Integrating over the area gives Q = πΔpR⁴/(8μL). The centerline speed equals twice the mean speed. Re = 2ρRū/μ. Tracers wrap at the inlet. For cooling, T(t) = Tₐ + (T₀ − Tₐ)exp(−kt). For reaction, A(t) = A₀exp(−kt) and B(t) = A₀ − A(t). Both deviations halve at ln(2)/k. These two displays run five physical seconds per playback second.

### Existing model families

The [original calculation matrix](CREATOR_STUDIO.md#model-matrix) describes the original 25 model IDs and their intervals. Their implementations remain in [models](../src/studio/models/).

| File | Physical or mathematical basis |
| --- | --- |
| translation.ts | Constant acceleration, projectile range and first ground impact, free fall, pushing blocks, an incline with Coulomb friction, an ideal Atwood pulley, and one-dimensional impact with momentum and restitution. |
| dynamics.ts | A pendulum solving θ″ = −(g/L)sin θ by fourth-order Runge–Kutta in scaled time, with an arithmetic-geometric mean period. Hooke oscillation, uniform circular motion, rotation, a barycentric two-body orbit and independent circular planetary orbits. |
| fields.ts | Linear waves with k = 2πf/v, Snell refraction and total internal reflection, paraxial lens imaging, far-field double-slit fringes, Coulomb superposition, ideal resistive DC circuits and a loop's on-axis magnetic field. |
| mathematics.ts | Analytic curves, derivatives and integrals for listed functions, helix length, sampled surfaces, vector addition, regular polygons and prisms. |

Comparisons namespace entity and measurement keys. Pendulums share a length scale, and projectiles share a trajectory scale. The explicit wave coupling sums two transverse displacements in the same nondispersive medium. Side-by-side experiments otherwise evolve independently. Unrelated visual objects do not exchange forces with experiments. A mechanical drawing and an engineering analysis have different assumptions and capabilities.


## Creating, editing and rendering a world

**Hierarchy.** A manual object has an ID, optional parent, local position, Euler rotation in degrees, scale and visual properties. The camera yaw and pitch use radians. For each node, `worldMatrices` multiplies the parent world matrix by its local translation, rotation and scale. A child follows its parent while retaining its local pose. The solver separately owns its scientific entities. A display material such as metal does not specify density, stiffness or friction.

**Construction.** Use the primitive, group, lathe, tube, surface and text contracts in `composition.ts`. `local-planner.ts` builds reusable assemblies, comparison runs and animations. `landscape.ts` samples a 37 × 37 elevation field from smooth trigonometric functions. The pavilion has a separate parent, paired columns, foundation, floor and roof. The terrain height tapers toward the footprint. `arrangement.ts` places simple model-planned parts by translating one center by half the sum of both bounding sizes along the requested axis. It handles explicit two-part order when the model reverses a pair. This is a layout rule. It does not create a persistent rigid joint or perform mesh-level collision detection. Use a parent transform to move the group.

**Formula safety.** `formula.ts` accepts numbers, x, z, π, arithmetic, parentheses and a short list of mathematical functions. Bounds on length, tokens, nesting and sampled values keep evaluation finite. The parser constructs arithmetic functions without executing input as JavaScript. A sampled analytic surface has fixed topology.

**Navigation.** Drag blank space to orbit, right-drag or use two fingers to pan, and use the wheel or pinch to zoom. Drag a visual object to move it. Shift-drag changes depth. The Inspector supports numeric transforms. The side panels collapse and can be resized on wide displays. A phone uses compact controls. Space toggles playback, arrows step frames and F toggles focus. Use Ctrl or Command with Z for Undo and add Shift for Redo.

**Animation.** Add an initial key, move the playhead and edit camera, light, caption or visual properties. `sample` interpolates continuous values between snapshots. Discrete properties change at keys. Parametric motion comes from the solver clock. An orbit or assembly animation merges into existing tracks, and a duration edit rescales key times. Scrubbing, preview speed and output FPS change when the project is sampled. They do not change the underlying equations.

**Rendering and resource use.** `Stage.tsx` handles interaction. `renderer.ts` projects the frame and overlays, and `meshes.ts` draws 3D visual geometry using Three.js, directional shadows, ambient lighting and procedural finishes. A mesh is reused by ID when geometry and material allow it. Geometry signatures are cached and unused resources are disposed. Renderer disposal releases buffers, materials, textures and shadow resources. The software fallback sorts triangles. Occlusion, detailed textures and shadows can differ from WebGL. Preview quality affects rendering cost. Start in Economy mode when power or memory is constrained. Histories, validation and snapshots still require work proportional to project size.

## Persistence, export and distribution

| Output | Contents and trade-offs |
| --- | --- |
| Autosave | IndexedDB `souvix-simulate` stores a current and previous revision in one transaction per project. Site data can be evicted. Clearing it or changing origin can make a project unavailable. |
| Project JSON | The validated editable project, including any attached image. Files are limited to 8 MiB on import. An imported copy receives a fresh local ID. Back up privately. |
| Graph CSV | Numeric samples for a supported graph. Use the model's axes and units when comparing results. |
| PNG | Current playhead at the selected aspect and resolution, with the SOUVIX SIMULATE mark. |
| MP4 or WebM | Silent AVC or VP9/VP8 where browser codecs permit. Each frame is rendered at i/fps with a watermark and encoded through WebCodecs and Mediabunny. The total is ceil(duration × fps). Playback speed does not affect export time stamps. |
| Interactive HTML | A standalone presentation of up to 120 sampled frames with measurements and a recoverable project copy. This file does not run a solver. |
| Interactive viewer | The recipient runs the real solver locally and can play, seek, adjust the first available numeric input, reset or remix. A share URL contains project data. |

To publish a link deliberately, open **My Projects → Options → Share link**. Use **Open interactive viewer** or copy the iframe. A plain `/#share=…` opens an editable copy. `/?viewer#share=…` opens the lightweight player and does not save the project before Remix. The payload excludes the reference image, provider settings and original project ID. It can contain captions, object names and data. URL fragments are readable by recipients, browser history and scripts on that page. They are not encrypted. There is no server-side revocation mechanism. Use a JSON file for large scenes or private transfer.

The URL stores base64url data. When supported and needed, links over 9,000 uncompressed bytes can use gzip with a `z.` marker. A share is limited to 12,000 payload characters and 512,000 bytes of decompressed data. Some messaging apps truncate long links. Large videos also use memory in the current tab. Try a shorter duration, smaller resolution or another codec if encoding fails.

### Deploy at an HTTPS origin

1. Run `npm ci`. If the production domain is known, set `VITE_SOUVIX_WEBSITE` to its HTTPS origin, up to 56 characters without credentials, query or fragment. On POSIX, `VITE_SOUVIX_WEBSITE=https://example.org npm run build` demonstrates the syntax. Substitute the real origin. With no public origin run `npm run build`.
2. Serve `dist/` at the domain root, preserving subdirectories and license files. Configure normal asset MIME types, directory index resolution and HTTPS. Use short-lived or revalidated caching for HTML and `sw.js`. Hashed assets can use immutable caching. A blanket rewrite to the root HTML would discard page-specific metadata. Keep iframe policy compatible with the intended embedding sites.
3. Check `/`, `/simulations/` and `/simulations/bridge/`. The post-build script creates a searchable catalog and one page per registry model. The initial HTML includes a title, summary, model assumptions and links for crawlers. Each page has a 1200 × 630 social image. A configured origin adds canonicals, absolute social URLs, robots.txt and sitemap.xml. Per-browser website settings affect exports only. No private project appears in the build.
4. On a secure origin, load the site once online. Wait for the service worker to install before testing offline or using the browser's install option. Its version is derived from the allowed static files and page content. It does not cache API traffic or individual user data. A new version can wait for existing tabs to close. Device policy, storage limits and browser support affect installation. Offline operation can use cached app files and a local compiler. Remote inference needs connectivity.

## Extend the system

**Add a solver.** Start with the bridge in [engineering.ts](../src/studio/models/engineering.ts). Define one stable ID, bounded parameters with units and defaults, entity IDs, constraints, assumptions, duration, and the computation. Return `base()` with geometry, at least one measurement and equation, and a useful plot for a static case. Check cross-parameter domains in `validate`. Register it in [models/index.ts](../src/studio/models/index.ts). Add English names and unit aliases in `compiler.ts`. The inference catalog and public page generator read the registry. Check Explore's expected example count. Test a known solution, a limiting case, invalid values and random access. For a change in physical meaning, version or migrate old scenes explicitly.

**Add a planner.** Implement `ScenePlanner`. Map its discovery and settings to `ModelSettings.tsx`, then adapt its response to the same restricted plan vocabulary. Honor the abort signal, bound input and output, report errors and handle the feedback argument. Keep raw provider text out of the renderer. Use a controlled adapter for error conditions and an actual model for semantic validation. A matching JSON schema alone cannot prove correct interpretation.

**Add geometry.** Extend the discriminated geometry union and validation budget first. Implement geometry creation, local bounds, selection, software fallback and disposal. Add reusable construction functions that return data, then cover transforms, serialization, undo, a view from another camera and export. A solver extension remains necessary if an object should exchange forces.

**Debug a difference.** Compare the proposed plan with the saved parameters, then inspect `frameAt` at the same playback time. If the value is incorrect, check units, model clock, assumptions and solver tests. If the value is correct but the picture differs, inspect the parent matrices, normalization, camera and overlays. For media problems, check the selected codec and inspect decoded frames independently. The [test report](RELEASE_VERIFICATION.md) lists the commands and known limits.
