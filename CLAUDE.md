# SporeBound

First-person roguelite in plain JavaScript + three.js r128 (global `THREE`). No build step.
Repo: https://github.com/BALCER1/SporeBound. Hosted on GitHub Pages at
https://balcer1.github.io/SporeBound/. Supabase is used for accounts,
saves and the lobby list. Co-op is host-based over PeerJS (WebRTC).

## Project rules (always follow)

- Plain JS, no build step, no frameworks. Load libraries with `<script>` tags pinned to exact
  versions (like three.js r128). Never use unpinned or "latest" URLs.
- Match the existing code style and patterns (global objects like `Game`, `Player`, `Enemies`,
  4-space indent).
- Single player must keep working after every change. Don't change how the game feels to play
  (movement, weapons, enemy behaviour) unless asked.
- Supabase: only the publishable key goes in code. Never use or ask for the secret/service_role
  key. Every new table gets row-level security and policies in the same migration. Anything that
  grants rewards, currency, items or achievements must go through server-side Postgres functions,
  never direct client writes.
- Write all SQL as files in `supabase/migrations/` (timestamped). Don't try to run them: tell the
  user to paste each one into the Supabase SQL Editor and what result to expect.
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
- Pictures: the user draws them by hand. Reusing their PNGs anywhere (later levels too) is fine. A new
  picture starts as a simple placeholder: make it, then report every new one to the user (file, size,
  where it shows, which parts are see-through) so they can draw it. Never present a placeholder as
  final art, and never overwrite a drawing of theirs without being asked.
- If something is ambiguous or a change would be large or risky, ask before doing it.

## Working agreement

- Work happens in stages. After each stage: stop, summarise what changed, list exactly how to
  test it, and suggest a commit message. Don't start the next stage until told "continue".
- Don't commit or push unless asked.

## Running and checking

- Entry point is `Proj.html` (`index.html` only redirects to it). Open with VS Code Live Server
  or any static server. There is no package.json or linter.
