// The treasure room: a big dark cave lit only by neon mushrooms. A path of flat stones leads through a low passage to a
// pedestal in the middle. Come near, and the thing that lives in the roof lowers itself and drops an item on the
// pedestal. Nothing in here is dangerous. There is water to wade through (`depth`), and the plant can be shot once it has
// let go of its item: it flinches and swells (`poke`), and in the end it bursts into goo that sticks
// to everything (`pop`, `burst`, `splatter`).
//
// Each player gets an item of their own (`offer`), once per treasure room. Taking goes through `Spores.spend('treasure',
// { r: room key })` at no cost, the host-checked request the Unique room uses. The plant is looks only: every client
// lowers its own as soon as anybody is near; message `plant` tells the others that somebody shot it. Tunables in
// `CONFIG.treasure`.
//
// Built with the start room's kit (js/rooms/start.js): one mesh per material, the light worked out once per corner,
// pictures on one sheet (media/treasure; the blue mushrooms and the bucket are the start room's own). Every neon has its own kind of mushroom (`HUES`, `kind`) and its own kind
// of giant (`CAPS`, with a drawn cap, underside and stalk each); the vines are drawn once, in blue, and repainted in code.
// Everything that grows is fastened to the rock as it really is (`caster`), so nothing floats or sticks in a wall.
const Hollow = {
    // Neon colours. `kind`: its mushrooms' picture, `small`: another one for the little ones; `light`: what it throws on the rock; `hue`: the main blue becomes
    // this, `bend`: how far the lighter blues lean away from it (none: left as drawn).
    HUES: {
        blue: { kind: 'start/draw/mushrooms', small: 'start/draw/mushrooms-small', light: 0x2f7dff },
        pink: { kind: 'bells', light: 0xff3fa0, hue: 322, bend: 0.5 },
        green: { kind: 'puffballs', light: 0x35ff7a, hue: 142, bend: -0.8 },
        purple: { kind: 'umbrellas', light: 0xa04bff, hue: 276, bend: 0.6 },
        orange: { kind: 'trumpets', light: 0xff8126, hue: 20, bend: 0.6 }
    },
    TEAL: 0x22e6c8,
    // Places on the sheet, 8 pixels each: what every colour has (one row per colour, `ROW` tall), then the rest. The sizes
    // of what stands and hangs are also those in the room, 32 to a metre.
    DRAWN: { vines: [0, 0, 40, 72], kind: [41, 0, 60, 64], cap: [155, 0, 80, 30], gills: [155, 31, 40, 40], stalk: [196, 31, 20, 40] },
    ONCE: {
        'stone-1': [0, 365, 32, 24], 'stone-2': [33, 365, 32, 24], table: [66, 365, 32, 32], 'left-behind': [99, 365, 47, 34],
        'stone-3': [147, 365, 32, 24], pedestal: [217, 31, 38, 40], steps: [217, 104, 38, 24],
        // What the plant wears.
        'plant-skin': [102, 33, 48, 39], 'plant-leaf': [102, 106, 48, 36], 'plant-lips': [102, 179, 48, 16], 'plant-mouth': [102, 252, 39, 39], 'plant-stem': [142, 252, 8, 32],
        // What is left of it: on the floor, and running down a wall.
        'goo-1': [217, 177, 38, 40], 'goo-2': [217, 250, 38, 40], 'goo-3': [102, 296, 48, 48],
        'gold-heap': [217, 323, 38, 38], 'gold-coins': [102, 0, 48, 32], 'gold-pile': [180, 365, 36, 26], 'gold-stack': [102, 143, 36, 24], jewels: [102, 197, 48, 32],
        'start/draw/mushrooms-small': [102, 73, 52, 32], 'start/draw/bucket': [0, 399, 28, 27]
    },
    ROW: 73,
    // Where the pictures are in media/treasure, by the first word of their name.
    FOLDERS: {
        mushrooms: ['bells', 'puffballs', 'umbrellas', 'trumpets'], giants: ['cap', 'gills', 'stalk'], plant: ['plant'], goo: ['goo'], gold: ['gold'],
        ground: ['stone', 'steps', 'pedestal', 'jewels', 'table', 'pool', 'ripple'], extras: ['vines', 'roots', 'left']
    },
    file(name) {
        return name.includes('/') ? name : 'treasure/' + Object.keys(this.FOLDERS).find(f => this.FOLDERS[f].includes(name.split('-')[0])) + '/' + name;
    },
    // Gold by the pedestal, from its middle: [picture, x, z, how wide] for the heaps, [x, z, turned] for what rolled away.
    HEAPS: [['gold-heap', -1.45, -0.5, 1.15], ['gold-pile', 1.35, -0.85, 1], ['gold-stack', 1.3, 0.75, 0.8]],
    BUCKET: [-5.6, 3.35, 0.82],      // by the water: x, z, size
    COINS: [[-1.3, 0.95, 0.4], [1.55, -0.1, 2.3], [-0.2, -1.55, 4]],
    GOO: 84,              // pieces the plant bursts into
    TALL: 428,
    // The outline of the things by the water, in parts of their picture: the backpack, then the shoes. `TONES`: where the
    // picture has the colour of a side, `SIDES`: which one each side has.
    TONES: { y: [0.179, 0.309], h: [0.183, 0.235], f: [0.283, 0.517], b: [0.127, 0.74], r: [0.107, 0.873], s: [0.594, 0.79] },
    SIDES: ['rbffyyyhhhhyyyffbrrr', 'sssssssssss'],
    THINGS: [[[0.06, 0.933], [0.063, 0.79], [0.075, 0.606], [0.075, 0.458], [0.148, 0.345], [0.088, 0.327], [0.1, 0.28], [0.138, 0.25], [0.167, 0.149], [0.262, 0.066], [0.374, 0.137], [0.408, 0.262], [0.457, 0.286], [0.449, 0.339],
        [0.395, 0.357], [0.478, 0.434], [0.482, 0.594], [0.486, 0.778], [0.532, 0.86], [0.495, 0.945]],
    [[0.574, 0.903], [0.574, 0.553], [0.623, 0.535], [0.677, 0.559], [0.682, 0.725], [0.715, 0.713], [0.727, 0.565], [0.823, 0.553], [0.831, 0.749], [0.881, 0.814], [0.877, 0.915]]],
    // The cave along z: its left and right wall and its height. Not the same on both sides, on purpose.
    SHAPE: [[22.6, 1.9, 2.5, 0.6], [21.4, 0.5, 3.9, 2.7], [19, -0.3, 4.5, 3.7], [16, 0.7, 5.5, 3.8], [13, 1, 5.1, 3.5], [11, -0.6, 4.3, 3.8], [9, -4.2, 5, 5.6],
        [6, -10.8, 8.8, 9], [1, -15.2, 12.6, 12.4], [-4, -14.2, 15.2, 14.2], [-9, -12.4, 13, 11.6], [-13, -8.4, 7.8, 8], [-16, -3.6, 2.5, 4.9], [-18, -1.9, 1.3, 4], [-25, -1.8, 1.2, 3.8]],
    PATH: [[2.2, 18.6], [3.1, 15.6], [2.8, 12.7], [1.5, 10], [-0.5, 7.3], [-1.1, 4.4], [-0.3, 1.6], [0, -0.1]],
    OUT: [[0.1, -8], [-0.5, -11], [-0.5, -14], [-0.3, -17.4]],
    AT: [0, -4],          // the pedestal
    TOP: 2.15,            // its height
    GATE: [-0.3, -18.4],  // the way out
    // Mushrooms as tall as a house: x, z, height, radius of the cap, colour.
    GIANTS: [[-9.7, -4.8, 7.4, 3.2, 'pink'], [8.3, 2.1, 5.3, 2.5, 'green'], [6.9, -10.4, 6.6, 2.5, 'blue'], [-6.7, -10.9, 5.2, 2.3, 'orange'], [-7.2, 6.4, 3.9, 1.9, 'purple'],
        [13, -1.9, 3.2, 1.3, 'orange'], [5.9, 6.6, 2.7, 1.2, 'pink'], [-12.6, -1.9, 2.9, 1.2, 'blue'], [3.7, -12.9, 2.6, 1.1, 'green']],
    // How each colour's giants are built, as parts of the cap's radius: [out, up] of the rings of the cap (rim first) and
    // of its underside, the stalk's thickness from the foot up, `wave`: how often and how far the rim goes up and down and
    // in and out, `lean`: how far the top hangs over. `skirt`: a torn ring round the stalk. `funnel`: the
    // underside runs on into the stalk.
    CAPS: {
        pink: { cap: [[1, -0.42], [0.97, -0.08], [0.8, 0.32], [0.48, 0.64], [0.16, 0.8], [0, 0.82]], under: [[1, -0.42], [0.72, -0.02], [0.1, 0.12]], fat: [0.3, 0.17, 0.11, 0.1, 0.14], wave: [5, 0.1, 0.05], lean: 0.1 },
        green: { cap: [[0.72, -0.34], [1, 0.02], [0.99, 0.42], [0.74, 0.78], [0.36, 0.95], [0, 0.98]], under: [[0.72, -0.34], [0.44, -0.36], [0.1, -0.2]], fat: [0.24, 0.2, 0.22, 0.17, 0.24], wave: [3, 0.04, 0.05], lean: -0.06 },
        blue: { cap: [[1, -0.24], [0.8, 0.06], [0.47, 0.38], [0.27, 0.8], [0.13, 1.2], [0, 1.5]], under: [[1, -0.24], [0.6, 0.04], [0.1, 0.1]], fat: [0.27, 0.15, 0.13, 0.16, 0.12], wave: [4, 0.07, 0.04], lean: 0.3 },
        orange: { cap: [[1, 0.36], [0.84, 0.33], [0.5, 0.1], [0, -0.04]], under: [[1, 0.36], [0.72, 0], [0.42, -0.42], [0.2, -0.95]], fat: [0.26, 0.2, 0.21, 0.19, 0.17], wave: [4, 0.15, 0.08], lean: 0, funnel: true },
        purple: { cap: [[1.14, -0.18], [1, 0.04], [0.62, 0.16], [0.26, 0.2], [0.11, 0.4], [0, 0.44]], under: [[1.14, -0.18], [0.62, 0.02], [0.08, 0.04]], fat: [0.2, 0.11, 0.1, 0.09, 0.1], wave: [7, 0.06, 0.06], lean: 0.08, skirt: true }
    },
    // Groups of mushrooms: x, z, size (1: two metres), colour. First the ones that line the path, by turns. Little ones
    // of the same colour come up round each (`grow`).
    SHROOMS: [[0.4, 17.6, 0.55, 'blue'], [4.2, 16.4, 0.7, 'blue'], [1.5, 14.4, 0.5, 'purple'], [4.5, 12.4, 0.7, 'purple'], [0.1, 10.9, 0.6, 'purple'], [3.2, 8.5, 0.8, 'pink'], [-2.7, 7.9, 0.6, 'pink'],
        [1.7, 5.7, 0.5, 'pink'], [-3.1, 3.6, 0.55, 'orange'], [1.9, 2.3, 0.6, 'orange'], [-2.3, 0.9, 0.45, 'orange'],
        [4.2, -2.1, 0.45, 'green'], [-4.1, -5.7, 0.55, 'green'], [3.4, -7.5, 0.6, 'green'], [1.6, -10.2, 0.55, 'blue'], [-2.5, -12.4, 0.6, 'purple'], [1.3, -14.6, 0.5, 'blue'], [-2.4, -15.2, 0.45, 'purple'],
        [-14, -0.4, 1.35, 'green'], [-10.9, 5, 1.1, 'blue'], [-12.2, -8.1, 1.3, 'purple'], [11.4, 0.1, 1.1, 'orange'], [13.6, -5, 1.4, 'pink'], [9.9, 4.6, 1, 'purple'],
        [11.2, -9.6, 0.8, 'green'], [7.4, 6.9, 0.9, 'blue'], [-8.4, -12.1, 0.9, 'pink'], [-4.5, 4.6, 0.5, 'blue'], [-13.6, 3.2, 0.8, 'orange'], [8.2, -12.2, 0.8, 'purple'], [-10.9, -2.6, 0.6, 'pink'], [12.3, -3.2, 0.7, 'green'],
        [-7, -7.6, 0.8, 'orange'], [-13.1, -5.2, 1, 'pink'], [-5.2, 7.4, 0.8, 'green'], [4.3, 7.5, 0.7, 'orange'], [7.9, 4.9, 0.6, 'pink'], [5.4, -3.6, 0.6, 'purple'], [-5.6, -3.3, 0.65, 'blue'], [5, -12.2, 0.85, 'pink'],
        [9.6, -9.9, 1, 'blue'], [-4.9, -13.3, 0.8, 'green'], [13.2, -7.9, 0.9, 'purple'], [-10.4, -10.2, 1, 'blue'], [5.7, 0.4, 0.55, 'blue'], [-4.4, -9.2, 0.55, 'purple'], [-8.3, -1.9, 0.6, 'purple'], [3.9, 4.6, 0.6, 'green'],
        [-9.4, 7, 0.9, 'pink'], [4.9, -6, 0.7, 'orange'], [4.9, 14.7, 0.45, 'pink'], [1.4, 12.6, 0.4, 'blue'], [3.6, 10.4, 0.5, 'green']],
    // What hangs from the roof: x, z, size, colour.
    VINES: [[1.6, 16.9, 0.55, 'green'], [3.9, 13.7, 0.5, 'pink'], [1, 9.2, 0.9, 'green'], [-4.9, 3.4, 1.9, 'purple'], [4.1, 3.9, 1.7, 'blue'], [-10.4, 0.8, 1.8, 'green'], [-4.1, -7.6, 2, 'blue'], [4.9, -5.2, 2.1, 'purple'],
        [10.8, -4.2, 1.9, 'orange'], [0.9, -11.8, 1.5, 'pink'], [-8.7, -8.4, 1.7, 'pink'], [9.3, 0.2, 1.5, 'pink'], [-1.9, 6.2, 1.3, 'orange'], [-11.8, -3.8, 1.6, 'purple'], [8.1, -8.2, 1.7, 'green']],
    // Shelves on the walls: side, z, height, size, colour.
    SHELVES: [[-1, 15.2, 1.2, 0.7, 'pink'], [1, 14.3, 1.6, 0.6, 'green'], [1, 10.1, 1.7, 0.8, 'blue'], [-1, 8.6, 2, 0.9, 'green'], [1, 5, 3, 1.5, 'orange'], [-1, 2.6, 3.6, 1.7, 'pink'], [-1, -2.4, 2.6, 1.3, 'blue'],
        [1, -2.8, 4, 1.8, 'purple'], [1, -7.4, 2.7, 1.5, 'blue'], [-1, -9.6, 3.4, 1.6, 'green'], [1, -12.6, 2.3, 1.2, 'pink'], [-1, -14.2, 2, 1, 'orange'], [-1, 5.9, 4.3, 1.3, 'orange'], [1, 1.4, 5.3, 1.4, 'green'], [-1, -6.3, 5.2, 1.6, 'purple']],
    // Glowing water: middle and half sizes. `DEEP` metres in the middle; the player wades.
    POOLS: [[-9, 1.7, 3.6, 2.8], [9, -5.6, 3.2, 3.2]],
    DEEP: 0.72,
    tex: {},
    taken: {},          // host: player id + room key -> item id
    mine: {},           // this client: room key -> the item it took there
    busy: false,        // a guest's request is on its way to the host

    init() {
        Spores.kinds.treasure = {
            cost: (by, d) => this.cost(by, d),
            apply: (by, d) => this.grant(by, d)
        };
        Net.on('plant', (msg, from) => this.fromNet(msg, from));
    },

    reset() {
        this.taken = {};
        this.mine = {};
        this.popped = {};         // room key -> the plant there has burst
        this.busy = false;
    },

    // ------------------------------------------------------------------ the item

    // One item for a player, on a seeded stream of its own, so every client works out the same. Better than the event
    // board's cards at the same depth (`CONFIG.treasure.luck`). Nothing for a weapon the player does not have.
    offer(key, who) {
        const l = Number(String(key).split(':')[0]) || 0;
        const t = Math.min(1, l / Math.max(1, RunMap.layers.length - 1) + CONFIG.treasure.luck);
        const own = Loadout.of(who);
        return Items.roll(Rng.make(Rng.hash(Rng.seed + '/treasure/' + key + '/' + Board.slotOf(who))), 1, t, def => !def.weapon || own.includes(def.weapon))[0];
    },

    cost(by, d) {
        const key = String(d.r);
        const node = Shop.node(key);
        if (!by || by.down || !node || node.type !== 'treasure' || this.taken[by.id + '|' + key]) {
            return -1;
        }
        const local = by === Players.local;
        if (local ? !(Game.present && Game.roomKey === key) : by.room !== key) {
            return -1;
        }
        return Math.hypot(by.pos.x - this.AT[0], by.pos.z - this.AT[1]) < CONFIG.treasure.reach + (local ? 0.6 : 2) ? 0 : -1;
    },

    grant(by, d) {
        const key = String(d.r);
        const id = this.offer(key, by.id);
        this.taken[by.id + '|' + key] = id;
        if (by !== Players.local) {
            const a = Board.allow[by.id] || (Board.allow[by.id] = {});
            a[id] = (a[id] || 0) + 1;
        }
        return { id };
    },

    take() {
        const key = Game.roomKey;
        if (this.busy || this.mine[key]) {
            return;
        }
        this.busy = Coop.running && Net.isGuest;
        Spores.spend('treasure', { r: key }, (ok, reply) => {
            this.busy = false;
            if (!ok || !reply || !Items.get(reply.id)) {
                Sfx.play('error');
                return;
            }
            this.mine[key] = reply.id;
            const it = Items.give(reply.id)[0];
            Sfx.play('complete');
            if (it && it.x < 0) {
                // No room: place it, swap something out, or turn something into Spores.
                Inventory.open({ hold: it, must: true });
            }
        });
    },

    // ------------------------------------------------------------------ pictures

    texture(name) {
        if (this.tex[name]) {
            return this.tex[name];
        }
        if (name === 'cave') {
            const list = [];
            Object.entries(this.HUES).forEach(([color, H], i) => {
                for (const [n, [x, y, w, h]] of Object.entries(this.DRAWN)) {
                    const file = n === 'kind' ? H.kind : n === 'vines' ? n : n + '-' + color;
                    list.push([this.file(file), x * 8, (y + i * this.ROW) * 8, w * 8, h * 8, null, n === 'vines' && H.hue !== undefined ? d => this.repaint(d, H) : null]);
                }
            });
            for (const [n, at] of Object.entries(this.ONCE)) {
                list.push([this.file(n), ...at.map(v => v * 8)]);
            }
            return (this.tex.cave = Hideout.gather(2048, this.TALL * 8, list));
        }
        const t = new THREE.TextureLoader().load('media/' + this.file(name) + '.png', x => renderer.initTexture(x));
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        return (this.tex[name] = t);
    },

    // Turns a drawing's blues into another neon: the main blue (`from`) becomes `H.hue`, greys and white stay.
    repaint(d, H) {
        const from = 236;
        const seen = {};         // flat drawings: a handful of colours
        for (let i = 0; i < d.length; i += 4) {
            if (!d[i + 3]) {
                continue;
            }
            const id = d[i] << 16 | d[i + 1] << 8 | d[i + 2];
            if (!seen[id]) {
                const [r, g, b] = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255];
                const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
                const s = hi - lo;
                if (s < 0.06) {
                    seen[id] = [d[i], d[i + 1], d[i + 2]];
                } else {
                    const h = 60 * (hi === r ? (g - b) / s % 6 : hi === g ? (b - r) / s + 2 : (r - g) / s + 4);
                    const light = (hi + lo) / 2;
                    const sat = Math.min(1, s / (1 - Math.abs(2 * light - 1)) * 1.45);
                    const to = (((H.hue + (from - h) * H.bend) % 360) + 360) % 360;
                    const c = new THREE.Color().setHSL(to / 360, sat, light);
                    seen[id] = [c.r * 255, c.g * 255, c.b * 255];
                }
            }
            [d[i], d[i + 1], d[i + 2]] = seen[id];
        }
    },

    // Called when a run starts, so the pictures are here before the room is.
    preload() {
        if (!RunMap.layers.flat().some(n => n.type === 'treasure')) {
            return;
        }
        ['cave', 'roots', 'pool', 'ripple'].forEach(n => this.texture(n));
        Sfx.preload(['hm-rummage', 'hm-squelch', 'twist-pop', 'twist-coin', 'spear-regrow', 'staff-hit', 'ragdoll-crush', 'ragdoll-break', 'water-step', 'water-plunge']);
    },

    // ------------------------------------------------------------------ the shape of the cave

    // Left wall, right wall and height at `z`.
    span(z) {
        const S = this.SHAPE;
        if (z >= S[0][0]) {
            return S[0].slice(1);
        }
        const i = S.findIndex((s, k) => k && z >= s[0]);
        if (i < 0) {
            return S[S.length - 1].slice(1);
        }
        const [a, c] = [S[i - 1], S[i]];
        const [o, e] = [S[i - 2] || a, S[i + 1] || c];
        const t = (a[0] - z) / (a[0] - c[0]);
        // A soft curve through the points (Catmull-Rom, its slopes by the distance between them).
        return [1, 2, 3].map(k => {
            const m0 = (c[k] - o[k]) / ((o[0] - c[0]) || 1) * (a[0] - c[0]);
            const m1 = (e[k] - a[k]) / ((a[0] - e[0]) || 1) * (a[0] - c[0]);
            const [t2, t3] = [t * t, t * t * t];
            return a[k] * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + c[k] * (3 * t2 - 2 * t3) + m1 * (t3 - t2);
        });
    },

    // The wall at `z`, from the right foot (t 0) over the roof to the left one (t 1).
    arch(z, t) {
        const [l, r, h] = this.span(z);
        const [c, s] = [Math.cos(t * Math.PI), Math.sin(t * Math.PI)];
        return [(l + r) / 2 + Math.sign(c) * Math.pow(Math.abs(c), 0.65) * (r - l) / 2, Math.pow(s, 0.8) * h];
    },

    roof(x, z) {
        const [l, r, h] = this.span(z);
        const c = Math.pow(Math.min(1, Math.abs(x - (l + r) / 2) / ((r - l) / 2)), 1 / 0.65);
        return Math.pow(1 - c * c, 0.4) * h;
    },

    // The x of a wall at `z` and height `y`.
    side(z, y, side) {
        const [l, r, h] = this.span(z);
        const s = Math.pow(Math.min(1, y / h), 1.25);
        return (l + r) / 2 + side * Math.pow(1 - s * s, 0.325) * (r - l) / 2;
    },

    // Places along a path, `gap` metres apart, with the way it goes there.
    walk(pts, gap) {
        const out = [];
        let left = 0;
        for (let i = 0; i + 1 < pts.length; i++) {
            const [[x0, z0], [x1, z1]] = [pts[i], pts[i + 1]];
            const len = Math.hypot(x1 - x0, z1 - z0);
            for (; left < len; left += gap) {
                out.push([x0 + (x1 - x0) * left / len, z0 + (z1 - z0) * left / len, Math.atan2(x1 - x0, z1 - z0)]);
            }
            left -= len;
        }
        return out;
    },

    // ------------------------------------------------------------------ water

    // The edge of a pool is uneven: how far out it is in the direction `a`.
    shore(P, a) {
        return 1 + Math.sin(a * 2 + P[0]) * 0.09 + Math.sin(a * 3 + 1) * 0.07;
    },

    // How far out of the middle of a pool a place is: 1 at its edge.
    out(P, x, z) {
        const [dx, dz] = [(x - P[0]) / P[2], (z - P[1]) / P[3]];
        return Math.hypot(dx, dz) / this.shore(P, Math.atan2(dx, dz));
    },

    // How far the ground lies under the floor here. `Player.update` wades by it.
    depth(x, z) {
        for (const P of this.POOLS) {
            const e = this.out(P, x, z);
            if (e < 1) {
                return this.DEEP * (1 - e * e * e);
            }
        }
        return 0;
    },

    // ------------------------------------------------------------------ building

    // Finds the first rock along a line: how far it is and which way it faces (towards where the line starts). `pos`: the
    // corners of its triangles.
    caster(pos) {
        const cells = {};
        for (let i = 0; i < pos.length; i += 9) {
            const to = Math.floor(Math.max(pos[i + 2], pos[i + 5], pos[i + 8]));
            for (let c = Math.floor(Math.min(pos[i + 2], pos[i + 5], pos[i + 8])); c <= to; c++) {
                (cells[c] || (cells[c] = [])).push(i);
            }
        }
        const [a, e1, e2, p, q, t0] = Array.from({ length: 6 }, () => new THREE.Vector3());
        return (from, dir, far) => {
            const end = from.z + dir.z * far;
            let best = null;
            for (let c = Math.floor(Math.min(from.z, end)); c <= Math.floor(Math.max(from.z, end)); c++) {
                for (const i of cells[c] || []) {
                    a.fromArray(pos, i);
                    e1.fromArray(pos, i + 3).sub(a);
                    e2.fromArray(pos, i + 6).sub(a);
                    p.crossVectors(dir, e2);
                    const det = e1.dot(p);
                    if (Math.abs(det) < 1e-9) {
                        continue;
                    }
                    t0.subVectors(from, a);
                    const u = t0.dot(p) / det;
                    const v = dir.dot(q.crossVectors(t0, e1)) / det;
                    const t = e2.dot(q) / det;
                    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 && t > 0 && t < (best ? best.t : far)) {
                        const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
                        best = { t, n: n.dot(dir) > 0 ? n.negate() : n };
                    }
                }
            }
            return best;
        };
    },

    // Where every mushroom stands: the groups of the list, and little ones round each. Whoever stands too near a wall
    // moves away from it. Returns [x, foot, z, size, colour].
    grow(rock, ground, giants) {
        const clear = (x, z, gap) => !this.PATH.concat(this.OUT).some((p, i, all) => {
            const q = all[i + 1] || p;
            const [dx, dz] = [q[0] - p[0], q[1] - p[1]];
            const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1)));
            return i !== this.PATH.length - 1 && Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < gap;
        });
        const list = this.SHROOMS.map(S => S.slice());
        this.SHROOMS.forEach(([x, z, s, c], i) => {
            for (let j = 0; j < (s > 0.75 ? 3 : 2); j++) {
                const a = i * 2.4 + j * 2.2;
                const d = s * 0.95 + 0.3 + j * 0.28;
                const [px, pz] = [x + Math.sin(a) * d, z + Math.cos(a) * d];
                if (clear(px, pz, 1.05) && !this.POOLS.some(P => this.out(P, px, pz) < 1.22) && Math.hypot(px - this.AT[0], pz - this.AT[1]) > 4) {
                    list.push([px, pz, Math.max(0.24, s * (0.34 + (i * 3 + j * 5) % 4 * 0.07)), c]);
                }
            }
        });
        const from = new THREE.Vector3();
        const dir = new THREE.Vector3();
        return list.map(([x, z, s, c]) => {
            const half = 60 / 64 * s + 0.12;
            // Inside first: some are meant to stand right at the wall, and the rock bulges.
            for (let i = 0; i < 40; i++) {
                const [l, r] = this.span(z);
                const way = (l + r) / 2 - x;
                if (!rock(from.set(x, 0.3 + s * 0.6, z), dir.set(Math.sign(way), 0, 0), Math.abs(way)) && ground(from.set(x, 1, z), dir.set(0, -1, 0), 2)) {
                    break;
                }
                x += Math.sign(way) * 0.2;
            }
            for (let turn = 0; turn < 5; turn++) {
                let moved = 0;
                for (let k = 0; k < 8; k++) {
                    dir.set(Math.sin(k * Math.PI / 4), 0, Math.cos(k * Math.PI / 4));
                    for (const y of [0.15, s * 1, s * 1.9]) {
                        const hit = rock(from.set(x, y, z), dir, half);
                        if (hit) {
                            x -= dir.x * (half - hit.t) * 0.7;
                            z -= dir.z * (half - hit.t) * 0.7;
                            moved++;
                        }
                    }
                }
                // Nor in a giant's stalk.
                for (const [gx, gz, , r, color] of giants) {
                    const d = Math.hypot(x - gx, z - gz) || 1;
                    const gap = this.CAPS[color].fat[0] * r + half * 0.6 - d;
                    if (gap > 0) {
                        x += (x - gx) / d * gap;
                        z += (z - gz) / d * gap;
                        moved++;
                    }
                }
                if (!moved) {
                    break;
                }
            }
            // Its foot goes as deep as the lowest ground under it.
            let foot = 0;
            dir.set(0, -1, 0);
            for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const hit = ground(from.set(x + dx * half * 0.7, 1, z + dz * half * 0.7), dir, 2);
                foot = Math.min(foot, hit ? 1 - hit.t : 0);
            }
            return [x, foot - 0.05, z, s, c];
        });
    },

    // Mushrooms on a wall: two or three of different sizes. Each stalk comes out of the rock, wherever that is, and bends
    // up to the light.
    shelf(k, rock, side, z, y, s, color, i) {
        const n = 5;
        const C = this.CAPS[color];
        const white = new THREE.Color(0xffffff);
        const [l, r] = this.span(z);
        const put = (name, u, v) => {
            const [sx, sy, sw, sh] = this.spot(name, color);
            return HideoutKit.spot('cave', sx + 0.4 + u * (sw - 0.8), sy + sh - 0.4 - v * (sh - 0.8));
        };
        const spread = [[[0, 0, 1], [0.8, 0.46, 0.62], [-0.72, -0.3, 0.48]], [[0.1, 0.1, 0.9], [-0.76, 0.5, 0.66]], [[-0.1, -0.1, 1.05], [0.4, 0.84, 0.55], [0.95, -0.2, 0.44]]][i % 3];
        spread.forEach(([dz, dy, size], j) => {
            const from = new THREE.Vector3((l + r) / 2, y + dy * s, z + dz * s);
            const dir = new THREE.Vector3(side, 0, 0);
            const hit = rock(from, dir, 20);
            if (!hit) {
                return;
            }
            const out = hit.n.setY(0).normalize();
            const along = new THREE.Vector3(out.z, 0, -out.x);
            const R = 0.52 * s * size;
            const root = from.addScaledVector(dir, hit.t);
            const sway = Math.sin(i * 2.3 + j * 1.9) * 0.4;
            // Out of the rock, along, and up: [out, up, along, thickness] in radii of the cap.
            const way = [[-0.45, -0.34, 0, 0.3], [0.5, -0.12, sway * 0.5, 0.2], [0.98, 0.62 + (j % 2) * 0.2, sway, 0.15]];
            const spot = ([o, u, a]) => root.clone().addScaledVector(out, o * R).addScaledVector(along, a * R).setY(root.y + u * R);
            k.weave('cave', 4, 2, (i, t) => {
                const a = i / 4 * Math.PI * 2;
                const fat = way[t][3] * R;
                // Round the way it runs: upright in the wall, flat on top.
                const lie = [0, 0.6, 1][t];
                return spot(way[t]).addScaledVector(along, Math.sin(a) * fat).addScaledVector(out, Math.cos(a) * fat * lie).setY(root.y + way[t][1] * R - Math.cos(a) * fat * (1 - lie));
            }, (i, t) => put('stalk', i / 4, t / 2), white, { shade: 0.95 });
            const top = spot(way[2]);
            const at = (i, rad, up) => {
                const a = i % n / n * Math.PI * 2 + j;
                const far = R * rad * (1 + Math.sin(i % n * 2.6 + j * 2 + z) * 0.13);
                return new THREE.Vector3(top.x + Math.sin(a) * far, top.y + R * (up + Math.sin(i % n * 1.9 + z + j) * 0.09 * rad), top.z + Math.cos(a) * far);
            };
            const last = C.cap.length - 1;
            const cap = [C.cap[0], C.cap[last > 3 ? 2 : 1], C.cap[last]];
            const start = ((i * 0.37 + j * 0.29) % 1) * 0.4;
            // The cap sits on the stalk's end, whatever its shape.
            const sit = -C.under[C.under.length - 1][1] * (color === 'orange' ? 0.55 : 0.6);
            k.weave('cave', n, 2, (i, t) => at(i, cap[t][0], cap[t][1] + sit), (i, t) => put('cap', start + Math.abs(i - n / 2) / n * 0.9, t / 2), white, { shade: 1.05 });
            k.weave('cave', n, 1, (i, t) => at(n - i, t ? 0.1 : cap[0][0], (t ? -0.02 : cap[0][1] + sit)), (i, t) => {
                const a = i / n * Math.PI * 2;
                return put('gills', 0.5 + Math.sin(a) * 0.47 * (1 - t), 0.5 + Math.cos(a) * 0.47 * (1 - t));
            }, white, { own: 1.15 });
        });
    },

    // A stone of the path: a flat block sunk into the ground, seven crooked corners.
    slab(k, name, x, y, z, yaw, s, i) {
        const [sx, sy, sw, sh] = this.ONCE[name];
        const n = 7;
        const at = (j, out, up) => {
            const a = j % n / n * Math.PI * 2;
            const far = out * s * (1 + Math.sin(j % n * 2.7 + i * 1.9) * 0.1);
            const [px, pz] = [Math.sin(a) * far * 0.54, Math.cos(a) * far * 0.41];
            return new THREE.Vector3(x + px * Math.cos(yaw) + pz * Math.sin(yaw), y + up + Math.sin(j % n * 1.7 + i) * 0.012, z - px * Math.sin(yaw) + pz * Math.cos(yaw));
        };
        const uv = (j, out) => HideoutKit.spot('cave', sx + sw * (0.5 + Math.sin(j / n * Math.PI * 2) * out), sy + sh * (0.5 + Math.cos(j / n * Math.PI * 2) * out));
        const white = new THREE.Color(0xffffff);
        k.weave('cave', n, 1, (j, t) => t ? at(j, 0.9, 0.055) : at(j, 1.04, -0.17), (j, t) => uv(j, t ? 0.44 : 0.495), white, { glow: 0.07 });
        const mid = new THREE.Vector3(x, y + 0.065, z);
        for (let j = 0; j < n; j++) {
            k.tri('cave', [mid, at(j, 0.9, 0.055), at(j + 1, 0.9, 0.055)], [HideoutKit.spot('cave', sx + sw / 2, sy + sh / 2), uv(j, 0.44), uv(j + 1, 0.44)], white, { glow: 0.2 });
        }
    },

    // x, y, z, reach, strength, colour.
    lights() {
        const of = c => this.HUES[c].light;
        const list = [];
        for (const [x, z, s, c] of this.SHROOMS) {
            list.push([x, 1.1 * s, z, 0.95 + s * 0.85, 1.9, of(c)]);
        }
        for (const [x, z, h, r, c] of this.GIANTS) {
            list.push([x, h * 0.7, z, r * 1.3, 2.4, of(c)]);
            list.push([x, h + r * 0.9, z, r * 0.9, 0.9, of(c)]);
        }
        for (const [x, z, s, c] of this.VINES) {
            list.push([x, Math.max(1.5, this.roof(x, z) - 1.6 * s), z, 0.8 + s * 0.6, 0.9, of(c)]);
        }
        for (const [side, z, y, s, c] of this.SHELVES) {
            list.push([this.side(z, y, side) - side * 0.7, y + 0.2, z, 0.6 + s * 0.6, 1.5, of(c)]);
        }
        for (const [x, z, w] of this.POOLS) {
            list.push([x, 0.7, z, w * 0.95, 1.3, this.TEAL]);
        }
        // The path, and the gold round the pedestal.
        for (const [x, z] of this.walk(this.PATH, 2.1).concat(this.walk(this.OUT, 2.6))) {
            list.push([x, 0.7, z, 0.9, 0.65, 0x9fe8ff]);
        }
        list.push([this.AT[0], 3, this.AT[1], 2.5, 1.5, 0xffcf6a], [this.AT[0], 1, this.AT[1], 1.4, 1, 0xffedb0]);
        return list.map(([x, y, z, r, s, c]) => ({ at: new THREE.Vector3(x, y, z), r, s, c: new THREE.Color(c) }));
    },

    build(b, node) {
        const k = new HollowKit(b, this.lights());
        const low = DETAIL.enemies === 'potato';
        const white = new THREE.Color(0xffffff);
        // Rock and floor, one sheet each, with the walls pushed about.
        const [z0, z1] = [this.SHAPE[0][0], -24.5];
        const rows = low ? 32 : 39;
        const nu = low ? 24 : 31;
        const z = j => z0 + (z1 - z0) * j / rows;
        // How far round the walls it is at every row, and how far along them from the first one, so the stones of the
        // picture are the same size all over.
        const round = [];
        const along = [0];
        for (let j = 0; j <= rows; j++) {
            let d = 0;
            for (let i = 0; i < 24; i++) {
                const [a, c] = [this.arch(z(j), i / 24), this.arch(z(j), (i + 1) / 24)];
                d += Math.hypot(a[0] - c[0], a[1] - c[1]);
            }
            round.push(d);
            if (j) {
                const [a, c] = [this.span(z(j - 1)), this.span(z(j))];
                along.push(along[j - 1] + Math.hypot(z(j) - z(j - 1), (Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) + Math.abs(a[2] - c[2])) / 3));
            }
        }
        // Behind the way out it is black (`HollowKit.light`), which the background is too.
        const unseen = pts => pts.every(p => p.z < -21.1);
        k.weave('rock', nu, rows, (i, j) => {
            const [x, y] = this.arch(z(j), i / nu);
            // Lumps in the big hall, calm where it is narrow.
            return k.push(new THREE.Vector3(x, i % nu ? y : -0.5, z(j)), Math.min(0.75, this.span(z(j))[2] * 0.09));
        }, (i, j) => [(i / nu - 0.5) * round[j] / 2, along[j] / 2], white, { warp: 1, skip: unseen });
        const across = low ? 11 : 15;
        k.weave('dirt', across, rows, (i, j) => {
            const [l, r] = this.span(z(j));
            const p = k.push(new THREE.Vector3(l - 0.6 + (r - l + 1.2) * i / across, -0.06, z(j)), 0.09);
            for (const P of this.POOLS) {
                // No floor where the water is: it ends at the edge.
                const e = this.out(P, p.x, p.z);
                if (e < 1) {
                    p.x = P[0] + (p.x - P[0]) / e;
                    p.z = P[1] + (p.z - P[1]) / e;
                }
            }
            return p;
        }, (i, j) => {
            const [l, r] = this.span(z(j));
            return [(l + (r - l) * i / across) / 2, z(j) / 2];
        }, white, { warp: 1, skip: pts => unseen(pts) || pts.every(p => Math.hypot(p.x - this.AT[0], p.z - this.AT[1]) < 3.1) || this.POOLS.some(P => pts.every(p => this.out(P, p.x, p.z) < 1.02)) });
        const rock = this.caster(k.parts.rock.pos);
        const ground = this.caster(k.parts.dirt.pos);
        k.ray(0, -1.5, 0, 34, 0.5, 48, 0x3a3540);
        k.ray(0, -0.5, 14, 34, 0.5, 18, 0x3a3540);
        this.walls(b);

        // Two stones abreast, never quite in line.
        const down = new THREE.Vector3(0, -1, 0);
        let laid = 0;
        const stone = (pts, gap) => this.walk(pts, gap).forEach(([x, z, way], i) => {
            const off = (i % 2 ? 0.34 : -0.34) + Math.sin(i * 4.1) * 0.12;
            const [px, pz] = [x + Math.cos(way) * off, z - Math.sin(way) * off];
            const hit = ground(new THREE.Vector3(px, 1, pz), down, 2);
            this.slab(k, 'stone-' + (1 + (i * 2 + Math.floor(i / 3)) % 3), px, Math.min(0, hit ? 1 - hit.t : 0), pz, way + Math.sin(i * 9) * 0.7, 0.9 + Math.sin(i * 5.3) * 0.17, laid++);
        });
        stone(this.PATH, 0.56);
        stone(this.OUT, 0.62);

        const stood = this.GIANTS.map(G => this.giant(k, rock, ...G));
        const grown = this.grow(rock, ground, stood);
        grown.forEach(([x, foot, z, s, c], i) => {
            const small = s < 0.45 && this.HUES[c].small;
            k.cross(small ? this.ONCE[small] : this.spot('kind', c), x, foot, z, Math.sin(i * 7.7) * 0.9, small ? s * 1.25 : s, i % 3 === 1);
        });
        const up = new THREE.Vector3(0, 1, 0);
        const hung = this.VINES.map(([x, z, s, c]) => {
            // As high as the roof is anywhere over them, so that none ends in the air.
            const top = Math.max(...[[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].map(([dx, dz]) => {
                const hit = rock(new THREE.Vector3(x + dx * s, 1, z + dz * s), up, 20);
                return hit ? 1 + hit.t : this.roof(x, z);
            }));
            return [x, top + 0.06 - 72 / 32 * s, z, s, c];
        });
        hung.forEach(([x, y, z, s, c], i) => k.cross(this.spot('vines', c), x, y, z, i * 1.1, s, i % 2 > 0));
        this.SHELVES.forEach(([side, z, y, s, c], i) => this.shelf(k, rock, side, z, y, s, c, i));
        const mark = k.parts.cave.pos.length;
        this.pedestal(b, k);
        const steps = k.parts.cave.pos.slice(mark);
        const heaps = this.gold(b, k);
        // Somebody went for a swim: their things by the water.
        this.things(k, -3.9, -0.03, 0.5, 0.75);
        this.bucket(k);
        this.pools(k);
        const root = this.crown(k, rock);
        // Everything that goo can stick to.
        const solid = this.caster(k.parts.rock.pos.concat(k.parts.dirt.pos, steps));
        b.hollow = this.scene(b, k.finish(), node, grown, hung, stood);
        b.hollow.solid = solid;
        b.hollow.root = root;
        b.hollow.heaps = heaps;
        b.dip = (x, z) => this.depth(x, z);

        b.door = new RootDoor(b, this.GATE[0], this.GATE[1]);
        b.spawn = { x: 2.1, z: 18.7, yaw: -0.25 };
        b.bounds = { W: 16, L: 20, H: 14 };
        b.background = 0x04050b;
        b.fog = new THREE.Fog(b.background, 14, 58);
    },

    spot(name, color) {
        const [x, y, w, h] = this.DRAWN[name];
        return [x, y + Object.keys(this.HUES).indexOf(color) * this.ROW, w, h];
    },

    // What stops the player: boxes along both walls, as long as the wall runs nearly straight, and the low roofs.
    walls(b) {
        for (const side of [-1, 1]) {
            const x = z => this.side(z, Math.min(1.7, this.span(z)[2] * 0.5), side) - side * 0.45;
            const inner = (from, to) => Math.min(...[0, 0.5, 1].map(t => side * x(from + (to - from) * t)));
            let from = 21;
            while (from > -23) {
                let to = from - 1;
                while (to > -23 && from - to < 7 && Math.abs(x(to - 0.5) - x(from)) < 0.7) {
                    to -= 0.5;
                }
                b.solid(side * (inner(from, to) + 1.5), 0, (from + to) / 2, 3, 14, from - to);
                from = to;
            }
        }
        b.solid(2, 0, 21.2, 8, 5, 1.6);
        b.solid(2.4, 3.1, 15.9, 8, 3, 9.6);
        b.solid(-0.4, 3.3, -19, 6, 3, 6);
        b.solid(-0.4, 0, -23.4, 6, 5, 1);
    },

    // A mushroom as tall as a house, built the way its colour grows (`CAPS`), in flat sides that wear the drawings.
    // It moves off the rock until nothing of it touches, and returns where it stands.
    giant(k, rock, x0, z0, h, r, color) {
        let [x, z] = [x0, z0];
        const low = DETAIL.enemies === 'potato';
        const C = this.CAPS[color];
        const n = low ? 9 : 11;
        const white = new THREE.Color(0xffffff);
        const bend = (x0 > 0 ? -1 : 1) * r * 0.2;
        const mid = y => x + bend * Math.sin(y / h * 2.6);
        const put = ([sx, sy, sw, sh], u, v) => HideoutKit.spot('cave', sx + 0.4 + u * (sw - 0.8), sy + sh - 0.4 - v * (sh - 0.8));
        const skin = name => this.spot(name, color);
        const [often, rise, far] = C.wave;
        // A point of the cap, `out` and `up` in its radii; the further out, the more it is out of shape.
        const at = (i, out, up) => {
            const a = i / n * Math.PI * 2;
            const k = out * r * (1 + (Math.sin(a * often + x0) * far + Math.sin(a * 2 + z0) * 0.05) * out);
            const over = C.lean * r * Math.max(0, up + 0.2) ** 1.5;
            // A funnel goes on from its stalk, wherever that has bent to.
            const on = C.funnel ? mid(h + r * up) : mid(h);
            return new THREE.Vector3(on + Math.sin(a) * k + over * Math.sin(z0), h + r * (up + Math.sin(a * often + z0 * 1.7) * rise * out * out + Math.sin(a + x0) * 0.05 * out), z + Math.cos(a) * k + over * Math.cos(z0));
        };
        const sides = low ? 5 : 7;
        const fat = C.fat;
        const top = h + (C.under[C.under.length - 1][1] + (C.funnel ? 0.3 : 0)) * r + 0.05;
        const stalk = (i, j) => {
            const y = j / (fat.length - 1) * top;
            const a = i / sides * Math.PI * 2;
            const k = fat[j] * r * (1 + Math.sin(i % sides * 2.2 + j * 1.3) * 0.09);
            return new THREE.Vector3(mid(y) + Math.sin(a) * k, y - (j ? 0 : 0.16), z + Math.cos(a) * k);
        };
        const dir = new THREE.Vector3();
        for (let turn = 0; turn < 16; turn++) {
            let [far, px, pz] = [0, 0, 0];
            const feel = p => {
                const from = new THREE.Vector3(mid(Math.min(p.y, h)), p.y, z);
                const d = dir.set(p.x - from.x, 0, p.z - from.z).length() + 0.25;
                const hit = d > 0.3 && p.y > 0.2 && rock(from, dir.normalize(), d);
                if (hit && d - hit.t > far) {
                    far = d - hit.t;
                    [px, pz] = [-dir.x * far, -dir.z * far];
                }
            };
            for (let i = 0; i < n; i++) {
                C.cap.concat(C.under).forEach(q => feel(at(i, ...q)));
                fat.forEach((f, j) => feel(stalk(i % sides, j)));
            }
            if (!far) {
                break;
            }
            x += px * 0.8;
            z += pz * 0.8;
        }
        k.weave('cave', sides, fat.length - 1, stalk, (i, j) => put(skin('stalk'), i / sides, j / (fat.length - 1)), white, { shade: 0.85 });
        k.weave('cave', n, C.cap.length - 1, (i, j) => at(i, ...C.cap[j]), (i, j) => {
            const u = i / n * 2;
            return put(skin('cap'), u <= 1 ? u : 2 - u, j / (C.cap.length - 1));       // round it twice, there and back
        }, white, { shade: 1 });
        for (let t = 0; t + 1 < C.under.length; t++) {
            k.weave('cave', n, 1, (i, j) => at(-i, ...C.under[t + j]), (i, j) => {
                const [a, out] = [i / n * Math.PI * 2, C.under[t + j][0] / C.under[0][0]];
                return put(skin('gills'), 0.5 + Math.sin(a) * 0.49 * out, 0.5 + Math.cos(a) * 0.49 * out);
            }, white, { own: 1.18 - t * (C.funnel ? 0.05 : 0.2) });
        }
        if (C.skirt) {
            const y = top * 0.68;
            k.weave('cave', n, 1, (i, j) => {
                const a = i / n * Math.PI * 2;
                const out = r * (j ? 0.1 : 0.3 + Math.sin(i % n * 2.9) * 0.05);
                return new THREE.Vector3(mid(y) + Math.sin(a) * out, y - (j ? 0 : r * (0.2 + Math.sin(i % n * 4.3) * 0.08)), z + Math.cos(a) * out);
            }, (i, j) => put(skin('cap'), i / n, j ? 0.7 : 0.02), white, { shade: 1 });
        }
        k.solid(x + bend * 0.2, 0, z, r * 0.36, h, r * 0.36, 0x4a4a78);
        return [x, z, h, r, color];
    },

    // Two round steps of stone, and a golden crown of a bowl with jewels in it.
    pedestal(b, k) {
        const [x, z] = this.AT;
        const white = new THREE.Color(0xffffff);
        // The steps: up, in, up, in. Seen from above the rock lies flat, the sides wear drawn stones.
        const edge = [[3.75, -0.14], [3.45, 0.42], [2.55, 0.44], [2.36, 0.86], [0.2, 0.86]];
        const m = 14;
        const step = (i, [r, y], j) => {
            const a = i / m * Math.PI * 2;
            const k = r * (1 + Math.sin(i % m * 2.7 + (j > 1 ? 2 : 0)) * 0.035);
            return new THREE.Vector3(x + Math.sin(a) * k, y + (y > 0 && y < 0.8 ? Math.sin(i % m * 1.9) * 0.03 : 0), z + Math.cos(a) * k);
        };
        const put = (name, u, v) => {
            const [sx, sy, sw, sh] = this.ONCE[name];
            return HideoutKit.spot('cave', sx + 0.3 + u * (sw - 0.6), sy + sh - 0.3 - v * (sh - 0.6));
        };
        for (let j = 0; j < 4; j++) {
            const flat = j % 2;
            k.weave(flat ? 'rock' : 'cave', m, 1, (i, t) => step(i, edge[j + t], j + t), (i, t) => {
                const p = step(i, edge[j + t], j + t);
                return flat ? [p.x / 2, -p.z / 2] : put('steps', (i + j / 2) % 2, t);
            }, flat ? new THREE.Color(0xfff0dc) : white, flat ? {} : { glow: 0.12 });
        }
        // Underfoot it is one smooth slope, so the view does not jump at the steps.
        const R = 4.15;
        b.ramp(x - R, x + R, z - R, z + R, { axis: 'round', x, z, start: R, k: 0.47, top: 0.86 });
        k.ray(x, 0, z, 5, 0.42, 5, 0x5f5b60);
        k.ray(x, 0.42, z, 3.4, 0.44, 3.4, 0x5f5b60);
        // From the foot up: how wide, how high, where in the picture (`pedestal`). Every second corner sticks out at the toes and
        // stands up at the rim, which makes it a crown.
        const n = 12;
        const shape = [[0.7, 0.8, 0], [0.43, 1, 0.106], [0.22, 1.2, 0.231], [0.21, 1.34, 0.294], [0.39, 1.42, 0.35], [0.39, 1.64, 0.5], [0.22, 1.72, 0.556],
            [0.27, 1.82, 0.625], [0.81, 1.98, 0.8625], [0.89, this.TOP + 0.05, 1]];
        const ring = (i, [r, y], j) => {
            const a = i / n * Math.PI * 2;
            const out = i % 2 ? 1 : -1;
            const k = r * (1 + out * (j ? j > 7 ? 0.05 : 0 : 0.17) + Math.sin(a * 3 + 1) * 0.04 + Math.sin(a * 2 + y * 2) * 0.04);
            return new THREE.Vector3(x + Math.sin(a) * k + Math.sin(y * 3.4) * 0.05, y + (j === 9 ? out * 0.06 + Math.sin(a * 2 + 1) * 0.02 : 0), z + Math.cos(a) * k + Math.sin(y * 2.3) * 0.04);
        };
        // The picture goes round the foot once; round the bowl it goes there and back, so it is not squeezed.
        const around = i => 1 - Math.abs(1 - i / 6);
        const mark = k.parts.cave.pos.length;
        for (const [from, to] of [[0, 7], [7, 9]]) {
            k.weave('cave', n, to - from, (i, j) => ring(i, shape[from + j], from + j), (i, j) => put('pedestal', to > 7 ? around(i) : i / n, shape[from + j][2]), white, { shade: 0.95 });
        }
        k.weave('cave', n, 1, (i, j) => j ? new THREE.Vector3(x, this.TOP - 0.02, z) : ring(i, shape[9], 9), (i, j) => {
            const a = i / n * Math.PI * 2;
            return put('table', 0.5 + Math.sin(a) * 0.48 * (1 - j), 0.5 + Math.cos(a) * 0.48 * (1 - j));
        }, white, { own: 1.05 });
        // The jewels (`jewels`, three by two): each lies square on the face under it, so it looks as it was drawn, and is lifted
        // until no part of it is under the gold. [which one, how far round, how high, half its size]
        const gold = this.caster(k.parts.cave.pos.slice(mark));
        const rim = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
        const jewel = (pic, i0, y0, size) => {
            const a = i0 / n * Math.PI * 2;
            const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
            const hit = gold(new THREE.Vector3(x, y0, z).addScaledVector(out, 2), out.clone().negate(), 2);
            const mid = new THREE.Vector3(x, y0, z).addScaledVector(out, 2 - hit.t);
            // The way the gold faces there, evened out over the jewel's width.
            const face = new THREE.Vector3();
            for (const [u, v] of rim.concat([[0, 0]])) {
                const from = mid.clone().addScaledVector(hit.n, 0.3).add(new THREE.Vector3(out.z * u, 0, -out.x * u).multiplyScalar(size * 0.7));
                const at = gold(from.setY(from.y + v * size * 0.7), hit.n.clone().negate(), 0.6);
                face.add(at ? at.n : hit.n);
            }
            face.normalize();
            const right = new THREE.Vector3(0, 1, 0).cross(face).normalize();
            const up = face.clone().cross(right);
            const back = face.clone().negate();
            const at = (u, v) => mid.clone().addScaledVector(right, u * size).addScaledVector(up, v * size);
            let lift = 0;
            for (let u = -1; u <= 1; u += 0.25) {
                for (let v = -1; v <= 1; v += 0.25) {
                    const over = gold(at(u, v).addScaledVector(face, 0.3), back, 0.6);
                    lift = Math.max(lift, over ? 0.3 - over.t : 0);
                }
            }
            k.weave('cave', 8, 1, (i, tip) => at(...(tip ? [0, 0] : rim[i % 8])).addScaledVector(face, lift + (tip ? 0.03 : 0.006)), (i, tip) => {
                const [u, v] = tip ? [0, 0] : rim[i % 8];
                return put('jewels', (pic % 3 + 0.5 + u * 0.43) / 3, (1.5 - Math.floor(pic / 3) + v * 0.43) / 2);
            }, white, { own: 1 });
        };
        [3, 4, 5, 0, 1, 2].forEach((pic, i) => jewel(pic, 0.5 + i * 2, 2.09, 0.105));
        [0, 1, 2, 3].forEach((pic, i) => jewel(pic, 1.5 + i * 3, 1.53, 0.1));
        [5, 4, 0].forEach((pic, i) => jewel(pic, 3.5 + i * 4, 0.935, 0.1));
        k.solid(x, 0.8, z, 1.1, this.TOP - 0.8, 1.1, 0xb8862a);
    },

    // What the plant has dropped over the years: coins that rolled away, and heaps. Those are flat pictures that turn to the
    // player, like the man by the fire in the start room. Returns them.
    gold(b, k) {
        const [px, pz] = this.AT;
        const floor = 0.86;
        const at = (name, u, v) => {
            const [x, y, w, h] = this.ONCE[name];
            return HideoutKit.spot('cave', x + 0.3 + u * (w - 0.6), y + h - 0.3 - v * (h - 0.6));
        };
        for (const [x, z, a] of this.COINS) {
            k.weave('cave', 1, 1, (i, j) => {
                const [u, v] = [(i - 0.5) * 1.15, (0.5 - j) * 0.77];
                return new THREE.Vector3(px + x + u * Math.cos(a) + v * Math.sin(a), floor + 0.012, pz + z - u * Math.sin(a) + v * Math.cos(a));
            }, (i, j) => at('gold-coins', i, j), new THREE.Color(0xffffff), { own: 0.95 });
        }
        return this.HEAPS.map(([name, x, z, w]) => {
            const h = w * this.ONCE[name][3] / this.ONCE[name][2];
            const m = Hideout.pic(b, '', w, h, px + x, floor + h / 2 - 0.02, pz + z, false, this.texture('cave'));
            const uv = m.geometry.attributes.uv;
            for (let i = 0; i < 4; i++) {
                uv.setXY(i, ...at(name, uv.getX(i), uv.getY(i)));
            }
            return m;
        });
    },

    // Water: a bowl of rock that gets darker and bluer the deeper it is, light from the ripples moving on its floor, and
    // the ripples themselves on top. The sheet between them (`sheet`) is what makes it look wet.
    pools(k) {
        const n = DETAIL.enemies === 'potato' ? 14 : 17;
        const white = new THREE.Color(0xffffff);
        for (const P of this.POOLS) {
            const at = (i, e, y) => {
                const a = i % n / n * Math.PI * 2;
                const s = this.shore(P, a) * e;
                return new THREE.Vector3(P[0] + Math.sin(a) * s * P[2], y, P[1] + Math.cos(a) * s * P[3]);
            };
            const bed = e => -1.35 * (1 - e * e * e) - 0.05;      // it looks deeper than it is to wade through
            const lay = (mat, rings, tint, o, size = 2) => k.weave(mat, n, 1, (i, t) => at(i, ...rings[t]), (i, t) => {
                const p = at(i, ...rings[t]);
                return [p.x / size, p.z / size];
            }, new THREE.Color(tint), o);
            // The bank: a lip of stones round it, in the light of the cave.
            const lip = i => 0.06 + Math.sin(i % n * 2.3 + P[0]) * 0.055;
            k.weave('rock', n, 2, (i, t) => at(i, [1.2, 1.08, 0.97][t], [-0.16, lip(i), -0.12][t]), (i, t) => [i / n * 9, t * 0.4], white, { glow: 0.06 });
            lay('rock', [[0.97, -0.12], [0.82, bed(0.82)]], 0x9ffff0, { own: 1.05 });
            lay('rock', [[0.82, bed(0.82)], [0.5, bed(0.5)]], 0x2f9fc0, { own: 0.55 });
            lay('rock', [[0.5, bed(0.5)], [0.01, bed(0)]], 0x173f8c, { own: 0.34 });
            lay('pool', [[0.86, -0.42], [0.01, -0.8]], 0x5fc0ff, { own: 0.34 }, 3.1);
            lay('pool', [[0.985, -0.09], [0.6, -0.09]], white, { own: 0.95 });
            lay('pool', [[0.6, -0.09], [0.01, -0.09]], white, { own: 0.75 });
        }
    },

    sheet(b) {
        const pos = [];
        const n = 24;
        for (const P of this.POOLS) {
            const at = i => {
                const a = i / n * Math.PI * 2;
                return [P[0] + Math.sin(a) * this.shore(P, a) * 0.99 * P[2], -0.1, P[1] + Math.cos(a) * this.shore(P, a) * 0.99 * P[3]];
            };
            for (let i = 0; i < n; i++) {
                pos.push(P[0], -0.1, P[1], ...at(i), ...at(i + 1));
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x17b3a6, transparent: true, opacity: 0.2, depthWrite: false }));
        m.raycast = () => {};
        b.group.add(m);
    },

    // What moves: the glows, the spores in the air, the water, the plant and the item.
    scene(b, made, node, grown, hung, stood) {
        const points = (list, colors, o) => {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3));
            g.setAttribute('color', new THREE.Float32BufferAttribute(colors.flatMap(c => new THREE.Color(c).toArray()), 3));
            const p = new THREE.Points(g, new THREE.PointsMaterial(Object.assign({ fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true }, o)));
            p.raycast = () => {};
            p.frustumCulled = false;
            b.group.add(p);
            return p;
        };
        const glow = Hideout.texture('glow');
        const of = c => this.HUES[c].light;
        const [px, pz] = this.AT;
        const spores = [];
        for (let i = 0; i < 90; i++) {
            const [x, z] = this.SHROOMS[i % this.SHROOMS.length];
            spores.push([x + Math.random() * 1.6 - 0.8, Math.random() * 2.4, z + Math.random() * 1.6 - 0.8]);
        }
        const h = {
            key: node.layer + ':' + node.index,
            mouth: new THREE.Vector3(px, 8, pz),    // where the plant's lips are
            t: 0,
            step: 0,
            wake: -1,           // seconds since somebody came near; -1: asleep
            gone: 0,            // seconds since this player took the item
            sore: 0,            // how much it has been shot
            felt: -9,           // when the last shot was
            pop: this.popped[node.layer + ':' + node.index] ? 99 : -1,      // seconds since it had enough; -1: not yet
            goo: [],            // the pieces it burst into
            jolt: [0, 0, 0, 0], // how far a shot has swung it (x, z) and how fast it swings
            wet: {},            // player id -> where they were in the water
            ring: 0,
            rung: [],           // the rings on the water: { x, z, t, s }
            beat: 0,
            water: made.pool,
            lamps: points(this.SHROOMS.map((S, i) => [grown[i][0], S[2] * 1.2, grown[i][2]]).concat(hung.map(([x, y, z, s]) => [x, y + 0.7 * s, z])),
                this.SHROOMS.concat(this.VINES).map(S => of(S[3])), { size: 3, map: glow, opacity: 0.62 }),
            big: points(stood.map(([x, z, H]) => [x, H, z]), this.GIANTS.map(G => of(G[4])), { size: 9, map: glow, opacity: 0.42 }),
            spores: points(spores, spores.map((s, i) => of(this.SHROOMS[i % this.SHROOMS.length][3])), { size: 0.045 })
        };
        h.base = h.lamps.geometry.attributes.color.array.slice();
        Object.assign(h, this.plant(b, h));
        this.sheet(b);
        // Rings that feet leave on the water.
        h.rings = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.texture('ripple'), alphaTest: 0.5 }), 12);
        h.rings.raycast = () => {};
        h.rings.frustumCulled = false;
        for (let i = 0; i < 12; i++) {
            h.rings.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
        }
        b.group.add(h.rings);
        // Goo: each piece has a place in all three, and shows in one.
        h.goos = ['goo-1', 'goo-2', 'goo-3'].map(n => {
            const [x, y, w, t] = this.ONCE[n];
            const g = new THREE.PlaneGeometry(w / t, 1);
            const uv = g.attributes.uv;
            for (let i = 0; i < 4; i++) {
                uv.setXY(i, ...HideoutKit.spot('cave', x + 0.3 + uv.getX(i) * (w - 0.6), y + t - 0.3 - uv.getY(i) * (t - 0.6)));
            }
            const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: this.texture('cave'), alphaTest: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), this.GOO);
            m.raycast = () => {};
            m.frustumCulled = false;
            m.visible = false;
            for (let i = 0; i < this.GOO; i++) {
                m.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
            }
            b.group.add(m);
            return m;
        });
        if (h.pop > 0) {
            h.wake = this.BEATS.shut;
        }
        h.item = this.offer(h.key, Players.local.id);
        const def = Items.get(h.item);
        const shape = Items.shape(h.item, 0);
        const s = Math.min(0.42, 0.8 / Math.max(shape.w, shape.h));
        h.half = shape.h * s / 2;
        h.pic = Hideout.pic(b, '', shape.w * s, shape.h * s, px, 0, pz, false, Shop.texture('media/items/' + h.item + '.png'));
        h.pic.visible = false;
        h.shine = Hideout.pic(b, '', 2.6, 2.6, px, this.TOP + 0.5, pz, true, glow);
        h.shine.material.color.set(CONFIG.items.rarities[def.rarity].color);
        h.shine.material.opacity = 0;
        // A pale light on the floor round the foot of the pedestal, so that it is easy to see. Flat: standing up it would cut through it.
        const pool = Hideout.pic(b, '', 4.4, 4.4, px, 0.89, pz, true, glow);
        pool.rotation.x = -Math.PI / 2;
        pool.material.color.setHex(0xffe6a0);
        pool.material.opacity = 0.5;
        return h;
    },

    // A backpack with a helmet on it and a pair of shoes: the picture in front and behind, plain walls in between that
    // take their colour from the edge of the picture next to them.
    things(k, x, y, z, yaw) {
        const [sx, sy, sw, sh] = this.ONCE['left-behind'];
        const white = new THREE.Color(0xffffff);
        const [wide, tall, deep] = [1.4, 1.01, 0.42];
        const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
        const at = (u, v, d) => new THREE.Vector3(x + (u - 0.5) * wide * c + d * s, y + (1 - v) * tall, z - (u - 0.5) * wide * s + d * c);
        const uv = (u, v) => HideoutKit.spot('cave', sx + 0.2 + u * (sw - 0.4), sy + 0.2 + v * (sh - 0.4));
        for (const d of [-deep / 2, deep / 2]) {
            k.weave('cave', 1, 1, (i, j) => at(i, 1 - j, d), (i, j) => uv(i, 1 - j), white, { own: d > 0 ? 0.75 : 0.6 });
        }
        this.THINGS.forEach((line, n) => {
            line.forEach((p, i) => {
                const q = line[(i + 1) % line.length];
                const tone = uv(...this.TONES[this.SIDES[n][i]]);
                // Lightest on top.
                const up = (q[0] - p[0]) / Math.hypot(q[0] - p[0], q[1] - p[1]);
                k.weave('cave', 1, 1, (a, b) => at(...(a ? q : p), (b - 0.5) * deep), () => tone, white, { own: 0.45 + 0.2 * up });
            });
        });
    },

    // The bucket: the whole picture, and across it only its body, so that it has one handle and one spout. That half is the
    // picture's left side and the same mirrored, cut off along the rim; they cross at the middle of the rim.
    bucket(k) {
        const [sx, sy, sw, sh] = this.ONCE['start/draw/bucket'];
        const [x, z, s] = this.BUCKET;
        const white = new THREE.Color(0xffffff);
        const mid = 0.48;
        const body = [[-1, 0, 0.34], [-0.644, 0.171, 0.235], [0, mid, 0.235], [0.644, 0.171, 0.235], [1, 0, 0.34]];
        const part = (yaw, cols, own) => k.weave('cave', cols.length - 1, 1, (i, j) => {
            const far = cols[i][0] * mid * sw / 32 * s;
            return new THREE.Vector3(x + Math.cos(yaw) * far, (j ? 1 - cols[i][2] : 0) * sh / 32 * s - 0.04, z - Math.sin(yaw) * far);
        }, (i, j) => HideoutKit.spot('cave', sx + cols[i][1] * sw, sy + (j ? cols[i][2] : 1) * sh), white, { both: true, own });
        part(0.5, [[-1, 0, 0], [(1 - mid) / mid, 1, 0]], 1.05);
        part(0.5 + Math.PI / 2, body, 0.95);
    },

    // Where it grows out of the roof: roots that hold on to the rock, and a ruff of leaves. Returns the place.
    crown(k, rock) {
        const white = new THREE.Color(0xffffff);
        const [px, pz] = this.AT;
        const up = new THREE.Vector3(0, 1, 0);
        const roof = (x, z) => {
            const hit = rock(new THREE.Vector3(x, 4, z), up, 20);
            return hit ? 4 + hit.t : this.roof(x, z);
        };
        const put = (name, u, v) => {
            const [x, y, w, h] = this.ONCE[name];
            return HideoutKit.spot('cave', x + 0.3 + u * (w - 0.6), y + h - 0.3 - v * (h - 0.6));
        };
        const top = roof(px, pz);
        // Way round, how far out, thickness, how far it winds sideways.
        for (const [way, len, fat, wind] of [[0.2, 2.5, 0.2, 0.5], [1.3, 1.7, 0.15, -0.4], [2.2, 2.8, 0.21, 0.3], [3.5, 2, 0.16, 0.6], [4.4, 2.6, 0.19, -0.5], [5.5, 1.8, 0.15, 0.35]]) {
            k.weave('cave', 3, 4, (i, j) => {
                const t = j / 4;
                const a = way + Math.sin(t * 3) * wind * 0.5;
                const out = 0.12 + t * len;
                const [x, z] = [px + Math.sin(a) * out, pz + Math.cos(a) * out];
                const r = fat * (1 - t * 0.75);
                // Off the stem below the roof, up to the rock, then along it and into it.
                const y = roof(x, z) - 1.15 * (1 - t) ** 3 - r * 0.5 + t * t * 0.12;
                const b = i / 3 * Math.PI * 2;
                return new THREE.Vector3(x + Math.cos(a) * Math.cos(b) * r, y + Math.sin(b) * r, z - Math.sin(a) * Math.cos(b) * r);
            }, (i, j) => put('plant-stem', i / 3, j % 2), white, { shade: 0.9 });
        }
        for (const [way, len, wide, hang] of [[0.8, 1.9, 1.3, 0.75], [1.8, 1.5, 1.05, 0.5], [2.9, 2.1, 1.4, 0.95], [4, 1.6, 1.15, 0.6], [5, 2, 1.25, 0.85], [6, 1.4, 1, 0.45]]) {
            const [c, s] = [Math.cos(way), Math.sin(way)];
            k.weave('cave', 3, 2, (i, j) => {
                const t = i / 3;
                const [out, side] = [0.12 + t * len, (j - 1) * wide / 2];
                const [x, z] = [px + s * out + c * side, pz + c * out - s * side];
                return new THREE.Vector3(x, roof(x, z) - 0.12 - 0.35 * (1 - t) - t * t * hang - (j === 1 ? 0 : 0.14), z);
            }, (i, j) => put('plant-leaf', i / 3, j / 2), white, { shade: 1 });
        }
        return new THREE.Vector3(px, top + 0.2, pz);
    },

    // The thing in the roof: a lopsided bulb with leaves and a mouth, all flat sides that wear drawings. `plant` hangs from
    // the joint under its stem, `JOINT` above its lips; `head` turns and squeezes below that; `lips` open and shut.
    JOINT: 3,
    BIG: 1.28,

    plant(b, h) {
        const low = DETAIL.enemies === 'potato';
        const white = new THREE.Color(0xffffff);
        const group = (parent, y) => {
            const g = new THREE.Group();
            g.position.y = y;
            parent.add(g);
            return g;
        };
        // A part of its own, so that it can move.
        const make = (g, draw) => {
            const k = new HollowKit({ group: g }, []);
            draw(k);
            k.finish();
            return g;
        };
        const put = (name, u, v) => {
            const [x, y, w, h] = this.ONCE[name];
            return HideoutKit.spot('cave', x + 0.3 + u * (w - 0.6), y + h - 0.3 - v * (h - 0.6));
        };
        const round = (i, n, r, y) => new THREE.Vector3(Math.sin(i / n * Math.PI * 2) * r, y, Math.cos(i / n * Math.PI * 2) * r);
        const plant = group(b.group, 8);
        plant.rotation.order = 'YXZ';
        // The stem always runs up to where it grows out of the roof, so it is on its own; with a few leaves on it.
        const stem = make(group(b.group, 8), k => {
            k.weave('cave', 5, 10, (i, j) => {
                const y = j * 0.95 - 0.2;
                const p = round(i, 5, 0.2 - j * 0.004, y);
                p.x += Math.sin(y * 0.75) * 0.2 * Math.min(1, j / 2);
                p.z += Math.sin(y * 0.5 + 2) * 0.14 * Math.min(1, j / 2);
                return p;
            }, (i, j) => put('plant-stem', i / 5, j % 2), white, { shade: 0.9 });
            for (const [y, way, len, wide] of [[1.1, 0.6, 0.95, 0.7], [2.5, 2.9, 1.2, 0.8], [3.6, 5, 0.85, 0.62], [5.1, 1.5, 1.25, 0.9], [6.6, 3.9, 1.05, 0.75]]) {
                const [c, s] = [Math.cos(way), Math.sin(way)];
                k.weave('cave', 3, 2, (i, j) => {
                    const t = i / 3;
                    const [out, side] = [0.1 + t * len, (j - 1) * wide / 2];
                    return new THREE.Vector3(s * out + c * side, y + Math.sin(t * 2.6) * 0.3 - t * t * 0.5 - (j === 1 ? 0 : 0.12), c * out - s * side);
                }, (i, j) => put('plant-leaf', i / 3, j / 2), white, { shade: 1 });
            }
        });
        const head = make(group(plant, 0), k => {
            const n = low ? 8 : 12;
            // Radius and height over the lips of its rings, and how far each is out of the middle.
            const rings = [[0.16, 0.3, 0], [0.5, 0.42, 0], [0.9, 0.78, 0.03], [1.1, 1.22, 0.07], [1.1, 1.66, 0.07], [0.9, 2.14, 0.02], [0.52, 2.54, -0.04], [0.15, 2.9, 0]];
            k.weave('cave', n, rings.length - 1, (i, j) => {
                const [r, y, off] = rings[j];
                const p = round(i, n, r * (1 + Math.sin(i % n * 2.3 + 1) * 0.055), y - this.JOINT + Math.sin(i % n * 1.7) * 0.05 * r);
                p.x += off;
                return p;
            }, (i, j) => put('plant-skin', i / n, j / (rings.length - 1)), white, { shade: 1.15 });
            // Leaves: way round, length, width, how far they hang. Folded along the middle.
            for (const [way, len, wide, hang] of [[0.3, 1.75, 1.25, 0.75], [1.75, 1.45, 1.15, 0.35], [3.2, 1.9, 1.3, 0.95], [4.75, 1.55, 1.05, 0.5]]) {
                const [c, s] = [Math.cos(way), Math.sin(way)];
                k.weave('cave', low ? 3 : 4, 2, (i, j) => {
                    const t = i / (low ? 3 : 4);
                    const [out, side] = [0.06 + t * len, (j - 1) * wide / 2];
                    return new THREE.Vector3(s * out + c * side, 2.82 - this.JOINT + Math.sin(t * 2.4) * 0.42 - t * t * hang - (j === 1 ? 0 : 0.2), c * out - s * side);
                }, (i, j) => put('plant-leaf', i / (low ? 3 : 4), j / 2), white, { shade: 1 });
            }
        });
        const lips = make(group(head, 0.24 - this.JOINT), k => {
            const n = low ? 9 : 14;
            const m = low ? 4 : 6;
            k.weave('cave', n, m, (i, j) => {
                const a = j / m * Math.PI * 2;
                const fat = 0.17 + Math.sin(i % n * 2.1) * 0.022;
                return round(i, n, 0.42 + Math.cos(a) * fat, Math.sin(a) * fat);
            }, (i, j) => put('plant-lips', i / n * 2 % 1.0001, j <= m / 2 ? j / m * 2 : 2 - j / m * 2), white, { shade: 1.35 });
            k.weave('cave', n, 1, (i, j) => round(i, n, j ? 0 : 0.42, j ? 0.16 : 0), (i, j) => {
                const a = i / n * Math.PI * 2;
                return put('plant-mouth', 0.5 + Math.sin(a) * 0.45 * (1 - j), 0.5 + Math.cos(a) * 0.45 * (1 - j));
            }, white, { own: 1 });
            // Teeth, none like the next.
            for (const [way, len] of [[0.2, 0.24], [1.2, 0.15], [2.3, 0.27], [3.1, 0.17], [4.2, 0.22], [5.4, 0.18]]) {
                const at = round(way, Math.PI * 2, 0.31, -0.03);
                const tip = round(way + 0.15, Math.PI * 2, 0.2, -0.05 - len);
                k.weave('cave', 3, 1, (i, j) => j ? tip : at.clone().add(round(i, 3, 0.07, 0)), () => put('plant-lips', 0.146, 0.69), white, { shade: 1.15 });
            }
        });
        // Shots go through it until it has let go of its item.
        const skins = [];
        plant.traverse(m => {
            if (m.isMesh) {
                skins.push(m.material);
                m.raycast = (ray, hits) => {
                    if (h.wake >= this.BEATS.land && h.pop < 0) {
                        THREE.Mesh.prototype.raycast.call(m, ray, hits);
                    }
                };
            }
        });
        plant.userData.struck = (hit, shot) => {
            const from = (shot && shot.origin) || camera.position;
            this.poke(h, hit.point.x - from.x, hit.point.z - from.z, hit.point, shot);
        };
        stem.traverse(m => {
            m.raycast = () => {};
        });
        return { plant, head, lips, stem, skins, turn: 0, tilt: 0, wide: 0.5 };
    },

    // ------------------------------------------------------------------ shooting at it

    // Somebody's shot, flying along x, z, hit the plant at `point`. It only flinches, and hides when it has had enough.
    // `shot`: one of this player's own (the pellets of one shot count once); none: a teammate's.
    poke(h, x, z, point, shot) {
        if (h.wake < this.BEATS.land || h.pop >= 0) {
            return;
        }
        Enemies.fx.burst(point, 5, this.JUICE || (this.JUICE = new THREE.Color(0x9a45ff)), 3.2, 0.6, { grav: 7 });
        if (shot && shot === h.last) {
            return;
        }
        h.last = shot || null;
        const len = Math.hypot(x, z) || 1;
        // Which way that is for the plant, as it is turned.
        const [c, s] = [Math.cos(h.turn), Math.sin(h.turn)];
        h.jolt[2] = clampN(h.jolt[2] - (x * s + z * c) / len * 2.6, -5, 5);
        h.jolt[3] = clampN(h.jolt[3] + (x * c - z * s) / len * 2.6, -5, 5);
        h.ouch = 1;
        Sfx.clip('hm-squelch', h.mouth, { gain: 0.7, rate: 1.25 + Math.random() * 0.3, gap: 0.05 });
        // Quick weak shots count for less than slow strong ones.
        h.sore += 0.4 + Math.min(1.6, (h.t - h.felt) * 1.5);
        h.felt = h.t;
        if (shot) {
            Enemies.hitmark('flesh');
            if (Coop.running) {
                const msg = { t: 'plant', r: Game.roomKey, x: Math.round(x / len * 100), z: Math.round(z / len * 100) };
                if (Net.isHost) {
                    Net.broadcast(Object.assign(msg, { p: Net.id }));
                } else {
                    Net.send(msg);
                }
            }
        }
        // The host says when it has had enough.
        if (h.sore >= CONFIG.treasure.burst && !(Coop.running && !Net.isHost)) {
            this.pop(h.key);
            if (Coop.running) {
                Net.broadcast({ t: 'plant', r: h.key, b: 1 });
            }
        }
    },

    // It has had enough: it swells up, and then it is everywhere (`burst`). What it gave is safe.
    pop(key) {
        this.popped[key] = true;
        const h = Game.room && Game.room.hollow;
        if (h && h.key === key && h.pop < 0) {
            h.pop = 0;
            h.wake = Math.max(h.wake, this.BEATS.land);
            Sfx.clip('ragdoll-crush', h.mouth, { gain: 1, rate: 0.9, reach: 30 });
        }
    },

    burst(h) {
        const at = h.mouth.clone();
        at.y += 1.9;
        Sfx.clip('ragdoll-break', at, { gain: 1, rate: 0.85, reach: 30 });
        Sfx.clip('hm-squelch', at, { gain: 1, rate: 0.6, reach: 30 });
        Enemies.shake(0.6, at);
        Enemies.fx.burst(at, 50, this.JUICE || (this.JUICE = new THREE.Color(0x9a45ff)), 9, 1, { grav: 9, up: 1.5 });
        const n = DETAIL.enemies === 'potato' ? 46 : this.GOO;
        for (let i = 0; i < n; i++) {
            // All round, more up than down, none the same way or as fast as the next.
            const a = i * 2.4 + Math.random() * 0.8;
            const up = Math.random() * 1.7 - 0.7;
            const fast = 3.5 + Math.random() * 8.5;
            const flat = Math.sqrt(Math.max(0.1, 1 - up * up * 0.8));
            h.goo.push({
                p: at.clone().add(new THREE.Vector3(Math.sin(a) * 0.5, up * 0.6, Math.cos(a) * 0.5)),
                v: new THREE.Vector3(Math.sin(a) * flat * fast, up * fast * 0.8 + 1.5, Math.cos(a) * flat * fast),
                k: i % 2, s: 0.7 + Math.random() ** 2 * 1.5, turn: Math.random() * 6.3, n: null, t: 0
            });
        }
        h.goos.forEach(m => { m.visible = true; });
        // Some of it in the face of whoever stood close.
        const d = camera.position.distanceTo(at);
        if (d < 9) {
            this.smear(d < 6 ? 6 : 3);
        }
    },

    // Goo on the screen, round the edges, so that the middle stays clear.
    smear(n) {
        if (!Game.present) {
            return;
        }
        for (let i = 0; i < n; i++) {
            const img = document.createElement('img');
            img.src = 'media/' + this.file('goo-' + (1 + i % 3)) + '.png';
            img.className = 'gooEye';
            const left = i % 2 ? 62 + Math.random() * 30 : Math.random() * 24 - 6;
            img.style.cssText = `left:${left}vw;top:${Math.random() * 62 - 8}vh;width:${13 + Math.random() * 13}vw;--turn:${Math.random() * 360}deg;animation-delay:${Math.random() * 0.12}s`;
            img.onanimationend = () => img.remove();
            document.getElementById('hud').append(img);
        }
    },

    // The pieces fly until they meet rock, floor or steps, and stay there; on a wall they run down a little.
    splatter(h, dt) {
        const o = this.hand || (this.hand = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), d: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) });
        let busy = false;
        h.goo.forEach((g, i) => {
            if (g.t > 4) {
                return;
            }
            busy = true;
            g.t += dt;
            if (!g.n) {
                g.v.y -= 15 * dt;
                const far = g.v.length() * dt;
                const hit = far > 0 && h.solid(g.p, o.d.copy(g.v).normalize(), far + 0.02);
                if (hit) {
                    g.p.addScaledVector(o.d, hit.t).addScaledVector(hit.n, 0.03 + i * 0.0007);
                    g.n = hit.n;
                    g.t = 0;
                    if (Math.hypot(g.p.x - this.AT[0], g.p.z - this.AT[1]) < 4.3) {
                        g.s = Math.min(g.s, 0.55);       // the steps are small
                    }
                    if (Math.abs(hit.n.y) < 0.6) {
                        g.k = 2;
                        g.s = Math.min(g.s, 1.4);
                        h.goos[i % 2].setMatrixAt(i, o.m.makeScale(0, 0, 0));
                    }
                    Sfx.clip('hm-squelch', g.p, { gain: 0.35, rate: 1.1 + Math.random() * 0.7, gap: 0.06 });
                } else {
                    g.p.addScaledVector(g.v, dt);
                    if (g.t > 4 || (g.p.y < -0.1 && this.depth(g.p.x, g.p.z) > 0)) {
                        // Into the water.
                        g.t = 9;
                        g.s = 0;
                        h.rung[h.ring = (h.ring + 1) % 12] = { x: g.p.x, z: g.p.z, t: 0, s: 1.3 };
                    }
                    o.s.setScalar(g.s * 0.45);
                    o.q.copy(camera.quaternion);
                    h.goos[g.k].setMatrixAt(i, o.m.compose(g.p, o.q, o.s));
                    return;
                }
            }
            const wall = g.k === 2;
            o.y.copy(o.up);
            if (!wall) {
                o.y.set(Math.sin(g.turn), 0, Math.cos(g.turn));
            }
            o.y.addScaledVector(g.n, -o.y.dot(g.n)).normalize();
            o.x.crossVectors(o.y, g.n);
            o.m.makeBasis(o.x, o.y, g.n);
            o.q.setFromRotationMatrix(o.m);
            const wide = g.s * Math.min(1, 0.35 + g.t * 6) * (1 + Math.exp(-g.t * 9) * Math.sin(g.t * 30) * 0.25);
            const long = wide * (wall ? 1 + 0.55 * (1 - Math.exp(-g.t * 0.9)) : 1);
            o.d.copy(g.p).addScaledVector(o.y, (wide - long) / 2);
            h.goos[g.k].setMatrixAt(i, o.m.compose(o.d, o.q, o.s.set(wide, long, 1)));
        });
        if (busy) {
            h.goos.forEach(m => { m.instanceMatrix.needsUpdate = true; });
        }
    },

    // A teammate shot it. The host passes a guest's on.
    fromNet(msg, from) {
        if (!Coop.running) {
            return;
        }
        if (msg.b && !Net.isHost) {
            this.pop(String(msg.r));
            return;
        }
        const [x, z] = [Number(msg.x) || 0, Number(msg.z) || 0];
        if (Net.isHost) {
            const p = from && Players.get(from);
            const now = performance.now();
            if (!p || p.down || p.room !== msg.r || now - (p.poked || 0) < 60) {
                return;
            }
            p.poked = now;
            Net.broadcast({ t: 'plant', r: msg.r, x, z, p: from });
        } else if (msg.p === Net.id) {
            return;
        }
        const h = Game.room && Game.room.hollow;
        if (h && h.key === msg.r) {
            this.poke(h, x, z, new THREE.Vector3(h.mouth.x, h.mouth.y + 1.9, h.mouth.z));
        }
    },

    // Sparks and symbols fly by themselves and only look for enemies.
    spells(h) {
        for (const p of Magic.sparks.concat(Magic.symbols)) {
            if (!p.felt && !p.w.remote && Math.hypot(p.pos.x - h.mouth.x, p.pos.y - h.mouth.y - 1.9, p.pos.z - h.mouth.z) < 1.6) {
                p.felt = true;
                this.poke(h, p.dir.x, p.dir.z, p.pos.clone(), p);
            }
        }
    },

    // ------------------------------------------------------------------ feet in the water

    wade(h, dt) {
        const splash = (x, z, big) => {
            const at = new THREE.Vector3(x, -0.05, z);
            Sfx.clip(big ? 'water-plunge' : 'water-step', at, { gain: big ? 0.9 : 0.55 + Math.random() * 0.3, rate: 0.85 + Math.random() * 0.35, gap: 0.05 });
            Enemies.fx.burst(at, big ? 16 : 5, this.DROPS || (this.DROPS = new THREE.Color(0x3fd6c4)), big ? 2.6 : 1.4, 0.5, { grav: 9, up: big ? 2.4 : 1.5 });
            h.rung[h.ring = (h.ring + 1) % 12] = { x: x + Math.random() * 0.3 - 0.15, z: z + Math.random() * 0.3 - 0.15, t: 0, s: big ? 2.2 : 1 + Math.random() * 0.5 };
        };
        for (const p of Players.list) {
            const wet = p.inRoom && !p.dead && p.pos.y < -0.1;
            const was = h.wet[p.id];
            if (!wet) {
                // Out of it, or in the air over it.
                h.wet[p.id] = null;
                h.fall = h.fall || {};
                h.fall[p.id] = p.inRoom && p.pos.y > 0.25;
                continue;
            }
            if (!was) {
                h.wet[p.id] = { x: p.pos.x, z: p.pos.z, left: 0.7 };
                splash(p.pos.x, p.pos.z, h.fall && h.fall[p.id]);
                continue;
            }
            // A splash every step or so, never quite as far apart.
            was.left -= Math.hypot(p.pos.x - was.x, p.pos.z - was.z);
            was.x = p.pos.x;
            was.z = p.pos.z;
            if (was.left <= 0) {
                was.left = 0.9 + Math.random() * 0.8;
                splash(p.pos.x, p.pos.z, false);
            }
        }
        if (h.rung.some(Boolean)) {
            const m = this.mat4 || (this.mat4 = new THREE.Matrix4());
            for (let i = 0; i < 12; i++) {
                const q = h.rung[i];
                if (q) {
                    q.t += dt;
                    const s = q.t < 0.8 ? q.s * (0.3 + q.t * 1.3) : 0;
                    h.rings.setMatrixAt(i, m.makeScale(s, 1, s).setPosition(q.x, -0.075, q.z));
                    if (!s) {
                        h.rung[i] = null;
                    }
                }
            }
            h.rings.instanceMatrix.needsUpdate = true;
        }
    },

    // ------------------------------------------------------------------ every frame

    // When things happen after somebody came near: it stirs, comes down, gulps, opens its mouth, the item lands.
    BULGE: 0.55,            // seconds it swells before it bursts
    BEATS: { down: 0.55, gulp: 2, open: 2.95, land: 3.35, shut: 3.9 },

    update(dt, room) {
        const h = room.hollow;
        if (Game.present) {
            Sfx.music('music-mushrooms', 2.5);
        }
        h.t += dt;
        this.glimmer(h, dt);
        this.feed(h, dt);
        this.spells(h);
        this.wade(h, dt);
        // The item is this player's own.
        const key = Keys.key('interact');
        const near = Game.present && !Players.local.down && Math.hypot(Player.pos.x - this.AT[0], Player.pos.z - this.AT[1]) < CONFIG.treasure.reach;
        if (!near || this.mine[h.key] || h.wake < this.BEATS.land) {
            room.use = null;
            return;
        }
        if (!room.use) {
            const def = Items.get(h.item);
            room.use = { from: h, text: `${key}: take ${def.name} (${def.rarity}): ${def.desc}`, act: () => this.take() };
        }
    },

    // Glows that breathe, each colour in its own time, rising spores and drifting water. In steps: it is pixel art.
    glimmer(h, dt) {
        h.water.material.map.offset.set(Math.sin(h.t * 0.16) * 0.2, h.t * 0.018 % 1);
        const step = Math.floor(h.t * 7);
        if (step !== h.step) {
            h.step = step;
            const col = h.lamps.geometry.attributes.color;
            for (let i = 0; i < col.count; i++) {
                const k = 0.78 + 0.22 * Math.sin(h.t * 1.3 + i * 1.7);
                col.setXYZ(i, h.base[i * 3] * k, h.base[i * 3 + 1] * k, h.base[i * 3 + 2] * k);
            }
            col.needsUpdate = true;
        }
        const at = h.spores.geometry.attributes.position;
        for (let i = 0; i < at.count; i++) {
            const y = at.getY(i) + dt * (0.1 + i % 5 * 0.03);
            at.setXYZ(i, at.getX(i) + Math.sin(h.t * 0.4 + i) * dt * 0.1, y > 3.2 ? 0.1 : y, at.getZ(i));
        }
        at.needsUpdate = true;
    },

    // The thing in the roof. Every client moves its own.
    feed(h, dt) {
        const B = this.BEATS;
        const [px, pz] = this.AT;
        const calm = Settings.stillCards();
        let was = h.wake;
        if (h.wake < 0) {
            if (Players.list.some(p => p.inRoom && !p.down && Math.hypot(p.pos.x - px, p.pos.z - pz) < CONFIG.treasure.near)) {
                h.wake = calm ? B.open : 0;
                was = calm ? B.open - 0.01 : was;       // only the sound of what is seen
            }
        } else {
            h.wake += dt;
        }
        const t = h.wake;
        const pos = h.mouth;
        const hit = at => was < at && t >= at;
        const snd = (name, gain, rate) => Sfx.clip(name, pos, { gain, rate });
        if (hit(0) && !calm) {
            snd('hm-rummage', 0.5, 1.3);
        }
        if (hit(B.down)) {
            snd('spear-regrow', 0.8, 0.7);
        }
        for (const g of [0, 0.3, 0.6]) {
            if (hit(B.gulp + g)) {
                snd('hm-squelch', 0.6, 0.85 + g);
            }
        }
        if (hit(B.open)) {
            snd('twist-pop', 0.8, 0.8);
        }
        if (hit(B.land)) {
            snd('twist-coin', 0.8, 1);
        }
        const clamp = v => Math.max(0, Math.min(1, v));
        const ease = v => v * v * (3 - 2 * v);
        // How far down it is: all the way to feed, a little up again to watch, further up once its item is taken.
        const high = this.roof(px, pz) - 1.3 - this.JOINT * this.BIG;
        const over = this.TOP + 0.95;
        let down = 0;
        if (t >= B.down) {
            const d = clamp((t - B.down) / (B.gulp - B.down));
            down = ease(d) + Math.sin(d * Math.PI) * d * 0.07;
        }
        const watch = ease(clamp((t - B.shut) / 1.1)) * 1.3;
        if (this.mine[h.key]) {
            if (!h.gone) {
                snd('hm-squelch', 0.5, 1.4);
            }
            h.gone += dt;
        }
        // Hurt: it swings, flinches and swells.
        h.ouch = Math.max(0, (h.ouch || 0) - dt * 4);
        const J = h.jolt;
        for (const i of [0, 1]) {
            J[i + 2] += (-J[i] * 55 - J[i + 2] * 4.5) * Math.min(dt, 0.03);
            J[i] += J[i + 2] * Math.min(dt, 0.03);
        }
        // Nearly bursting it swells; burst there is only the stem, which whips back up to the roof.
        const B2 = this.BULGE;
        const popped = h.pop >= B2;
        if (h.pop >= 0) {
            h.pop += dt;
            if (!popped && h.pop >= B2) {
                h.head.visible = false;
                this.burst(h);
            } else if (popped && h.head.visible) {
                h.head.visible = false;
            }
        }
        this.splatter(h, dt);
        const full = Math.min(1, h.sore / CONFIG.treasure.burst) * 0.16 + clamp(h.pop / B2) * 0.34;
        const back = ease(clamp((h.gone - 0.4) / 2));
        const torn = ease(clamp((h.pop - B2) / 0.9));
        const y = high + (over + watch + back * 1.1 - high) * down * (1 - torn);
        const stir = t >= 0 && t < B.down ? Math.sin(t * 55) * 0.05 : 0;
        const sway = calm ? 0 : Math.sin(h.t * 1.1) * 0.06 + Math.sin(h.t * 0.47) * 0.04;
        pos.set(px + sway * 1.5 + stir, y + (calm ? 0 : Math.sin(h.t * 0.9) * 0.07), pz);
        h.plant.position.set(pos.x, pos.y + this.JOINT * this.BIG, pos.z);
        // The stem reaches from there to the roof.
        const way = this.lead || (this.lead = new THREE.Vector3());
        const long = way.copy(h.root).sub(h.plant.position).length();
        h.stem.position.copy(h.plant.position);
        h.stem.quaternion.setFromUnitVectors(this.UP || (this.UP = new THREE.Vector3(0, 1, 0)), way.normalize());
        h.stem.scale.set(1, Math.max(1, long / 9), 1);
        const eye = camera.position;
        const face = Math.atan2(eye.x - px, eye.z - pz);
        h.pic.rotation.y = face;
        // Awake it turns its mouth to you, but feeds straight down.
        const soft = Math.min(1, dt * 2.6);
        h.turn += wrapAngle((t < 0 ? Math.sin(h.t * 0.13) * 1.5 : face) - h.turn) * soft;
        const fed = t >= B.shut;
        h.tilt += ((t < B.down ? 0.12 : fed ? 0.42 : 0.07) - h.tilt) * soft;
        h.plant.rotation.y = h.turn;
        h.plant.rotation.z = sway * 0.8 + stir;
        const shiver = calm ? 0 : (h.ouch * 0.03 + clamp(h.pop) * 0.12) * Math.sin(h.t * 60);
        h.head.rotation.x = -h.tilt + J[0] + (calm ? 0 : Math.sin(h.t * 0.8) * 0.03);
        h.head.rotation.z = J[1] + shiver + (calm ? 0 : Math.sin(h.t * 1.3 + 1) * 0.04);
        h.skins.forEach(m => m.color.setRGB(1 + h.ouch * 0.7 - full * 0.9, 1 + h.ouch * 0.7 - full * 1.1, 1 + h.ouch * 0.7 + full * 1.6));
        // It breathes, and squeezes three times before it lets go.
        const gulp = t >= B.gulp && t < B.open ? Math.sin((t - B.gulp) / 0.3 * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5 : 0;
        const spit = t >= B.open ? Math.exp(-(t - B.open) * 6) : 0;
        const breath = Math.sin(h.t * 1.9) * 0.012;
        const fat = (1 + gulp * 0.16 - spit * 0.14 + breath + h.ouch * 0.07 + full) * this.BIG;
        h.head.scale.set(fat, (1 - gulp * 0.1 + spit * 0.08 - breath - h.ouch * 0.08 + full * 0.7) * this.BIG, fat);
        // The lips: pursed, wide open for the item, then a little open.
        const open = t >= B.open && t < B.shut ? 1.3 : h.ouch > 0.2 || h.pop >= 0 ? 1.05 : fed ? 0.72 + breath * 4 : 0.5 + gulp * 0.12;
        h.wide += (open - h.wide) * Math.min(1, dt * 16);
        h.lips.scale.set(h.wide, 0.55 + h.wide * 0.4, h.wide);
        // The item falls out of its mouth, bounces once and then floats over the pedestal.
        const has = t >= B.open && !this.mine[h.key];
        h.pic.visible = has;
        if (has) {
            const rest = this.TOP + 0.12 + h.half;
            const f = clamp((t - B.open) / (B.land - B.open));
            const since = t - B.land;
            const hop = since > 0 ? Math.abs(Math.sin(Math.min(since, 0.5) * Math.PI * 2)) * Math.exp(-since * 5) * 0.35 : 0;
            const float = ease(clamp((since - 0.5) / 0.8));
            h.pic.position.y = over + 0.3 + (rest - over - 0.3) * f * f + hop + float * (0.14 + Math.sin(h.t * 1.8) * 0.05);
        }
        h.shine.quaternion.copy(camera.quaternion);
        for (const m of h.heaps) {
            m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z);
        }
        const want = has && t >= B.land ? 0.5 + Math.sin(h.t * 2.4) * 0.08 : 0;
        h.shine.material.opacity += (want - h.shine.material.opacity) * Math.min(1, dt * 7);
    }
};

