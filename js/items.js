// Run items: the registry, the local player's items for this run, the inventory grid and the stat
// roll-up.
//
// An item def is data (`Items.register`). An owned item is an instance:
// `{ uid, id, owner, x, y, rot }`: x, y is the grid cell of the top left of its (rotated) shape and
// rot its quarter turns clockwise (0-3). x = -1 means loose: not in the grid. Only items in the grid
// count. Every copy is its own instance and adds its stats again (copies stack).
//
// Grid: `CONFIG.inventory` w x h cells. A shape is rows of 0 / 1 (`[[1, 1]]` is two cells side by
// side). Neighbours touch along an edge. Items that share a tag and touch form a group; the biggest
// group of each tag gives a set bonus (`CONFIG.items.sets`).
//
// Stats, per copy: `damage`, `rate` (fire rate), `speed` (move speed) are fractions added to 1
// (0.08 = +8%); `maxHp` is flat. An item with `weapon` set only counts while that weapon is held,
// and only for damage, rate and speed (max HP never changes with the held weapon). Set bonuses
// always count.
//
// Run items are lost at the start of every run and when the owner bleeds out (`Life.toSpectator`,
// which first pays `CONFIG.spores.bleed` of their value into the wallet). They are never saved to
// Supabase.
//
// Co-op: every change calls the `watch`ers (Coop sends the layout: guest -> host `inv`, host -> all
// `inv` with the player id). Every client keeps each teammate's items (with their places, so set
// bonuses can be worked out) in `party[id]`, so the host can allow a guest's boosted damage
// (`modFor`), the threat score can use everyone's item power (`powerOf`) and the party screen can
// show their max HP and items (`maxHpOf`, `of`).
//
// Dev console: `Items.give('sporeFang', 3)`, `Items.take('sporeFang')`, `Items.list()`,
// `Items.clear()`, `Items.stats()`. Given items go to the first free spot, or stay loose.
const Items = {
    defs: {},
    order: [],
    owned: [],
    serial: 0,
    // Rolled-up bonuses from items that do not need a weapon, and per weapon id.
    sum: { damage: 0, rate: 0, speed: 0, maxHp: 0 },
    byWeapon: {},
    groups: {},         // the local player's set groups by tag (see `sets`)
    party: {},          // teammates' items by player id (not the local player's)
    watchers: [],       // called after every change (`watch`)
    onConvert: null,    // (spores, item, owned) before an item is turned into Spores (`Spores.converted`)
    shapes: {},         // cache: `${id}/${rot}` -> { w, h, cells }

    register(id, def) {
        if (!CONFIG.items.rarities[def.rarity]) {
            throw new Error('Item ' + id + ': unknown rarity ' + def.rarity);
        }
        this.defs[id] = Object.assign({
            id,
            name: id,
            kind: 'stat',
            shape: [[1]],
            tags: [],
            weapon: null,
            stats: {},
            desc: ''
        }, def);
        this.order.push(id);
    },

    get(id) {
        return this.defs[id] || null;
    },

    // Runs `fn` after every change to the local player's items.
    watch(fn) {
        this.watchers.push(fn);
    },

    // The local player's id: `'local'` in singleplayer, the PeerJS id while `Coop.running`.
    ownerId() {
        return Players.local ? Players.local.id : 'local';
    },

    give(id, n = 1) {
        const def = this.get(id);
        if (!def) {
            console.warn('Items: no item called ' + id + '. Known: ' + this.order.join(', '));
            return [];
        }
        const owner = this.ownerId();
        const made = [];
        for (let i = 0; i < n; i++) {
            const it = { uid: owner + ':' + (++this.serial), id, owner, x: -1, y: -1, rot: 0 };
            const spot = this.findSpot(this.owned, id);
            if (spot) {
                it.x = spot.x;
                it.y = spot.y;
                it.rot = spot.rot;
            }
            this.owned.push(it);
            made.push(it);
        }
        this.recompute();
        return made;
    },

    // Removes one copy of `id` (the newest), or the instance with that uid.
    take(idOrUid) {
        let i = this.owned.findIndex(it => it.uid === idOrUid);
        if (i < 0) {
            for (let k = this.owned.length - 1; k >= 0; k--) {
                if (this.owned[k].id === idOrUid) {
                    i = k;
                    break;
                }
            }
        }
        if (i < 0) {
            return null;
        }
        const it = this.owned.splice(i, 1)[0];
        this.recompute();
        return it;
    },

    // Turns an owned item (or any item instance, like a turned-down offer) into Spores: removes it
    // if owned and returns what it is worth. `onConvert(spores, item, owned)` runs first, so a
    // guest's `cv` reaches the host before the layout without the item.
    convert(it) {
        const spores = this.worth(it.id);
        const owned = this.owned.includes(it);
        if (this.onConvert) {
            this.onConvert(spores, it, owned);
        }
        if (owned) {
            this.take(it.uid);
        }
        return spores;
    },

    // `n` different item ids drawn with `rnd` (a seeded stream): first a rarity by the weights of
    // `CONFIG.items.roll` at depth `t` (0 = first layer, 1 = last), then an item of that rarity. Unique
    // and cursed items are never rolled. Used by the event board and the shop.
    roll(rnd, n, t, ok) {
        const W = CONFIG.items.roll;
        let pool = this.order.filter(id => W[this.defs[id].rarity] && (!ok || ok(this.defs[id])));
        const out = [];
        while (out.length < n && pool.length) {
            const weights = {};
            let total = 0;
            for (const id of pool) {
                const r = this.defs[id].rarity;
                if (weights[r] === undefined) {
                    weights[r] = W[r][0] + (W[r][1] - W[r][0]) * t;
                    total += weights[r];
                }
            }
            let x = rnd() * total;
            let rarity = null;
            for (const r in weights) {
                rarity = r;
                x -= weights[r];
                if (x < 0) {
                    break;
                }
            }
            const some = pool.filter(id => this.defs[id].rarity === rarity);
            const id = some[Math.floor(rnd() * some.length)];
            out.push(id);
            pool = pool.filter(x => x !== id);
        }
        return out;
    },

    // Spores an item is worth when turned down or swapped out (`CONFIG.items.convert` of its value).
    worth(id) {
        return Math.round(this.value(id) * CONFIG.items.convert);
    },

    // An item's full value in Spores (its rarity's `value`; the shop price).
    value(id) {
        const def = this.get(id);
        return def ? CONFIG.items.rarities[def.rarity].value : 0;
    },

    clear() {
        this.owned.length = 0;
        this.recompute();
    },

    count(id) {
        let n = 0;
        for (const it of this.owned) {
            if (it.id === id) {
                n++;
            }
        }
        return n;
    },

    // The local player's item ids (placed and loose), in the order they were taken.
    ids() {
        return this.owned.map(it => it.id);
    },

    // The items that count: the ones in the grid.
    placed(list) {
        return (list || this.owned).filter(it => it.x >= 0);
    },

    // Sum of the rarity power of every item in the grid (the threat score's item term).
    power() {
        return this.powerOf(this.owned);
    },

    powerOf(list) {
        let p = 0;
        for (const it of this.placed(list || [])) {
            const def = this.defs[it.id];
            if (def) {
                p += CONFIG.items.rarities[def.rarity].power;
            }
        }
        return p;
    },

    // ------------------------------------------------------------------ grid

    // The party's level grows it (`Levels.grid`).
    gridSize() {
        return Levels.grid();
    },

    // An item's shape turned `rot` quarter turns clockwise: its width, height and cells ([x, y]).
    shape(id, rot) {
        rot = ((rot | 0) % 4 + 4) % 4;
        const key = id + '/' + rot;
        let s = this.shapes[key];
        if (s) {
            return s;
        }
        const rows = (this.defs[id] && this.defs[id].shape) || [[1]];
        let h = rows.length;
        let w = Math.max(...rows.map(r => r.length));
        let cells = [];
        rows.forEach((r, y) => r.forEach((v, x) => {
            if (v) {
                cells.push([x, y]);
            }
        }));
        for (let k = 0; k < rot; k++) {
            cells = cells.map(([x, y]) => [h - 1 - y, x]);
            [w, h] = [h, w];
        }
        s = this.shapes[key] = { w, h, cells };
        return s;
    },

    // Grid cells taken by a list of items: 'x,y' -> item (loose ones and `skip` left out).
    occupied(list, skip) {
        const map = new Map();
        for (const it of list) {
            if (it === skip || it.x < 0) {
                continue;
            }
            for (const [cx, cy] of this.shape(it.id, it.rot).cells) {
                map.set((it.x + cx) + ',' + (it.y + cy), it);
            }
        }
        return map;
    },

    // The items an item with this id would cover at x, y, rot, or null if any cell is off the grid.
    covers(list, id, x, y, rot, skip) {
        const g = this.gridSize();
        const occ = this.occupied(list, skip);
        const hit = new Set();
        for (const [cx, cy] of this.shape(id, rot).cells) {
            const gx = x + cx;
            const gy = y + cy;
            if (gx < 0 || gy < 0 || gx >= g.w || gy >= g.h) {
                return null;
            }
            const o = occ.get(gx + ',' + gy);
            if (o) {
                hit.add(o);
            }
        }
        return hit;
    },

    fits(list, id, x, y, rot, skip) {
        const hit = this.covers(list, id, x, y, rot, skip);
        return !!hit && hit.size === 0;
    },

    // The first free spot for an item, row by row, unturned first.
    findSpot(list, id, skip) {
        const g = this.gridSize();
        for (let rot = 0; rot < 4; rot++) {
            for (let y = 0; y < g.h; y++) {
                for (let x = 0; x < g.w; x++) {
                    if (this.fits(list, id, x, y, rot, skip)) {
                        return { x, y, rot };
                    }
                }
            }
        }
        return null;
    },

    // Moves an owned item to x, y, rot (x = -1: loose). The caller checks it fits.
    place(it, x, y, rot) {
        it.x = x;
        it.y = x < 0 ? -1 : y;
        it.rot = ((rot | 0) % 4 + 4) % 4;
        this.recompute();
    },

    // Set groups of a list of items: for each tag, the biggest group of edge-touching placed items
    // that carry it: `{ tag: { size, items: Set, step, amount, stat, all } }` (`step` -1: below the
    // first; `all`: every group of that tag, the biggest included, for the inventory's outlines).
    sets(list) {
        const placed = this.placed(list);
        const occ = this.occupied(placed);
        const out = {};
        for (const tag in CONFIG.items.sets) {
            const has = placed.filter(it => this.defs[it.id] && this.defs[it.id].tags.includes(tag));
            let best = null;
            const all = [];
            const seen = new Set();
            for (const start of has) {
                if (seen.has(start)) {
                    continue;
                }
                const group = new Set([start]);
                seen.add(start);
                const todo = [start];
                while (todo.length) {
                    const it = todo.pop();
                    for (const [cx, cy] of this.shape(it.id, it.rot).cells) {
                        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                            const n = occ.get((it.x + cx + dx) + ',' + (it.y + cy + dy));
                            if (n && !seen.has(n) && has.includes(n)) {
                                seen.add(n);
                                group.add(n);
                                todo.push(n);
                            }
                        }
                    }
                }
                all.push(group);
                if (!best || group.size > best.size) {
                    best = group;
                }
            }
            if (!best) {
                continue;
            }
            const S = CONFIG.items.sets[tag];
            let step = -1;
            S.steps.forEach(([n], i) => {
                if (best.size >= n) {
                    step = i;
                }
            });
            out[tag] = { size: best.size, items: best, step, amount: step >= 0 ? S.steps[step][1] : 0, stat: S.stat, all };
        }
        return out;
    },

    // A teammate's layout from the network, made safe: known ids, whole numbers, at most 300, and
    // anything off the grid or on top of an earlier item becomes loose (so it never counts).
    sanitize(rows, owner) {
        const out = [];
        if (!Array.isArray(rows)) {
            return out;
        }
        for (const r of rows.slice(0, 300)) {
            if (!Array.isArray(r) || typeof r[0] !== 'string' || !this.defs[r[0]]) {
                continue;
            }
            const it = { uid: owner + ':' + out.length, id: r[0], owner, x: r[1] | 0, y: r[2] | 0, rot: (r[3] | 0) & 3 };
            if (it.x < 0 || !this.fits(out, it.id, it.x, it.y, it.rot)) {
                it.x = -1;
                it.y = -1;
            }
            out.push(it);
        }
        return out;
    },

    // The local layout for the network: [id, x, y, rot] per item.
    layout() {
        return this.owned.map(it => [it.id, it.x, it.y, it.rot]);
    },

    // ------------------------------------------------------------------ stats

    // Rolled-up bonuses of a list of item instances (only the placed ones count, set bonuses
    // included): `{ sum, byWeapon }`.
    rollup(list) {
        const sum = { damage: 0, rate: 0, speed: 0, maxHp: 0 };
        const byWeapon = {};
        for (const it of this.placed(list || [])) {
            const def = this.defs[it.id];
            if (!def) {
                continue;
            }
            const st = def.stats;
            if (def.weapon) {
                const w = byWeapon[def.weapon] || (byWeapon[def.weapon] = { damage: 0, rate: 0, speed: 0 });
                w.damage += st.damage || 0;
                w.rate += st.rate || 0;
                w.speed += st.speed || 0;
            } else {
                sum.damage += st.damage || 0;
                sum.rate += st.rate || 0;
                sum.speed += st.speed || 0;
            }
            sum.maxHp += st.maxHp || 0;
        }
        const sets = this.sets(list || []);
        for (const tag in sets) {
            sum[sets[tag].stat] += sets[tag].amount;
        }
        return { sum, byWeapon, sets };
    },

    recompute() {
        const r = this.rollup(this.owned);
        this.sum = r.sum;
        this.byWeapon = r.byWeapon;
        this.groups = r.sets;
        this.applyMaxHp();
        for (const fn of this.watchers) {
            fn();
        }
    },

    // Multiplier for `damage`, `rate` or `speed` with `weapon` held (1 = no bonus).
    mod(key, weapon) {
        return this.clampMod(key, this.sum, this.byWeapon, weapon);
    },

    // The same for any list of items (a teammate's, on the host).
    modFor(list, key, weapon) {
        const r = this.rollup(list);
        return this.clampMod(key, r.sum, r.byWeapon, weapon);
    },

    clampMod(key, sum, byWeapon, weapon) {
        const w = weapon && byWeapon[weapon];
        const k = 1 + sum[key] + (w ? w[key] : 0);
        // The party's level bonus (+1% damage a level) goes on top of the item cap.
        return Math.max(0.1, Math.min(CONFIG.items.caps[key] || Infinity, k)) * Levels.bonus(key);
    },

    maxHpOf(list) {
        return Math.max(1, Math.round((CONFIG.items.hp + this.rollup(list).sum.maxHp) * Levels.bonus('maxHp')));
    },

    // A teammate's items, from the network.
    setParty(id, rows) {
        this.party[id] = this.sanitize(rows, id);
    },

    // Item instances of any player record (the local one reads `owned`).
    of(p) {
        return !p ? [] : p.local ? this.owned : this.party[p.id] || [];
    },

    // Max HP follows the items and the party's level. A gain heals by the same amount; a loss only clamps.
    applyMaxHp() {
        const max = Math.max(1, Math.round((CONFIG.items.hp + this.sum.maxHp) * Levels.bonus('maxHp')));
        const gain = max - Vitals.max;
        Vitals.max = max;
        if (gain > 0 && !Vitals.dead) {
            Vitals.hp += gain;
        }
        Vitals.hp = Math.min(Vitals.hp, max);
        if (!Vitals.dead && Vitals.hp < 1 && Vitals.hp > 0) {
            Vitals.hp = 1;
        }
        if (Vitals.el.value) {
            Vitals.draw();
        }
    },

    // One line per stat bonus, for the inventory screen and the pick cards: [label, text].
    describe(stats) {
        const out = [];
        const pct = v => (v > 0 ? '+' : '') + Math.round(v * 100) + '%';
        if (stats.damage) {
            out.push(['Damage', pct(stats.damage)]);
        }
        if (stats.rate) {
            out.push(['Fire rate', pct(stats.rate)]);
        }
        if (stats.speed) {
            out.push(['Move speed', pct(stats.speed)]);
        }
        if (stats.maxHp) {
            out.push(['Max HP', (stats.maxHp > 0 ? '+' : '') + Math.round(stats.maxHp)]);
        }
        return out;
    },

    // ------------------------------------------------------------------ dev console

    list() {
        const rows = {};
        for (const id of this.order) {
            const d = this.defs[id];
            rows[id] = { name: d.name, rarity: d.rarity, tags: d.tags.join(' '), weapon: d.weapon || '', owned: this.count(id), stats: JSON.stringify(d.stats) };
        }
        console.table(rows);
    },

    stats() {
        const w = Arsenal.current ? Arsenal.current.id : '';
        const out = {
            items: this.owned.length,
            placed: this.placed().length,
            power: this.power(),
            damage: this.mod('damage', w),
            rate: this.mod('rate', w),
            speed: this.mod('speed', w),
            maxHp: Vitals.max,
            held: w,
            sets: Object.keys(this.groups).map(t => t + ' x' + this.groups[t].size).join(', ')
        };
        console.table(out);
        return out;
    }
};

