# Reality Compiler 2.0 release verification

## What was tested

The working editor was on `work/simulate-creator-studio` at `624771adbdeee5c4c54171b462e317454b9a7e0b`. The default branch held the initial README. The release branch preserves the working editor and its history. The baseline had 172 passing tests. The audit found an unavailable native browser model, no live server integration, a 25-model catalog, disabled classic controls, and gaps in public playback, offline access and PNG branding. [Engineering notes](ENGINEERING.md) explain the resulting changes.

The production build was served at `http://127.0.0.1:4173/` on Linux x64. Checks used Node 24.22.3, npm 11.19.1, system Chromium 156.0.8078.79, Playwright and FFmpeg/ffprobe 7.1.5. Browser tests drove the production preview in headless Chromium with fresh storage. Dimensions and touch input were emulated.

| Check | Observed result |
| --- | --- |
| Clean install, lint, TypeScript and production build | Passed. npm reported an esbuild install-script policy notice and Rollup discarded a misplaced annotation in Zod. Neither blocked the build. |
| `npm test` | 199 tests in nine files passed. The registry suite instantiates every solver, samples 13 points across its interval, checks finite outputs, round trips the scene and rejects invalid input. |
| `npm audit --omit=dev` | Zero known production dependency vulnerabilities reported in this run. |
| `npm run test:ai` | Seven real model requests passed with llama.cpp and Qwen3 0.6B. The test asserts AI provenance and rejects local fallback. |
| `npm run test:browser:release` with `LIVE_AI=1` | Touch orbit and undo, a separate-origin iframe, viewer privacy, remix, offline playback of eight new models, a procedural pavilion and phone inference passed. |
| `npm run test:browser` | Workflows passed at 360, 768, 1024 and 1440 CSS px. Covered Study, comparisons, timeline, CSV, autosave, project management, JSON import and export, invalid import, HTML presentation, share and classic editor. |
| `npm run test:browser:compiler` | Pendulum comparison, Earth–Moon, motor assembly, molecule, projectile comparison, waves, formula surface and sculpture passed. Decoded 30 H.264 motor frames and 30 VP9 sculpture frames, checked motion and branding. |
| `npm run test:browser:export` | Cancellation, playback, download, frame counts, motion, image dimensions and branding passed. See media table below. |
| `node scripts/catalog-checks.mjs` | Search and all 33 viewer pages at 360 px passed. Checked rendered metrics, seeking, horizontal bounds, bridge span edit and reset. |
| Static metadata | A separate copy built with a test HTTPS origin had 35 distinct entries in sitemap.xml, canonical and Open Graph URLs, matching 1200 × 630 PNGs and a robots.txt sitemap reference. The normal local build omits the public domain. |
| Resource regression | After forced collection before and after six Home/Studio navigation cycles, retained JS heap increased by 318,456 bytes, below the 8 MiB guard. One canvas remained. This checks one navigation pattern and excludes native GPU allocations. |

## Live inference evidence

