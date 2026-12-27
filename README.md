# Universe

An interactive galaxy creator by **SCAR CORP**.

[Explore the official experience](https://scarcorp.com.br/universe/)

Paint galaxies, shape gravitational fields, and explore procedural
interpretations of real galaxies such as Andromeda (M31), Whirlpool (M51),
Triangulum (M33), Pinwheel (M101), and M87.

## What makes the engine distinctive

Universe combines three-dimensional matter painting with a single, coherent
gravitational visualization. Pointer gestures deposit stars, gas and
absorbing dust into a 128 x 128 x 128 voxel field. Up to three nuclei emerge
from local material density; new distant over-densities become tidal streams rather than extra nuclei.
The engine uses a compact radial transformation and inverse lookup so that
stellar point rendering and volumetric gas ray marching share the same
approximate field. Dirty subvolume and buffer updates avoid replacing the
entire painted field on every gesture.

The model supports deterministic replay and undo/redo. The included CPU
invariant test checks 120 deposits, three nuclei, tidal matter, undo/redo and
snapshot reconstruction, and checks the forward/inverse field mapping over
101 samples. It is a reproducibility test, not an FPS benchmark. See [BENCHMARKS.md](BENCHMARKS.md) for one measured in-engine rendering optimization.

These are procedural artistic interpretations and a bounded gravitational
visualization, **not** an astrophysical N-body simulation or calibrated
astronomical reconstruction.

## Run locally

Requirements: Node.js 22 or later and a modern browser with hardware-accelerated
WebGL 2. No package installation or external runtime dependency is required.

```sh
npm start
```

Open the local URL printed by the command (the server listens only on
`127.0.0.1`). Stop it with Ctrl+C. Or serve the `src/` directory with a local
static web server. Opening files directly with `file://` is not recommended.

```sh
npm test
npm run build
```

The build writes a standalone static app to `dist/`, with content-addressed
assets, subresource integrity hashes and a manifest. It does not write to the
source files or produce a desktop executable. Serve this directory on a
static HTTPS host. Example content security headers are generated with the
build; configure the equivalent headers on your provider.

Edit `src/index.html` and the readable JavaScript/CSS source in `src/assets/`;
run the tests and rebuild after changes. The browser edition includes
voluntary local JSON import, autosave in browser storage, animated/static
modes, camera controls, presets and matter painting. It has no file export
or desktop-wallpaper integration.

## Privacy

Compositions are stored in the browser on the current origin. JSON imports
are processed locally. The app has no account, upload endpoint, external
runtime requests, or analytics; scientific reference links are opened only
by the user. Browser storage can be cleared by its usual controls.

## License

Copyright (c) 2026 SCAR CORP. Source code and associated software
documentation: [MIT License](LICENSE). You may use, modify and redistribute
them, including commercially, subject to retaining the copyright and
permission notice.

The SCAR CORP emblem is separate branding artwork; see
[BRANDING.md](BRANDING.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Official website: [scarcorp.com.br](https://scarcorp.com.br/)
