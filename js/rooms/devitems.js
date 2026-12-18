// The dev item room: a chest and a stand for every registered item (`Items.order`), so items can be
// tried without the pick screen. With dev mode on, pick "Item room" in the start list beside the
// main menu's DEV button and start a run: the map is this one room (`DevArena.ITEMS_SEED`).
// E at a stand takes one copy of that item, E at the chest one copy of every item, E at the red bin
// drops every item. The room grows a row of stands per `CONFIG.devItems.perRow` items.
// Co-op: run items belong to the player who takes them and live on their own client, so this needs
// no messages: every client builds the same room and each player takes their own items.
const DevItems = {
    // An item's look on its stand: one cube per filled cell of its grid shape, in its rarity colour.
    model(def, cell) {
        const g = new THREE.Group();
        const color = new THREE.Color(CONFIG.items.rarities[def.rarity].color);
        const mat = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.3 });
        const geo = new THREE.BoxGeometry(cell * 0.9, cell * 0.9, cell * 0.9);
        const rows = def.shape.length;
        const cols = Math.max(...def.shape.map(r => r.length));
        def.shape.forEach((row, y) => row.forEach((v, x) => {
            if (v) {
                const m = new THREE.Mesh(geo, mat);
                m.position.set((x - (cols - 1) / 2) * cell, ((rows - 1) / 2 - y) * cell, 0);
                g.add(m);
            }
        }));
        return g;
    },

    sign(b, text, color, x, y, z) {
        const s = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.64),
            new THREE.MeshBasicMaterial({ map: DevArena.sign(text, color) }));
        s.position.set(x, y, z);
        b.group.add(s);
        return s;
    }
};

Rooms.register('devitems', {
    name: 'Dev item room',
    color: 0x6f6a5e,
    hidden: true,       // not in the map legend, never picked by the map generator
    build(b) {
        const C = CONFIG.devItems;
        const ids = Items.order.slice();
        const rows = Math.max(1, Math.ceil(ids.length / C.perRow));
        const width = Math.max(C.width, C.perRow * C.gap + 6);
        const length = Math.max(C.length, 15 + rows * C.rowGap);
        const { L } = RoomKit.basicRoom(b, { color: this.color, width, length, height: C.height });
        const key = () => Keys.key('interact');
        b.uses = [];

        // The chest, just ahead of the spawn: E takes one copy of every item.
        const cz = L - 6;
        b.box(0, 0, cz, 1.4, 0.7, 0.9, 0x6b4a2b);
        b.deco(0, 0.28, cz, 1.44, 0.1, 0.94, 0xc9a548);
        const hinge = new THREE.Group();
        hinge.position.set(0, 0.7, cz - 0.45);
        const lid = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.28, 0.92), b.mat(0x7a5532));
        lid.position.set(0, 0.14, 0.46);
        hinge.add(lid);
        b.group.add(hinge);
        DevItems.sign(b, 'Every item', 0xc9a548, 0, 1.75, cz - 0.3);
        b.chest = { hinge, open: 0, t: 0 };
        b.uses.push({
            x: 0, z: cz,
            text: () => key() + ': take one of every item (' + Items.order.length + ')',
            act: () => {
                for (const id of Items.order) {
                    Items.give(id);
                }
                b.chest.t = 1.2;
                Sfx.play('open');
            }
        });

        // The bin beside it: E drops every item.
        b.box(3.2, 0, cz, 0.8, 0.9, 0.8, 0xa83a3a);
        DevItems.sign(b, 'Drop all', 0xd9534f, 3.2, 1.75, cz - 0.2);
        b.uses.push({
            x: 3.2, z: cz,
            text: () => key() + ': drop all items (you have ' + Items.owned.length + ')',
            act: () => {
                Items.clear();
                Sfx.play('close');
            }
        });

        // A stand per item, in rows toward the door.
        b.stands = [];
        ids.forEach((id, i) => {
            const def = Items.get(id);
            const row = Math.floor(i / C.perRow);
            const inRow = Math.min(C.perRow, ids.length - row * C.perRow);
            const x = (i % C.perRow - (inRow - 1) / 2) * C.gap;
            const z = cz - 5 - row * C.rowGap;
            const rc = CONFIG.items.rarities[def.rarity].color;
            b.box(x, 0, z, 0.9, 0.9, 0.9, 0x3a3f4a);
            const model = DevItems.model(def, 0.2);
            model.position.set(x, 1.4, z);
            b.group.add(model);
            DevItems.sign(b, def.name, rc, x, 2.25, z);
            b.stands.push({ model, phase: i * 0.7 });
            b.uses.push({
                x, z,
                text: () => key() + ': take ' + def.name + ' (' + def.rarity + ', ' + def.desc.replace(/\.$/, '') + ')  you have ' + Items.count(id),
                act: () => {
                    Items.give(id);
                    Sfx.play('click');
                }
            });
        });
        b.enemies = [];
        b.spawn.yaw = 0;
        b.background = 0x1d2027;
    },
    // Every client: turns the item models and the chest lid, and offers the nearest E action
    // (`room.use`, read by `Life`) to the local player.
    update(dt, room) {
        const now = performance.now() / 1000;
        for (const s of room.stands) {
            s.model.rotation.y += dt * 0.9;
            s.model.position.y = 1.4 + Math.sin(now * 1.6 + s.phase) * 0.05;
        }
        const ch = room.chest;
        ch.t = Math.max(0, ch.t - dt);
        ch.open += ((ch.t > 0 ? 1 : 0) - ch.open) * (1 - Math.exp(-dt * 10));
        ch.hinge.rotation.x = -1.6 * ch.open;

        let best = null;
        let bd = CONFIG.devItems.range;
        if (Game.present && !Players.local.down) {
            for (const u of room.uses) {
                const d = Math.hypot(Player.pos.x - u.x, Player.pos.z - u.z);
                if (d < bd) {
                    bd = d;
                    best = u;
                }
            }
        }
        if (!best) {
            room.use = null;
        } else if (!room.use || room.use.from !== best) {
            room.use = { from: best, text: '', act: best.act };
        }
        if (room.use) {
            room.use.text = best.text();
        }
    }
});
