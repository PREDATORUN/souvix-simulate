# SOUVIX SIMULATE

Creator Studio turns supported English prompts into editable experiments, diagrams and animations. The calculations, editor, project library and media export run in the browser. No account, payment, API key or backend is required.

## Run locally

Use Node.js 22.12 or later in the 22.x release line, or Node.js 24 or later, with npm 10.5.1 or later.

```sh
npm ci
npm run dev
```

Open the localhost address printed by Vite. Use a secure context (localhost or HTTPS) for project IDs and video encoding.

1. On Home, try “Launch a ball at 20 m/s and 45 degrees with g = 10 and a graph”. The Inspector should report a range of 40 m. Try “Set the angle to 30 degrees” in Studio.
2. Switch between Educator, Creator and Research. Study contains the model assumptions, equations and graph where available. In Research, pin a baseline and change one parameter to compare measurements at the same model time.
3. Explore has live examples with adjustable parameters. Open the original example or **Remix edits** to keep your changes. The flywheel is an example of manual keyframe animation.
4. Use **Export** for PNG or video. Use **My Projects** for editable JSON, share links or standalone HTML presentations. Projects autosave on this browser origin. Download JSON before clearing site data.
5. The [original WebGL editor](docs/ORIGINAL_EDITOR.md) remains available at `?classic` and via the Home link. Import its JSON in Studio to create an independent visual copy.

Read the [architecture and capability matrix](docs/CREATOR_STUDIO.md) and the [implementation and verification report](docs/VERIFICATION.md) for exact model limits, evidence and open issues.

## Verify

```sh
npm run typecheck
npm test
npm run build
npm run preview -- --port 4173
```

Leave the preview server running. From a second terminal run the following commands with a recent Chromium, FFmpeg and ffprobe on the machine. The scripts prefer `CHROMIUM_EXECUTABLE_PATH`, then common system installations, then Playwright's Chromium. To obtain the Playwright browser locally, run `npx playwright install chromium`. The full export suite requires working AVC and VP9 or VP8 encoders including 4K AVC.

```sh
STUDIO_URL=http://localhost:4173/ npm run test:browser
STUDIO_URL=http://localhost:4173/ npm run test:browser:export
```

Without `STUDIO_URL`, the scripts use `http://127.0.0.1:5173/`. They use isolated browser storage and write screenshots and downloads inside ignored `coverage/` directories.

## Deploy

Build with `npm ci` and `npm run build`. Serve the contents of `dist/` from the root of an HTTPS static host with normal JavaScript, CSS and font MIME types. Routes use URL fragments. Serve `index.html` without long-lived caching and allow immutable caching for hashed files in `assets/`. Preserve the bundled font licenses. Deploying a build makes the example library available to visitors. Local project records stay on their original browser and origin.

Before public launch, set `VITE_SOUVIX_WEBSITE` to the verified official HTTPS address **at build time**. Settings also accepts a per-browser address. Use at most 56 characters without credentials, query or fragment. The repository contains no verified official URL. Until configured, every video carries the SOUVIX SIMULATE wordmark and emblem alone. Never put secrets in client environment variables.

Check WebCodecs support on target devices. The export dialog tests each selected combination at runtime. Try WebM, a smaller frame size or PNG if an encoder is unavailable. Large videos are assembled in memory. The app does not send a job to a remote render service.

## Reality Compiler 2.0

See [implementation, supported capabilities, model assumptions and verified benchmark results](docs/REALITY_COMPILER_2.md).
