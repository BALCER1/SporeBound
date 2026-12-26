class Avatar {
    constructor(player, color) {
        this.player = player;
        this.yaw = 0;
        this.pitch = 0;
        this.weapon = null;
        // Every gun this teammate has held, built once. Switching back shows the cached copy
        // instead of building it again (8-30 ms of model building, a stutter for everyone else).
        this.weapons = new Map();
        this.wstate = null;
        this.hands = new Hands({ lod: DETAIL.remoteGuns });
        this.base = new THREE.Vector3();
        this.tip = 0;
        this.crouch = 0;

        this.group = new THREE.Group();
        this.group.name = 'player:' + player.id;
        this.group.visible = false;
        this.group.rotation.order = 'YXZ';

        const r = CONFIG.radius;
        const h = CONFIG.height;
        const pts = [];
        for (let i = 0; i <= 8; i++) {
            const a = (i / 8) * Math.PI / 2;
            pts.push(new THREE.Vector2(Math.sin(a) * r, r - Math.cos(a) * r));
        }
        for (let i = 0; i <= 8; i++) {
            const a = (i / 8) * Math.PI / 2;
            pts.push(new THREE.Vector2(Math.cos(a) * r, h - r + Math.sin(a) * r));
        }
        this.bodyMat = new THREE.MeshLambertMaterial({ color });
        this.body = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), this.bodyMat);
        this.group.add(this.body);

        this.eyeMat = new THREE.MeshBasicMaterial({ color: 0x15171c });
        this.eyeGeo = new THREE.SphereGeometry(0.045, 10, 8);
        this.eyes = [];
        for (const x of [-0.1, 0.1]) {
            const eye = new THREE.Mesh(this.eyeGeo, this.eyeMat);
            eye.position.set(x, CONFIG.eye - 0.1, -r + 0.035);
            this.group.add(eye);
            this.eyes.push(eye);
        }

        this.head = new THREE.Group();
        this.head.position.y = CONFIG.eye;
        this.head.rotation.order = 'YXZ';
        this.group.add(this.head);

        this.label = this.makeLabel(player.name || 'Player');
        this.group.add(this.label);
    }

    makeLabel(text) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 64;
        const ctx = c.getContext('2d');
        ctx.font = '600 30px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(0, 0, 0, .8)';
        ctx.strokeText(text, 128, 32);
        ctx.fillStyle = '#fff';
        ctx.fillText(text, 128, 32);
        const mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false });
        const sprite = new THREE.Sprite(mat);
        sprite.scale.set(1.6, 0.4, 1);
        sprite.position.y = CONFIG.height + 0.4;
        sprite.renderOrder = 10;
        return sprite;
    }

    setWeapon(id) {
        if (this.weapon) {
            this.stow(this.weapon);
            this.weapon = null;
        }
        this.wstate = null;
        if (!Weapons.get(id)) {
            return;
        }
        let w = this.weapons.get(id);
        if (!w) {
            w = new Weapon(id, {
                worldParent: scene,
                lod: DETAIL.remoteGuns,
                remote: true,
                trace: (origin, dir, range) => Arsenal.trace(origin, dir, range)
            });
            this.weapons.set(id, w);
        } else {
            // A fresh draw, as a newly built copy would start. The next update takes the
            // teammate's real weapon state (`wstate` was cleared above).
            w.equip();
        }
        this.head.add(w.root);
        w.setHands(this.hands);
        this.weapon = w;
    }

    // Puts a gun away: its effects and thrown copies are cleared and it leaves the scene, but it
    // stays built for the next switch.
    stow(w) {
        w.clearEffects();
        w.setHands(null);
        if (w.root.parent) {
            w.root.parent.remove(w.root);
        }
    }

    // Disposes every cached gun (leaving co-op, or graphics settings changed).
    dropWeapons() {
        for (const w of this.weapons.values()) {
            w.dispose();
        }
        this.weapons.clear();
        this.weapon = null;
        this.wstate = null;
    }

    fire(ev) {
        const w = this.weapon;
        if (!w || ev[7] !== w.id) {
            return;
        }
        const o = {};
        if (ev[0]) {
            o.mode = ev[0];
        }
        if (ev[1]) {
            o.pellets = ev[1];
        }
        if (ev[2] !== null && ev[2] !== undefined) {
            o.spread = ev[2];
        }
        if (ev[3]) {
            o.kickScale = ev[3];
        }
        if (ev[4]) {
            o.flashScale = ev[4];
        }
        if (ev[5] && w.def[ev[5]]) {
            o.projectile = w.def[ev[5]];
        }
        w.data.lastCharge = ev[6] || 0;
        // A weapon with its own replay (the hammer) decides how a fire event drives its copy.
        if (w.def.replay) {
            w.def.replay(w, o);
            return;
        }
        if (w.state !== 'ready') {
            w.setState('ready', false);
        }
        w.ammo = Math.max(1, w.ammo);
        w.fire(o);
    }

    update(dt) {
        const p = this.player;
        const g = this.group;
        const down = p.down ? 1 : 0;
        // Where they stood until this frame, for the wand's blink.
        this.was = (this.was || new THREE.Vector3()).copy(g.visible ? this.base : p.pos);
        if (!g.visible || this.base.distanceToSquared(p.pos) > 16) {
            this.base.copy(p.pos);
            this.yaw = p.yaw;
            this.pitch = p.pitch;
            this.tip = down;
            this.crouch = p.crouching ? 1 : 0;
        }
        g.visible = true;
        const k = 1 - Math.exp(-14 * dt);
        this.base.lerp(p.pos, k);
        this.yaw += wrapAngle(p.yaw - this.yaw) * k;
        this.pitch += (p.pitch - this.pitch) * k;
        this.head.rotation.x = this.pitch;

        // Downed: fall over backwards. The name tag is counter-rotated so it stays above the body.
        this.tip += (down - this.tip) * (1 - Math.exp(-6 * dt));
        const a = this.tip * Math.PI / 2;
        g.position.copy(this.base);
        g.position.y += CONFIG.radius * this.tip;
        g.rotation.set(a, this.yaw, 0);

        // Crouched: squash the body and lower the head, eyes and name tag to the crouched eye height.
        this.crouch += ((p.crouching ? 1 : 0) - this.crouch) * (1 - Math.exp(-CONFIG.crouch.rate * dt));
        const eyeY = CONFIG.eye - (CONFIG.eye - CONFIG.crouch.eye) * this.crouch;
        const squash = eyeY / CONFIG.eye;
        this.body.scale.y = squash;
        this.head.position.y = eyeY;
        for (const eye of this.eyes) {
            eye.position.y = eyeY - 0.1;
        }

        const lh = CONFIG.height * squash + 0.4;
        this.label.position.set(0, lh * Math.cos(a), -lh * Math.sin(a));
        this.head.visible = !p.down;

        // Spectated: the camera sits in this head, so only the gun and hands are drawn.
        const fp = Life.isWatching(p);
        this.body.visible = !fp;
        this.label.visible = !fp;
        for (const eye of this.eyes) {
            eye.visible = !fp;
        }

        if (!this.weapon || this.weapon.id !== p.weapon) {
            this.setWeapon(p.weapon);
        }
        const w = this.weapon;
        if (!w) {
            p.events.length = 0;
            return;
        }
        if (p.wstate !== this.wstate) {
            this.wstate = p.wstate;
            if (p.wstate === 'reload') {
                w.ammo = p.ammo;
                w.reloadFrom = p.ammo;
            } else if (p.wstate === 'charge') {
                w.data.charge = 0;
            } else if (p.wstate === 'throw') {
                w.data.thrown = null;
            }
            if (p.wstate && w.state !== p.wstate) {
                w.setState(p.wstate);
            }
        }
        w.altHeld = p.alt || w.state === 'charge';
        if (w.state !== 'reload') {
            w.ammo = p.ammo;
        }
        w.data.was = this.was;
        for (const ev of p.events) {
            this.fire(ev);
        }
        p.events.length = 0;
        w.update(dt, { speed: Math.hypot(p.vel.x, p.vel.z), sprinting: p.sprinting, grounded: p.onGround });
    }

    dispose() {
        this.dropWeapons();
        this.hands.syncBatch(false);
        for (const key in this.hands.regions) {
            this.hands.regions[key].dispose();
        }
        if (this.group.parent) {
            this.group.parent.remove(this.group);
        }
        this.body.geometry.dispose();
        this.bodyMat.dispose();
        this.eyeGeo.dispose();
        this.eyeMat.dispose();
        this.label.material.map.dispose();
        this.label.material.dispose();
    }
}

