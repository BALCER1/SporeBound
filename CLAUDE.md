# SporeBound

First-person roguelite in plain JavaScript + three.js r128 (global `THREE`). No build step.
Repo: https://github.com/BALCER1/SporeBound. Hosted on GitHub Pages at
https://balcer1.github.io/SporeBound/. Supabase is used for accounts,
saves and the lobby list. Co-op is host-based over PeerJS (WebRTC).

## The game in short

- A run is 12 rooms (`CONFIG.stages`) picked on a branching map, alone or with up to 4 players. You start with no weapon, pick 2, fight through,
  put items in a grid and beat the boss. Dying ends the run; nothing from it is kept except the leaderboard entry.
- The map (`RunMap.pickType`): stage 1 is the start room, 5 the Unique room, 7 an elite room that gives a weapon, 11 a rest room, 12 the boss. The
  others are random by weight: combat, event, shop, treasure, and from a bit deeper cellar, elite and rest.
- Finished: start room, treasure room, the Hoard King, all 12 weapons, four enemies, items, shop, twists, co-op, leaderboard.
- Not finished: the rest room, the cellar and the event room are empty block arenas with nothing to do in them. The Hoard King gives no
  rewards. Many pictures are still placeholders.

## Project rules

- Plain JS, no build step, no frameworks. Load libraries with `<script>` tags pinned to exact
  versions (like three.js r128). Never use unpinned or "latest" URLs.
- Match the existing code style and patterns (global objects like `Game`, `Player`, `Enemies`,
  4-space indent).
- Single player must keep working after every change. How the game feels to play
  (movement, weapons, enemy behaviour) stays the same unless that is what the change is for.
- Supabase: only the publishable key goes in code. Never the secret/service_role
  key. Every new table gets row-level security and policies in the same migration. Anything that
  grants rewards, currency, items or achievements must go through server-side Postgres functions,
  never direct client writes.
- Write all SQL as files in `supabase/migrations/` (timestamped). They are run by hand: paste each
  one into the Supabase SQL Editor.
- If Supabase is unreachable, the game must still be playable (show "offline", skip saving).
- Co-op design: host-authoritative over PeerJS (WebRTC). The host runs enemy AI and spawns; guests
  run only their own movement and weapons and render enemies from host snapshots. Supabase is only
  used for accounts, saves, the leaderboard and the lobby list, never for live gameplay traffic. Singleplayer is a
  host with nobody connected, not a separate code path.
- Co-op habits for all new code:
  - Enemies target players through a function, never `Player` directly.
  - All damage to players goes through one function.
  - Gameplay randomness (map, rooms, spawns, loot) uses the seeded RNG. Cosmetic randomness
    (particles, shake, debris) may use `Math.random`.
  - Anything spawned gets a stable id.
  - Items are data with an owner. Run items are lost on death; only permanent things are saved
    to Supabase.
- Tunable gameplay numbers (co-op scaling, timers, player limits) live in `CONFIG`, not hard-coded.
- Pictures: final ones are hand-drawn, and can be reused anywhere (later levels too). A new picture starts as a simple
  placeholder until it is drawn. Never overwrite a finished drawing.

## Running and checking

- Entry point is `Proj.html` (`index.html` only redirects to it). Open with VS Code Live Server
  or any static server. There is no package.json or linter.
