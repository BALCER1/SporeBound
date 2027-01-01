// Loadout: which weapons the local player has this run, and where new ones come from. Tunables in
// `CONFIG.loadout`; the pictures are media/weapons/icons/<id>.png (flat, 384 x 192).
//
// - The start room (js/rooms/start.js) has a spot for each of `choices` weapons, drawn for each player on their own; two of
//   them (`start`) are taken with E, and put back with E. The cart out stays locked until then. Whoever is moved
//   on by the party before that gets the first ones on offer (`enter`).
// - Every path passes the elite room on map layer `layer` (`node.arms`). Its event board has a page of
//   `pick` weapons the player does not have yet, before the usual items (`Board`).
// - The shop has a stall with one weapon the buyer does not have yet, a different one for each player, paid
//   from the shared wallet and sold once per player and shop.
//
// `list()` is what the keys and the wheel switch between, in the order it was found. `all`: every weapon,
// as in the main menu's stage and the DEV rooms. With nothing yet the player is unarmed (`armed`):
// `Arsenal` keeps a weapon in `current` but draws nothing and takes no input.
//
// Offers come from their own seeded streams (never the world stream), so the host can work out anyone's.
// Co-op: a guest tells the host what it takes or puts back (`arm` { r: room key, w: weapon, d: 1 or -1 });
// the host checks it against that guest's offer and keeps the list in `party`. Shots with a weapon the guest
// does not have are dropped (`allows`, asked by `Coop.remoteShot`). The shop goes through `Spores.spend`.
const Loadout = {
    all: true,
    own: [],            // weapon ids in the order they were found
    last: '',           // the last one of them in hand
    party: {},          // host: guest id -> weapon ids
    picked: {},         // host: guest id -> Set of elite rooms it had its weapon from
    bought: {},         // room key -> weapon this client bought there
    sold: {},           // host: guest id -> Set of shops it bought its weapon in
    busy: false,        // a guest's purchase is waiting for the host
    row: '',            // what the HUD row shows

    init() {
        Net.on('arm', (msg, from) => this.fromGuest(msg, from));
        Spores.kinds.weapon = {
            cost: (by, d) => this.cost(by, d),
            apply: (by, d) => this.sell(by, d)
        };
    },

    // A new run. `all`: with every weapon.
    reset(all) {
        this.all = !!all;
        this.own = [];
        this.last = '';
        this.party = {};
        this.picked = {};
        this.bought = {};
        this.sold = {};
        this.busy = false;
        Arsenal.select(Weapons.order[0], true);
    },

    // ------------------------------------------------------------------ who has what

    // The weapons of a player (the local one, or on the host a guest).
    of(id) {
        return this.all ? Weapons.order : id === Players.local.id ? this.own : this.party[id] || [];
    },

    list() {
        return this.all ? Weapons.order : this.own;
    },

    has(id) {
        return this.list().includes(id);
    },

    armed() {
        return this.all || this.own.length > 0;
    },

    // Still choosing in the start room.
    choosing() {
        return !this.all && !!Game.def && Game.def.type === 'start' && this.own.length < CONFIG.loadout.start;
    },

    allows(from, weapon) {
        return Settings.values.devMode || Twists.is('roulette') || this.of(from).includes(weapon);
    },

    // Every frame (`Arsenal.update`): back to a weapon of one's own once the roulette twist lets go.
    check() {
        const id = Arsenal.current.id;
        if (this.all || !this.own.length || Twists.holdsWeapon()) {
            return;
        }
        if (this.own.includes(id)) {
            this.last = id;
        } else {
            Arsenal.select(this.own.includes(this.last) ? this.last : this.own[0]);
        }
    },

    // ------------------------------------------------------------------ offers

    // Every weapon in a random order for one place and player.
    shuffled(what, key, id) {
        const rnd = Rng.make(Rng.hash(Rng.seed + '/arms/' + what + '/' + key + '/' + Board.slotOf(id)));
        const left = Weapons.order.slice();
        const out = [];
        while (left.length) {
            out.push(left.splice(Math.floor(rnd() * left.length), 1)[0]);
        }
        return out;
    },

    startOffer(id = Players.local.id) {
        return this.shuffled('start', '', id).slice(0, CONFIG.loadout.choices);
    },

    // The elite room's page: weapons this player does not have yet.
    offer(key, id = Players.local.id) {
        const own = this.of(id);
        return this.shuffled('pick', key, id).filter(w => !own.includes(w)).slice(0, CONFIG.loadout.pick);
    },

    shopOffer(key, id = Players.local.id) {
        const own = this.of(id);
        return this.shuffled('shop', key, id).find(w => !own.includes(w)) || null;
    },

    // ------------------------------------------------------------------ taking

    // Dev console, too: Loadout.gain('wand').
    gain(id) {
        if (!Weapons.get(id) || this.own.includes(id)) {
            return;
        }
        this.own.push(id);
        const w = Arsenal.weapons[id];
        w.ammo = w.reloadFrom = w.stats.mag;
        if (Arsenal.current === w) {
            w.equip();      // it was the one held unseen
        }
        Arsenal.select(id);
        this.last = id;
    },

    tell(key, id, d) {
        if (Coop.running && Net.isGuest) {
            Net.send({ t: 'arm', r: key, w: id, d });
        }
    },

    take(key, id) {
        this.tell(key, id, 1);
        this.gain(id);
    },

    // E at a stand in the start room.
    toggle(id) {
        const key = Game.roomKey;
        if (this.own.includes(id)) {
            this.tell(key, id, -1);
            this.own.splice(this.own.indexOf(id), 1);
            if (!this.own.length) {
                Arsenal.reset();
            } else if (Arsenal.current.id === id) {
                Arsenal.select(this.own[0]);
            }
            Sfx.play('close');
        } else if (this.own.length < CONFIG.loadout.start) {
            this.take(key, id);
            Sfx.play(this.choosing() ? 'open' : 'complete');
        } else {
            Sfx.play('error');
        }
    },

    // Called while a room is built: nobody leaves the start room with less than they should have.
    enter(node) {
        if (this.all || node.type === 'start') {
            return;
        }
        for (const id of this.startOffer()) {
            if (this.own.length < CONFIG.loadout.start && !this.own.includes(id)) {
                this.take('0:0', id);
            }
        }
        if (node.type === 'shop' && DevArena.isWeapons(Rng.seed) && Spores.writer()) {
            Spores.add(CONFIG.loadout.devSpores, 'dev');
        }
    },

    // ------------------------------------------------------------------ host checks

    fromGuest(msg, from) {
        const id = String(msg.w);
        const key = String(msg.r);
        const node = Shop.node(key);
        if (!Coop.running || !Net.isHost || !from || !node || !Weapons.get(id)) {
            return;
        }
        const own = this.party[from] || (this.party[from] = []);
        if (node.type === 'start') {
            if (msg.d < 0) {
                const p = Players.get(from);
                if (p && p.room === key && own.includes(id)) {
                    own.splice(own.indexOf(id), 1);
                }
            } else if (own.length < CONFIG.loadout.start && !own.includes(id) && this.startOffer(from).includes(id)) {
                own.push(id);
            }
            return;
        }
        const done = this.picked[from] || (this.picked[from] = new Set());
        if (node.arms && node.visited && !done.has(key) && this.offer(key, from).includes(id)) {
            done.add(key);
            own.push(id);
        }
    },

    // The shop's weapon stall (`Spores.kinds`): `by` is a player record.
    cost(by, d) {
        const key = String(d.r);
        const local = by === Players.local;
        const had = !!by && (local ? !!this.bought[key] : !!this.sold[by.id] && this.sold[by.id].has(key));
        if (this.all || had || !Shop.near(by, key, this.shopSpot()) || !this.shopOffer(key, by.id)) {
            return -1;
        }
        return CONFIG.loadout.price;
    },

    sell(by, d) {
        const key = String(d.r);
        const id = this.shopOffer(key, by.id);
        if (by !== Players.local) {
            (this.sold[by.id] || (this.sold[by.id] = new Set())).add(key);
            (this.party[by.id] || (this.party[by.id] = [])).push(id);
        }
        return { id };
    },

    // ------------------------------------------------------------------ the shop's stall

    shopSpot() {
        return Shop.front(CONFIG.loadout.shopAt[0], CONFIG.loadout.shopAt[1]);
    },

    buy() {
        const key = Game.roomKey;
        if (this.busy || this.bought[key] || !this.shopOffer(key)) {
            return;
        }
        if (Spores.total < CONFIG.loadout.price) {
            Sfx.play('error');
            return;
        }
        this.busy = Coop.running && Net.isGuest;
        Spores.spend('weapon', { r: key }, (ok, reply) => {
            this.busy = false;
            if (!ok || !reply || !Weapons.get(reply.id)) {
                Sfx.play('error');
                return;
            }
            this.bought[key] = reply.id;
            this.gain(reply.id);
            Sfx.play('complete');
            Shop.refresh();
        });
    },

    // ------------------------------------------------------------------ looks

    picture(id) {
        return 'media/weapons/icons/' + id + '.png';
    },

    css(id) {
        return '#' + new THREE.Color(Weapons.get(id).color).getHexString();
    },

    // What it does, in one line (the prompt at a stand or stall).
    line(id) {
        const d = Weapons.get(id);
        return d.about.main + '\n' + Keys.key('alt') + ': ' + d.about.alt;
    },

    // The start room's weapons (`Hideout.SPOTS`): the picture on the painted boards, a soft
    // light in its colour behind it and its name. Every material exists at build, so the loading screen compiles them.
    build(b) {
        const room = { stands: [], sign: null };
        const glow = b.hide.beams.geometry.attributes.color;
        this.startOffer().forEach((id, i) => {
            const S = Hideout.SPOTS[i];
            const [x, y, z] = S.at;
            const out = [Math.sin(S.yaw), Math.cos(S.yaw)];
            const pic = Hideout.pic(b, id, 2.05, 1.025, x + out[0] * 0.12, y, z + out[1] * 0.12, false, Shop.texture(this.picture(id)));
            pic.material.alphaTest = 0.4;
            pic.rotation.y = S.yaw;
            const tag = Hideout.pic(b, 'draw/name-' + id, 1.96, 0.49, x + out[0] * 0.08, y - Hideout.SIGN, z + out[1] * 0.08);
            tag.rotation.y = S.yaw;
            const c = new THREE.Color(Weapons.get(id).color);
            glow.setXYZ(i, c.r, c.g, c.b);
            room.stands.push({ id, x: S.stand[0], z: S.stand[1], pic, tag, yaw: S.yaw, color: c });
        });
        room.sign = Hideout.pic(b, 'sign', 2.8, 1.4, 0, 4.52, Hideout.WALL + 0.98, false, this.sign());
        room.sign.rotation.z = -0.015;
        b.arms = room;
    },

    // A picture for every number still to take, up to `CONFIG.loadout.start`.
    sign() {
        const left = CONFIG.loadout.start - this.own.length;
        return Hideout.texture('draw/sign-' + (left > 0 ? 'take-' + left : 'cart'));
    },

    // Every frame in the start room.
    update(dt, room) {
        const arms = room.arms;
        const n = this.own.join();
        if (arms.drawn !== n) {
            arms.drawn = n;
            // The tag, the light and the arrow of each (js/rooms/start.js).
            const { beams, picks } = room.hide;
            const glow = beams.geometry.attributes.color;
            const pick = picks.geometry.attributes.position;
            arms.stands.forEach((s, i) => {
                s.mine = this.own.includes(s.id);
                s.tag.material.map = Hideout.texture('draw/name-' + (s.mine ? 'taken' : s.id));
                s.pic.visible = !s.mine;
                const k = s.mine ? 0 : 1;
                glow.setXYZ(i, s.color.r * k, s.color.g * k, s.color.b * k);
                pick.setXYZ(i, s.pic.position.x, s.mine ? -9 : s.pic.position.y + Hideout.PICK, s.pic.position.z);
            });
            glow.needsUpdate = pick.needsUpdate = true;
            arms.sign.material.map = this.sign();
        }
        room.hide.beams.material.opacity = 0.32 + 0.07 * Math.sin(performance.now() / 1000 * 1.8);
        for (const s of arms.stands) {
            // It hangs on the boards and only turns a little toward the camera: more would push its end into them.
            const to = wrapAngle(Math.atan2(camera.position.x - s.pic.position.x, camera.position.z - s.pic.position.z) - s.yaw);
            s.pic.rotation.y = s.yaw + Math.max(-0.2, Math.min(0.2, to));
        }
        room.door.locked = this.choosing();
        let best = null;
        let bd = CONFIG.loadout.range;
        if (Game.present && !Players.local.down) {
            for (const s of arms.stands) {
                const d = Math.hypot(Player.pos.x - s.x, Player.pos.z - s.z);
                if (d < bd) {
                    bd = d;
                    best = s;
                }
            }
        }
        if (!best) {
            room.use = null;
            return;
        }
        if (!room.use || room.use.from !== best) {
            room.use = { from: best, text: '', act: () => this.toggle(best.id) };
        }
        room.use.text = this.prompt(best);
    },

    prompt(s) {
        const def = Weapons.get(s.id);
        const key = Keys.key('interact');
        if (s.mine) {
            return key + ': put ' + def.name + ' back';
        }
        return (this.choosing() ? key + ': take ' + def.name : def.name + ': put one back first') +
            ' (' + def.about.kind.toLowerCase() + ')\n' + this.line(s.id);
    },

    // The row of weapons over the ammo, with the key of each.
    drawRow(el) {
        const held = Arsenal.current.id;
        const now = this.all ? '' : this.own.join();
        if (this.row === now) {
            if (this.held !== held) {
                this.held = held;
                [...el.children].forEach((c, i) => c.classList.toggle('on', this.own[i] === held));
            }
            return;
        }
        this.row = now;
        this.held = held;
        el.textContent = '';
        (this.all ? [] : this.own).forEach((id, i) => {
            const cell = document.createElement('span');
            cell.className = 'wCell' + (id === held ? ' on' : '');
            const img = document.createElement('img');
            img.src = this.picture(id);
            img.alt = '';
            const n = document.createElement('i');
            n.textContent = i < 8 ? i + 1 : '';
            cell.append(n, img);
            el.appendChild(cell);
        });
    }
};