// ---------------------------------------------------------------------- stat items
// Tags: spore (sets: move speed), rot (max HP), shell (damage), brass (fire rate).

Items.register('sporeFang', {
    name: 'Spore Fang',
    rarity: 'common',
    shape: [[1]],
    tags: ['spore'],
    stats: { damage: 0.06 },
    desc: '+6% damage.'
});

Items.register('twitchMycelium', {
    name: 'Twitch Mycelium',
    rarity: 'common',
    shape: [[1, 1]],
    tags: ['rot'],
    stats: { rate: 0.07 },
    desc: '+7% fire rate.'
});

Items.register('spongyFlesh', {
    name: 'Spongy Flesh',
    rarity: 'common',
    shape: [[1], [1]],
    tags: ['rot'],
    stats: { maxHp: 12 },
    desc: '+12 max HP.'
});

Items.register('runnerGills', {
    name: 'Runner\'s Gills',
    rarity: 'common',
    shape: [[1]],
    tags: ['spore'],
    stats: { speed: 0.06 },
    desc: '+6% move speed.'
});

Items.register('brassRivet', {
    name: 'Brass Rivet',
    rarity: 'common',
    shape: [[1]],
    tags: ['brass'],
    stats: { rate: 0.05 },
    desc: '+5% fire rate.'
});

