// The dev twist room: every room twist (js/twists.js) on demand. With dev mode on, pick "Twist room"
// in the start list beside the main menu's DEV button and start a run: the map is this one room
// (`DevArena.TWISTS_SEED`). The cards stand in an arc round the spawn, bad ones on the left, good ones
// on the right: E at a card clears the room, brings a fresh wave (`CONFIG.devTwists.wave`) and plays
// the strip with that card; E again replays it. Posts in front: a random card, more enemies, a
// Hoardmane, and stop. Nobody can go down in here (`noDeath`, read by `Life`): 0 HP fills it back up.
// Co-op: the host runs it. A guest's E sends `twd` { a: action }; the host answers everyone with `twd`
// { k: room key, id: twist or '' }, then its enemies arrive through the normal `n` events.
const DevTwists = {
    tex: {},
    had: false,         // this wave has been seen alive, so an empty room means it was cleared

    // `a`: a twist id, 'random', 'more', 'big' or 'stop'.
    act(a) {
        Sfx.play('click');
        if (Coop.running && Net.isGuest) {
            Net.send({ t: 'twd', a });
        } else {
            this.run(a, Players.local);
        }
    },

    // Host.
    run(a, who) {
        if (!Game.room || !Game.room.twistCards || !Enemies.group) {
            return;
        }
        if (a === 'more' || a === 'big') {
            this.wave(a === 'big' ? [['hoardmane', 1]] : CONFIG.devTwists.wave, who);
            return;
        }
        if (a === 'random') {
            const list = Twists.order.filter(id => !Twists.is(id));
            a = list[Math.floor(Math.random() * list.length)];
        }
        const id = Twists.defs[a] ? a : '';
        this.set(id);
        if (Coop.running) {
            Net.broadcast({ t: 'twd', k: Game.roomKey, id });
        }
        if (id) {
            this.wave(CONFIG.devTwists.wave, who);
            Twists.loaded();
            // The bounty is picked from enemies guests have already been told about.
            for (const e of Enemies.list) {
                if (e.mark === Twists.MARK.bounty) {
                    Enemies.emit(['m', e.id, e.size, e.mark]);
                }
            }
        }
    },

    // Every client: an empty room with that twist, its strip about to play.
    set(id) {
        const key = Game.roomKey;
        for (const e of Enemies.list.slice()) {
            e.dropBatch();
            Enemies.remove(e);
        }
        Enemies.list.length = 0;
        Enemies.out.length = 0;
        Enemies.minds = {};
        Hazards.clear();
        EnemyShots.clear();
        Turrets.clear();
        Twists.leave();
        Board.cleared.delete(key);
        this.had = false;
        Twists.seen.delete(key);
        Twists.given[key] = id;
        Twists.enter(key, 'devtwists');
        Vitals.hp = Vitals.max;
    },

    // Host: enemies at the far end, coming for whoever asked.
    wave(list, who) {
        const C = CONFIG.devTwists;
        const nav = Enemies.nav;
        for (const [type, n] of list) {
            for (let i = 0; i < n && Enemies.list.length < C.maxLive; i++) {
                const c = TwistKit.cell(j => nav.cz(j) < C.spawnZ, Rng.ai);
                const e = c >= 0 && Enemies.spawnLive(type, nav.cx(c), nav.h[c], nav.cz(c));
                if (e) {
                    e.noLoot = false;
                }
            }
        }
        if (who) {
            Enemies.noise(who.pos.clone(), 90, 'shot', null, who);
        }
    },

    init() {
        Net.on('twd', (msg, from) => {
            if (!Coop.running || !Game.room || !Game.room.twistCards) {
                return;
            }
            if (Net.isHost) {
                const p = from && Players.get(from);
                if (p && p.inRoom) {
                    this.run(String(msg.a), p);
                }
            } else if (msg.k === Game.roomKey) {
                this.set(Twists.defs[msg.id] ? msg.id : '');
                Twists.loaded();
            }
        });
    },

    // A card's picture (cached: room disposal frees materials, not their textures).
    picture(id) {
        if (!this.tex[id]) {
            this.tex[id] = new THREE.TextureLoader().load('media/twists/cards/' + id + '.png');
        }
        return this.tex[id];
    }
};

