// Rotstitch Doll (rough model): a little clay ghoul in the left hand, needles in the right.
//   LMB   the first click makes a big copy of it grow out of the floor in front of you, which fights for you.
//         Every click after that, or holding it, sticks needles in: it hits with a worse infection, and loses some health.
//   RMB   crush: the needle is put away and the doll crushed like a can. The puppet is crushed with it, and every
//         needle in it flies out at the enemies around it. A new doll grows back in the hand.
// The puppet and what it does: js/enemies/ragdoll.js. The infection: js/magic.js. Numbers: CONFIG.magic.puppet.
Weapons.register('doll', Magic.def({
    name: 'Rotstitch Doll',
    altName: 'Crush',
    about: { kind: 'Magic', main: 'A big clay ghoul that fights for you', alt: 'crush the doll and needles fly out' },
    offset: [0, -0.2, -0.5],
    stats: {
        mag: 0, rate: 2.2, auto: true, damage: 0, pellets: 1, spread: 0, range: 5, hitDelay: 0.13, drawTime: 0.45,
        kick: { back: 0, up: 0.003, roll: 0.004 }
    },
    replayAtSwing: true,
    main: 'needle',
    cost: { conjure: 40, needle: 8, burst: 0 },
    modeDamage: { conjure: 0, needle: 0, burst: 0 },
    altEvery: 1.3,
    noise: 14,
    color: 0xa8cf3a,
    // Weapon roulette (a room twist): spells before it changes. Fewer than the others get, there is less to cast.
    roulette: 5,
    hands: { left: 'doll', right: 'pin' },
    rest: [0, 0, 0, 0, 0, 0],
    moves: {
        conjure: [[0.12, [0.25, 0, 0, 0.03, 0.07, 0.04], 'outCubic'], [0.26, [-0.35, 0, 0, 0.05, -0.02, -0.08], 'inCubic'], [0.5, [-0.25, 0, 0, 0.05, 0, -0.06]], [0.85, null]],
        needle: [[0.12, [0, 0, 0, 0.01, 0, 0]], [0.2, [0.05, 0.12, 0.06, -0.012, -0.008, 0], 'outCubic'], [0.42, null]],
        // Held up in the middle, far enough away to see all of it.
        burst: [[0.2, [0.03, 0, 0, 0.125, 0.075, -0.15], 'outCubic'], [1.2, [0.03, 0, 0, 0.125, 0.06, -0.13], 'inOutCubic'], [1.6, null]]
    },
    // The crush, seconds from the click: the needle is gone by `away`, the hands are on its head and under its feet
    // by `on`, it is flat by `flat` (as its puppet goes off) and then a lump, the hand lets go at `off`, a new doll has grown between the two `grow` times, and the needle
    // is back by `back`.
    squash: { away: 0.14, on: 0.3, flat: 0.88, off: 1.2, grow: [1.45, 3.3], back: 3.5 },
    // Where the right hand goes to drop the needle, and lies on top of the doll (its height follows the doll).
    drop: { p: [0.2, -0.3, 0.06], fingers: [-0.1, 0.3, -0.95], back: [0.3, 0.9, 0.3], curl: 0.5 },

    // The doll next to the puppet, and how high its waist is, where it is held.
    SIZE: 0.105,
    WAIST: 0.122,

    build(b, w) {
        const model = b.part(b.group());
        const m = RagKit.mats(true);
        const body = b.part(b.group(model, [-0.15, -0.1, 0], [0, 0.35, 0.06]));
        const small = b.part(b.group(body));
        small.scale.setScalar(this.SIZE);
        const doll = RagKit.build(small, m, w.lod || DETAIL.guns);
        // The needle in the right hand points left, at the doll.
        const pin = b.part(b.group(model, [0.1, 0.0, 0.0]));
        const needle = RagKit.needle(m);
        needle.scale.setScalar(0.27);
        needle.position.set(0.05, 0, 0.01);
        needle.rotation.set(0, -0.2, -1.5);
        pin.add(needle);
        // The left hand holds it by the waist from behind, palm toward you.
        b.grip('doll', body, [0, this.WAIST, 0], { fingers: [0.85, 0.5, -0.05], back: [-0.1, 0, -1], around: 0.024, curl: 0.68 });
        b.grip('pin', pin, [0, 0, 0], { fingers: [-0.15, 0.6, -0.8], back: [0.15, 0.8, 0.6], around: 0.004, curl: 0.95 });
        return { model, body, small, doll, pin, needle, muzzle: body };
    },

    // ---- casting

    // The puppet of whoever holds this copy (a teammate's copy does not know, and need not).
    mine(w) {
        return w.remote ? null : Puppets.of(Players.local.id);
    },

    fireOpts(w) {
        return { mode: this.mine(w) ? 'needle' : 'conjure' };
    },

    canFire(w) {
        if (w.remote) {
            return true;
        }
        const C = CONFIG.magic.puppet;
        const e = this.mine(w);
        if (e ? e.growing || e.needles >= C.needles : Puppets.wait() > 0) {
            return false;
        }
        // Holding only goes on with needles, and waits quietly for mana. A new puppet takes a click.
        const click = w.buffer > 0;
        if (!e && !click) {
            return false;
        }
        if (!e && !Puppets.spot(Players.local)) {
            Magic.refuse();
            return false;
        }
        if (!Magic.can(this.cost[e ? 'needle' : 'conjure'])) {
            if (click) {
                Magic.refuse();
            }
            return false;
        }
        return true;
    },

    onFire(w, side, o) {
        if (!w.remote) {
            Magic.spend(this.cost[o.mode] || 0);
            if (o.mode === 'conjure') {
                Puppets.asked();
            }
        }
    },

    altCast(w) {
        w.data.buffer = 0;
        const e = this.mine(w);
        if (e && !e.growing && !(e.action && e.action.name === 'crush')) {
            w.fire({ mode: 'burst', cooldown: this.squash.off });
        }
    },

    launch(w, shot) {
        if (!w.remote && !Enemies.puppets) {
            Puppets[shot.mode](Players.local);
        }
    },

    // Co-op, host: a guest's cast. Its puppet is the host's to make, prick and burst.
    check(shot, hits, by) {
        if (!hits.length) {
            Puppets[shot.mode](by);
        }
        return [];
    },

    // ---- looks

    pose(w) {
        const P = w.parts;
        const K = WeaponKit;
        const mode = w.lastMode;
        const t = w.fireT;
        const e = this.mine(w);
        const alive = w.remote || !!e;
        // Limp without a puppet, moving along with it otherwise.
        const n = w.remote ? 0 : e ? e.needles : 0;
        Magic.lay(w, Magic.poseAt(w, this.rest, this.moves[mode], t, w.data.pose));
        P.body.rotation.z += 0.03 * Math.sin(w.time * 1.4);
        // Crushed between the hands in three goes, bulging at each, then squeezed to a lump. Later a new one grows.
        const Q = this.squash;
        const crushing = mode === 'burst' && t < Q.back;
        let tall = 1;
        let wide = 1;
        if (crushing) {
            const D = Q.flat - Q.on;
            const hit = i => K.e('outBack', t, Q.on + D * i / 3, Q.on + D * (i + 0.6) / 3);
            const bulge = K.hump(t, Q.on, Q.on + D * 0.3) + K.hump(t, Q.on + D / 3, Q.on + D * 0.63) + K.hump(t, Q.on + D * 2 / 3, Q.flat);
            const ball = K.e('inOutCubic', t, Q.flat, Q.flat + 0.14);
            const grown = K.e('inOutCubic', t, Q.grow[0], Q.grow[1]);
            tall = t < Q.grow[0] ? 1 - 0.3 * hit(0) - 0.28 * hit(1) - 0.25 * hit(2) - 0.03 * ball : 0.14 + 0.86 * grown;
            wide = t < Q.grow[0] ? 1 + 0.04 * (hit(0) + hit(1) + hit(2)) + 0.14 * bulge - 0.87 * ball : 0.25 + 0.75 * grown;
            const live = K.seg(t, Q.on, Q.on + 0.02) * (1 - K.seg(t, Q.off, Q.off + 0.02));
            P.body.position.x += 0.003 * live * Math.sin(t * 95);
            P.small.rotation.y += (0.35 * hit(0) - 0.5 * hit(1) + 0.45 * hit(2)) * (1 - ball);
            P.small.rotation.z += (0.08 * hit(0) - 0.16 * hit(1) + 0.12 * hit(2)) * (1 - ball);
        }
        w.data.tall = tall;
        P.small.scale.set(this.SIZE * wide, this.SIZE * tall, this.SIZE * wide);
        P.small.position.y = this.WAIST * (1 - tall);
        w.data.away = crushing ? K.e('inCubic', t, 0, Q.away) * (1 - K.e('outCubic', t, Q.back - 0.35, Q.back)) : 0;
        RagKit.pose(P.doll, { t: w.time, limp: alive ? 0.35 : 1, walk: e ? Math.min(1, Math.hypot(e.vel.x, e.vel.z) / 3) * 0.5 : 0, phase: e ? e.phase : 0, smash: 0, crush: crushing && t < Q.grow[0] ? 0.4 * K.e('inOutCubic', t, Q.on, Q.flat) : 0 });
        const stab = mode === 'needle' && t < 0.5;
        // The needle being pushed in is still the hand's until it lands.
        RagKit.showNeedles(P.doll, crushing && t < Q.on ? w.data.had : n);
        w.data.had = n || (crushing ? w.data.had : 0);
        P.needle.visible = !(stab && t > 0.15 && t < 0.32) && w.data.away < 0.98 && n < CONFIG.magic.puppet.needles;
        if (stab) {
            const k = K.e('inCubic', t, 0.02, 0.13) * (1 - K.e('inOutCubic', t, 0.2, 0.42));
            const pull = K.hump(t, 0, 0.06);
            P.pin.position.x += -0.11 * k + 0.03 * pull;
            P.pin.position.y += 0.035 * k + 0.02 * pull;
            P.pin.rotation.z += 0.1 * k;
        }
        P.pin.position.y += 0.002 * Math.sin(w.time * 1.9) - 0.32 * w.data.away;
        P.pin.rotation.z -= 1.1 * w.data.away;
    },

    handPose(w, H) {
        const K = WeaponKit;
        const Q = this.squash;
        const t = w.fireT;
        const d = w.data;
        if (w.lastMode !== 'burst' || t >= Q.back) {
            H.left.squeeze(0.12 * K.hump(t, 0, 0.3));
            return;
        }
        // The left hand slides under its feet, palm up, and takes the lump; it is round the waist again before the new
        // doll has grown.
        const lump = K.e('inOutCubic', t, Q.flat, Q.flat + 0.14);
        const low = w.localPos(w.parts.body, [0, this.WAIST * (1 - d.tall), 0], this._low || (this._low = new THREE.Vector3()));
        const under = d.under || (d.under = { p: [0, 0, 0], fingers: [0.9, 0.05, -0.35], back: [0.08, -1, -0.1], curl: 0.25 });
        under.p = [low.x - 0.045, low.y - 0.03 - 0.06 * (1 - K.e('inOutCubic', t, 0.05, Q.on)), low.z + 0.01];
        H.left.to(under, K.e('inOutCubic', t, 0.03, Q.on - 0.03) * (1 - K.e('inOutCubic', t, Q.off, Q.off + 0.35)));
        H.left.squeeze(0.4 * lump * (1 - K.e('inOutCubic', t, Q.grow[0], Q.grow[1])));
        // The right one comes down flat on its head and follows it down.
        const top = w.localPos(w.parts.body, [0, this.WAIST + (0.145 - 0.035 * K.e('inOutCubic', t, Q.on, Q.flat)) * d.tall, 0], this._top || (this._top = new THREE.Vector3()));
        const over = d.over || (d.over = { p: [0, 0, 0], fingers: [-0.9, 0.12, -0.35], back: [0.12, 1, 0.12], curl: 0.3 });
        over.p = [top.x + 0.045, top.y + 0.014 + 0.13 * (1 - K.e('inCubic', t, Q.away, Q.on)), top.z + 0.01];
        H.right.track(t, [[0, Q.away, this.drop, 'inCubic'], [Q.away, Q.on, over, 'outCubic'], [Q.off, Q.off + 0.3, this.drop, 'inOutCubic']]);
        H.right.squeeze(0.45 * lump * (1 - K.e('outCubic', t, Q.off, Q.off + 0.2)));
        if (t > Q.back - 0.35) {
            H.right.to('pin', K.e('outCubic', t, Q.back - 0.35, Q.back));
        }
    },

    effects(w, dt) {
        const K = WeaponKit;
        const crush = w.lastMode === 'burst' && w.fireT > this.squash.on && w.fireT < this.squash.flat + 0.1;
        const hot = w.fireT < 0.35 && w.lastMode === 'conjure' ? 1 : 0;
        for (let i = w.fx.rate('crumbs', crush ? 90 : 0, dt); i > 0; i--) {
            const p = w.localPos(w.parts.body, [K.rand(-0.03, 0.03), this.WAIST + K.rand(-0.03, 0.05), K.rand(0, 0.04)]);
            w.fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.25), life: K.rand(0.3, 0.6), size: K.rand(0.002, 0.005), sizeEnd: 0.002, color: i % 3 ? RagKit.CLAY : 0x55443b, drag: 1.5, gravity: 0.9 });
        }
        const n = w.fx.rate('leak', 3 + 60 * hot, dt);
        for (let i = 0; i < n; i++) {
            const p = w.localPos(w.parts.doll.j.spine, [K.rand(-0.25, 0.25), K.rand(0, 0.4), 0.25]);
            w.fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.05), life: K.rand(0.5, 1), size: 0.003, sizeEnd: 0.006, color: this.color, additive: true, opacity: 0.45, drag: 2, gravity: -0.15 });
        }
    },

    meter(w) {
        const e = this.mine(w);
        const C = CONFIG.magic.puppet;
        return e ? e.hp / e.maxHp : 1 - Puppets.wait() / C.wait;
    },

    status(w) {
        const e = this.mine(w);
        if (e) {
            return Math.ceil(e.hp) + ' HP  ·  ' + e.needles + '/' + CONFIG.magic.puppet.needles + ' needles';
        }
        const left = Puppets.wait();
        return left > 0 ? 'New puppet in ' + Math.ceil(left) + 's' : 'Conjure ' + this.cost.conjure + ' mana';
    }
}));
