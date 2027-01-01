// The DEV seed: a test arena for trying enemies. With dev mode on (the red DEV button in the main
// menu's top left, or Settings > Dev), pick "Test arena" in the start list beside it and start a
// run: the map is this one room. It is one huge open room
// with a platform at the far end and a row of pressure plates near the spawn. Walking onto a plate
// summons that plate's enemies onto the platform, away from you; the last plate kills every enemy
// in the room. A plate re-arms when everyone has stepped off it.
// Co-op: the host's `Net.start` sends the DEV seed when the host picked it, so guests build the
// same one-room map. Every client works out which plates are pressed from every player's position
// (for the looks); only the host spawns (`Enemies.spawnLive`, which tells guests with `n` events)
// and clears (normal hits, so guests get the deaths as `d` events). No new messages.
const DevArena = {
    SEED: Rng.hash('sporebound-dev-arena'),
    ITEMS_SEED: Rng.hash('sporebound-dev-items'),     // the dev item room (js/rooms/devitems.js)
    UNIQUE_SEED: Rng.hash('sporebound-dev-unique'),   // a one-room run in the Unique room (js/unique.js)
    TREASURE_SEED: Rng.hash('sporebound-dev-treasure'),   // a one-room run in the treasure cave (js/rooms/treasure.js)
    TWISTS_SEED: Rng.hash('sporebound-dev-twists'),   // the dev twist room (js/rooms/devtwists.js)
    WEAPONS_SEED: Rng.hash('sporebound-dev-weapons'), // start, the weapon elite and a shop in a row (js/loadout.js)
    tex: {},

    // The dev start picked on the main menu (`Settings.values.devStart`): '' a normal run, 'arena'
    // this room, 'items' the item room, 'unique' the Unique room, 'treasure' the treasure cave, 'twists' the twist room, 'weapons' a short run to find weapons in, or an event id (a one-room map with that event, e.g. the
    // Hoard King). Returns its seed, or undefined for a normal run. Dev mode only.
    startSeed() {
        const s = Settings.values.devMode ? Settings.values.devStart : '';
        if (s === 'arena') {
            return this.SEED;
        }
        if (s === 'items') {
            return this.ITEMS_SEED;
        }
        if (s === 'unique') {
            return this.UNIQUE_SEED;
        }
        if (s === 'treasure') {
            return this.TREASURE_SEED;
        }
        if (s === 'twists') {
            return this.TWISTS_SEED;
        }
        if (s === 'weapons') {
            return this.WEAPONS_SEED;
        }
        if (s && Events.get(s)) {
            return Events.devSeed(s);
        }
        return undefined;
    },

    // The main menu's DEV button (turns dev mode on and off) and the dev start list beside it.
    initMenu() {
        const btn = document.getElementById('devBtn');
        const pick = document.getElementById('devStart');
        pick.textContent = '';
        const add = (value, text) => {
            const o = document.createElement('option');
            o.value = value;
            o.textContent = text;
            pick.appendChild(o);
        };
        add('', 'Normal run');
        add('arena', 'Test arena');
        add('items', 'Item room');
        add('unique', 'Unique room');
        add('treasure', 'Treasure room');
        add('twists', 'Twist room');
        add('weapons', 'Weapon run');
        for (const id of Events.order) {
            const def = Events.get(id);
            add(id, def.devName || def.name || id);
        }
        if (![...pick.options].some(o => o.value === Settings.values.devStart)) {
            Settings.values.devStart = '';
        }
        btn.onclick = () => {
            Settings.set('devMode', !Settings.values.devMode);
            Settings.sync();
        };
        pick.onchange = () => Settings.set('devStart', pick.value);
        this.syncMenu();
    },

    // Called from `Settings.apply`, so the button follows the Settings > Dev checkbox too.
    syncMenu() {
        const btn = document.getElementById('devBtn');
        const pick = document.getElementById('devStart');
        if (!btn || !pick) {
            return;
        }
        const on = !!Settings.values.devMode;
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.title = on ? 'Dev mode is on (click to turn it off)' : 'Turn dev mode on';
        pick.hidden = !on;
        pick.value = Settings.values.devStart;
    },

    is(seed) {
        return (seed >>> 0) === this.SEED;
    },

    isItems(seed) {
        return (seed >>> 0) === this.ITEMS_SEED;
    },

    isUnique(seed) {
        return (seed >>> 0) === this.UNIQUE_SEED;
    },

    isTreasure(seed) {
        return (seed >>> 0) === this.TREASURE_SEED;
    },

    isTwists(seed) {
        return (seed >>> 0) === this.TWISTS_SEED;
    },

    isWeapons(seed) {
        return (seed >>> 0) === this.WEAPONS_SEED;
    },

    label(type, n) {
        if (type === 'clear') {
            return 'Clear all';
        }
        const def = Enemies.defs[type];
        const name = def ? def.name : type;
        return n > 1 ? n + ' ' + name + 's' : name;
    },

    // A sign's picture (cached: room disposal frees materials, not their textures).
    sign(text, color) {
        const key = text + color;
        if (this.tex[key]) {
            return this.tex[key];
        }
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 96;
        const g = c.getContext('2d');
        g.fillStyle = '#1b2030';
        g.fillRect(0, 0, 256, 96);
        g.fillStyle = '#' + new THREE.Color(color).getHexString();
        g.fillRect(0, 84, 256, 12);
        g.fillStyle = '#f2efe6';
        // Long names shrink to fit.
        let size = 34;
        g.font = 'bold ' + size + 'px sans-serif';
        while (size > 14 && g.measureText(text).width > 236) {
            size -= 2;
            g.font = 'bold ' + size + 'px sans-serif';
        }
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(text, 128, 44);
        const t = new THREE.CanvasTexture(c);
        this.tex[key] = t;
        return t;
    },

    // Host: summon a plate's enemies at random spots on the platform (AI stream: never the world's).
    summon(type, n, room, who) {
        const A = CONFIG.devArena;
        const P = A.platform;
        const live = Enemies.list.filter(e => !e.dead).length;
        if (live >= A.maxLive) {
            return;
        }
        const r = (a, b) => a + Rng.ai() * (b - a);
        for (let i = 0; i < Math.min(n, A.maxLive - live); i++) {
            const x = r(-P.width / 2 + 3, P.width / 2 - 3);
            const z = P.z + r(-P.depth / 2 + 2.5, P.depth / 2 - 2.5);
            const e = Enemies.spawnLive(type, x, P.height, z);
            if (e) {
                e.noLoot = false;
                Enemies.fx.burst(new THREE.Vector3(x, P.height + 0.6, z), 24, room.flash, 4, 0.8, { up: 1.2, grav: 3 });
            }
        }
        // A loud noise where the presser stands, so they come to fight instead of idling.
        if (A.alert && who) {
            Enemies.noise(who.pos.clone(), 90, 'shot', null, who);
        }
    },

    // Host: kill every live enemy with an ordinary (huge) hit, so deaths play and replicate as
    // usual. Marked `remote` so it counts as nobody's kill and shows no damage numbers.
    clear() {
        for (const e of Enemies.list.slice()) {
            if (e.dead) {
                continue;
            }
            let found = null;
            for (let id = 0; id < 80 && !found; id++) {
                const f = e.partById(id);
                if (f && f.mesh && f.part.zone !== 'pack') {
                    found = f;
                }
            }
            if (!found) {
                continue;
            }
            const point = found.mesh.getWorldPosition(new THREE.Vector3());
            const origin = point.clone();
            origin.y += 2;
            Enemies.applyHit(e, found.part, { point, object: found.mesh }, {
                damage: 1e6, by: Players.local, origin, weapon: 'dev', remote: true, dealt: null
            });
        }
    }
};

