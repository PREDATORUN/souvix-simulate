# SOUVIX SIMULATE

Reality Compiler 2.0 turns descriptions into editable experiments, visual assemblies and animations. Studio includes 33 computational models, a keyframe editor, measurements, local projects, branded PNG and video, and an interactive viewer. The existing Motion Bento editor is available at `/?classic`.

**[Engineering guide and AI setup](docs/ENGINEERING.md)** · **[Release verification and limits](docs/RELEASE_VERIFICATION.md)**

## Run the production build locally

Use Node.js 22.12+ on the 22.x line or Node.js 24+, and npm 10.5.1+. Run these commands in the repository on `release/reality-compiler-2`.

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Open [Studio](http://127.0.0.1:4173/) or the [public example library](http://127.0.0.1:4173/simulations/). Use `npm run dev` for source development. Use the build to check static pages, offline behavior and metadata.

## Try a complete workflow

1. Enter “Launch a ball at 20 m/s and 45 degrees with g = 10 and a graph”. The range should be 40 m. Change the angle to 30 degrees in the prompt or Inspector.
2. Inspect the equations, assumptions, graph and vectors in Study. In Research, pin a baseline before changing a parameter to compare readings at the same time.
3. Try “A hill landscape with a pavilion and 12 columns”, then “Replace the floor with marble”. Select a column and change its transform. Use Undo to restore it.
4. Export a PNG or video. In My Projects, open the project options to download editable JSON, create a link or copy the embed code. Local autosaves belong to this browser and origin. Download JSON before clearing site data.

## Enable AI

**Local compiler** is the default. It uses deterministic English rules and needs no account or model. If your private preview has a model running, choose **Cloud AI · llama.cpp → Test connection → Use provider**. This connects to the Cloud workspace over the preview origin. The downloadable HTML needs a compatible browser or separate inference server for AI. For inference, open **AI settings** in the prompt bar. Select llama.cpp or Ollama, test the connection, select the model and choose **Use provider**. On Vercel, use **On-device AI · Qwen3 (download)**. It downloads about 397 MB of weights once and runs inference in the browser. Eligible browsers can also use their own built-in model. The [activation instructions](docs/ENGINEERING.md#connect-a-model) include a CPU-only setup. No service subscription or personal API key is required. Review the proposed inputs before applying a scene.

Use the solver assumptions to interpret results. Each experiment has a defined range and equations. Visual assemblies do not automatically acquire physical behavior.

## Verification and deployment

`npm run lint`, `npm test` and `npm run build` check the source and production output. The [verification guide](docs/RELEASE_VERIFICATION.md) covers browser, media and live model tests. Serve the contents of `dist/` at the root of an HTTPS static host with directory indexes enabled. Set `VITE_SOUVIX_WEBSITE` to the verified public HTTPS origin **before building** to include absolute social links, canonical URLs, sitemap and the website on visual exports. Never put secrets in a client environment variable.
