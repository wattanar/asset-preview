# Blender Model Preview

A static webpage to preview 3D models exported from Blender.

## Why glTF, not .blend?

`.blend` is Blender's native binary format — it requires Blender's engine to
interpret, so no browser can render it directly. Blender's standard web/game
export is **glTF**, which preserves PBR materials, textures, and animations.
This page previews that export.

## Export from Blender

1. **File → Export → glTF (GLB)**
2. Format: **GLB** (one self-contained file)
3. Check **Apply transforms**; enable **Animations** if the model has any
4. Drop the resulting `.glb` into the viewport (or use *Choose file…* / a URL)

## Usage

```sh
npm install        # installs three@0.170.0 (build tooling only)
npm run serve      # http://localhost:8000
```

Open `index.html` via the server (ES modules + `fetch` of the sample need
http(s), not `file://`). Deep link: `?model=https://…/model.glb`.

Controls: drag to orbit, scroll to zoom, right-drag to pan.
`W` toggles wireframe, `R` resets the view. Clicking an object in the sidebar
focuses the camera on it.

## Notes

- Three.js is **vendored** in `vendor/three/` (pinned `three@0.170.0`), so the
  page works offline once served.
- `.gltf` (JSON) works when loaded from a URL served alongside its `.bin` /
  texture files. A lone `.gltf` dropped from disk may fail if it references
  external buffers — use GLB for drag-and-drop.
- The default sample is `examples/blue_pixel_car.glb` (a blue pixel car,
  glTF 2.0), loaded on start and via the *Load sample* button.

## Tests

```sh
npm test   # node:test — format detection, GLB header validation, glTF JSON checks
```
