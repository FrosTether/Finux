# Credits

Based on Save Garage by NotHGM (https://github.com/NotHGM/save-garage)

Grayson's Qoiner is an unofficial modified version. NotHGM doesn't make, check or support it.

| Part | From | Licence |
| --- | --- | --- |
| `public/save-engine.pyz`: the save engine, modules listed in `engine/modules.txt`, unchanged | Save Garage 1.69.1, commit 7bd60a4 | GPL v3 with the terms in NOTICE |
| `engine/story.py` | FrostGTA, FrosTether/NILeonida- commit fb2934b | GPL v3 with the terms in NOTICE |
| `vendor/frostaigpt/`: names, addresses and wallet files, unchanged | FrosTether/FrostAIGPT commit d62982c | GPL v3 |
| Python in the browser | Pyodide 314.0.8 | MPL 2.0 |
| Face detection | @vladmandic/face-api 1.7.15, with TensorFlow.js | MIT, Apache 2.0 |
| Keys and hashes | @noble/ciphers, curves, hashes and post-quantum by Paul Miller | MIT |

Pyodide and face-api come from their npm packages, unchanged. Their full licences are in those packages.
Lucia and Jason are characters in Grand Theft Auto VI by Rockstar Games. The portraits are original drawings, and no game files are included.

## Save Garage's own credits

## Credits

Save Garage is made by [NotHGM](https://github.com/NotHGM) and builds on the work of the projects and people below. The
app's Credits view lists the same projects and contributors.

**Contents:** [Built on](#built-on) · [Contributors](#contributors) · [Research and saves](#research-and-saves) ·
[Reporters and testers](#reporters-and-testers) · [Art, fonts and icons](#art-fonts-and-icons) · [Licence](#licence)

### Built on

#### Projects

| Project | By | Licence | What Save Garage uses |
|---|---|---|---|
| **[gta6-save-editor](https://github.com/CoreyLyu76/gta6-save-editor)** | [CoreyLyu76](https://github.com/CoreyLyu76) | GPL-3.0 | Save Garage started from it: the local service, the money editor and the GarlicSaves client. |
| **[GarlicTransfer](https://github.com/earthonion/GarlicTransfer)** | [earthonion](https://github.com/earthonion) | GPL-3.0 | Save Garage uses its PS5 Data Transfer code, signs in to GarlicSaves the way it does, and talks to its save helper on your own jailbroken PS5 the way its local worker client does. |
| **[GTA-VI-61-CheatCodes-Unlocker](https://github.com/Eizovoid/GTA-VI-61-CheatCodes-Unlocker)** | [EizoVoid](https://github.com/Eizovoid) | GPL-3.0 | Save Garage unlocks the 61 story cheats with its list of where the save keeps each one. |
| **[gta6-ps5-to-victory](https://github.com/Noamb15/gta6-ps5-to-victory)** | [Noamb15](https://github.com/Noamb15) | MIT | Save Garage reads and writes the game's save container with code ported from it, for saves from an Xbox, VIctory and Whiplash. |
| **[SaveRift native vehicle catalog](https://github.com/Joshhooger/HTOS-web/tree/main/static/gta6-cars/native)** | SaveRift contributors | Apache-2.0 | Stock vehicle part lists and configuration hashes (`engine/garagestock.py`) so added garage cars spawn complete with wheels, tyres, doors and bodywork. |
| **[Neon Tide](https://github.com/NeonTideVI/neon-tide)** | [NeonTideVI](https://github.com/NeonTideVI) | GPL-3.0-or-later | Base wear-row findings, shared community vehicle part lists for `garage_seen` models absent from the native catalog and `garagedata.DONORS`, and the police look: the patrol Tempesta's and '19 Buffalo's part lists, the rows of a game-made Tempesta and the record number in bytes 24-25 (`engine/garagepolice.py`). |
| **[GTAVIMap](https://jeanropke.github.io/GTAVIMap/)** | [jeanropke](https://github.com/jeanropke) | Its data may be reused, subject to the rights of the game's owners (its code may not) | Map data: the places on the Teleport map (`ui/map/places.json`, `ui/map/places-vehicles.json`): their positions, categories, names and notes; and the names of the stunt jumps and flights in the Completion tab's stunt picker. |
| **[gta6-hash-database](https://github.com/NotHGM/gta6-hash-database)** | [NotHGM](https://github.com/NotHGM) | MIT | The clothing data (`engine/garmentdata.py`) names garments by hashing over the game's model file names it lists, and links each garment to its model. |
| **[save-garage (expcodes' fork)](https://github.com/expcodes/save-garage)** | [expcodes](https://github.com/expcodes) | GPL-3.0 | The Merge Cars feature, ported from his fork: fitting parts, liveries and whole looks from any vehicle onto a parked car, with a 3D Workbench (`engine/mm_gmods154.py`, the part-swap code in `engine/garage.py`, and the Merge Cars tab in `ui/app.js`, `ui/garage3d.js`, `ui/viewer3d.js`). In 1.57.0, the Car Editor Studio: the full-screen garage editor over the Mod shop and Merge Cars, with its sections, part lists and search, Undo and Redo, one-click looks, every vehicle to try on, and its fixes to Merge Cars (`ui/app.js`, `ui/mm-studio.css`); and the studio's every option list (number-sorted, with "not shown in 3D" and carbon names), fitment from other cars, handling in plain names, custom presets with share codes, full carbon and back to factory (`ui/app.js`, `ui/mm-studio.css`), his code fitted to Save Garage's own data (`ui/studio/studio-cars.json`, built from Save Garage's own game extraction by `tools/gen_studiocars.py`). Also from his fork in 1.57.0: the studio's merge in 3D (any option of another car through a Merge section), fitment from other cars that moves the part onto your car, and the lists the Mod shop has no slot for saved as the car's part words (experimental; his code on Save Garage's own lists and fitment links); the Workbench's Stickers, stacked liveries, aircraft and boat liveries, "every car" tools and Glitch lab (the wheel and window glitches he found by testing on a PS5, and the glitch roulette), with the snorkels, smoke stacks and spotlight looks (`ui/app.js`; every list built from Save Garage's own 3D data); Wider ScooterBrothers calls (trucks, boats, SUVs and other classes, experimental: `CALLABLE_EXP` in `engine/garage.py`) and four 3D viewer fixes (skinned copies, framing, paint, glass: `ui/viewer3d.js`); Character glitches: any look piece on Lucia or Jason (the other one's tattoos and clothes, other characters' hair, NPC-only hair, colours and tattoos the story doesn't sell), pieces taken off, and the player model swap, experimental (`engine/mmchar.py`, its hooks in `engine/app.py` and `engine/savedit.py`, and its block under Wardrobe and gear > Tools in `ui/app.js`, `ui/styles.css`). Also from his fork in 1.57.0: the studio hall, his workshop hall built in code with its lighting, as a "Studio hall" background choice for the car views (`garageRoom` in `ui/viewer3d.js`); Handling from other cars (the game's hidden handling lists in plain names, experimental) and his two ready-made presets, "Carbon like the game's special Elegy" and "Tight turning", his idea and code on Save Garage's own data, read again from the game files (`ui/studio/studio-handling.json`, built by `tools/gen_studiohandling.py`); shorter preset codes (SGP2), after his SGT3 codes; and the row notes on a line of their own (`ui/app.js`, `ui/mm-studio.css`). Also from his fork, after 1.57.0: the high-quality studio (Import 3D models from a folder or zip on the PC that runs Save Garage, `engine/mmhq.py` and its routes in `engine/app.py`; cars drawn from those files in `ui/viewer3d.js`, search over every part of every vehicle, Discover, favourites, the randomizer and hover preview, and a car added with its studio edits, `ui/app.js`, `engine/garage.py`) and the Workshop studio look (`ui/mm-studio-mymods.css`). In 1.59.1, from his pull request #332: Body sliders for Lucia and Jason, the game's own body controls (weight and muscle for each part of the body, chest, butt and hips) as sliders in Character looks and NPC swap, with body codes to share a set, experimental (`engine/charlooks.py`, `engine/bodysliders.json`, `ui/app.js`, `ui/styles.css`). |

In detail:

- **gta6-save-editor:** Save Garage started from its version 0.2.0: the local service, the money editor
  (`engine/money.py`) and the GarlicSaves client (`engine/garlic.py`).
- **GarlicTransfer:** the PS5 Data Transfer code in `vendor/poc` comes from its version 0.3.7. See
  [vendor/README.md](vendor/README.md) for the changes. The GarlicSaves sign-in (`Garlic.sign_in` in
  `engine/garlic.py`) is adapted from the device authorisation flow of its version 0.4.0 (`electron/device_auth.cjs`):
  the same two requests and the same pace, rewritten in Python, with stricter checks of every field GarlicSaves
  answers, the code's own expiry, a slower pace when GarlicSaves asks for one, and its own installation name
  ("Save Garage"). The local worker client (`engine/localworker.py`), which talks to GarlicTransfer's save helper on a
  player's own jailbroken PS5 (the Sign in step's "Use my own jailbroken PS5", 1.56.0), follows its
  `electron/local_worker.cjs` (release 0.4.15, commit 803c0e4): the same garlic-local-v1 frames in the same order and
  the same checks of each one, rewritten in Python.
- **GTA-VI-61-CheatCodes-Unlocker** (formerly GTA-VI-Early-Cheats): unlocking the 61 story cheats
  (`engine/cheatdata.py`, `challenges.apply_cheats`) uses its mapping of each cheat to its unlock entry, challenge
  tracker and button sequence (cheats.csv at commit 69df6155), and its finding that the story unlock marker lets the
  cheats be used before the story ends. EizoVoid tested the unlock on a PS5.
- **gta6-ps5-to-victory:** the experimental Xbox Series save support (`engine/xboxsave.py`) ports its code for the
  game's ASAV save container (`src/asav.rs` and `src/victory.rs` at commit a930de4): the header and its checksum, the
  integrity trailer, the LZ4 block decoder, the conversion between the PS5 and Xbox versions of a save and the Xbox
  "Save Game Header". The MIT licence's notice is at the top of `engine/xboxsave.py`. The rest of the module (the
  checks and error codes, the LZ4 packer, SHA-256 from a given state, the key-file reading and the API) is Save
  Garage's own. The experimental saves from VIctory and Whiplash (`engine/platforms.py`) write a slot's files ("0",
  the "Save Game Header" as "1", and the "manifest") the way its `src/victory.rs` does.
- **SaveRift native vehicle catalog:** `engine/garagestock.py` uses the Apache-2.0 indexed native vehicle part lists and
  configuration hashes published by SaveRift contributors (`native-catalog.mjs` and `landstalker-xl.mjs` in
  `Joshhooger/HTOS-web/static/gta6-cars/native`; no player saves or saved donor records) to build complete garage-form
  vehicle records when adding vehicles in `engine/garage.py`.
- **Neon Tide:** `engine/garage.py` and `engine/garagestock.py` build on its GPL-3.0-or-later vehicle registration,
  base wear-row, `VehicleBitSets` (`48`) and omitted-part (`0xbcd8a25f`) findings, plus shared community vehicle part
  lists (`neon-save-editor/src/builds.rs`) for `garage_seen` models absent from both the SaveRift native catalog and
  `garagedata.DONORS`. Only part-hash, configuration and preset hashes are kept, never account or console data.
  Since 1.44.2 Save Garage no longer writes the registration row or `VehicleBitSets` 48 for added cars: the owner's
  game-written saves show neither on a car the game sold, registered or gave (see RED TAG in `engine/garage.py`).
  `engine/garagepolice.py` adapts its police look (Neon Tide 0.5.17 and 0.5.18, commit a0e5b85): the part lists of a
  patrol Tempesta and a patrol '19 Buffalo (`builds.rs` `POLICE`), the rows under a game-made Tempesta (`MOD_ROWS`),
  its list of models with a police spec (`vehicles.rs` `SERVICE`), the `vehiclespec_<model>_police_spec_item` naming
  that identifies `0x4e72e665` as the police Gauntlet Hellfire, and the way it numbers a built record (bytes 24-25).
  Its code was read, never run.
- **GTAVIMap:** "Map data: GTAVIMap by jeanropke". The site's terms ("Use of data and source code") say: "You may reuse
  the data collected by GTAVIMap, subject to the rights of the game's owners. Reusing or redistributing the site's
  original source code requires the author's permission." `tools/gen_places.py` converts a snapshot of its data
  (fetched 6 Dec 2026) into Save Garage's own format; only the data is used. The map drawing, the icons and all the
  code are Save Garage's own; none of GTAVIMap's code, styling, icons, map pictures or screenshots is used. Which
  places the Teleport map ticks as done in a save (and which name a stunt has in the Completion tab's stunt picker)
  comes from Save Garage's own reading of the save, matched only where GTAVIMap's key (for a stunt jump, its
  challenge's key) carries the very hash the save uses.
- **gta6-hash-database:** `tools/gen_garmentdata.py` reads the drawable (3D model file) names in its
  `data/community/hashes_*.tsv` to find garment names by hashing. The names it found are bundled in
  `engine/garmentdata.py` (from commit ea9a3ac),
  with the MIT licence's notice at its top.
  Since 1.49.0, 27 garment, hair and costume-piece names it holds that Save Garage had no name for are in
  `engine/outfitdata.py` (`NAMES`), for the readable names (`engine/garmentnames.py`).

#### Services and libraries

| Name | What it is | What it does for Save Garage |
|---|---|---|
| **[GarlicSaves](https://garlicsaves.com)** | Online service | Decrypts and re-encrypts saves and derives Data Transfer keys. Save Garage signs in to it with your own GarlicSaves account and sends the worker key GarlicSaves gives that sign-in. |
| **[GTA VI Explorer](https://six.mics.dev)** | Fan website about the game's files, by Mic Scripts | Its data for the game's own outfits gave the model, colour and hash of unnamed costume pieces (`docs/outfit-notes.md`). Two names were found via the site and checked with joaat: the internal name of Jason's board shorts `c04b24aa` (`engine/outfitdata.py`) and the model of Lucia's Chapter 2 waves hair, `hairlob_fr1_016_wavy_l07` (`engine/storyhair.py`); it also showed the model family of the Senator mask `19755ec5`, and the item id and colour of the Costume Bondage suit `c98f25b5`, which the Outfit editor offers Jason to try (1.53.1, `engine/items.py` TRY_ON). Since 1.54.0 its clothes data also gave the item ids, colours and wearers of 76 more costume pieces Lucia and Jason can try on, from other characters' wardrobes (`engine/tryonpieces.py`), and its renders showed what each model is; after 1.54.0, the item ids, colours and wearers of the waist bags and air tank colours offered the same way; and for 1.55.0 those of other characters' ski masks, neck gaiters, diving masks and tactical masks made for Lucia's and Jason's bodies. Since 1.51.0, the Teleport map can show its world3d city models (the game's most distant level of detail, `slod4`) from the Save Garage assets, repacked there with their pictures inside each file; none of them is bundled. Save Garage no longer links to its pages or loads its 3D models: every other 3D view uses Save Garage's own models. |
| **[GTA Fits](https://gtafits.com)** | Fan website about the game's clothes | Its pictures, named by garment hash, showed which garments exist as items and what colour they are (`docs/outfit-notes.md`). Nothing from it is bundled. |
| **[meshoptimizer](https://github.com/zeux/meshoptimizer)** 1.1.1 | Mesh compression library by Arseny Kapoulkine, MIT License (`ui/vendor/meshoptimizer/LICENSE.md`) | Its decoder, `meshopt_decoder.mjs`, unmodified in `ui/vendor/meshoptimizer` (npm `meshoptimizer@1.1.1`, integrity `sha512-oRFNWJRDA/WTrVj7NWvqa5HqE1t9MYDj2VaWirQCzCCrAd2GHrqR/sQezCxiWATPNlKTcRaPRHPJwIRoPBAp5g==`), unpacks the Save Garage 3D assets the Garage's 3D editor shows. |
| **[psutil](https://github.com/giampaolo/psutil)** | Python library by Giampaolo Rodola, BSD 3-Clause License (its licence is in the package) | Finds the IPv6 address of the network adapter a PS5 uses when it asks for IPv6 data. |
| **[meshoptimizer](https://github.com/zeux/meshoptimizer)** 1.3.0 | Mesh compression library by Arseny Kapoulkine, MIT License (`ui/vendor/meshoptimizer/LICENSE.md`) | Its plain-JavaScript reference decoder (`meshopt_decoder_reference.js`, by Jasper St. Pierre, unmodified, npm `meshoptimizer@1.3.0`) reads the Save Garage 3D models' EXT_meshopt_compression in the Wardrobe's 3D outfit view, without WASM or a worker. |
| **[three.js](https://threejs.org)** 0.170.0 | JavaScript 3D library by the three.js authors, MIT License (`ui/vendor/three/LICENSE`) | Draws the Teleport tab's 3D map, View in 3D and the Wardrobe's 3D outfits: its core, `OrbitControls`, `GLTFLoader`, `BufferGeometryUtils`, `RoomEnvironment` (the image-based light, made on the page) and `LineSegments2`, `LineSegmentsGeometry` and `LineMaterial` (strand hair), unmodified in `ui/vendor/three` (npm `three@0.170.0`, integrity `sha512-FQK+LEpYc0fBD+J8g6oSEyyNzjp+Q7Ks1C568WWaoMRLW+TkNNWmenWeGgJjV105Gd+p/2ql1ZcjYvNiPZBhuQ==`, checked against the registry). |

### Contributors

The people who helped make Save Garage, as the app's Credits view and the README list them, with their pull requests
and issues.

| Contributor | What they did | Pull requests and issues |
|---|---|---|
| **[bacedgod](https://github.com/bacedgod)** | The export for Garlic Manager on a jailbroken PS5, and the first Xbox save loaded on a PS5. | [#109](https://github.com/NotHGM/save-garage/pull/109) |
| **[Boyley1996](https://github.com/Boyley1996)** | Custom hash versions and the hash checker: picking the exact version (state) a piece is drawn in (the body piercings `809a989f` have 21), a checker that says what a pasted hash is and recommends the Part and Slot it belongs in, pasting a whole hash-list line so the item and its version are read out, the "Make-up, skin overlays & NPC tattoos" naming, NPC tattoos and body piercings, and the extra drawing-data entries (`engine/charlookscachex.py`, built with the cache's own `entry()` rule) so almost any clothing piece, tattoo, piercing or accessory can be written with the game's drawing data. The extra entries stay in their own cache, read and written only by the Custom hash feature (`engine/charlookshash.py`, the scoped Custom hash write in `engine/charlooks.py`, the version box in `ui/app.js`), so presets, looks and the restore path are unchanged. Ported from his Save-Garage-Addon (SG's own GPL-3.0 code with his additions, marked "Boyley1996 (local change)"). | [Save-Garage-Addon](https://github.com/Boyley1996/Save-Garage-Addon) |
| **[DKSus17](https://github.com/DKSus17)** | The Standout vehicles: 54 standout looks with their recipes (`engine/standoutdata.py`, `scripts/gen_standoutdata.py`), the picker, the PS5 tests and his own photos of them (`ui/art/standouts`). | [#92](https://github.com/NotHGM/save-garage/pull/92) |
| **[expcodes](https://github.com/expcodes)** | The Merge Cars feature: a Garage tab that fits parts, liveries and whole looks (tow rigs, police kits, rotors, snorkels, searchlights) from any vehicle onto your car, with a 3D Workbench, click-a-part, Randomize, Start fresh and Remove leftovers (`engine/mm_gmods154.py`, the part-swap code in `engine/garage.py`, and the Merge Cars tab in `ui/app.js`, `ui/garage3d.js`, `ui/viewer3d.js`, `ui/styles.css`); and, in 1.57.0, the Car Editor Studio, a full-screen garage editor with sections, searchable part lists, Undo and Redo and one-click looks (`ui/app.js`, `ui/mm-studio.css`), then its every option list, fitment from other cars, handling in plain names, custom presets with share codes, full carbon and back to factory (his code; the data is Save Garage's own); the studio's merge in 3D, fitment from other cars and lists saved as words; the Workbench's Stickers, stacked liveries, aircraft and boat liveries and Glitch lab; Wider ScooterBrothers calls and four 3D viewer fixes; Character glitches: any look piece on Lucia or Jason and the player model swap, with NPC looks (`engine/mmchar.py`, `engine/app.py`, `engine/savedit.py`, `ui/app.js`, `ui/styles.css`; experimental); the studio hall and its lighting (a "Studio hall" background), Handling from other cars and the two ready-made Elegy presets (on Save Garage's own data) and shorter preset codes; the high-quality studio with Import 3D models (`engine/mmhq.py`) and the Workshop studio look (`ui/mm-studio-mymods.css`); and, in 1.59.1, Body sliders for Character looks with body codes (`engine/charlooks.py`, `engine/bodysliders.json`; experimental). Ported from his fork with permission of the GPL-3.0 licence. | [expcodes/save-garage](https://github.com/expcodes/save-garage) |
| **[HelloMoon-1](https://github.com/HelloMoon-1)** | PS5 Pro send-back support, the PS5 menu names in every language, troubleshooting for players in China, safer send-backs, reusing a download, saves on this computer, the transfer diagnostic, the save-padding fix, and the plate and spot-picker ideas. | [#10](https://github.com/NotHGM/save-garage/pull/10), [#14](https://github.com/NotHGM/save-garage/pull/14), [#18](https://github.com/NotHGM/save-garage/pull/18), [#23](https://github.com/NotHGM/save-garage/pull/23), [#35](https://github.com/NotHGM/save-garage/pull/35), [#31](https://github.com/NotHGM/save-garage/issues/31), [#32](https://github.com/NotHGM/save-garage/pull/32), [#33](https://github.com/NotHGM/save-garage/pull/33), [#34](https://github.com/NotHGM/save-garage/pull/34), [#40](https://github.com/NotHGM/save-garage/pull/40), [#42](https://github.com/NotHGM/save-garage/pull/42), [#41](https://github.com/NotHGM/save-garage/pull/41) |
| **[imdontknow](https://github.com/imdontknow)** | Three names from the game's text missing on the Save data tab: Kyle, Kirk and RunThaGauntlet (`engine/textlabels.py`). | [#414](https://github.com/NotHGM/save-garage/pull/414) |
| **[ImNotTom](https://github.com/ImNotTom)** | The PS5 Pro findings behind the send-back fix. | [#10](https://github.com/NotHGM/save-garage/pull/10) |
| **[LeeXDA21](https://github.com/LeeXDA21)** | Make Bulletproof in the Garage (1.61.0, experimental): bulletproof windows, run-flat tyres and body armour, the game's own armour parts, on a parked car or a car being added, one grade or both grades stacked, and taking them off again (`engine/garage.py` PROTECTION, `ui/app.js`, `ui/styles.css`, `tests/test_vehicle_protection.py`); and the 16-slot trunk test on a PS5. | [#397](https://github.com/NotHGM/save-garage/pull/397), [#370](https://github.com/NotHGM/save-garage/issues/370), [#382](https://github.com/NotHGM/save-garage/issues/382) |
| **[LotteWS](https://github.com/LotteWS)** | The experimental Xbox cloud transfer on Windows: downloading GTA VI's cloud saves from an Xbox and sending edited ones back, tested on an Xbox Series X. | [#120](https://github.com/NotHGM/save-garage/pull/120) |
| **[marczukmichal](https://github.com/marczukmichal)** | The Outfit editor, Equip item by hash and the garment notes, seven StateName words (the tucked T-shirts among them) and the black surgical mask's hash. | [#104](https://github.com/NotHGM/save-garage/issues/104), [#105](https://github.com/NotHGM/save-garage/pull/105), [#106](https://github.com/NotHGM/save-garage/pull/106), [#107](https://github.com/NotHGM/save-garage/pull/107) |
| **[NexusRisen](https://github.com/NexusRisen)** | Fixes for cash stats, edit ordering and GarlicSaves outages, the plate idea, and the Wardrobe's tabs, body-slot previews, 3D model links, outfit photos and 18 more weapon pictures. | [#38](https://github.com/NotHGM/save-garage/pull/38), [#118](https://github.com/NotHGM/save-garage/pull/118) |
| **[ongaudi](https://github.com/ongaudi)** | Clearer warnings on the Completion page when picks would make saving fail: which parts, and why. | [#119](https://github.com/NotHGM/save-garage/pull/119) |
| **[RH-J3](https://github.com/RH-J3)** | The bulletproof parts found and tested on an Xbox Series X (glass, run-flat tyres and body armour), and the Bulletproof row in the studio's Car tab (1.61.0, experimental). | [#395](https://github.com/NotHGM/save-garage/pull/395), [#370](https://github.com/NotHGM/save-garage/issues/370) |
| **[ShujiJaeger](https://github.com/ShujiJaeger)** | The strength, cardio and focus levels and the capacity bars. | [HelloMoon-1/save-garage#4](https://github.com/HelloMoon-1/save-garage/issues/4), [#22](https://github.com/NotHGM/save-garage/pull/22) |
| **[Tushar49](https://github.com/Tushar49)** | Taking off items the game keeps outside the outfit, from the Outfit editor, and room for 60 garments in one outfit. | [#114](https://github.com/NotHGM/save-garage/pull/114), [#115](https://github.com/NotHGM/save-garage/pull/115) |
| **[zemabinks](https://github.com/zemabinks)** | Headlight and tail light tint rows in the studio for imported 3D models that leave them out, and clearing a tint clearing it in the 3D view too (1.61.0). | [#391](https://github.com/NotHGM/save-garage/pull/391) |
| **[Zhiuannnn](https://github.com/Zhiuannnn)** | Handing a GarlicSaves save job that stays queued or times out to the backup service, instead of ending with an internal error. | [#122](https://github.com/NotHGM/save-garage/pull/122) |
| **slaysohard** (on Discord) | The fully unlocked save used to research garages, clothing, properties, the bank tier and the full map. | |
| **Vix (The Chud)** | The idea of making the Body sliders easy to find: their own section in Edit, with Paste a body code at the top (1.62.0). | |

### Translations

The page's languages that came from people outside the project.

- Turkish translation: ultrasliver259-ux (GitHub). The Turkish page and garment names of 1.56.0, the start of Türkçe
  in 1.57.0 ([#293](https://github.com/NotHGM/save-garage/issues/293)). Also the Colours setting of 1.59.2: interface
  colours for protanopia, deuteranopia and tritanopia, and High contrast, with shapes as well as colours for the status
  lights, and Default left exactly as it was (`ui/colour-vision.css`, `ui/colour-vision.js`,
  [#346](https://github.com/NotHGM/save-garage/pull/346)). And the Display setting of 1.60.0: a Light theme, a System
  theme that follows the computer, and text from 100% to 200%, with Dark at 100% left exactly as it was
  (`ui/appearance.css`, `ui/appearance.js`, [#360](https://github.com/NotHGM/save-garage/pull/360)).
- Traditional Chinese translation: [agpple](https://github.com/agpple) (GitHub). The Traditional Chinese (Taiwan) page
  of 1.53.1 to 1.55.0, the start of 繁體中文 in 1.59.1 ([#135](https://github.com/NotHGM/save-garage/pull/135)).

### Research and saves

| Who | Source | What it gave Save Garage |
|---|---|---|
| **slaysohard** (on Discord) | A GTA VI save with nearly everything in the game unlocked: full garages with upgraded vehicles, every clothing item, all properties and the bank's top tier | Decrypting and studying it shows where the game keeps these, which is what editing them in Save Garage builds on: the Premium tier's fourth money box ($2,000,000), and the last 167 of the map's 889 regions, which its game-written map list holds. |
| **drip.zk** | The original story-mode donor save for Dre’Quan’s Widebody Dubsta, shared with DKSus17 | That car's parts and rows in the Garage's Standout vehicles (pull request #92): only their hashes are kept, never the save. |
| **[XenoKing car library](https://www.xenoverse2saveeditor.fun/data/gta6-cars/car_library-v1.11.0.json)** v1.11.0 | Another save editor's public library of vehicle part lists, read as data | 28 of the 54 Standout vehicles' part lists (pull request #92 by DKSus17), each named in `engine/standoutdata.py` with its library entry. Only the part hashes are kept, none of the library's text or code. |
| **A community save** (shared for research; no handle recorded) | A modded GTA VI save whose PlayerSavedOutfits holds saved outfits an editor stored under the game's generic "Outfit" name | Three of its saved outfits (two for Jason, one for Lucia) are offered in the Wardrobe's Saved outfits as experimental, unnamed "Outfit N" presets, each built from real item-catalogue garments and piercings. Only the garment hashes and their colours are kept, never account data. |
| **AlexZero** | The Leonida mod menu | 18 of Lucia's and seven of Jason's saved outfits in the Wardrobe's Saved outfits, and 1,466 more garments in the item catalogue, were captured with it on the owner's PS5 and confirmed there. The outfits and garments are the game's own data: only their hashes, the game's own outfit names and its internal garment names are kept, none of the menu's text. |
| **ricothebold** (on Discord) | In-game checks of his own game-written save | The in-game names of the Garage's garages (Del Rio Boulevard Garage, Southside Storage, Shore Court Garage, Persistence Road Garage, Atlantic Court Garage, Wyatt Motors and Vela Rota Drive Garage) and corrections to four more (Mitchel Auto Center, Bonita Court Garage, 7th Ave Garage and Port Gellhorn Station Garage, the Vintage Vice City Pack's), and that Del Rio Boulevard Garage and Southside Storage appear in a save the game wrote. He also confirmed in the game the name of Jason's Halifax mission watch, Crowex Octane 'Bobby Ambrose' (`3ca00518`), shown in the Wardrobe and the Outfit editor. |
| **someasshole** | The TwistIt research handoff (read as data: nothing in it was run, and none of its files is bundled) | The game's own police standouts, its Law & Order set, behind the Garage's experimental police variants (the Enforcer Coquette, the Valiant Tempesta and the Alpha Bison): each car's preset, model and part list, which Save Garage's own script checks and regenerates (`tools/gen_policevariants.py`, `engine/garagepolicevariants.py`), and the finding that a mod shop refuses a car with tracker words, which Save Garage leaves out of them. someasshole tested the Enforcer Coquette on a PS5. Also what a car's tracker is in a save (a word in its record's parts, and on some cars a row under it), and that taking both out made a mod shop accept the car, tested on a PS5 by someasshole, and that a car the game builds for the first time from a short record can get a tracker of its own: Save Garage's tracker fix (1.50.0: cars added without a tracker, and Remove tracker in the Garage) builds on these findings, checked against Save Garage's own data, with code of its own. |
| **[alfizari](https://github.com/alfizari)** | [GTA-6-Save-decrypt](https://github.com/alfizari/GTA-6-Save-decrypt) | Worked out the save container's encryption, integrity trailer and header checksum. |
| **[earthonion](https://github.com/earthonion)** | | Checksum fixes for that work. |
| **[LilBigJP](https://github.com/LilBigJP)** | [ztrx-ps5-save-import](https://github.com/LilBigJP/ztrx-ps5-save-import) (GPL-3.0) | First documented the Xbox "Save Game Header". |
| **[Marvisak](https://github.com/Marvisak)** and **[trustno1-coder](https://github.com/trustno1-coder)** | [VIctory](https://github.com/Marvisak/VIctory) and [VIctory-NVIDIA](https://github.com/trustno1-coder/VIctory-NVIDIA) (both GPL-3.0) | How these builds keep a title's saves (the folders, the versions and the manifests) and share them (F1 > EXPORT SAVE and IMPORT SAVE), read from their source as documentation, to write saves those builds take. |
| **someasshole** | The TwistIt research notes, shared for Save Garage 1.50.0 and read as data only | The criminal profile readings from a PS5 (+4 shows as Professional, -24.2 to -27 as Hardened) behind the World tab's profile pick, the profile's level field, the PS5 readings of the physique's Body Shape and Muscle value and of attribute slots 28 and 29 behind the notes on Lucia's muscle look (`docs/physique-notes.md`), and 634 joaat-checked names: 87 of them name stats and items in the save (FrontCriminalBarberShopDrugs confirms a gang operation's owner name), the rest are kept for the hash database. Also the finding behind 1.50.0's image allocation check: rebuilt saves whose encrypted image was one SYSTEM_BLOCKS region bigger than their param.sfo declares wouldn't download back from PS Plus cloud storage (CE-100028-1), and setting SAVEDATA_BLOCKS to the image's blocks minus SYSTEM_BLOCKS fixed it in their test. No code or files from the notes are in Save Garage. |
| **[ardax12](https://github.com/ardax12)** | [xbox-cloud-save-downloader](https://github.com/ardax12/xbox-cloud-save-downloader) (MIT) | The layout of an Xbox cloud save download (the `reconstructed/` and `wgs/` folders), read as documentation. |
| **[SixNG](https://github.com/holdmysocks/SixNG)** (GPL-3.0) and **[vicerpf](https://github.com/0x000NULL/vicerpf)** (MIT) | Tools that read the game's archives, run offline and read only on the owner's copy of the game (none of their code and none of the game's files is bundled) | vicerpf decoded the game's item database and English text tables, SixNG its vehicle data, the player characters' outfits and wardrobe definitions and the body-shape presets. From these Save Garage's own scripts take the game's own names for the garments, cosmetics, weapons, weapon parts and vehicles it had no game name for (1.50.0, `tools/gen_gamenames.py`, `engine/gamenames.py`), by the item database's link from each item to its text; the police and emergency vehicle configurations behind the Garage's police and emergency looks and slicktops (`tools/gen_policevariants.py`); Lucia's bunny pyjamas and Jason's police caps and duty shirt (`tools/gen_gamewardrobe.py`); and the body-shape presets in `docs/physique-notes.md`. Only values those scripts check and write out are in Save Garage. |

Notes:

- The save container research of alfizari, earthonion and LilBigJP is credited as gta6-ps5-to-victory credits it.
  None of that code is in Save Garage, and no code from VIctory or VIctory-NVIDIA either.
- Save Garage only links to xbox-cloud-save-downloader, in the steps from an Xbox to a PS5: it doesn't include, run or
  automate it, and never handles Microsoft sign-ins. A player who uses it signs in on Microsoft's own page and downloads
  their own cloud save, read-only.
- **The key values for Xbox-format saves are not part of Save Garage.** They are published in `gta6_save_tool.py` of
  alfizari's GTA-6-Save-decrypt, which has no licence, so Save Garage never ships that file or anything from it: it
  reads four values out of a copy the user gives (or downloads at the user's request, checked by its SHA-256), never
  runs it, and checks the values against a fingerprint that can't be turned back into them.

### Reporters and testers

The reports, investigations and tests that went into a release.

| Who | What they did | Where |
|---|---|---|
| **[NandoWalker](https://github.com/NandoWalker)** | Reported sending back failing on PS5 system software 14.23, the report behind the send-back fix for those consoles (1.31.0). | [#7](https://github.com/NotHGM/save-garage/issues/7) |
| **[Squelette69](https://github.com/Squelette69)** | Reported the BuckMe limit problem behind the BuckMe limit repair, and followed it up. | [#19](https://github.com/NotHGM/save-garage/issues/19), [#26](https://github.com/NotHGM/save-garage/issues/26) |
| **[davoL337](https://github.com/davoL337)** | Found that a VPN running on the computer can stop the send-back, now part of the troubleshooting. | [#30](https://github.com/NotHGM/save-garage/issues/30) |
| **[spec8320](https://github.com/spec8320)** | Asked for picking shooting-range courses one by one, when reporting that gold is written as 4 (1.37.0). | [#37](https://github.com/NotHGM/save-garage/issues/37) |
| **Isaac吃人** | The investigation of a Japanese PS5 behind the transfer diagnostic (1.37.0). | [#40](https://github.com/NotHGM/save-garage/pull/40) |
| **[Houtic](https://github.com/Houtic)** | The report and logs behind sending back to a Japan-only PS5 (1.37.0). | [#43](https://github.com/NotHGM/save-garage/issues/43) |
| **[Cy9oz](https://github.com/Cy9oz)** | Asked for Consumables on the Ammo tab (1.37.0). | [#44](https://github.com/NotHGM/save-garage/issues/44) |
| **[EizoVoid](https://github.com/Eizovoid)** | Tested the story cheat unlock on a PS5. | [GTA-VI-61-CheatCodes-Unlocker](https://github.com/Eizovoid/GTA-VI-61-CheatCodes-Unlocker) |
| **[eversi1ver](https://github.com/eversi1ver)** | Reported that marking SocialMediaPostSaveData entry 89 read re-offers the Chapter 3 "1010 x Grotti Collab", behind the experimental Missed events option; the "entry 89, 0 to 1" method comes from a GTA forum post (1.38.0). | [#29](https://github.com/NotHGM/save-garage/issues/29) |
| **Necrul** (on Discord) | Found why weapon variants added by Save Garage couldn't be equipped (their unlock state stayed 0) and confirmed on a PS5 that state 15 makes them equippable, the fix in 1.44.1. | Discord, 3 Dec 2026 |
| **mr.moony_** (on Discord) | Reported that his Police '19 Buffalo had a tracker and no mod shop would take it, behind the tracker fix (1.50.0). | Discord, 4 Dec 2026 |
| **.pedro22.** (on Discord) | Gave the hash of Jason's Senator mask (`19755ec5`), added to the Wardrobe's item catalogue as an edited item and named in the Wardrobe (1.49.0). | Discord, 4 Dec 2026 |
| **NeoK182** | Tested the Xbox cloud transfer on Windows x64 with 1.50.0: money edits and the re-offered 1010 x Grotti Collab worked on his Xbox. | |
| **jays8043** | Tested the Xbox send-back: the re-offered 1010 x Grotti Collab event worked on the Xbox. | |

### Art, fonts and icons

These are not covered by the GPL, which covers Save Garage's own code and drawings.

| What | Where it comes from | Licence or terms |
|---|---|---|
| **GTA VI artwork** (`ui/art`) | [Rockstar Games' GTA VI website](https://www.rockstargames.com/VI), resized | (c) Rockstar Games / Take-Two Interactive, used in a fan-made tool |
| **Weapon and vehicle pictures** (`ui/art/weapons`, `ui/art/vehicles`) | [GTA Wiki](https://gta.wiki), resized | They show GTA VI and are used as fair use under the wiki's own tag for game images (the wiki's CC BY-NC-SA 3.0 licence covers its text, not these files) |
| **Mission images** (the Missions tab's mission cards, on the assets host, not in the repo) | [GTABase.com's GTA 6 missions guide](https://www.gtabase.com/gta-6/missions/), resized (`tools/gen_missionimages.py`) | GTABase.com's pictures, used with credit: the Missions tab says "Mission images and some descriptions: GTABase.com" with a link to the guide, and the app's Credits view names it too |
| **Mission descriptions** for the 40 story missions the game has no replay text for (`engine/missionbios_gtabase.py`) | Short summaries written for Save Garage from the facts on each mission's page in [GTABase.com's GTA 6 missions guide](https://www.gtabase.com/gta-6/missions/), not copied from it; the other 59 descriptions are the game's own replay text (`engine/missionbios.py`) | Used with credit, as the mission images: the same line on the Missions tab and the same section in the app's Credits view |
| **[Archivo](https://github.com/Omnibus-Type/Archivo)** font | Omnibus-Type | SIL Open Font License 1.1 (`ui/fonts/Archivo-OFL.txt`) |
| **[Onest](https://fonts.google.com/specimen/Onest)** font | The Onest project authors | SIL Open Font License 1.1 (`ui/fonts/Onest-OFL.txt`) |
| **[Lucide](https://lucide.dev)** icons | Lucide Icons and contributors | ISC licence (`ui/icons-LICENSE.txt`) |
| **GitHub and Discord marks** | [Simple Icons](https://simpleicons.org) | CC0 |
| **Teleport map data** (`ui/map`) | Derived from GTA VI's own files (the world height maps, the water, the road graph, the map regions and the navigation mesh) by `tools/gen_teleportmap.py`: height grids, terrain heights, a coastline, the roads, county borders, building boxes, the game's place names and a picture of the map drawn from those heights (no game picture is used) | Game data (c) Rockstar Games / Take-Two Interactive, used in a fan-made tool. Only the numbers and pictures made from it ship; no game file is included |

- **GTA VI artwork and game images are (c) Rockstar Games / Take-Two Interactive**, used in a fan-made tool. Save
  Garage is not made, approved or endorsed by Rockstar Games or Take-Two Interactive.
- [`ui/art/CREDITS.md`](ui/art/CREDITS.md) credits every image, with a link to its source and its uploader, and the
  app shows the same credits in its Credits view.
- The Save Garage wordmark, the app icon and the gun and ammo icons were drawn for Save Garage. `tools/make_art.py`
  draws the scene of the README banner; it contains no game assets.

### Licence

Save Garage is licensed under the GNU General Public License v3.0 (see [LICENSE](LICENSE)), with the additional terms
in [NOTICE](NOTICE). The projects above keep their own licences, as listed with each one.

#### Changes in Save Garage

Modified from the projects above, November 2026:

- New ammo and stats editing (`engine/savedit.py`, `engine/statnames.py`) and the matching API.
- New web interface and artwork (`ui/`, `assets/`, `tools/`).
- Optional access from other devices on the home network, with a client allow-list.
- **1.30.0:** signing in to GarlicSaves with your own account, adapted from GarlicTransfer 0.4.0's device
  authorisation, in place of the shared worker key GarlicSaves has revoked.
- Renamed and rebranded; new default port 7283; comments translated to English.
- **1.31.0 to 1.31.2:** sending back to consoles that ask for the newer console information and IPv6 data (1.31.0,
  GitHub issue #7), ported by HelloMoon-1 (pull request #10) from ImNotTom's findings on a PS5 Pro, and the help that
  names the network adapter when it has no IPv6 address (1.31.1, pull request #14), and the Windows adapter lookup
  without psutil with the launchers adding missing packages (1.31.2, pull request #18), both also by HelloMoon-1.
- **1.32.0:** setting the strength, cardio and focus levels in both places the game keeps them, from ShujiJaeger's
  finding that the game reads them from ScriptCharacterPhysique (HelloMoon-1/save-garage issue #4).
- **1.33.0:** the four capacity bars (pull request #22): writing both attribute copies and the stats' points and rank
  together, and checking on a PS5 that 100 stays after the game saves, from ShujiJaeger.
- **1.33.0:** the send-back hint when the PS5 reconnects without opening the IPv6 data connection, the Windows firewall
  guide (docs/transfer-network.md) and trying another link-local address on a retry (pull request #23), by
  HelloMoon-1.
- **1.35.0:** unlocking the 61 story cheats (engine and API), with EizoVoid's cheat mapping from
  GTA-VI-61-CheatCodes-Unlocker.
- Xbox Series X|S saves, experimental and not tested on an Xbox yet (engine and API): reading, editing and writing the
  game's save container, and converting a save between the PS5 and Xbox versions, ported in part from Noamb15's
  gta6-ps5-to-victory.
- **1.37.0:** saves from other platforms, experimental and not tested there yet: Open a save file takes a save from an
  Xbox Series (a cloud save download), VIctory or Whiplash as well as a PS5 one, the editor works on it as on any file
  on this computer, and it goes back for its own platform or another (VIctory's import zip, a Whiplash backup or slot
  folder, the Xbox files for PC builds, or into a PS5 download's save). The slot files follow Noamb15's
  gta6-ps5-to-victory.
- **1.37.0, by HelloMoon-1:** sending back waits for the last files and ends with a clear message when the PS5 stops
  early (pull request #32), an earlier download can be used again when the saves on the PS5 look unchanged (pull
  request #33), and a save on this computer opens without the PS5, to edit, export or put back into a save of a PS5
  download (pull request #34).
- **1.37.0:** picking shooting-range courses one by one, as spec8320 asked when reporting that gold is written as 4
  (issue #37).
- **1.37.0:** fixes from NexusRisen (pull request #38), rewritten for Save Garage: a cash edit changes only that
  character's cash stat and moves their cash-plus-bank stat with it (the money stats found by name), ammo and cash
  edits go in before a bank edit that takes rows out, a GarlicSaves outage ends a job with its own message, saving
  several saves at once needs the sign-in, the job log keeps an error's whole traceback, a save's list of changes
  survives a restart, putting one save's original back keeps the other saves' edits, the optional tasks percentage is
  worked out as the game does, and the Save data browser takes no negative offset and keeps a character's capacity bars
  and running meters read-only.
- **1.37.0:** the transfer diagnostic, by HelloMoon-1 (pull request #40) from Isaac吃人's investigation of a Japanese
  PS5: when the PS5 asks for information Save Garage can't supply and then stops before any file arrives, a note under
  "The PS5 stopped before any file arrived" says so, and Show details names the request.
- **1.37.0:** ideas rebuilt on Save Garage's own Garage: plates (changing the plate of a car parked in your garages,
  tested on a PS5; a plate for a car you add isn't working yet), built on NexusRisen's pull request #38 and
  HelloMoon-1's pull request #41, and "Add a car here" on any free spot and the "parked here" link in the model list,
  from HelloMoon-1's pull request #41 (not tested on a PS5 yet).
- **1.37.0, by HelloMoon-1** (pull request #42) and a follow-up: a save ends with the zero bytes the game writes (a
  zero byte, then 1 to 16 more up to the 16-byte boundary), so a slot no longer becomes unreadable after Garage
  additions, and files saved on this computer, PS5 file exports and recoveries are padded the same way.
- **1.37.0:** sending back to a Japan-only PS5 (PS5 Digital Edition 日本語専用), which asks for an account value
  (registry key 0x8c0) before it takes a save: Save Garage reads the value from the PS5 when downloading and gives it
  back on send-back. From Houtic's report and logs (issue #43); not tested on a Japan-only PS5 yet.
- **1.37.0:** Consumables on the Ammo tab, asked for by Cy9oz (issue #44): each character's Adrenaline, Zombix,
  Cigarettes and Macizo Cigars go up to the most they can carry (3, 5, 40 and 3), one at a time or with "Max all
  consumables"; tested on a PS5 for Lucia's Adrenaline and Zombix, not yet for Jason's or for the Cigarettes and Macizo
  Cigars.
- A new interface design with GTA VI artwork, character cards, skill rings and weapon and vehicle pictures (see
  [Art, fonts and icons](#art-fonts-and-icons)).
- **1.38.0:** an experimental "Missed events" control in the Completion tab that re-offers the Chapter 3 "1010 x Grotti
  Collab" (issue #29), by marking its announcement post read in SocialMediaPostSaveData (entry 89): "Mark the post read"
  writes the value the forum method uses, "Deliver it to both characters" writes the game's own delivered-and-read
  value. Reported by eversi1ver, from a GTA forum post. Story mode only; not tested on a PS5 on a save past Chapter 4
  yet, where the activity normally can no longer be started.
