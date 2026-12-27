# First slice uses a native browser host and no new dependencies

The first host page loads as static HTML and browser-native ES modules. This slice adds no packages. Three.js, WebGL2 as the renderer, Vite, Rapier, and Web Audio stay **proposed, not locked**, as already written in `docs/agents/development-standards.md`.

A bundler or 3D library would add install, license, and audit work before any physics tick exists. The host page only needs to open, later call a local module, and degrade if that module is missing. Revisit this decision after the slice runs and a measured need appears.
