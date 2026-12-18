// Run items: the registry, the local player's items for this run and the stat roll-up.
//
// An item def is data (`Items.register`). An owned item is an instance:
// `{ uid, id, owner, x, y, rot }` (x, y, rot are its place in the inventory grid, from stage 3).
// Every copy is its own instance and adds its stats again (copies stack).
//
// Stats, per copy: `damage`, `rate` (fire rate), `speed` (move speed) are fractions added to 1
// (0.08 = +8%); `maxHp` is flat. An item with `weapon` set only counts while that weapon is held,
// and only for damage, rate and speed (max HP never changes with the held weapon).
//
// Run items are lost at the start of every run and when the owner bleeds out (`Life.toSpectator`).
// They are never saved to Supabase.
//
// Co-op: every change calls `onChange` (Coop sends the item ids: guest -> host `inv`, host -> all
// `inv` with the player id). Every client keeps each teammate's ids in `party[id]`, so the host can
// allow a guest's boosted damage (`modFor`), the threat score can use everyone's item power
// (`powerOf`) and the party screen can show their max HP (`maxHpOf`).
//
// Dev console: `Items.give('sporeFang', 3)`, `Items.take('sporeFang')`, `Items.list()`,
// `Items.clear()`, `Items.stats()`.
const Items = {
    defs: {},
    order: [],
    owned: [],
    serial: 0,
    // Rolled-up bonuses from items that do not need a weapon, and per weapon id.
    sum: { damage: 0, rate: 0, speed: 0, maxHp: 0 },
    byWeapon: {},
    party: {},          // teammates' item ids by player id (not the local player's)
    onChange: null,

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

    // The local player's item ids, in the order they were taken.
    ids() {
        return this.owned.map(it => it.id);
    },

    // Sum of the rarity power of every owned item (the threat score's item term).
    power() {
        return this.powerOf(this.ids());
    },

    powerOf(ids) {
        let p = 0;
        for (const id of ids || []) {
            const def = this.defs[id];
            if (def) {
                p += CONFIG.items.rarities[def.rarity].power;
            }
        }
        return p;
    },

    // Rolled-up bonuses of a list of item ids: `{ sum, byWeapon }` (unknown ids are skipped).
    rollup(ids) {
        const sum = { damage: 0, rate: 0, speed: 0, maxHp: 0 };
        const byWeapon = {};
        for (const id of ids || []) {
            const def = this.defs[id];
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
        return { sum, byWeapon };
    },

    recompute() {
        const r = this.rollup(this.ids());
        this.sum = r.sum;
        this.byWeapon = r.byWeapon;
        this.applyMaxHp();
        if (this.onChange) {
            this.onChange();
        }
    },

    // Multiplier for `damage`, `rate` or `speed` with `weapon` held (1 = no bonus).
    mod(key, weapon) {
        return this.clampMod(key, this.sum, this.byWeapon, weapon);
    },

    // The same for any list of item ids (a teammate's, on the host).
    modFor(ids, key, weapon) {
        const r = this.rollup(ids);
        return this.clampMod(key, r.sum, r.byWeapon, weapon);
    },

    clampMod(key, sum, byWeapon, weapon) {
        const w = weapon && byWeapon[weapon];
        const k = 1 + sum[key] + (w ? w[key] : 0);
        return Math.max(0.1, Math.min(CONFIG.items.caps[key] || Infinity, k));
    },

    maxHpOf(ids) {
        return Math.max(1, Math.round(CONFIG.items.hp + this.rollup(ids).sum.maxHp));
    },

    // A teammate's item ids, from the network. Only known ids, at most 300.
    setParty(id, ids) {
        this.party[id] = Array.isArray(ids) ? ids.filter(x => typeof x === 'string' && this.defs[x]).slice(0, 300) : [];
    },

    // Item ids of any player record (the local one reads `owned`).
    idsOf(p) {
        return !p ? [] : p.local ? this.ids() : this.party[p.id] || [];
    },

    // Max HP follows the items. A gain heals by the same amount; a loss only clamps.
    applyMaxHp() {
        const max = Math.max(1, Math.round(CONFIG.items.hp + this.sum.maxHp));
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

    // ------------------------------------------------------------------ dev console

    list() {
        const rows = {};
        for (const id of this.order) {
            const d = this.defs[id];
            rows[id] = { name: d.name, rarity: d.rarity, weapon: d.weapon || '', owned: this.count(id), stats: JSON.stringify(d.stats) };
        }
        console.table(rows);
    },

    stats() {
        const w = Arsenal.current ? Arsenal.current.id : '';
        const out = {
            items: this.owned.length,
            power: this.power(),
            damage: this.mod('damage', w),
            rate: this.mod('rate', w),
            speed: this.mod('speed', w),
            maxHp: Vitals.max,
            held: w
        };
        console.table(out);
        return out;
    }
};

// ---------------------------------------------------------------------- stat items (stage 1)
// Shapes and tags are already set for the inventory grid (stage 3).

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

Items.register('heartcap', {
    name: 'Heartcap',
    rarity: 'uncommon',
    shape: [[1, 1], [1, 0]],
    tags: ['shell'],
    stats: { damage: 0.08, maxHp: 10 },
    desc: '+8% damage, +10 max HP.'
});

Items.register('brassTrigger', {
    name: 'Brass Trigger',
    rarity: 'rare',
    shape: [[1, 1]],
    tags: ['brass'],
    stats: { rate: 0.15, damage: 0.05 },
    desc: '+15% fire rate, +5% damage.'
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
