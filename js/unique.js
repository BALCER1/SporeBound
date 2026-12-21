// UniqueRoom: the Unique room's three plinths (js/rooms/unique.js builds the hall and calls `build` and
// `update`). Every room on map layer `CONFIG.unique.layer` is a Unique room (js/map.js), so every path
// passes one. It shows every unique item (`offer`); each player takes one of their own, once per run
// (the run is one chapter for now), and the others stay for teammates. Tunables in `CONFIG.unique`.
//
// Taking goes through `Spores.spend('unique', ...)` at no cost, the host-checked request the shop uses:
// the host (or singleplayer) runs `cost` (-1 = refused: down, not in that Unique room, too far from the
// plinth, a bad plinth, or already took one this run) and `grant` (remembers the pick in `taken`, and
// for a guest allows the item in `Board.allow` before its layout arrives). The taker then gives itself
// the item; with no room in the grid the inventory opens with it in hand (`must`).
const UniqueRoom = {
    taken: {},          // host: player id -> unique id taken this run
    mineBy: {},         // this client: room key -> the unique it took there
    busy: false,        // a guest's request is on its way to the host
    tex: {},            // card textures, cached for the session

    init() {
        Spores.kinds.unique = {
            cost: (by, d) => this.cost(by, d),
            apply: (by, d) => this.grant(by, d)
        };
    },

    reset() {
        this.taken = {};
        this.mineBy = {};
        this.busy = false;
        this.refresh();
    },

    // Every unique item, in registration order: one per plinth.
    offer() {
        return Items.order.filter(id => Items.get(id).rarity === 'unique').slice(0, CONFIG.unique.plinths.length);
    },

    node(key) {
        const [layer, index] = String(key).split(':').map(Number);
        return RunMap.layers[layer] ? RunMap.layers[layer][index] || null : null;
    },

    // Where a taker stands: in front of the plinth, toward the entrance (+z). A pure function of
    // CONFIG, so the host can check guests without the room.
    spot(slot) {
        const p = CONFIG.unique.plinths[slot];
        return { x: p[0], z: p[1] + 1.3 };
    },

    mine(key) {
        return this.mineBy[key] || null;
    },

    // This client took a unique somewhere this run.
    chosen() {
        return Object.keys(this.mineBy).length > 0;
    },

    // ------------------------------------------------------------------ host checks (Spores.kinds)

    cost(by, d) {
        const key = String(d.r);
        const s = d.s | 0;
        const node = this.node(key);
        if (!by || by.down || !node || node.type !== 'unique' || s < 0 || s >= this.offer().length || this.taken[by.id]) {
            return -1;
        }
        const local = by === Players.local;
        if (local ? !(Game.present && Game.roomKey === key) : by.room !== key) {
            return -1;
        }
        const at = this.spot(s);
        return Math.hypot(by.pos.x - at.x, by.pos.z - at.z) < CONFIG.unique.range + (local ? 0.6 : 2) ? 0 : -1;
    },

    grant(by, d) {
        const id = this.offer()[d.s | 0];
        this.taken[by.id] = id;
        if (by !== Players.local) {
            const a = Board.allow[by.id] || (Board.allow[by.id] = {});
            a[id] = (a[id] || 0) + 1;
        }
        return { id };
    },

    // ------------------------------------------------------------------ local actions

    take(slot) {
        const key = Game.roomKey;
        if (this.busy || this.chosen()) {
            Sfx.play('error');
            return;
        }
        const want = this.offer()[slot];
        this.busy = Coop.running && Net.isGuest;
        Spores.spend('unique', { r: key, s: slot }, (ok, reply) => {
            this.busy = false;
            if (!ok) {
                Sfx.play('error');
                return;
            }
            const id = reply && Items.get(reply.id) ? reply.id : want;
            this.mineBy[key] = id;
            this.refresh();
            const it = Items.give(id)[0];
            Sfx.play('complete');
            if (it && it.x < 0) {
                // No room: place it, swap something out, or turn something into Spores.
                Inventory.open({ hold: it, must: true });
            }
        });
    },

    // ------------------------------------------------------------------ the room

    // A plinth's card: the item's name, what it does, and its state for this player.
    card(def, state) {
        const key = def.id + '|' + state;
        if (this.tex[key]) {
            return this.tex[key];
        }
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 128;
        const g = c.getContext('2d');
        const gold = CONFIG.items.rarities.unique.color;
        g.fillStyle = state === 'open' ? '#211b10' : '#1a1c22';
        g.fillRect(0, 0, 256, 128);
        g.strokeStyle = state === 'open' ? gold : '#4a4e58';
        g.lineWidth = 6;
        g.strokeRect(3, 3, 250, 122);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = state === 'open' ? '#f6ecc8' : '#9aa0ab';
        let size = 30;
        g.font = 'bold ' + size + 'px sans-serif';
        while (size > 14 && g.measureText(def.name).width > 228) {
            size -= 2;
            g.font = 'bold ' + size + 'px sans-serif';
        }
        g.fillText(def.name, 128, 40);
        const line = state === 'yours' ? 'Yours' : state === 'other' ? 'You chose another' : def.desc.replace(/\.$/, '');
        size = 22;
        g.font = '600 ' + size + 'px sans-serif';
        while (size > 12 && g.measureText(line).width > 232) {
            size -= 1;
            g.font = '600 ' + size + 'px sans-serif';
        }
        g.fillStyle = state === 'open' ? gold : '#7d838f';
        g.fillText(line, 128, 86);
        const t = new THREE.CanvasTexture(c);
        this.tex[key] = t;
        return t;
    },

    // Three plinths: a stone base and column with a gold cap, an inlay on the floor, a card on the
    // front, the item's picture floating above (turned to the camera each frame) and a faint beam of
    // light. All materials exist at build, so the loading screen compiles them; a pick only swaps a
    // card's map and the beam's opacity.
    build(b, node) {
        const gold = new THREE.Color(CONFIG.items.rarities.unique.color).getHex();
        const room = { key: node.layer + ':' + node.index, stands: [] };
        this.offer().forEach((id, slot) => {
            const [px, pz] = CONFIG.unique.plinths[slot];
            const def = Items.get(id);
            b.deco(px, 0, pz, 2.8, 0.02, 2.8, 0x5c4a1e);
            b.deco(px, 0.01, pz, 2.4, 0.02, 2.4, 0x2a2418);
            b.box(px, 0, pz, 1.6, 0.3, 1.6, 0x3b3328);
            b.box(px, 0.3, pz, 1.0, 0.75, 1.0, 0x544736);
            b.deco(px, 1.05, pz, 1.3, 0.1, 1.3, gold);
            const card = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.48), new THREE.MeshBasicMaterial({ map: this.card(def, 'open') }));
            card.position.set(px, 0.68, pz + 0.51);
            b.group.add(card);
            const sh = Items.shape(id, 0);
            const s = Math.min(0.5, 0.95 / Math.max(sh.w, sh.h));
            const pic = new THREE.Mesh(new THREE.PlaneGeometry(sh.w * s, sh.h * s),
                new THREE.MeshBasicMaterial({ map: Shop.texture('media/items/' + id + '.png'), alphaTest: 0.5, side: THREE.DoubleSide }));
            pic.position.set(px, 1.45 + sh.h * s / 2, pz);
            pic.userData.y = pic.position.y;
            b.group.add(pic);
            const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 3.4, 16, 1, true),
                new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
            beam.position.set(px, 1.15 + 1.7, pz);
            b.group.add(beam);
            const at = this.spot(slot);
            room.stands.push({ slot, id, x: at.x, z: at.z, card, pic, beam, phase: slot * 2.1 });
        });
        b.unique = room;
        return room;
    },

    // Cards, pictures and beams follow this player's pick.
    draw(room) {
        const mine = this.mine(room.key);
        const any = this.chosen();
        for (const st of room.stands) {
            const state = mine === st.id ? 'yours' : any ? 'other' : 'open';
            st.card.material.map = this.card(Items.get(st.id), state);
            st.pic.visible = state !== 'yours';
            st.open = state === 'open';
        }
    },

    refresh() {
        const room = Game.room;
        if (room && room.unique) {
            this.draw(room.unique);
        }
    },

    // Every frame in the Unique room (every client): pictures turn to the camera and bob, beams
    // breathe, and the plinth the local player stands at offers its E action (`room.use`).
    update(dt, room) {
        const u = room.unique;
        if (!u) {
            return;
        }
        if (u.drawn !== this.mine(u.key) + '|' + this.chosen()) {
            u.drawn = this.mine(u.key) + '|' + this.chosen();
            this.draw(u);
        }
        const now = performance.now() / 1000;
        for (const st of u.stands) {
            st.pic.rotation.y = Math.atan2(camera.position.x - st.pic.position.x, camera.position.z - st.pic.position.z);
            st.pic.position.y = st.pic.userData.y + Math.sin(now * 1.4 + st.phase) * 0.06;
            st.beam.material.opacity = st.open ? 0.1 + 0.05 * Math.sin(now * 1.8 + st.phase) : 0.03;
        }
        let best = null;
        let bd = CONFIG.unique.range;
        if (Game.present && !Players.local.down) {
            for (const st of u.stands) {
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
            room.use = { from: best, text: '', act: () => this.take(best.slot) };
        }
        room.use.text = this.prompt(u, best);
    },

    prompt(u, st) {
        const def = Items.get(st.id);
        if (this.mine(u.key) === st.id) {
            return def.name + ': yours';
        }
        if (this.chosen()) {
            return def.name + ': you already chose a unique this chapter';
        }
        return Keys.key('interact') + ': take ' + def.name + ' (unique): ' + def.desc;
    }
};
