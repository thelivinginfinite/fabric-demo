# FluxLab

A Three.js product-testing sandbox, action RPG and squad battle simulator. Compare protection during different exercises in the lab, take the adult character into the field or watch two squads fight.

## Run

Use Node.js 22.12+ or 24 and npm.

```sh
npm ci
npm run dev
```

Open the local Vite URL in a WebGL 2 browser. The app uses local assets and makes no runtime requests to third-party services.

- `npm test` checks the simulation, movement, combat, leveling, respawning, cleanup, battle outcomes, change requests and puddles.
- `npm run test:browser` makes a production build, then runs headless interaction and layout checks with installed Chrome. Set `BROWSER_CHANNEL=msedge` for Microsoft Edge.
- `npm run build` writes the static site to `dist/`. Serve via HTTP or run `npm run preview`.
- `npm run portable` writes a standalone `dist/FluxLab.html` that can be opened directly, including offline. Run this after the web build since Vite clears the output directory.

## Watch a battle

Select **Battle** (the flag) to start an automatic four-on-four fight outside Willowbrook. The warriors have 40 seconds to defeat every goblin. Each goblin has 180 HP and deals 18–26 damage per hit. Each warrior has 100 HP and deals 10–14. The scoreboard counts warriors currently on the field and surviving goblins.

Every battle randomizes the four women's hairstyles, hair colors, skin tones, outfit colors and starting outfits. A warrior at 25 HP or less requests a change and flees through the town gate. Goblins switch targets or return to their posts. At the fountain she spends two seconds changing into a different outfit and a fresh product, heals fully and rejoins the fight. Her name, colors and hairstyle stay the same.

- **Changes requested** counts each retreat once, including requests still in progress at the end. The shirt next to each name shows that warrior's count. **Battle history** (the clock arrow) pauses play and lists results and request totals for the current page session. You can also end a fight early there.
- **Puddles** shows the amount of runoff that has reached the ground. Each warrior runs an independent simulation with underwear and randomized severity. The puddles stay in place when warriors leave or change. A new battle clears them and resets the counters.
- Select a name to follow that warrior, the castle to view town or the crosshair to follow the action. Drag to orbit and scroll or pinch to zoom. Use the playback buttons for 1×, 2× or 4× speed and Escape to pause or resume.
- **Lab** leaves the battle and preserves it until you return or reload the page. Battles leave lab settings and RPG progress unchanged.

## Play Action RPG

Select **Action RPG** (crossed swords) in the toolbar. Follow the banners north from Willowbrook to find the first goblin. The map shows goblins in red and the town fountain in blue.

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | WASD or arrow keys, hold Shift to walk | Drag the stick |
| Aim the camera | Drag to orbit, scroll to zoom | Drag the scene |
| Attack | F or click the scene | Attack |
| Dodge | Space | Dodge |
| Clean up and heal | E near the fountain | Clean up & heal |
| Pause and view controls | Escape | Pause |

Hold F or **Attack** to chain swings. Your character turns toward a nearby enemy. Dodge when the exclamation mark appears. Defeating three goblins earns the first level and increases maximum health and sword damage. Goblins return to their camps when you retreat. Defeated goblins respawn after 20 seconds once you move away. If you fall, you return to town with full health.

The RPG uses your current appearance, product, severity and fullness. Running, rolling and swinging cause exertion. Both reservoirs refill slowly during play. The fountain washes the clothing, replaces the worn product with a fresh one of the same type and clears the release measurements. It preserves fullness, time and XP. **Lab** returns to the simulator with the current garment condition. Lab playback speed and pause settings apply only in the lab. Reopening the RPG resumes the adventure until the page reloads.

### Command your squad

In Action RPG, press **T** or select **RTS** to switch to an overhead view. Your hero keeps her position, outfit, product, health, XP and garment state. Mira and Iris join her. Select **Squad** or an individual unit, then click or tap the ground to move or a goblin to attack. **Hold** cancels the current order. **Retreat & heal** sends selected units back to the fountain. Press **T** or select **RPG** to resume direct control. Allies leave the field and regroup at your side the next time you switch.

The droplet counter shows the volume deposited on the map. Puddles persist through mode changes and fountain visits. Brief speech bubbles show fear when a warrior is hit or retreats, including during automatic battles.

## Try a test

Armored is the default. Use the seven checkboxes in **Appearance** to remove or restore individual pieces. Knight pants include the attached leg plates. Disabling them reveals the athletic leggings. Choose **Appearance** (the person icon on small screens) to try Athletic, Ranger, Peasant and Armored outfits, hairstyles, hair colors and skin tones. Drag to orbit or select **Back view**. **Apply** keeps the look during this session. **Original** restores the starting options, and Escape cancels edits. The simulation pauses during preview.