// The start room's kit in the dark, with the cave's sheet.
class HollowKit extends HideoutKit {
    constructor(b, lights) {
        super(b, lights);
        this.dark = [0.055, 0.06, 0.12];
        this.wall = null;
    }

    texture(name) {
        return name === 'cave' || name === 'pool' ? Hollow.texture(name) : Hideout.texture(name);
    }

    // The passage behind the way out goes black.
    light(p, n) {
        const c = super.light(p, n);
        return p.z < -18.5 ? c.multiplyScalar(Math.max(0, 1 + (p.z + 18.5) / 2.5)) : c;
    }

    // `shade`: glows by itself this much, less on what faces down, so a round thing looks round.
    // `skip`: leaves out the triangles it says yes to. Those without a size (the tip of a cap) are never made.
    tri(mat, pts, uvs, tint, o) {
        const same = (p, q) => p.distanceToSquared(q) < 1e-8;
        if ((o.skip && o.skip(pts)) || same(pts[0], pts[1]) || same(pts[1], pts[2]) || same(pts[0], pts[2])) {
            return;
        }
        if (o.shade) {
            const n = new THREE.Vector3().subVectors(pts[1], pts[0]).cross(new THREE.Vector3().subVectors(pts[2], pts[0])).normalize();
            o = Object.assign({}, o, { own: o.shade * (0.82 + n.y * 0.2 - n.x * 0.16) });
        }
        super.tri(mat, pts, uvs, tint, o);
    }