Rooms.register('devarena', {
    name: 'Dev arena',
    color: 0x6c7a89,
    hidden: true,       // not in the map legend, never picked by the map generator
    build(b) {
        const A = CONFIG.devArena;
        const { W } = RoomKit.basicRoom(b, { color: this.color, width: A.size, length: A.size, height: A.height });
        const pal = RoomKit.palette(this.color);
        // A ring painted on the floor round the middle, so it reads as an arena.
        const ringMat = b.mat(0xa3adb8);
        for (const [r0, r1] of [[W - 6, W - 5.4], [W - 8, W - 7.8]]) {
            const ring = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 72).rotateX(-Math.PI / 2), ringMat);
            ring.position.y = 0.01;
            b.group.add(ring);
        }
        // The summoning platform, with stairs in front and at both ends.
        const P = A.platform;
        const front = P.z + P.depth / 2;
        b.box(0, 0, P.z, P.width, P.height, P.depth, pal.raised);
        const run = RoomKit.stairsLength(P.height);
        RoomKit.stairs(b, 0, front + run, 6, P.height, 0, -1, pal.stairs);
        RoomKit.stairs(b, -P.width / 2 - run, P.z, 5, P.height, 1, 0, pal.stairs);
        RoomKit.stairs(b, P.width / 2 + run, P.z, 5, P.height, -1, 0, pal.stairs);
        // The plates: a dark rim, a coloured pad that sinks and glows while someone stands on it,
        // and a sign on a post behind it.
        const S = A.plates;
        const n = A.summons.length;
        b.plates = A.summons.map(([type, count], i) => {
            const x = (i - (n - 1) / 2) * S.gap;
            const z = S.z;
            const def = Enemies.defs[type];
            const color = type === 'clear' ? 0xd9534f : def && def.color !== undefined ? def.color : 0xffffff;
            b.deco(x, 0, z, S.size + 0.3, 0.05, S.size + 0.3, 0x2a2f3a);
            const pad = b.deco(x, 0.05, z, S.size, 0.06, S.size, color);
            pad.userData.fixed = false;     // it sinks and glows
            pad.material.emissive = new THREE.Color(color);
            pad.material.emissiveIntensity = 0;
            b.deco(x, 0, z - S.size / 2 - 0.4, 0.12, 1.5, 0.12, 0x3a3f4a);
            const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.71),
                new THREE.MeshBasicMaterial({ map: DevArena.sign(DevArena.label(type, count), color) }));
            sign.position.set(x, 1.85, z - S.size / 2 - 0.34);
            b.group.add(sign);
            return { type, count, x, z, pad, down: false, glow: 0 };
        });
        b.flash = new THREE.Color(0xd6ff5c);
        b.enemies = [];
        b.spawn.yaw = 0;
        b.background = 0x20242c;
    },
    // Every client: which plates someone stands on (looks); the host also summons on a press.
    update(dt, room) {
        const plates = room.plates;
        if (!plates) {
            return;
        }
        const half = CONFIG.devArena.plates.size / 2 + 0.15;
        for (const p of plates) {
            let on = false;
            let mine = false;
            let who = null;
            for (const T of Players.list) {
                if (!T.inRoom || T.down || T.pos.y > 0.6) {
                    continue;
                }
                if (Math.abs(T.pos.x - p.x) < half && Math.abs(T.pos.z - p.z) < half) {
                    on = true;
                    who = who || T;
                    mine = mine || T === Players.local;
                }
            }
            if (on && !p.down) {
                if (mine) {
                    Sfx.play('click');
                }
                if (!Enemies.puppets && Enemies.group) {
                    if (p.type === 'clear') {
                        DevArena.clear();
                    } else {
                        DevArena.summon(p.type, p.count, room, who);
                    }
                }
                p.glow = 1;
            }
            p.down = on;
            p.glow = on ? Math.max(p.glow, 0.45) : Math.max(0, p.glow - dt * 2);
            p.pad.material.emissiveIntensity = p.glow * 0.8;
            p.pad.position.y = 0.05 + (on ? -0.04 : 0) + 0.03;
        }
    }
});