- Syntax check a file with `node --check js/<file>.js`.
- Tests: `node tests/run.mjs` (Node 22+ and Chrome, nothing to install; `node tests/run.mjs coop`
  runs one file). The runner serves the folder and plays the real game in headless Chrome with
  Supabase blocked and nothing drawn (Chrome's software renderer crashed in about 1 run in 5), so
  tests cannot check how things look. Three broad files: `basics` (data, pictures, maps, grid, settings), `run` (a
  fight, the board, the shop) and `coop` (host checks). How to write a test is at the top of
  `tests/run.mjs`. The suite is small and quick: the whole GitHub run stays under 40 s,
  so add at most a check or two for a big new feature, wait with `t.until` and never a fixed time,
  and avoid entering more rooms (the slow part).
- GitHub runs the tests on every push and pull request (`.github/workflows/tests.yml`): a tick or a
  cross by each commit, failed checks listed on the run's page.
- Dev mode (Settings > Dev) shows enemy AI state, paths and pack memory. Backtick toggles
  the overlay. It draws every enemy, also the doll's puppet: an error there repeats every frame and
  looks like a freeze, so check new enemies with it on.
- God mode (Settings > Dev, needs dev mode): `Settings.god()`. Per browser, so only the
  player who ticked it. `Players.hurt` skips players with `god` (state bit 256 for remote players),
  own shots deal `CONFIG.god.damage`, and the host lets a god guest's shots past its damage clamp.

## Layout

All files are classic scripts loaded in order by `Proj.html`. They share one global scope.

| File | What it holds |
|---|---|
| `js/db.js` | `DB`: Supabase client, guest sign-in, account upgrade, login, profile name. Sets `DB.status` to `online` or `offline` |
| `js/profile.js` | `Profile`: Profile screen and the player name on the main menu |
| `js/config.js` | `CONFIG` (tunables), `DETAIL` (graphics levels and the `presets` behind Settings > Video > Graphics quality), `BOOT` (saved settings read before the renderer exists) |
| `js/rng.js` | `Rng`: seeded random streams. `Rng.w()` for world generation, `Rng.ai()` for enemy decisions |
| `js/engine.js` | `scene`, `camera`, `renderer`, `Input`, `Player`, `RoomBuilder`, `colTop`, `snapDown` |
| `js/batch.js` | `MeshBatch`: merges a model into few draw calls, one per material (guns, hands and enemies, every detail level). Opt-in `colors` also merges vertex-coloured meshes (Capling). A mesh with `userData.bones` bends with several joints (the golem's skin) |
| `css/*.css` | All page styles, linked from `Proj.html` in this order: `base.css` (colours, fonts, shared controls), `menu.css`, `options.css`, `lobby.css`, `map.css`, `screens.css` (pause, death, event board, inventory...), `hud.css`, `glass.css` (last: the glass menu look) |
| `js/keys.js` | `Keys`: rebindable controls (saved as `sporebound.keys`), key-bind list on the Controls page, `Keys.resetDefaults(msg)` |
| `js/sfx.js` | `Sfx`: every sound, all mp3 files (Web Audio). Not `Audio`, which is the browser's own constructor |
| `js/crosshair.js` | `Crosshair`: builds the `#cross` SVG and the options preview from the crosshair settings |
| `js/settings.js`, `js/perf.js` | `Settings`: the settings screen (see "Menus, settings and audio"). `Perf`: FPS counter (Off / Basic / Detailed); a counter in a top corner sets `--perf-l` / `--perf-r`, which push the stage label, party list and dev panel down |
| `js/rooms/room-kit.js` | `Rooms` registry, `Door`, `RoomKit` (procedural room pieces) |
| `js/rooms/*.js` | One `Rooms.register(type, { build(b, node) })` per room type |
| `js/rooms/start.js` | `Hideout`, `HideoutKit`, `MineCart` and the start room. See "Start room". Tunables in `CONFIG.startRoom`; pictures in `media/start/` |
| `js/rooms/treasure.js` | `Hollow`, `HollowKit`, `RootDoor` and the treasure room, a neon mushroom cave. See "Treasure room". Tunables in `CONFIG.treasure`; pictures in `media/treasure/` |
| `js/rooms/devarena.js` | `DevArena` and the `devarena` room: the DEV seed's test arena (see "DEV seed test arena"). Tunables in `CONFIG.devArena` |
| `js/rooms/devtwists.js` | `DevTwists` and the `devtwists` room: every room twist on demand (see "DEV seed test arena"). Tunables in `CONFIG.devTwists` |
| `js/rooms/events.js` | `Events`: registry of room events (`register`, `pick(node)`, `devSeed`, `fromSeed`), used by Event rooms and by the Boss room for chapter bosses. See "Event rooms and the Hoard King" |
| `js/rooms/midden.js` | `HKPile` and the `hoardKing` event's room, The Midden (heightfield trash heap, hall detail, pillars, floor telegraph marks, phase moods, roots, collapse, door seal) |
| `js/weapons/weapon-kit.js` | `WeaponKit`, `WeaponBuilder`, `SporeFX`, `SporeProjectiles`, `Weapon`, `WeaponView`, `WeaponModels`, `Weapons` registry |
| `js/weapons/pixel-skin.js` | `PixelSkin`: the pixel look of the weapons and turrets (shapes, palettes, patterns), `PixelTiles`: the same for the doll and its puppet. See "Pixel weapons" |
| `js/weapons/ground-fx.js` | `GroundFX`: slam effects (purple shockwave, radius flash and edge ring, sparks, floor-coloured debris, dust, crack decal with glowing cracks), floor colour sampling |
| `js/weapons/{shotgun,rifle,sniper,pistols,spear,hammer}.js` | One `Weapons.register(id, def)` each. `sniper.js` also has `Stakes` |
| `js/weapons/melee-kit.js`, `js/weapons/{wrench,sword}.js` | `MeleeKit` (shared rough one-handed swing) and the two melee weapons that use it. See "Wrench, sword and turrets" |
| `js/magic.js`, `js/weapons/{wand,staff,symbols,doll}.js` | `Magic` and the weapons that use it. See "Magic weapons". Tunables in `CONFIG.magic` |
| `js/shade.js` | `Shade`: dark pixel wisps that rise off things, and pools of shadow on the floor (the doll's golem). See "Magic weapons" |
| `js/enemies/ragdoll.js` | The doll's golem: `RagKit`, `RagDoll`, `RagDollMind`, `Puppets`. See "Magic weapons" |
| `js/turrets.js` | `Turrets`: the wrench's turrets (host-run, enemy targets, co-op sync). Tunables in `CONFIG.turret` |
| `js/hands.js` | `HandKit`, `HandShapes`, `Hand`, `Hands` (grip-driven hands) |
| `js/weapons/arsenal.js` | `Arsenal`: local player's weapons, input, HUD, two-pass render |
| `js/vitals.js` | `Vitals`: local player HP, damage flash, hit direction marks |
| `js/players.js` | `Players`: list of player records (local one mirrors `Player`/`Vitals`/`Arsenal`), `Players.hurt` (the one damage function) |
| `js/items.js` | `Items`: run items, the grid, sets and bonuses. See "Items, event board and threat" |
| `js/inventory.js` | `Inventory`: inventory screen and the HUD item row |
| `js/board.js` | `Board`: sealed rooms, the event board and the heal for clearing a room |
| `js/spores.js` | `Spores`: the party's wallet for the run. See "Spores". Icon `media/hud/spore.png` |
| `js/levels.js` | `Levels`: the party's EXP bar and level for the run. See "Levels" |
| `js/unique.js`, `js/rooms/unique.js` | `UniqueRoom`: the Unique room's three plinths (offer, picks, the `unique` spend kind, cards, beams) and the hall around them. See "Unique room". Tunables in `CONFIG.unique` |
| `js/loadout.js` | `Loadout`: the weapons found during the run. See "Finding weapons" |
| `js/twists.js`, `js/twist-rules.js` | `Twists`, `TwistKit`: one random rule in half of the combat and elite rooms. See "Room twists" |
| `js/shop.js` | `Shop`: stalls, healing and shopkeepers. See "Shop" |
| `js/threat.js` | `Threat`: difficulty, the run clock and enemy scaling |
| `js/damage-numbers.js` | `DamageNumbers`: floating damage numbers for the local player's own hits (Settings > Gameplay) |
| `js/bossbar.js` | `BossBar`: Souls-style boss health bar, title card and victory text (`--boss-*` in `css/hud.css`, font `--font-boss`) |
| `js/enemies/nav.js` | `NavGrid`: grid, A*, flow fields, line of sight |
| `js/enemies/enemy-kit.js` | `Memory`, `Enemy`, `Pack`, `HiveMind`, `Enemies`, `CommFX`, `EnemyShots` (enemy projectiles), `Hazards` (lingering area effects), `DevView` |
| `js/enemies/shellcap.js` | `ShellcapKit`, `Shellcap` (model, damage, animation), `ShellcapMind` (AI) |
| `js/enemies/capling.js` | `CaplingKit`, `Capling` (armoured minion), `CaplingMind` (one shared brain per room) |
| `js/enemies/hoardmane.js` | `HoardmaneKit`, `Hoardmane` (rare brute, mini-boss), `HoardmaneMind`, its `EnemyShots` / `Hazards` kinds, `HOARDMANE_DEF` |
| `js/enemies/thumpcap.js` | The Spitecap (internal id `thumpcap`): `ThumpcapKit`, `Thumpcap`, `ThumpcapMind`, its `EnemyShots` / `Hazards` kinds, `THUMPCAP_DEF` |
| `js/enemies/hoardking.js` | `HK`, `HKProp` / `HKPropMind` (pile supports, healing pods; `hk-heart` is unused), `HoardKing extends Hoardmane`, `HoardKingMind extends HoardmaneMind`, `HOARDKING_DEF`, kinds `hk-junk` / `hk-mark`. See "Event rooms and the Hoard King" |
| `js/map.js` | `RunMap` (run graph), `MapView` (2D map screen: `themes` per light/dark (always dark), `nodeColors` per room type, `ICONS` drawn with `Path2D` on nodes and as SVG in the legend) |
| `js/net.js` | `Net`: PeerJS connection, host and guest roles, roster, lobby heartbeat, message handlers |
| `js/lobby.js` | `Lobby`: Multiplayer, Host, Join and Lobby screens (Ready, Start, Kick), invite links |
| `js/lobby-stage.js` | `LobbyStage`: the 3D waiting room behind the Lobby screen (podiums, player `Avatar`s, name plates). See "Lobby waiting room". Tunables in `CONFIG.lobbyStage` |
| `js/coop.js` | `Avatar` (remote player blob with gun and hands), `Coop`: player state sync, room travel, party indicator |
| `js/life.js` | `Life`: downed, bleed-out, spectator camera, hold-E revive, shop vending machine respawn |
| `js/party-board.js` | `PartyBoard`: party screen held open with the `party` key (Tab) while playing: static blob picture per player colour, name, status, weapon, health, ping bars and route from `Net.links`. Tunables in `CONFIG.party` |
| `js/mobile.js` | `Mobile`: temporary touch controls (move stick, drag to look, buttons). On for coarse-pointer touch devices, `?touch=1` / `?touch=0` force it. Buttons press actions through `Keys.setVirtual`; the stick feeds `Player.update` through `Mobile.axis()`; `Game.lock` skips pointer lock. Tunables in `CONFIG.touch` |
| `js/loading.js` | `Loading`: loading screen on every room entry (see "Loading screen and intro"). Pictures in `media/loading/`. Tunables in `CONFIG.loading` |
| `js/intro.js` | `Intro`: SporeBound title card (HTML and CSS, no image) over the main menu when the page opens. Tunables in `CONFIG.intro` |
| `js/run-stats.js` | `RunStats`: run time, rooms cleared, the local player's kills and the seed on the death and run complete screens |
| `js/leaderboard.js` | `Leaderboard`: the global leaderboard screen (state `leaderboard`, main menu) and sending finished runs. See "Leaderboard" |
| `js/menus.js` | `Menus`: interface sounds for buttons and screen changes, `html.in-run` for options over a run |
| `js/game.js` | `Game`: states, screens, room lifecycle, main loop |

## Things that bite

- Global names are shared across files. Already taken: `rand`, `randInt` (map.js), `GRAV`,
  `clamp01`, `clampN`, `wrapAngle`, and scratch objects `_ev`, `_ev2`, `_sv`, `_sv2`, `_wv`, `_wq`,
  `_hp`, `_hq`, `_hs`, `_hm`, `_bm`, `_bn`, `_bv`, `_ik`, `_qa`, `_qb`, `_qf`, `_eu`, `_gfv`, `_gfv2`,
  `_gfq`, `_gfm`, `_gfs`, `_gfc`, `_hdv`, `_hdv2` (hoardmane.js), and in thumpcap.js `TC`, `TC_PATTERNS`,
  `TC_PATTERN_NAMES`, `TC_GLOW`, `TC_EYE`, `TC_DROP`, `TC_POLE`, `TC_POLE_OUT`, `TC_POLE_FWD`, `TC_KNEE`, `TC_COLOR`, `_tcv`,
  `_tcv2`, `_tcv3`, `_tcv4`, `_tcv5`, `_tcq`, `_tcq2`, `_tcq3`, `_tcm`, `_tcs`, `ThumpcapKit`, `Thumpcap`, `ThumpcapMind`, `THUMPCAP_DEF`. Also `Events`, `BossBar`, `HKPile`, `_hkv`, `_hkv2`, `_hkc`, `_hkc2`, `HK`, `HKProp`, `HKPropMind`, `HoardKing`,
  `HoardKingMind`, `HOARDKING_DEF`, `_hkq`, `_hkz`, `BossCam`, `_mdm`, `_mdq`, `_mdup`, `MeleeKit`, `Magic`, `Shade`, `Turrets`, `Inventory`, `Board`, `Spores`, `Shop`, `Levels`, `UniqueRoom`, `Twists`, `DevTwists`, `TwistKit`, `TwistRunnerMind`, `TwistFriendMind`, `Blood`, `RagKit`, `RagDoll`, `RagDollMind`, `Puppets`, `Loadout`, `PixelSkin`, `PixelTiles`, `WeaponModels`, `Stakes`, `Hideout`, `HideoutKit`, `MineCart`, `Hollow`, `HollowKit`, `RootDoor`.
  And `BATCH_MASK`, `_noHit`, `Batch` (batch.js); `CAPLING_HITS`, `CAPLING_MOODS`, `CAPLING_HELMS`, `CP`, `CP_KEYS`,
  `CP_PAIRS`, `_cv`, `cpEase`, `cpLerp`, `caplingPose`, `CP_COLOR` (capling.js); `_sphere`, `boneQuat`, `SporeCloud`
  (enemy-kit.js); `HM_ITEMS`, `HM_ITEM_COLOR`, `HM_EYE`, `HM_HITS`, `HM_ITEM_KEYS`, `HM_ITEM_MAT`, `HM_ITEM_NAMES`,
  `HM`, `HM_KEYS`, `HM_PAIRS`, `HM_COLOR`, `hmEase`, `hmLerp`, `hmLerpA`, `hmBump`, `hoardPose`, `hmTorso`,
  `hmTorsoNormal`, `HM_BITS`, `HM_DANGLES` (hoardmane.js); `Nav`, `NavHeap` (nav.js); `SHELLCAP_MOODS`,
  `SHELLCAP_HITS`, `SC`, `GAIT_WALK`, `GAIT_RUN`, `LIMB_REST`, `LEG_POLE`, `ARM_POLE`, `FIST_REACH`, `_noRay`,
  `_rest`, `fistGeo`, `SC_DEATH`, `_span`, `_dark`, `scEase`, `sampleVerts`, `spanY`, `shellcapPose`,
  `SHELLCAP_SCALARS`, `SHELLCAP_ARMS` (shellcap.js); `sun` (engine.js); `DevItems` (devitems.js); `Spring`
  (weapon-kit.js). A new file that declares one of these with `const` breaks the page.
- Enemy subclasses share `Enemy`'s fields, and `Enemies.spawn` writes some after the constructor
  (`spd`, `atk`: threat scaling numbers). A subclass that keeps its own data under one of those names
  loses it (that is why the Hoard King's attack timers are called `atkAt`).
  Check `grep "this\.<name>" js/enemies/enemy-kit.js` before naming a new enemy field.
- `Game.state` is both "which screen is showing" and "is the simulation running". In singleplayer
  the sim only ticks in `'playing'`, and losing pointer lock sets `'paused'`. While `Coop.running`
  it also ticks in `Game.liveStates` (paused, options, mapview, entering, map), with `Input.keys`
  cleared so an open menu cannot move the player.
- `Game.loop` asks for its next frame first, so an error thrown in a frame costs that frame and shows
  in the console instead of freezing the game. So watch the console when testing.
- `Game.present` says whether the local player is physically in the loaded room. A co-op host on
  the waiting map has a room loaded but is not present. `Game.roomKey` is `'layer:index'`.
- Headless Chrome cannot take pointer lock, so `enterRoom` ends in `'paused'` there. `enterRoom`
  returns at once and the room is built a few frames later behind the loading screen: wait until
  `Loading.active` is false (several seconds under SwiftShader) before setting `'playing'` by hand, and set it again after
  the pointer-lock error lands (keep re-setting it). Under automation (`navigator.webdriver`) or
  with `?intro=0` the game opens straight on the main menu with no intro. SwiftShader runs at about 10 fps and `dt`
  is capped at 0.05, so wait on weapon time (`prevFireT` / `prevActT`, which is what the pose
  used) rather than wall-clock sleeps, and freeze with `Game.state = 'paused'` before a screenshot.
- `Player.moveScale` and `Player.noJump` are set every frame by `Arsenal.update` from the held
  weapon's `def.move(w)` (1 and false when it has none). Movement code that changes speed must
  multiply by `moveScale`, not overwrite it.
- First-person guns render in a second pass: `WeaponView` uses its own 55 degree camera that sees
  only layer 1. A `Weapon` that is never passed to `WeaponView.attach` stays on layer 0 and renders
  as a normal world object.
- Batching (every detail level) moves source meshes to layer 30 (`BATCH_LAYER`) and draws a merged proxy.
  Raycasts that should hit batched models must enable that layer (`Arsenal.ray` does).
- `Arsenal.trace` raycasts `Game.room.group` only. Enemies live inside it. Anything that shots
  should pass through must not be parented there.
- A `Weapon` takes `opts.lod` (detail level for that one gun) and `opts.remote` (no muzzle lights). Without `opts.lod` it follows the global `DETAIL.guns`. Shellcap
  geometry reads `DETAIL.enemies`.
- `index.html` forwards the query string and hash to `Proj.html`. Links that must survive without
  JavaScript should point at `Proj.html` directly.
- `Input.init` blocks the default action of Space except inside form fields. New text inputs work,
  but anything else that needs Space must be handled the same way.


## Rendering performance

- No shader may compile during play: each compile is a visible hitch. `Loading.warmEffects` adds a
  hidden sample of everything that first appears mid-run to the loading compile: the held gun
  batched (guns batch on their first update, and the batched copy is skinned, a different shader),
  one gun particle bucket, one shot trail and body (`SporeProjectiles.make`, then kept in its pool), `GroundFX.init()`, every `EnemyShots` kind's `mesh()`, every `Hazards`
  kind's look, a batched stand-in of the Capling materials (`warmBatch`; Caplings join fights
  late), the room's `b.warm(group)` and each enemy's `warm(group)`. Sample materials are never
  disposed, so three.js keeps the shaders for the session (it frees a shader once no live material
  uses it, and effects dispose theirs when they end, so the next one would compile it again). A new
  effect with its own shader needs a sample there (or in its room's or enemy's `warm`). Check: count
  `renderer.info.programs` after loading and after a fight (the Midden: 29 and 29). Do not patch
  `Material.prototype.onBeforeCompile` to watch compiles: its text is part of the cache key, so
  every material after the patch looks new.
- Light counts must stay constant. three.js r128 shares one light state between the world pass
  and the gun pass, and bakes light counts into shaders. If a pass's light count changes, every lit
  material re-checks its shader (every frame, if the passes differ) or compiles a new one.
  - `WeaponView.addLights` adds 3 zero-intensity directional lights on layer 0 (`pads`) to match
    the 3 gun-pass lights. Adding a gun-pass light needs another pad.
  - Muzzle flash lights are fixed slots on the camera (`Arsenal.muzzleLights`, as many as the gun
    with the most flashes, only at Lighting High). `WeaponBuilder.flash` lights are never added to
    the scene; `Arsenal.syncMuzzleLights` copies them each frame. Never add lights inside a gun.
- `MeshBatch` merges guns, hands and enemies at every detail level; detail only changes model
  resolution. Anything a batched model shows must use materials `MeshBatch.eligible` accepts, or
  it is drawn separately (transparent, vertex colours, shader materials, tubes).
- `WeaponBuilder.compact` runs after every weapon's `build` and `init` (opt out with
  `compact: false`). It bakes static detail meshes into one mesh per parent and material. A mesh
  survives only if it is a `b.part`, is reachable from the returned parts object or `w.data`, or
  has children, a name, user data, transparency or special drawing. So any mesh a weapon animates,
  hides or swaps must be kept in the parts object (all weapons already do this).
- Gun particles (`SporeFX`, little cubes and coarse rings) are one `InstancedMesh` per space (gun rig or world), shape and
  blending, coloured by a per-instance `fxTint` attribute (r128's `instanceColor` does not reach
  the basic material's fragment shader). Normal-blended particles are sorted back to front.
- Hands are smooth tubes (`HandShapes.loft`, rows of rings; `PALM` is the palm's outline) built per detail
  level (`HandShapes.LEVELS`: points round and rings along each piece; one shared geometry set per level, the
  same pieces at every level). Each finger segment starts with a ball round its joint, so a bent finger stays
  closed; the ball of the thumb is fixed to the palm. A piece is two halves: `shell` (back) and `flesh` (palm
  side). The backs stay plain for glowing markings: their uvs run v 0 at the wrist to 1 at the middle
  fingertip, u 0.5 on the piece's middle line. Grips count on the joints, sockets and `HandKit.PALM` in
  `Hand`, so shapes can change but those cannot. The local hands follow `DETAIL.guns`, teammates' hands
  `DETAIL.remoteGuns`; `Hands.setDetail` swaps the geometry in place (Settings and
  `Coop.rebuildWeapons` call it). About 10.2k / 4.5k / 1.8k triangles for the pair.
- Teammates' guns are cached per `Avatar` (`weapons` map; `stow` and `dropWeapons`). Settings
  changes call `Coop.rebuildWeapons`, which drops the cache.
- Settings > Video > Graphics quality picks one of `DETAIL.presets` (high, medium, low), which sets gun
  and enemy detail, lighting, particles, death effects, antialiasing, the pixel ratio cap and
  teammates' gun detail (`DETAIL.remoteGuns`). Render scale multiplies on top.
- Room pieces are one mesh: `RoomBuilder.merge` (called by `Game.buildRoom` after the room def's `build`)
  puts every `deco` box that never moves (`mesh.userData.fixed`, set by `deco`) into one vertex-coloured
  mesh, drawn small to large. The original boxes stay in a hidden group for rays (shots, sight, floor
  colour). A box from `deco` that a room moves, hides or recolours after `build` needs
  `userData.fixed = false`; a static mesh made by hand from a plain box can set it to true.
- `Arsenal.render` hides `Game.room.group` for the gun pass (nothing in it is on layer 1).
- The HUD must not change anything every frame that the browser has to repaint: write an element only
  when its value changed, move things with `transform` / `opacity` only (never a mask or background
  position), and stop decorative loops under `html.q-low`. The clock's hundredths update 20 times a second.
- The renderer asks for the faster graphics card (`powerPreference`), which browsers may ignore.
  Settings > Video names the card in use (`Settings.graphicsCard`).
- `renderer` is a `let`: an antialiasing change calls `rebuildRenderer` (engine.js), which swaps
  in a new WebGLRenderer and canvas without reloading the page. Always read `renderer` and
  `renderer.domElement` at the moment you need them; never store them or put listeners on the canvas.

## Players, targeting and damage

- `Players.list` holds one record per player: `pos`, `vel`, `eye`, `aim`, `hpF`, `reloading`,
  `sprinting`, `onGround`, `inRoom`, `down`. The local record shares `Player.pos` and
  `Player.vel` and is refreshed by `Players.update` each frame. Remote records are filled from the
  network.
- `Enemies.targets` is the players enemies may attack this frame (`inRoom` and not `down`). Enemy
  code uses `e.target` (a player record) and never `Player`, `Vitals` or `Arsenal`. `Player` is
  still fine in code that is about the local player (movement, HUD, camera, doors).
- `HiveMind.retarget` picks `e.target`: seen and nearer players score higher, the current target
  gets a bonus, a recent attacker gets a bonus, and a switch is blocked for `CONFIG.targeting.hold`
  seconds and during locked actions. With one player it never changes.
- `Memory` keeps one track per player id. Every method takes the player: `mem.age(T, now)`,
  `mem.saw(T, pos, vel, now)`, `mem.predict(T, now, out)`, `mem.track(T).pos`.
- Chase flow fields are per player: `nav.flowTo(player, cell, now)`. Per-player nav data is in
  `player.nav`.
- All damage and knockback to a player goes through `Players.hurt(player, amount, opts)`. It
  rounds, applies `Players.damageScale`, and either applies it locally or calls
  `Players.onRemoteHurt`.
- Slows go through `Players.slow(player, k, seconds)` (`k` = speed multiplier, 0.45 = 45%). Local:
  `Player.slow` (the strongest running slow wins, the longest time); remote: `Players.onRemoteSlow`,
  Coop's `slow` message. `Player.update` multiplies the move speed by `Player.slowScale()` on top of
  `moveScale`. Vitals shows green drips and a SLOWED tag. Not skipped for god mode (it never deals
  damage), skipped for downed players.
- Shots carry `shot.by` (the shooting player record). Noise carries `by` too.
- Enemies have `e.id` (1..n per room, in spawn order) and `Enemies.get(id)`. Shellcap parts have
  ids: plates use their name, other parts use an index. `e.partById(id)` returns `{ part, mesh }`.
- Singleplayer regression check: a scripted fight with a fixed seed, fixed timestep and a seeded
  `Math.random` is fully deterministic. Record it before an AI refactor and compare after.

## Networking and lobbies

- Library: PeerJS 1.5.5 (global `Peer`), pinned in `Proj.html`. PeerJS uses its public signalling server.
- Relay: `Net.relay()` gets short-lived Cloudflare TURN credentials from the Supabase Edge Function
  `supabase/functions/turn/index.ts` (secrets `CF_TURN_KEY_ID`, `CF_TURN_API_TOKEN` live only in
  Supabase) and `Net.openPeer` passes them to PeerJS. WebRTC still prefers a direct route; the
  relay is what makes networks with client isolation (college Wi-Fi, Ethernet and Wi-Fi on
  separate VLANs) work. If the function is missing or fails, PeerJS's default servers are used.
  Settings are in `CONFIG.relay`. The function is deployed by pasting it in the dashboard.
- `Net.role` is `null`, `'host'` or `'guest'`. A player's id is their PeerJS id. `Net.roster` is
  `[{ id, name, host, ready, c }]`, owned by the host and broadcast on every change. `c` is the
  player's colour (index into `Coop.COLORS`), the lowest free one when they joined (`Net.freeColor`),
  so nobody changes colour when someone leaves. Use `Coop.colorOf(id)` for a player's colour
  (avatars, the party screen, the lobby).
- Messages are JSON objects `{ t: type, ... }` on one reliable connection per guest. Register a
  handler with `Net.on(type, (msg, fromId) => ...)`. `fromId` is null on guests (it came from the
  host). Send with `Net.send` (guest to host), `Net.broadcast` and `Net.sendTo` (host).
- Built-in types: `hello`, `welcome`, `reject`, `roster`, `ping`, `pong`, `bye`, `closed`, `start`,
  `ready` (guest to host: `r` true/false, its own entry only, ignored after the start). `closed`
  carries `why`, which is `kicked` when the host removed the guest (`Net.kick`).
  The host's `ping` (every `CONFIG.lobby.pingEvery` s) carries `s` (its clock) and `l`, the link
  table; guests echo `s` in `pong`, which gives the host each guest's round trip. `Net.links` is
  `{ guestId: [ping ms or -1, route, lagging] }` on every client; route (`Net.routeOf`, from the
  selected ICE candidate pair) is `'direct'`, `'lan'`, `'relay'` or `''`.
- In game (`'playing'`) Tab's browser default is always blocked (`Input.init`), so it never moves
  focus, whatever it is bound to.
  Bump `CONFIG.netVersion` whenever the message format or shared game rules change, so mismatched
  builds refuse to connect.
- The host checks version, started, full and password again when a guest connects, even though
  `join_lobby` already did.
- Players cannot read or write `lobbies` at all (RLS on, no policies). Server functions:
  `create_lobby`, `heartbeat_lobby`, `close_lobby`, `list_lobbies`, `get_lobby`, `join_lobby`.
  `join_lobby` returns `{ ok, error }` instead of raising, so wrong-password counts are kept.
- LAN: there is no separate LAN lobby type. Every host and every Join list or join call sends the
  public addresses STUN reports for the device (`Net.publicAddrs()`, `p_addrs`); the server adds
  the request address and compares hashes (`net_keys`: full IPv4, IPv6 /64, private addresses
  ignored). `list_lobbies` returns `on_lan` (host on the caller's network: tagged LAN, listed
  first) and `join_lobby` returns `on_lan` too. When it is true, `Net.join` calls
  `opts.beforeLan`, where `Lobby` asks for the microphone once and stops it at once: browsers only
  expose real local IPs (instead of `.local` mDNS names) to pages with media permission, so the
  devices can connect directly instead of through the relay. Lobbies with the `is_lan` flag
  are only listed on their own network.
- `Game.toMenu` leaves the session. `Net.onClosed` (host left or connection lost) sends a guest to
  the main menu with a message.
- Two-player tests: two separate headless Chrome instances with their own profiles connect over
  real PeerJS while `*.supabase.co` is mocked.

## Co-op run flow

- `Coop.begin()` runs when the host presses Start and when a guest receives `start`. `Coop.end()`
  runs from `Game.toMenu` and when the connection closes. While `Coop.running`, the local player
  record uses `Net.id` as its id, and remote players are added to `Players.list`.
- Only the host picks rooms. `Coop.hostPick(node)` builds the room (behind its loading screen),
  then broadcasts `room` from `enterRoom`'s `after` callback, so a guest's `enq` finds it. Guests
  on the waiting map enter at once. Guests still in the old room get a prompt and are moved after
  `CONFIG.travelCountdown` seconds, or as soon as they are back in `'playing'`.
- Passing the door calls `Coop.atDoor()`. A guest unloads its room and waits on a read-only map.
  The host keeps the old room loaded and simulated until it picks the next one.
- Combat and elite rooms are sealed until cleared, and their door opens the event board first
  (`Board`, js/board.js): `Game.leaveRoom` runs `Board.open(then)` and goes on to `Coop.atDoor`
  after it. A guest moved on by the travel countdown gets its board from `Coop.travel`. Once the
  host picks the next room (`room`, `Board.hostMoved`), anyone still on the board or its inventory
  has `CONFIG.board.coopWait` seconds. `'board'` and `'inventory'` are in `Game.liveStates`.
- Every player sends its state `CONFIG.netRate` times a second: guests send `st` to the host, the
  host broadcasts `ps` with everyone. The array layout is in `Coop.mine` and `Coop.apply`. The
  state includes the room key, which is how `inRoom` is decided on every client.
- Remote weapons mirror the sender's weapon `state`, `altHeld` and `ammo`, and replay `fire` events
  (the options that were passed to `Weapon.fire`). They are built with no `onShot`, so they never
  deal damage.
- Avatars live in `Coop.group`, outside `Game.room.group`, so shots pass through teammates.
- Guests build rooms with `Enemies.loadPuppets` instead of `Enemies.load`.

## Downed, spectating and respawn

- Player records have `down` and `dead`. Alive: both false. Downed: `down`. Spectating: `down` and
  `dead`. Anything that skips `down` (`Players.active`, `Players.hurt`, enemy targeting) skips
  spectators too. The local player's flags are owned by `Life`; remote flags come from state bits
  64 (down) and 128 (dead) (also 256 god, 512 crouching, 1024 loading, 2048 twist cards sliding, 4096 dashing).
- Reaching 0 HP calls `Life.goDown`. The host (or singleplayer) loses the run when every player in
  `Players.list` is `down`, then broadcasts `lost`. So singleplayer dies at once.
- Downed: no movement or weapons, camera at `CONFIG.downed.eye`, bleeds out after
  `CONFIG.downed.bleedout` seconds. A downed player moved on with the party becomes a spectator.
- Bleeding out loses every run item; `CONFIG.spores.bleed` (40%) of their value goes into the wallet
  first (`Spores.bleedOut`, a guest's `bo`).
- Revive: hold E near a downed teammate for `CONFIG.downed.reviveTime`. The state array carries the
  reviver's target id and progress (fields 15 and 16). Guests send `rv`; the host checks it in
  `Life.grantRevive` and sends `up` to the target. The bleed-out timer pauses while a teammate
  is holding E on you (`Life.helper()`).
- Spectators keep `Game.present` true (so they get enemy snapshots) but never move. The camera sits
  in the watched player's `Avatar` head (body, eyes and label hidden), using the spectator's own
  FOV and graphics settings. Click to switch. Dead guests travel with the party at once. A dead host
  gets the room-pick map when a living teammate leaves through the door (`Coop.leftRoom`).
- Respawn: the shop has `RoomKit.vending` (`room.vending`). E near it sends `vend` to the host;
  `Life.vend` respawns every dead player in the room (`respawn` message), uses up a charge
  (`CONFIG.vending.uses`, 0 = unlimited) and broadcasts `vended`.

## Items, event board and threat

Items (`js/items.js`, tunables in `CONFIG.items`):

- 16 stat items and 3 uniques. The local player's are `{ uid, id, owner, x, y, rot }`: grid cell and quarter turns, x -1 = loose, which does not count. Lost at
  run start and on bleed-out.
- The grid: `shape(id, rot)`, `occupied`, `covers`, `fits`, `findSpot`, `place`, and `sanitize` for layouts from the network. Its size is `gridSize()`.
- Sets: the biggest edge-touching group per tag gives a bonus (`CONFIG.items.sets`).
- `Items.mod(key, weapon)` adds up placed items and sets: `damage` (`Arsenal.shoot`), `rate` (`Weapon.rateScale`), `speed` (`Player.moveScale`), and max HP
  (`Vitals.max`). `Items.watch(fn)` runs on every change.
- Dev console: `Items.give(id, n)`, `take`, `list`, `stats`.

Inventory (`js/inventory.js`, state `'inventory'`, key I):

- Drag, R / right click / wheel to turn, drop on one item to swap, drop on "Turn into Spores". `drawLinks` outlines the linked groups.
- `open({ hold, must, deadline, then })` is how the event board and the rooms use it. `#itemRow` is the HUD row.
- `picture(id, rot, cell)`: `media/items/<id>.png`, 64 px a cell, drawn unturned. A missing picture still shows the shape.

Event board and sealed rooms (`js/board.js`, state `'board'`):

- A room def with `sealed: true` (combat, elite) keeps its door locked until every enemy that counts is dead. Clears are remembered per room key.
- The board opens from `Game.leaveRoom` / `Coop.travel`: pick 1 of 3. `offers(key, slot, n)` has its own seeded stream per room, party colour slot and number of
  rerolls. Rarity weights (`CONFIG.items.roll`) slide with depth.
- Co-op: after the host picks the next room, `CONFIG.board.coopWait` s are left, then the rarest card is taken. Host checks: `pk`, `remotePick`, `allowed`.

Threat (`js/threat.js`, tunables in `CONFIG.threat`):

- Difficulty: the main menu's picker (`Settings.values.difficulty`), a vote in the co-op lobby.
- `compute(partySize)` gives the threat and the per-stat multipliers that `Enemies.load` reads.
- The run clock (`tick`) runs in combat, elite and boss rooms. The host owns it and sends `clk`. `#runClock` is drawn from `media/hud/runclock/`; the tier names
  are drawn into `tiers/tier-N.png`, so renaming a tier needs new pictures. `paintTier(i)` puts the tier colour on the page as `--tier` / `--tier-ink`.

## Spores

`js/spores.js`, the party's one wallet for the run. Tunables in `CONFIG.spores`. Lost when the run ends
(`Spores.reset` in `Game.startRun`), never saved to Supabase.

- Only the host (or singleplayer) changes it (`Spores.writer()`, `add`, `take`); each change is
  broadcast as `sw` { n: total, d: change, w: why }. Guests only mirror it.
- Kills: `Enemies.kill` on the host (not on puppets) calls `Spores.onKill`, `CONFIG.spores.drop[type]`.
  Enemies from `Enemies.spawnLive` get `e.noLoot` and pay nothing (thrown Caplings, the King's pods);
  `DevArena.summon` clears it. `noKill` enemies never pay. Any host-side death counts, turrets and
  hazards included.
- Conversions: `Items.convert` calls `Items.onConvert(spores, item, owned)` before the item leaves.
  The host adds it; a guest sends `cv` { i } for an owned item (it reaches the host before the new
  `inv`, and the host pays only if its copy in `Items.party` has the item, removing it there). A
  guest's turned-down board card is paid from `pk` (`k` -1, `c` = card) in `Board.remotePick`.
- Bleed-out: `Life.toSpectator` calls `Spores.bleedOut()` before `Items.clear()`. A guest sends `bo`;
  the host pays `bleed` x the value of its copy of that guest's items, only while the guest is `down`,
  and empties the copy (so once).
- Spending: `Spores.spend(kind, data, done(ok, reply))` with `Spores.kinds[kind] = { cost(by, data)
  -> Spores or -1, apply(by, data) -> reply fields }`. The host runs it at once; a guest sends `buy`
  { q, w: kind, ...data } and the host answers `buy` { q, ok, ...reply }. `by` is a player record.
  Kinds: `shop` and `heal` (js/shop.js), `weapon` (js/loadout.js), `unique`, `treasure` and `reroll` (js/board.js; price `reroll.base + reroll.step x` that player's rerolls this
  run, `Spores.rerolls` locally, `Board.rolls[id].count` on the host for guests).
- Shown on the HUD (`#wallet`), on the event board (`#boardSpores` with the Reroll button) and in the
  inventory header (`#invSpores`). `Spores.watch(fn)` runs after every change; `Spores.icon()` makes
  the spore `<img>`.
- Clearing a sealed room heals every player in it `clearHeal` of max HP (in `Board.update`, each
  client its own player, not while down).

## Levels

`js/levels.js`, the party's one EXP bar for the run. Tunables in `CONFIG.levels`. Lost when the run ends, never saved.

- Only the host (or singleplayer) adds EXP (`Levels.writer()`, `add`). It broadcasts `xp` { l: level, e: EXP into it } and guests
  mirror it.
- Kills: `Levels.onKill` next to `Spores.onKill`, same rules. `exp[type]` is divided by the number of players in co-op.
- Level n needs `base` x `growth`^(n - 1). A solo run ends at about level 5-6.
- Each level past 1 gives +1% damage and +1% max HP (`Levels.bonus(key)`, after the item caps in `Items.clampMod` and in `applyMaxHp` /
  `maxHpOf`). Every `gridEvery`-th level the grid grows, from `CONFIG.inventory` up to `gridMax` (`Levels.grid()`, read through
  `Items.gridSize()`). It never shrinks during a run.
- `Levels.power()` is added to `Threat.partyPower`.
- HUD: `#level` along the top, `#levelNote` on a level-up. Its colour is `--exp-color` (Settings > Interface). Placeholder pictures in
  `media/hud/level/`; `fill.png` is grey, so any colour works. Everything that moves is a composited transform (`Levels.frame`,
  `paint`), never a width or a mask position.

## Shop

`js/shop.js` and `js/rooms/shop.js`. Tunables in `CONFIG.shop`. The respawn vending machine is separate (see "Downed, spectating and
respawn").

- Stock: one item per stall, `Shop.stock(key)`: the event board's roller (`Items.roll`) on its own seeded stream, so every client has the
  same. Price = `Items.value(id)`. The first buyer gets a stall's item, for everyone. Healing is per player, any number of times.
- `Shop.spot(slot)` and `Shop.healSpot()`, where a buyer stands, are pure functions of `CONFIG.shop` and `Shop.AT`, so the host can check
  guests without the room.
- All stall materials exist when the room is built, so the loading screen compiles them; selling only swaps a sign's map. Textures are
  cached in `Shop.tex` (a room unload frees materials, not textures).
- Shopkeepers: one flat picture per stall (`media/shop/keeper-*.png`, 16 x 32 placeholders) that turns to the nearest player.
- Buying: E through `room.use`, then `Spores.spend('shop' | 'heal')`. The host refuses a buyer who is down, in another room, too far away or
  at a sold stall, and a heal at full HP. `sell` broadcasts `shop` { r, s: sold slots } and allows the item for a guest in `Board.allow`
  before the guest's layout arrives. The buyer gives itself the item; with no room the inventory opens with it in hand.

## Unique room

`js/unique.js` (`UniqueRoom`) and `js/rooms/unique.js` (the hall). Tunables in `CONFIG.unique`. Dev: "Unique room" in the dev start list.

- Map: every node on layer `CONFIG.unique.layer` is `unique`, so every path passes one. That layer still takes its `Rng.w()` draw, which
  keeps the other rooms of a seed the same.
- Items: `crownOfRot`, `mycelialHeart`, `brassHive`, rarity `unique`, placeholder pictures in `media/items/`. `Items.roll` has no weight for
  them, so the event board and the shop never offer them.
- Three plinths, one unique each. Taking one (`take(slot)`, E) is `Spores.spend('unique', { r, s })` at no cost: one per player per run, the
  others stay for teammates. The host's `cost` refuses who is down, elsewhere, too far or in `taken`. All materials exist at build.

## Finding weapons

`js/loadout.js` (`Loadout`), tunables in `CONFIG.loadout`. A run starts with no weapon; nothing is saved.

- `own` is the local player's weapons in the order found: what the wheel and keys 1-8 go through (`list()`). `all` true gives every weapon:
  before the first run and in the one-room DEV starts. No carry limit, and they are kept on bleed-out. Dev console: `Loadout.gain(id)`.
- Start room: a spot each for `choices` (5) weapons, this player's own draw. E takes one, up to `start` (2), or puts it back. The cart stays locked
  until then (`lockText` on a room def is the door's tip while locked). `enter(node)` hands weapons to anyone who gets to another room with fewer: a
  guest moved on by the party, or a test that enters a room directly.
- Unarmed (`armed()` false): `Arsenal.current` is still a `Weapon`, but nothing draws it, input and the ammo HUD are off and the player record's `weapon`
  is `''`.
- Half way: map layer `layer` (6, stage 7) is `elite` on every path and its event board starts with a weapon page (`Board.page` `'arms'`), then the items. A
  blue tag marks it on the map.
- Shop: a fifth stall (spend kind `weapon`). Every player sees their own weapon there and can buy one per shop.
- Offers are pure functions of the run seed, room key, player slot and what that player has, never the world stream, so the host works out a guest's. A
  guest sends `arm` { r: room key, w: weapon, d: 1 or -1 }, the host keeps `party[id]`. `Coop.remoteShot` and turret requests drop weapons the guest does
  not have (`allows`).
- The board leaves out items for a weapon the player does not have; the shop's items are shared, so not there.
- The roulette twist hands out any weapon; `check()` puts the player's own back when it lets go.
- A new weapon needs `about` { kind, main, alt } in its def, a picture `media/weapons/icons/<id>.png` (384 x 192, transparent) and its name for the start
  room, `media/start/draw/name-<id>.png`.
- Dev: "Weapon run" in the dev start list: the start room, the weapon elite and a shop in a row.

## Start room

`js/rooms/start.js`: a looters' hideout in an old mine, home of one survivor: a half round hall on timber ribs, with a round hole
in the end wall to the mine station and its tunnel. This file is looks only; picking weapons is `Loadout`'s ("Finding weapons").

- Small floor, high roof: the hideout is 14 x 12 m and 7.6 m high, the station 8 x 10 m and 5.6 m (`DEN`, `SHAFT`, `BORE`, `HOLE`).
- Everything in it (`junk`) is placed by hand.
- All five weapons are shown the same way: the picture on painted boards, a name board below (`SIGN`), a yellow arrow above while it can
  still be had (`PICK`), light from a lantern. The line from the spawn to them is clear.
- Carts (`tub`): scratched industrial yellow with a faded mushroom logo; the wreck on the hoist is the same one, dented. The wheels stand on
  the rails and the rails' path is clear. The headlamp sits in the corner of the rider's view, so none of its lit faces points back.
- Chain lift: `winch`, `lift` and `MineCart.way` (the cart's path over the ride). `clack` plays the clicks, for teammates' carts too.
- `MineCart` stands in for the room's `Door` (`near`, `open`, `passed`, `locked`, `isOpen`). E starts the ride (`CONFIG.startRoom.ride` s, E skips,
  `calm` s with Reduced motion); it sets `Player.pos` after `Player.update` and ends like a door that was passed. `isOpen` stays false, so a
  teammate leaving moves nobody else. Teammates on the track get a cart of their own (`others`).
- Neon blue mushrooms (`SHROOMS`, like Terraria's): two crossed pictures each, in damp spots. Music: `music-mushrooms`.
- `HideoutKit` collects everything that never moves into one mesh per material: `box`, `drum`, `flat`, `wire`, `block` (a box that wears a
  picture), and for round shapes `vault`, `gable`, `arch`, `sheet`. `warp` bends rock by less than a rib is thick, or the rock swallows it.
- Light is worked out once for every corner (`Hideout.lights`) and kept in the vertex colours. All materials are unlit, so the room has no
  real lamps.
- Budget: the room is about 31 draw calls and 10.6k triangles on High, 8.6k on Low (43 draw calls in view at the spawn, hands included).
  Materials are one-sided: sides nobody sees are left out (`faces`), every side that shows from any angle is there, also during the ride.
- Shots hit the rock itself; other things have a plain hidden box (`HideoutKit.solid`, `ray`), whose colour is the floor colour effects use.
- Tiles are in `media/start/` (64 px, 32 px a metre), everything else in `media/start/draw/`.
- Pictures (`media/start/draw/`): drawn by hand in Paint, so never overwrite or resize a finished one. The ones not drawn yet are
  placeholders.
  - `Hideout.DRAWN`: the things in the room and how big they are, mostly 64 px a metre. `gather` puts them on one texture, one draw call. Bright
    pink (#ff00ff) counts as see-through. To add one: a line in `DRAWN`, the file, and `flat` or `block` with `mat: 'drawn'`.
  - `arrow`, `chain`, `fire` (four frames side by side) and everything written have a texture of their own.
  - All text is pictures: `sign-take-2`, `sign-take-1`, `sign-cart`, `name-<weapon>`, `name-taken`, and the speech bubbles `line-01` to `line-19` and
    `line-cart`. Another line: the next number, and `Hideout.LINES` one up. A higher `CONFIG.loadout.start` needs its `sign-take-<n>`.
  - The big sign is a dark board with yellow letters; the danger sign (`poster-map`) is the red and black one.
  - Planks, rods, logs, barrels, bed, radio and crates are 3D but wear a picture that runs to the edge, so every edge gets its outline.
- The man by the fire (`h.man`): one flat picture that always turns to the player, a file for each pose (`Hideout.POSES`), all made from the same
  drawing. When somebody comes near he waves, then talks: another bubble each time, and `line-cart` once the cart is ready. His voice is
  `man-talk`, muffled by the mask.

## Treasure room

`js/rooms/treasure.js` (`Hollow`): a cave full of neon mushrooms. A plant in the roof comes down as soon as anybody is `near`, drops an item on
the pedestal, and goes up a little again. Dev: "Treasure room" in the dev start list.

- Item: one each, `offer(key, id)`, a seeded stream of the run seed, room and player. Taking it is `Spores.spend('treasure', { r })` at no cost;
  the host's `cost` refuses who is down, elsewhere, too far or had theirs (`taken`).
- The plant can be shot once it has let go of the item (`userData.struck`, called by `Enemies.onHit` for anything in a room that reacts to
  shots). It flinches and swells (`poke`), and at about `burst` the host makes it blow up (`pop`) into purple goo (`splatter`, and `smear` on
  the screen of who is close). The item is never lost. Message `plant`: { r, x, z, p } somebody shot it, { r, b: 1 } it bursts.
- Built with `HollowKit` (the start room's kit in the dark), one sheet for all pictures (`DRAWN` once per neon colour, `ONCE`). Each colour has
  its own small mushroom (`HUES.kind`) and its own giant (`CAPS`).
- Everything is fastened to the rock with `caster`, rays against the rock as it really is: `giant`, `grow`, `shelf`, the vines and the plant's
  roots (`crown`).
- The mound is drawn in steps but is one smooth slope to walk on (`slope.axis` `'round'` in `colTop`), so the view stays steady.
- Water: `b.dip(x, z)` is how far the floor lies under 0 (`Player.update` follows it in any room that has one). `wade` makes the splashes, for every
  player.
- The pedestal wears one picture; its jewels are another (`jewels`), each laid flat on the face under it (`jewel`).
- Gold (`gold`, looks only): heaps (`HEAPS`) that turn to the player and loose euro coins (`COINS`) on the floor.
- The backpack and shoes are two pictures with plain walls between them (`THINGS`, `SIDES`, `TONES`): a new drawing with another outline needs new
  points.
- Budget: the same as the start room. 10.5k room triangles on High, 8.6k on Low, 31 draw calls in view (the start room has 43).
- Pictures (`media/treasure/<folder>/`, found by `Hollow.file`): all placeholders until they are redrawn. Same look as the start
  room: thick marker outlines in the thing's own colour, not black.
- The blue mushrooms and the bucket are the start room's own files in `media/start/draw/`. The bucket (`BUCKET`) is the whole picture, and across it
  only its body, so it has one handle.

## Room twists

`js/twists.js` (`Twists`: which twist, the card strip, every hook the game calls) and `js/twist-rules.js` (the 24 twists and `TwistKit`). Half of
the combat and elite rooms get one twist, bosses never; the map marks them with the "Spinner" tag. Tunables in `CONFIG.twists` (`fx` holds each
twist's numbers). A twist only changes the fight: no reward afterwards.

- Which one: `of(key)` rolls on its own seeded stream, so the world stream is untouched and every client agrees. `given[key]` overrides it: the dev
  pick (Settings > Dev > Room twist), or on a guest the host's `tw` in the `room` message.
- A twist is a def with optional hooks (list at the top of twist-rules.js); `s` is its state for this room. World objects are made in `build` (so
  the loading screen compiles them) under `Twists.group`, outside `Game.room.group`. Bad rules stop when `foes` is 0.
- Rules that hurt or spawn run only on the host (`Twists.host()`), except curses on the local player (moving, potato), which use
  `Players.hurt(Players.local, ...)`. Damage to enemies goes through `Twists.strike`.
- Changed enemies: `Twists.dress(e, size, mark)`. Guests replay it from index 9 of an enemy row; event `g` = an enemy left without dying.
  `Twists.foe(e)` = has to die for the room to be cleared: use it wherever enemies are counted.
- Friendly Caplings: `e.friend`, and a player-like record `e.rec` that enemies target, like turrets. Code that loops over `Enemies.list` to find
  something to hit must skip `e.friend`.
- State bits: 2048 strip running (`p.spin`), 4096 mid-dash (`p.dash`). `tws` { k: room key, d } carries a def's `net(s)` to guests every
  `netEvery` s.
- Everything a twist adds to a room is a flat PNG from `media/twists/fx/`: `TwistKit.board(name, how, kind, max)` (one draw call however many:
  `put` each one every frame, then `flush`) or `TwistKit.pic(name, how, kind)` for one. `how`: `cut`, `soft`, `add`. `kind`: `floor`, `face`,
  `cross` / `plant`. Kept for the session.
- Hooks in the hit path: `soak` and `after` in `Enemies.applyHit`, `taken` in `Players.hurt`, `myShot` in `Arsenal`, `reach(def)` and `gunSize`
  (giant bullets), `gravity()` for every enemy fall and leap, `grip()` after a dash.
- The strip starts when the player gets control in a room they have not seen, and lands on the room's card. While it runs, attacks are blocked,
  the player moves on `playerClock()` and enemies and the run clock on `enemyClock()` (slowed while any player in the room has `p.spin`). Only the
  game's own Reduced motion box stops the slide (`Settings.stillCards()`).
- HUD: `#twist` (the strip), `#twistTag` (the card and its rule, top left), `#twistMeter` (a def's `meter(s)`), `#twistCracks`, `#twistWash`. Only
  transforms and opacity move.
- The room gets a far-off `THREE.Fog` before the loading compile; `tint` brings it in when the card lands.
- Pictures: `media/twists/cards/<id>.png` (400 x 560, the whole card with frame and name). Never draw anything over a card: its glow is a picture
  behind it (`fx/card-glow-bad|good|gold.png`). Sounds: `media/audio/sfx/twist-*`.
- To add one: `add(...)` in twist-rules.js, its numbers in `CONFIG.twists.fx`, its card. A new twist changes every seed's rolls, so bump
  `CONFIG.netVersion`.

## Enemies in co-op

- The host runs all enemy AI. Guests hold "puppets": real enemy objects (same model, same part
  ids, so local hit detection works) with no mind. `Enemies.puppets` is true on guests.
- A guest entering a room sends `enq`. The host answers `en` with every live enemy (id, type,
  position, plate state, current action). Until that arrives the guest ignores `es`.
- Each net tick the host sends `es` to every guest in its room: `s` is a flat array of 15 integers
  per enemy (layout in `Enemy.packNet` / `applyNet`), `e` is a list of events.
- Events are arrays starting with a code: `h` hit, `k` kick, `d` death, `a` action, `p` plates,
  `v` comm vines, `n` new enemy mid-fight (same row as `fullState`, from `Enemies.spawnLive`),
  `b` bleeding (id, stacks, seconds), `r` rooted (id, seconds), `l` chain lightning (x, y, z per point),
  `y` symbols (id, owner, how many, seconds), `i` infected (id, seconds), `j` a stake stuck in it (id, part id or -1, place and direction in that part's space, seconds), `c` a clap or puppet went off (0 / 1, x, y, z, radius, a puppet's needle directions), `f` / `x` enemy projectile fired / hit (`EnemyShots`), `z` area effect and `q` trap sprung (`Hazards`). The host records
  them with `Enemies.emit` (only while `Enemies.record`).
- `Enemies.INTENTS` is sent by index: only ever add to the end (`sit`, `hold`, `dig`, `throw`, `rage`
  were added for the Hoardmane, `plant`, `load`, `fire`, `panic` for the Spitecap).
- Actions: the host sends the whole action object when it is created or when a non-volatile field
  changes (`Enemies.VOLATILE` lists fields the puppet works out itself). Vector3 values survive the
  trip. The puppet advances `action.t` locally and is corrected from the snapshot.
- Puppet animation runs the normal `animate` code from replicated state. A mantle is replayed by
  the puppet's own `updateMantle` from the action data. Deaths, plate breaks, dust and debris are
  played locally on each client, so their random details differ between players.
- A new enemy type must provide: `packNet`/`applyNet` if it needs extra fields, `packState`/
  `applyState` for slow-changing state, `showHit`, `partById`, and `puppetUpdate` if it has
  special movement. Anything cosmetic that the host triggers must be an event or be derivable.
- Guest shots: the guest finds its own hits and sends one `sh` per shot (weapon, mode, damage,
  pellet count, origin, list of enemy id + part id + point). The host clamps damage and pellet
  count to the weapon's stats, rebuilds the shot and runs it through the normal hit path
  (`Enemies.remoteShot`), then replies `hm` with the hit marker kind and `d`, the health taken off
  each enemy (`Enemies.dealt` collects it on `shot.dealt`), which the guest shows as damage numbers.
- Enemy hits on a guest: `Players.hurt` on the host calls `Players.onRemoteHurt`, which sends
  `hurt`. The guest applies it with `Players.applyLocal`. Slows the same way: `Players.slow` ->
  `Players.onRemoteSlow` -> `slow` message -> `Players.applySlow` on the guest.
- `Enemies.remoteShot` accepts a hit point up to `max(5, e.height + 1.5)` m from the enemy's feet
  (5 m for everything shorter than the Hoardmane).
- Scaling: `Enemies.partySize` is set by `Coop.hostPick` and read once in `Enemies.load`, which calls
  `Threat.compute(partySize)` (js/threat.js, `CONFIG.threat`: difficulty, map layer, fight minutes,
  party item power and level, plus `threat.party` per extra player). It sets `Enemies.countScale`,
  `healthScale`, `speedScale`, `rateScale` and `Players.damageScale` for that room; `Enemies.spawn`
  copies speed and rate onto each enemy as `e.spd` (used in `locomote`) and `e.atk` (named
  cooldowns in `e.cd` run that much faster). Normal, the first room and no items give exactly 1.
- Run items in co-op: `Items.watch` -> `Coop.sendItems` (`inv`: `g` = `[id, x, y, rot]` per item;
  guest -> host, host -> all with `p` = player id). Every client keeps teammates' items, places
  included (`Items.sanitize`: off-grid or overlapping ones turn loose), in `Items.party`, so set
  bonuses count for them too. A guest sends `pk` (room key, card or -1) before the layout with a
  board item; the host only keeps items it offered that guest (`Board.allowed`; everything while the
  host has dev mode on). The host widens a
  guest's damage clamp by `Items.modFor(list, 'damage', weapon)` and the hammer's swing-rate check by
  the rate mod. Difficulty: lobby vote (`v` in the roster, guest message `vote`, `Net.voteResult`,
  host breaks ties), sent as `diff` in `start`.

## Shellcap

`js/enemies/shellcap.js`, the common enemy: a walking mushroom in shell plates (180 HP) that hunts in packs. Numbers are in the def's `brain`, room
counts in `CONFIG.caplings`.

- `ShellcapMind extends HiveMind`. They share what they know through a `Pack` (memory, anger, lust), and `assignRoles` decides who rushes, flanks or
  waits. The pack's mood goes wary, hunting, angry, bloodlust.
- They see, hear and lose track of players, so sneaking works until one has spotted you (`vision`, `CONFIG.crouch`).
- Plates soak damage and break off, the flesh under them takes more. A hurt one may fall back and regrow its health and shell.
- `SHELL_VS` is how each weapon does against plates and flesh, also for Caplings. A weapon without a row gets `[1, 0.3]`.

## Adding things

- Enemy: a file in `js/enemies/` with `Enemies.register(id, { name, hp, radius, height, move, brain, mind, create })`, its `<script>` in `Proj.html`, its
  Spores and EXP (`CONFIG.spores.drop`, `CONFIG.levels.exp`), whether it can be rooted (`CONFIG.magic.root.move`), a place in combat.js or elite.js
  (rolled last, so the other spawns of a seed stay the same) and a plate in `CONFIG.devArena.summons`. For co-op see "Enemies in co-op".
- Item: `Items.register(id, { name, rarity, shape, tags, stats, desc })` in js/items.js and `media/items/<id>.png`, 64 px a cell.
- Room: a file in `js/rooms/` with `Rooms.register(type, { name, color, build(b, node) })`, its `<script>` in `Proj.html`, a weight in
  `RunMap.pickType`, a colour and icon in `MapView` (`nodeColors`, `ICONS`) and a dev start if it is hard to reach.
- Weapon: see "Finding weapons" and "Pixel weapons". Twist: see "Room twists". Sound: see "Menus, settings and audio".
- A new item or room changes what a seed gives, so bump `CONFIG.netVersion`.

## Capling (minion)

`js/enemies/capling.js`, a hunched fungal worker in silver armour (about 1.1 m, 60 HP, claws and a pounce).
Numbers are in the def's `brain`, room counts in `CONFIG.caplings`. Loads after shellcap.js and reuses its
`SHELL_VS`, `HEAD_MULT`, `LIMB_MULT`, `shellGeoBase`, `mergeGeos`, `chip`.

- One brain per room (`CaplingMind`) thinks for all of them every `brain.thinkEvery` s. A worker only steers
  and checks whether it may attack, so a crowd stays cheap.
- Calm until they have seen or heard enough (one shared `alert`). Once engaged they stay engaged and know where
  every player is.
- `assign` shares them out between the players. `surround` gives the nearest few a spot on the attack ring; the
  rest wait on a wider ring.
- Bloodlust (`mind.frenzy`, `lust(T, e)`): hits that draw blood, dead workers and broken armour make them faster
  and keener. Each one's `mood` (4 steps, in `packNet`) turns its glow from amber to red.
- Plates that break, in this order, with these part ids: `chest`, `helm`, `paulL`, `paulR`. Head hits are capped
  at x1.25 until the helmet breaks; the back mushrooms are x1.5.
- Three draw calls each: colours are painted into the geometry (`paint()`; `merge()` keeps them, `mergeGeos` does
  not) and `syncBatch` passes `colors: true`. About 3.8k / 2.7k / 1.6k triangles. All share geometry and materials;
  a dying one clones its glow material so it can fade.
- The host picks one of five helmets with `Rng.w()`; guests get it as the last element of `packState`, after the
  four plate percentages.
- Guests' copies animate from `engaged`, `target` and `mood`. Hit events use the Shellcap's kind indices.

## Enemy projectiles, area effects and slow (shared, enemy-kit.js)

- `EnemyShots`: thrown and lobbed enemy projectiles with gravity. A type registers a kind once:
  `EnemyShots.register(kind, { radius, gravity, life, spin, mesh(), trail(p, dt), burst(p, point),
  hit(p, point, player) })`. The host calls `EnemyShots.fire(kind, from, vel, byEnemy, data)`; it flies
  in 0.2 m sub-steps, hits the room (colliders, floor, bounds) or a player in `Enemies.targets` (a
  capsule from the feet to the eye), then runs `burst` (looks, every client) and `hit` (host only:
  gameplay, always through `Players.hurt` / `Players.slow` / `Hazards.spawn`). `p.data` carries the
  thrower's numbers. Ids are stable per room. Events `f` (id, kind, start, velocity, thrower) and `x`
  (id, kind, point); a guest flies a copy and bursts it when `x` arrives (or 1.2 s after its copy
  landed). The group lives under `scene`, not `Game.room.group`, so player shots pass through.
- `Hazards`: lingering area effects on the floor. `Hazards.register(kind, { radius, dur, height,
  tick, dps, burst, falloff, push, slow: [k, seconds], grow: [start, seconds], look: { type: 'cloud' |
  'puddle', color, color2, puffs, size, opacity, rise, spores } })`. The host calls
  `Hazards.spawn(kind, pos, { radius, dur })` (snapped to the floor): an optional burst of damage
  (less toward the edge) at once, then every `tick` seconds `dps * tick` damage and the slow to every
  target inside. Event `z`; every client draws its own (a cloud of soft puffs as `Points`, or a
  puddle disc and rim). One material per effect, disposed when it ends. Cleared with the room.
- Traps: a hazard kind with `trigger: true` and look type `'mesh'` (`look.mesh()` builds it from shared
  materials, `look.draw(obj, z, dt)` animates it). It arms after `arm` s, springs on the first player
  inside (`Hazards.spring`: `snapDmg` through `Players.hurt`, `snapSlow` through `Players.slow`), emits
  `q` so every copy springs, and is gone `linger` s later. `z.sprung` is the time it went off.
- `Players.slow` (see "Players, targeting and damage").
- `Enemy` `carry` action: `{ name: 'held', carry: true, by: holderId, dy, ox, oz, turn, air: true, lock: true }`
  pins an enemy to its holder's `holdPoint(out)` (`ox` / `oz`: offset in the holder's frame, so several can hang from one hand) in `Enemy.update` and `puppetUpdate` (`carried`).
  Minds leave it alone (`air` + `lock`); the holder ends it, normally with `launch`. If the holder is
  gone the host drops it.
- `Enemies.spawnLive(type, x, y, z)` (host): an enemy that joins mid-fight. It picks its looks from
  `Rng.ai` (it swaps `Rng.w` for the call), so the world stream is untouched, and emits `n`.
- `Enemies.populate`: `spec.max` caps the count after co-op scaling; a def's
  `spawnFits(nav, cell, room)` adds its own spawn test (and keeps other enemies `radius` further off).
- `def.cull`: frustum sphere radius for `onScreen` (default 1.6).

## Hoardmane (rare brute)

`js/enemies/hoardmane.js`, a rare mini-boss: a huge hunched brute (about 4.1 m, 900 HP) with four round eyes and a
pile of trash on its back. Combat numbers are in `HOARDMANE_DEF` (`brain`, `items`, `hazards`); spawning, hide, pile,
rage, heal and swipe range in `CONFIG.hoardmane`.

- Spawning: `RoomKit.rare(CONFIG.hoardmane.combat | elite, node)` in combat.js and elite.js, rolled on the room stream
  after everything else, at most `maxCount`. `spawnFits` wants open floor and distance from the entrance.
- Damage: shots from the front do half (`frontArmor`, hit kind `shell`). The pile (zone `pack`: `heap`, `junkA/B/C`,
  `dangle0-3`) takes x1.5 from any side and drains `packPool`. It never flinches and cannot be launched.
- Pile gone (`rip`): it goes berserk, melee only, and chases the nearest player. Guests get it from the `h` event
  (kind index 3) or, joining late, from `packState` ([pile % or -1, rage]). Snapshot flags: 64 berserk, 128 fleeing.
- Brain (`HoardmaneMind`): on its own, part of no pack or colony.
  - `track` and `predict(T, t)` work out where a player will be; `closing` is how fast they come at it.
  - It keeps its distance at a spot from `pickSpot`, on its own wide `NavGrid` (`grid()`: floor, mound tiers, stairs
    and the ledges they lead to, no climbs or drops).
  - It runs from players who come close (`pickFlee`), and swipes at anyone inside `swipeRange`, whatever it is doing.
    It does not run while digging, pulling, throwing or eating, or with Caplings in its hand.
  - With nobody near, it digs an item out of its pile and throws or eats it. The attacks (`HM_ATTACKS`: spore, slime,
    capling, gas, rock/log, trap) come from a shuffled deck (`e.bag`, `Rng.ai`), each once per round. The healing
    mushroom is outside the deck. `pickTarget` picks who gets it, `aimPoint` and `ballistic` the throw.
  - Thrown Caplings are real ones (`Enemies.spawnLive`), held with `carry` and thrown with `launch`.
- Model: one `torso` mesh for the body, mane and ropes, batched with `colors: true`. About 9.6k / 3.4k / 2.8k triangles.
- Animation is cosmetic and runs on every client from the action: `dig`, `pull`, `hold`, `throw`, `eat`, `swipe`, `roar`,
  `rise`.
- Co-op: digging, the item and its count (`n`), throws and eating are `a` events; projectiles `f` / `x`; clouds, puddles
  and traps `z`; a sprung trap `q`; each Capling `n`; the rip `h` kind 3; death `d`.
- The dev label shows its thoughts, aim note, the attacks left in the deck and its cooldowns.

## Spitecap (fungal glass cannon; internal id `thumpcap`)

`js/enemies/thumpcap.js`, an uncommon ranged enemy: a small two-legged gunner (120 HP, no armour, no weak point) with a
living cannon on its right shoulder. Only the display name is Spitecap (`THUMPCAP_DEF.name`). In the code it is Thumpcap
everywhere: a rename has to change the file, the type id, `CONFIG.thumpcap`, the `tc-*` shell kinds and the globals
together, and bump `netVersion`.

Gameplay numbers are in `CONFIG.thumpcap`, senses and body size in `THUMPCAP_DEF`, proportions, rig points and springs in
`TC`. Every `TC` number is before `TC.scale`, which the whole model and the def's sizes are multiplied by.

- Spawning: `RoomKit.thumpcaps(b, CONFIG.thumpcap.combat | elite, node)` in combat.js and elite.js, rolled after the
  Hoardmane. Each one takes the place of `weight` Shellcaps, at most `maxCount`. Dev console: `ThumpcapKit.spawnNear(20)`.
- Brain (`ThumpcapMind extends HoardmaneMind`): reuses its tracking, `predict`, nav grid and `ballistic`. Never joins a pack.
  - `shareVision`: it and every fighting enemy within `comm` m share what they see, so it can fire at a player only an
    ally sees (`knows`).
  - `pickSpot` / `spotScore` look for range, sight, height, the back of the room and allies in front.
  - `act`: carry, `plant`, `fire`, `load`, `unplant`. `pickPattern` picks the salvo: `volley`, `cutoff`, `heavy` or `creep`.
    Each shell is aimed again as it leaves.
  - Warning: the launch thump, the raised cannon and the arc. `landMarker` > 0 adds a floor mark before impact (0 = off).
  - Panic (`tryPanic`, before anything else): a player who gets too close is shot point blank. With an empty cannon it
    reloads one round first (`hasty`).
- Shells: `EnemyShots` kinds `tc-shell`, `tc-heavy`, `tc-point`. The host's `blast` hurts everyone in the radius with line
  of sight, less toward the edge.
- Model (`ThumpcapKit.makeGeo`): one geometry set per detail level with the same meshes, part ids and sockets, so
  `setDetail` swaps them in place. Four draw calls, about 8.3k / 5.2k / 4.0k triangles. The bore is open geometry: closed
  cylinders across it would block the hole.
- Rig: two-bone IK for arms and legs (`solveTwoBone`, `legIK`; call `legIK` after `J.hips.updateMatrix()`). There is one
  muzzle: `mouth(i)` and `bore()` give the same point.
- Animation (`drawPose`) is cosmetic and comes from the action and local springs.
  - The elbow poles, grips, `loadAt` and the reload arc (`TC.arcA` / `arcB`) keep the arms and cannon out of the body in
    every pose. After changing one, check carry, walk, aim, both reloads and the panic shot.
  - The pod goes in at `TC_DROP`, the moment the host counts the round.
  - While firing or panicking it is posed every frame (`mustPose`), because shells leave from the posed muzzle.
- Death: dying enemies only get `updateDying`, so that runs the springs itself.
- Co-op: `plant`, `unplant`, `load`, `fire` (with pattern and aim points) and `panic` are `a` events; `loaded` is in
  `packState`, braced is snapshot flag 64; shells `f` / `x`, marks `z`. Guests' copies work out the rounds, the pod in the
  hand and every pose from the action, so joining mid-reload looks right.
- Dev view: `debugText`, and `devDraw` marks each planned impact. `DevView` calls any enemy's `devDraw(d, DevView, now)`
  each frame; meshes it adds go in `d.extra`, which `DevView.drop` removes.

## Carapace Maul (hammer)

`js/weapons/hammer.js`, a living beetle-shell hammer. Numbers are in the def: `guard`, `swipe`, `slam`, `air`, `stats`,
`modeDamage`.

- Takes 30% less damage while it is out: `def.damageTaken(w)`, used in `Players.applyLocal`, the one place local HP
  changes for singleplayer, host and guests.
- Swipe (LMB): `swipeL` and `swipeR` in turn. `swipeHits` takes every live enemy in range and arc, nearest first, each
  once. The one under the crosshair keeps the crosshair hit, so heads still crit.
- Slam (RMB): its own states `slam` and `slamAir`, outside `fire()`. The cooldown starts at once, so switching weapons
  still spends it. `slamHits` needs line of sight from the impact. One shot goes out through `w.onShot` with `origin` =
  the impact, `aim` and `power`.
- Air slam: RMB in the air drives the local player down. `power` (0..1) grows with the height fallen.
- Per-enemy numbers are worked out on the host: `Enemies.applyHit` calls `def.shapeHit(shot, e, hit)` for `scale`, `push`
  and `stun`, then `e.launch(push, stun)`.
- `Enemy.launch(vel, stun)` works for any enemy: an `air` + `lock` action called `launched`, which minds leave alone. On
  landing comes `afterLaunch(a)`. Puppets get it through the usual `a` events.
- `GroundFX` is pooled and lives under `scene`. `GroundFX.sample` finds the floor colour with a ray straight down
  (BATCH_LAYER off, enemies skipped); rays hit the original boxes of `RoomBuilder.merge`. A box top also gives a footprint,
  so the crack fits on it. Debris, dust and crack take the floor colour, the rest uses `o.glow`. The ring follows the
  floor height and stops at walls. `GroundFX.update` runs in the game loop, `GroundFX.clear` in `Game.unloadRoom`.
- Co-op:
  - `def.replayAtSwing`: the fire event goes out when the swing starts (`opts.onSwing` -> `Coop.localSwing`). The shot that
    follows is marked `early` and `Coop.localShot` skips it. The slam's event goes out at impact; `ev[6]` is `power`.
  - Teammates' copies play it through `def.replay(w, o)`. Slam states arrive through `wstate`.
  - Weapons with `def.validate` send `a` (aim) and `k` (power) in `sh`. `Coop.remoteShot` uses `def.originReach`,
    `def.maxHits(mode)` and `def.validate(shot, hits, by)`. The hammer's checks aim, rate, range, arc, cooldown and
    line of sight, and caps `power` by `by.peakY` (the highest the host saw the guest in the last 2.5 s).
  - `CONFIG.netVersion` is 41. State bit 16 is free.
- Poses set `body.position` / `body.quaternion` outright (`swingPose`, `slamPose`) and blend from the pose the swing
  started in.

## Pixel weapons

The look of every weapon, turret, the golem and their effects: chunky simple 3D shapes with big visible pixels, washed-out
colours like Risk of Rain, plain surfaces. Each weapon has its own accent colour and one signature detail.

- `PixelSkin` builds a weapon from `prism`, `blade`, `box`, `bar` and `plate`, gives every flat face its own patch of square pixels
  (`texel` metres, the same all over a weapon) and colours them on a canvas picture. No image files. `PixelTiles` does the same for
  shapes without flat patches (`RagKit.RAMPS`, `RagKit.STUFF`).
- Colours: `mats` in the weapon's `build`, at most four, each a `ramp` of five steps dark to light plus a `pat`tern: 2-3 dusty ones
  and the accent. Its shots, sparks and `color` use the accent, muted. Taken: shotgun moss green, pistols teal, swords dull red,
  carbine ochre, sniper periwinkle, spear coral, hammer dusty pink, wrench orange, wand pale ice blue, staff plum, symbols blue,
  doll bile green.
- Detail levels (`PixelSkin.LEVELS`) simplify shapes by themselves. High is the full shape, and a change to the levels must leave it as it is. `round: true` keeps a part whole on every
  level: use it for parts that fit each other or turn, or gaps show on Medium and Low.
- `ghost` for a part that slides over others, `bare` for one that takes no shade.
- Never give a `prism` a direction along x: use `box` or `bar`. A hollow shape needs an inside, or it looks see-through.
- Glow colours must be about half as bright as they should look: the lights add a lot.
- No anisotropy on the pictures: graphics cards blur the pixels with it.
- `finish(model)` comes last. `compact` and `MeshBatch` keep `uv` and `color` when the builder is `painted`; without it nothing merges
  and every piece is a draw call.
- Remaking a weapon must not move its grips, moving parts or muzzle: the poses rely on them.
- Triangles, High: weapons 0.2-1.3k, golem 9.0k; 2-4 draw calls. Teammates' guns on High are the Medium ones (`DETAIL.remoteGuns`).
- Effect pictures (`media/weapons/fx/`) are pixel art, 12-128 px wide with hard edges. `TwistKit.tex` shows files under `weapons/`
  without smoothing.
- `WeaponModels` keeps finished models for the session, so every `Weapon` is a copy that shares its geometry. In co-op the loading
  screen makes teammates' ones too. A def's `warm(w)` makes what a throw needs for the loading compile.
- The pictures of the weapons in `media/weapons/icons/` and `media/readme/weapon-*.jpg` are taken from the models.

## Weapon sounds

- `Weapon.sound(name)` plays `<weapon id>-<name>` if `Sfx.files` has it (`media/audio/sfx/<id>-<name>-<take>.mp3`):
  full level for the held weapon, placed in the room for a teammate's copy (`CONFIG.sfx.weapons`). It is
  called by `fire` (the mode's own sound, else `fire`), `setState` (a state's name: `reload`, `charge`,
  `throw`, `slam`...), the end of a reload (`ready`), and a melee or thrown hit (`hit`). So a new attack or
  state only needs a file with its name and its take count in `Sfx.files`. `weapon-draw` plays on a switch.
- Leaving the state `charge` (or switching weapons) fades its sound out (`Weapon.charging`).

## Enemy slows and bleeding

`Enemies.slow(e, key, move, atk, dur)` (host): what is left of an enemy's move speed and attack rate. The
strongest running slow counts, the same `key` only restarts its time. Kept apart from the threat numbers as
`e.slowMove` / `e.slowAtk` (used beside `spd` / `atk` in `locomote` and the `cd` timers), so nothing has to
be put back. Keys: `slime` (turret, the only one with green drips), `curse` (staff ring), `root` (staff wave).
A `move` of 0 holds the enemy still (`e.rooted`; not `held`, the Hoardmane owns that name): it cannot walk,
leap or hop, but still attacks what is in reach. `def.slowResist` is a boss's share (the Hoard King 0.5; his attacks have their own timers, so
only his movement slows). On a guest's puppet it only shows the drips.

`Enemies.bleed(e, by, { dps, max, time, tick, key })` (host): one more stack for that player on that enemy; every
player has their own, and one more for each `key` (the rifle's stake). `updateBleed` hurts through `drain`: no flinch, armour or hit marker, but energy shields
(`Twists.soak`) and a boss's phase limits (`absorb`) hold. Its damage goes to the player as kind `bleed`
(damage numbers, `--dmg-bleed`), a guest's in `hm`; kills count as theirs. Guests get event `b` for the drops.
`drain` takes a kind: `bleed`, `burn` (symbols), `rot` (infection), each with its `--dmg-*` colour.
`Blood` (enemy-kit.js) draws the drops: `media/weapons/fx/blood.png`, one draw call. The spore cloud
(`Enemies.fx`) only adds light, so nothing dark can be drawn with it.

## Wrench, sword and turrets

- `MeleeKit.def({...})` builds a one-handed melee def: it swings left and right in turn and hits the crosshair's enemy or the
  nearest one within reach and `assist` degrees. A def adds `initExtra` / `poseExtra`; parts must include `muzzle` and `tip`. By
  default there is no `validate`: one hit per shot, damage clamped to `stats.damage`.
- Sword (id `sword`, shown as Twin Swords): LMB slashes everyone in `swing.arc`, `swingL` = the right hand, `swingR` = the left.
  Every hit adds a bleed stack (`struck` -> `Enemies.bleed`). RMB (mode `wave`, the X) flies from the eye to the nearest wall and
  hits each enemy once. Its cooldown runs on the wall clock; switching weapons ends an X in flight. `validate` checks slashes by
  timing, reach and arc, the X as one launch message and then hits on its path.
- Wrench swings mark the enemy (`def.struck` -> `Turrets.mark`), one per player. That player's turrets aim at it first and hit it
  harder. Only its owner sees the mark.
- Wrench RMB: a tap places a turret (`Turrets.place()`), holding opens the kind wheel (`#turretWheel`). A guest sends `tp` with the
  kind; the host checks distance and cooldowns.
- Kinds (`Turrets.KINDS`, sent by index; `CONFIG.turret.kinds`): `gun`, `slime` (slows) and `heal` (heals its owner during a fight;
  message `th`, applied by the owner's own client). `max` counts all kinds together; the oldest goes.
- `Turrets` run on the host. They hit through `Enemies.applyHit` with shot `{ weapon: 'turret', by: turret record, owner }`. Meshes
  live in `Turrets.group` under `scene`, so shots pass. `#turretMeter` shows the player's slots and the placing cooldown.
- Enemy targets: each turret has a player-like record (`rec.turret`) that `Turrets.addTargets` adds to `Enemies.targets`, so every
  enemy type goes for them with no code of its own. `Players.hurt` sends their damage to `Turrets.hurt`, `Players.slow` skips them,
  snapshots send a turret target as -1.
- Co-op: the host broadcasts `tl` (every turret and mark) on change and every `sync` s, and `tf` per shot. Guests only draw.
  `Loading.warmEffects` calls `Turrets.warm`; `Game.unloadRoom` calls `Turrets.clear`.

## Magic weapons (wand, staff, symbol hands and doll)

Built with `Magic.def({...})` (`js/magic.js`; what a def must add is listed at its top). Pictures are flat PNGs in
`media/weapons/fx/`, one instanced board each in `Magic.group`, which stays in the scene.

- `w.noAmmo` means melee or magic: code about ammo, reloading or the ammo text asks that. `melee` means a swing.
- Mana: `Magic.mana` is the local player's, shared by every magic weapon, `CONFIG.magic.regen` a second, full on entering a
  room. `def.cost[mode]` is taken in `onFire`; `def.canFire(w)` or `altCast` refuses and calls `Magic.refuse()`.
  `Magic.free()` = the Endless twist.
- Hooks in `Enemies.applyHit` (host): `def.struck(shot, e)` before the damage, `def.landed(shot, e, point)` after it.
- Wand: sparks fly from the eye and are drawn from the wand's tip. They pick the enemy nearest the crosshair inside `cone`.
  They live in `Magic.sparks`, so they keep flying after a weapon switch. `Magic.chain` (host) jumps on through
  `Twists.strike`, each enemy once. The marks on the prongs are the mana meter.
- Staff: the root wave is a cone of paths along the floor (`Magic.fan`, `Magic.path`), each stopping at its own wall or drop.
  `Magic.root(e)` uses `CONFIG.magic.root.move[type]`; types not listed (Hoardmane, Hoard King) cannot be rooted. Curse rings
  are host-owned (`Magic.rings`, one per player), sent as `rg` { r: room key, l: [owner, x, y, z, seconds left] }.
- Blink (`Magic.blinkTo`): small steps with `Player.hits`, stops at edges; level from the air. Cooldown by the wall clock.
- Symbols: a hit goes `reportHits` -> `landed` -> `Magic.brand` (host) into `e.brands`, per player; `e.symbols` is what every
  client draws. A miss sticks to the wall on each client's own copy. The clap runs `Magic.detonate` on the host: one
  `Twists.strike` per enemy. With nothing out a clap is free.
- Tattoos: `def.onHands(w, hands, prev)` lays a second skin on the hands. A throw inks that hand, rest fades it, a clap burns
  it off.
- Infection (`Magic.infect`, host): one per enemy, the stronger stays. On death it jumps once.
- Host checks (`base.validate`, then the def's `check`): a cast is an `sh` with no hits, checked for mana (`by.magicNet`), rate
  (`Magic.pace`) and place. Hits must match a cast the host has seen. `originReach` is large because the caster has moved on
  by then.
- Damage items also raise burns, claps, the puppet and its infection (`Magic.boost(by, weapon)`, on the host).
- Twists: the roulette counts casts (`roulette.casts`, or the def's `roulette`), Giant bullets widens sparks and waves
  (`giant.magic`).

The doll's golem (`js/enemies/ragdoll.js`, numbers in `CONFIG.magic.puppet`):

- An `Enemy` with `friend` set (see "Room twists") in `Magic.group`, one per player, kept off threat scaling, with its owner in
  `packState`. It works in every room and is removed when its owner is not in it. Every client reads `Puppets.of(id)`.
- `Puppets.conjure / needle / burst` run on the host only. `burst` is the crush: `immune` for `squeeze` s, then it hurts who is
  close and sends needles out (`Magic.needles`, flown by every client, hits on the host).
- `rec.lure` ([points, metres]) makes enemies near it prefer it. Keep it small, or they ignore the player shooting them.
- It walks on floor and stairs only (`nav.onFoot`). An enemy it cannot reach is skipped until that one moves (`e.cant`). An
  owner on another height is not "close by" (`e.apart`): it goes to a cell at their height (`beside`).
- Body: one smooth skin (`RagKit.geo`, `skinOf`) with `userData.bones`. Only `MeshBatch` can draw it, so it keeps its batch while
  it dies. The lines of `skinOf` must reach past the shape on every side, or it gets a hole. `SITES` is where the needles sit:
  move them with the shapes.
- `RagKit.mats()` is shared and never disposed; `mats(b)` (a builder) is a weapon's own set.
- Movement (`RagKit.pose`, looks only): `cycle` and `stride` in `RagDoll.animate` belong together, so its feet stay planted. The
  three blows (`BLOWS`, `COMBO`) only look different.
- `Shade` draws its shadow wisps, one draw call. `Magic.shade` keeps the shader alive.
- After a crush the hands build a new doll (`squash`, looks only). That ends before a new golem can be made (`puppet.wait`).

## Puffcap Blunderbuss and Morel Carbine (shotgun and rifle)

The two plain guns, and the best ones to copy for a new weapon (`js/weapons/shotgun.js`, `rifle.js`).

- Shotgun: LMB a wide blast. RMB held charges a tighter, harder one with more pellets; past half it uses two rounds.
- Carbine: LMB automatic. RMB fires a fast burst of three.
- Sprinting cancels a charge or a burst.

## Ironcap Siege Rifle (sniper)

`js/weapons/sniper.js` (id `sniper`), a heavy anti-tank rifle with slow, strong, dead straight shots. All its numbers are in
the def; `damage` and `rate` are balanced together.

- Stake: after the last round it rams a stake down its barrel by itself (state `ram`), then is `staked` until either mouse button
  fires it (mode `stake`, no ammo), then reloads. Reloading earlier skips it. `data.loaded` keeps it through a weapon switch. With
  endless ammo `data.count` stands in for the magazine; the roulette twist waits for it (`def.busy`).
- `shapeHit` throws whoever it hits; `landed` makes them bleed (a wound of its own through `key`), shoves everyone close aside and
  calls `Stakes.stick`.
- `Stakes` (same file): while one is in an enemy (`e.stakeT`) it takes `stake.extra` x damage from everything.
  `Enemies.harm(e, shot)` is asked wherever health goes (hits, blasts, `drain`). A second stake only restarts the time. Each
  client draws its own, at a slant and glowing so it can be seen from where it was fired. Warmed in `Loading.warmEffects`.
- Host check (`validate`): at least `stake.gap` s between two stakes.
- Its own sounds: `sniper-ram1`, `ram2`, `ram3` (on `ram.beats`), `sniper-stake`, `sniper-stuck`.

## Rootbound Spear (throw)

`js/weapons/spear.js`. Throw numbers are in `throwCfg`.

- Weapon defs are one object literal, and `Weapon` reads many of its keys (`offset`, `stats`, `hands`, ...). A helper
  with the same name silently replaces the setting (one called `offset` moved the whole gun out of view). Check
  `grep "def\.<name>"` before adding a def member.
- The charge winds the spear up, and the throw starts without a pose blend so it whips forward from there. The spear leaves
  the hand `release` s in.
- The grapnel (`buildHook`) opens with the charge. Each step `hookHit` checks the path against every enemy's body, then a
  ray toward it (`rayEnemy`: walls block). The aim point stays below the head, so a near miss is never a crit. Whichever
  comes first, this or the plain trace, is the hit. Guests report one hit through `reportHits`.
- Trail: one mesh per weapon under the scene. `drop` clears it, `dispose` frees it.

## Chanterelle Eagles (pistols)

`js/weapons/pistols.js`, two chanterelle revolvers that fire in turn (16 rounds, 8 a gun). Throw numbers are in `throwT`.

- `share()` works out which gun has fired what, so teammates' copies turn the right cylinder and drop the right husks.
  `tl()` is the reload's timeline.
- Throw (state `throw`: `windup`, `flight`, `catch`): both guns fly out spinning (`pathAt`), stop short of walls (`wallAt`),
  and roots haul them back to where the hands are now.
- Hits: `bladeSweep` checks each step of the path against every enemy's body, then a ray toward it (walls block). Each gun
  hits at most every `hitCd` s, through `w.reportHits(..., { mode: 'boomerang' })`.
- Roots and the little fungi on them (`updateRoots`, `placeFungi`) are looks only: one world mesh and two `InstancedMesh`es
  per weapon, about 2.9k triangles at High while they are out. `cancel` hides them (weapon switch, `Arsenal.reset`, a
  teammate's gun put away), `dispose` frees them.
- Co-op: teammates' copies run the same throw from the state. The host's `validate` keeps a thrown hit only inside the
  throw's reach (`netSlack`), at most `maxHits` per throw (`by.eagleNet`), with the damage clamped to `throwT.damage`.

## Loading screen and intro

- `Game.enterRoom(node, after)` unloads the old room, sets state `'loading'`, asks for pointer lock at once (still inside the click) and calls
  `Loading.start`. `Loading.update` then does one step a frame: builds the room, runs `after`, waits for the host's enemy list on guests, compiles the room,
  the `warmEffects` samples and every gun, and draws a few frames behind the screen. `Game.roomReady` does the rest.
- The bar shows the real progress. There is no minimum time and it never waits for its picture.
- `'loading'` is not in `Game.liveStates`, so nothing in the room runs while it is up. `Game.unloadRoom` calls `Loading.cancel`.
- Co-op: state bit 1024 (`p.loading`). The host skips `Enemies.update` while a guest in its room is loading (`Loading.holds()`), at most
  `CONFIG.loading.holdMax` s per load.
- To add a picture: put it in `media/loading/` and its name in `Loading.STORY`. The title comes from the file name.
- Intro: `#intro` is a title card in the page, so it shows while the scripts download. It is left out with `?intro=0`, invite links (`?lobby=`) and
  `navigator.webdriver`, and stays until a click, touch or key.
- Fullscreen: on unless the player picks Windowed (`Settings.values.windowed`). Browsers allow fullscreen, pointer lock and sound only from a click or key
  press on the page itself, so the first one does all of it. `Game.requestLock` restores fullscreen always after the lock request, because fullscreen uses
  up the click. Touch uses `Mobile.fullscreen`.
- Esc pauses and stays in fullscreen; holding it leaves (a browser rule). That needs the Esc key locked: `navigator.keyboard.lock` (Chrome, Edge) and the
  `keyboardLock` option of `requestFullscreen` (Firefox, Safari). Known cost: while Esc is locked Chrome repeats its exit message whenever the mouse is
  captured or released. Esc and the `pause` key (P) both go through `Game.pause`; P also resumes.

## Menus, settings and audio

- All screens are `.screen` elements in `Proj.html`, shown one at a time by `Game.setState`. An inline script in `<head>` sets `--ui-scale` and
  `html.reduce-motion` before the first paint. The page is always dark (`class="dark"` on `<html>`).
- Browser icon: hand-drawn (SB letters in a Hoardmane's trash basket) in `media/icon/`, linked from both `Proj.html` and `index.html`.
  `apple-touch-icon` has a background, since iOS fills transparency with black.
- Colours: CSS variables in `css/base.css` under `html.dark`; HUD `--hud-*`, damage numbers and hit markers `--dmg-*` (`css/hud.css`).
  `MapView.themes` mirrors them for the map's canvas.
- Glass menus (`css/glass.css`, loaded last): a screen with the class `glass` blurs the game behind it and holds see-through panels. Screens with
  nothing behind them (class `home`) sit on a still backdrop (`--g-home`). The older files still give the layout, `glass.css` the looks. The accent is
  `--tier`, the run clock's tier colour (`Threat.paintTier`).
- No blur at Graphics quality Low (`html.q-low`), because co-op keeps drawing behind the menu.
- Fonts, from Google Fonts: Grenze for the logo and HUD numbers (`--font-head`, `--hud-font`), Grenze Gotisch for boss names (`--font-boss`), Barlow
  Condensed for menu titles and numbers (`--font-num`), the system font for the rest (`--font-ui`). Every stack falls back to system fonts, so offline it
  still works. Google Fonts URLs cannot be pinned to a version.
- UI scale changes the page's font size, so menu and HUD sizes are in `rem`. HUD positions stay in px.
- Buttons: `.primary`, `.danger`, `.ghost`, `.mini`, `.key`. `data-sfx` picks the click sound (`none` when the screen change plays one). Key hints use
  `<kbd>`.
- Screens fade in with a CSS animation that nothing waits for. `html.reduce-motion` turns it off.
- Settings pages (`data-tab`): `video`, `gameplay`, `controls`, `interface`, `audio`, `developer` (label "Dev"). "Reset all settings" restores
  `Settings.defaults` and the key binds.
- `reducedMotion` null = follow the system. Only known keys are read back. Storage keys are `sporebound.settings` and `sporebound.keys`.
- Sliders and checkboxes are tables in `Settings` (`ranges`: id, value, format; `toggles`). A new slider needs its `<input>`, an
  `<output id="<id>Out">` and a row in `ranges`.
- Run stats (`RunStats`): `Game.startRun` starts it, `Game.die` / `Game.finishRun` fill `#deadStats` / `#endStats`. Kills are the local player's own:
  `Enemies.dealt` (local shots) and `Coop.hitReport` (a guest's, reported back by the host).

Audio (`js/sfx.js`):

- Every sound is an mp3 in `media/audio`, listed in `Sfx.files` (a name -> one path, or several takes picked at random). Never make sounds in code. They
  come from free packs and open-source games; a file from somewhere new needs its line in the credits.
- `Sfx.play(name)` plays the menu file `menu-<name>` at interface volume.
- `Sfx.clip(name, pos, { gain, rate, reach, delay, endAt, gap })` plays a gameplay sound placed in the room; `pos` null = everywhere. It returns a handle
  for `Sfx.fade(handle, seconds)`. `Sfx.at(name, pos, reach)` is the short form for blasts. Every client plays its own copy.
- `Sfx.preload(names)` fetches and decodes; an enemy's constructor preloads what it needs. A sound that fails to load is silent.
- `Sfx.music(name)` fades a looping track in (call it every frame if you like), `Sfx.stopMusic(fade)` out. `Game.unloadRoom` and `Game.die` stop it.
- The `AudioContext` is created on the first pointer or key gesture, never before. With no Web Audio everything is a no-op.
- Hoardmane and Hoard King: `Hoardmane.snd(name, pos)` plays the def's set (`hm-*`; `hk-*` for the King, falling back to `hm-*`). Moving sounds (the
  rolling log, the trash tsunami) are 1 s pieces, one every 0.6 s.
- Changing a sound: replace the file under the same name, or use the sound library in `Downloads/sporebound-sound-library` (outside the repo: `Open sound
  picker.bat`, then `tools/bake.mjs`, `encode.py`, `credits.mjs`). `encode.py` also removes the 25 ms of silence mp3s start with.
- Credits: the Credits screen and `media/audio/CREDITS.md` are both written by `credits.mjs`; several licences need them. The `cart-*`, `water-*` and
  `man-talk` sounds and `music-mushrooms` were added by hand: running it again drops their lines, so put them back.

## Leaderboard

`js/leaderboard.js`, migration `20261228120000_leaderboard.sql`. Three sections: total damage, total floors (rooms
cleared) and fastest win, each with country and username. Solo, co-op and every difficulty share one board.

- `Game.startRun` -> `begin` -> `start_run` (a run id; the server's clock starts). `RunStats.show` -> `finish` ->
  `finish_run` once per run, on dying or winning; quitting sends nothing. What came of it is on `#deadBoard` / `#endBoard`.
- Not sent: runs with dev mode on at any point (`RunStats.dev`, set by `Settings.apply`), the dev starts' short maps,
  runs without a run id (offline).
- Damage is `RunStats.damage`: `RunStats.hit` beside every `Twists.onMyDamage` (`Enemies.dealt`, `Coop.hitReport`).
- Tables `leaderboard` and `leaderboard_runs` have RLS and no policies. `finish_run` limits floors and damage and never
  takes a time more than 10 s faster than its own clock. `max_floors` there is `CONFIG.stages` - 1: change both together.
- Country: Cloudflare's `cf-ipcountry` request header, else what `lookUp` read from `/cdn-cgi/trace` on the Supabase
  address. Shown as a flag emoji and the name. No address is stored. Windows has no flag emoji, so `media/fonts/flags.woff2`
  (flags only, from country-flag-emoji-polyfill 0.1.10) draws them; Twemoji's licence needs its line on the Credits screen.

## Lobby waiting room

- The Lobby screen (`#lobbyMenu`) is see-through. `LobbyStage` draws a small 3D stage behind it on the game canvas, with its own scene, camera, lights and
  loop. Leaving the screen stops the loop and disposes the avatars, so a run never pays for it.
- Four podiums (`CONFIG.lobbyStage.podiums`). Podium 0 is always the local player on their own screen; the others follow in join order.
- Each player is a real `Avatar` driven by a stand-in record from `Players.make`, in their party colour. The weapon they hold is lobby look only.
- Name plates are HTML in `#lobbyPlayers`, placed from 3D each frame: name, Ready / Not ready, ping and, for the host, Kick (two clicks).
- Ready: everyone, host included (`Net.setReady`; guests send `ready`, the host owns the flags). Start needs `Net.allReady()`, and `Net.start` and
  `Lobby.start` refuse otherwise. New and rejoining players start not ready.
- Kick: `Net.kick(id)` sends `closed` (`why: 'kicked'`), drops the guest from the roster at once and hangs up 0.4 s later. Ignored after the start.
- The stage's lights make lit materials compile a variant once. Only one scene draws at a time, so nothing re-checks every frame.

## Seeded randomness

- `Game.startRun(seed)` calls `Rng.start(seed)`. Each purpose then gets its own stream derived from
  the run seed: `map`, `room/<layer>:<index>`, `spawn/<layer>:<index>`, `ai/<layer>:<index>`.
  `Game.enterRoom` selects them, so a room looks the same whatever was visited before it.
- Use `Rng.w()` (or `RoomKit.rand/pick/weighted`) for anything that shapes the world: map, room
  layout, spawn counts and positions, loot. These must match on every client.
- Use `Rng.ai()` for enemy decisions. It runs on the host only and will not replay identically,
  because it depends on player input and frame timing.
- Bullet spread (`WeaponKit.cone`) and all effects stay on `Math.random`.
- Dev mode has a "Run seed" field (Settings > Dev). The seed shows next to the room name (dev mode; the stage number is only on the run clock)
  and on the death and run complete screens, with a copy button, as the number that field accepts.
  Test starts (test arena, boss) are picked from a list: see "DEV seed test arena".

## Event rooms and the Hoard King

- Event rooms (`js/rooms/event.js`) call `Events.pick(node)`: an event with `CONFIG.events[id]` `{ from, chance }` is
  rolled on the room stream and builds the room in place of the plain arena. `CONFIG.events` is empty, so Event rooms are
  always the plain arena.
- Chapter bosses: the run's last room (`boss`) builds the event named by `CONFIG.chapterBosses[0]` the same way, or a plain
  arena if none is set. The run is one chapter and the Hoard King (`hoardKing`) is its boss. Killing it unlocks the door,
  which ends the run. It gives no rewards yet.
- Dev: every event is in the dev start list by its `devName` ("Hoard King boss").
- `Door.locked`: `open()` does nothing while set. The room keeps it locked while the King lives (on a guest until it has the
  enemy list); `#tip` gets the class `sealed`.
- The Midden (`midden.js`, numbers in `CONFIG.hoardKing`): a 64 x 84 m floor in a 31 m tall hall.
  - `HKPile.heap(b, o)` builds a trash heap from heightfields, one per collapse stage, always climbable: 0.4 m slabs merged
    into box colliders, with the surface mesh and junk on top. `collapse(room, stage)` moves to the next stage. Looks come
    from one `Rng.w()` seed, so every client builds the same heap.
  - `HKPile.chains(room, on, instant)` lowers the ceiling chains, `tear(room, i)` removes a pillar, `mood(room, phase)` fades
    fog and lamps, `mark(room, o)` draws a floor warning (`strip`, `arc`, `ring`, `spot`; dark with a gold edge).
  - Pieces of `shaft()` are closed shapes: faces are one-sided, so an open end shows through the far wall.
  - Graphics levels only change looks (`HKPile.q()` for counts, `sg(n)` for curves), never colliders or heights. Budget for the
    room: High about 142k triangles, Medium 111k, Low 90k, 95-130 draw calls. New decoration keeps to those totals.
  - Triangles nobody can see are left out when merging (`HKPile.hidden`), and the decoration is split into `chunks` for culling.
- The King (`hoardking.js`): a Hoardmane with a gold crown that fights in four phases. HP stops at `floors[n]` until the next
  phase starts.
  1. The Throne: sits on the heap and throws things, with a shockwave and an avalanche. Broken supports or the HP floor make
     the heap collapse.
  2. The Rot Bloom: four pods heal him and spill Caplings. The last pod to die starts phase 3. `pods()` fills
     `room.hk.podDead` on every client.
  3. The Falling: junk drops from the chains. Every drop lands `rain.warn` s after its red X (`hk-fall`), the one red warning.
  4. The Ruin: he tears off a pillar and fights with it (`club`; `pickClub` picks the move). The club is a room mesh placed
     from both hands' hold points (`clubFx`).
- The `intro` action plays `BossCam` for everyone in the room; he cannot be hurt for `wakeTime`.
- Supports and pods (`hk-mound`) are `HKProp`s: tiny enemies with no brain (`fixed`, `noKill`), so hits, co-op and late joiners
  work as for any enemy. Pods are `immune` until phase 2.
- What he adds elsewhere: `Hoardmane.absorb(d)` (damage filter), `packLocked`, `def.tune` (in place of `CONFIG.hoardmane`),
  `extraPose`, `def.shotScale`; in enemy-kit `spec.at` (exact spawn points), `e.fixed`, `def.noKill`, `Enemies.rebuildNav()`.
- `BossBar`: `show(enemy, { name, subtitle, notches, title })`, `hit`, `phase`, `stamp`, `regen`, `victory`, `hide`. `BossCam`
  (same file): `play(enemy, o)`, `view(dt)`, `stop()`. Hidden when `!Game.present` and by `Game.unloadRoom`.

## DEV seed test arena

- Main menu: the red DEV button (`#devBtn`) turns dev mode on and off (`Settings.values.devMode`). The list beside it (`#devStart`, built by
  `DevArena.initMenu`) picks the dev start, saved as `Settings.values.devStart`: Normal run, Test arena, Item room, Unique room, Treasure room, Twist room,
  Weapon run, then every event.
- Each dev start has its own seed (`DevArena.startSeed()`) and a short map (`RunMap.single`, `RunMap.line`). In co-op the host's `Net.start` sends the host's
  pick, and guests build the same map from it. Rooms with `hidden: true` are left out of the map legend.
- Test arena (`js/rooms/devarena.js`): pressure plates near the spawn summon enemies (`CONFIG.devArena.summons`: `[type, count]`) or clear them. The host does
  it (`DevArena.summon`, `DevArena.clear`); cleared enemies count as nobody's kill.
- `Enemies.load` builds the nav grid and enemy group in every room with `bounds`, enemies or not, so `Enemies.spawnLive` works everywhere.
- Item room (`js/rooms/devitems.js`): a stand per item, a chest with one of each and a bin that drops all. Local only.
- `room.use` (`{ text, act }`, set each frame by a room's `update`) is shown by `Life` as the centre prompt and runs on E (`Life.roomUse`, also in `claimsE`, so
  the door ignores that E). `RoomKit.offerUse(room, range)` offers the nearest of `room.uses`.
- Twist room (`js/rooms/devtwists.js`): every twist card in an arc round the spawn; E plays it and brings a wave. New twists get a card by themselves. `noDeath`
  on a room: 0 HP fills back up. Co-op: message `twd` (a guest's request { a }, the host's answer { k, id }) and event `m` (id, size, mark).

## Supabase

- Migrations live in `supabase/migrations/`. They are pasted into the SQL Editor by hand.
- Players cannot write to `profiles` directly. Reads are limited to their own row. All writes go
  through `security definer` functions (`ensure_profile`, `set_display_name`).
- Server functions signal expected failures with `raise exception '<token>'` (for example
  `name_taken`). `DB.explain` maps tokens and Supabase error codes to player-facing text.
- `20261202120000_sporebound_lan_salt.sql` redefines `net_key_of` with the salt `sporebound-lan:`
  (the two LAN migrations before it use another one). Nothing in the client computes
  these hashes.
- Guests are Supabase anonymous users. Their identity exists only in the browser's stored session,
  so never sign in anonymously when a session read merely failed (that would orphan the guest).
- To test database or account code without touching the real project, mock `*.supabase.co`
  requests in headless Chrome, and run migrations against PGlite with a stubbed `auth` schema.
