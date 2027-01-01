const CONFIG = {
    walk: 6,
    sprint: 11,
    accel: 12,
    gravity: 25,
    jump: 8,
    eye: 1.7,
    height: 1.8,
    radius: 0.3,
    step: 0.5,
    fov: 75,
    sensitivity: 0.002,
    // Touch controls (js/mobile.js): look = view turn per dragged pixel, as a multiple of
    // `sensitivity`; stick = move stick radius in px; dead = stick dead zone; sprint = push to sprint.
    touch: { look: 2.2, stick: 60, dead: 0.12, sprint: 0.95 },
    stages: 12,
    version: '1.0',
    netVersion: 41,
    netRate: 20,
    travelCountdown: 15,
    loading: { syncWait: 3, warmFrames: 3, fade: 0.35, holdMax: 6 },
    // Title card (js/intro.js): fade-out seconds, and the minimum time shown after Game.init.
    intro: { fade: 0.6, settle: 0.6 },
    // Sounds (js/sfx.js). `gap`: shortest time between repeats of a menu sound. `world`: sounds placed in
    // the room: full volume within `near` m of the camera, silent at `far`, and a low-pass that falls from
    // `bright` to `dull` Hz with distance. `clips`: level of all gameplay sounds. `music`: level under
    // the Music slider, fade-in and fade-out seconds.
    sfx: {
        gap: { any: 0.04, hover: 0.06 },
        world: { near: 6, far: 70, bright: 18000, dull: 450 },
        clips: 0.9,
        // Weapon sounds (media/audio/sfx/<weapon>-<name>): level in your own hands, level of a
        // teammate's before distance, and random pitch spread (0.08 = 4% either way).
        weapons: { own: 0.55, others: 0.9, vary: 0.08 },
        music: { level: 0.55, fadeIn: 4, fadeOut: 5 }
    },
    // Crosshair base size in px per style, at Settings > Interface > Size 100% (js/crosshair.js).
    crosshair: { dot: 6, cross: 16, gap: 20, circle: 18 },
    maxPlayers: 4,
    // Magic weapons (js/magic.js). What each spell costs and does is in the weapon's own def.
    magic: {
        mana: 100,          // the most a player can have, shared by all their magic weapons
        regen: 8,           // mana back a second, all the time
        // A wand spark's lightning: how many more enemies, metres between them, share of the damage.
        chain: { jumps: 2, reach: 5, share: 0.5 },
        // What a root wave does to who it hits, for `time` seconds: the share of its speed an enemy keeps
        // (0 = held still). Types that are not listed cannot be rooted.
        root: { time: 1, move: { capling: 0, shellcap: 0.7, thumpcap: 0.7 } },
        wave: { climb: 0.55, drop: 0.6 },   // the highest step a root wave runs up, and down
        slack: 12,          // co-op: mana a guest may be over by before the host refuses a cast
        // Symbols (Emberbrand Hands): `max` on one enemy, seconds before they fade (a new one refreshes all of
        // yours on that enemy), `burn` damage a second each, seconds between burns. The clap: `blast` damage per
        // symbol, its radius with one symbol and with `max`, and the share others inside it take.
        symbol: { max: 5, time: 6, burn: 4, tick: 0.5, blast: 30, radius: [2, 4], splash: 0.5 },
        // Infection (Rotstitch Doll): seconds, damage a second, more per needle, seconds between hurts, and how
        // far it jumps when the enemy that has it dies (once: what it jumped to does not pass it on).
        infect: { time: 4, dps: 4, perNeedle: 3, tick: 0.5, spread: 4 },
        // The doll's puppet: health, damage a hit, seconds between hits, m/s (`stroll`: back to you close by), metres it reaches past the enemy's
        // body, seconds to grow out of the floor, metres it stays from you with nothing to fight. Needles: how
        // many, health each costs. Crushing it: `crush` damage within `radius` m, then every needle in it flies out
        // (`fling`: range, m/s) at an enemy, goes through everyone on its way and does `perNeedle` to each.
        // `volley`: how many fly out for each one stuck in it. `lure`: how much rather than a player enemies within
        // so many metres go for it (points as in `targeting`, metres).
        // `squeeze`: seconds the crushing takes. `wait`: seconds before another one can be made.
        puppet: {
            hp: 200, damage: 30, every: 0.8, speed: 5.2, stroll: 2.2, reach: 1.5, grow: 0.8, follow: 3.5, needles: 10, needleHp: 10,
            crush: 40, radius: 3, perNeedle: 20, fling: { range: 11, speed: 22 }, volley: 2,
            lure: [5, 12], squeeze: 0.75, wait: 3
        }
    },
    // Wrench turrets (js/turrets.js). The first block is the same for every kind.
    turret: {
        max: 2,             // alive per player at once, any mix (placing another removes your oldest)
        life: 15,           // seconds before one falls apart
        warmup: 1.5,        // seconds after placing (rising into place) before it works
        hp: 120,            // its health (enemies hurt it like a player)
        speed: 144,         // tracer speed in m/s (looks only: hits land at once)
        turn: 4,            // head turn speed, rad/s
        tilt: 3.2,          // barrel tilt speed, rad/s
        pitch: [-0.45, 1.0], // lowest and highest barrel angle, radians (about -26 to +57 degrees)
        onTarget: 0.05,     // fires once the barrel is this close (radians) to the target
        barrel: 0.48,       // head pivot to muzzle, metres
        placeDist: 2,       // metres ahead it is set down
        placeCooldown: 1,   // seconds between placements
        seekEvery: 0.3,     // seconds between target searches
        noise: 20,          // shot noise radius for enemies
        eye: 0.7,           // height of its head pivot (it aims and is seen from there)
        sync: 0.25,         // co-op: seconds between host list resends
        // The wrench's swing marks one enemy: its owner's turrets aim at it first and hit it harder.
        mark: { time: 5, damage: 1.25 },
        // The kind wheel: seconds the button is held before it opens (shorter = place a turret), and
        // mouse pixels from its middle to a choice.
        wheel: { hold: 0.2, reach: 28 },
        kinds: {
            gun: { name: 'Gun', range: 26, rate: 1.36, damage: 19.8 },     // shots a second, per shot
            // `slow`: what is left of the enemy's move speed (0.65 = 35% slower), for how many seconds.
            slime: { name: 'Slime', range: 18, rate: 1, damage: 6, slow: [0.65, 1.5] },
            // Heals only its owner, only while enemies are alive: `rate` HP a second in steps every
            // `tick` s, `total` HP in all. `cooldown`: seconds before another can be built.
            heal: { name: 'Healing', range: 5, rate: 3, tick: 0.5, total: 30, cooldown: 20 }
        }
    },
    downed: {
        bleedout: 30,
        reviveTime: 10,
        reviveRange: 2,
        reviveHp: 0.3,
        eye: 0.45
    },
    // Crouch. Stealth only applies to enemies that have not engaged yet; once one has spotted you,
    // crouching changes nothing about how it sees or hears you.
    crouch: {
        speed: 3.2,         // move speed while crouched (walk is 6)
        eye: 1.1,           // camera height while crouched
        rate: 10,           // how fast the camera moves between standing and crouched
        sight: 0.6,         // unaware enemy's sight range is multiplied by this
        near: 0.5,          // its close-range "felt you behind me" radius is multiplied by this
        vision: 0.5,        // how fast its suspicion builds is multiplied by this
        step: 2             // footstep noise radius for unaware enemies (walk 5, sprint 14)
    },
    god: {
        damage: 1000000
    },
    // Floating damage numbers (Settings > Display). Cosmetic only.
    damageNumbers: {
        life: 0.9,          // seconds a number stays up after its last hit
        merge: 0.5,         // "Stacked": hits on the same enemy within this many seconds add up
        rise: 46,           // pixels it floats up over its life
        spread: 14,         // random sideways offset in pixels, so numbers do not sit on top of each other
        size: 16,
        bigSize: 21,        // crits and kills
        max: 30
    },
    vending: {
        uses: 1,
        hp: 1,
        range: 2
    },
    // Run items (js/items.js). Lost when the run ends or when their owner bleeds out.
    items: {
        hp: 100,            // max HP with no items
        // Per tier: colour (UI, placeholder icons), power (weight in the enemy threat score, from
        // stage 2), value (Spores, from stage 4; the 30% / 40% conversions use it).
        rarities: {
            common:    { color: '#b9b8ae', power: 1,  value: 20 },
            uncommon:  { color: '#7ccf78', power: 2,  value: 40 },
            rare:      { color: '#6aa6ea', power: 4,  value: 80 },
            epic:      { color: '#b07ae8', power: 7,  value: 140 },
            legendary: { color: '#f0a23c', power: 12, value: 240 },
            unique:    { color: '#e9d36a', power: 15, value: 300 },
            cursed:    { color: '#c8404f', power: 6,  value: 60 }
        },
        // Highest multiplier each stat can reach from items (1 = no bonus).
        caps: { damage: 4, rate: 2.5, speed: 1.5 },
        // Rarity roll weights for the pick 1 of 3, [first layer, last layer]; in between they slide
        // with depth. Unique and cursed items are never rolled here.
        roll: {
            common:    [55, 35],
            uncommon:  [25, 28],
            rare:      [12, 20],
            epic:      [6, 12],
            legendary: [2, 5]
        },
        // An item turned down or swapped out of a full grid is worth this share of its `value` in
        // Spores (paid out once Spores exist).
        convert: 0.3,
        // Tag sets: edge-touching items that share a tag form a group. Only the biggest group of
        // each tag counts, and gives the bonus of the highest step it reaches: [items, amount].
        // `stat` is one of damage, rate, speed (fractions) or maxHp (flat).
        sets: {
            spore: { stat: 'speed', name: 'Spore', color: '#8fd6a4', steps: [[2, 0.03], [3, 0.06], [5, 0.12]] },
            rot:   { stat: 'maxHp', name: 'Rot', color: '#c99872', steps: [[2, 5], [3, 10], [5, 20]] },
            shell: { stat: 'damage', name: 'Shell', color: '#9fc3d8', steps: [[2, 0.03], [3, 0.06], [5, 0.12]] },
            brass: { stat: 'rate', name: 'Brass', color: '#e8c36a', steps: [[2, 0.03], [3, 0.06], [5, 0.12]] }
        }
    },
    // The inventory grid (js/inventory.js). Every player's grid starts this size and grows with the
    // party's level (`CONFIG.levels`). `cell` is the size of one grid square on screen, in px at UI scale 1, and of one
    // cell of a placeholder icon (media/items/<id>.png, 64 px a cell).
    inventory: {
        w: 6,
        h: 5,
        cell: 64,
        hudMax: 14          // item icons in the HUD row (repeats are shown once with a count)
    },
    // The event board after a sealed room (js/board.js): its pick 1 of 3. Combat and elite rooms stay
    // sealed until every enemy is dead; going through the door opens the board. In co-op, once the
    // host has chosen the next room, anyone still choosing gets `coopWait` seconds, then the rarest
    // card is taken for them.
    board: {
        cards: 3,
        coopWait: 20,
        clearNote: 2.6      // seconds the ROOM CLEARED note stays up
    },
    // Room twists (js/twists.js, the rules in js/twist-rules.js): one random rule for every room of a
    // type in `rooms`. It only changes the fight; there is no reward for it.
    twists: {
        rooms: ['combat', 'elite'],
        chance: 0.5,        // chance that one of those rooms has a twist (the "Spinner" tag on the map)
        bad: 0.6,           // chance that a room's twist is a bad one
        spin: 4.8,          // seconds the cards slide
        slow: 0.25,         // speed of the player and everything on the enemy side while they do
        run: 26,            // cards that slide past
        ease: 3.6,          // how hard the slide brakes (higher: a longer crawl at the end)
        // The strip's look by distance from the middle, in cards: only the middle card is full size and
        // solid. `small`, `faint`: size and opacity far out; `size`, `fade`: how fast they get there
        // (smaller: sooner); `gap`: between cards, x the card width. The cards lie on an arch: `drop`
        // how far it falls away to the sides, `turn` degrees a card further out faces inward, up to
        // `turnMax`, so they come round toward you.
        strip: { small: 0.4, faint: 0.06, size: 1.15, fade: 1.05, gap: 0.09, reach: 5, drop: 0.075, turn: 17, turnMax: 55 },
        hold: 1.7,          // seconds the result stays in the middle before the card flies to the top left
        maxCount: 3,        // a twist never takes the enemy count multiplier (threat and party) past this
        // The room's colour once the strip stops, as fog: [near, far] metres at the peak of the wash and
        // for the rest of the room; it stays at the peak for `stay` s, then takes `settle` s.
        wash: { bad: 0x30030e, good: 0x3fae74, peak: [0, 24], rest: [8, 105], stay: 0.7, settle: 2.2 },
        fx: {
            // ---- bad: the room and the enemies
            splitters: { n: 2, big: 4, size: 0.62, hp: 0.35, speed: 1.35, cap: 40 },  // `big`: from a Hoardmane
            // `n` huge mushrooms, each with `vines` creeping at players at `speed` m/s, `max` pieces of
            // `step` m long, then `hold` s before they pull back; within `reach` m they do `dps` and `slow`.
            rot: { n: 3, vines: 2, size: 6, gap: 11, speed: 3.6, turn: 2.4, step: 0.75, max: 36, hold: 2.5, width: 1.15, reach: 0.8, dps: 11, slow: [0.55, 0.7] },
            // `damage`, `hunt`: of the big one; `guard`: damage the others take while it lives.
            bounty: { size: 1.65, small: 2.1, hp: 5, damage: 1.7, hunt: 1.3, speed: 1.2, rate: 1.3, guard: 0.3 },
            shield: { share: 0.3, wait: 4, fill: 1.2 },     // share of its HP, seconds unhurt before it returns, seconds to fill
            // `pool`: seconds the acid stays. `glob`: what the burst throws, `out` / `up`: speeds in m/s,
            // `splash`: metres from where one lands that still hurt.
            acid: {
                fuse: 0.95, radius: 5, damage: 32, edge: 0.45, pool: 3, dps: 10,
                glob: { n: 5, size: 0.7, out: [9, 13], up: [7, 10], damage: 8, splash: 1.1 }
            },
            rain: { every: 1.1, lead: 0.7, spread: 7, damage: 22, enemies: 45, edge: 0.4 },  // `edge`: share of the damage at the rim
            ring: { time: 50, end: 11, dps: 8 },            // seconds to close, final radius
            // ---- bad: curses
            glass: { deal: 3, hits: 3, broken: 0.5, gap: 0.7 },  // `broken`: damage once shattered, `gap`: seconds between hits that count
            moving: { grace: 1, dps: 8, speed: 1.6 },       // slower than `speed` m/s counts as standing still
            roulette: { hits: 5, casts: 10, skip: [] },     // melee hits or spells before it changes (guns: one magazine)
            potato: { time: 11, per: 0.5, least: 5, damage: 40 },  // seconds, less `per` for every enemy alive
            close: { full: 9, none: 18, least: 0.2 },       // metres of full damage, metres where only `least` is left
            marked: { step: 1.05, life: 9, reach: 1.1, speed: 1.75, dur: 2.5 },
            // ---- good: the room and the enemies
            // `drift`: m/s the dead float up; walking enemies `hop` every so often, `pop`: m/s a hit lifts them.
            gravity: { k: 0.35, drift: 0.9, hop: 4.2, every: [1.2, 3], pop: 3.4 },
            golden: { hp: 8, speed: 14, accel: 60, spores: 60, perLayer: 12 },  // `hp`: x a Capling's; players sprint at 11
            tiny: { size: 0.5, hp: 0.4 },
            friends: { n: 3, hp: 220, damage: 16, every: 0.85, speed: 5.2, follow: 3.5 },
            // Four kinds of mushroom, `n` in all; `back`: seconds before a used one grows again.
            pads: {
                n: 12, gap: 5.5, size: 1.9, tag: 7,         // `tag`: metres its name shows from
                bounce: { name: 'Bounce', up: 16, push: 1.3 },
                boom: { name: 'Explode', fuse: 0.7, radius: 6, damage: 110, up: 9, back: 9 },
                heal: { name: 'Heal', heal: 20, back: 14 },
                speed: { name: 'Speed', k: 1.6, time: 6, back: 9 }
            },
            // ---- good: powers
            frenzy: { max: 10, rate: 0.08, speed: 0.035, hold: 4, drop: 0.5 },
            endless: {},
            vampire: { share: 0.1 },
            aura: { radius: 6.5, damage: 7, every: 0.5, slow: 0.6 },
            // `keep`: share of the speed left after the dash, which then takes `glide` s to fade on the ground.
            dash: { speed: 32, time: 0.17, cooldown: 1, damage: 55, reach: 1.5, keep: 0.7, glide: 1.1 },
            // Shot size and how far one may miss by, per gun; `gun`: size of the weapon itself. Melee:
            // `melee` x the reach, and each hit does `share` of its damage within `blast` m.
            giant: {
                damage: 1.6, gun: 1.6, melee: 1.7, magic: 1.7, blast: 3.2, share: 0.6,
                shots: { shotgun: [5, 0.6], pistols: [7, 0.9], rifle: [9, 1.1], sniper: [24, 2.4] }
            }
        },
        // Falling spore bombs (js/twist-rules.js).
        hazards: {
            bomb: { radius: 2.5, fall: 1.35, height: 13 }
        }
    },
    // The party's EXP bar and levels for the run (js/levels.js). Kills give `exp[type]` (divided by
    // the number of players in co-op; enemies spawned mid-fight give none). Level n needs
    // `base` x `growth`^(n - 1) EXP. Each level past 1 adds `perLevel` (0.01 = +1%) to damage and max
    // HP; every `gridEvery`-th level the inventory grid gains a column, then a row, up to `gridMax`.
    // `power` is each level's weight in the threat score, in item power points (a common is 1).
    levels: {
        exp: { capling: 3, shellcap: 6, thumpcap: 10, hoardmane: 40 },
        base: 60,           // a run has about 270-370 EXP in its fights: level 5-6 solo
        growth: 1.1,
        perLevel: { damage: 0.01, maxHp: 0.01 },
        gridEvery: 2,
        gridMax: { w: 8, h: 6 },  // three steps: 7x5, 7x6, 8x6
        power: 0.5,
        note: 3,            // seconds the LEVEL UP note stays up
        // The top bar's motion: it closes `ease` of the gap a second (plus `minSpeed`), never faster
        // than `maxSpeed` (both in levels a second, a full bar = 1), and shakes from `shakeAt` full.
        ease: 5,
        minSpeed: 0.08,
        maxSpeed: 1.6,
        shakeAt: 0.85
    },
    // The Unique room (js/unique.js, js/rooms/unique.js): every room on map layer `layer` (stage
    // layer + 1) is one, so every path passes one. Three plinths at `plinths` [x, z] (the room is 22 x 24,
    // the entrance at +z); a player standing within `range` of a plinth's front takes its unique, one
    // per player per run (the run is one chapter for now).
    unique: {
        layer: 4,
        plinths: [[-5.5, 0.5], [0, -1.5], [5.5, 0.5]],
        range: 1.8
    },
    // The treasure room (js/rooms/treasure.js): `near`: how close to the pedestal the plant in the roof comes down,
    // `reach`: how close E takes the item, `luck`: added to the depth (0 to 1) its rarity is rolled at, so it is better
    // than what a fight offers. Shot about `burst` times the plant
    // bursts into goo.
    treasure: { near: 7, reach: 2.4, luck: 0.35, burst: 14 },
    // Weapons found during the run (js/loadout.js). `layer` is the map layer (0 = first) that is an elite
    // room on every path and gives a weapon; `shopAt` is the shop's
    // weapon stall ([side, z], as `CONFIG.shop.stalls`).
    loadout: {
        choices: 5,         // on offer in the start room (`Hideout.SPOTS` has a place for each)
        start: 2,           // how many of them a player takes
        layer: 6,
        pick: 3,            // weapons offered after that elite room
        price: 140,         // Spores, for the weapon in a shop
        range: 1.5,
        shopAt: [1, -11],
        devSpores: 400      // DEV "Weapon run": the wallet on reaching its shop
    },
    // The start room (js/rooms/start.js): `ride`: seconds the minecart takes up the track, `calm`: the same with
    // Reduced motion on, `reach`: how close to the cart E gets in.
    startRoom: { ride: 5, calm: 1.2, reach: 2.3 },
    // Spores (js/spores.js): one wallet for the whole party, owned by the host, lost when the run
    // ends. Kills pay `drop[type]` (enemies spawned mid-fight pay nothing, except the DEV arena's
    // summons); items turned into Spores pay `CONFIG.items.convert` of their value; a player who
    // bleeds out pays `bleed` of their items' value.
    spores: {
        drop: { capling: 4, shellcap: 8, thumpcap: 12, hoardmane: 60 },
        bleed: 0.4,
        reroll: { base: 15, step: 10 },  // the event board's reroll: base, then +step for each one this run
        clearHeal: 0.1,     // share of max HP healed when a sealed room is cleared
        popMerge: 0.4       // seconds: kills this close together show as one "+n"
    },
    // The shop room (js/shop.js, js/rooms/shop.js): a market stall per item along the side walls,
    // `stalls` [side (-1 left, 1 right), z], rolled like the event board's cards for the room's depth
    // and sold at the item's full value (`CONFIG.items.rarities[...].value`); stock is shared by the
    // party. A smaller healing stall at `healAt` [side, z]: `heal.amount` of max HP for `heal.price`
    // Spores, any number of times. `width`: a stall's counter length; `range`: how close to the
    // counter's front E works. Each stall has a 2D shopkeeper behind the counter that turns to face the
    // nearest player at `keeper.turn` rad/s (placeholder pixel art, media/shop/keeper-*.png).
    shop: {
        stalls: [[-1, 3.5], [1, 3.5], [-1, -4.5], [1, -4.5]],
        healAt: [-1, 10],
        width: 2.6,
        heal: { price: 25, amount: 0.4 },
        range: 1.8,
        keeper: { turn: 8 }
    },
    // Enemy scaling (js/threat.js). The host works out one threat number per room, when the room's
    // enemies load:
    //   threat = difficulty x (1 + depth x layer + minutes x fight minutes + items x party item power)
    // `layer` is the map layer of the room (0 = first room), fight minutes count only while enemies
    // are alive in a combat, elite or boss room, and party item power is the average over the party of
    // each player's summed rarity `power` (CONFIG.items.rarities). Normal, first room, no items = 1.
    // Each enemy stat is then 1 + stat.k x (threat - 1), kept between stat.min and stat.max:
    // hp, damage (to players), rate (attack cooldowns run faster), speed (move speed), count.
    // `party` is the extra per player beyond the first (applied on top, as before the threat score).
    threat: {
        difficulty: { easy: 0.8, normal: 1, hard: 1.3 },
        depth: 0.06,        // per map layer
        minutes: 0.025,     // per minute of fighting
        items: 0.02,        // per point of average item power (a legendary is 12)
        clockRooms: ['combat', 'elite', 'boss'],
        clockNeedsEnemies: true,    // true: the clock only runs while enemies are alive in the room (it stops once the room is cleared)
        // The run clock's tier strip (HUD, top right): name, threat where the tier starts, colour.
        // Purely a readout of the live threat; nothing reads the tiers for gameplay.
        tiers: [
            ['Dormant', 0, '#8fc6b4'],
            ['Stirring', 1.2, '#b5d48a'],
            ['Sporing', 1.45, '#e6d277'],
            ['Blooming', 1.75, '#efb460'],
            ['Rampant', 2.1, '#ea8a55'],
            ['Overgrown', 2.5, '#e0605a'],
            ['Smothering', 3, '#c4456e'],
            ['The Colony Sees You', 3.6, '#9a3f8f'],
            ['The Colony Is Coming', 4.3, '#6b2f78'],
            ['HAHAHAHA', 5.2, '#c2233f']   // last tier: endless, glitching (art: media/hud/runclock)
        ],
        clockSync: 1,       // co-op: seconds between the host's clock messages (`clk`)
        stats: {
            hp:     { k: 1,    min: 0.5, max: 4 },
            damage: { k: 0.6,  min: 0.5, max: 2.5 },
            rate:   { k: 0.35, min: 0.7, max: 1.6 },
            speed:  { k: 0.25, min: 0.8, max: 1.6 },
            count:  { k: 0.4,  min: 0.6, max: 2 }
        },
        party: { hp: 0, damage: 0.3, count: 0.3 }
    },
    lobby: {
        heartbeat: 15,
        refresh: 4,
        connectTimeout: 15,
        pingEvery: 1,       // also how often the party screen's ping updates
        pingTimeout: 16,
        stun: 'stun:stun.l.google.com:19302',
        stunTimeout: 3
    },
    // Lobby waiting room (js/lobby-stage.js). podiums: [x, z, height], front first; podium 0 is
    // always the local player; the back one stands tall enough to be seen over them. camera / look:
    // camera position and the point it looks at. fog: start and end distance into the background
    // colour. plateY: name plate height above a podium (the front player's plate sits under their
    // podium instead, plateFront in front of it). turn: how far (rad) players stand turned from the
    // camera, three-quarters on, so their gun shows side-on. hop: height and time (s) of the little jump when
    // a player readies up.
    lobbyStage: {
        podiums: [[0, 0.8, 0.15], [-2.25, -0.9, 0.75], [2.25, -0.9, 0.75], [0, -3.1, 1.85]],
        camera: [0, 2.7, 11.6],
        look: [0, 1.3, -1],
        turn: 0.55,
        fov: 34,
        fog: [12, 30],
        plateY: 2.2,
        plateFront: 0.8,
        hop: 0.28,
        hopTime: 0.45
    },
    // Party screen (hold Tab, js/party-board.js). bars: ping in ms at or under which a player shows
    // 4, 3 or 2 signal bars (1 above that). stale: seconds with nothing heard from a player before
    // their link shows as lagging. refresh: screen updates a second. routeEvery: pings between
    // checks of how each connection travels (direct, LAN or relay).
    party: {
        bars: [60, 120, 200],
        stale: 2.5,
        refresh: 5,
        routeEvery: 5,
        items: 16           // item tiles per player (repeats shown once with a count)
    },
    relay: {
        fn: 'turn',
        timeout: 4,
        refresh: 6 * 3600,
        retry: 60
    },
    // Capling colony workers: how many appear in each room. Their combat numbers (HP, damage,
    // speed, brain) are in the enemy def in js/enemies/capling.js, like the Shellcap's.
    caplings: {
        combat: [6, 10],            // workers in a combat room
        combatShellcaps: [2, 3],    // Shellcaps alongside them (3-5 before workers existed)
        elite: [6, 10],
        eliteShellcaps: [4, 5],     // (5-7 before workers existed)
        colonyChance: 0.25,         // chance a combat room is workers only
        colony: [8, 10],            // workers in a workers-only combat room
        clusters: [3, 4, 5]         // workers spawn in groups of this size
    },
    // Hoardmane, the rare hoarding brute (js/enemies/hoardmane.js). Spawning, its hide, its backpack
    // and its rage are here; its attacks, items and brain are in the enemy def.
    hoardmane: {
        // Chance a room has one: `base` on stage 2, plus `perStage` for every stage deeper, at most
        // `max`. A room that has one gets a second with chance `second`, from stage `secondFrom` on.
        combat: { base: 0.06, perStage: 0.03, max: 0.35, second: 0.15, secondFrom: 7 },
        elite: { base: 0.12, perStage: 0.04, max: 0.5, second: 0.3, secondFrom: 5 },
        maxCount: 2,            // never more than this in one room, co-op included
        spawnBack: 24,          // spawns at least this far from the room's entrance (metres)
        frontArmor: 0.5,        // damage taken from in front (thick hide)
        frontArc: 70,           // "in front" = shooter within this many degrees of where it faces
        packPool: 500,          // backpack damage pool; empty = the pack rips open and it enrages
        packMult: 1.5,          // damage multiplier on the backpack (its weak point)
        enrageSpeed: 7,         // m/s once the pack is gone: as fast as it runs away
        heal: 0.15,             // healing mushroom: share of max HP
        healBelow: 0.85,        // it only keeps a healing mushroom below this share of HP (else digs on)
        swipeRange: 4,          // a player this close gets backhanded
        caplingCap: 10          // live thrown Caplings per Hoardmane; it never throws past this
    },
    // Spitecap, the uncommon fungal glass cannon (js/enemies/thumpcap.js; it keeps the internal id
    // `thumpcap` of the mortar gunner it replaced). Its senses are in the enemy def.
    thumpcap: {
        // Chance a room has one: `base` on stage 2, plus `perStage` for every stage deeper, at most
        // `max` (RoomKit.rare), then a second one with chance `second` from stage `secondFrom`.
        // Each one takes the place of `weight` Shellcaps in the room.
        combat: { base: 0.14, perStage: 0.04, max: 0.4, second: 0.3, secondFrom: 4 },  // combat rooms
        elite: { base: 0.22, perStage: 0.05, max: 0.55, second: 0.4, secondFrom: 3 },  // elite rooms
        weight: 2,              // Shellcaps it replaces (it is worth two armoured Shellcaps)
        maxCount: 3,            // never more than this in one room, co-op included
        spawnBack: 26,          // spawns at least this far from the room's entrance (metres)
        hp: 120,                // a glass cannon: no weak point and no armour, every part takes full damage
        // One shell's blast: `damage` at the centre (and on a direct hit), down to damage x
        // (1 - falloff) at the edge of `radius`; knockback `knock` at the centre, x `knockEdge` at
        // the edge; `stun` seconds of lost control at the centre. All through Players.hurt.
        blast: { radius: 4.75, damage: 20, falloff: 0.75, knock: 9, knockEdge: 0.35, stun: 0.3 },  // normal shell
        // The heavy single: all three barrels at once as one big shell.
        heavy: { radius: 6.5, damage: 30, falloff: 0.7, knock: 13, knockEdge: 0.35, stun: 0.5 },  // heavy single
        // Panic: a player within `range` m makes it swing round (`swing` s, the warning) and fire
        // point blank at `speed` m/s; it then needs `recover` s, and `cooldown` s before it can again.
        // With empty barrels it first reloads one pod by hand at the breech (`hastyLoad` s more).
        panic: { range: 6, swing: 0.65, hastyLoad: 0.75, recover: 0.7, cooldown: 4, speed: 26, radius: 4, damage: 16, falloff: 0.5, knock: 17, knockEdge: 0.6, stun: 0.5 },  // point blank
        // Shell flight: `speed` (m/s across the floor) sets the flight time, kept within `tMin`..`tMax`
        // seconds (shorter under a low ceiling); `gravity` x normal (lower = floatier lobs);
        // `spread` m of aim error; `lead` = share of the target's predicted movement it leads by.
        shell: { speed: 10, tMin: 1.3, tMax: 2.4, gravity: 0.6, spread: 1, lead: 0.9 },  // flight and aim
        // Backs off inside `min`, prefers `keep`, moves up past `max`: once braced only past
        // max + `slack`, and walking up it closes to max - `slack` before it sets up.
        range: { min: 14, keep: 25, max: 40, slack: 3 },  // metres from its target
        walk: 4.4,              // m/s scurrying with the cannon on its shoulder
        retreat: 5.2,           // m/s backing away from a player (they walk at 6)
        plantTime: 0.6,         // s to brace (feet snapped into a firing stance) before it can fire
        unplantTime: 0.4,       // s to heft the cannon and get moving
        // Reloading at the side breech, the window to punish it: `loadDown` s to swing the cannon
        // down onto its bell and flick the flap open, `loadShell` s per pod taken from the hip sling
        // and shoved in, `loadUp` s to slap the flap shut and heave the cannon back onto its shoulder
        // (a full reload of 3 is 0.55 + 1.26 + 0.45 = 2.26 s).
        loadDown: 0.55,         // s to tip the cannon down and open the breech
        loadShell: 0.42,        // s to load one pod
        loadUp: 0.45,           // s to shut the breech and shoulder the cannon again
        aimTime: 0.6,           // s from starting a salvo to the first shell
        gap: 0.4,               // s between shells in a salvo
        creepGap: 0.55,         // ...in a creeping barrage (so the impacts visibly walk in)
        salvoRest: 0.5,         // s after the last shell before it starts reloading
        firstSalvo: 1.2,        // s after it engages before its first salvo
        // Salvo pattern weights (Rng.ai): predictive volley, cut-off / bracket, heavy single,
        // creeping barrage. Cut-off needs a moving target, the barrage favours a player closing in.
        patterns: { volley: 4, cutoff: 3, heavy: 2, creep: 2 },  // relative weights
        maxRepeat: 2,           // the same pattern at most this many times in a row
        cutAhead: 3,            // cut-off: metres ahead of the target's predicted spot
        cutSide: 3.5,           // ...and either side of it
        creepStep: 3.5,         // creeping barrage: metres between impacts
        landMarker: 0,          // s before impact a faint ring marks where a shell lands (0 = none: only the launch thump and the arc warn you)
        comm: 24,               // trades sightings with fighting enemies of any type within this (m)
        sharedMemory: 4,        // fires at a player nobody sees if a sighting is this fresh (s)
        moveMax: 16,            // how far a new firing spot may be (high spots up to twice this)
        stay: 3,                // salvos from one spot before it looks for a better one
        relocateGain: 8,        // ...and then moves only if a spot scores this much better
        spread: 8,              // metres it keeps from other Thumpcaps' spots
        // Spot preferences: per metre above the target's floor (up to 4 m), for the back of the
        // room (full at the far end), per ally standing between it and the target (up to 3).
        prefer: { high: 2.5, back: 4, screen: 2 }  // spot score bonuses
    },
    // The DEV seed's test arena (js/rooms/devarena.js): pick Test arena beside the main menu's DEV button.
    // One huge open room; walking onto a pressure plate summons enemies onto the platform at the
    // far end (host only, through Enemies.spawnLive).
    devArena: {
        size: 70,               // metres across (square, with a ring painted on the floor)
        height: 16,             // ceiling height
        // The platform enemies appear on: centre z (the door is at -size/2), width, depth, height.
        platform: { z: -20, width: 30, depth: 12, height: 2.8 },
        plates: { z: 24, gap: 4.5, size: 2 },  // row of plates near the player's spawn
        // One plate per entry: [enemy type, how many]. 'clear' kills every enemy in the room.
        summons: [['shellcap', 1], ['capling', 3], ['hoardmane', 1], ['thumpcap', 1], ['clear', 0]],
        maxLive: 30,            // plates do nothing while this many enemies are alive
        alert: true             // summoned enemies hear whoever pressed the plate and come for them
    },
    // The dev item room (js/rooms/devitems.js): smallest size, ceiling height, stands per row,
    // metres between stands and between rows, and how close E reaches.
    devItems: { width: 30, length: 24, height: 7, perRow: 8, gap: 3, rowGap: 4.5, range: 1.6 },
    // The dev twist room (js/rooms/devtwists.js): its size, solid blocks [x, z, width, height, depth], the
    // arc of cards round the spawn (`arc`: degrees off straight ahead, first and last card of a side),
    // the posts [action, label, colour], how close E reaches, and the enemies each card brings, which
    // appear past `spawnZ`.
    devTwists: {
        width: 46, length: 76, height: 11,
        blocks: [[-11, -4, 5, 1, 5], [11, -4, 5, 1, 5], [0, -14, 8, 1.8, 3], [-14, -20, 3, 4, 3], [14, -20, 3, 4, 3]],
        radius: 9.5,
        arc: [40, 156],
        posts: [['random', 'Random card', 0x8a6fd1], ['more', 'More enemies', 0xd98a3d], ['big', 'Add a Hoardmane', 0xb5663a], ['stop', 'Stop and clear', 0xd9534f]],
        range: 1.5,
        wave: [['shellcap', 4], ['capling', 7], ['thumpcap', 1]],
        spawnZ: -8,
        maxLive: 40
    },
    // Event rooms (js/rooms/events.js). Each event: the first stage it can show up on (`from`, a
    // map layer index: 2 = stage 3) and the chance an Event room from then on is this event. Rolled
    // on the room stream, in registration order; no event = the plain Event arena. The Hoard King is
    // no longer a random event: it is chapter 1's final boss (`chapterBosses`).
    events: {},
    // The final boss of each chapter: an event id (js/rooms/events.js) that the run's last room, the
    // Boss room, builds instead of its plain arena. Index 0 = chapter 1 (the run is one chapter for now).
    chapterBosses: ['hoardKing'],
    // The Hoard King, chapter 1's final boss (js/enemies/hoardking.js, js/rooms/midden.js): a giant
    // Hoardmane on a trash pile. Four phases: the Throne, the Rot Bloom, the Falling, the Ruin.
    hoardKing: {
        slowResist: 0.5,    // share of a slow that works on him (movement only: his attacks run on their own timers)
        scale: 2.1,             // size of the Hoardmane model and body (about 9 m standing)
        packScale: 1.5,         // its backpack pile, on top of the Hoardmane's own pack scale
        hp: 3600,               // x co-op health scale
        dmgScale: 1.25,         // backhand and thrown rocks and logs, x the Hoardmane's
        caplings: [4, 6],       // Caplings per pull
        floors: [0.7, 0.5, 0.3], // share of max HP it cannot go below in phases 1, 2 (pods) and 3 (falling)
        wakeRange: 20,          // a player this close wakes it (also: any hurt, or a foot on the pile)
        wakeTime: 5.6,          // the wake-up (intro: chest pounding, then a roar), unhurtable
        // The intro camera (BossCam) on every player in the room when it wakes; any key skips it.
        intro: { dur: 5.2, r0: 34, r1: 13, h0: 16, h1: 8.6, spin: 2.7, eye: 7.6 },
        stagger: 4.5,           // seconds it reels after each collapse (a damage window)
        regen: 0.024,           // phase 2: share of max HP healed per second with all four pods alive (less per pod lost)
        enrageSpeed: 7,         // phase 3 gallop (m/s)
        swipeRange: 6.5,        // a player this close (and level with it) gets backhanded
        roarShake: 1.2,
        shotScale: 1.3,         // everything it throws is this much bigger (looks and hit radius)
        props: {
            support: { hp: 220, radius: 1.2 },  // four load-bearing junk stacks round the pile
            mound: { hp: 340, radius: 2.4 },    // four healing pods on trash mounds, breakable in phase 2
            heart: { hp: 400, radius: 1.0 }     // (unused: the old single Rot Heart)
        },
        decoyCaplings: [2, 3],  // Caplings that burst out of each healing pod
        // Phase 3 (the Falling): the ceiling chains come down and trash rains from them and onto players.
        // The Falling: trash dropping from the chains and the ceiling. `warn`: seconds from the red X
        // appearing to impact; `size`: the X's radius x `splash`; `flash`: flashes per second at the
        // start and just before impact (it speeds up as it nears).
        rain: { every: [0.7, 1.2], warn: 1.6, damage: 14, splash: 2.6, knock: 7, onPlayer: 0.6, size: 1.25, flash: [2.5, 12] },
        // Phases 1 and 2, on the throne: one attack every `pace` s (x `pace2` in phase 2), picked from
        // the ones off cooldown (`every`). All damage goes through Players.hurt.
        pace: [1.6, 2.4],
        pace2: 0.8,             // x pace in phases 2 and 3
        dig: { every: [7, 9] },  // the Hoardmane's item deck (spores, slime, Caplings, gas, rock, traps)
        avalanche: { every: [7, 9], wind: 1.2, dur: 2.6, count: [8, 12], ring: [12, 24], damage: 13, splash: 2.6, knock: 8 },
        slam: { every: 6, wind: 1.0, dur: 1.8, damage: 18, knock: 12 },  // only with a player on the pile
        // A rapid volley of junk, one hand after the other, each led at where its target is going.
        barrage: { every: [6, 8], wind: 0.45, gap: 0.3, count: [6, 9], speed: 25, damage: 10, splash: 2.0, knock: 6, spread: 1.4 },
        // A wrecked car hauled overhead and hurled: it explodes where it lands and leaves a fire.
        wreck: { every: [9, 12], wind: 1.5, flight: 1.4, damage: 38, radius: 5.5, knock: 16, fire: { radius: 4, dur: 5, dps: 7 } },
        // Both fists on the pile: a shockwave rolls out across the floor from its foot. Jump it.
        wave: { every: [8, 11], wind: 1.0, dur: 3.6, speed: 13, range: 42, band: 1.3, damage: 20, knock: 10 },
        pound: { every: [7, 9], leap: 1.2, dur: 2.6, speed: 15, range: 18, damage: 24, knock: 11, band: 1.6 },
        rush: { every: [6, 9], paw: 0.8, speed: 15, max: 32, damage: 32, knock: 16, daze: 2.5, junk: [4, 6], junkDmg: 16, junkDelay: 1.1 },
        // Phase 3: it tears one of the standing pillars out of the floor and fights with it, two-handed.
        // `reach`: from its centre, the pillar's swept band. Pauses between swings: `every`.
        club: {
            every: [0.7, 1.4],
            // The Ruin's move mix: weight of each move when it fits the range (see `pickClub`).
            mix: { slash: 1, whirl: 0.9, cslam: 1, bowl: 0.8, tsunami: 1.1, pound: 0.8, rush: 0.7 },
            repeat: [0.15, 0.5],    // weight of the last move, and the one before it, if picked again
            keep: 9,            // distance it closes to between swings
            thick: 0.75,        // the torn pillar's thickness as a club (x the pillar's radius)
            grip: 1.4,          // where its hands hold it, from the broken end (m)
            tear: 3.0, tearAt: 1.5,
            lift: 1.2, liftAt: 0.6,
            slam: { wind: 0.85, track: 0.7, strike: 0.18, recover: 1.0, damage: 32, knock: 15, width: 2.6, end: 5, reach: [2, 16] },
            slash: { wind: 0.6, sweep: 0.36, recover: 0.6, arc: 3.6, damage: 24, knock: 13, jump: 0.5, reach: [2, 15], twice: 0.5 },
            whirl: { wind: 0.5, spin: 3.0, turns: 4, speed: 6.5, damage: 18, knock: 11, jump: 0.5, reach: [1.5, 15] },
            bowl: { wind: 0.9, recover: 0.6, speed: 18, damage: 34, knock: 18, lead: 0.8 },
            // Trash tsunami: the club comes down and a wall of junk rolls out ahead, with low gaps
            // (`gaps` of `gapW` m) you can jump through. Anywhere else it flattens you.
            tsunami: { every: [9, 12], wind: 1.2, speed: 11, width: 46, range: 44, high: 3.2, low: 0.7, gaps: 2, gapW: 5.5, band: 1.4, damage: 28, knock: 15 }
        },
        // The Midden (js/rooms/midden.js). `room`: the fighting floor (width x length, y = 0: the
        // King's code clamps landing points to it; also the room's bounds and nav grid) and roof
        // height; round it the podium wall (`podium` m high, corners cut `chamfer` m) and the stands,
        // `stands` m deep in `tiers` steps `rise` m high, behind colliders (decoration only).
        room: { width: 64, length: 84, height: 31, podium: 4, chamfer: 7, stands: 9, tiers: 7, rise: 0.85 },
        // The heap: a heightfield cut into walkable 0.4 m slabs on a `cell` grid; `height` per collapse stage.
        pile: { z: -4, radius: 14, seat: 3.0, cell: 0.75, tier: 0.4, height: [6.4, 3.6, 1.3] },
        // Pillars down both sides (cover; one becomes the club). Shaft length = height - stump.
        pillars: { x: 24, z: [-30, -13, 4, 21], radius: 1.4, height: 13, stump: 1.3 },
        // Phase 2 set piece: chains from the roof with netted trash bundles. Bundle bottom `high` m
        // up when raised, `low` m when lowered; `lower` / `raise` s to move; `apart` m between them
        // (never over the heap's top or a pillar); `sway` idle swing (radians).
        chains: { count: 8, high: 19, low: 6, lower: 3.2, raise: 4.5, apart: 10, sway: 0.04 }
    },
    targeting: {
        hold: 3,
        stick: 12,
        seen: 40,
        attacker: 25,
        attackerFor: 6
    }
};

