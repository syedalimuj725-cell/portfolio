# three.js r186 (vendored)

- Source: npm `three@0.186.0`, https://registry.npmjs.org/three/-/three-0.186.0.tgz, sha512 checked against the registry's `dist.integrity` on 2026-12-30.
- License: MIT, see `LICENSE` (copied unchanged).
- `build/`: `three.module.js` and the `three.core.js` it imports, unchanged.
- `addons/`: only the files the 3D house uses, from `examples/jsm/`, same folder layout. One edit: `from 'three'` is rewritten to `from '../../build/three.module.js'`, because an import map would be an inline script and the CSP (`script-src 'self'`) blocks it.
- Need another addon? Copy it from the same tarball with the same rewrite, and follow its relative imports.
- Don't bump past r186 without checking the GTS ShaderGradient pin.
