# Universe

An interactive galaxy creator and explorer by **SCAR CORP**.

[Explore Universe](https://scarcorp.com.br/universe/)

Paint stars, gas and dust in 3D, shape gravitational fields, or explore procedural interpretations of real galaxies including Andromeda (M31), Whirlpool (M51), Triangulum (M33), Pinwheel (M101) and M87.

The WebGL 2 engine combines a 128³ voxel field, density-driven nuclei and a shared gravitational approximation for stars and volumetric gas. See [benchmarks](BENCHMARKS.md). These are artistic interpretations, not astrophysical simulations.

## Run locally

Node.js 22+ and a WebGL 2 browser. No external runtime dependencies.

```sh
npm start
npm test
npm run build
```

The local server binds to loopback. The build generates static files in `dist/`; deploy over HTTPS with the generated security headers. Browser storage and JSON imports remain local.

## License

[MIT](LICENSE) · [Branding](BRANDING.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

Copyright © 2026 SCAR CORP.

[scarcorp.com.br](https://scarcorp.com.br/)
