# FluxLab

A Three.js product-testing sandbox for an adult strength athlete in motion. The athlete wears white leggings and a sports top. Try the same release with different protection and exercises, then inspect how much liquid stays in the product, reaches the fabric or runs off.

## Run

Use Node.js 22.12+ or 24 and npm.

```sh
npm ci
npm run dev
```

Open the local Vite URL in a WebGL 2 browser. The app uses local assets and makes no runtime requests to third-party services.

- `npm test` checks volume conservation, motion, frame-rate independence, pausing and reset.
- `npm run test:browser` makes a production build, then runs headless interaction and layout checks with installed Chrome. Set `BROWSER_CHANNEL=msedge` for Microsoft Edge.
- `npm run build` writes the static site to `dist/`. Serve via HTTP or run `npm run preview`.
- `npm run portable` writes a standalone `dist/FluxLab.html` that can be opened directly, including offline. Run this after the web build since Vite clears the output directory.

## Try a test

Armored is the default. Use the seven checkboxes in **Appearance** to remove or restore individual pieces. Knight pants include the attached leg plates. Disabling them reveals the athletic leggings. Choose **Appearance** (the person icon on small screens) to try Athletic, Ranger, Peasant and Armored outfits, hairstyles, hair colors and skin tones. Drag to orbit or select **Back view**. **Apply** keeps the look during this session. **Original** restores the starting options, and Escape cancels edits. The simulation pauses during preview.

1. Start with **Underwear** and press **Trigger release**. The 250 mL preset exceeds the 120 mL core capacity. The displayed volumes settle near 120 mL retained, 9 mL on fabric and 121 mL runoff while standing.
2. Use the eye icon to show the product and its wet core over the clothing. Choose **Run** or **Crouch** to test a change in activity. Drag to orbit or pinch to zoom. The wave button brings the camera down to the floor.
3. Select another product to start clean at the default fullness levels. Leave the motion unchanged for a direct comparison. With **Brief** and **Stand**, the same 250 mL release fits inside the 450 mL core.
4. Set **Severity** to control exertion-triggered releases from both reservoirs. Activity, fullness and severity determine when a release occurs. Standing prevents new automatic events. Zero severity enables manual-only testing.
5. For a manual test, select urine or stool and adjust volume. The bowel preset holds 72% of the dose as solid material inside the clothing and routes the rest through the liquid model. Rotate to the side to inspect the fabric. Hover over the retained value for the split. **Reset** restores the initial test.

The number keys 1–6 select stand, walk, run, jump, crouch and swing. The steel sword stays equipped in fantasy outfits. Athletic equips it only for Swing. Space pauses or resumes, and Escape leaves focus mode. Camera controls remain active while paused.

## What is modeled

- `src/simulation.js` tracks mL in two reservoirs, a shared absorbent core, fabric and runoff. Uptake depends on remaining capacity, flow limit, seal and movement. The solver uses substeps no longer than 1/120 second. Test parameters are in the exported product and organ tables.
- `src/athlete.js` plays Quaternius idle, walk, sprint and jump clips on the native female skeleton. Crouch alternates between standing and the library’s Crouch Idle clip. Other clips use world-space rotation changes relative to the reference skeleton, baked with `scripts/retarget.py` (NumPy). Only pelvis translation and joint rotations are animated to preserve bone lengths. The garment shader uses bind-space coordinates.
- `src/materials.js` renders separate wetting fronts, stains, surface films and streaks in garment coordinates. The optional overlay shows approximate product coverage. It is a visualization over the pants.
- `src/runoff.js` emits liquid parcels with momentum, gravity and approximate tapered leg and shoe collisions. They form continuous jets, separate droplets and splashes. A 2.24 m square depth grid tracks spreading and ripples. Runoff includes liquid still in the air.
- `src/anatomy.js` renders the bladder and bowel on separate 3D canvases. The illustrations respond to changes in remaining volume.

This is an illustrative real-time model. Product capacities, tissue geometry, solid fraction, flow rates, material responses and exercise loads are assumptions for visual comparison. Accumulated solids displace a separate skinned garment surface. A damped spring models the delayed effects of gravity, stride, landing and product support. Sag, sway and compression are illustrative. The model does not simulate solid escape, evaporation or full fluid and textile mechanics. It does not predict individual continence or verify commercial product performance.

## Assets

The full Female Superhero body, skeleton and five hairstyles come from [Quaternius Universal Base Characters](https://quaternius.com/packs/universalbasecharacters). The clips come from the [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html). Both packs are CC0. The bundled GLB uses [body and animation files](https://github.com/leftcoastgames/streamslop-digging-game/tree/522b619791f18af51d9c5d26311049506f161bf9/godot/assets) and [hair files](https://github.com/Pietroni1/regni-di-giada/tree/e974e0e21622ece825059b28990b5be0245f5729/modelli/eroi/capelli). Quaternius [Ranger and Peasant pieces](https://github.com/leftcoastgames/streamslop-digging-game/tree/522b619791f18af51d9c5d26311049506f161bf9/godot/assets/characters/quaternius/outfits) retain the simulation leggings. Armored uses the complete [Female Knight set](https://github.com/araknids/medieval-game/tree/5a5b0647452918b22b53bf2bf6f0faecb41efc58/godot-client/assets/outfits/knight). Wetness, stains, sagging and product inspection apply to the cloth portion of the Knight pants while the leg plates remain rigid. The [Quaternius medieval sword](https://quaternius.com/packs/medievalweapons.html) uses the five original materials from [Sword.glb](https://github.com/araknids/medieval-game/tree/5a5b0647452918b22b53bf2bf6f0faecb41efc58/godot-client/assets/weapons). Product thumbnails and activity pictograms are local SVGs. See [third-party notices](public/NOTICE.txt) for Three.js, Lucide and Inter.