1. Start with **Underwear** and press **Trigger release**. The 250 mL preset exceeds the 120 mL core capacity. The displayed volumes settle near 120 mL retained, 9 mL on fabric and 121 mL runoff while standing.
2. Use the eye icon to show the product and its wet core over the clothing. Choose **Run** or **Crouch** to test a change in activity. Drag to orbit or pinch to zoom. The wave button brings the camera down to the floor.
3. Select another product to start clean at the default fullness levels. Leave the motion unchanged for a direct comparison. With **Brief** and **Stand**, the same 250 mL release fits inside the 450 mL core.
4. Set **Severity** to control exertion-triggered releases from both reservoirs. Activity, fullness and severity determine when a release occurs. Standing prevents new automatic events. Zero severity enables manual-only testing.
5. For a manual test, select **Urine**, **Solid** or **Semi-solid** and adjust volume. Solid retains 72% as a localized load. Semi-solid retains 32% as a wider, flatter load. The rest goes through the fluid model. Rotate to the side or rear to compare the shape, staining and sheen. Hover over the retained value for the split. Automatic bowel releases use the last selected consistency. **Reset** restores the initial test.

The number keys 1–6 select stand, walk, run, jump, crouch and swing. The steel sword stays equipped in fantasy outfits. Athletic equips it only for Swing. Space pauses or resumes, and Escape leaves focus mode. Camera controls remain active while paused.

## What is modeled

- `src/simulation.js` tracks mL in two reservoirs, a shared absorbent core, fabric and runoff. Uptake depends on remaining capacity, flow limit, seal and movement. The solver uses substeps no longer than 1/120 second. Test parameters are in the exported product and organ tables.
- `src/athlete.js` plays Quaternius idle, walk, sprint and jump clips on the native female skeleton. Crouch alternates between standing and the library’s Crouch Idle clip. Other clips use world-space rotation changes relative to the reference skeleton, baked with `scripts/retarget.py` (NumPy). Only pelvis translation and joint rotations are animated to preserve bone lengths. The garment shader uses bind-space coordinates.
- `src/materials.js` renders separate wetting fronts, stains, surface films and streaks in garment coordinates. The optional overlay shows approximate product coverage. It is a visualization over the pants.
- `src/runoff.js` emits liquid parcels with momentum, gravity and approximate tapered leg and shoe collisions. They form continuous jets, separate droplets and splashes. A 2.24 m square depth grid tracks spreading and ripples in the lab, where runoff includes liquid still in the air. Battle mode uses a shared 28 m square grid and exaggerates puddle width about threefold for visibility at squad scale. The volume counter uses the actual deposited amounts.
- `src/anatomy.js` renders the bladder and bowel on separate 3D canvases. The illustrations respond to changes in remaining volume.

This is an illustrative real-time model. Product capacities, tissue geometry, solid fraction, flow rates, material responses and exercise loads are assumptions for visual comparison. Accumulated solids displace a separate skinned garment surface. A damped spring models the delayed effects of gravity, stride, landing and product support. Sag, sway and compression are illustrative. The model does not simulate solid escape, evaporation or full fluid and textile mechanics. It does not predict individual continence or verify commercial product performance.

## Assets

The RPG and battle mode use these additional CC0 assets by Quaternius, bundled locally in `src/assets/adventure`.

- [Ultimate Animated Character Pack](https://quaternius.com/packs/ultimatedanimatedcharacter) [Goblin Male](https://github.com/ariesyous/projectbluebean/blob/4769997aaea204c66735813e2bf61dc3c94e7631/assets/Ultimate%20Animated%20Character%20Pack%20-%20Nov%202019/glTF/Goblin_Male.gltf) with Idle, Run, SwordSlash and Death. The adapted model has new colors, a red bandana and a spiked club.
- [Medieval Village Pack](https://opengameart.org/content/lowpoly-medieval-village-pack) and [Ultimate Nature Pack](https://opengameart.org/content/low-poly-nature-pack-1) models converted from OBJ, resized and recolored. The cottage combines two houses. The fountain, paths and banners are built in Three.js.
- [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) Roll, Interact and Death01 clips retargeted to the heroine for dodging, cleanup and defeat.

The full Female Superhero body, skeleton and five hairstyles come from [Quaternius Universal Base Characters](https://quaternius.com/packs/universalbasecharacters). The clips come from the [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html). Both packs are CC0. The bundled GLB uses [body and animation files](https://github.com/leftcoastgames/streamslop-digging-game/tree/522b619791f18af51d9c5d26311049506f161bf9/godot/assets) and [hair files](https://github.com/Pietroni1/regni-di-giada/tree/e974e0e21622ece825059b28990b5be0245f5729/modelli/eroi/capelli). Quaternius [Ranger and Peasant pieces](https://github.com/leftcoastgames/streamslop-digging-game/tree/522b619791f18af51d9c5d26311049506f161bf9/godot/assets/characters/quaternius/outfits) retain the simulation leggings. Armored uses the complete [Female Knight set](https://github.com/araknids/medieval-game/tree/5a5b0647452918b22b53bf2bf6f0faecb41efc58/godot-client/assets/outfits/knight). Wetness, stains, sagging and product inspection apply to the cloth portion of the Knight pants while the leg plates remain rigid. The [Quaternius medieval sword](https://quaternius.com/packs/medievalweapons.html) uses the five original materials from [Sword.glb](https://github.com/araknids/medieval-game/tree/5a5b0647452918b22b53bf2bf6f0faecb41efc58/godot-client/assets/weapons). Product thumbnails and activity pictograms are local SVGs. See [third-party notices](public/NOTICE.txt) for Three.js, Lucide and Inter.
