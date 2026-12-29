# NEON GRID // Sector 07

An interactive, procedurally generated neon cyber city built with [three.js](https://threejs.org/) (r170). All geometry and textures are generated in code — no external model or image assets.

## Run

Serve the folder over HTTP (ES module import maps need a server, not `file://`):

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. three.js and its addons load from jsDelivr, so an internet connection is required on first load.

## Controls

| Input | Action |
| --- | --- |
| Drag | Orbit camera |
| Scroll / pinch | Zoom |
| Right-drag | Pan |
| Click a tower | Highlight it and show sector, height, floors, and neon palette |
| **WALK MODE** | Switch to first-person street-level exploration |

**Walk mode controls:** `WASD` / arrow keys to move, `Shift` to sprint, mouse to look (click to capture the cursor via Pointer Lock; drag to look if unavailable), `Esc` to release the cursor (press again to exit walk mode). Tower info updates automatically for the building under the center reticle. Collisions keep you out of buildings and vehicles, letting you slide along their edges.

**Traffic & street life:** 160 sculpted, wheeled cyber vehicles (sedans, vans, and sports cars) share the road grid. Cars follow the car ahead, obey signalized intersections with staggered green waves and all-red clearance, and yield to vehicles still clearing a crossing. Street-level detail includes zebra crossings, glowing stop bars, corner lamp posts with soft light pools, live red/amber/green traffic signals, and neon sector signs.

**HUD panel:**
- **Neon Bloom** — bloom post-processing strength
- **Traffic Flow** — speed of the instanced vehicle traffic
- **Atmosphere** — exponential fog density
- **Mood** — toggle between Midnight and Dusk palettes
- **Auto-orbit** — slow continuous camera rotation
- **Regenerate** — build a new seeded city (disposes previous resources)
- **Reset View** — return to the default camera and clear selection

## Files

- `index.html` — page layout, HUD styling, and the three.js import map
- `main.js` — scene, procedural city/textures, sculpted wheeled cyber vehicle traffic, particles, bloom pipeline, walk mode, raycasting, and UI wiring
# threejs_city