const DETAIL = {
    names: ['high', 'medium', 'potato'],
    scale: { high: 1, medium: 0.5, potato: 0.25 },
    guns: 'high',
    enemies: 'high',
    lighting: 'high',
    particles: 1,
    particleLevels: { high: 1, medium: 0.5, low: 0.25 },
    deathFx: 'full',
    remoteGuns: 'medium',

    // Settings > Graphics > Graphics quality. Each preset sets every graphics option at once, so
    // players never have to balance them. `pixelCap` limits the screen's pixel ratio (a laptop at
    // 200% scaling renders 4x the pixels at 2, 2.25x at 1.5); Render scale multiplies on top.
    // `remoteGuns` is the detail of teammates' guns in co-op.
    presets: {
        high: { enemies: 'high', guns: 'high', lighting: 'high', particles: 'high', deathFx: 'full', antialias: true, pixelCap: 1.5, remoteGuns: 'medium' },
        medium: { enemies: 'medium', guns: 'medium', lighting: 'medium', particles: 'medium', deathFx: 'full', antialias: false, pixelCap: 1, remoteGuns: 'medium' },
        low: { enemies: 'potato', guns: 'potato', lighting: 'low', particles: 'low', deathFx: 'simple', antialias: false, pixelCap: 1, remoteGuns: 'potato' }
    },
    preset(name) {
        return DETAIL.presets[name] || DETAIL.presets.high;
    },

    seg(level, n, min = 3) {
        return Math.max(min, Math.round(n * (DETAIL.scale[level] || 1)));
    },

    skip() {
        return DETAIL.particles < 1 && Math.random() > DETAIL.particles;
    },

    litMaterial(opts) {
        const o = Object.assign({ roughness: 0.75, metalness: 0 }, opts);
        if (DETAIL.lighting === 'high') {
            return new THREE.MeshStandardMaterial(o);
        }
        const rough = o.roughness;
        const metal = o.metalness;
        delete o.roughness;
        delete o.metalness;
        if (DETAIL.lighting === 'medium') {
            o.shininess = 4 + 60 * (1 - rough) * (1 - rough);
            o.specular = new THREE.Color(0xffffff).multiplyScalar(0.04 + 0.25 * (1 - rough) + 0.2 * metal);
            return new THREE.MeshPhongMaterial(o);
        }
        delete o.flatShading;
        return new THREE.MeshLambertMaterial(o);
    }
};

const BOOT = (() => {
    try {
        return JSON.parse(localStorage.getItem('sporebound.settings')) || {};
    } catch (e) {
        return {};
    }
})();
// The first renderer's antialiasing comes from the saved quality preset (see `rebuildRenderer`).
DETAIL.antialias = DETAIL.preset(BOOT.quality || 'high').antialias;
