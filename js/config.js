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
    netVersion: 20,
    coopEnemyCount: 0.3,
    coopEnemyDamage: 0.3,
    coopEnemyHealth: 0,
    netRate: 20,
    travelCountdown: 15,
    loading: { syncWait: 3, warmFrames: 3, fade: 0.35, holdMax: 6 },
    // Title card (js/intro.js): seconds shown, fade-out seconds, and the minimum time after Game.init.
    intro: { time: 2.6, fade: 0.6, settle: 0.6 },
    // Interface sounds (js/sfx.js): overall level, shortest gap between repeats of a sound, the
    // low-pass that keeps them warm (Hz), and the room reverb (wet level, length in seconds).
    // `world`: gameplay sounds placed in the room (`Sfx.at`): full volume within `near` m of the
    // camera, silent at `far`, and the low-pass falls from `bright` to `dull` Hz with distance.
    sfx: {
        level: 1, gap: { any: 0.04, hover: 0.06 }, warmth: 3200, reverb: 0.22, room: 1.1,
        world: { near: 6, far: 70, bright: 2600, dull: 450 }
    },
    // Crosshair base size in px per style, at Settings > Interface > Size 100% (js/crosshair.js).
    crosshair: { dot: 6, cross: 16, gap: 20, circle: 18 },
    maxPlayers: 4,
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
        routeEvery: 5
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
    // The DEV seed's test arena (js/rooms/devarena.js): type DEV in Settings > Dev > Run seed.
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