    // A glowing picture with its foot at `y`, twice, crossed, so that it is not flat from the side. `turned`: mirrored.
    cross(at, x, y, z, yaw, s, turned) {
        const [sx, sy, sw, sh] = at;
        const white = new THREE.Color(0xffffff);
        for (const [turn, k, own] of [[0, 1, 1.1], [1.35, 0.93, 0.85]]) {
            const [w, h] = [sw / 32 * s * k, sh / 32 * s * k];
            const [dx, dz] = [Math.cos(yaw + turn) * w / 2, -Math.sin(yaw + turn) * w / 2];
            const foot = at[2] === 40 ? y + sh / 32 * s - h : y;         // what hangs hangs from the same height
            const flip = turned !== turn > 0;
            this.weave('cave', 1, 1, (i, j) => new THREE.Vector3(x + dx * (i * 2 - 1), foot + j * h, z + dz * (i * 2 - 1)),
                (i, j) => HideoutKit.spot('cave', sx + (flip ? 1 - i : i) * sw, sy + sh - j * sh), white, { both: true, own });
        }
    }
}
HideoutKit.TALL.cave = Hollow.TALL;
HideoutKit.TALL.pool = 256;       // see-through between its ripples

// The way out: a gap in the rock behind a curtain of roots that draws aside. A `Door` in every other way.
class RootDoor extends Door {
    constructor(b, x, z) {
        super(b, x, z, 2.8, 3.4, 0);
        const old = this.pivot.children[0];
        this.pivot.remove(old);
        old.geometry.dispose();
        old.material.dispose();
        this.halves = [-1, 1].map(side => {
            const g = new THREE.PlaneGeometry(1.75, 3.9);
            g.translate(-side * 0.875, 0, 0);        // it hangs from its outer edge
            const uv = g.attributes.uv;
            for (let i = 0; i < uv.count; i++) {
                uv.setX(i, uv.getX(i) / 2 + (side > 0 ? 0.5 : 0));
            }
            const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: Hollow.texture('roots'), alphaTest: 0.5, side: THREE.DoubleSide, color: 0xd8c8e8 }));
            m.position.set(x + side * 1.72, 1.95, z - 0.25 + side * 0.04);
            m.raycast = () => {};
            b.group.add(m);
            return m;
        });
    }

    open() {
        if (!this.isOpen && !this.locked) {
            Sfx.clip('staff-hit', this.halves[0].position, { gain: 0.5, rate: 0.8 });
        }
        super.open();
    }

    update(dt) {
        super.update(dt);
        const e = this.t * this.t * (3 - 2 * this.t);
        this.halves.forEach((m, i) => {
            m.scale.x = 1 - e * 0.78;
            m.rotation.y = (i ? -1 : 1) * e * 0.5;
        });
    }
}

Rooms.register('treasure', {
    name: 'Treasure',
    color: 0xf1c40f,
    build(b, node) {
        Hollow.build(b, node);
    },
    update(dt, room) {
        Hollow.update(dt, room);
    }
});