Rooms.register('devtwists', {
    name: 'Dev twist room',
    color: 0x5d6470,
    hidden: true,       // not in the map legend, never picked by the map generator
    build(b) {
        const C = CONFIG.devTwists;
        const { L } = RoomKit.basicRoom(b, { color: this.color, width: C.width, length: C.length, height: C.height });
        const pal = RoomKit.palette(this.color);
        // Something to fight round and jump on.
        for (const [x, z, w, h, d] of C.blocks) {
            b.box(x, 0, z, w, h, d, pal.raised);
        }
        const key = () => Keys.key('interact');
        const cz = L - C.radius - 1.5;
        b.uses = [];
        b.twistCards = [];
        const geo = new THREE.PlaneGeometry(1.15, 1.61);
        for (const bad of [true, false]) {
            const ids = Twists.order.filter(id => Twists.defs[id].bad === bad);
            ids.forEach((id, i) => {
                const a = (C.arc[0] + (C.arc[1] - C.arc[0]) * i / (ids.length - 1)) * Math.PI / 180 * (bad ? -1 : 1);
                const x = Math.sin(a) * C.radius;
                const z = cz - Math.cos(a) * C.radius;
                b.deco(x, 0, z, 0.7, 0.5, 0.7, bad ? 0x6e2a30 : 0x2c6042);
                const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: DevTwists.picture(id), alphaTest: 0.5 }));
                m.position.set(x, 1.45, z);
                m.rotation.y = -a;
                // Shots pass through the cards.
                m.raycast = () => {};
                const def = Twists.defs[id];
                const glow = TwistKit.pic('card-glow-' + Twists.tone(def), 'soft', 'face');
                glow.position.z = -0.03;
                glow.scale.set(1.15 * 1.3, 1.61 * 340 / 280, 1);
                glow.raycast = () => {};
                m.add(glow);
                b.group.add(m);
                b.twistCards.push({ id, m, glow });
                b.uses.push({
                    x, z,
                    text: () => key() + ': ' + (Twists.is(id) ? 'play again: ' : 'play ') + def.name + ' (' + def.desc() + ')',
                    act: () => DevTwists.act(id)
                });
            });
        }
        C.posts.forEach(([act, label, color], i) => {
            const x = (i - (C.posts.length - 1) / 2) * 2.4;
            const z = cz - C.radius * 0.72;
            b.deco(x, 0, z, 0.6, 0.75, 0.6, color);
            const sign = DevItems.sign(b, label, color, x, 1.15, z);
            sign.raycast = () => {};
            b.uses.push({ x, z, text: () => key() + ': ' + label.toLowerCase(), act: () => DevTwists.act(act) });
        });
        // The twists' colour, out of sight until one lands (`Twists.enter`, `tint`).
        b.fog = new THREE.Fog(0x000000, 900, 1000);
        b.twistFog = true;
        b.noDeath = true;
        b.enemies = [];
        b.liveSpawns = true;
        b.spawn.z = cz;
        b.background = 0x1d2027;
        DevTwists.had = false;
    },
    // Every client: the card in play stands out, an empty room counts as cleared (as in a real one),
    // and the nearest E action is offered to the local player.
    update(dt, room) {
        for (const c of room.twistCards) {
            const on = Twists.is(c.id);
            const s = c.m.scale.x + ((on ? 1.3 : 1) - c.m.scale.x) * (1 - Math.exp(-dt * 10));
            c.m.scale.setScalar(s);
            c.m.position.y = 0.55 + 0.9 * s;
            c.m.material.color.setScalar(on || !Twists.current ? 1 : 0.6);
            c.glow.visible = on || !Twists.current;
        }
        const key = Game.roomKey;
        if (Twists.foes() > 0) {
            DevTwists.had = true;
            if (Board.cleared.delete(key)) {
                Twists.over = false;
            }
        } else if (DevTwists.had) {
            DevTwists.had = false;
            Board.cleared.add(key);
        }
        RoomKit.offerUse(room, CONFIG.devTwists.range);
    }
});
