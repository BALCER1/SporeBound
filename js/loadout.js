// Loadout: which weapons the local player has this run, and where new ones come from. Tunables in
// `CONFIG.loadout`; the pictures are media/weapons/icons/<id>.png (flat, 384 x 192).
//
// - The start room has a stand for each of `choices` weapons, drawn for each player on their own; two of
//   them (`start`) are taken with E, and put back with E. The door stays locked until then. Whoever is moved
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
    tex: {},            // card textures, cached for the session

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

    // A stand's card: name, kind, and whether it is taken.
    card(id, mine) {
        const key = id + '|' + mine;
        if (this.tex[key]) {
            return this.tex[key];
        }
        const def = Weapons.get(id);
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 128;
        const g = c.getContext('2d');
        const color = this.css(id);
        g.fillStyle = mine ? '#1d3028' : '#1b2030';
        g.fillRect(0, 0, 256, 128);
        g.strokeStyle = mine ? '#8fe0b8' : color;
        g.lineWidth = 6;
        g.strokeRect(3, 3, 250, 122);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#f2efe6';
        let size = 32;
        g.font = 'bold ' + size + 'px sans-serif';
        while (size > 14 && g.measureText(def.name).width > 228) {
            size -= 2;
            g.font = 'bold ' + size + 'px sans-serif';
        }
        g.fillText(def.name, 128, 42);
        g.font = '600 24px sans-serif';
        g.fillStyle = mine ? '#8fe0b8' : '#a3acbc';
        g.fillText(mine ? 'Yours' : def.about.kind, 128, 88);
        const t = new THREE.CanvasTexture(c);
        this.tex[key] = t;
        return t;
    },

    // The start room's stands: a plinth each with its card, the weapon's picture floating above it and a
    // faint beam. Every material exists at build, so the loading screen compiles them.
    build(b) {
        const room = { stands: [], sign: null };
        this.startOffer().forEach((id, i) => {
            const [x, z] = CONFIG.loadout.stands[i];
            const color = Weapons.get(id).color;
            b.box(x, 0, z, 1.0, 0.25, 1.0, 0x8d9099);
            b.box(x, 0.25, z, 0.7, 0.7, 0.7, 0xb4b7bf);
            b.deco(x, 0.95, z, 0.9, 0.08, 0.9, color);
            const card = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.48), new THREE.MeshBasicMaterial({ map: this.card(id, false) }));
            card.position.set(x, 0.66, z + 0.37);
            b.group.add(card);
            const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.85),
                new THREE.MeshBasicMaterial({ map: Shop.texture(this.picture(id)), alphaTest: 0.4, side: THREE.DoubleSide }));
            pic.position.set(x, 1.62, z);
            b.group.add(pic);
            const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 2.6, 16, 1, true),
                new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
            beam.position.set(x, 1.03 + 1.3, z);
            b.group.add(beam);
            room.stands.push({ id, x, z: z + 0.9, card, pic, beam, phase: i * 1.7 });
        });
        room.sign = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.09), new THREE.MeshBasicMaterial({ map: this.sign(), side: THREE.DoubleSide }));
        room.sign.position.set(0, 3.35, CONFIG.loadout.stands[2][1] - 0.6);
        b.group.add(room.sign);
        b.arms = room;
    },

    sign() {
        const left = CONFIG.loadout.start - this.own.length;
        return DevArena.sign(left <= 0 ? 'Good to go' : this.own.length ? 'Take ' + left + ' more' : 'Take ' + left + ' weapons', left <= 0 ? 0x8fe0b8 : 0xe0b95a);
    },

    // Every frame in the start room.
    update(dt, room) {
        const arms = room.arms;
        const n = this.own.join();
        if (arms.drawn !== n) {
            arms.drawn = n;
            for (const s of arms.stands) {
                s.mine = this.own.includes(s.id);
                s.card.material.map = this.card(s.id, s.mine);
                s.pic.visible = !s.mine;
            }
            arms.sign.material.map = this.sign();
        }
        const now = performance.now() / 1000;
        for (const s of arms.stands) {
            s.pic.rotation.y = Math.atan2(camera.position.x - s.pic.position.x, camera.position.z - s.pic.position.z);
            s.pic.position.y = 1.62 + Math.sin(now * 1.5 + s.phase) * 0.05;
            s.beam.material.opacity = s.mine ? 0.01 : 0.05 + 0.02 * Math.sin(now * 1.8 + s.phase);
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