Items.register('shellShard', {
    name: 'Shell Shard',
    rarity: 'common',
    shape: [[1, 1]],
    tags: ['shell'],
    stats: { damage: 0.03, maxHp: 8 },
    desc: '+3% damage, +8 max HP.'
});

Items.register('heartcap', {
    name: 'Heartcap',
    rarity: 'uncommon',
    shape: [[1, 1], [1, 0]],
    tags: ['shell'],
    stats: { damage: 0.08, maxHp: 10 },
    desc: '+8% damage, +10 max HP.'
});

Items.register('chitinRifling', {
    name: 'Chitin Rifling',
    rarity: 'uncommon',
    kind: 'weapon',
    weapon: 'rifle',
    shape: [[1, 1, 1]],
    tags: ['shell'],
    stats: { damage: 0.15, rate: 0.1 },
    desc: 'Rifle only: +15% damage, +10% fire rate.'
});

Items.register('puffballLung', {
    name: 'Puffball Lung',
    rarity: 'uncommon',
    shape: [[1], [1]],
    tags: ['spore'],
    stats: { speed: 0.08, maxHp: 5 },
    desc: '+8% move speed, +5 max HP.'
});

Items.register('rotgutSac', {
    name: 'Rotgut Sac',
    rarity: 'uncommon',
    shape: [[1, 1, 1], [0, 1, 0]],
    tags: ['rot'],
    stats: { maxHp: 20, rate: 0.04 },
    desc: '+20 max HP, +4% fire rate.'
});