Used a local, CPU-only llama.cpp server b12892 on loopback with 8,192 tokens of context, two threads, reasoning disabled and the quantized Qwen3-0.6B Q4_K_M file described in [setup](ENGINEERING.md#llamacpp-on-the-same-computer). The server and model are external to the web app. The test environment used the Linux binary package `@cherrystudio/llama-server-linux-x64@0.0.12892` and five verified model byte fragments from `tripilot-model-qwen-part-1` through `-5` at `0.1.0-alpha.1`. Each fragment was checked against its provenance manifest before assembly. No weights or runtime binary are in Git or the web build.

- A 3 m pendulum produced a period of 3.5574212 s. A follow-up edit to 1.7 m preserved the scene ID and changed the period to 2.6779294 s. The measured ratio matched √(3/1.7) within 10⁻⁵. A separate 360 px browser run connected through Settings, generated both proposals, applied them and restored 3 m with Undo.
- Requests describing a playground swing and a tennis ball released from a balcony produced `pendulum` at 2.4 m and `free-fall` at 12 m. No explicit solver ID was required.
- Asking what brings the bob back selected evidence from the measured frame. Studio supplied the solver's explanation of tangential gravity. A spring follow-up changed mass to 4 kg and enabled the graph.
- A cone roof on a cylindrical tower produced a red cone above a yellow cylinder. The test checks both the order and the common face height.

Early trials exposed invented inputs, an incorrect verbal explanation of the pendulum, duplicated parts and reversed spatial order. The final implementation constrains focused numeric inputs, looks up solver evidence for recognized analysis requests, and enforces explicit two-part placement in the layout path. Other prompts can still give incomplete, misleading or invalid proposals. Review them before applying. These seven cases are regression examples. They cannot establish model accuracy on arbitrary language.

Ollama request construction and error handling were exercised with controlled responses. Chromium's native Prompt API returned unavailable. Live inference was verified only with llama.cpp. There was no physical Android, Safari, iOS or other GPU/encoder matrix in this run.

## Scientific checks

| Reference or invariant | Observed check |
| --- | --- |
| Projectile with speed 20 m/s, 45° elevation and g = 10 m/s² | 40 m range and 10 m peak. |
| Gravity system with outer mass 10²⁷ kg | At 50 sample times over two years, relative energy error below 10⁻⁶ and angular momentum error below 10⁻¹¹. Random seeking matched evaluation from a fresh scene. |
| Equal disks with horizontal velocities +2 and −2 m/s and no gravity, friction or initial spin | An elastic collision exchanged velocities and retained 4 J. A perfectly inelastic collision reduced kinetic energy to zero. A separate friction case reached the rolling condition. |
| 100 m bridge, 10 m sag, 80 N/m | H = 10,000 N, vertical reaction 4,000 N and peak tension √(10,000² + 4,000²) N. |
| Five-gear train with 12-tooth driver at 20 rpm | A 24-tooth second gear ran at −10 rpm, a 30-tooth fifth at +8 rpm. Fractional teeth were rejected. |
| Pipe with doubled radius within the laminar domain | Flow increased by a factor of 16. Peak speed was twice the mean. A case beyond the Reynolds guard was rejected. |
| Cooling and first-order reaction at ln(2)/k | Temperature difference halved for both heating and cooling. Reactant concentration halved and A + B remained constant. |
| Stacked blocks with 2 kg and 3 kg, g = 10, μₛ = 0.4, μₖ = 0.2 | At 20 N both accelerated at 4 m/s². At 22 N the upper and lower accelerations were 2 and 6 m/s². |

These are equation, numerical and regression checks under stated assumptions. They do not certify designs or establish agreement with physical measurements for all parameter ranges. The bridge is static, the disk simulation is approximate, fluid flow is laminar, and visual geometry remains illustrative. See [the model guide](ENGINEERING.md#physics-and-mathematics).

## Export evidence

The projectile test used 0.5 s clips and inspected downloaded pixels independently with FFmpeg. A separate PNG check decoded the current frame.

| Format | Resolution | Frames | Check |
| --- | --- | --- | --- |
| MP4 AVC | 1280 × 720 | 15 at 30 fps | Brand and motion passed |
| WebM VP9 | 720 × 1280 | 30 at 60 fps | Brand and motion passed |
| MP4 AVC | 1080 × 1080 | 15 at 30 fps | Brand and motion passed |
| MP4 AVC | 3840 × 2160 | 15 at 30 fps | Brand and motion passed |
| PNG | 1080 × 1920 | One still | Brand and dimensions passed |

Short exports do not establish long-video memory capacity on mobile. Encoder availability depends on the browser and platform. No public website was configured and the exports used the wordmark alone.

## Reproduce

Install Node and npm as described in the [README](../README.md). Install FFmpeg and ffprobe. Use a Chromium build with AVC and VP9/VP8 encoding support. If necessary, set `CHROMIUM_EXECUTABLE_PATH` or run `npx playwright install chromium`.

```sh
npm ci
npm run lint
npm test
npm audit --omit=dev
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Leave the preview running. Start the [local model](ENGINEERING.md#connect-a-model) in another terminal. Then, from the repository root, run

```sh
export STUDIO_URL=http://127.0.0.1:4173/
npm run test:ai
LIVE_AI=1 npm run test:browser:release
npm run test:browser
npm run test:browser:compiler
npm run test:browser:export
node scripts/catalog-checks.mjs
```

The live test defaults to the first listed model on port 11435. Specify `AI_MODEL` and `AI_URL` if necessary. To exercise an Ollama tag with the same assertions, use `AI_RUNTIME=ollama AI_URL=http://127.0.0.1:11434 AI_MODEL=qwen2.5:3b npm run test:ai`. The optional browser inference journey selects llama.cpp. Without a runtime, omit `npm run test:ai` and remove `LIVE_AI=1`. Report those checks as skipped. Local screenshots and media are written to ignored `coverage/` folders.

For a deployment rehearsal, build with a verified HTTPS origin as described in [deployment](ENGINEERING.md#deploy-at-an-https-origin). The generated public routes are for the built-in examples. Private projects are never added to the site generator. A real domain, crawler indexing and an actual device installation remain unverified.