const Coop = {
    running: false,
    partyNode: null,
    partyKey: '',
    avatars: new Map(),
    latest: new Map(),
    relay: new Map(),
    events: [],
    group: null,
    sendT: 0,
    deadline: 0,
    partyText: '',
    el: {},
    leftRoom: false,
    // Player state array: 17 fields, then the event list (see mine/apply).
    FIELDS: 17,
    WAIT_TEXT: 'Waiting for host to choose the next room...',
    COLORS: [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c],

    // A player's party colour: the one the host gave them on joining (roster `c`), so it stays the
    // same for the whole session. Singleplayer (no roster) is the first colour.
    colorOf(id) {
        const i = Net.roster.findIndex(p => p.id === id);
        const r = Net.roster[i];
        const c = r && Number.isInteger(r.c) ? r.c : Math.max(0, i);
        return this.COLORS[c % this.COLORS.length];
    },
    uiStates: { playing: true, paused: true, options: true, mapview: true, map: true, entering: true },
    promptStates: { playing: true, paused: true, options: true, mapview: true, entering: true, inventory: true },

    init() {
        for (const id of ['party', 'travelPrompt', 'travelText', 'travelBtn']) {
            this.el[id] = document.getElementById(id);
        }
        this.group = new THREE.Group();
        this.group.name = 'players';
        scene.add(this.group);

        Arsenal.onLocalShot = shot => this.localShot(shot);
        Arsenal.onLocalSwing = (weapon, o) => this.localSwing(weapon, o);
        Net.on('st', (msg, from) => this.fromGuest(msg, from));
        Net.on('ps', msg => this.fromHost(msg));
        Net.on('room', msg => this.partyMoved(msg));
        Net.on('done', () => this.complete());
        Net.on('enq', (msg, from) => this.enemiesFor(msg, from));
        Net.on('en', msg => this.enemiesFull(msg));
        Net.on('es', msg => this.enemiesTick(msg));
        Net.on('sh', (msg, from) => this.remoteShot(msg, from));
        Net.on('hm', msg => this.hitReport(msg));
        Net.on('hurt', msg => this.hurt(msg));
        Net.on('slow', msg => this.slowed(msg));
        // Run items: a guest sends its layout to the host, the host passes everyone's on. A guest's
        // pick from the event board (`pk`) comes first, so the host knows the new item was offered.
        Net.on('inv', (msg, from) => this.inventory(msg, from));
        Net.on('pk', (msg, from) => Board.remotePick(msg, from));
        Net.on('clk', msg => Threat.fromHost(msg));
        Items.watch(() => this.sendItems());
        Enemies.remote = {
            fire: shot => {
                this.shotOut(shot).f = 1;
            },
            hit: (e, part, hit, shot) => {
                const o = this.shotOut(shot);
                const r = v => Math.round(v * 100) / 100;
                if (o.h.length < 24) {
                    o.h.push([e.id, part && part.id !== undefined ? part.id : -1, r(hit.point.x), r(hit.point.y), r(hit.point.z)]);
                }
                if (e.flashMesh) {
                    e.flashMesh(hit.object);
                }
                Enemies.hitmark('shell');
            },
            miss: (hit, shot) => {
                const o = this.shotOut(shot);
                if (!o.n) {
                    o.n = [Math.round(hit.point.x * 100) / 100, Math.round(hit.point.y * 100) / 100, Math.round(hit.point.z * 100) / 100];
                }
            },
            end: shot => this.sendShot(shot)
        };
        Net.on('complete', () => {
            if (this.running) {
                Game.finishRun();
            }
        });
        this.el.travelBtn.addEventListener('click', () => {
            if (this.deadline) {
                this.travel();
            }
        });
        Keys.onPress('travel', e => {
            if (!e.repeat && this.deadline && Game.state === 'playing') {
                this.travel();
            }
        });
    },

    begin() {
        this.end();
        this.running = true;
        Players.local.id = Net.id;
        Players.local.name = DB.name || 'You';
        Enemies.record = Net.isHost;
        Players.onRemoteHurt = Net.isHost ? (p, dmg, o) => this.sendHurt(p, dmg, o) : null;
        Players.onRemoteSlow = Net.isHost ? (p, k, dur) => Net.sendTo(p.id, { t: 'slow', k: Math.round(k * 100) / 100, d: Math.round(dur * 100) / 100 }) : null;
        this.syncRoster();
        this.sendItems();
    },

    // The local player's run items: `g` is [id, x, y, rot] per item (x -1: loose). A guest tells
    // the host; the host tells every guest, with whose they are. Sent on every change (taking,
    // moving, dropping, bleeding out, a new run).
    sendItems() {
        if (!this.running) {
            return;
        }
        const g = Items.layout();
        if (Net.isHost) {
            Net.broadcast({ t: 'inv', p: Net.id, g });
        } else {
            Net.send({ t: 'inv', g });
        }
    },

    inventory(msg, from) {
        if (!this.running) {
            return;
        }
        if (Net.isHost) {
            if (!from || !Players.get(from)) {
                return;
            }
            // Only items the host offered this guest are kept (`Board.allowed`).
            Items.setParty(from, Board.allowed(from, msg.g));
            Net.broadcast({ t: 'inv', p: from, g: Items.party[from].map(it => [it.id, it.x, it.y, it.rot]) });
            // A guest that joined after the host's last change has not heard the host's items yet.
            Net.sendTo(from, { t: 'inv', p: Net.id, g: Items.layout() });
        } else if (typeof msg.p === 'string' && msg.p !== Net.id) {
            Items.setParty(msg.p, msg.g);
        }
    },

    end() {
        this.running = false;
        this.partyNode = null;
        this.partyKey = '';
        this.deadline = 0;
        this.leftRoom = false;
        this.events = [];
        this.latest.clear();
        this.relay.clear();
        for (const av of this.avatars.values()) {
            av.dispose();
        }
        this.avatars.clear();
        Players.list = [Players.local];
        Players.local.id = 'local';
        Players.local.inRoom = true;
        Players.onRemoteHurt = null;
        Players.onRemoteSlow = null;
        Players.damageScale = 1;
        Enemies.record = false;
        Enemies.partySize = 1;
        Life.reset();
        this.showUi();
    },

    syncRoster() {
        if (!this.running) {
            return;
        }
        const ids = new Set(Net.roster.map(r => r.id));
        for (const r of Net.roster) {
            if (r.id !== Net.id && !Players.get(r.id)) {
                const p = Players.add(r.id, { name: r.name });
                p.inRoom = false;
                p.room = '';
                p.events = [];
            }
        }
        for (const p of Players.list.slice()) {
            if (!p.local && !ids.has(p.id)) {
                Players.remove(p.id);
                this.latest.delete(p.id);
                this.relay.delete(p.id);
                const av = this.avatars.get(p.id);
                if (av) {
                    av.dispose();
                    this.avatars.delete(p.id);
                }
            }
        }
    },

    // ------------------------------------------------------------------ state sync

    localShot(shot) {
        const o = shot.fire || {};
        if (!o.early) {
            this.pushFire(shot.weapon, o);
        }
    },

    // A `replayAtSwing` weapon started a swing: replay it now instead of when the hit lands.
    localSwing(weapon, o) {
        this.pushFire(weapon, o);
    },

    pushFire(weapon, o) {
        if (!this.running) {
            return;
        }
        const def = Weapons.get(weapon);
        let key = '';
        if (o.projectile) {
            for (const k in def) {
                if (def[k] === o.projectile) {
                    key = k;
                    break;
                }
            }
        }
        const w = Arsenal.weapons[weapon];
        this.events.push([
            o.mode || '', o.pellets || 0, o.spread === undefined ? null : o.spread, o.kickScale || 0, o.flashScale || 0,
            key, (w && w.data.lastCharge) || 0, weapon
        ]);
    },

    mine() {
        const w = Arsenal.current;
        const L = Players.local;
        const door = Game.room && Game.room.door;
        const r2 = v => Math.round(v * 100) / 100;
        const r3 = v => Math.round(v * 1000) / 1000;
        const flags = (Player.onGround ? 1 : 0) | (L.sprinting ? 2 : 0) | (w.reloading ? 4 : 0) | (w.altHeld ? 8 : 0) |
            (w.zoom > 0.5 ? 16 : 0) | (L.inRoom && door && door.isOpen ? 32 : 0) | (L.down ? 64 : 0) | (L.dead ? 128 : 0) | (L.god ? 256 : 0) | (L.crouching ? 512 : 0) |
            (L.loading ? 1024 : 0) | (L.spin ? 2048 : 0) | (L.dash ? 4096 : 0);
        const out = [
            Net.id, r2(Player.pos.x), r2(Player.pos.y), r2(Player.pos.z), r2(Player.vel.x), r2(Player.vel.y), r2(Player.vel.z),
            r3(Player.yaw), r3(Player.pitch), Loadout.armed() ? w.id : '', w.state, w.ammo, flags, Math.round(Vitals.hp / Vitals.max * 100),
            L.inRoom ? Game.roomKey : '', L.rv, Math.round(L.rvT * 100), this.events
        ];
        this.events = [];
        return out;
    },

    apply(a) {
        const p = Array.isArray(a) && a.length >= this.FIELDS ? Players.get(a[0]) : null;
        if (!p || p.local) {
            return;
        }
        p.pos.set(+a[1] || 0, +a[2] || 0, +a[3] || 0);
        p.vel.set(+a[4] || 0, +a[5] || 0, +a[6] || 0);
        // Highest point in the last few seconds, so the host can cap an air slam's height bonus.
        const now = performance.now() / 1000;
        if (!(p.peakT > now - 2.5) || p.pos.y >= p.peakY) {
            p.peakY = p.pos.y;
            p.peakT = now;
        }
        p.yaw = +a[7] || 0;
        p.pitch = +a[8] || 0;
        p.weapon = String(a[9]);
        p.wstate = String(a[10]);
        p.ammo = a[11] | 0;
        const f = a[12] | 0;
        p.onGround = !!(f & 1);
        p.sprinting = !!(f & 2);
        p.reloading = !!(f & 4);
        p.alt = !!(f & 8);
        p.zoom = f & 16 ? 1 : 0;
        p.door = !!(f & 32);
        p.down = !!(f & 64);
        p.dead = !!(f & 128);
        p.god = !!(f & 256);
        p.crouching = !!(f & 512) && !p.down;
        const loading = !!(f & 1024);
        if (loading && !p.loading) {
            p.loadT = now;
        }
        p.loading = loading;
        const spin = !!(f & 2048);
        if (spin && !p.spin) {
            p.spinT = now;
        }
        p.spin = spin;
        p.dash = !!(f & 4096);
        p.hpF = Math.max(0, Math.min(1, (+a[13] || 0) / 100));
        p.room = String(a[14] || '');
        p.rv = String(a[15] || '');
        p.rvT = Math.max(0, Math.min(1, (+a[16] || 0) / 100));
        p.eye.set(p.pos.x, p.pos.y + (p.down ? CONFIG.downed.eye : p.crouching ? CONFIG.crouch.eye : CONFIG.eye), p.pos.z);
        const cp = Math.cos(p.pitch);
        p.aim.set(-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp);
        if (Array.isArray(a[this.FIELDS])) {
            for (const ev of a[this.FIELDS]) {
                if (Array.isArray(ev) && p.events.length < 64) {
                    p.events.push(ev);
                }
            }
        }
    },

    fromGuest(msg, from) {
        if (!this.running || !Net.isHost || !Array.isArray(msg.s) || msg.s.length < this.FIELDS) {
            return;
        }
        const s = msg.s;
        s[0] = from;
        const p = Players.get(from);
        const was = p ? p.room : '';
        this.apply(s);
        if (p && was && was === Game.roomKey && !p.room && !p.down) {
            this.leftRoom = true;
        }
        let queue = this.relay.get(from);
        if (!queue) {
            this.relay.set(from, queue = []);
        }
        if (Array.isArray(s[this.FIELDS])) {
            for (const ev of s[this.FIELDS]) {
                if (queue.length < 64) {
                    queue.push(ev);
                }
            }
        }
        this.latest.set(from, s);
    },

    fromHost(msg) {
        if (!this.running || !Net.isGuest || !Array.isArray(msg.l)) {
            return;
        }
        for (const s of msg.l) {
            this.apply(s);
        }
    },

    send() {
        const me = this.mine();
        if (Net.isGuest) {
            Net.send({ t: 'st', s: me });
            return;
        }
        const list = [me];
        for (const [id, s] of this.latest) {
            const copy = s.slice(0, this.FIELDS);
            const queue = this.relay.get(id) || [];
            copy.push(queue.slice());
            queue.length = 0;
            list.push(copy);
        }
        Net.broadcast({ t: 'ps', l: list });
        this.sendEnemies();
    },

    // ------------------------------------------------------------------ enemies

    rosterPlayers() {
        return Net.roster.map(r => (r.id === Net.id ? Players.local : Players.get(r.id)));
    },

    sendEnemies() {
        const there = Players.list.filter(p => !p.local && p.inRoom);
        if (!there.length || !Game.room) {
            Enemies.out.length = 0;
            return;
        }
        const s = Enemies.snapshot(p => Net.roster.findIndex(r => r.id === p.id));
        const e = Enemies.out.slice();
        Enemies.out.length = 0;
        if (!s.length && !e.length) {
            return;
        }
        const msg = { t: 'es', k: Game.roomKey, s, e };
        for (const p of there) {
            Net.sendTo(p.id, msg);
        }
    },

    askEnemies() {
        Net.send({ t: 'enq', k: Game.roomKey });
    },

    enemiesFor(msg, from) {
        if (this.running && Net.isHost && Game.room && msg.k === Game.roomKey) {
            Net.sendTo(from, { t: 'en', k: Game.roomKey, l: Enemies.fullState() });
        }
    },

    enemiesFull(msg) {
        if (this.running && Enemies.puppets && msg.k === Game.roomKey && Array.isArray(msg.l)) {
            Enemies.spawnPuppets(msg.l);
        }
    },

    enemiesTick(msg) {
        if (!this.running || !Enemies.puppets || !Enemies.synced || msg.k !== Game.roomKey) {
            return;
        }
        if (Array.isArray(msg.e)) {
            Enemies.applyEvents(msg.e);
        }
        if (Array.isArray(msg.s)) {
            Enemies.applySnapshot(msg.s, this.rosterPlayers());
        }
    },

    shotOut(shot) {
        return shot.net || (shot.net = { f: 0, h: [], n: null });
    },

    sendShot(shot) {
        const o = shot.net;
        shot.net = null;
        if (!this.running || !o || (!o.f && !o.h.length && !o.n)) {
            return;
        }
        const r = v => Math.round(v * 100) / 100;
        const msg = {
            t: 'sh', w: shot.weapon, m: shot.mode || '', d: shot.damage, p: shot.dirs.length,
            o: shot.origin ? [r(shot.origin.x), r(shot.origin.y), r(shot.origin.z)] : null,
            f: o.f, h: o.h, n: o.n
        };
        // Weapons the host validates itself (`def.validate`, the hammer) also send the aim and power.
        const def = Weapons.get(shot.weapon);
        if (def && def.validate) {
            msg.a = shot.aim ? [r(shot.aim.x), r(shot.aim.y), r(shot.aim.z)] : null;
            msg.k = r(shot.power || 0);
        }
        Net.send(msg);
    },

    remoteShot(msg, from) {
        const by = Players.get(from);
        const def = Weapons.get(msg.w);
        if (!this.running || !Net.isHost || !by || !by.inRoom || !def || !Loadout.allows(from, String(msg.w))) {
            return;
        }
        const stats = Object.assign({ damage: 10, pellets: 1 }, def.stats);
        const mode = String(msg.m || '');
        const maxDamage = def.modeDamage && def.modeDamage[mode] ? def.modeDamage[mode]
            : mode === 'boomerang' ? (def.throwT ? def.throwT.damage : stats.damage)
            : mode === 'charged' ? stats.damage * 2 : stats.damage;
        const maxPellets = mode === 'charged' ? stats.pellets + 7 : stats.pellets;
        // The guest's run items raise its damage (`Arsenal.shoot`), so the cap rises with them.
        const boost = Items.modFor(Items.party[from], 'damage', String(msg.w));
        const vec = a => new THREE.Vector3(+a[0] || 0, +a[1] || 0, +a[2] || 0);
        const origin = Array.isArray(msg.o) ? vec(msg.o) : by.eye.clone();
        if (origin.distanceTo(by.eye) > (def.originReach || 4)) {
            origin.copy(by.eye);
        }
        const shot = {
            weapon: String(msg.w), mode, origin, by, remote: true, dealt: [],
            damage: Math.max(0, Math.min(+msg.d || 0, by.god ? CONFIG.god.damage : maxDamage * boost + 0.01)),
            dirs: new Array(Math.max(0, Math.min(msg.p | 0, maxPellets)))
        };
        const maxHits = def.maxHits ? def.maxHits(mode) : Math.max(1, maxPellets);
        let hits = Array.isArray(msg.h) ? msg.h.filter(Array.isArray).slice(0, maxHits) : [];
        // Melee that hits several enemies (the hammer) checks the whole shot against its own stats.
        if (def.validate) {
            if (Array.isArray(msg.a)) {
                shot.aim = vec(msg.a);
                if (shot.aim.lengthSq() > 1e-6) {
                    shot.aim.normalize();
                } else {
                    shot.aim = null;
                }
            }
            shot.power = Math.max(0, Math.min(1, +msg.k || 0));
            hits = def.validate(shot, hits, by);
            if (!hits) {
                return;
            }
        }
        const kind = Enemies.remoteShot(shot, hits, Array.isArray(msg.n) ? vec(msg.n) : null, !!msg.f);
        if (kind) {
            Net.sendTo(from, { t: 'hm', k: kind, d: shot.dealt });
        }
    },

    // Host's answer to one of our shots: the best hit kind, and `d` = [enemy id, damage, x, y, z, kind]
    // for each enemy it damaged.
    hitReport(msg) {
        Enemies.hitmark(String(msg.k));
        if (!Array.isArray(msg.d)) {
            return;
        }
        for (const d of msg.d.slice(0, 24)) {
            if (Array.isArray(d)) {
                const point = new THREE.Vector3(+d[2] || 0, +d[3] || 0, +d[4] || 0);
                DamageNumbers.add(d[0], +d[1] || 0, point, String(d[5]));
                Twists.onMyDamage(+d[1] || 0);
                if (d[5] === 'kill' && !Enemies.noKill.has(d[0])) {
                    RunStats.kill();
                    Twists.onMyKill();
                }
            }
        }
    },

    sendHurt(p, dmg, o) {
        const r = v => Math.round(v * 100) / 100;
        Net.sendTo(p.id, {
            t: 'hurt', d: dmg,
            f: o.from ? [r(o.from.x), r(o.from.y), r(o.from.z)] : null,
            v: o.dir ? [r(o.dir.x), r(o.dir.z)] : null,
            k: o.knock || 0, s: o.stun || 0, p: o.push || 0, sh: o.shake || 0
        });
    },

    hurt(msg) {
        if (!this.running || !Net.isGuest || !Game.present || !Game.room) {
            return;
        }
        Players.applyLocal(Math.max(0, msg.d | 0), {
            from: Array.isArray(msg.f) ? new THREE.Vector3(+msg.f[0] || 0, +msg.f[1] || 0, +msg.f[2] || 0) : null,
            dir: Array.isArray(msg.v) ? new THREE.Vector3(+msg.v[0] || 0, 0, +msg.v[1] || 0) : null,
            knock: +msg.k || 0, stun: +msg.s || 0, push: +msg.p || 0, shake: +msg.sh || 0
        });
    },

    // Host's `Players.slow` on us: `k` speed multiplier for `d` seconds.
    slowed(msg) {
        if (!this.running || !Net.isGuest || !Game.present || !Game.room || Players.local.down) {
            return;
        }
        // 0 is a valid strength (rooted), so only a missing or broken value means "no slow".
        const raw = +msg.k;
        const k = Math.max(0, Math.min(1, Number.isFinite(raw) ? raw : 1));
        const d = Math.max(0, Math.min(10, +msg.d || 0));
        if (k < 1 && d > 0) {
            Players.applySlow(k, d);
        }
    },

    // ------------------------------------------------------------------ per frame

    frame(dt) {
        const L = Players.local;
        L.inRoom = Game.present && !!Game.room;
        L.room = L.inRoom ? Game.roomKey : '';
        for (const p of Players.list) {
            if (!p.local) {
                p.inRoom = !!Game.room && !!p.room && p.room === Game.roomKey;
            }
        }
        this.sendT += dt;
        const step = 1 / CONFIG.netRate;
        if (this.sendT >= step) {
            this.sendT = Math.min(this.sendT - step, step);
            this.send();
        }
        const door = Game.room && Game.room.door;
        if (door && !door.isOpen && Players.list.some(p => !p.local && p.inRoom && p.door)) {
            door.open();
        }
        // A spectating host cannot walk through the door, so it gets the room-pick map as soon
        // as a living teammate leaves through it.
        if (Net.isHost && L.dead && this.leftRoom && Game.present && Game.room) {
            this.leftRoom = false;
            Game.present = false;
            Game.openMap();
        }
        this.updateAvatars(dt);
        this.updatePrompt();
        this.showUi();
    },

    updateAvatars(dt) {
        const drawn = Game.state !== 'map';
        for (const r of Net.roster) {
            const color = this.colorOf(r.id);
            const p = r.id === Net.id ? null : Players.get(r.id);
            if (!p) {
                continue;
            }
            let av = this.avatars.get(p.id);
            if (!p.inRoom || !drawn || p.dead) {
                if (av) {
                    av.group.visible = false;
                }
                p.events.length = 0;
                continue;
            }
            if (!av) {
                av = new Avatar(p, color);
                this.group.add(av.group);
                this.avatars.set(p.id, av);
            }
            av.update(dt);
        }
    },

    rebuildWeapons() {
        for (const av of this.avatars.values()) {
            av.hands.relight();
            av.hands.setDetail(DETAIL.remoteGuns);
            const id = av.weapon ? av.weapon.id : null;
            av.dropWeapons();
            if (id) {
                av.setWeapon(id);
            }
        }
    },

    // ------------------------------------------------------------------ room travel

    keyOf(node) {
        return node.layer + ':' + node.index;
    },

    hostPick(node) {
        Enemies.partySize = Math.max(1, Net.roster.length);
        this.leftRoom = false;
        this.partyNode = node;
        this.partyKey = this.keyOf(node);
        Game.enterRoom(node, () => Net.broadcast({
            t: 'room', l: node.layer, i: node.index, tw: Twists.current ? Twists.current.id : ''
        }));
    },

    partyMoved(msg) {
        const layer = this.running && Net.isGuest ? RunMap.layers[msg.l] : null;
        const node = layer ? layer[msg.i] : null;
        if (!node) {
            return;
        }
        this.partyNode = node;
        this.partyKey = this.keyOf(node);
        Twists.fromHost(this.partyKey, String(msg.tw || ''));
        // Anyone still on the event board now has `CONFIG.board.coopWait` seconds to choose.
        Board.hostMoved();
        if (Game.state === 'map' || Players.local.dead) {
            this.travel();
        } else if (Game.room) {
            // Still choosing weapons in the start room: as long as on the event board.
            this.deadline = performance.now() + (Loadout.choosing() ? CONFIG.board.coopWait : CONFIG.travelCountdown) * 1000;
            Enemies.loadPuppets(Game.room);
        }
    },

    travel() {
        const node = this.partyNode;
        this.deadline = 0;
        if (!node || Board.active) {
            return;
        }
        // Moved on before going through the door of a room it cleared: its board first.
        if (Board.owed()) {
            Board.open(() => this.travel());
            return;
        }
        MapView.close();
        Game.enterRoom(node);
    },

    atDoor() {
        if (!RunMap.current.next.length) {
            Game.present = false;
            if (Net.isHost) {
                this.complete();
            } else {
                Net.send({ t: 'done' });
                Game.openMap();
            }
            return;
        }
        if (Net.isGuest && this.partyNode && this.partyKey !== Game.roomKey) {
            this.travel();
            return;
        }
        Game.present = false;
        this.deadline = 0;
        Game.openMap();
    },

    complete() {
        if (!this.running || !Net.isHost) {
            return;
        }
        Net.broadcast({ t: 'complete' });
        Game.finishRun();
    },

    updatePrompt() {
        const e = this.el;
        const show = this.deadline > 0 && !!Game.room && !!this.promptStates[Game.state];
        e.travelPrompt.hidden = !show;
        if (!show) {
            return;
        }
        const name = Rooms.get(this.partyNode.type).name;
        const left = Math.ceil((this.deadline - performance.now()) / 1000);
        if (left > 0) {
            e.travelText.textContent = `The party has moved to ${name} - travelling in ${left}s` +
                (Loadout.choosing() ? ', with whatever weapons are left if you have not picked' : '');
        } else if (Game.state === 'playing' && !document.hidden) {
            this.travel();
        } else {
            e.travelText.textContent = `The party has moved to ${name} - you will travel as soon as you are back in the game`;
        }
    },

    showUi() {
        const e = this.el;
        const show = this.running && !!this.uiStates[Game.state];
        if (!show) {
            e.party.hidden = true;
            e.travelPrompt.hidden = true;
            return;
        }
        const lines = [];
        for (const r of Net.roster) {
            const p = r.id === Net.id ? Players.local : Players.get(r.id);
            const here = !!p && !!this.partyKey && p.room === this.partyKey;
            const status = !p ? '' : p.dead ? '  dead' : p.down ? '  downed' : '';
            lines.push((here ? '● ' : '○ ') + r.name + (r.id === Net.id ? ' (you)' : '') + (here ? '' : '  travelling') + status);
        }
        const text = lines.join('\n');
        if (text !== this.partyText) {
            this.partyText = text;
            e.party.textContent = text;
        }
        e.party.hidden = false;
    }
};