Items.register('brassTrigger', {
    name: 'Brass Trigger',
    rarity: 'rare',
    shape: [[1, 1]],
    tags: ['brass'],
    stats: { rate: 0.15, damage: 0.05 },
    desc: '+15% fire rate, +5% damage.'
});

Items.register('sporeBellows', {
    name: 'Spore Bellows',
    rarity: 'rare',
    shape: [[1, 0], [1, 1]],
    tags: ['spore', 'brass'],
    stats: { speed: 0.1, rate: 0.08 },
    desc: '+10% move speed, +8% fire rate.'
});

Items.register('chitinCrown', {
    name: 'Chitin Crown',
    rarity: 'rare',
    shape: [[1, 1], [1, 1]],
    tags: ['shell'],
    stats: { damage: 0.14, maxHp: 10 },
    desc: '+14% damage, +10 max HP.'
});

Items.register('brassMainspring', {
    name: 'Brass Mainspring',
    rarity: 'epic',
    shape: [[1, 1, 1]],
    tags: ['brass'],
    stats: { rate: 0.25, damage: 0.08 },
    desc: '+25% fire rate, +8% damage.'
});

Items.register('hoardersHeart', {
    name: 'Hoarder\'s Heart',
    rarity: 'epic',
    shape: [[1, 1, 1], [0, 1, 0]],
    tags: ['rot', 'shell'],
    stats: { maxHp: 35, damage: 0.1 },
    desc: '+35 max HP, +10% damage.'
});

