# Creator Studio implementation and verification

> Historical milestone on `work/simulate-creator-studio`. See the [current architecture and model setup](ENGINEERING.md) and [release test report](RELEASE_VERIFICATION.md) for subsequent changes.

The review branch `work/simulate-creator-studio` is based on `PREDATORUN/souvix-simulate` at `feat/day-01-foundation` commit `47de7ca`. That was the latest branch with the functional editor. The baseline passed its production build and all 75 existing tests. The original editor remains available at `?classic`. No merge is part of this change.

## Delivered

- A responsive Home, Studio, Explore, My Projects and Settings. The original layered logo, locally hosted fonts and pastel design system carry through light and dark modes.
- A local prompt compiler, 25 scientific models with declared assumptions, an editable assembly animation, a projected 3D/2D viewport, measurement and free-body tools, three workspace modes and a keyframe timeline.
- Local autosave and fallback revisions, portable JSON, fragment links, standalone sampled HTML, graph CSV, PNG and branded video generation. See the [capability matrix](CREATOR_STUDIO.md) for limits and the [setup guide](../README.md) to reproduce the checks.

## Numerical results

The [model tests](../tests/models.test.ts) exercise every registered model at 13 time samples, check finite quantities, reject bad parameters and check model-specific references. The comparisons below use the raw solver outputs before display rounding.

| Reference | Expected result | Outcome |
| --- | --- | --- |
| Smooth 2 kg and 3 kg blocks with 10 N on the first | 2 m/s² acceleration and 6 N contact | Passed |
| 20 m/s launch at 45°, gravity 10 m/s² | 40 m range, 10 m peak, √8 s flight | Passed |
| 1 m pendulum under 9.81 m/s² released at 0.1° | Approximately 2.00607 s per cycle | Passed |
| Equal 1 kg masses at 2 and −1 m/s, perfectly inelastic | Final speed 0.5 m/s and 2.25 J lost | Passed |
| 12 V across 4 Ω and 12 Ω in parallel | Equivalent resistance 3 Ω and total current 4 A | Passed |
| 500 nm, 0.5 mm separation, screen distance 2 m | 2 mm fringe spacing | Passed |

Further checks cover projectile, oscillator and orbital energy, momentum, friction thresholds, total internal reflection, infinite image distance, wave cancellation, derivatives, unit conversion and rejection of invalid scene data. The tests check specified idealizations and reference cases. They do not establish accuracy beyond the documented assumptions.

## Build and media

A clean installation with Node.js 24.22.3 and npm 11.19.1 passed. TypeScript, Vite production bundling and all **150 Vitest tests across seven files** passed. npm reported the esbuild install script notice and Rollup stripped misplaced purity annotations in Zod. Neither prevented the build.

The export workflow ran against the production build using headless Chromium 156 on Linux. It cancelled a render, restarted, played videos in the browser, downloaded the files and used FFmpeg and ffprobe 7.1.5 to check their contents. Each short video matched its declared codec, dimensions, rate, frame count and 0.5-second duration. The checker decoded every frame, looked for the wordmark's dark backing, light text and lavender emblem inside the safe margin, and checked for scene motion outside the reserved strip.

| Download | Dimensions | Frame rate | Frames | Outcome |
| --- | --- | --- | --- | --- |
| Landscape MP4, AVC | 1280 × 720 | 30 | 15 | Passed |
| Portrait WebM, VP9 | 720 × 1280 | 60 | 30 | Passed |
| Square MP4, AVC | 1080 × 1080 | 30 | 15 | Passed |
| Landscape MP4, AVC | 3840 × 2160 | 30 | 15 | Passed |
| Portrait PNG from 360 px view | 1080 × 1920 | — | 1 | Passed |

## Browser verification

The production build passed at **360 × 800**, **768 × 1024**, **1024 × 768** and **1440 × 920**, with no page or console errors recorded in the navigation suite. The [Chromium workflow](../scripts/studio-checks.mjs) uses separate browser contexts. It checks all five routes, back and forward, theme switching, previews, prompt clarification, generation, edits, undo/redo, measurements, graph inspection, baseline comparison, camera projection, free-body mode, playback, stepping, focus, keyframes and reopening saved state. It also exercises project actions, search, copied links, malformed and valid imports, manual transforms, duplication, deletion and reference images.

On desktop the suite additionally checks website configuration, CSV, the classic editor return link and the downloaded standalone HTML with network requests blocked. It corrupts a disposable IndexedDB current revision and confirms one project is restored from its backup. Six Home/Studio round trips left one viewport canvas and **317,520 bytes** of additional JavaScript heap after forced collection. This short regression check leaves long-term memory stability untested.

An additional production browser pass opened every Explore dialog and checked for drawn content in all 25 scientific examples and the separate manual flywheel animation.

Two longer MP4 examples were also downloaded with editable JSON. ffprobe reported 1920 × 1080 AVC at 30 fps for the projectile (3 seconds, 90 frames) and flywheel (6 seconds, 180 frames). Decoded frames at 1.4 s and 3 s respectively showed the expected scene and embedded brand.

## Release considerations

- No official website address was verified. Every video includes the SOUVIX SIMULATE mark. Configure `VITE_SOUVIX_WEBSITE` or enter a verified HTTPS address in Settings before public release. The address field was tested with a reserved example URL in a disposable browser context. The downloaded samples contain only the brand.
- Urbanist substitutes for Rany because web redistribution rights for Rany could not be established. STIX Two Math is bundled for equations.
- The prompt engine supports a bounded English grammar and a single registered solver per project. No remote AI service or image interpretation is configured. Guides, visual objects and keyframes cannot affect the computed experiment. Scientific positions, forces and graphs depend on the specific model.
- Software projection, object sizes, shading and force arrows are illustrative. Check numerical values in the Inspector. Timeline extensions hold the last model state, and sampled graphs can alias fast signals. HTML exports are sampled presentations. Projects and preferences are local. No public hosting or cloud project storage was provisioned.
- Chromium viewport emulation covers responsive layouts and some touch settings. Physical devices, Safari, Firefox, screen reader compatibility, long exports, exhaustive codec and frame-size combinations, and extended memory profiling remain unverified.