- Syntax check a file with `node --check js/<file>.js`.
- Tests: `node tests/run.mjs` (Node 22+ and Chrome, nothing to install; `node tests/run.mjs coop`
  runs one file). The runner serves the folder and plays the real game in headless Chrome with
  Supabase blocked and nothing drawn (Chrome's software renderer crashed in about 1 run in 5), so
  tests cannot check how things look. Three broad files: `basics` (data, pictures, maps, grid, settings), `run` (a
  fight, the board, the shop) and `coop` (host checks). How to write a test is at the top of
  `tests/run.mjs`. Keep the suite small and quick on purpose: the whole GitHub run stays under 40 s,
  so add at most a check or two for a big new feature, wait with `t.until` and never a fixed time,
  and avoid entering more rooms (the slow part). Never mention who wrote them.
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
| `css/*.css` | All page styles, linked from `Proj.html` in this order: `base.css` (palette variables (only the dark one is used), fonts, screens, buttons, panels, form controls, cursors, transitions, reduced motion), `menu.css` (main menu, quit, loading screen, intro), `options.css`, `lobby.css` (multiplayer, host, join, lobby, profile), `map.css`, `screens.css` (pause, run complete, death, run stats, event board, inventory, item pictures), `hud.css` (HUD, FPS counter, party board, item row, room cleared note, `--hud-*` and `--dmg-*` variables), `glass.css` (last: the dark frosted glass menu look, see "Glass menus"). See "Menus, settings and audio" |
| `js/keys.js` | `Keys`: rebindable controls (saved as `sporebound.keys`), key-bind list on the Controls page, `Keys.resetDefaults(msg)` |
| `js/sfx.js` | `Sfx`: every sound, all mp3 files (Web Audio). Not `Audio`, which is the browser's own constructor |
| `js/crosshair.js` | `Crosshair`: builds the `#cross` SVG and the options preview from the crosshair settings |
| `js/settings.js`, `js/perf.js` | Settings screen (`Settings`, saved as `sporebound.settings`; pages and fields under "Menus, settings and audio"), FPS counter (`Perf`: Off / Basic one line / Detailed monitor with graph; colour white, black or inverted; position. `Arsenal.render` calls `Perf.pass()` after each render pass for draw calls and triangles. A counter in a top corner sets `--perf-l` / `--perf-r`, which push the stage label, party list and dev panel down) |
| `js/rooms/room-kit.js` | `Rooms` registry, `Door`, `RoomKit` (procedural room pieces) |
| `js/rooms/*.js` | One `Rooms.register(type, { build(b, node) })` per room type |
| `js/rooms/start.js` | `Hideout`, `HideoutKit`, `MineCart` and the start room. See "Start room". Tunables in `CONFIG.startRoom`; pictures in `media/start/` |
| `js/rooms/treasure.js` | `Hollow`, `HollowKit`, `RootDoor` and the treasure room, a neon mushroom cave. See "Treasure room". Tunables in `CONFIG.treasure`; pictures in `media/treasure/` |
| `js/rooms/devarena.js` | `DevArena` and the `devarena` room: the DEV seed's test arena (see "DEV seed test arena"). Tunables in `CONFIG.devArena` |
| `js/rooms/devtwists.js` | `DevTwists` and the `devtwists` room: every room twist on demand (see "DEV seed test arena"). Tunables in `CONFIG.devTwists` |
| `js/rooms/events.js` | `Events`: registry of room events (`register`, `pick(node)`, `devSeed`, `fromSeed`), used by Event rooms and by the Boss room for chapter bosses. See "Event rooms and the Hoard King" |
| `js/rooms/midden.js` | `HKPile` and the `hoardKing` event's room, The Midden (heightfield trash heap, hall detail, pillars, floor telegraph marks, phase moods, roots, collapse, door seal) |
| `js/weapons/weapon-kit.js` | `WeaponKit`, `WeaponBuilder`, `SporeFX`, `SporeProjectiles`, `Weapon`, `WeaponView`, `ScopeOverlay`, `WeaponModels`, `Weapons` registry |
| `js/weapons/pixel-skin.js` | `PixelSkin`: the pixel look of the weapons and turrets (shapes, palettes, patterns), `PixelTiles`: the same for the doll and its puppet. See "Pixel weapons" |
| `js/weapons/ground-fx.js` | `GroundFX`: slam effects (purple shockwave, radius flash and edge ring, sparks, floor-coloured debris, dust, crack decal with glowing cracks), floor colour sampling |
| `js/weapons/{shotgun,rifle,sniper,pistols,spear,hammer}.js` | One `Weapons.register(id, def)` each: model, pose, hand pose, effects (pistols: revolvers and the root-caught throw; spear: grapnel throw and trail; sniper: the siege rifle and `Stakes`; see below) |
| `js/weapons/melee-kit.js`, `js/weapons/{wrench,sword}.js` | `MeleeKit` (shared rough one-handed swing) and the two melee weapons that use it. See "Wrench, sword and turrets" |
| `js/magic.js`, `js/weapons/{wand,staff,symbols,doll}.js` | `Magic` (mana and its bar, casting, sparks, chain lightning, root waves, curse rings, blink, symbols and their blasts, infection, host checks) and the weapons that use it. See "Magic weapons". Shared tunables in `CONFIG.magic` |
| `js/shade.js` | `Shade`: dark pixel wisps that rise off things, and pools of shadow on the floor (the doll's golem). See "Magic weapons" |
| `js/enemies/ragdoll.js` | `RagKit` (the golem, shared by the doll in the hand and the puppet), `RagDoll` / `RagDollMind` (the doll's puppet), `Puppets` (making, needles, crushing, HUD bar, enemy targets). See "Magic weapons". Numbers in `CONFIG.magic.puppet` |
| `js/turrets.js` | `Turrets`: the wrench's turrets (host-run, enemy targets, co-op sync). Tunables in `CONFIG.turret` |
| `js/hands.js` | `HandKit`, `HandShapes`, `Hand`, `Hands` (grip-driven hands) |
| `js/weapons/arsenal.js` | `Arsenal`: local player's weapons, input, HUD, two-pass render |
| `js/vitals.js` | `Vitals`: local player HP, damage flash, hit direction marks |
| `js/players.js` | `Players`: list of player records (local one mirrors `Player`/`Vitals`/`Arsenal`), `Players.hurt` (the one damage function) |
| `js/items.js` | `Items`: run item registry and defs (16 stat items and 3 uniques, which only the Unique room gives), the local player's run items (`{ uid, id, owner, x, y, rot }`: grid cell and quarter turns; x -1 = loose, which does not count; lost at run start and on bleed-out), the grid (`shape(id, rot)`, `occupied`, `covers`, `fits`, `findSpot`, `place`, `sanitize` for network layouts), tag sets (`sets`: biggest edge-touching group per tag, `CONFIG.items.sets`), stat roll-up of placed items plus set bonuses `Items.mod(key, weapon)` for `damage` (`Arsenal.shoot`), `rate` (`Weapon.rateScale`), `speed` (`Player.moveScale` in `Arsenal.update`) and max HP (`Vitals.max`), `convert` / `worth` / `value` (Spores; `onConvert` runs before an owned item leaves, see "Spores"), `watch(fn)` for changes. Tunables in `CONFIG.items`, starting grid size in `CONFIG.inventory` (`gridSize()` is `Levels.grid()`). Dev console: `Items.give(id, n)` (first free spot, else loose), `take`, `list`, `stats` |
| `js/inventory.js` | `Inventory`: inventory screen (state `'inventory'`, key `inventory` = I; drag, R / right click / wheel to turn, drop on one item to swap, drop on "Turn into Spores"; totals; `drawLinks`: one outline round each linked group in the tag colour, solid for the group that gives the bonus, dashed for smaller ones, a knot where two items meet, one lane per tag), `open({ hold, must, deadline, then })` for the event board, the HUD item row `#itemRow`, `picture(id, rot, cellRem)` (`media/items/<id>.png`, 64 px a cell, drawn unturned, over coloured cells so a missing picture still shows the shape), `tiles` (party board) |
| `js/board.js` | `Board`: sealed rooms (room def `sealed: true`: combat, elite; door locked until every non-`noKill` enemy is dead, `Board.left` for the tip, ROOM CLEARED note `#clearNote`, clears remembered per room key) and the event board (state `'board'`) opened from `Game.leaveRoom` / `Coop.travel`: pick 1 of 3 (keys 1-3 take a card; `offers(key, slot)`: own seeded stream per room and party colour slot, rarity weights `CONFIG.items.roll` slide with depth; `offers(key, slot, n)` after `n` rerolls), the Reroll button (`reroll`, `Spores.kinds.reroll`, `rolls` per guest on the host), the room clear heal (`CONFIG.spores.clearHeal`), co-op countdown (`CONFIG.board.coopWait` after the host picks the next room, then the rarest card), host checks (`pk`, `remotePick`, `allowed`) |
| `js/spores.js` | `Spores`: the party's wallet for the run (host-owned, mirrored on guests), HUD `#wallet` beside the HP bar with "+n" kill popups, kill drops, conversions, bleed-out payout, `spend(kind, data, done)` with `kinds`. See "Spores". Tunables in `CONFIG.spores`; icon `media/hud/spore.png` |
| `js/levels.js` | `Levels`: the party's shared EXP bar and level for the run (HUD `#level`, a slim bar centred along the top, `#levelNote`). See "Levels". Tunables in `CONFIG.levels`; pictures in `media/hud/level/` |
| `js/unique.js`, `js/rooms/unique.js` | `UniqueRoom`: the Unique room's three plinths (offer, picks, the `unique` spend kind, cards, beams) and the hall around them. See "Unique room". Tunables in `CONFIG.unique` |
| `js/loadout.js` | `Loadout`: the weapons found during the run (start room stands, the weapon elite, the shop's weapon stall, the HUD row, host checks). See "Finding weapons". Tunables in `CONFIG.loadout`; pictures in `media/weapons/icons/` |
| `js/twists.js`, `js/twist-rules.js` | `Twists`, `TwistKit`: room twists, one random rule in half of the combat and elite rooms, the card strip that shows it, and the 24 rules. See "Room twists". Tunables in `CONFIG.twists`; pictures in `media/twists/` |
| `js/shop.js` | `Shop`: the shop room's market stalls, healing stall and 2D shopkeepers (stock, sold state, buying, the `shop` and `heal` spend kinds). See "Shop". Tunables in `CONFIG.shop`; pictures in `media/shop/` |
| `js/threat.js` | `Threat`: enemy scaling. Difficulty (Easy/Normal/Hard: main menu picker `#menuDiff`, `Settings.values.difficulty`; co-op lobby vote `#lobbyDiff`), the run clock (`tick`: runs while the local player is in a combat, elite or boss room, `clockNeedsEnemies` limits it to while enemies live; host owns it and sends `clk` every `clockSync` s; HUD `#runClock` top right: stage, difficulty, tier icon, time with hundredths and the tier strip `CONFIG.threat.tiers` (the last, HAHAHAHA, glitches endlessly), drawn from the art in `media/hud/runclock/` (`Threat.ART`; tier names are drawn into `tiers/tier-N.png`, so renaming a tier needs new pictures), font Barlow Condensed; `paintTier(i)` puts the tier colour on the page root as `--tier` / `--tier-ink` for the menus; it pushes the dev panel down through `--clock-h`), `compute(partySize)` (threat and per-stat multipliers, read in `Enemies.load`), `devText` (dev panel line), `picker` (the three-button control). Tunables in `CONFIG.threat` |
| `js/damage-numbers.js` | `DamageNumbers`: floating damage numbers for the local player's own hits (Settings > Gameplay) |
| `js/bossbar.js` | `BossBar`: Souls-style boss health bar, title card and victory text (`--boss-*` in `css/hud.css`, font `--font-boss`) |
| `js/enemies/nav.js` | `NavGrid`: grid, A*, flow fields, line of sight |
| `js/enemies/enemy-kit.js` | `Memory`, `Enemy`, `Pack`, `HiveMind`, `Enemies`, `CommFX`, `EnemyShots` (enemy projectiles), `Hazards` (lingering area effects), `DevView` |
| `js/enemies/shellcap.js` | `ShellcapKit`, `Shellcap` (model, damage, animation), `ShellcapMind` (AI) |
| `js/enemies/capling.js` | `CaplingKit` (geometry, helmet styles, mycelium), `Capling` (armoured fungal colony worker minion), `CaplingMind` (one shared colony brain) |
| `js/enemies/hoardmane.js` | `HoardmaneKit` (body, mane, trash pile, items), `Hoardmane` (rare hoarding brute, mini-boss), `HoardmaneMind` (its own brain: predictive aim, positioning, fleeing, digs items out of its pile), its `EnemyShots` / `Hazards` kinds, `HOARDMANE_DEF` |
| `js/enemies/thumpcap.js` | The Spitecap (internal id `thumpcap`): `ThumpcapKit` (biped body, hood and crest, one big fungal cannon, pods, seed shells, smoke puffs, landing marker), `Thumpcap` (uncommon fungal glass cannon: model, IK rig, springs, poses, reload, death), `ThumpcapMind` (extends `HoardmaneMind`: spots, shared vision, salvo patterns, panic), its `EnemyShots` / `Hazards` kinds, `THUMPCAP_DEF`. See "Spitecap" |
| `js/enemies/hoardking.js` | `HK`, `HKProp` / `HKPropMind` (pile supports, healing pods; the old Rot Heart is registered but unused), `HoardKing extends Hoardmane`, `HoardKingMind extends HoardmaneMind`, `HOARDKING_DEF`, kinds `hk-junk` / `hk-mark`. See "Event rooms and the Hoard King" |
| `js/map.js` | `RunMap` (run graph), `MapView` (2D map screen: `themes` per light/dark (always dark now), `nodeColors` per room type, `ICONS` drawn with `Path2D` on nodes and as SVG in the legend) |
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
  `HoardKingMind`, `HOARDKING_DEF`, `_hkq`, `_hkz`, `BossCam`, `_mdm`, `_mdq`, `_mdup`, `MeleeKit`, `Magic`, `Shade`, `Turrets`, `Inventory`, `Board`, `Spores`, `Shop`, `Levels`, `UniqueRoom`, `Twists`, `DevTwists`, `TwistKit`, `TwistRunnerMind`, `TwistFriendMind`, `Blood`, `RagKit`, `RagDoll`, `RagDollMind`, `Puppets`, `Loadout`, `PixelSkin`, `PixelTiles`, `WeaponModels`, `Stakes`, `Hideout`, `HideoutKit`, `MineCart`, `Hollow`, `HollowKit`, `RootDoor`. A new
  file that declares one of these with `const` breaks the page.
- Enemy subclasses share `Enemy`'s fields, and `Enemies.spawn` writes some after the constructor
  (`spd`, `atk`: threat scaling numbers). A subclass that keeps its own data under one of those names
  loses it (the Hoard King's attack timers were `atk` and broke every phase; they are `atkAt` now).
  Check `grep "this\.<name>" js/enemies/enemy-kit.js` before naming a new enemy field.
- `Game.state` is both "which screen is showing" and "is the simulation running". In singleplayer
  the sim only ticks in `'playing'`, and losing pointer lock sets `'paused'`. While `Coop.running`
  it also ticks in `Game.liveStates` (paused, options, mapview, entering, map), with `Input.keys`
  cleared so an open menu cannot move the player.
- `Game.loop` asks for its next frame first, so an error thrown in a frame costs that frame and shows
  in the console instead of freezing the game. Watch the console when testing: errors no longer stop it.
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


## Rendering performance (keep these true)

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

- Library: PeerJS 1.5.5 (global `Peer`), pinned in `Proj.html` (the QR-code library was removed with
  the lobby QR code). PeerJS uses its public signalling server.
- Relay: `Net.relay()` gets short-lived Cloudflare TURN credentials from the Supabase Edge Function
  `supabase/functions/turn/index.ts` (secrets `CF_TURN_KEY_ID`, `CF_TURN_API_TOKEN` live only in
  Supabase) and `Net.openPeer` passes them to PeerJS. WebRTC still prefers a direct route; the
  relay is what makes networks with client isolation (college Wi-Fi, Ethernet and Wi-Fi on
  separate VLANs) work. If the function is missing or fails, PeerJS's default servers are used.
  Settings are in `CONFIG.relay`. The user deploys the function by pasting it in the dashboard.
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
  devices can connect directly instead of through the relay. Lobbies with the old `is_lan` flag
  are still only listed on their own network.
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
  `Players.list` is `down`, then broadcasts `lost`. Singleplayer therefore still dies at once.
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
  Kinds so far: `reroll` (js/board.js; price `reroll.base + reroll.step x` that player's rerolls this
  run, `Spores.rerolls` locally, `Board.rolls[id].count` on the host for guests).
- Shown on the HUD (`#wallet`), on the event board (`#boardSpores` with the Reroll button) and in the
  inventory header (`#invSpores`). `Spores.watch(fn)` runs after every change; `Spores.icon()` makes
  the spore `<img>`.
- Clearing a sealed room heals every player in it `clearHeal` of max HP (in `Board.update`, each
  client its own player, not while down).

## Levels

`js/levels.js`, the party's one EXP bar for the run. Tunables in `CONFIG.levels`. Lost when the run ends
(`Levels.reset` in `Game.startRun`), never saved.

- Only the host (or singleplayer) adds EXP (`Levels.writer()`, `add`); it broadcasts `xp` { l: level,
  e: EXP into it } on every change and guests mirror it (`fromHost`). Everyone has the same level.
- Kills: `Enemies.kill` on the host calls `Levels.onKill` next to `Spores.onKill` (same rules: no
  puppets, `noLoot`, `noKill`). `exp[type]`, divided by the number of players while `Coop.running`.
- Curve: level n needs `need(n)` = `base` x `growth`^(n - 1); leftover EXP carries over, several levels
  can come at once. A run's fights hold about 270-370 EXP, level 5-6 solo.
- Each level past 1: `perLevel` (+1% damage, +1% max HP), as `Levels.bonus(key)` multiplied on after
  the item caps in `Items.clampMod` (so `mod`, and `modFor` for the host's guest damage clamp) and in
  `applyMaxHp` / `maxHpOf`. Every `gridEvery`-th level the grid gains a column, then a row, from
  `CONFIG.inventory` (6 x 5) up to `gridMax` (8 x 6: three steps) (`Levels.grid()`, read through `Items.gridSize()`; the inventory
  screen sets `--gw` / `--gh` in `render`). The grid never shrinks during a run.
- Threat: `Levels.power()` (`power` item points a level) is added to `Threat.partyPower`.
- HUD: `#level`, a slim bar centred along the top in the run clock's style (slanted slate plates cut
  with `clip-path`, hairline edge, outlined Barlow Condensed italic numbers, gill stripes drifting on
  the fill), the EXP count inside it and the level on a plate off its left end
  (`.lvBadge`, absolutely placed so the bar stays centred). Colour: `--lv-color` from the page root's
  `--exp-color`, which `Settings.apply` sets from `expColor` (Settings > Interface > HUD > EXP bar
  colour). Placeholder pictures in `media/hud/level/`: `frame.png` (bar plate), `badge.png` (level
  plate), `fill.png` (grey shading, `soft-light` over the colour, so any colour works), `gills.png`
  (stripe mask); CSS colours under them. Everything that moves is a composited transform, never a
  width or a mask position (measured: no layouts at rest, about 4 a second while gliding, down from
  one every frame): `Levels.frame` glides `shown` (level + fraction) toward the real EXP every frame
  by the wall clock (`ease`, `minSpeed`, `maxSpeed` in levels a second) and `paint` slides the
  full-width fill and trail with `translateX`, writing only what changed; the gills slide by a
  transform; `--lv-shake` moves in quarter steps so the shake animation rarely restarts. Keep it so. The light `.lvTrail` marks the real EXP at
  once. A level-up keeps flowing: the fill runs to the end, wraps (the level number ticks up there and
  pulses, `.up`) and goes on to the leftover. From `shakeAt` full the bar and level plate shake
  (`.near`, `--lv-shake` 0..1, harder toward the end; off with reduced motion). `#levelNote`
  (level, gains, the new grid size) shows under the room cleared note and plays
  `complete`.

## Shop

`js/shop.js` and `js/rooms/shop.js` (a market hall built `Shop.WALL` x 2 wide, which calls
`Shop.build(b, node)` and `Shop.update`). Tunables in `CONFIG.shop`. The respawn vending machine is
unchanged.

- Stock: one item per stall (`CONFIG.shop.stalls`: [side -1 left / 1 right, z]) per shop room,
  `Shop.stock(key)`: `Items.roll` (the event board's roller, rarity by depth) on
  `Rng.make(Rng.hash(Rng.seed + '/shop/' + key))`, so every client has the same stock. Price =
  `Items.value(id)` (the rarity's full value). Where a buyer stands: `Shop.spot(slot)` and
  `Shop.healSpot()` (`Shop.front`, in front of the counter), pure functions of `CONFIG.shop` and
  `Shop.AT` (the stall's depths from the wall), so the host can check guests without the room.
- Stalls (`Shop.stall`): back shelf with jars, counter with a stripe in the item's rarity colour, corner
  posts, a striped sloping awning with a valance, a canvas sign (name, price or Sold) on the awning's
  front edge facing the aisle, and the item picture (`media/items/<id>.png`, alpha-tested) on the
  counter, turned toward the camera each frame. The healing stall (`healAt`) is a smaller one by the
  entrance. Textures are cached in `Shop.tex` (a room unload frees materials, not textures). All stall
  materials exist when the room is built, so the loading screen compiles them; selling only swaps a
  sign's map.
- Shopkeepers (`Shop.keeper`, `Shop.stare`): one flat 2D pixel-art sprite per stall on a step behind
  the counter (`media/shop/keeper-0..3.png`, `keeper-heal.png`, `keeper-arms.png`, 16 x 32 placeholder art, nearest
  filtering via `Shop.pixels`), solid. Each turns to face the nearest player in the room (the local
  camera or a teammate's `eye`) at `keeper.turn` rad/s. Cosmetic, every client works it out.
- E: `Shop.update` sets `room.use` for the nearest stall within `range` of its front (prompts: buy with
  price, sold, heal, full health). `Shop.buy(slot)` / `Shop.heal()` go through `Spores.spend('shop' |
  'heal')`. The host's `cost` refuses a buyer who is down, not in that shop room (`by.room`), too far
  from the stall (`range` + 2 m for guests), or a sold stall; heal is refused at full HP (`hpF` for
  guests). `sell` marks the stall sold (`Shop.sold[key]`, broadcast as `shop` { r, s: sold slots }) and
  allows the item for a guest in `Board.allow` before the guest's layout arrives. The buyer then gives
  itself the item; with no room the inventory opens with it in hand (`must`). `Shop.busy` blocks a
  second request while a guest waits for the host.
- Stock is shared: the first buyer gets a stall's item, for everyone. Healing is per player, any number
  of times.

## Unique room

`js/unique.js` (`UniqueRoom`) and `js/rooms/unique.js` (the hall: 22 x 24, a carpet, wall pillars).
Tunables in `CONFIG.unique`. Dev: "Unique room" in the dev start list (`DevArena.UNIQUE_SEED`).

- Map: every node on layer `CONFIG.unique.layer` (4, stage 5) is `unique` (`RunMap.pickType`), so
  every path passes one. That layer still takes its `Rng.w()` draw, so every other room of a seed is
  the same as before. Map colour and an outlined gem icon in `MapView`.
- Items: `crownOfRot` (2 x 2), `mycelialHeart` (L), `brassHive` (T), rarity `unique` (value 300, power
  15), stats only, placeholder pictures in `media/items/`. `Items.roll` has no weight for `unique`, so
  the event board and the shop never offer them. `UniqueRoom.offer()` is every unique, one per plinth.
- Plinths (`build`): base, column and gold cap at `CONFIG.unique.plinths`, a floor inlay, a canvas
  card (`card(def, state)`: open, yours, other), the item picture floating above (turned to the
  camera and bobbing) and an additive beam. All materials exist at build; a pick swaps a card's map.
- Taking (`take(slot)`, E through `room.use` within `range` of the plinth's front, `spot(slot)`): one
  unique per player per run (the run is one chapter), the others stay for teammates. It goes through
  `Spores.spend('unique', { r, s })` at no cost: the host's `cost` refuses a player who is down, not
  in that Unique room, too far, at a bad plinth, or already in `taken`; `grant` records it and allows
  the item for a guest in `Board.allow`. The taker gives itself the item (inventory opens with it in
  hand when the grid is full) and remembers it in `mineBy`. Reset in `Game.startRun`.

## Finding weapons

`js/loadout.js` (`Loadout`), tunables in `CONFIG.loadout`. A run starts with no weapon; nothing is saved.

- `own` is the local player's weapons in the order found: what the wheel and keys 1-8 go through (`list()`).
  `all` true gives every weapon: before the first run and in the one-room DEV starts. No carry limit. They are
  kept on bleed-out. Dev console: `Loadout.gain(id)`.
- Start room (`js/rooms/start.js`): a spot each (`Hideout.SPOTS`) for `choices` (5) weapons, this player's own draw; E
  takes one of them up to `start` (2) or puts it back. The cart out stays locked until then (`lockText` on a room def is
  the door's tip while locked). `enter(node)`, from `Game.buildRoom`, hands the first ones of the offer to anyone who gets to
  another room with fewer (a guest moved on by the party, which gets `CONFIG.board.coopWait` s while `choosing()`;
  tests and scripts that enter a room directly).
- Unarmed (`armed()` false): `Arsenal.current` is still a `Weapon`, but nothing draws it, input and the ammo HUD
  are off and the player record's `weapon` is `''`.
- Half way: map layer `layer` (6, stage 7) is `elite` on every path (it was a guaranteed treasure room) and its
  nodes have `arms`. The event board there starts with a weapon page (`Board.page` `'arms'`: `pick` weapons the
  player does not have, no reroll), then the items. A blue tag marks it on the map (`media/weapons/weapon-tag.png`).
- Shop: a fifth stall (`shopAt`, `Loadout.shopSpot/cost/sell/buy`, spend kind `weapon`), one weapon for `price`
  Spores; every player sees their own and can buy one per shop.
- Offers are pure functions of the run seed, room key, player slot and what that player has (`shuffled`), never the
  world stream, so the host works out a guest's. A guest sends `arm` { r: room key, w: weapon, d: 1 or -1 } and the
  host keeps `party[id]`, one per elite room (`picked`) and per shop (`sold`). `Coop.remoteShot` and turret
  requests drop weapons the guest does not have (`allows`; any weapon under the roulette twist or in dev mode).
- The board leaves out items for a weapon the player does not have (`Items.roll`'s `ok`); the shop's items are
  shared, so not there.
- The roulette twist still hands out any weapon; `check()` puts the player's own back when it lets go.
- A weapon def needs `about` { kind, main, alt } (short, shown on stands, cards and the stall; `alt` follows the key's
  name) and a picture `media/weapons/icons/<id>.png` (384 x 192, transparent, the user may redraw them), and its name for
  the start room, `media/start/draw/name-<id>.png`.
- Dev: "Weapon run" in the dev start list: the start room, the weapon elite and a shop in a row (`RunMap.line`).

## Start room

`js/rooms/start.js`: a looters' hideout in an old mine, shaped like an aircraft hangar (the user's wish): a half round vault
on timber ribs, with the crashed cart on a hoist beside the gravel-filled tunnel it came out of, and the home of one survivor. A round hole in the
end wall leads to the mine station, a smaller vault, and its tunnel. Looks only: picking weapons is `Loadout`'s ("Finding
weapons").

- Small floor on purpose (the user found the first version too big and open), high roof: the hideout is 14 x 12 m and 7.6 m
  high, the station 8 x 10 m and 5.6 m. `DEN`, `SHAFT`, `BORE`, `HOLE` at the top of `Hideout`: radius and the height of
  the upright part.
- Everything in it (`junk`) is placed by hand and has a reason: bed and radio in the warm corner, food on the shelf, washing
  over the fire, a generator whose cable feeds the bulbs, spare pit props, rails in the station. The user turned down the
  version before it: random odd things in piles, left mirroring right, one orange
  light everywhere, and lines that tried to sound mysterious. So no random clutter and no mirrored halves.
  No daylight either (an air shaft was tried, the user had it removed).
- The weapons must be easy to find, and all five are shown the same way (the user asked for both): the picture level on painted
  boards, a big name board `SIGN` below it (`name-sign`, with the picture `name-<weapon>` or `name-taken` on it) and a yellow arrow `PICK`
  above it (`picks`) while it can still be had, light from one of the `LANTERNS`. Four are on the wall facing the spawn, one on
  the left wall; only the furniture under them differs. Keep big things out of the line from the spawn to them, and strings
  of bulbs off the arrows and the sign over the hole.
- `cave(k)`: the blocked tunnel in the back wall (`CAVE`). Its gravel is a mesh of its own (`gravel.png`); a solid box keeps
  players off the slope.
- Carts (`tub`): industrial yellow with chipped paint, hazard stripes and couplings, drawn wheels and a faded mushroom logo on
  both sides; the wreck is the same one, dented. The plates lean outward, so a post closes each corner.
  `paint.png` holds plates, stripes and plain paint, `box`'s `at` picks the part. No lit face of the headlamp may point back
  at the rider: it sits in the corner of their view.
- Rails: one strip a side, all the way through, and the wheels stand on top of them (the user kept seeing metal poke through
  metal). Nothing else may lie in their path, and loose rails lie on top of planks.
- The wreck hangs from a beam, a hoist, a chain and a hook (`hoist-*`). Nothing grows on it.
- Chain lift: `winch` (motor and stand, fixed) and `lift` (the chain, whose picture slides, and the winch's turning wheel;
  no wheel at the top, the user had it removed: the chain runs on into the dark). `MineCart.way`
  is the cart's path over the ride: it rolls to the hook, then goes as steadily as the chain (`haul`). `clack` plays
  `cart-catch` when the chain takes the cart and `cart-clack` every `NOTCH` metres, for teammates' carts too; with Reduced
  motion only the catch.
- Neon blue mushrooms (`SHROOMS`; the user wanted them like Terraria's): two crossed pictures each, with a blue light in
  `lights`, a glow and rising spores. Only in damp spots, away from the weapons.
- Music: `music-mushrooms` while the player is in the room, faded out near the end of the ride (`leaving`).
- `HideoutKit` collects everything that never moves into one mesh per material: `box`, `drum`, `flat`, `wire`, `block`
  (a box that wears a picture, so a radio or a bed is not flat), and for the round shapes `vault` (inside of a hall), `gable` (end wall with a hole), `arch` (a rib) and `sheet` (tin bent under a
  vault), all of them a `weave` along `arc`. `warp` pushes corners about, for rock: less than a rib is thick, or the rock
  swallows it.
- The light of the fire and the lamps is worked out for every corner once (`Hideout.lights`) and kept in the
  vertex colours. Unlit materials, so no real lamps: keep it so.
- Cheap on purpose: at most about 35 draw calls, 13k triangles on High and 11.8k on Low. Sides nobody sees can be left out (`faces`), but
  materials are one-sided: a missing side that can be seen is a hole (the user found some in the cart). Think of every angle,
  also looking back and down during the ride.
  Rock and floor are drawn last (`renderOrder`). Each weapon's name is a picture of its own; the weapons' lights, the bulbs with
  the signal, and dust with embers are one draw call each.
- What stops the player follows the curve in steps, in front of the rock. Shots hit the rock itself; other things have a
  plain hidden box (`HideoutKit.solid`, `ray`), whose colour is the floor colour effects use.
- Tiles (`media/start/`): `rock`, `dirt`, `wood`, `iron`, `gravel` are 64 px tiles (32 px a metre), `paint` belongs to the carts.
  `glow` and `bulb` are the light spots. Everything else is in `media/start/draw/`.
- `MineCart` stands in for the room's `Door` (`near`, `open`, `passed`, `locked`, `isOpen`). E in the room's own prompt
  starts the ride (`CONFIG.startRoom.ride` s, E skips, `calm` s with Reduced motion): it sets `Player.pos` each frame after
  `Player.update`, while the fog closes in (glows take no fog, so they are faded out with it), and ends like a door that was passed. `isOpen` stays false, so a teammate
  leaving moves nobody else; teammates on the track get a cart of their own from their position (`others`).
- Pictures (`media/start/draw/`): the user draws these in Paint. Never redraw, resize or overwrite one without being asked; the ones
  they have not drawn yet are placeholders. A file each, any size of the same shape.
  - `Hideout.DRAWN`: the things in the room. The place on the sheet also says how big it is there, mostly 64 to a metre. `gather` puts
    them on one texture when a run starts, so they cost one draw call. Bright pink (#ff00ff) counts as see-through. To add one: a
    line in `DRAWN`, the file, and `flat` or `block` with `mat: 'drawn'`.
  - Files with a texture of their own: `arrow`, `chain` (a tile), `fire` (four frames side by side) and everything that is written.
  - All text is pictures, none is written by code (the user asked for it): `sign-take-2`, `sign-take-1`, `sign-cart` (the big
    sign over the hole), `name-<weapon>`, `name-taken`, and the speech bubbles `line-01` to `line-19` and `line-cart`. Another line: the next
    number, and `Hideout.LINES` one up. A higher `CONFIG.loadout.start` needs its `sign-take-<n>`.
  - The big sign is a dark board with yellow letters. Not red and black: that is the danger sign's (`poster-map`).
  - Still 3D, but wearing a picture: planks, rods and beams (`stick`), logs and barrels (`drum` with `pic`; each is rolled its own way),
    the plates on the roof arches (`brace`), bed, radio, suitcase and crates (`block`). Their pictures run to the edge, so every edge
    of the thing gets its outline. The left wall shows `boards` only up to the line between two planks at x 600.
- The man by the fire (`h.man`, the user's wish: no 3D figure): one flat picture that always turns to the player, a file for each
  pose (`Hideout.POSES`: `man-sit`, `man-cook`, `man-talk-1/2`, `man-wave-1/2`), all made from the user's drawing, so a new pose keeps its
  shape. `Hideout.update` picks the pose: when somebody comes near he waves, then talks (`TALK`); else he mumbles to himself without a
  sound and lifts the stick now and then; breathing is a tiny stretch.
- What he says: plain things a person would say, another bubble each time somebody comes back or after 8 s, the first one by the run
  seed, and `line-cart` once the cart is ready. His voice is `man-talk` (five takes cut from real recordings, muffled by the mask): nobody gets a word of it,
  the bubble has it.

## Treasure room

`js/rooms/treasure.js` (`Hollow`): a cave full of neon mushrooms. No danger, no chest: a plant in the roof comes down as soon as
anybody is `near`, drops an item on the pedestal, and goes up a little again. Dev: "Treasure room" in the dev start list.

- Item: one each, `offer(key, id)`, a seeded stream of the run seed, room and player. Taking it is `Spores.spend('treasure', { r })` at no cost; the
  host's `cost` refuses who is down, elsewhere, too far or had theirs (`taken`).
- The plant can be shot once it has let go of the item (`userData.struck`, called by `Enemies.onHit` for anything in a room that wants to feel shots):
  it flinches and swells (`poke`; quick weak shots count for less), and at about `burst` the host makes it swell and blow up (`pop`, `burst`):
  purple goo that flies, sticks to rock, floor and steps (`splatter`) and lands on the screen of who is close (`smear`). The item is never lost.
  Message `plant`: { r, x, z, p } somebody shot it, { r, b: 1 } it bursts.
- Built with `HollowKit` (the start room's kit in the dark): one sheet for all pictures (`DRAWN` once per neon colour, `ONCE`). Each colour has its own
  small mushroom (`HUES.kind`) and its own giant (`CAPS`, with a cap, underside and stalk picture each).
- Nothing may float or stick in a wall: everything is fastened with `caster`, rays against the rock as it really is.
  `giant` moves itself clear of the rock, `grow` pulls small ones inside and off the walls, `shelf` starts its stalks in the rock, vines and the
  plant's roots (`crown`) hang from the real roof.
- The mound is drawn in steps but is one smooth slope to walk on (`slope.axis` `'round'` in `colTop`), so the view does not jump.
- Water: `b.dip(x, z)` is how far the floor lies under 0 (`Player.update` follows it in any room that has one). `wade` makes the splashes and rings,
  for every player.
- The pedestal (`pedestal`) wears one picture from the foot up. Its jewels are a picture of their own (`jewels`, three by two), each laid flat on the face
  under it (`jewel`) and lifted until no part is under the gold. They are matte, close to the backpack's look. Its light lies flat on the floor round the foot.
- Gold (`gold`, looks only): heaps (`HEAPS`) are flat pictures that turn to the player, like the man by the fire; loose coins (`COINS`) lie on the floor.
  The coins are euros without signs or numbers (silver and gold ones and twos, gold and copper cents; plain middles, even ridges), at the user's wish. Shaded
  like the user's own mushrooms (`media/start/draw/mushrooms.png`): one big light shape, a muted swoosh, thick dark brown outline, no two alike.
- The backpack and shoes are two pictures with plain walls between them (`THINGS`, `SIDES`, `TONES`): a new drawing with another outline needs new points.
- Budget: no more than the start room (10.6k room triangles on High, 8.6k on Low). Now 10.5k and 8.6k, 31 draw calls (the start room has 43).
- Pictures (`media/treasure/<folder>/`, found by `Hollow.file`): all placeholders until the user redraws them. Drawn to look like the user's own: smooth round
  marker strokes that swell and thin out, outlines in the thing's own colour (not black), a light swoosh on the left and a greyish one on the right, fat dots,
  and one design (`bells`) with the pale rims a soft pen leaves.
- The blue mushrooms (`HUES.blue`, `small` for the little ones) and the bucket by the water are the start room's own files in `media/start/draw/`. The bucket
  (`BUCKET`) stands still: the whole picture, and across it only its body, so it has one handle.

## Room twists

`js/twists.js` (`Twists`: which twist, the card strip, every hook the game calls) and `js/twist-rules.js`
(the 24 twists, `TwistKit` helpers, the golden runner's and friendly Caplings' minds). Half of the
combat and elite rooms (`CONFIG.twists.chance`) get one twist, bosses never; the map marks them with the
"Spinner" tag (`Twists.has(node)`, `media/twists/spinner-tag.png`, also in the legend). Tunables in `CONFIG.twists` (`fx` holds each twist's
numbers).

- Bad (`bad`, 60%): splitters, rot, bounty, shield, acid, rain, ring, glass, moving, roulette, potato,
  close, marked. Good: gravity, golden, tiny, friends, pads, frenzy, endless, vampire, aura, dash, giant.
  A twist only changes the fight: no reward afterwards, bad or good (the user's decision; the golden
  runner's Spores are the twist itself).
- Which one: `of(key)` rolls on its own seeded stream (`Rng.seed + '/twist/' + key`; whether there is one at
  all: `/spinner/`), so the world stream is
  untouched and every client agrees. `given[key]` overrides it: the dev pick (Settings > Dev > Room twist,
  dev mode only, also in the test arena; Random gives the arena none), or on a guest the host's `tw` in the
  `room` message.
- A twist is a def with optional hooks (list at the top of twist-rules.js); `s` is its state for this room.
  World objects are made in `build` (so the loading screen compiles them) under `Twists.group`, outside
  `Game.room.group`. Bad rules stop when `foes` is 0. Rules that hurt or spawn run only on the host
  (`Twists.host()`), except curses on the local player (moving, potato), which use
  `Players.hurt(Players.local, ...)`. Damage a twist deals to enemies goes through `Twists.strike`.
- Changed enemies: `Twists.dress(e, size, mark)` (`Enemy.resize`, tinted materials, `MARK`: bounty, golden,
  friend, split). Guests replay it from index 9 of an enemy row (`packOf`); event `g` = an enemy left without
  dying (`vanish`). `Twists.foe(e)` = has to die for the room to be cleared (not friends or the golden runner):
  use it wherever enemies are counted.
- Friendly Caplings: `e.friend`, no hits from players or turrets, and a player-like record `e.rec`
  (`rec.friend`) that `addTargets` gives to the enemies, like turrets. `Players.hurt` sends its damage to
  `hurtFriend`. Code that loops over `Enemies.list` to find something to hit must skip `e.friend`.
- State bits: 2048 strip running (`p.spin`), 4096 mid-dash (`p.dash`; the host hurts what they pass). `tws`
  { k: room key, d } carries a def's `net(s)` to guests every `netEvery` s (default 1): the ring's time, the
  rot's vines, shields, glass hits, used pads.
- Pictures, not models: everything a twist adds to a room is a flat PNG from `media/twists/fx/`, through
  `TwistKit.board(name, how, kind, max)` (one `InstancedMesh`, one draw call however many: `put` each one
  every frame, then `flush`) or `TwistKit.pic(name, how, kind)` for one. `how`: `cut` (alpha test), `soft`,
  `add`. `kind`: `floor`, `face` (turns to the camera), `cross` / `plant` (two crossed planes). Materials,
  geometry and textures are kept for the session; `preload` fetches the files when a run starts.
  `TwistKit.tag(text)` is a small name sign (pads).
- Hooks in the hit path: `soak` (shield) and `after` (gravity's pop) in `Enemies.applyHit`, `taken` in
  `Players.hurt` (glass, bounty), `myShot` in `Arsenal`, `reach(def)` and `gunSize` for giant bullets
  (`Weapon.setBulk`), `gravity()` for every enemy fall and leap, `grip()` for the glide after a dash.
- The strip: starts one frame after the player gets control in a room they have not seen (`seen`), slides
  `run` cards in `spin` s (`ease`: how long the crawl is), stops just inside the edge of the room's card and
  snaps to it (`land`). `place(p)` lays the cards out on an arch that comes round toward the player (`drop`,
  `turn`): only the middle one is full size and solid, the rest shrink and fade with distance
  (`CONFIG.twists.strip`). While `spinning`, `Arsenal` blocks attacks (`Arsenal.resume` starts held buttons after
  it) and `Player.update` runs on `playerClock()`. `Enemies.update` and `Threat.tick` run on `enemyClock()`:
  slowed while any player in the room has `p.spin`, at most `spin` + 1 s per remote player.
- HUD: `#twist` (the strip), then `dock()` flies the card to the top left, where `#twistTag` keeps it with its
  rule for the rest of the room (`--tw-l` moves the party list below it). `#twistMeter`: picture, text and bar
  under the crosshair (a def's `meter(s)` { icon, text, k, hot, size }), `#twistCracks` (glass), `#twistWash`
  (edge tint). Only transforms and opacity move. Only the game's own Reduced motion box
  stops the slide (`Settings.stillCards()`, `html.still-cards`: the result shows at once); the system
  setting alone does not, since the strip is part of the game.
- The room's colour: `enter` gives the room a `THREE.Fog` far out of sight before the loading compile, `tint`
  brings it in on landing and settles it to `wash.rest`.
- Pictures: `media/twists/cards/<id>.png` (400 x 560, the whole card with frame and name) and
  `media/twists/marker.png`, everything in the room and the HUD in `media/twists/fx/`. Each card's glow is a
  picture behind it (`fx/card-glow-bad|good|gold.png`, `Twists.tone`, `.twCard` padding in hud.css), so a
  redrawn card keeps it; `gold: true` on a def gives gold instead of green (golden runner). The user redraws these:
  never draw anything over a card. Sounds: `media/audio/sfx/twist-*` (`twist-rise` starts late enough to end when the card lands).
- To add one: `add(...)` in twist-rules.js, its numbers in `CONFIG.twists.fx`, its card. A new twist changes
  every seed's rolls, so bump `CONFIG.netVersion`.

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
  were added for the Hoardmane, `plant`, `load`, `fire`, `panic` for the Thumpcap, now the Spitecap).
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

## Capling (minion)

`js/enemies/capling.js`, a hunched, blocky fungal colony worker (about 1.1 m, dark brownish-green
skin, bone talons, glowing mushrooms on its back) that loves its silver armour, which mycelium has
started to grow over: 60 HP, a claw rake for 3-4 and a pounce for 4-5. Combat numbers are in the def's `brain`; room counts are
in `CONFIG.caplings`. Loads after shellcap.js and reuses its `SHELL_VS`, `HEAD_MULT`, `LIMB_MULT`,
`shellGeoBase`, `mergeGeos`, `chip`.

- Built to be cheap in numbers. `CaplingMind` overrides `HiveMind.update`: one colony per room
  decides every `brain.thinkEvery` (0.25 s). Workers have no sense/think of their own; per frame
  they re-steer every `brain.steerEvery` and check whether they may attack.
- Calm: the colony checks `brain.looks` workers' sight per decision, in turn, into one shared
  `alert`. Noises heard by several workers count once, at the loudest. It engages on full alert, a
  loud shot, a worker hurt or killed, or another enemy type engaged within `brain.comm`. Once
  engaged it never calms down and knows where every player is. Idle workers wander or stop to
  `polish` their breastplate (an unlocked action, chance `brain.polish`, cleared on any alert).
- Engaged: `assign` shares workers between players (`brain.spread`, `brain.stick`, `brain.scent`
  for wounded players, `CONFIG.targeting.hold`). `surround` gives the nearest `maxAttackers(T)` per
  player a token and a spot on the attack ring (`brain.ring`); the rest press in on the waiting
  ring (`brain.waitRing`). Spots are evenly spaced and keep the order the workers stand in. Inside
  `brain.direct` a worker steers straight to its spot, otherwise it follows the shared per-player
  flow field (`Enemy.chase`). Workers without a token claw only if the player walks right into
  them. Token holders 2.2-4.2 m out may `pounce` (a `coast` leap, like the Shellcap lunge).
- Bloodlust: `mind.frenzy` (0..1) rises per hit that draws blood (`Players.hurt` returned > 0), per
  worker killed and per armour piece broken, and decays over time. `lust(T, e)` adds
  `brain.woundedLust` when the player is below `brain.wounded` HP, and the worker's own `rage`
  (set by `onHurt` when a hit broke one of its plates, `brain.rageBreak`, decays). Lust speeds
  workers up, shortens attack cooldowns and from `brain.frenzyExtra` allows one more attacker. Each
  worker's `mood` is its lust in 4 steps; it picks the glow material (eyes, back sac, helmet slits:
  amber to red) and reaches guests through the normal `packNet` mood field.
- Model: boxes, square prisms and six-sided plates, flat-shaded (`flat()` gives face normals for
  the Lambert matte material). Armour is built with `solid()` (outer and inner faces, rims, end
  caps; thin double-sided shells at the lowest detail) and closed `dome()`s, so no piece looks
  hollow. The head sits low and forward between the shoulders, sunk into the breastplate's collar.
  Pauldrons hang on their own joint (`pj`) on the spine, which follows the arm only partly, so they
  stay on the shoulder when the arms reach. Armour plates that can break (part ids are their
  names): `chest`, `helm`, `paulL`, `paulR`, in that order; no regrowth. Shin splints and forearm
  guards are decoration with limb multipliers. Head hits are capped at x1.25 until the helmet
  breaks. The glowing back mushrooms (`shrooms`) are x1.5.
- Cheap to draw: colours are painted into the geometry (`paint()`, a `color` attribute; `merge()`
  keeps them, `mergeGeos` does not), so a worker uses three materials: `matte` (Lambert: skin,
  hands, feet, mouth, mycelium), `shell` (Phong: steel, brass, bone talons; `cracked` and
  `critical` are tints of it) and the mood glow. `Capling.syncBatch` passes `colors: true` to
  `MeshBatch`, which then merges vertex-coloured meshes too (opt-in; nothing else uses it), so a
  worker is three draw calls. Pieces that share a joint and a material are one mesh (torso with
  its stalks and back mycelium, head with its fangs, shin with the shin splint's mycelium, each
  plate with its brass). Matte plate extras (`userData.lod`: the mycelium and dark bits on the
  breastplate, pauldrons and helmet) are hidden beyond `CP.farMyco` (24 m, 2 m of slack). About 3.8k
  triangles per worker close up at high, 2.5k far, 2.7k medium, 1.6k low.
- Mycelium (`CaplingKit.grow`): pale strands that random-walk over the real faceted surface of a
  piece (each step is projected onto the nearest triangle, so they follow facets and stop at
  edges), branch, and sprout tiny mushrooms. A strand is a flat ribbon (two triangles a step,
  wound to face outward; `matte` is front-sided), a sprout a three-sided stalk and a five-sided
  cap. Seeded (`prng`), so it is the same on every client. Built once per detail level into
  `chestM`, `paulM<L|R>`, `helm<i>X` (plate extras, so they break off with the plate) and into the
  `torso` and `shin` meshes. Strand counts scale with `DETAIL.enemies`; no sprouts at the lowest.
- Helmets (`CAPLING_HELMS`): kettle hat, nasal helm, great helm, sallet, barbute, built for a 0.115
  head and scaled by `CP.helm`. `helmGeo` builds the shell, brass trim (`T`), glow slits (`G`), dark
  bits (`D`) and mycelium (`M`); `makeGeo` then paints and merges them into `helm<i>` (shell and
  trim, `shell` material, cracks), `helm<i>X` (dark bits and mycelium, `matte`) and `helm<i>G`.
  The host picks the style with `Rng.w()` in the constructor (seeded, so a room looks the same
  every time); puppets start at 0 and get it as the last element of `packState` (`setHelm`).
  Closed styles hide the eyes (`faceParts`) until the helmet breaks.
- Animation: hip/knee/ankle and shoulder/elbow/wrist/finger joints on `THREE.Object3D`s, driven by
  a walk cycle from speed (no IK), blended toward a target pose. The hips are placed from the legs
  each frame so the lower foot stands on the floor: every step, knee bend and bounce shows as a bob.
  Hunting arms reach out and take turns grabbing at the target's chest (`grip` opens and clenches
  the fingers), faster when close or bloodthirsty; this only needs `engaged`, `target` and `mood`,
  so puppets do it too. `animate` runs every frame within 14 m of the camera, at 30 Hz to 28 m,
  15 Hz beyond. All workers share geometry and materials; a dying one clones its glow material so
  it can fade.
- Death: canned collapse (buckle, fall about the feet, spore puff, sink); intact plates fall off
  as debris unless `DETAIL.deathFx` is `'simple'`.
- Co-op: standard puppet path. Uses the base 15-int `packNet`; `packState` is the four plate
  percentages and the helmet style; hit events use the same kind indices as the Shellcap.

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

`js/enemies/hoardmane.js`, a rare mini-boss: a hulking, hunched fungal brute (about 4.1 m, 2.3x the
player) in a chunky low-poly style. A boxy body of pale faceted fungal flesh, a huge shoulder hump
where a head would be, massive forearms, big jointed hands, short thick legs on big feet, a
lion's-mane growth over the hump, back and forearms, rust-orange shelf fungi, and no face: four large
round beady eyes under the hump (one fixed colour, no mood colours). On its back, a towering pile of
trash strung together with rope. Combat numbers are in `HOARDMANE_DEF` (`brain`, `items`, `hazards`);
spawning, hide, pile, rage, heal and swipe range in `CONFIG.hoardmane`.

- Spawning: `RoomKit.rare(CONFIG.hoardmane.combat | elite, node)` in combat.js and elite.js, rolled on
  the room stream after everything else (chance by stage, a second one deeper in), appended last to
  `b.enemies` with `max: maxCount` (2). `spawnFits` wants open floor 1.5 m round and at least
  `spawnBack` m from the entrance.
- Damage: 900 HP (`healthScale` in co-op, the pile pool too). Hits are judged by where the shooter
  stands (`fromFront`: within `frontArc` of its facing = `frontArmor`, 50%, hit kind `shell`). Arms
  and legs x0.75. Pile parts (zone `pack`: `heap`, `junkA/B/C`, `dangle0-3`) take `packMult` (x1.5,
  kind `crit`), never the front reduction, and drain `packPool` (500). Only the pile flashes. It
  never flinches (`kick` ripples the body and jolts the pile, `launch` is a no-op).
- Pile ripped (`rip`): `heapTorn` replaces the heap, the junk chunks and dangles spill as debris with
  loose bits, then `HoardmaneMind.onRip`: berserk, a roar, melee only, gallops after the nearest player at
  `enrageSpeed` (7 m/s, as fast as it runs away; `fleeAccel`, `rageTurn`). Guests get it from the `h` event (kind index 3) or, joining late, from
  `packState` ([pile % or -1, rage]). Snapshot flags: 64 berserk, 128 fleeing.
- Brain (`HoardmaneMind`): its own, not part of any pack or colony (nothing wakes or directs it; it
  only reads the battlefield).
  - `track`: per player a smoothed velocity, acceleration, average speed and time standing still.
    `predict(T, t)` = position + velocity and early acceleration, stopped at walls. `closing` = how
    fast a player is coming at it.
  - Calm it sits and breathes; sight or noise wakes it (`rise`, half as long with a player close).
  - Engaged it holds at `keepMin`..`keepMax` (ideally `keep`, `behind` m behind the nearest other
    fighting enemy). `pickSpot` (on its own wide `NavGrid`, `grid()`: radius `navRadius`, top layer,
    steps only: floor, mound tiers, stairs (ramp cells use the height under its centre) and the
    ledges and balconies they lead to; no climbs or drops, so anything not connected to the main
    floor by steps, like crate and cover tops, is blocked, as are cells under roofs, beside slabs or
    without headroom; `walkTo` lets A* search the whole grid) scores range, sight of the target and
    of other players, a wall behind it (`backCovered`, taller than 2 m above the spot, covers the
    pile), all players in its front arc (`spread`), the front line, and walking distance.
    It approaches at `approach` (1.15 m/s), repositions at `walk` (1.6), turns at `move.turn` (0.9
    rad/s), and turns fast (`panicTurn`) toward a player who just shot the pile.
  - Fleeing: a player inside `fleeDist` (11 m) closing faster than `fleeClosing`, or inside
    `fleePanic` (7 m), makes it spin round (`fleeTurn`) and run at `flee` (7 m/s, `fleeAccel`) to the
    spot `pickFlee` finds (more distance from every player, away from them, open floor, ideally still
    in sight), knuckle-galloping, pile showing. It stops past `fleeStop`; cornered it stands. Not
    during locked actions (dig, pull, throw, eat), and never with Caplings in its fist (it plants its
    feet and throws them). It stops hard (`move.decel` 8), so it never slides into a dig or a throw.
  - Backhand: any player within `CONFIG.hoardmane.swipeRange` (4 m) now, or by the end of the
    wind-up (predicted), triggers it, whatever it is doing.
  - Items: every `digEvery` (3-4.5) s, only with nobody within `digSafe` (10 m) (for Caplings, `nextAttack`,
    only nobody in backhand reach), it digs for `digTime`
    (2-2.8) s, then `pull`s, then `throw`s or `eat`s. `pickItem`: the attacks (`HM_ATTACKS`: spore,
    slime, capling, gas, rock/log, trap) come from a shuffled deck (`e.bag`, `Rng.ai`), each once per
    round in a random order. Caplings also have a cooldown (`items.capling.cooldown`, 22 s) and need
    room under `caplingCap` (10 live); while not ready they are skipped, and if they are all that is
    left the next round starts with them saved for its end. The healing mushroom is outside the
    deck: below `healBelow` (85%) HP, chance `healChance` per dig, at most every `healCooldown` s.
    `pickTarget` chooses who gets it (spore: bunched or still players; gas: campers and players behind
    cover; slime: whoever closes in fastest; rock/log: someone in sight and predictable, finishing
    the wounded; Caplings: the nearest; traps: whoever is moving or closing in; +5 for whoever shot
    the pile) and `aimNote` says why. `aimPoint` iterates the flight time against `predict` (`lead`),
    with `spread` m of error; `ballistic` flattens arcs under the ceiling. Lobs (spore, gas, traps)
    go over cover; direct throws `hold` (it may move or run) up to `holdMax` s for sight. Caplings are thrown at a
    player seen in the last 4 s, close range included.
  - Spore bomb (`hm-spore` -> `hm-spores`): burst 16 (half at the edge), radius 5.5, then 3 dps for 4 s.
    Slime (`hm-slime`): 6 damage and a 45% slow for 3.5 s on a direct hit, a 60% slow for 2.5 s within
    3.2 m, and a `hm-puddle` (radius 3.4, 6 s, 55% slow inside). Gas (`hm-gas` -> `hm-gas`): a cloud
    growing to 6.5 m, 7 dps for 9 s. Rock / log: 32 / 30 damage and knockback on a direct hit, 12
    splash damage within 2.5 / 2.8 m. Healing mushroom: crushed into its chest, +15% max HP.
    Caplings: `pullCaplings` spawns 2-4 real Caplings (`Enemies.spawnLive`) clutched by the scruff
    (`carry` with offsets), engages the colony, and the throw `launch`es each on its own visible lob
    to a ring (`ring`, 2.5-4 m) round the player's predicted position; they land (stagger) and fight.
    Bear traps (`hm-trap` -> hazard `hm-trap`, `items.trap`, `hazards.trap`): 3 lobbed, one where the
    player is heading and two `across` their path; a trap arms after 0.6 s (the pad glows), snaps on
    the first player inside 0.95 m (14 damage, 12% speed for 1.3 s) and rusts away after 25 s. A trap
    that hits a player in the air snaps on them at once. `HoardmaneKit.trapMesh` / `closeTrap`.
- Model: `hmTorso` sculpts the torso (superellipse cross-sections for a boxy body, traps, chest,
  waist, belly, hump over the eyes); body, mane (`HoardmaneKit.tufts`), shelf fungi, eye sockets and
  the ropes strapping the pile on (`bodyRope`, following the surface) are one `torso` mesh. Faces are
  coloured one by one (`HoardmaneKit.shade`) for the crisp low-poly look. Limbs are stacked prisms.
  Each hand is a palm, 4 fingers and a thumb (two segments each, on joints, `curl(arm, grip)`) on a
  hand joint turned so the palm faces the body, the thumb points forward and the fingers curl in
  toward the palm. The pile (`J.pack`, scaled `packScale`, on a sway joint `J.packSway`): `heap`
  (faceted sacks: hazmat, tarp, bin bags, duffel, cardboard, netted with rope), `junkA` (oil drum,
  canisters, pipes, street sign), `junkB` (gas masks, hard hat), `junkC` (crate, planks, tyre,
  traffic cone), `dangle0-3` (gas mask, lantern, pot, canister) on pivots. Materials `matte`,
  `shell`, `eye`, plus one glow per item, batched with `colors: true`. About 9.6k / 3.4k / 2.8k
  triangles (high / medium / low; fur density `fd` and segments drop with detail), plus the held item.
- Animation: hips ride on the legs; a heavy waddle walking, a knuckle-gallop above about 2.2 m/s
  (`run`); heavy breathing; sitting blended by `crouch`. Shoulder angles blend the short way round
  (`hmLerpA` and the wrapped `sh` blend), so an arm coming out of the pile goes up over the shoulder
  (it used to sweep a held Capling through the floor, which looked like a teleport). Per action:
  `dig` (arm buried in the pile, fingers grabbing, the pile heaving and shuddering, bits falling out,
  rejected finds tossed over its shoulder: `beats`), `pull`/`hold`, `throw`, `eat`, `swipe`, `roar`,
  `rise`. `swayPile` (kept gentle): the pile on a spring (waddle, footfalls, hits, rummaging) and the
  dangles as damped pendulums driven by the pile and the body's acceleration. All cosmetic, on every
  client. It animates every frame within 22 m, 30 Hz to 40 m, 15 Hz beyond, and always with something
  in hand. Death: it topples backward onto the pile, which crunches, then sinks. It drops nothing.
- Co-op: the host runs the brain, projectiles, hazards and thrown Caplings. Digging, the item and
  count (`n`), each throw and the eat are `a` action events; projectiles `f`/`x`; clouds, puddles and
  traps `z`; a trap snapping `q`; each Capling `n`; the rip `h` kind 3; berserk and fleeing in
  `packState` / flags; death `d`.
- Dev mode label: intent, berserk, fleeing, target and distance, thought, HP, pile pool, aim note
  (who and why), the attacks left in this round's deck and the Capling cooldown, current action with
  item, count and time, next dig, sight, swipe cooldown.

## Spitecap (fungal glass cannon; internal id `thumpcap`)

`js/enemies/thumpcap.js`, an uncommon ranged enemy that replaced the old Thumpcap mortar gunner. The
display name is Spitecap (`THUMPCAP_DEF.name`, shown on the DEV arena plate and in dev mode); every
internal name is still the old one (the `thumpcap` type id, `CONFIG.thumpcap`, the `tc-*` shell
kinds, `ThumpcapKit` / `Thumpcap` / `ThumpcapMind` / `THUMPCAP_DEF`, `TC*` constants) so spawn
tables, room code and the network format did not change. To rename it for real, change the file,
the type id, `CONFIG.thumpcap`, the `tc-*` kinds and the globals together, and bump `netVersion`.

A small, wiry, two-legged fungal gunner (about 1.45 m to its crest, 120 HP, no weak point and no
armour: every part has `mult` 1) hauling a living cannon bigger than itself (about 2 m) on its right
shoulder: the contrast is the design. The model is built at about 1.25 m and the root is scaled by
`TC.scale` (1.15), cannon included; every `TC` number is before that scale, and the def's radius,
height, eye and cull multiply by it. Palette in `TC_COLOR` (charcoal / walnut shell, pale fungal
flesh, rusty plum crest and flaps, amber, a near-black bore). Every gameplay number is in
`CONFIG.thumpcap` (each line commented: range `min` 14 / `keep` 25 / `max` 40 m, blast radius 4.75,
heavy 6.5, point blank 4); senses in `THUMPCAP_DEF.brain` (`sight` 52); body size in the def (`radius`
0.5, `height` 1.25, `eye` 1.05, `cull` 2.2, all x `TC.scale`; `navRadius` 1.0 for the cannon);
proportions, rig points and springs in `TC`.

- Spawning: `RoomKit.thumpcaps(b, CONFIG.thumpcap.combat | elite, node)` in combat.js and elite.js,
  rolled after the Hoardmane's roll (so every earlier roll is unchanged): a `rare` roll (0, 1 or 2;
  chance by stage, a second one from `secondFrom`), and each one takes the place of `weight` (2)
  Shellcaps in the room's list (the Shellcap spec is cut, and dropped if it reaches 0). At most
  `maxCount` (3) after co-op scaling. Over 60 seeded runs about a third of combat and elite rooms
  have one, a tenth two. `spawnFits` wants open floor round it and at least `spawnBack` m from the
  entrance.
  Dev console: `ThumpcapKit.spawnNear(20)` (host or singleplayer, in a room) spawns one 20 m ahead
  through `Enemies.spawnLive`. The DEV seed's arena has a plate for it too.
- Brain (`ThumpcapMind extends HoardmaneMind`): reuses its motion tracking, `predict`, `threat`, the
  wide nav grid (`grid()`, stairs onto ledges and balconies) and `ballistic`. It never joins a pack.
  - Senses: its own sight and hearing, plus `shareVision`: every fighting enemy of any type within
    `comm` m, both ways (it `absorb`s their pack or own `Memory`, and pushes its sightings in with
    `Pack.share` / `mem.saw`). Allies fighting nearby engage it. `knows(e, T)` = it sees the target
    or someone saw them within `sharedMemory` s, so it can fire at a player only an ally can see,
    aimed at the shared memory's prediction. Targets come from the normal `retarget`.
  - Spots (`pickSpot` / `spotScore`): range (`keep`, steeper inside it, heavy inside `min`), sight,
    distance from every player, height above the target's floor (`prefer.high`), the back of the room
    (`prefer.back`), allies between it and the target (`prefer.screen`), room for the cannon ahead,
    walking cost. Far high spots (`highCells`, up to twice `moveMax`) are taken only if `routeOk`: the
    A* walk is not too long and never passes within `range.min` of a player.
  - `think`: backs off (urgent, `retreat` speed, facing the player) from a player inside `min` who
    closes in; moves up past `range.max` (hysteresis `range.slack`); moves for a view after
    `lostMove` s without a fix; after every `stay`-th reload in the same spot (`afterReload`,
    `e.stayN`) moves, loaded, if a spot scores `relocateGain` better. Otherwise it braces where it
    stands. `spotScore` keeps several Thumpcaps `spread` m apart (their positions and goals).
  - `act`: carry (walk), `plant` (brace: feet snapped into a firing stance) / `unplant` (heft) actions, `load`
    (`{ lead, per, up }` from `loadDown`, `loadShell` x pods, `loadUp`; `dropped(a)` and
    `loadStep(a)` work out the pods from `a.t`), `fire`. `pickPattern` (`Rng.ai`, weights `patterns`,
    at most `maxRepeat` in a row): `volley` (all three at where the target will be when they land,
    `shell.spread` m of error), `cutoff` (ahead of the target and either side; weighted down for a
    still target), `heavy` (all three rounds at once at the current position: one `tc-heavy`
    shell from `bore()`, bigger blast), `creep` (a barrage walking in toward the target, `creepStep`
    apart; weighted up when the target closes in). Shot `k` leaves from `mouth(k)` (one muzzle: every
    index gives the same socket). Each shell is re-aimed as it leaves (`plan`, `ballistic` with `shell`).
  - Warning: deliberately little. The launch thump, the raised cannon and the arc are the tells. With
    `landMarker` > 0 a faint `tc-mark` hazard (no damage) shows the blast ring only that many seconds
    before impact; it is 0 (off) by default.
  - Panic (`tryPanic`, before anything else): a player within `panic.range` and within 2.5 m height
    makes it swing round (`swing` s, the warning), hunch forward to level the cannon from the hip and
    fire every loaded round (at least one) point blank from `mouth(0)` (`tc-point`, nearly flat,
    `away` knockback along the shot), then `recover` s and a `cooldown`. With empty chambers the
    action is `hasty` and starts with a hand reload of `load` (`panic.hastyLoad`) s, added to `swing`
    and `fire`: the same moves as a normal reload squeezed into that window (the cannon tipped down,
    the flap flicked open at 0.24, one pod from the sling shoved in at 0.75 of `load` (`hastyAt`), the
    flap slapped shut at 0.84). Actions from a host without `load` fall back to the first 60% of the
    swing.
- Shells: `EnemyShots` kinds `tc-shell`, `tc-heavy`, `tc-point`, registered with `spin: 0`. A seed
  shell (`shellBody` matte: a faceted ivory husk, nose along +z, three folded fins; `shellGlow`: an
  amber seam round its waist), flight scales 1.5 / 2.4 / 1.55, hit radii 0.28 / 0.47 / 0.36 (about the
  size it looks); the floor crack is 2.75 / 3.85 m.
  `trail` turns it nose-first along its velocity with a slow roll, and leaves soft spore smoke
  (`ThumpcapKit.puff`, GroundFX dust with its own drag) and amber embers. `burst` on every client: a
  `GroundFX` flash, shock ring and glowing crack on the floor (`sample` for colour and footprint, only
  when the floor is within 1.2 m), floor chunks, a spore mushroom (a column of haze rolling up into a
  cap, a skirt rushing out along the floor), sparks, shake and the `Sfx.at` boom. The host's `hit`
  runs `blast`: every target within the radius with line of sight takes
  `damage x (1 - falloff x d / radius)` and knockback `knock` to `knock x knockEdge` and `stun`
  through `Players.hurt` (a direct hit counts as the centre). One launch sound per shot, from
  `muzzle`.
- Model (`ThumpcapKit.makeGeo`, one geometry set per detail level, painted vertex colours,
  `colors: true` batching, four draw calls: `matte` (Lambert with a little emissive so shadowed ivory
  stays pale), `shell` (flat Phong: plates, hood, crest, flaps, housing, flap), `glow` (amber seams,
  gill strips, chamber lights), `eye` (unlit: the eyes, and the bore's `throat` so the hole reads dark
  in any light)). About 8.3k / 5.2k / 4.0k triangles (high / medium / low); detail only changes
  segments and decorations, never the meshes, so part ids and sockets are the same at every level
  and `setDetail` swaps geometry in place (`userData.tcKey`). Helpers in `makeGeo`: `two` (two-tone
  faceting by normal), `leaf` (a curled pointed plate), `aim` (place a leaf facing a direction),
  `spike`, `stick`, `segs` (stacked limb prisms).
  - Body: `hips` (root space, `TC.hipY`) -> `body` (YXZ: lean, chest twist) with `torso` (part 0, a
    lathed chest on a pinched waist, keel, ribs, belly ridges) and `plates` (three chest plates and
    two rings of curling mane plates round the neck and back, shorter on the right under the
    cannon); `pelvis` and `flaps` (their own joint, follow-through) on the hips; `sling` and three
    pod joints (`J.pods`) on the left hip.
  - Head: `head` joint on the body, scaled `TC.headS`: `head` (a wedge face, cheek and jaw flanges,
    a dark gill-slit mouth and sockets, plum frills), `hood` (a jagged shelf brow with an angry V,
    curling points), the `crest` joint (plum, raised or flattened by the `crest` spring), the `eyes`
    joint (slanted amber slits; scaled in y to squint and blink).
  - Arms: shoulders on the body, two-bone IK (`solveTwoBone`) to the grips; `hand` has three clawed
    fingers and a thumb; `J.handPod` on the left hand's `hold` shows a pod while loading. Elbow
    poles: `TC_POLE` (left: out, down and forward; right: out and back), and for the left one
    blended per pose, `TC_POLE_FWD` while aiming (the forearm crosses in front of the neck) and
    `TC_POLE_OUT` in a panic or while loading. Carrying, the left hand is on the foregrip `TC.fg`
    and the right on the trigger grip `TC.rg`; aiming, the left moves to `TC.ag` (nearer the
    shoulder, so the arm never crosses the face); loading, the left loads and the right holds the
    foregrip.
  - Legs, all in the root's space: `thigh` -> `knee` (shin) on two-bone IK from the hip socket to the
    heel (knees forward and out, `TC_KNEE`), the `ankle` (tarsus with a heel spur) from the heel to
    the ball of the foot, the `foot` (three knuckled talons and a spur) on the floor. `legIK(i, foot,
    heel, yawF, pitch)` poses one; call it after `J.hips.updateMatrix()`.
  - Cannon: `J.gun` on the body at `TC.gunAt` (YXZ; its pitch takes the spine's lean back out, so
    `el` is the world angle): `barrel` (stalk with grain, cord-wrapped grips, root lashings, the
    amber pressure bulb in a root cage), `bell` (three-lobed chanterelle bell, rolled lip, amber gills
    with ridges), `throat` (the dark bore, mirrored faces, closed deep inside: never closed
    cylinders across the bore), `housing` (breech, scale plates, shell bands as open lathed rings,
    hooked plates), `gunGlow`, the `breech` joint with the `flap` (side breech, hinge `TC.hinge`,
    port `TC.port`) and the chamber lights `load0-2`. One muzzle: `mouth(i)` and `bore()` are both
    `(0, 0, TC.muzzle)` in gun space through `localToWorld`.
- Animation (`drawPose`, all cosmetic, from the replicated action and local springs; `mw` holds the
  blended weights). Springs `spr` (`TC.springs`): `jig` bounce, `wob` sway, `tip` fore-aft, `rec`
  recoil slide, `gun` the cannon's bounce, `crest` (raised +), `flap` (the breech flap's angle, so it
  flicks open and bounces shut).
  - Gait: the phase runs with the distance covered (`TC.stride`), so a foot on the floor moves back
    at the body's speed and stays planted; a lifted swing, a bob, a sway onto each foot, the cannon
    bouncing on the shoulder (`footfall`). It leans into a brisk advance, crouches and lowers the
    cannon toward the player when retreating, and shuffles its feet round when turning on the spot.
    The head stays steady while the body bobs.
  - Idle (`fidget`): blinks, quick bird-like darts of the head while engaged (`saccT`), weight shifting
    from foot to foot, glances, a hitch of the cannon, an impatient foot tap, a crest twitch. The head
    turns toward where the body is about to face, so it leads every turn.
  - Plant: the front foot swings out with a lift and stamps (dust) into the firing triangle
    (`TC.braceL` / `braceR`); unplant hefts it back.
  - Fire: a dip before each shot, the cheek tucked to the breech, the crest flattened and the eyes
    squinting; the cannon rises to the real launch angle (`elevTarget` -> `ThumpcapKit.launchAngle`,
    the same arc as the brain's `ballistic`, without allocating). Each shot (`muzzle`): one flash and
    plume, recoil into the shoulder, bent knees, the crest flung; the heavy and point-blank shots also
    stagger it back a step. After the salvo it gloats (`gloatT`: head toss, crest up, cannon pumped).
  - Reload (`load`), the punish window, from the action's clock (`loadTarget`, `heftTarget`,
    `loadStep`, `loadHand`): a heft off the shoulder, then the cannon swings down faster and faster
    and comes to rest across the front with its bell on the floor ahead and to the right
    (`TC.loadAt`, `loadYaw`; the pitch is worked out so the bell rests on the floor), which brings
    the breech to the left hip with its port facing forward. Between carrying and loading the breech
    follows its own cubic curve (`TC.arcA` / `arcB`: forward off the right shoulder, across in front
    of the chest) and the cannon hangs from it, so it never sweeps through the body. The flap is
    flicked open, and for each pod the left hand (the sling is on its hip) curves down the outside
    of the hip to the sling, grabs (the pod shows in the hand from 0.22 of the step and its sling pod
    regrows after), comes up in front of the port and slams it in (home at `TC_DROP` 0.72, when the
    host counts the round), the body leaning to reach and jolting on the slam; the right hand holds
    the foregrip. The back of the left hand slaps the flap shut and rides the housing back up as the
    cannon is heaved past the carry angle and settles. The loading hand follows its path exactly (no
    lag), so every grab and slam lands on its beat. Timings are `loadDown`, `loadShell`, `loadUp`
    (2.26 s for three). The poses were checked frame by frame for arms or cannon inside the torso,
    pelvis or head (carry, walk, aim, reload, hasty reload and the levelled panic shot): keep it so
    when changing grips, poles, `loadAt` or the arc.
  - Panic: startled (crest up, eyes wide, a hop back), then the swing and the levelled shot.
  - Hits (`kick`): a flinch away from the blow, the head jerked aside, the crest flattened, a blink.
    Shell plates throw dark chips, the cannon pale fibres, pods amber spores, flesh pale spores.
  - Posed every frame within 20 m, 30 Hz to 38 m, 15 Hz beyond, and always while firing or panicking
    (`mustPose`), because shells leave from the posed muzzle.
- Death: a sharp recoil, the knees buckle, it folds over sideways (toward the cannon's side most of
  the time) and the cannon (re-parented to the root with `attach`) tips off its shoulder and drags it
  down, landing beside it (`TC.rest`, `TC.restRot`) with a thud; a spore exhale from the mouth, one
  pod shaken out of the sling, the eyes close and fade, it sinks. No explosion. Dying enemies only get
  `updateDying`, so it runs the springs itself.
- Co-op: the host runs the brain and shells. Actions (`plant`, `unplant`, `load`, `fire` with its
  pattern and aim points, `panic`) are `a` events; `loaded` is in `packState`, braced is snapshot flag
  bit 64; shells are `f` / `x`, markers `z`, death `d`, hits `h` and `k`. Puppets work out the chamber
  lights (`chambers`), the pod in hand, the sling, the flap (`settle`) and every pose from the action,
  so a guest that joins mid-reload sees it right and never runs a reload of its own.
- Dev view: `debugText` shows intent, braced or on the move, target and distance, thought, HP, rounds,
  pattern and pattern history, aim note, the planned impact points, sight, shared-vision note and
  panic cooldown. `devDraw` puts a marker on each planned impact point. `DevView` calls any enemy's
  `devDraw(d, DevView, now)` each frame; meshes it adds go in `d.extra`, which `DevView.drop` removes.

## Carapace Maul (hammer)

`js/weapons/hammer.js`, a living beetle-shell hammer. Tunables are in the def: `guard`, `swipe`,
`slam`, `air`, `stats` and `modeDamage`.

- Damage reduction: `def.damageTaken(w)` returns 0.7 while the hammer is out and not in `'draw'`.
  It is applied in `Players.applyLocal`, the one place local HP changes for singleplayer, the host
  and guests (the `hurt` message ends there too), after `damageScale` and once per hit. It uses the
  weapon this client really holds right now. `Vitals.hurt(n, from, reduced)` then flashes
  steel-blue, `def.guarded` makes the hammer brace, and Arsenal shows a shield icon when
  `damageTaken < 1`.
- Swipe (LMB): `fireOpts` alternates `mode` `swipeL` (forehand, sweeping left, face leading) and
  `swipeR` (backhand, mandibles leading), resetting after `swipe.combo` idle seconds. `onTrace`
  replaces the single crosshair trace with `swipeHits`: every live enemy in `Enemies.list` within
  `range` and the arc, nearest first, at most `maxTargets`, each once. The enemy under the
  crosshair keeps the crosshair hit (so heads still crit); others get `losHit` rays at torso, head
  and legs. `rayTo` uses `Arsenal.ray` on `Game.room.group` and skips other enemies but stops at
  walls. Hits cause a short hit stop (`w.timeScale`) and `Enemies.shake`.
- Slam (RMB, buffered 0.3 s): its own weapon states `'slam'` and `'slamAir'`, not `fire()`. It
  starts a cooldown at once, so switching weapons mid-slam still spends it. On impact
  `impactPoint` takes `reach` ahead (less before a wall) and runs `GroundFX.sample` down to the
  surface. `slamHits` finds enemies within the radius with line of sight from 0.5 m above the
  impact. The holder's copy sends one shot through `w.onShot`. The shot has `mode` `slam` or
  `slamAir`, `origin` = impact, `aim` and `power` (air bonus 0..1).
- Air slam: RMB while airborne. A short hang, then the local player is driven down at
  `air.speed` (it writes `Player.vel`, local copy only). It lands on touchdown with
  `power = (peak - floor - minDrop) / (fullDrop - minDrop)`.
- Per-enemy numbers are only worked out on the host: `Enemies.applyHit` calls
  `def.shapeHit(shot, e, hit)` (via `Enemies.shapeHit`) for `scale` (damage multiplier, the slam
  falloff and air bonus), `push` (launch velocity) and `stun`. It then calls `e.launch(push, stun)`.
- Launching (any enemy): `Enemy.launch(vel, stun)` sets an `air` + `lock` action named
  `'launched'`, so minds leave it alone like a leap. On landing `Enemy.update` calls
  `afterLaunch(a)`; Shellcap turns it into its normal `'stagger'` action. Puppets get the action
  through the usual `a` events and predict airborne positions along a falling arc in
  `puppetUpdate`. Shellcap has a `'launched'` pose (arched, then tucked and flailing).
- Floor colour: `GroundFX.sample` raycasts straight down on `Game.room.group` with its own
  raycaster (BATCH_LAYER off, so batched enemy meshes are skipped), ignores meshes under
  `Enemies.group` or with `userData.enemy`, and takes the first upward-facing surface's
  `material.color`. That is the floor deco, a raised platform, stairs, a mound or a crate top.
  Rays hit the original boxes (`RoomBuilder.merge`), so the colour is the material's. A box top also gives a footprint
  so the crack decal is clamped to fit on it.
- `GroundFX` is pooled and parented to `scene`. Chunks are one `InstancedMesh` (96 slots,
  per-instance colour), dust is one `Points` with a small shader, rings and decals are pooled.
  The debris, dust and crack take the floor colour; the shockwave, the radius flash, the edge ring
  at the radius (lit when the wave arrives), the sparks (`Enemies.fx`) and the crack glow use
  `o.glow` (the hammer's `slamColor`, purple). Rings and the flash use normal blending so the
  purple holds on any floor colour; the crack glow is additive.
  The ring walks out per angle over `room.colliders` at spawn time, recording floor height and
  stopping at anything taller than a step, so it hugs steps and stops at walls and room edges.
  Counts follow `DETAIL.particles` / `DETAIL.skip()` and ring segments follow `DETAIL.seg`.
  `GroundFX.update` runs in the game loop and `GroundFX.clear` runs in `Game.unloadRoom`.
- Co-op:
  - `def.replayAtSwing` makes `Weapon.fire` call `opts.onSwing` (Arsenal -> `Coop.localSwing`) so
    the fire event goes out when the swing starts. The released shot is marked `early` and
    `Coop.localShot` skips it.
  - The slam's fire event is sent at impact; `ev[6]` (`lastCharge`) carries `power`.
  - `Avatar.fire` hands the event to `def.replay(w, o)`. Swipes replay as `w.fire(o)`. Slam states
    arrive through `wstate`; a ground slam lands on its own timing, an air slam lands on the event.
    Every client spawns its own `GroundFX` and shake from its copy (cosmetic differences are fine).
  - Guests send `sh` with the new fields `a` (aim) and `k` (power) for weapons with
    `def.validate`. On the host, `Coop.remoteShot` uses `def.originReach` (the slam origin is the
    impact point), `def.maxHits(mode)` and `def.validate(shot, hits, by)`.
  - The hammer's `validate` checks:
    - Swipe: the aim within ~43 degrees of the host's view of the guest, no faster than about half
      the swing time, and each enemy within range + 1 m and inside the arc + 15 degrees.
    - Slam: the cooldown (x0.85), the impact within reach + 1.5 m (+1.5 m for air), and line of
      sight from the impact on the host.
    - Air slam: `power` capped from `by.peakY` (highest position the host saw in the last 2.5 s,
      kept in `Coop.apply`).
  - `CONFIG.netVersion` was 11 for the hammer, 12 for the Capling, 13 for the spear's grapnel throw,
    14 for the Chanterelle revolvers' throw check (`def.validate`, so their `sh` carries `a` / `k`),
    15 for the Hoardmane (events `n`, `f`, `x`, `z`, the `slow` message, new intents); it is 16
    for ping measurement (`ping` / `pong` fields for the party screen); it was 17 for loading
    screens (state bit 1024); it is 18 since the lobby ready-up (`ready` in the roster, the `ready`
    message, `closed` why `kicked`, the roster colour `c`); it was 19 for the Thumpcap (new intents,
    shell kinds and actions); it is 20 since the Spitecap replaced its model (new part ids, so guest
    hits from an older build would land on the wrong parts); it was 21 for the Hoard King (new intents `sleep`, `throne`,
    `charge`, new actions and kinds); it was 22 for its rework (club actions, `hk-wreck`, `intro`, `tsunami`, `hk-fire`); it was 23 when
    the King got four phases (phase numbers in `packState` changed); it was 24 when the King became the
    final boss (the Boss room builds the Midden and Event rooms no longer roll for it, so room streams differ);
    it was 25 for the Falling's red X warning (hazard kind `hk-fall`); it was 26 for the wrench and sword
    (messages `tp`, `tl`, `tf`); it was 27 when turrets started aiming (`tl` rows carry aim yaw and pitch); it was 28 for the
    threat score (run items `inv`, difficulty `vote` and `start.diff`, the run clock `clk`, guests'
    damage clamp); it was 29 for the inventory grid (`inv` carries layouts `g`, the board's `pk`); it was 30 for Spores
    (`sw`, `cv`, `bo`, `buy`, `pk` carries `c` on a turned-down card); it is 31 since the shop (`shop`, `buy` kinds
    `shop` and `heal`); it was 32 for levels (`xp`); it was 33 for the Unique room (map layer types,
    `buy` kind `unique`); it is 34 since room twists (`tw` in `room`, `tws`, state bits 2048 and 4096, index 9 of
    enemy rows, event `g`); it was 35 for the twin swords and the turret kinds (sword mode `wave`, event `b`, `tp` carries `k`, `tl` rows two more fields and the marks `m`, `tf` carries `e`, message `th`); it was 36 for
    the magic weapons (message `rg`, events `l` and `r`, wand and staff in `sh`); it was 37 for the symbol hands and the
    doll (events `y`, `i`, `c`, enemy type `ragdoll`); it was 38 since weapons are found (message `arm`, `buy` kind
    `weapon`, map layer 6 is elite); it was 39 for the rifle's stake (event `j`, sniper
    mode `stake`; state bit 16, the old scope, is free); it was 40 when the start room became the hideout (its size and way out); it is 41 since the treasure room (`buy` kind
    `treasure`, message `plant`).
- Model: the head is a `head` group (squash) holding `fleshG` (core and veins, bulges), five
  pairs of shell plates hinged on the dorsal ridge (`rotation.z` opens them like wing cases,
  `rotation.x` lifts them), belly scutes, the striking face (-z), crown and mandibles
  (+z end). Grips `lower` and `upper` are on the handle, far below the head.
  The poses set `body.position` / `body.quaternion` absolutely from `swingPose` / `slamPose`
  (basis built from the handle and face directions, in the weapon root's space) and blend from the
  pose captured when the swing started (`d.fromP` / `d.fromQ`). At rest it is held like a normal
  hammer (`REST_UP` / `REST_FACE`: handle up, face ahead). The swipe is a long sweep of the area:
  `handPose` slides both hands to the end of the handle (grips `endLow` / `endHigh`, weight kept
  in `d.handK` so a combo does not snap them back), the arms stretch out to full `reach`, and the
  head travels a wide arc that crosses the middle of the view at `hitDelay`, kept level on
  screen a little below the crosshair (`SWIPE_Y`; `levelE` raises it at the sides, where it is closer). It kicks
  `swayX` / `recoilR` so the view turns with it.

## Pixel weapons

The look of every weapon, the wrench's turrets, the doll's puppet and all their effects. The user wants: chunky simple
3D shapes with big visible pixels, washed-out colours like Risk of Rain, few colours, each weapon its own but not over
the top. No drawn pictures on models, outlines, charms, stitching, rivets or fancy brass.

- `PixelSkin` (header of the file) builds a weapon from `prism` (`diamond`: a two-edged blade), `blade`, `box`, `bar` (a
  thin bent bar) and `plate` (a bent plate), gives every flat face its own patch of square pixels (`texel` metres, the
  same all over a weapon: 6 mm shotgun, 4.2 swords, 3.2 pistols, 20 turrets) and colours them on a canvas picture, one
  per weapon. No image files.
- Colours: `mats` in the weapon's `build`, each a `ramp` of five steps dark to light plus a `pat`tern. Every pixel is a
  step of a ramp: face direction, pattern, edges and the shade where parts meet only move it up or down. At most four
  mats: 2-3 dusty materials and one accent that no other weapon uses: shotgun moss green, pistols teal, swords dull red,
  carbine ochre, sniper periwinkle, spear coral, hammer dusty pink, wrench orange, wand pale ice blue, staff plum,
  symbols blue, doll bile green. A weapon's shots, sparks and `color` use its accent, muted.
- One signature detail each (the puffball, the frilled mouths, the mirrored sabres, the pitted morel, the siege rifle's stake,
  the spear's flint wings, the wand's fork, the golem's deer skull).
  Put it in the shape first, `draw(c)` second.
- Detail levels (`PixelSkin.LEVELS`, applied inside `prism` and `bar`, so a weapon's `build` is the same for all): lower ones drop
  small bends (`thin`), draw thin eight-sided parts square and give bars fewer sides. High is the full shape: a change to the
  levels must leave it as it is. `round: true` keeps a part whole on every level: use it for parts that have to fit each other
  (barrel and rings, muzzle and bore, a lid and its bowl) or turn, or gaps show on Medium and Low.
- Triangles, High / Medium / Low: weapons 0.2-1.3k / 0.1-1.1k / 0.1-1.0k, golem 9.0k / 6.2k / 4.0k (the needles add more). 2-4 draw
  calls. `PixelTiles.weld` shares the golem's equal points (65% fewer to work out) without changing a pixel. Teammates' guns on
  the High preset are the Medium ones (`DETAIL.remoteGuns`).
- Options: `ghost` for a part that slides over others, so it leaves no shade behind; `bare` for one that takes none.
  Never give a `prism` a direction along x: use `box` or `bar`. A hollow shape needs an inside (sections that turn
  back, with a fixed `axis`), or it looks see-through (the shotgun's bowl did).
- `PixelTiles`: for shapes that are not flat patches. One small picture with a tile per colour step, laid on hard faces
  by `cover`. The puppet's ramps and what is made of what: `RagKit.RAMPS`, `RagKit.STUFF`.
- Glow colours must be dark (about half as bright as they should look): the lights add a lot.
- No anisotropy on the pictures: graphics cards blur the pixels with it.
- `finish(model)` comes last. The meshes have `uv` and `color`; `compact` and `MeshBatch` (`colors`, `uvs`) keep both
  when the builder is `painted`. Without it nothing merges and the model costs a draw call per piece.
- Remaking a weapon must not move its grips, moving parts or muzzle: the poses rely on them.
- Effect pictures (`media/weapons/fx/`) are pixel art, 12-128 px wide in the same dusty ramps with hard edges;
  `TwistKit.tex` shows files under `weapons/` without smoothing. The slam's flash and crack go through
  `GroundFX.pixels`, shot trails are 6 x 20 px.
- The hands are still plain and smooth (the user asked for round fingers).
- `WeaponModels`: finished models by weapon, detail level and lighting, kept for the session. Every `Weapon` is a copy
  with its own parts and materials and the same geometry. In co-op the loading screen makes teammates' ones too.
- A def's `warm(w)` makes what a throw needs (pistols' roots, spear's trail) for the loading compile.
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

- `MeleeKit.def({...})` builds a one-handed melee def: `fireOpts` alternates `swingL` / `swingR`,
  `onTrace` keeps the crosshair hit or takes the nearest enemy within reach and `assist` degrees
  (the hammer's `losHit`), `pose` lays `arcs` (`rest`, `wind`, `end`: rotation YXZ and position of
  `parts.model`) over the rest pose, the left hand is hidden. A def adds `initExtra` / `poseExtra`.
  Parts must include `muzzle` (`makeShot` needs it) and `tip` (trail). Default co-op path (the wrench): no
  `validate`, one hit per shot, damage clamped to `stats.damage`.
- Sword (id `sword`, shown as Twin Swords; numbers in its def): two sabres, mirrored so that each hand's cut leads with its edge (at rest they are rolled over, edges away from the player), with their own poses
  (`bladePose`: each blade's current move in `d.moves`; the left one mirrors the right one; a hand's cuts
  alternate between the two in `cuts`). LMB slashes in turn while held, `swingL` = the right hand, `swingR` =
  the left, everyone in `swing.arc` (`hammer.swipeHits` with the swords' numbers). Each slash draws a
  `streak` (one mesh per hand under `parts.model`), leans the view and throws blood (`gash`); on a hit the
  blade sticks for `swing.hitStop` s (looks only, the next slash is not delayed). Every hit, the X's too,
  adds a bleed stack (`struck` -> `Enemies.bleed`). `moveSpeed` (`def.move`) while they are out.
  RMB fires mode `wave`, the X: `startWave` / `stepWave` fly it from the eye to the nearest wall (found
  once, at the start), each enemy once, reported with `reportHits`, drawn as `slash.png` twice. Its
  cooldown runs on the wall clock, so also with another weapon out; switching weapons ends an X in flight.
  Host checks in `validate`: slashes by timing, reach and arc (`hammer.keepArc`), the X as one launch
  message (no hits) and then hits on its path.
- Wrench swings mark the enemy (`def.struck(shot, e)`, called by `Enemies.applyHit` on the host for every
  weapon that has it): `Turrets.mark`, one per player for `CONFIG.turret.mark.time` s. That player's turrets
  aim at it first and deal `mark.damage` x to it; only its owner sees the mark (`drawMark`).
- Wrench RMB, local copy only: a tap calls `Turrets.place()` on release (`placeDist` m ahead, short of
  walls, on `Enemies.floorAt`); held `wheel.hold` s it opens the kind wheel (`#turretWheel`), where the mouse
  picks (`Turrets.wheelLook`, asked first by `Player.look`) and letting go takes the choice. A guest
  sends `tp` with the kind; the host checks distance and cooldowns.
- Kinds (`Turrets.KINDS`, sent by index; `CONFIG.turret.kinds`, `t.cfg`): `gun`, `slime` (slows through
  `Enemies.slow`) and `heal` (`tend`: a dose for its owner every `tick` s within `range`, only while
  `Twists.foes()`; gone when `total` is used up; one every `cooldown` s; message `th`, applied by the owner's
  own client). The limit of `max` counts all kinds together.
- The pictures are `media/weapons/fx/` (`slash`, `blood`, `mark`, `heal-ring`), through `TwistKit.pic('weapons/fx/...')`.
- `Turrets` (host or singleplayer runs them): rises for `warmup` s, then `seek`s the nearest enemy
  in `range`, inside the tilt limits (`pitch`) and with a clear line from the head. The head turns
  (`turn`) and the barrel tilts (`tilt`, `tiltG`) toward it; it fires only within `onTarget` rad,
  as a ray from the head along the barrel (`cast`: the first visible thing takes it, walls stop
  it), through `Enemies.applyHit` with shot `{ weapon: 'turret', by: turret record, owner }`
  (`Enemies.dealt` credits `owner`). Tracer, eye glow and muzzle flash are additive (fake bloom,
  warmed in `Turrets.warm`). Gone after `life` s or at 0 HP; `max` per player, the oldest goes.
  Meshes live in `Turrets.group` under `scene`, so shots pass. `#turretMeter` (css/hud.css), an SVG
  ring around the crosshair, shows the local player's slots (one arc each, filled by life left) and
  the placing cooldown (inner ring) while the wrench is held. Dev mode
  with the overlay: a stats label per turret, its range ring and barrel line (`devDraw`).
- Enemy targets: each turret has a player-like record (`Players.make`, `rec.turret`).
  `Enemies.update` sets `targets = Turrets.addTargets(Players.active())`, so every enemy type
  targets, chases and hits turrets with no per-type code. `Players.hurt` sends a turret's damage
  to `Turrets.hurt`; `Players.slow` skips turrets. Snapshots send a turret target as -1.
- Co-op: host broadcasts `tl` (room key, `[id, owner, x, y, z, yaw, hp %, age, aim yaw, aim pitch, kind, jar left %]`, marks `m`) on change and every
  `sync` s, and `tf` (id, hit point, slowed enemy) per shot. Guests only draw. `Loading.warmEffects` calls
  `Turrets.warm`; `Game.unloadRoom` calls `Turrets.clear`.

## Magic weapons (wand, staff, symbol hands and doll)

Built with `Magic.def({...})` (`js/magic.js`; what a def must add is listed at its top).  Pictures are flat PNGs in `media/weapons/fx/` (`spark`, `bolt`,
`root-spike`, `earth`, `vines`, `curse-ring`, `symbol-1..5` (the thrown characters), `symbol-ring`, `blast`
  and `flame` (blue fire), `rot`, `needle`, `bar-back` / `bar-fill` (a puppet's health bar); `tattoo` is the hands' ink), one instanced board each in `Magic.group`, which stays in the scene.

- `def.magic` -> `w.magic` and `w.noAmmo` (melee or magic): code about ammo, reloading or the ammo text asks
  `noAmmo`; `melee` still means a swing (giant reach, melee hit sound, roulette hits).
- Mana: `Magic.mana` is the local player's, shared by every magic weapon, `CONFIG.magic.regen` a second all the
  time, full on entering a room and on a roulette swap. `def.cost[mode]` is taken in `onFire`; `def.canFire(w)`
  (asked by `Weapon.update`) or `altCast` refuses and calls `Magic.refuse()` (red flash). `Magic.free()` = Endless.
  Damage and fire rate items work as on any weapon; costs do not change.
- Hooks in `Enemies.applyHit` (host): `def.struck(shot, e)` before the damage, `def.landed(shot, e, point)` after it.
- Sparks fly from the eye (so they go where the crosshair is) and are drawn from the wand's tip. They pick the
  enemy nearest the crosshair inside `cone`, or go for the exact spot the crosshair is on. Walls are colliders
  (`EnemyShots.hitRoom`), an enemy near the path gets one ray for the part. They live in `Magic.sparks`, so they
  keep flying after a weapon switch.
- Chain (`Magic.chain`, host): from `landed`, through `Twists.strike` (weapon `twist`), each enemy once.
- Root wave (staff, like Unearth in Path of Exile 2): a cone `wave.arc` degrees wide and `wave.length` m long.
  `Magic.fan` lays a path every 8 degrees or so; each (`Magic.path`) samples the floor from colliders every `STEP` m
  and stops at its own wall or drop. The front runs outward, `inWave` finds the path that reaches an enemy, `grow`
  puts up the roots and earth in arcs (looks only). `shot.aim` is overwritten with the flat direction. `Magic.root(e)` uses `CONFIG.magic.root.move[type]`; types not listed
  (Hoardmane, Hoard King) cannot be rooted.
- Curse ring: host-owned list `Magic.rings`, one per player, `Enemies.slow(e, 'curse', ...)` five times a second,
  `rg` { r: room key, l: [owner, x, y, z, seconds left] } on change and every second.
- Wand looks: a two-pronged fork (`FORK`). The marks on its prongs (`MARKS`, `mark`, `marks`) are the mana meter: one
  glowing mesh per pair in `parts.lit`, shown from the bottom up over dark ones drawn on the prongs, with a neon `halo` (one
  mesh per wand, its draw range is the number lit). Colours in `NEON`. The arcs between
  the prongs and the light at the ends are `TwistKit.pic` pictures inside the model (`arcs`).
- Golem looks (`RagKit.geo`): a walking hill, black as a shadow: a humped back full of grey fur, a deer's skull with
  antlers hung low in front of the chest, long heavy arms with claws, short legs. The bone and the small yellow eyes deep in
  the skull are its only light colours (no glowing lines on the body: the user had them removed). Fingers run on in line with
  the arm and curl back to the palm, which faces behind it.
  The body is one smooth skin, with no seams where parts meet (asked for): `torso` (hump, belly, hips, legs) and `armSkin`
  melt round shapes together (`field`: `egg`, `bar`, `melt`), `skinOf` turns that into a mesh and says which joints move each
  point (its lines must reach past the shape on every side, or it is cut off there and has a hole). Such a mesh has `userData.bones` / `inverses` and only `MeshBatch` can draw it: without its batch it stands there
  unposed, which is why the puppet keeps its batch while it dies. Other shapes: `lump` (rounded, with dents), `pelt` (the skin's own surface pushed out) with `fur` (pointed locks strewn over it, fewer at
  lower detail) and `limbs` (tapering curves: claws, antlers, teeth). All are `userData.soft`: `PixelTiles.cover` keeps
  their round normals. `SITES`: where the needles sit; move them with the shapes.
  The skull (`skull`) is clean bone, no cracks, with two real holes for eyes (`SOCKET`): the bone round them is cut away and closed up to
  the rim of `pits`, their dark insides. In each hole is only one small yellow dot, no rings (all asked for). `fur` keeps its locks
  out of the skull (`clear`), where they would show in the holes.
- Shadow (`Shade`, looks only): one draw call per copy, camera-facing quads whose shader draws ragged pixels; `wisp(...)` adds
  one, `due(n, dt)` says how many this frame, `update(dt, pools)` draws. `Magic.shade` is for every golem (`RagDoll.shadow`, `gasp`
  when it falls, `Puppets.pools` under its feet) and keeps the shader alive. Few wisps on purpose, and none on the doll in the hand
  or the player's hands, which are the normal ones (dark clawed hands were tried; the user had them removed).
- After a crush the hands build a new doll (`squash`: `roll`, `body`, `arms`, `head`, `wake`, `back`): its joints are scaled from
  almost nothing (`w.data.limb`). Looks only: the crush is over at `off`, and the build ends before a new golem can be made
  (`puppet.wait`). Keep it so.
- No weapon has an inspect animation (the user had them removed).
- Golem movement (`RagKit.pose`, looks only, every client works it out): a pose is 27 numbers (listed above `STAND`), the
  feet are places and the legs bend to reach them (`leg`). `step` moves a foot on the ground back as fast as the body goes
  on, so it stays planted: keep `cycle` and `stride` in `RagDoll.animate` together. `sink` and `lean` are springs: its
  weight on every step, and when it stops or sets off. Without a foe it strolls to its owner (`puppet.stroll` m/s), further off it runs.
- The golem never jumps or climbs (the user's decision): no leap, no hop to get unstuck, no jump pose. `RagDoll.navTo` sets
  `nav.onFoot`, so its paths are floor and stairs only (`NavGrid.rise`, `link`); it steps down off an edge only when the stairs are
  a long way round. Where the way ends short of the goal it stops (`e.short`) and waits below. An enemy it cannot get to is
  skipped until that one moves (`e.cant`), and it steps round its owner (`around`).
- An owner standing higher or lower than a step is not "close by" (`e.apart`): it goes to `beside(by)`, a cell at their height,
  near enough to count as with them (or it would go up and walk off again for ever).
- Golem blows: `BLOWS` (hook, upper, slam: three moments each, drawn back, on the enemy, carried through), thrown in the
  order of `COMBO`, from the start again after 2 s. The host puts the count `n` in the `smash` action; `this.blow` shows it
  and goes on after the action ends. All blows have the same damage, reach and timing: they only look different.
- Blink (`Magic.blinkTo`): 0.1 m steps with `Player.hits`, up steps of `CONFIG.step`, down `drop` at most, stops at
  edges; from the air it stays level. Its cooldown is wall clock. A teammate's copy draws the crackle at
  `w.data.was` (`Avatar` keeps where they stood).
- Host checks (`base.validate`, then the def's `check`): a cast is an `sh` with no hits: mana (`by.magicNet`, `slack`),
  rate (`Magic.pace`) and place. Hits must match a cast it has seen, in time, reach and direction. `originReach` is
  large because the caster has moved on by then.
- Damage items also raise burns, claps, the puppet and its infection (`Magic.boost(by, weapon)`, worked out on the host).
- Symbols (`symbols.js`, `CONFIG.magic.symbol`): flown by every client (`Magic.symbol`), a hit goes through `reportHits` ->
  `landed` -> `Magic.brand` (host): `e.brands`, per player, a new one refreshes all of theirs. `e.symbols` is what every
  client draws. A miss lands in `Magic.stuck` on each client's own copy; the host works out a guest's from the cast it saw.
  The clap (own state `clasp`, then a shot with no hits) runs `Magic.detonate` on the host: everything one clap does to an
  enemy is one `Twists.strike`, through the plate the last symbol stuck to. A symbol on a wall gives half damage (15) to
  who is near. With nothing out a clap is free.
- Tattoos: `def.onHands(w, hands, prev)` (called by `Weapon.setHands`) lays a second skin with `ink()` on the hands' shell
  meshes (`tattoo.png`, uv v 0 wrist to 1 fingertip); warmed in `Magic.warm`. The hands start bare: a throw adds
  `ink0.step` to that hand's `inked`, rest fades it, a clap burns it off. `big` draws the hands larger (`h.pop`).
- Infection (`Magic.infect`, host): one per enemy, the stronger stays; on death it jumps `infect.spread` m (`onDeath`), and
  a copy that jumped (`spread` false) does not jump again.
- Puppet: an `Enemy` with `friend` set (see "Room twists") in `Magic.group`, one per player, kept off threat scaling. Its
  owner is in `packState`. `Puppets.conjure / needle / burst` run on the host only (a guest's cast is an `sh` with no hits);
  `burst` is the crush: action `crush` for `squeeze` s, during which it is `immune`, then `pop`, which hurts who is close and sends
  `volley` needles for each one stuck in it
  (`Magic.needles`, flown by every client, hits on the host only) through the enemies within `fling.range`.
  `rec.lure` ([points, metres]) makes enemies near it prefer it (`HiveMind.lure`, in every mind's choice of target): keep it small,
  or they ignore a player who is shooting them;
  every client reads `Puppets.of(id)`. Removed when its owner is not in the room. `RagKit.mats()` is shared and never
  disposed, `mats(b)` (a builder) is a weapon's own set. It can be made in every room, also ones without enemies.
- Weapon roulette counts 10 casts (`roulette.casts`, or the def's `roulette`: 5 for the doll); Giant bullets widens sparks and waves (`giant.magic`).

## Ironcap Siege Rifle (sniper)

`js/weapons/sniper.js` (id `sniper`), a heavy anti-tank rifle. All its numbers are in the def. There is no scope or zoom
anywhere in the game any more (the user found it useless); `Arsenal.setFov` only follows the setting and the blink.

- Heavy on purpose: `moveSpeed`, a slow draw, a big kick, `shake`. Slow, strong shots with no spread at all; damage over
  time stays near the old sniper's (145 x 0.62 against 95 x 0.95), so change `damage` and `rate` together.
- The barrel slides back into its jacket on a shot. Four lit marks on the left of the receiver are the rounds left.
- Stake (the user's design): `ram.after` s after the last round the weapon goes into state `ram` by itself: the left hand pulls
  the stake off the gun's side and forces it down the barrel in three shoves (`ram.beats`), the barrel swells (`depth`, `knot`,
  `seams`), then `staked` until either mouse button fires it (mode `stake`, no ammo), then the normal reload, in which a new
  stake grows in the clips. No cooldown. Reloading before the last round skips it. `data.loaded` keeps it in the barrel through
  a weapon switch. With endless ammo `data.count` stands in for the magazine; the roulette twist waits for it (`def.busy`).
- What it does: `shapeHit` throws whoever it hits, `landed` makes them bleed (`stake.bleed`, about 84 over 6 s, a wound of
  its own through `key`, so other bleeds do not raise it), shoves everyone within `shove.radius` m aside and calls
  `Stakes.stick`. Enemies whose `launch` does nothing (Hoardmane, Hoard King, Spitecap) stay put. No pinning to walls (the
  user's decision).
- `Stakes` (same file): while one is in an enemy (`e.stakeT`) it takes `stake.extra` x damage from everyone and everything:
  `Enemies.harm(e, shot)` is asked wherever health goes (hits, blasts, `drain`). A second stake only restarts the time.
  Each client draws its own, held by the part it went into, or by the body once that part has broken off. It sits at a
  `slant` and glows, or it could not be seen from where it was fired. Warmed in `Loading.warmEffects`.
- Host check (`validate`): at least `stake.gap` s between two stakes.
- Its own sounds: `sniper-ram1`, `ram2`, `ram3` (one per shove, on `ram.beats`), `sniper-stake` (the shot, played by `fire`), `sniper-stuck`.

## Rootbound Spear (throw)

`js/weapons/spear.js`. Throw tunables are in `throwCfg`.

- Weapon defs are one object literal, and `Weapon` reads many of its keys (`offset`, `stats`,
  `hands`, ...). A helper method with the same name silently replaces the setting (a method
  called `offset` once moved the whole gun out of view). Check `grep "def\.<name>"` before
  adding a def member.
- Animation: the charge winds the spear up and back (`windup`, `addPose`). The throw is entered
  without a pose blend, so it whips forward from there (`THRUST`). The spear leaves the hand
  `release` seconds in (`d.armed`, `d.launched`; a remote copy whose state moves on first
  launches then). The empty hand follows through (`FOLLOW`, `LEFT_PULL`) and is back at rest by
  `throwTime`, when the regrow starts.
- Grapnel: `buildHook` puts hinged claws and thorns (`parts.tines`, swing in
  `userData.tine`) around the blade's base. In the hand they grow out over `hookGrow` when a
  charge starts, open wider with the charge and turn (`d.hookS`, `d.hookO`, `d.hookSpin`). The
  release whip snaps them fully open. The thrown copy (`flyingMesh` clones `body` and `hook`)
  leaves fully open, flares, and spins. Claws clamp on a hit (`f.hitT`).
- Hits: each step `hookHit` checks the path against every live enemy's body (a vertical segment,
  `radius + throwCfg.hook` wide from the moment of the throw). It then raycasts
  from the spear toward the body (`rayEnemy`: walls block, corpses are skipped). The aim point stays
  below the head, so a near miss is never a crit. A snag that comes before the plain trace's hit
  wins, and the spear turns into it. Guests still report one hit through `reportHits`, and the
  host's checks are unchanged.
- Trail: one mesh per weapon under the scene (`trail`). Three camera-facing strips (a band and
  two strands twisting around it), additive and faded through vertex colours. It is fed with
  samples from the grapnel's position (`f.hp`) while flying and fades out after a hit. `drop`
  clears it and `dispose` frees it.

## Chanterelle Eagles (pistols)

`js/weapons/pistols.js`, two chanterelle revolvers (16 rounds, 8 a gun, alternating at
`stats.rate` 5 in all; projectiles as before). Each shot has a heavy kick: the gun's
`kick` / `twist` springs drive a big muzzle flip, a shove back and a wrist twist, on top of the
rig's `stats.kick`. Throw numbers are in `throwT`.

- Model (see "Pixel weapons"): each gun `g` holds the frame, the eight-sided barrel with its frilled muzzle and
  teal strips (`port`, glowing with the rounds left), the trigger guard, `trigger`, `hammer` and the bone grip
  with its `sac`. The cylinder (`cyl`, 8 chambers at angle pi/2 + k * `STEP`) sits on a `crane` that
  `swing()` turns about an axis along the barrel, low on the inner side, so it swings out toward
  the middle of the view. `chambers` are marker groups for the spent husks. Blades (`buildBlade`): a long one
  under the barrel (its tip hooks up past the muzzle) and a spur on the trigger guard. They do not move.
- Fire: the hammer snaps; the cylinder turns one chamber after each of that gun's shots, from
  `share()`, so teammates' copies get it for free. No casing per shot (revolvers keep them).
- Reload (`tl()`): the twirl, vines, sac and wither are unchanged. The cylinder swings out after
  the twirl (`open`, the thumb straightens), spent husks fall from the fired chambers at
  `eject`, and it snaps shut at `rack`.
- Throw (`'throw'` state: `windup`, `flight`, `catch`). `launch` aims both guns at a point
  `reach` ahead (11 m; `wallAt` ignores enemies, so it stops `wall` short of walls only), each
  `gap[1]` beside it; each gun's own path is cut short of a wall too. `pathAt`: out for `out` s,
  nearly straight and at close to full speed (`keep` of it left at the end, so no hover), a slight
  `rise`; then it turns back at once (a short jolt) and is hauled to where the hand holds it now,
  steadily at first (`reel`) and faster at the end, into the catch. The copies spin flat (`spin`),
  so the barrel blade sweeps.
- Hits: each step `bladeSweep` checks the path against every live enemy's body (a vertical
  segment) with `enemy radius + hitRadius` (0.3, the blade sweep at flight size), then a ray toward
  the body (`rayEnemy`: walls block, corpses are skipped); the plain trace still catches walls and
  direct hits, whichever comes first. Each gun hits at most every `hitCd` s, for `damage`, through
  `w.reportHits(..., { mode: 'boomerang' })`.
- Roots (`throwT.roots`, `rootMesh`, `updateRoots`): the guns fly out free. `shoot` s before a gun
  reaches the far point, `perGun` roots (2 at low detail) lash out of the player (`rootBase`: the
  palm, the wrist, the sleeve, the body below the eye; hand sockets go through `w.worldPos`),
  bowing and whipping (capped at `maxBend` m), catch the gun as it arrives (the vein flares, a
  yank through the rig, a burst at the gun, the hands clench) and writhe as they haul it back,
  pulling into the hand over the last `retract` s. One world mesh per weapon: a camera-facing
  tapered, knotted ribbon per root with a bark texture and a teal vein (unlit, opaque), one draw
  call; points per root `DETAIL.seg(w.lod || DETAIL.guns, roots.seg, 6)`. With the fungi a throw
  adds about 2.9k triangles at High while the roots are out. Per-throw shapes are
  random (`rootSeeds`, `sproutSeeds`, cosmetic). Fungi (`throwT.fungi`): orange cordyceps clubs and small
  chanterelle caps sprout along each root a moment after it passes (`placeFungi`), standing out
  of the bark and leaning toward the tip, sized up with the root's length so they read far off.
  Two `InstancedMesh`es per weapon (`cordycepsGeo`, `capGeo`, vertex-painted by `paintMerge`, a
  lit material), counts per root by detail level. Cosmetic only. `cancel` hides them (weapon switch,
  `Arsenal.reset` for going down and new rooms, a teammate's gun being put away); `dispose` frees
  them.
- Co-op: teammates' copies run the same throw from the `'throw'` state (their own trace and view
  of the thrower's aim), roots included. The host's `validate` passes normal shots and keeps a
  thrown hit only if the enemy is within `reach + radius + hitRadius + netSlack` of the thrower's
  eye, at most `maxHits` per throw window (`by.eagleNet`); damage is clamped to `throwT.damage`
  as before.

## Loading screen and intro

- `Game.enterRoom(node, after)` unloads the old room, sets state `'loading'`, asks for pointer lock
  at once (still inside the click's gesture) and calls `Loading.start`. `Loading.update` (from
  `Game.loop`, one step a frame so the bar moves) paints the screen, runs `Game.buildRoom` and
  `after`, waits for the host's enemy list on guests (`Enemies.synced`, up to `syncWait`), merges
  enemy batches, `renderer.compile`s the room with `warmEffects` samples (below) and then each gun
  that is not held (batched first with `syncBatch`, added to the camera for one compile), and lets
  `Game.loop` draw `warmFrames` frames behind it. Then
  `Game.roomReady` does what the end of `enterRoom` used to (playing, or entering + lock).
- The bar shows the real progress. There is no minimum time and it never waits for its picture
  (that appears when it has downloaded), so a quick load lifts at once. The picture fills the
  screen (`cover`: scaled to fill, edges cropped on a different aspect ratio, never distorted).
  The blurred copy behind it (`#loadBack`) only shows while the picture fades in.
- `'loading'` is not in `Game.liveStates`, so nothing in the room runs while it is up. Pointer
  lock events during loading do not change the state. `Game.unloadRoom` calls `Loading.cancel`.
- Co-op: `Players.local.loading` goes out as state bit 1024 (`p.loading`, `p.loadT`). The host
  skips `Enemies.update` while a guest in its room is loading (`Loading.holds()`), at most
  `CONFIG.loading.holdMax` s per load.
- Pictures are a shuffled deck (`Math.random`, cosmetic); the next one is preloaded. Titles come
  from the file names (to add one, put it in `media/loading/` and its name in `Loading.STORY`).
- Intro: `#intro` is a title card in the page (the name, animated in by CSS in `css/menu.css`; `media/intro.gif` is no longer used), so it shows while the scripts download; an inline
  script after it leaves it out with `?intro=0`, invite links (`?lobby=`) and `navigator.webdriver`.
  It stays until a click, touch or key (not Esc or browser shortcuts), at least `settle` s after
  `Game.init` (so the main menu's own fade-in is over), then fades straight into the menu.
- Fullscreen: on unless the player picks Windowed (`Settings.values.windowed`, changed only by that
  select). Browsers allow fullscreen, pointer lock and sound only from a click or key press on the
  page itself, so the first one (normally on the title card) goes fullscreen and unlocks `Sfx`.
  `Game.requestLock` (entering a room, Resume) restores it with `Settings.restoreFullscreen`, always
  after the lock request, because fullscreen uses up the click. Touch uses `Mobile.fullscreen`.
  Esc pauses and stays in fullscreen; holding it leaves (a browser rule). That needs the Esc key
  locked: `navigator.keyboard.lock` on `fullscreenchange` (Chrome, Edge) and the `keyboardLock` option
  of `requestFullscreen` (Firefox, Safari). Known cost, chosen on purpose: while Esc is locked Chrome
  repeats its exit message whenever the mouse is captured or released. Esc and the `pause` key (P)
  both go through `Game.pause`; P also resumes.

## Menus, settings and audio

- All screens are `.screen` elements in `Proj.html`, shown one at a time by `Game.setState`
  (`hidden`). Every element id the game logic uses is unchanged by the redesign. The only inline
  script in `<head>` reads `sporebound.settings` and sets `--ui-scale` and `html.reduce-motion`
  before the first paint. The page is always dark: `class="dark"` is on `<html>` and
  `Settings.apply` keeps it there (there is no Dark mode switch any more; the light palette in
  `:root` is unused).
- Browser icon: the user's own drawing (SB letters in a Hoardmane's trash basket) in `media/icon/`:
  `icon-32`, `icon-48`, `icon-192`, `icon-512` (transparent outside the outline) and
  `apple-touch-icon` (180, on the light `--bg`, since iOS fills transparency with black). Linked from
  both `Proj.html` and `index.html`.
- Palette: CSS variables in `css/base.css`, `:root` (light: pale cream and grey, accents darkened)
  and `html.dark` (soft blue-grey, pastel mint `--accent`, lavender `--lav`, cream `--cream`,
  coral `--coral` for danger). Primary buttons fill with `--accent-fill` (a pale mint in light
  mode, so fills stay pastel while `--accent` text stays readable). Glows are low-alpha. HUD colours are `--hud-*`, damage-number and hit-marker colours `--dmg-*`
  (`css/hud.css`); `DamageNumbers.colors` holds `var(...)` strings, so JS-built HUD pieces follow
  the variables. `MapView.themes` mirrors the palette for the canvas.
- Glass menus (`css/glass.css`, loaded last, on every screen; the party board and loading screen
  are styled there too): a screen with the class `glass` re-sets the palette variables inside it,
  blurs the game once (the screen's backdrop; none at `html.q-low` or with reduced transparency)
  and holds translucent panels with hairline borders. Screens with nothing behind them (main menu,
  multiplayer, host, join, profile, quit; class `home`) and Settings outside a run sit on a still
  backdrop instead (`--g-home`: near black with two soft glows, one in the tier colour). The lobby
  stays see-through over its 3D stage; the map has no blur (its canvas covers it). The rules in the
  older files (`base.css`, `menu.css`, `options.css`, `lobby.css`, `screens.css`) still give layout;
  `glass.css` overrides their looks. Accent: `--tier` (the run clock's
  tier colour, `Threat.paintTier`; tier 0's #8fc6b4 outside a run), `--tier-ink` for text on it. Type:
  `--font-ui` (system font) for text and controls, `--font-num` (Barlow Condensed) for titles (italic,
  upper case, after a slanted tier-coloured bar like the clock's) and numbers. Buttons are rounded,
  sentence case and centred; `primary` is the tier fill, `primary danger` a coral fill. Key hints use
  `<kbd>`.
- Fonts: Grenze (halfway between a plain serif and blackletter gothic) from Google Fonts (preconnect, `display=swap`) for the logo, boss names and
  HUD numbers (`--font-head`, `--hud-font`); menu titles and numbers are Barlow Condensed
  (`--font-num`), menu text and buttons the system font (`--font-ui`, `--font-body`). Every
  stack falls back to system fonts, so offline it still works. Google Fonts URLs cannot be pinned
  to a version.
- UI scale: `html { font-size: calc(16px * var(--ui-scale)) }` and all menu and HUD text and panel
  sizes are in `rem`. HUD positions stay in px. The 3D canvas is not affected.
- Buttons (in `glass.css`): rounded, sentence case, no hover sweep (`::before` is hidden), a slight
  press on `:active`, `:focus-visible` has a tier outline. Variants: `.primary`, `.danger`, `.ghost`, `.mini`,
  `.key`. A button's `data-sfx` picks its click sound (`none` when the screen change plays one).
- Transitions: `.screen` has a 0.2 s CSS entrance animation each time it is shown. Nothing waits
  for it. `html.reduce-motion` turns off every animation inside `.screen` and the hover sweep.
- There is no animated background, fog, film grain or scanlines: they were tried and removed. The
  `--g-home` backdrop is still.
- Main menu: a column on the left (`.menuCol`) on the `--g-home` backdrop with the logo (Grenze,
  "Bound" in the tier colour), the button stack (left-aligned) with the difficulty segmented
  control, and the player line. Over 1600 x 860 it is zoomed 1.2.
- Death and run complete are one centred `.endBox` glass panel each (title, line, stats, seed,
  button) over the blurred room; death has a red-tinted dim, a coral title and button, and appears
  with no animation.
- Cursors: SVG data URIs in `--cur`, `--cur-hand`, `--cur-grab`, `--cur-grabbing`. The map
  canvas sets `style.cursor = 'var(--cur-grab)'` etc. from JS.
- Pause (and options opened from it, `html.in-run`): dim plus `backdrop-filter: blur`, skipped at
  Graphics quality Low (`html.q-low`, set by `Settings.apply`) because co-op keeps drawing.
- Settings pages (`data-tab`): `video` (render scale, FOV, quality, resolution, window mode), `gameplay` (sensitivity, hit markers, damage numbers), `controls` (key binds),
  `interface` (UI scale, reduced motion, crosshair), `audio` (volumes), `developer` (label "Dev":
  dev mode, god mode, seed, FPS counter). Under 760 px wide the sidebar becomes a row of tabs.
  "Reset all settings" (header, two-step confirm) restores `Settings.defaults` and the key binds.
- `Settings.values` added for the redesign: `uiScale` (0.8-1.3), `reducedMotion` (null = follow
  `prefers-reduced-motion`, else true/false), `crossStyle` (`dot`, `cross`, `gap`, `circle`),
  `crossSize` (x the base size in `CONFIG.crosshair`), `crossColor`, `crossOpacity`,
  `crossOutline`, `expColor` (the EXP bar), `volMaster`, `volUi`, `volSfx`, `volMusic`. Only known keys are read back.
  Storage keys are `sporebound.settings` and `sporebound.keys`; keys from before the rename are
  not read (settings and binds reset once).
- Sliders and checkboxes are tables in `Settings` (`ranges`: id, value, format; `toggles`). A new
  slider needs its `<input>` and an `<output id="<id>Out">`, plus a row in `ranges`.
- Audio (`js/sfx.js`): every sound is an mp3 in `media/audio`, listed in `Sfx.files` (a name -> one path, or several
  takes; one is picked at random). Never make sounds in code: the user had all of those replaced. The user picked each
  one from free packs and open-source games; a file that comes from somewhere new needs its line in the credits.
  - `Sfx.play(name)` plays the menu file `menu-<name>`: `hover`, `click`, `back`, `open`, `close`, `error`, `join`,
    `leave`, `start`, `complete`, `death`. Interface volume.
  - `Sfx.clip(name, pos, { gain, rate, reach, delay, endAt, gap })` plays a gameplay sound (effects volume x
    `CONFIG.sfx.clips`), placed in the room: quieter, duller and panned with distance (`CONFIG.sfx.world`); `pos` null =
    everywhere. It returns a handle for `Sfx.fade(handle, seconds)`. `Sfx.at(name, pos, reach)` is the short form for the
    blasts (`mortar`, `mortarHeavy`, `boom`, `boomHeavy`). Every client plays its own copy.
  - `Sfx.preload(names)` fetches and decodes (`Sfx.group(prefix)` lists names; an enemy's constructor preloads what it
    needs; menu sounds and blasts load with the context). A take that fails to load is skipped; a sound with none is silent.
  - `Sfx.music(name)` (idempotent, so call it every frame) fades a looping track in over `CONFIG.sfx.music.fadeIn` on the
    music bus (master x Music slider x `music.level`, straight to the speakers); `Sfx.stopMusic(fade)` fades it out.
    `Game.unloadRoom` and `Game.die` stop it.
  - The `AudioContext` is created on the first pointer or key gesture and never before; with no Web Audio everything is a
    no-op. Tunables in `CONFIG.sfx`.
- Changing a sound: the user's library and picker page are in `Downloads/sporebound-sound-library` (outside the repo:
  `Open sound picker.bat`, choices in `picks.json`). Its `tools/bake.mjs` cuts and levels the picks (each as loud as the old
  sound it replaced), `encode.py` makes the mp3s (needs `lameenc`; its info frame removes the 25 ms of silence mp3s start
  with, so shots are heard at once), `credits.mjs` writes the credits. Or just replace a file under the same name.
  The `cart-*`, `water-*` and `man-talk` sounds and `music-mushrooms` were added by hand, not through the picker: running `credits.mjs` again drops their
  lines from `CREDITS.md` and the Credits screen, so put them back.
- Hoardmane and Hoard King effects: `hm-*` and `hk-*`. `Hoardmane.snd(name, pos)` plays its def's set (`def.sfx`: 'hm', or
  'hk' for the King, falling back to 'hm') with a little pitch variation, `def.earshot` x the distances. The King's steps,
  grunts and growls are the Hoardmane's, 20% deeper (the user's choice). Sounds live in `beats` / `kingBeats` / `clubBeats`
  (cosmetic moments every client works out from the action), footfalls in `drawPose`, impacts in the `EnemyShots` /
  `Hazards` looks. Moving sounds (the rolling log, the trash tsunami) are 1 s pieces with soft ends, one every 0.6 s at the
  moving position.
- The Hoard King's audio: `music-hoardking` from the wake until it dies (`musicFx`, while
  `Game.present`), the `roar` recording at the intro and when the Ruin starts (`roarSound`), the
  `charge` horn on a bull rush, a bowl, sometimes a tsunami, wreck or barrage throw. The Falling's
  `hk-fall` X plays `hk-fallwarn` when it appears and `hk-whistle` 0.75 s before impact (not for the
  loading sample, id -1).
- Sounds come from: `Menus` (hover and click on any `.screen` control, pause opening, run start
  from the menu or lobby, death, run complete), `Lobby.say` / `Profile.say` (error messages),
  `Lobby.showLobby` (roster grew or shrank, someone readied or un-readied), `Lobby.leave`, `MapView` (node hover and pick).
- Credits screen (`#creditsScreen`, state `credits`, main menu): who made the sounds; the long list per file is
  `media/audio/CREDITS.md`. Both are written by the user's `tools/credits.mjs` (see Audio); several licences need them.
- Join rows: LAN tag, padlock, name, host name and
  player count from `list_lobbies`. There is no ping column: nothing measures the round trip to a
  host before joining without a protocol change.
- Run stats (`RunStats`): `Game.startRun` starts it, `Game.die` / `Game.finishRun` fill
  `#deadStats` / `#endStats` and the seed line. Kills are the local player's own: `Enemies.dealt`
  (local shots) and `Coop.hitReport` (a guest's kills reported back by the host).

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

- The Lobby screen (`#lobbyMenu`) is see-through. `LobbyStage` draws a small 3D stage on the game
  canvas behind it, with its own scene, camera and two lights, in its own `requestAnimationFrame`
  loop. `Menus.onState` calls `LobbyStage.show(state === 'lobby')`; leaving the screen stops the
  loop and disposes the avatars, so a run never pays for it.
- Four podiums in tiers, front first (`CONFIG.lobbyStage.podiums`: x, z, height). Podium 0 is
  always the local player on their own screen; the others fill the next podiums in roster (join)
  order. The back podium is tall so that player shows above the front one.
- Each player is a real `Avatar` (coop.js) driven by a stand-in record from `Players.make`
  (`weapon` = `LobbyStage.weaponOf`: `Weapons.order[c]`, so every player holds a different gun;
  lobby look only, the run is unchanged), in their party colour (`Coop.colorOf`, the same as in a run), with
  its 3D label removed. They stand three-quarters on (`turn`), sway, and hop when they ready up (not with reduced
  motion).
  The podium ring shows the player's colour when ready, grey when not.
- Name plates are HTML in `#lobbyPlayers`, projected from 3D each frame: host crown, name, You,
  Ready / Not ready, ping (`Net.links`, refreshed by `Lobby.tick`; the host shows Host) and, for
  the host, Kick on other players (two clicks). The front player's plate hangs under the podium.
- Ready: everyone, host included, has a Ready button (`Net.setReady`; guests send `ready`, the
  host owns the flags in the roster). Start (host only) is disabled until `Net.allReady()`, and
  `Net.start` and `Lobby.start` refuse otherwise. New and rejoining players start not ready.
- Kick: `Net.kick(id)` sends `closed` (`why: 'kicked'`), drops the guest from the roster at once
  and hangs up 0.4 s later; the guest lands on the main menu with "The host removed you from the
  lobby". Ignored after the start.
- The invite link is copied with "Copy invite link" (the link input is visually hidden). The
  localhost note from `fixLocalInvite` is only shown with the copy.
- Lights: the stage has its own lights, so lit materials compile a variant for it once; only one
  scene draws at a time (lobby or run), so nothing re-checks every frame.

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
  Test starts (test arena, boss) are picked from a list instead: see "DEV seed test arena".

## Event rooms and the Hoard King

- Event rooms (`js/rooms/event.js`) call `Events.pick(node)` in `build`: a registered event with
  `CONFIG.events[id]` `{ from, chance }` is rolled on the room stream (`Rng.w() < chance` from layer
  `from`). Picked: `b.event = id` and the event's `build` / `update` run instead of the old arena.
  `CONFIG.events` is empty now, so Event rooms are always the plain arena.
- Chapter bosses: the run's last room (`boss`, js/rooms/boss.js) builds the event named by
  `CONFIG.chapterBosses[0]` the same way (`b.event`, its `update` forwarded), falling back to the old
  boss arena if none is set. The Hoard King (`hoardKing`) is chapter 1's final boss; the run is one
  chapter for now. Killing it unlocks the door, which ends the run.
- Dev: pick the event (a def's `devName`, e.g. "Hoard King boss") in the dev start list beside the
  main menu's DEV button for a one-room run with it (`DevArena.startSeed`, `Events.devSeed`,
  `Events.fromSeed`); the host's `Net.start` sends it to guests.
- `Door.locked`: `open()` does nothing while set. The Midden keeps it locked while the King lives (and
  on a guest until it has the enemy list); `#tip` gets the class `sealed`.
- The Midden (`midden.js`, `CONFIG.hoardKing.room` / `pile` / `pillars` / `chains`): a 64 x 84 m fighting
  floor in a 31 m tall hall. `HKPile.shell` replaces `RoomKit.basicRoom`: chamfered corners (`chamfer`),
  podium and stands of junk tiers round the floor (decoration; colliders to the roof keep players on
  the floor). `room.bounds` stays the floor's half sizes.
  - Chains (`hangChains`, `updateChains`): `HKPile.chains(room, on, instant)` lowers or raises the
    bundles of junk on the ceiling chains; `room.hk.chainPts` is each bundle's bottom (world, every
    frame); `HKPile.shed(room, i)` shakes one (cosmetic).
  - Telegraphs: `HKPile.mark` kinds `strip`, `arc`, `ring`, `spot` (dark decal, dirty-gold edge,
    scratches and cracks drawn in over `dur`, bright only at the end; never red, `o.color` ignored).
    `HKPile.spotMesh(radius)` / `spotDraw(obj, k)` for the `hk-mark` hazard.
  - Roots: one per pod; `room.hk.podDead[i]` withers that root.
  - `HKPile.heap(b, o)` builds a trash heap from heightfields (`o.fields`, one per collapse stage,
    each no higher than the last) on a `cell` grid: heights are rounded to 0.4 m slabs and lowered
    until no neighbour is more than one slab apart (climbable anywhere), then each slab level is
    merged into box colliders (`cols[stage]`, only the current stage's are on). The surface is a
    faceted mesh between the cell centres (`V[stage]`), covered in junk from `HKPile.item` (bags,
    tyres, fridges, cars...), merged per mask of the stages it rests in. `heapStage` swaps the
    colliders at once and sinks the surface over 2.2 s (`morphStep`). Looks use `HKPile.prng` from
    one `Rng.w()` seed, so every client builds the same heap.
  - The King's heap (`build`): stages 6.4 / 3.6 / 1.3 m, a throne backrest (solid in stage 0 only),
    cars rammed into the flanks. `hk.rim(theta)` is its outline. `HKPile.collapse(room, stage)`.
  - `hall`: pilasters (solid) with caged lamps (`hk.lampMat`), girders, rafters, chains, pipes,
    corrugated sheets, rags, litter and puddles (one merged mesh), junk heaps against the walls
    (`heap` with `clip`), and 8 pillars (`hk.pillars`: a solid stump plus a shaft mesh and collider
    that `HKPile.tear(room, i)` removes). `HKPile.shaft()` is the shared shaft geometry (also the
    King's club and the rolling pillar; every piece in it is closed, since its faces are one-sided and
    an open end shows through the far wall), `HKPile.wreck()` the thrown car.
  - `HKPile.mood(room, phase)` fades the fog, background and lamps to `HKPile.MOODS[phase]` (the
    room has `b.fog`, a `THREE.Fog`). `HKPile.mark(room, o)` draws a floor telegraph (`strip`, `arc`,
    `ring`; `follow` / `turn` to track the King), removed after its `dur`.
  - Detail per graphics level (`HKPile.q()`: 1 / 0.7 / 0.45 for counts, `HKPile.sg(n)` for curve
    segments, both from `DETAIL.enemies`; looks only, never colliders or heights): heap junk,
    litter, stand and gallery junk, barbed wire loops, pen bars, cable segments, chain links
    (longer, fewer) and bundle items, pillar shaft details (cached per level, `shaftGeos`), junk
    item segments. Budget, measured (room only, the King adds 10k / 3.8k / 3.3k; in view from the
    floor in brackets): High about 142k (110-125k), Medium 111k (82-100k), Low 90k (69-81k), about
    95-130 draw calls. New decoration should keep those totals and scale with `q()` below High.
  - Never-seen triangles are dropped when merging (`junk(list, mat, hide)`): `HKPile.hidden`
    (entirely under the floor, or facing down at floor level; no camera goes below a downed
    player's 0.45 m), and heap junk buried more than 0.25 m under the surface of the lowest stage it
    is shown in (the drawn facets differ from `hAt` by up to about 0.2 m).
  - The hall's merged decoration and the heap junk are split into culling chunks (`chunks`: 32 m
    and 16 m cells, above / below 12 m; pieces over half a cell, like tiers, trusses and pipes, in
    one mesh of their own). The view is about 114 degrees wide on a 2:1 screen and the hall is
    open, so this mostly helps facing a side or corner.
  - About 660 colliders (about 430 on). `HKPile.update` runs on every client.
- The fight (`hoardking.js`, all numbers in `CONFIG.hoardKing`; header comment in the file):
  - Look: `HK.mats()` (tinted copies of the Hoardmane materials, gold eyes), `regalia()` (golden
    crown on the hump, a hit part; brows on joints, `browFx` knits them by `anger`). Its pile takes
    the same damage as its body (`hitPart` override, `tune.packMult` 1). `def.shotScale` makes all it
    throws bigger (`EnemyShots.make` scales the mesh and `p.scale` the hit radius).
  - Wake: the `intro` action (rise, chest pounding, roar) plays `BossCam` on every client in the
    room (bossbar.js: orbit and zoom, input and gun pass off, `html.cinematic` hides the HUD, any key
    skips); the title card comes with the roar. Unhurtable for `wakeTime`.
  - Phase 1, the Throne: seated on top (`fixed`), item deck, Junk Barrage, Wreck (`hk-wreck`: explodes,
    leaves `hk-fire`), Shockwave (`smash` kind `wave` -> `quake`; `waveFx` draws the wall at the damage
    radius, only grounded players are hit), Trash Avalanche, Throne Slam, backhand. `pace` between
    moves. HP stops at `floors[0]`; supports broken or floor reached: collapse (stage 1), it crashes
    down (`landed` when `stage` changed).
  - Phase 2, the Rot Bloom: the four mounds are healing pods; regen x pods alive / 4; HP stops at
    `floors[1]`. `pods()` (every client) fills `room.hk.podDead` from the enemy list. Each pod spills
    Caplings; the last one starts phase 3 (`collapse2`).
  - Phase 3, the Falling: `HKPile.chains` lowers the ceiling chains, `rain` drops `hk-junk` from them
    and onto players, seated attacks go on. Every drop lands `rain.warn` s after its `hk-fall` warning
    appears (a big red X, `HKPile.xMesh` / `xDraw`, flashing faster toward impact, `rain.flash`, radius
    `splash` x `size`): drops from high up are thrown down, drops from the low chains wait in `e.rainQ`
    (`rainDue`, host) until they would land in time. HP stops at `floors[2]`; reaching it (`collapse3`):
    collapse stage 2, pack ripped, phase 4. Moods: `HKPile.MOODS[phase]` (0-4).
  - Phase 4, the Ruin: tears the nearest pillar off and fights two-handed (`club`): `cslam`, `slash`
    (`HK.slashYaw`, one or two sweeps), `whirl` (`HK.spinAt`), `bowl` (then `lift`), `tsunami` (action
    carries `from`, `dir`, `dist`, `gaps`; `tsunamiFx` builds the wave). `pickClub` draws each move from
    the ones that fit the range (weights `club.mix`, pound and rush included); the last two moves are
    less likely (`club.repeat`; a whirl counts as whirl then slam). Slash and whirl hit when the
    club's bearing sweeps across a player on the ground (`swept`). Sometimes `attack3` (pound, rush).
    The club (`clubG`) and the log are room meshes placed in `clubFx` from both hands' hold points
    (`two`, `cyaw`, `phi`, `cfloor` = tip height off the floor, `gripAt`); poses in `clubPose`.
  - Telegraphs are `HKPile.mark` (late and subtle on purpose) and the `hk-mark` hazard (drawn with
    `HKPile.spotMesh` / `spotDraw`). The one red telegraph is the Falling's `hk-fall` X (asked for, so
    drops are easy to see). No screen pulses (`BossBar.pulse` was removed).
- Supports and pods (`hk-mound`) are `HKProp`s: tiny brainless enemies (`fixed`, `noKill`), so hits,
  co-op and late joiners use the normal enemy pipeline. Pods are `immune` (hit kind `shell`) until
  phase 2. They never count as kills. (`hk-heart` is still registered but no longer spawned.)
- Hooks it added elsewhere: `Hoardmane.absorb(d)` (damage filter in `takeHit` / `takeBlast`),
  `packLocked` (pile pool cannot drain), `def.tune` (replaces `CONFIG.hoardmane` reads), `extraPose`
  (extra poses before the blend in `drawPose`); in enemy-kit `spec.at` in `populate` (exact spawn
  points), `e.fixed` (skipped by `separate`), `def.noKill` / `Enemies.noKill` (no RunStats kill, also
  for guests via `Coop.hitReport`), `Enemies.rebuildNav()`, intents `sleep`, `throne`, `charge`.
- `BossBar`: `show(enemy, { name, subtitle, notches, title })`, `hit` (from `DamageNumbers.add`),
  `phase`, `stamp`, `regen`, `victory`, `hide`. `BossCam` (same file): `play(enemy, o)`, `view(dt)` (from
  `Game.loop` after `Life.view`), `stop()`. Hidden when `!Game.present`, hidden at once by `Game.unloadRoom`.
  The King's `ui()` shows it on every client once it is awake. No rewards yet.

## DEV seed test arena

- Main menu: a red DEV button in the top left (`#devBtn`) turns dev mode on and off (the same
  `Settings.values.devMode` as Settings > Dev, kept in step by `DevArena.syncMenu` from
  `Settings.apply`). While it is on, a list beside it (`#devStart`, built by `DevArena.initMenu`:
  Normal run, Test arena, Item room, Unique room, Treasure room, Twist room, Weapon run, then every `Events.order` entry) picks the dev start,
  saved as `Settings.values.devStart` (`''`, `'arena'`, `'items'`, `'unique'`, `'treasure'`, `'twists'`, `'weapons'` or an event id). There are no typed DEV codes any more.
- `js/rooms/devarena.js`. With dev mode on and Test arena picked, `Game.startRun` uses
  `DevArena.SEED` (`DevArena.startSeed()`) and `RunMap.single('devarena')`: a one-room map. With
  Normal run picked it uses the typed Run seed as before. In co-op the host's `Net.start` sends the
  host's pick, and guests build the same map from it (`DevArena.is(seed)`). The room def has `hidden: true` (left out of the map legend).
- The room: `CONFIG.devArena.size` square, a ring painted on the floor, a platform at the far end
  with stairs in front and at both ends, and a row of pressure plates near the spawn
  (`CONFIG.devArena.summons`: `[type, count]`, `'clear'` kills everything). The door still leads
  out (finishes the run).
- `Enemies.load` builds the nav grid and enemy group in every room with `bounds`, enemies or not, so
  `Enemies.spawnLive` works everywhere. The def's `update` works out pressed plates on every client from every player record in
  the room (pad sinks and glows; a click for the local player). The host summons on a press
  (`DevArena.summon`: `Enemies.spawnLive` at random platform spots from `Rng.ai`, capped at
  `maxLive`, then a loud `Enemies.noise` at the presser when `alert`) or clears (`DevArena.clear`:
  one huge `Enemies.applyHit` per enemy, marked `remote` so it counts as nobody's kill). Guests get
  everything through the normal `n` and `d` events: no new messages.
- Item room (`js/rooms/devitems.js`, `DevArena.ITEMS_SEED`, "Item room" in the dev start list): a
  stand per item in `Items.order` (E: one copy), a chest (E: one of every item) and a red bin (E:
  drop all). Local only, so no messages. Sizes in `CONFIG.devItems`. Its prompts use `room.use`
  (`{ text, act }`, set each frame by a room's `update`), which `Life` shows as the centre prompt
  and runs on E (`Life.roomUse`, also in `claimsE`, so the door ignores that E). `RoomKit.offerUse(room, range)`
  offers the nearest of `room.uses`.
- Twist room (`js/rooms/devtwists.js`, `DevTwists`, `DevArena.TWISTS_SEED`, "Twist room" in the list): the 24
  cards in an arc round the spawn, bad left, good right. E at a card empties the room, plays its strip and
  brings a wave (`CONFIG.devTwists.wave`); posts: random card, more enemies, a Hoardmane, stop. New twists
  get a card by themselves. An emptied room counts as cleared there (`Board.cleared`). `noDeath` on a room:
  0 HP fills back up (`Life.update`). Co-op: message `twd` (a guest's request { a }, the host's answer
  { k, id }), and event `m` (id, size, mark: marked after it joined).

## Supabase

- Migrations live in `supabase/migrations/`. The user pastes them into the SQL Editor by hand.
- Players cannot write to `profiles` directly. Reads are limited to their own row. All writes go
  through `security definer` functions (`ensure_profile`, `set_display_name`).
- Server functions signal expected failures with `raise exception '<token>'` (for example
  `name_taken`). `DB.explain` maps tokens and Supabase error codes to player-facing text.
- `20261202120000_sporebound_lan_salt.sql` redefines `net_key_of` with the salt `sporebound-lan:`
  (the two LAN migrations keep the old name's salt as history). Nothing in the client computes
  these hashes.
- Guests are Supabase anonymous users. Their identity exists only in the browser's stored session,
  so never sign in anonymously when a session read merely failed (that would orphan the guest).
- To test database or account code without touching the real project, mock `*.supabase.co`
  requests in headless Chrome, and run migrations against PGlite with a stubbed `auth` schema.
