// The shop: item stands and a healing stand in the shop room, paid from the Spores wallet
// (js/spores.js). Tunables in `CONFIG.shop`; the room itself is js/rooms/shop.js, which calls `build`
// and `update`.
//
// Stock: one item per stall (`CONFIG.shop.stalls`) per shop room, rolled like the event board's cards
// (`Items.roll`) on the room's own seeded stream (`stock(key)`), so every client has the same stock.
// Each costs the item's full value (`Items.value`). The stock is shared: whoever buys a stand first
// gets it and it is sold for everyone (`sold[key]`, owned by the host, broadcast as `shop`
// { r: room key, s: sold slots }). The healing stand heals `heal.amount` of max HP for `heal.price`,
// any number of times, but not at full health.
//
// E at a stand (`room.use`, run by `Life`) calls `buy(slot)` or `heal()`, which go through
// `Spores.spend('shop' | 'heal')`: the host checks the buyer stands in that shop room near the stand,
// is not down, and the stand is unsold (`cost`), then marks it sold and, for a guest, allows the item
// in `Board.allow` before its layout arrives (`sell`). A bought item goes to the first free spot; with
// no room the inventory opens with it in hand.
//
// The room is a market: a stall per item along the side walls (`stall`: back shelf, counter, posts, a
// striped awning in the item's rarity colour, a sign with the name and price), the item's picture on
// the counter, and a smaller healing stall by the entrance. Behind each counter a 2D shopkeeper
// (`keeper`: a flat pixel-art sprite, media/shop/keeper-*.png, placeholder art) turns to face the
// nearest player in the room (`stare`). Cosmetic, worked out on every client from the player records.
const Shop = {
    sold: {},           // room key -> Set of sold stand slots
    busy: false,        // a guest's purchase is waiting for the host
    tex: {},            // cached picture and sign textures (room unloads free materials, not textures)

    init() {
        Net.on('shop', msg => this.fromHost(msg));
        Spores.kinds.shop = {
            cost: (by, d) => this.cost(by, d),
            apply: (by, d) => this.sell(by, d)
        };
        Spores.kinds.heal = {
            cost: (by, d) => this.healCost(by, d),
            apply: by => {
                if (by === Players.local) {
                    this.healSelf();
                }
                return {};
            }
        };
    },

    reset() {
        this.sold = {};
        this.busy = false;
    },

    // ------------------------------------------------------------------ stock and places

    node(key) {
        const [l, i] = String(key).split(':').map(Number);
        return (RunMap.layers[l] && RunMap.layers[l][i]) || null;
    },

    stock(key) {
        const l = Number(String(key).split(':')[0]) || 0;
        const t = Math.max(0, Math.min(1, l / Math.max(1, RunMap.layers.length - 1)));
        const rnd = Rng.make(Rng.hash(Rng.seed + '/shop/' + key));
        return Items.roll(rnd, CONFIG.shop.stalls.length, t);
    },

    // Stall layout across the room (x from the wall's inner face, toward the middle): back shelf,
    // keeper, counter, the counter's front edge, where a buyer stands.
    WALL: 10,           // the shop room's half width (js/rooms/shop.js builds it 20 m wide)
    AT: { shelf: 0.25, keeper: 0.95, counter: 1.75, front: 2.1, buyer: 2.7 },

    // Where a buyer stands in front of a stall: side -1 (left wall) or 1 (right wall), z along the room.
    front(side, z) {
        return { x: side * (this.WALL - this.AT.buyer), z };
    },

    spot(slot) {
        const [side, z] = CONFIG.shop.stalls[slot];
        return this.front(side, z);
    },

    healSpot() {
        return this.front(CONFIG.shop.healAt[0], CONFIG.shop.healAt[1]);
    },

    isSold(key, slot) {
        return !!this.sold[key] && this.sold[key].has(slot);
    },

    // A living player standing in this shop room, near `at`. The host checks guests from their
    // synced state with some slack for lag.
    near(by, key, at) {
        const node = this.node(key);
        if (!by || by.down || !node || node.type !== 'shop') {
            return false;
        }
        const local = by === Players.local;
        if (local ? !(Game.present && Game.roomKey === key) : by.room !== key) {
            return false;
        }
        return Math.hypot(by.pos.x - at.x, by.pos.z - at.z) < CONFIG.shop.range + (local ? 0.6 : 2);
    },

    // ------------------------------------------------------------------ host checks (Spores.kinds)

    cost(by, d) {
        const key = String(d.r);
        const s = d.s | 0;
        if (s < 0 || s >= CONFIG.shop.stalls.length || this.isSold(key, s) || !this.near(by, key, this.spot(s))) {
            return -1;
        }
        return Items.value(this.stock(key)[s]);
    },

    sell(by, d) {
        const key = String(d.r);
        const s = d.s | 0;
        const id = this.stock(key)[s];
        (this.sold[key] || (this.sold[key] = new Set())).add(s);
        if (by !== Players.local) {
            const a = Board.allow[by.id] || (Board.allow[by.id] = {});
            a[id] = (a[id] || 0) + 1;
        }
        if (Coop.running && Net.isHost) {
            Net.broadcast({ t: 'shop', r: key, s: [...this.sold[key]] });
        }
        this.refresh();
        return { id };
    },

    healCost(by, d) {
        const key = String(d.r);
        if (!this.near(by, key, this.healSpot())) {
            return -1;
        }
        const full = by === Players.local ? Vitals.hp >= Vitals.max : !(by.hpF < 0.999);
        return full ? -1 : CONFIG.shop.heal.price;
    },

    healSelf() {
        Vitals.heal(Math.round(Vitals.max * CONFIG.shop.heal.amount));
    },

    fromHost(msg) {
        if (!Coop.running || Net.isHost || !Array.isArray(msg.s)) {
            return;
        }
        this.sold[String(msg.r)] = new Set(msg.s.map(Number));
        this.refresh();
    },

    // ------------------------------------------------------------------ the local player

    buy(slot) {
        const key = Game.roomKey;
        if (this.busy || this.isSold(key, slot)) {
            return;
        }
        const id = this.stock(key)[slot];
        if (Spores.total < Items.value(id)) {
            Sfx.play('error');
            return;
        }
        this.busy = Coop.running && Net.isGuest;
        Spores.spend('shop', { r: key, s: slot }, (ok, reply) => {
            this.busy = false;
            if (!ok) {
                Sfx.play('error');
                return;
            }
            if (!Spores.writer()) {
                (this.sold[key] || (this.sold[key] = new Set())).add(slot);
                this.refresh();
            }
            const it = Items.give((reply && Items.get(reply.id)) ? reply.id : id)[0];
            Sfx.play('open');
            if (it && it.x < 0) {
                // No room: place it, swap something out, or turn something into Spores.
                Inventory.open({ hold: it, must: true });
            }
        });
    },

    heal() {
        const key = Game.roomKey;
        if (this.busy || Vitals.hp >= Vitals.max) {
            return;
        }
        if (Spores.total < CONFIG.shop.heal.price) {
            Sfx.play('error');
            return;
        }
        this.busy = Coop.running && Net.isGuest;
        Spores.spend('heal', { r: key }, ok => {
            this.busy = false;
            if (!ok) {
                Sfx.play('error');
                return;
            }
            if (!Spores.writer()) {
                this.healSelf();
            }
            Sfx.play('complete');
        });
    },

    // ------------------------------------------------------------------ the room

    texture(path) {
        return this.tex[path] || (this.tex[path] = new THREE.TextureLoader().load(path));
    },

    // A sign: the name on top, the price (or a note) below, a colour bar at the bottom.
    sign(name, line, color) {
        const key = name + '|' + line + '|' + color;
        if (this.tex[key]) {
            return this.tex[key];
        }
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = '#1b2030';
        g.fillRect(0, 0, 256, 128);
        g.fillStyle = color;
        g.fillRect(0, 116, 256, 12);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#f2efe6';
        let size = 32;
        g.font = 'bold ' + size + 'px sans-serif';
        while (size > 14 && g.measureText(name).width > 236) {
            size -= 2;
            g.font = 'bold ' + size + 'px sans-serif';
        }
        g.fillText(name, 128, 38);
        g.font = 'bold 30px sans-serif';
        const w = g.measureText(line).width;
        if (/^\d+$/.test(line)) {
            // The price, after a spore dot.
            const x = 128 - (w + 34) / 2;
            g.fillStyle = '#7fd8a8';
            g.beginPath();
            g.arc(x + 12, 84, 12, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#f2efe6';
            g.textAlign = 'left';
            g.fillText(line, x + 34, 85);
        } else {
            g.fillStyle = '#a3acbc';
            g.fillText(line, 128, 85);
        }
        const t = new THREE.CanvasTexture(c);
        this.tex[key] = t;
        return t;
    },

    // One market stall against a side wall (`side` -1 left, 1 right), `w` long along the room, facing
    // the middle: back shelf with jars, counter, corner posts, a striped awning in `color`, a sign on
    // the awning's front edge and the item's picture on the counter, at most `most` m across.
    stall(b, side, z, w, picture, pw, ph, color, most = 0.62) {
        const A = this.AT;
        const X = d => side * (this.WALL - d);
        const wood = 0x6b4a2f;
        const dark = 0x3e2a1b;
        const hex = new THREE.Color(color).getHex();
        // Back shelf: an open case (back, sides, top) with boards and a few jars.
        b.solid(X(A.shelf), 0, z, 0.5, 2.1, w);
        b.deco(X(0.04), 0, z, 0.08, 2.1, w, dark);
        b.deco(X(A.shelf), 2.04, z, 0.5, 0.06, w, dark);
        for (const s of [-1, 1]) {
            b.deco(X(A.shelf), 0, z + s * (w / 2 - 0.03), 0.5, 2.04, 0.06, dark);
        }
        for (const y of [0.75, 1.2, 1.65]) {
            b.deco(X(A.shelf + 0.02), y, z, 0.42, 0.05, w - 0.12, wood);
            for (let k = 0; k < 4; k++) {
                const jar = [0x8fd6a4, 0xc99872, 0x9fc3d8, 0xe8c36a][(k + Math.round(y * 4)) % 4];
                b.deco(X(A.shelf + 0.12), y + 0.05, z - w / 2 + 0.35 + k * (w - 0.7) / 3, 0.18, 0.22, 0.18, jar);
            }
        }
        // Counter: body, a lighter top, a stripe in the stall's colour along the front.
        b.box(X(A.counter), 0, z, 0.7, 1.0, w, wood);
        b.deco(X(A.counter), 1.0, z, 0.8, 0.06, w + 0.1, 0x9a7650);
        b.deco(X(A.front - 0.01), 0.62, z, 0.03, 0.14, w, hex);
        // Corner posts at the counter's front.
        for (const s of [-1, 1]) {
            b.box(X(A.front - 0.08), 0, z + s * (w / 2 - 0.08), 0.14, 2.75, 0.14, dark);
        }
        // Striped awning, sloping from the wall down to past the posts.
        const aw = new THREE.Group();
        const run = A.front + 0.45;
        const drop = 0.6;
        aw.position.set(X(run / 2), 3.12 - drop / 2, z);
        aw.rotation.z = side * Math.atan2(drop, run);
        b.group.add(aw);
        const n = 6;
        for (let k = 0; k < n; k++) {
            const strip = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(run, drop), 0.06, w / n + 0.01),
                b.mat(k % 2 ? 0xefe6d2 : hex));
            strip.position.z = -w / 2 + (k + 0.5) * w / n;
            strip.userData.fixed = true;
            aw.add(strip);
        }
        // Scalloped valance hanging off the front edge.
        for (let k = 0; k < n; k++) {
            b.deco(X(run - 0.02), 2.36, z - w / 2 + (k + 0.5) * w / n, 0.04, 0.2, w / n - 0.06, k % 2 ? 0xefe6d2 : hex);
        }
        // The sign stands on the awning's front edge, facing the middle of the room.
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({ map: null }));
        sign.position.set(X(run - 0.05), 2.98, z);
        sign.rotation.y = -side * Math.PI / 2;
        b.group.add(sign);
        // The item's picture on the counter, turned toward the camera each frame. It stands to the
        // buyer's left, clear of the shopkeeper and of the prompt in the middle of the screen.
        const s = Math.min(most * 0.65, most / Math.max(pw, ph));
        const pic = new THREE.Mesh(new THREE.PlaneGeometry(pw * s, ph * s),
            new THREE.MeshBasicMaterial({ map: this.texture(picture), alphaTest: 0.5, side: THREE.DoubleSide }));
        pic.position.set(X(A.counter), 1.08 + ph * s / 2, z - side * Math.min(0.65, w / 2 - 0.45));
        pic.userData.y = pic.position.y;
        b.group.add(pic);
        const at = this.front(side, z);
        return { x: at.x, z: at.z, pic, sign, phase: z * 0.7 };
    },

    // Picture textures are pixel art: nearest filtering, no mipmaps, so they stay crisp.
    pixels(path) {
        const t = this.texture(path);
        t.magFilter = THREE.NearestFilter;
        t.minFilter = THREE.NearestFilter;
        t.generateMipmaps = false;
        return t;
    },

    // A 2D shopkeeper behind a counter: one flat pixel-art sprite on a step, so it shows above the
    // counter from the waist up.
    keeper(b, side, z, picture) {
        const x = side * (this.WALL - this.AT.keeper);
        const step = 0.35;
        b.box(x, 0, z, 0.8, step, 0.9, 0x3e2a1b);
        b.solid(x, 0, z, 0.5, step + 2.1, 0.5);
        const sprite = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2),
            new THREE.MeshBasicMaterial({ map: this.pixels(picture), alphaTest: 0.5, side: THREE.DoubleSide }));
        sprite.position.set(x, step + 1.1, z);
        b.group.add(sprite);
        // Faces the middle of the room until someone comes in.
        const yaw = -side * Math.PI / 2;
        sprite.rotation.y = yaw;
        return { x, z, head: sprite, yaw };
    },

    // Every keeper turns to face the nearest player in the room (the local camera, or a teammate's
    // eye), at `keeper.turn` rad/s, so it swings round when someone else comes closer.
    stare(dt, shop) {
        const step = CONFIG.shop.keeper.turn * dt;
        const L = Players.local;
        for (const k of shop.keepers) {
            let tx = 0;
            let tz = 0;
            let best = Infinity;
            for (const p of Players.list) {
                if (p.dead || (p.local ? !Game.present : !p.inRoom)) {
                    continue;
                }
                const e = p === L ? camera.position : p.eye;
                const d = (e.x - k.x) * (e.x - k.x) + (e.z - k.z) * (e.z - k.z);
                if (d < best) {
                    best = d;
                    tx = e.x;
                    tz = e.z;
                }
            }
            if (best === Infinity) {
                continue;
            }
            const off = wrapAngle(Math.atan2(tx - k.x, tz - k.z) - k.yaw);
            k.yaw = wrapAngle(k.yaw + Math.max(-step, Math.min(step, off)));
            k.head.rotation.y = k.yaw;
        }
    },

    // Called from the shop room's `build`: every client builds the same market.
    build(b, node) {
        const key = node.layer + ':' + node.index;
        const C = CONFIG.shop;
        const shop = { key, stands: [], heal: null, keepers: [] };
        this.stock(key).forEach((id, slot) => {
            const def = Items.get(id);
            const sh = Items.shape(id, 0);
            const [side, z] = C.stalls[slot];
            const st = this.stall(b, side, z, C.width, 'media/items/' + id + '.png', sh.w, sh.h, CONFIG.items.rarities[def.rarity].color);
            st.slot = slot;
            st.id = id;
            shop.stands.push(st);
            shop.keepers.push(this.keeper(b, side, z, 'media/shop/keeper-' + (slot % 4) + '.png'));
        });
        const [hside, hz] = C.healAt;
        shop.heal = this.stall(b, hside, hz, C.width * 0.8, 'media/shop/heal.png', 2, 2, '#d24a4a');
        shop.heal.sign.material.map = this.sign('Healing +' + Math.round(C.heal.amount * 100) + '%', String(C.heal.price), '#d24a4a');
        shop.keepers.push(this.keeper(b, hside, hz, 'media/shop/keeper-heal.png'));
        // The weapon stall (js/loadout.js): what is on it is this player's own offer.
        const id = Loadout.shopOffer(key);
        const [aside, az] = CONFIG.loadout.shopAt;
        shop.arms = this.stall(b, aside, az, C.width, Loadout.picture(id || Weapons.order[0]), 2, 1, id ? Loadout.css(id) : '#8d9099', 0.95);
        shop.arms.id = id;
        shop.keepers.push(this.keeper(b, aside, az, 'media/shop/keeper-arms.png'));
        b.shop = shop;
        this.draw(shop);
    },

    // Signs and pictures from the sold state.
    draw(shop) {
        for (const st of shop.stands) {
            const def = Items.get(st.id);
            const sold = this.isSold(shop.key, st.slot);
            st.pic.visible = !sold;
            st.sign.material.map = sold ? this.sign(def.name, 'Sold', '#3a3f4a')
                : this.sign(def.name, String(Items.value(st.id)), CONFIG.items.rarities[def.rarity].color);
        }
        const st = shop.arms;
        const sold = !st.id || !!Loadout.bought[shop.key];
        const name = st.id ? Weapons.get(st.id).name : 'Weapons';
        st.pic.visible = !sold;
        st.sign.material.map = sold ? this.sign(name, st.id ? 'Sold' : 'You have them all', '#3a3f4a')
            : this.sign(name, String(CONFIG.loadout.price), Loadout.css(st.id));
    },

    refresh() {
        const room = Game.room;
        if (room && room.shop) {
            this.draw(room.shop);
        }
    },

    // Every frame in the shop room (every client): keepers face the nearest player, pictures turn to
    // the camera and bob, and the stall the local player stands at offers its E action (`room.use`).
    update(dt, room) {
        const shop = room.shop;
        if (!shop) {
            return;
        }
        this.stare(dt, shop);
        const now = performance.now() / 1000;
        const all = shop.stands.concat(shop.heal, shop.arms);
        for (const st of all) {
            st.pic.rotation.y = Math.atan2(camera.position.x - st.pic.position.x, camera.position.z - st.pic.position.z);
            st.pic.position.y = st.pic.userData.y + Math.sin(now * 1.6 + st.phase) * 0.04;
        }
        let best = null;
        let bd = CONFIG.shop.range;
        if (Game.present && !Players.local.down) {
            for (const st of all) {
                const d = Math.hypot(Player.pos.x - st.x, Player.pos.z - st.z);
                if (d < bd) {
                    bd = d;
                    best = st;
                }
            }
        }
        if (!best) {
            room.use = null;
            return;
        }
        if (!room.use || room.use.from !== best) {
            room.use = { from: best, text: '', act: best === shop.heal ? () => this.heal() : best === shop.arms ? () => Loadout.buy() : () => this.buy(best.slot) };
        }
        room.use.text = this.prompt(shop, best);
    },

    prompt(shop, st) {
        const key = Keys.key('interact');
        const have = Spores.total;
        if (st === shop.heal) {
            const price = CONFIG.shop.heal.price;
            if (Vitals.hp >= Vitals.max) {
                return 'Healing: you are at full health';
            }
            return key + ': heal ' + Math.round(CONFIG.shop.heal.amount * 100) + '% for ' + price + ' Spores' +
                (have < price ? '  (you have ' + have + ')' : '');
        }
        if (st === shop.arms) {
            const w = Weapons.get(st.id);
            if (!w) {
                return 'You have every weapon there is';
            }
            const price = CONFIG.loadout.price;
            return Loadout.bought[shop.key] ? w.name + ': sold' : key + ': buy ' + w.name + ' (' + w.about.kind.toLowerCase() + ') for ' + price + ' Spores' +
                (have < price ? '  (you have ' + have + ')' : '') + '\n' + Loadout.line(st.id);
        }
        const def = Items.get(st.id);
        if (this.isSold(shop.key, st.slot)) {
            return def.name + ': sold';
        }
        const price = Items.value(st.id);
        return key + ': buy ' + def.name + ' (' + def.rarity + ') for ' + price + ' Spores' +
            (have < price ? '  (you have ' + have + ')' : '') + '\n' + def.desc;
    }
};
