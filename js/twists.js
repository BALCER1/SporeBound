// Room twists: about half of the combat and elite rooms (`chance`) get one random rule, bad or good, and
// the map marks those with a "Spinner" tag (`has`; which rule it is stays a surprise). This file picks the
// twist, plays the card strip and holds the hooks the rest of the game calls; the twists themselves
// are in js/twist-rules.js. Tunables in `CONFIG.twists` (`fx` holds each twist's numbers; the
// descriptions are written from them).
//
// Which one: `of(key)` rolls it on a seeded stream of its own for the room (never the world stream),
// so every client gets the same twist, whatever else was rolled. `given[key]` overrides the roll: the
// dev pick (Settings > Dev > Room twist, dev mode only, also works in the test arena), which the host
// sends with its `room` message (`tw`). Bosses never get one. A twist, bad or good, only changes the
// fight: there is no reward for it afterwards.
//
// The strip: when a player gets control in a new twisted room, old playing cards slide past on an arch
// for `spin` s, crawl over the last few and stop on the room's card. Until then that player moves in slow
// motion and cannot attack (`Arsenal` checks `spinning`), and everything on the enemy side runs on a
// clock slowed the same way (`enemyClock`). Co-op: each player's strip starts as they arrive (record
// `spin`, state bit 2048) and enemies stay slowed while anyone's is still going, at most `spin` + 1 s
// per player. On landing the room's fog washes red or green and settles to a tint (`wash`), and `hold` s
// later the card flies to the top left, where it stays with its rule.
//
// Art: every card is one whole picture, media/twists/cards/<id>.png (400 x 560), the marker is
// media/twists/marker.png, the map's tag media/twists/spinner-tag.png, and everything a twist shows in the room or under the crosshair is a
// picture in media/twists/fx/ (js/twist-rules.js). Nothing is drawn over them, so replacing a file is
// all it takes.
//
// Enemies a twist changes (size, look, side) go through `dress(e, size, mark)`, which guests replay
// from `packOf` in the enemy rows. `MARK` says what an enemy is.
const Twists = {
    MARK: { none: 0, bounty: 1, golden: 2, friend: 3, split: 4 },
    defs: {},
    order: [],
    given: {},              // room key -> twist id ('' for none) that replaces the roll
    current: null,          // this room's twist (a def), or null
    key: '',
    seen: new Set(),        // room keys whose strip this player has had
    spinning: false,
    t: 0,                   // seconds into the slide
    holdT: 0,               // seconds the result stays up
    washT: -1,              // seconds since the strip landed (-1: the room still has its own colours)
    over: false,            // the room is cleared
    group: null,            // everything the twist adds to the world
    s: {},                  // the running twist's own state, fresh every room
    rnd: Math.random,       // this room's seeded stream for a twist that places things
    el: {},

    register(id, def) {
        def.id = id;
        this.defs[id] = def;
        this.order.push(id);
    },

    fx(id) {
        return CONFIG.twists.fx[id || this.current.id];
    },

    // ------------------------------------------------------------------ which twist

    reset() {
        this.given = {};
        this.seen.clear();
        this.leave();
        // A run is starting: load and decode the cards now, so the first strip does not stutter.
        this.art = this.art || this.order.map(id => {
            const img = this.picture(id);
            if (img.decode) {
                img.decode().catch(() => {});
            }
            return img;
        });
        TwistKit.preload();
    },

    // The twist of a room by its key ('layer:index'), or null.
    of(key) {
        const [l, i] = String(key).split(':').map(Number);
        const node = RunMap.layers[l] && RunMap.layers[l][i];
        if (!node) {
            return null;
        }
        if (this.given[key] !== undefined) {
            return this.defs[this.given[key]] || null;
        }
        return this.has(node) ? this.defs[this.roll(key)] : null;
    },

    // The dev pick (Settings > Dev > Room twist) of whoever builds the rooms, or ''.
    devPick() {
        return Settings.values.devMode && !(Coop.running && Net.isGuest) ? Settings.values.devTwist : '';
    },

    // Does this map node have a twist? On a stream of its own, so the map can tell before anyone goes there.
    has(node) {
        const key = node.layer + ':' + node.index;
        if (this.given[key] !== undefined) {
            return !!this.defs[this.given[key]];
        }
        if (!CONFIG.twists.rooms.includes(node.type)) {
            return false;
        }
        const pick = this.devPick();
        return pick ? !!this.defs[pick] : Rng.make(Rng.hash(Rng.seed + '/spinner/' + key))() < CONFIG.twists.chance;
    },

    roll(key) {
        const rnd = Rng.make(Rng.hash(Rng.seed + '/twist/' + key));
        const bad = rnd() < CONFIG.twists.bad;
        const list = this.order.filter(id => this.defs[id].bad === bad);
        return list[Math.floor(rnd() * list.length)];
    },

    // Guests: the twist the host's room has (its `room` message).
    fromHost(key, id) {
        if (id === '' || this.defs[id]) {
            this.given[key] = id;
        }
    },

    // ------------------------------------------------------------------ room lifecycle

    // Called as a room is built, before its enemies load.
    enter(key, type) {
        const pick = this.devPick();
        if (pick && (CONFIG.twists.rooms.includes(type) || type === 'devarena')) {
            this.given[key] = this.defs[pick] ? pick : '';
        }
        this.key = key;
        this.current = this.of(key);
        this.over = Board.cleared.has(key);
        this.s = {};
        this.washT = -1;
        this.rnd = Rng.make(Rng.hash(Rng.seed + '/twistroom/' + key));
        if (!this.current) {
            return;
        }
        // The wash is fog, there from the start (far out of sight) so no shader compiles mid-fight.
        const room = Game.room;
        const W = CONFIG.twists.wash;
        if (!room.fog) {
            room.fog = new THREE.Fog(0, 900, 1000);
            room.twistFog = true;
        }
        if (room.twistFog) {
            room.fog.color.setHex(this.current.bad ? W.bad : W.good);
            room.fog.near = 900;
            room.fog.far = 1000;
        }
        this.group = new THREE.Group();
        this.group.name = 'twist';
        scene.add(this.group);
    },

    // Its enemies (or a guest's empty puppet list) are in: the twist sets itself up.
    loaded() {
        const d = this.current;
        if (d && d.build && Enemies.nav) {
            d.build(this.s);
        }
    },

    // The room is gone.
    leave() {
        if (this.current && this.current.stop) {
            this.current.stop(this.s);
        }
        this.current = null;
        this.key = '';
        this.s = {};
        this.stop();
        this.holdT = 0;
        this.washT = -1;
        TwistKit.reset();
        if (Game.room && Game.room.twistFog) {
            Game.room.fog.near = 900;
            Game.room.fog.far = 1000;
        }
        if (this.group) {
            scene.remove(this.group);
            this.group.traverse(o => {
                if (o.isInstancedMesh) {
                    o.dispose();
                }
                if (o.geometry && !o.userData.shared) {
                    o.geometry.dispose();
                }
                if (o.material && !o.userData.shared) {
                    o.material.dispose();
                }
            });
            this.group = null;
        }
        if (this.el.box) {
            this.el.box.hidden = true;
            this.showTag(false);
            this.el.meter.hidden = true;
            this.el.wash.hidden = true;
            this.el.cracks.hidden = true;
        }
    },

    is(id) {
        return !!this.current && this.current.id === id;
    },

    // True where the rules that everyone shares are run: singleplayer or the co-op host.
    host() {
        return !Enemies.puppets;
    },

    // The cards have stopped for the local player (or they are down and never get one).
    live(id) {
        return this.is(id) && !this.spinning && this.seen.has(this.key);
    },

    // ------------------------------------------------------------------ hooks: enemies

    // This room's multiplier for 'speed', 'hp' or 'count' (js/enemies/enemy-kit.js, `Enemies.load`).
    mult(stat) {
        const f = this.current && this.current.mult && this.current.mult[stat];
        return f || 1;
    },

    count(k) {
        const m = this.mult('count');
        return m > 1 ? Math.max(k, Math.min(k * m, CONFIG.twists.maxCount)) : k * m;
    },

    // An enemy that has to die for the room to be cleared.
    foe(e) {
        return !e.dead && !e.def.noKill && !e.friend && e.mark !== this.MARK.golden;
    },

    foes() {
        let n = 0;
        for (const e of Enemies.list) {
            if (this.foe(e)) {
                n++;
            }
        }
        return n;
    },

    onSpawn(e) {
        if (this.current && this.current.spawn && !e.friend) {
            this.current.spawn(e, this.s);
        }
    },

    // Host: an enemy that counts as a kill died.
    onDeath(e) {
        if (this.current && this.current.death && !e.friend) {
            this.current.death(e, this.s);
        }
    },

    // What an enemy's row tells guests: 0, or [size, mark].
    packOf(e) {
        return e.size !== 1 || e.mark ? [Math.round(e.size * 1000) / 1000, e.mark || 0] : 0;
    },

    // Host and guests: an enemy's twist looks and side. `size` is its final size.
    dress(e, size, mark) {
        if (size !== e.size) {
            e.resize(size / e.size);
        }
        e.mark = mark;
        const M = this.MARK;
        if (mark === M.friend) {
            e.friend = true;
            e.noLoot = true;
            // Out of the room's group, so shots pass through it (`Arsenal.trace`).
            if (this.group) {
                this.group.add(e.root);
            }
        }
        const tint = mark === M.bounty ? 'bounty' : mark === M.golden ? 'golden' : mark === M.friend ? 'friend' : '';
        if (tint) {
            TwistKit.tint(e, tint);
        }
    },

    // Guests and host: an enemy leaves without dying (the golden runner got away).
    vanish(e) {
        if (!e || e.dead) {
            return;
        }
        e.vanished = true;
        Enemies.fx.burst(_ev2.copy(e.pos).setY(e.pos.y + 0.6), 30, TwistKit.color.golden, 3, 0.9, { up: 1.5, grav: 1 });
        Enemies.emit(['g', e.id]);
        e.dropBatch();
        Enemies.remove(e);
        const i = Enemies.list.indexOf(e);
        if (i >= 0 && !Enemies.puppets) {
            Enemies.list.splice(i, 1);
        }
    },

    // Host: friendly Caplings join what enemies may attack, like turrets.
    addTargets(out) {
        if (this.is('friends')) {
            for (const e of Enemies.list) {
                if (e.friend && !e.dead && e.rec) {
                    e.rec.eye.copy(e.pos).y += e.height * 0.8;
                    e.rec.hpF = Math.max(0, e.hp / e.maxHp);
                    e.rec.onGround = e.onGround;
                    out.push(e.rec);
                }
            }
        }
        return out;
    },

    hurtFriend(e, dmg) {
        if (e.dead || e.immune || !(dmg > 0)) {
            return;
        }
        e.hp -= dmg;
        if (e.hp <= 0) {
            e.die(new THREE.Vector3(0, 0, 1));
        }
    },

    // Host: damage of the twist's own (blades, dashes, bombs, friends) to one enemy, through the
    // normal hit path. `by`: the player who gets the damage number and the kill, or null for nobody.
    // `at`: the part it lands on (`partById`), else the body.
    strike(e, damage, by, origin, attacker, at) {
        if (Enemies.puppets || e.dead || e.friend || e.immune) {
            return null;
        }
        let f = at || null;
        for (let id = 0; id < 40 && !f; id++) {
            const p = e.partById(id);
            if (p && p.mesh && p.part.zone !== 'pack') {
                f = p;
            }
        }
        if (!f) {
            return null;
        }
        const point = f.mesh.getWorldPosition(new THREE.Vector3());
        const remote = !by || !by.local;
        const shot = {
            weapon: 'twist', mode: 'twist', damage, dirs: [], by: attacker || by || Players.local,
            owner: by || undefined, origin: origin || (by ? by.eye.clone() : point.clone().setY(point.y + 2)),
            remote, dealt: by && remote ? [] : null
        };
        const kind = Enemies.applyHit(e, f.part, { point, object: f.mesh }, shot);
        if (by && by.local) {
            Enemies.hitmark(kind);
        } else if (by && kind && Coop.running) {
            Net.sendTo(by.id, { t: 'hm', k: kind, d: shot.dealt });
        }
        return kind;
    },

    // Damage multiplier of a shot on one enemy (host), after everything else.
    hitScale(e, shot) {
        const d = this.current;
        return d && d.hit ? d.hit(e, shot, this.s) : 1;
    },

    // Share (0..1) of a hit that gets past an enemy's energy shield (host).
    soak(e, damage, point, shot) {
        const d = this.current;
        return d && d.soak ? d.soak(e, damage, point, shot, this.s) : 1;
    },

    // Host: a shot has just hurt an enemy.
    afterHit(e, shot, point) {
        if (this.current && this.current.after) {
            this.current.after(e, shot, point, this.s);
        }
    },

    // ------------------------------------------------------------------ hooks: players

    // What a hit on a player comes to (host), in `Players.hurt`: `amount` or less, or more.
    taken(p, amount, o) {
        const d = this.current;
        return d && d.taken && !p.turret && !p.friend ? d.taken(p, amount, o, this.s) : amount;
    },

    onMyKill() {
        if (this.current && this.current.myKill && !this.spinning) {
            this.current.myKill(this.s);
        }
    },

    // The local player's own shot or swing, before it counts.
    onMyShot(shot) {
        if (this.current && this.current.myShot) {
            this.current.myShot(shot, this.s);
        }
    },

    onMyDamage(n) {
        if (this.current && this.current.myHit && !this.spinning) {
            this.current.myHit(this.s);
        }
        if (this.is('vampire')) {
            Players.heal(Players.local, n * this.fx('vampire').share);
        }
    },

    // Everyone's: players, enemies and their leaps.
    gravity() {
        return this.live('gravity') ? this.fx('gravity').k : 1;
    },

    // How quickly the local player's speed follows the keys (`Player.update`): low just after a dash.
    grip() {
        return this.is('dash') && this.s.glide > 0 ? 1 - 0.94 * Math.min(1, this.s.glide) : 1;
    },

    // m/s a dying body floats up.
    drift() {
        return this.live('gravity') ? this.fx('gravity').drift : 0;
    },

    moveScale() {
        return this.current && this.current.move ? this.current.move(this.s) : 1;
    },

    rateScale() {
        return this.is('frenzy') ? 1 + (this.s.stacks || 0) * this.fx('frenzy').rate : 1;
    },

    // The fastest any player may fire right now (the host's check of a guest's hammer swings).
    maxRate() {
        return this.is('frenzy') ? 1 + this.fx('frenzy').max * this.fx('frenzy').rate : 1;
    },

    // Weapon roulette picks the weapon.
    holdsWeapon() {
        return this.live('roulette') && !this.over && this.foes() > 0;
    },

    // Playback speed of enemy voices.
    pitch() {
        return this.is('tiny') ? 1.7 : 1;
    },

    // Giant bullets: size of the guns, reach of the melee weapons, and a shot that just misses still
    // hits and looks the part.
    gunSize() {
        return this.is('giant') ? this.fx('giant').gun : 1;
    },

    reach(def) {
        return this.is('giant') && def.melee ? this.fx('giant').melee : 1;
    },

    fatHit(origin, dir, range, hit) {
        return this.is('giant') && range > 20 && !Arsenal.current.noAmmo ? TwistKit.fatHit(origin, dir, range, hit) : hit;
    },

    bullet(cfg, weapon) {
        return this.is('giant') ? TwistKit.giantCfg(cfg, weapon) : cfg;
    },

    // ------------------------------------------------------------------ the slowed clock

    playerClock() {
        return this.spinning ? CONFIG.twists.slow : 1;
    },

    // Slowed while anyone in the room has their strip running (a guest that goes quiet mid-slide
    // stops counting).
    enemyClock() {
        const now = performance.now() / 1000;
        const max = CONFIG.twists.spin + 1;
        return Players.list.some(p => p.spin && p.inRoom && (p.local || now - p.spinT < max)) ? CONFIG.twists.slow : 1;
    },

    // ------------------------------------------------------------------ every frame

    // Before anything in the room moves. `dt` is real time.
    update(dt) {
        const d = this.current;
        if (!d) {
            return;
        }
        const L = Players.local;
        if (!this.seen.has(this.key) && Game.present && (Game.state === 'playing' || L.down)) {
            this.seen.add(this.key);
            if (Board.cleared.has(this.key) || L.down) {
                this.fillTag();
                this.showTag(true);
                this.wash(99);
            } else {
                this.start();
            }
        }
        if (this.spinning) {
            this.t += dt;
            if (this.t >= CONFIG.twists.spin || L.down) {
                this.land();
            } else {
                this.slide(this.t / CONFIG.twists.spin);
            }
        } else if (this.holdT > 0) {
            this.holdT -= dt;
            // A room cleared this soon shows its own note in the same place.
            if (this.holdT <= 0 || Board.cleared.has(this.key)) {
                this.holdT = 0;
                this.dock();
            }
        }
        if (!this.over && Board.cleared.has(this.key)) {
            this.over = true;
            if (d.clear) {
                d.clear(this.s);
            }
        }
        this.tint(dt);
        const slow = this.enemyClock();
        TwistKit.update(dt * slow);
        if (d.update && this.seen.has(this.key) && !this.spinning) {
            d.update(dt * slow, this.s, this.over ? 0 : this.foes());
        }
        this.sync(dt);
        this.drawMeter(d);
    },

    // Co-op: a twist with `net(s)` sends its state to guests every `netEvery` (1) s (`tws`).
    sync(dt) {
        const d = this.current;
        if (!d.net || !Coop.running || !Net.isHost) {
            return;
        }
        this.s.netT = (this.s.netT || 0) - dt;
        if (this.s.netT <= 0) {
            this.s.netT = d.netEvery || 1;
            Net.broadcast({ t: 'tws', k: this.key, d: d.net(this.s) });
        }
    },

    // Starts the room's colour, `t` seconds in.
    wash(t) {
        const w = this.el.wash;
        this.washT = t;
        w.hidden = false;
        w.className = (this.current.bad ? 'bad' : 'good') + (t ? '' : ' in');
    },

    // The room's colour: a quick wash as the strip stops, then a tint for the rest of the room.
    tint(dt) {
        const fog = scene.fog;
        if (this.washT < 0 || !fog || fog !== (Game.room && Game.room.fog) || !fog.isFog) {
            return;
        }
        const W = CONFIG.twists.wash;
        this.washT += dt;
        const still = Settings.stillCards();
        const up = still ? 1 : Math.min(1, this.washT / 0.22);
        const down = still ? 1 : clamp01((this.washT - W.stay) / W.settle);
        const k = down * down * (3 - 2 * down);
        const near = W.peak[0] + (W.rest[0] - W.peak[0]) * k;
        const far = W.peak[1] + (W.rest[1] - W.peak[1]) * k;
        fog.near = near;
        fog.far = far + (1 - up) * 400;
    },

    // ------------------------------------------------------------------ the strip

    init() {
        const hud = document.getElementById('hud');
        const box = document.createElement('div');
        box.id = 'twist';
        box.hidden = true;
        box.innerHTML = '<div class="twWindow"><div class="twStrip"></div></div><img class="twMarker" src="media/twists/marker.png" alt="">' +
            '<div class="twText"><b></b><span></span></div>';
        hud.appendChild(box);
        const tag = document.createElement('div');
        tag.id = 'twistTag';
        tag.hidden = true;
        hud.appendChild(tag);
        const meter = document.createElement('div');
        meter.id = 'twistMeter';
        meter.hidden = true;
        meter.innerHTML = '<img alt=""><span></span><div><i></i></div>';
        hud.appendChild(meter);
        const wash = document.createElement('div');
        wash.id = 'twistWash';
        wash.hidden = true;
        hud.prepend(wash);
        const cracks = document.createElement('img');
        cracks.id = 'twistCracks';
        cracks.hidden = true;
        cracks.alt = '';
        cracks.src = TwistKit.path('cracks');
        hud.prepend(cracks);
        this.el = {
            box, tag, meter, wash, cracks, strip: box.querySelector('.twStrip'),
            name: box.querySelector('.twText b'), desc: box.querySelector('.twText span'),
            meterIcon: meter.querySelector('img'), meterText: meter.querySelector('span'), meterBar: meter.querySelector('div'),
            meterFill: meter.querySelector('i')
        };
        Sfx.preload(Sfx.group('twist-'));
        Net.on('tws', msg => {
            const d = this.current;
            if (Coop.running && Net.isGuest && d && d.fromNet && msg.k === this.key && msg.d) {
                d.fromNet(msg.d, this.s);
            }
        });
        Keys.onPress('dash', e => {
            if (!e.repeat && Game.state === 'playing' && this.live('dash')) {
                this.current.go(this.s);
            }
        });
        this.initMenu();
    },

    // The colour of a twist's card glow and name: 'bad', 'good', or 'gold' for a def with `gold`.
    tone(d) {
        return d.bad ? 'bad' : d.gold ? 'gold' : 'good';
    },

    // A card with its glow, which is a picture too: the image's background, shown in its padding (css/hud.css).
    picture(id) {
        const img = document.createElement('img');
        img.className = 'twCard ' + this.tone(this.defs[id]);
        img.src = 'media/twists/cards/' + id + '.png';
        img.alt = '';
        img.draggable = false;
        return img;
    },

    fillTag() {
        const tag = this.el.tag;
        tag.textContent = '';
        tag.className = this.tone(this.current);
        tag.appendChild(this.picture(this.current.id));
        const text = document.createElement('div');
        const b = document.createElement('b');
        b.textContent = this.current.name;
        const s = document.createElement('span');
        s.textContent = this.current.desc();
        text.appendChild(b);
        text.appendChild(s);
        tag.appendChild(text);
    },

    // The room's card in the top left. The co-op party list moves down below it (--tw-l).
    showTag(on) {
        const tag = this.el.tag;
        tag.hidden = !on;
        document.documentElement.style.setProperty('--tw-l', on ? Math.ceil(tag.offsetHeight + 8) + 'px' : '0px');
    },

    // The card leaves the middle of the screen for its place in the top left.
    dock() {
        const tag = this.el.tag;
        const from = this.won.getBoundingClientRect();
        this.el.box.hidden = true;
        tag.classList.remove('dock');
        this.showTag(true);
        const to = tag.firstChild.getBoundingClientRect();
        tag.style.setProperty('--dx', (from.left + from.width / 2 - to.left - to.width / 2).toFixed(1) + 'px');
        tag.style.setProperty('--dy', (from.top + from.height / 2 - to.top - to.height / 2).toFixed(1) + 'px');
        tag.style.setProperty('--ds', (from.height / Math.max(1, to.height)).toFixed(3));
        tag.classList.add('dock');
    },

    start() {
        const C = CONFIG.twists;
        const e = this.el;
        this.fillTag();
        this.showTag(false);
        // The cards that slide past, the room's own near the end. Cosmetic, so Math.random. The ones
        // either side of it are of the other kind: that is what it nearly was.
        const pick = bad => {
            const list = this.order.filter(id => this.defs[id].bad === bad && id !== this.current.id);
            return list[Math.floor(Math.random() * list.length)];
        };
        const win = C.run;
        const ids = [];
        for (let i = 0; i < win + 4; i++) {
            const bad = Math.abs(i - win) === 1 ? !this.current.bad : Math.random() < C.bad;
            let id = i === win ? this.current.id : pick(bad);
            while (id === ids[i - 1]) {
                id = pick(bad);
            }
            ids.push(id);
        }
        e.strip.textContent = '';
        for (const id of ids) {
            e.strip.appendChild(this.picture(id));
        }
        this.won = e.strip.children[win];
        // It stops just over the edge of the winning card, or just short of leaving it, and only
        // then snaps to the middle.
        this.to = win + (Math.random() < 0.7 ? -0.5 + 0.05 + Math.random() * 0.1 : 0.5 - 0.05 - Math.random() * 0.1);
        this.t = 0;
        this.at = -1;
        this.holdT = 0;
        this.spinning = true;
        Players.local.spin = true;
        e.name.textContent = e.desc.textContent = '';
        e.box.className = '';
        e.box.hidden = false;
        // One measurement up front; after that only transforms and opacity change.
        this.cardW = this.won.offsetWidth / 1.3;     // without the glow's padding
        this.slide(0);
        if (!Settings.stillCards()) {
            // It swells up to the moment the card lands.
            Sfx.clip('twist-rise', null, { gain: 0.5, endAt: CONFIG.twists.spin });
        }
    },

    // Lays the cards out with position `p` in the middle: each one's size and opacity follow its distance
    // from there, and smaller cards sit closer together. They lie on an arch (`strip.drop`) and turn to
    // face the middle, so each one comes round toward the player and leaves the same way. `landed`: the
    // winner a bit larger, the rest dim.
    place(p, landed) {
        const S = CONFIG.twists.strip;
        const cards = this.el.strip.children;
        const bell = (d, w) => Math.exp(-(d * d) / (w * w));
        const size = d => S.small + (1 - S.small) * bell(d, S.size);
        for (let i = 0; i < cards.length; i++) {
            const st = cards[i].style;
            const d = i - p;
            const a = Math.abs(d);
            if (a > S.reach) {
                if (st.visibility !== 'hidden') {
                    st.visibility = 'hidden';
                }
                continue;
            }
            // How far out it sits: the widths of everything between it and the middle.
            let x = 0;
            const n = Math.ceil(a / 0.25);
            for (let j = 0; j < n; j++) {
                x += (size((j + 0.5) * a / n) + S.gap) * a / n;
            }
            const won = landed && cards[i] === this.won;
            st.visibility = 'visible';
            // The arch, y = drop x^2 in card widths, each card tilted along it.
            const side = Math.sign(d);
            const tilt = side * Math.atan(2 * S.drop * x) * 180 / Math.PI;
            const turn = -side * Math.min(S.turnMax, a * S.turn);
            st.transform = `translate3d(${(side * x * this.cardW).toFixed(1)}px,${(S.drop * x * x * this.cardW).toFixed(1)}px,0) ` +
                `rotate(${tilt.toFixed(2)}deg) rotateY(${turn.toFixed(1)}deg) scale(${(size(a) * (won ? 1.12 : 1)).toFixed(3)})`;
            // Nearer the middle is in front.
            st.zIndex = 20 - Math.round(a * 2);
            st.opacity = ((S.faint + (1 - S.faint) * bell(a, S.fade)) * (landed && !won ? 0.5 : 1)).toFixed(3);
        }
    },

    // `k`: how far through the slide, 0 to 1. Very fast at first, then a long crawl.
    slide(k) {
        const still = Settings.stillCards();
        const p = still ? CONFIG.twists.run : this.to * (1 - Math.pow(1 - k, CONFIG.twists.ease));
        this.place(p);
        const at = Math.round(p);
        if (at !== this.at) {
            this.at = at;
            if (!still && k > 0) {
                // Heavier and lower as it slows down.
                Sfx.clip('twist-tick', null, { gain: 0.3 + 0.5 * k, rate: 1.25 - 0.45 * k, gap: 0.035 });
            }
        }
    },

    land() {
        const e = this.el;
        const d = this.current;
        this.stop();
        this.holdT = CONFIG.twists.hold;
        this.wash(0);
        e.name.textContent = d.name;
        e.desc.textContent = d.desc();
        this.won.classList.add('won');
        e.box.className = 'landed ' + this.tone(d);
        this.place(CONFIG.twists.run, true);
        Sfx.clip(d.bad ? 'twist-bad' : 'twist-good', null, { gain: 0.8 });
        if (d.land) {
            d.land(this.s);
        }
        Arsenal.resume();
    },

    stop() {
        this.spinning = false;
        if (Players.local) {
            Players.local.spin = false;
            Players.local.dash = false;
        }
    },

    // Under the crosshair: a twist's `meter(s)` returns { icon (media/twists/fx/), text, k (0..1, no bar
    // without it), hot, size (of the icon) } or null.
    drawMeter(d) {
        const e = this.el;
        const L = Players.local;
        // Not while the card is still in the middle of the screen.
        const m = d.meter && !this.spinning && this.holdT <= 0 && this.seen.has(this.key) && !L.down ? d.meter(this.s) : null;
        if (e.meter.hidden === !!m) {
            e.meter.hidden = !m;
        }
        if (!m) {
            return;
        }
        const had = this.meterHad || (this.meterHad = {});
        const put = (key, value, fn) => {
            if (had[key] !== value) {
                had[key] = value;
                fn(value);
            }
        };
        put('icon', m.icon, v => {
            e.meterIcon.src = TwistKit.path(v);
        });
        put('size', 'scale(' + (m.size || 1).toFixed(2) + ')', v => {
            e.meterIcon.style.transform = v;
        });
        put('text', m.text, v => {
            e.meterText.textContent = v;
        });
        put('bar', m.k !== undefined, v => {
            e.meterBar.style.visibility = v ? '' : 'hidden';
        });
        put('k', 'scaleX(' + clamp01(m.k || 0).toFixed(2) + ')', v => {
            e.meterFill.style.transform = v;
        });
        put('hot', m.hot ? 'hot' : '', v => {
            e.meter.className = v;
        });
    },

    // ------------------------------------------------------------------ dev

    devText() {
        return 'twist ' + (this.current ? this.current.name + (this.given[this.key] !== undefined ? ' (picked)' : '') : '-');
    },

    // Settings > Dev > Room twist.
    initMenu() {
        const pick = document.getElementById('setTwist');
        const add = (value, text) => {
            const o = document.createElement('option');
            o.value = value;
            o.textContent = text;
            pick.appendChild(o);
        };
        add('', 'Random');
        add('none', 'None');
        for (const id of this.order.slice().sort((a, b) => this.defs[b].bad - this.defs[a].bad)) {
            add(id, (this.defs[id].bad ? 'Bad: ' : 'Good: ') + this.defs[id].name);
        }
        const v = Settings.values.devTwist;
        if (v && v !== 'none' && !this.defs[v]) {
            Settings.values.devTwist = '';
        }
        pick.onchange = () => Settings.set('devTwist', pick.value);
        this.syncMenu();
    },

    // Called from `Settings.apply`.
    syncMenu() {
        const pick = document.getElementById('setTwist');
        if (pick && pick.options.length) {
            pick.value = Settings.values.devTwist;
        }
    }
};