Items.register('kingsSporecap', {
    name: 'King\'s Sporecap',
    rarity: 'legendary',
    shape: [[1, 1], [1, 1]],
    tags: ['spore'],
    stats: { damage: 0.2, rate: 0.12, speed: 0.08 },
    desc: '+20% damage, +12% fire rate, +8% move speed.'
});

// Unique items (stage 4d): only found in the Unique room (js/unique.js), one per player per chapter.
// Never rolled by the event board or the shop (`roll` has no weight for them). Stats only for now;
// placeholder pictures.
Items.register('crownOfRot', {
    name: 'Crown of Rot',
    rarity: 'unique',
    shape: [[1, 1], [1, 1]],
    tags: ['rot', 'shell'],
    stats: { damage: 0.25, maxHp: 25 },
    desc: '+25% damage, +25 max HP.'
});

Items.register('mycelialHeart', {
    name: 'Mycelial Heart',
    rarity: 'unique',
    shape: [[1, 0], [1, 0], [1, 1]],
    tags: ['spore', 'rot'],
    stats: { maxHp: 40, speed: 0.1 },
    desc: '+40 max HP, +10% move speed.'
});

Items.register('brassHive', {
    name: 'Brass Hive',
    rarity: 'unique',
    shape: [[1, 1, 1], [0, 1, 0]],
    tags: ['brass'],
    stats: { rate: 0.3 },
    desc: '+30% fire rate.'
});
