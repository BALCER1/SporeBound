const Players = {
    list: [],
    local: null,
    damageScale: 1,
    onRemoteHurt: null,
    onRemoteSlow: null,

    make(id, opts = {}) {
        return {
            id,
            local: !!opts.local,
            name: opts.name || '',
            pos: opts.pos || new THREE.Vector3(),
            vel: opts.vel || new THREE.Vector3(),
            yaw: 0,
            pitch: 0,
            onGround: true,
            aim: new THREE.Vector3(0, 0, -1),
            eye: new THREE.Vector3(),
            reloading: false,
            zoom: 0,
            weapon: '',
            hpF: 1,
            sprinting: false,
            crouching: false,
            inRoom: true,
            down: false,
            dead: false,
            god: false,
            loading: false,
            loadT: 0,
            spin: false,        // the room twist's cards are sliding for them (js/twists.js)
            spinT: 0,
            dash: false,        // mid-dash (the Dash twist)
            rv: '',
            rvT: 0,
            nav: { floor: 0, top: false, cells: [0, 0] },
            step: { t: 0, ground: true, vy: 0 }
        };
    },

    init() {
        this.local = this.make('local', { local: true, pos: Player.pos, vel: Player.vel });
        this.list = [this.local];
    },

    add(id, opts) {
        const p = this.make(id, opts);
        this.list.push(p);
        return p;
    },

    remove(id) {
        const i = this.list.findIndex(p => p.id === id && !p.local);
        if (i >= 0) {
            this.list.splice(i, 1);
        }
    },

    get(id) {
        return this.list.find(p => p.id === id) || null;
    },

    active() {
        return this.list.filter(p => p.inRoom && !p.down);
    },

    update() {
        const P = this.local;
        const w = Arsenal.current;
        camera.getWorldDirection(P.aim);
        P.eye.set(Player.pos.x, Player.pos.y + Player.eyeY(), Player.pos.z);
        P.yaw = Player.yaw;
        P.pitch = Player.pitch;
        P.onGround = Player.onGround;
        P.reloading = !!(w && w.reloading);
        P.zoom = w ? w.zoom : 0;
        P.weapon = w && Loadout.armed() ? w.id : '';
        P.hpF = Vitals.hp / Vitals.max;
        P.god = Settings.god();
        P.sprinting = Math.hypot(Player.vel.x, Player.vel.z) > CONFIG.walk + 0.5;
        P.crouching = Player.crouching && !P.down;
    },

    hurt(p, amount, o = {}) {
        if (!p || p.down || p.god) {
            return 0;
        }
        const dmg = Math.round(Twists.taken(p, amount * this.damageScale, o));
        if (!dmg && amount > 0) {
            return 0;
        }
        if (p.friend) {
            Twists.hurtFriend(p.friend, dmg);
            return dmg;
        }
        if (p.turret) {
            Turrets.hurt(p.turret, dmg);
            return dmg;
        }
        if (p.local) {
            this.applyLocal(dmg, o);
        } else if (this.onRemoteHurt) {
            this.onRemoteHurt(p, dmg, o);
        }
        return dmg;
    },

    // Slows a player's movement to `k` of normal speed (0.45 = 45%) for `dur` seconds: an enemy's
    // slime, a sticky puddle. Like damage, it lands on the player's own client: the host sends it to
    // a guest through `onRemoteSlow` (Coop's `slow` message). Not skipped for god mode, so the
    // effect can still be tested; it never deals damage.
    slow(p, k, dur) {
        if (!p || p.down || p.turret || p.friend || !(dur > 0) || !(k >= 0 && k < 1)) {
            return false;
        }
        if (p.local) {
            this.applySlow(k, dur);
        } else if (this.onRemoteSlow) {
            this.onRemoteSlow(p, k, dur);
        }
        return true;
    },

    applySlow(k, dur) {
        Player.slow(k, dur);
    },

    // Healing. HP lives on the player's own client, so only the local player can be healed here.
    heal(p, amount, glow) {
        if (!p || !p.local || p.down || !(amount > 0)) {
            return 0;
        }
        const before = Vitals.hp;
        Vitals.heal(amount, glow);
        return Vitals.hp - before;
    },

    // Every hit on the local player lands here exactly once: singleplayer, the host's own player
    // (from `hurt`) and a guest (from the host's `hurt` message), after `damageScale`. So the held
    // weapon's damage reduction (`def.damageTaken`, e.g. the hammer's guard) is applied here and
    // only here, from the weapon this client is really holding right now.
    applyLocal(dmg, o = {}) {
        if (Settings.god()) {
            return;
        }
        const w = typeof Arsenal !== 'undefined' ? Arsenal.current : null;
        const k = w && w.def.damageTaken ? w.def.damageTaken(w) : 1;
        let reduced = false;
        if (k < 1 && dmg > 0) {
            dmg = Math.max(1, Math.round(dmg * k));
            reduced = true;
            if (w.def.guarded) {
                w.def.guarded(w, dmg);
            }
        }
        Vitals.hurt(dmg, o.from, reduced);
        const d = o.dir;
        if (d && o.knock) {
            Player.knock(d, o.knock, o.stun || 0);
        } else if (d && o.push) {
            Player.vel.x += d.x * o.push;
            Player.vel.z += d.z * o.push;
        }
        if (o.shake) {
            Enemies.shake(o.shake, Player.pos);
        }
    }
};
