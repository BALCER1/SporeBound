// Briarroot Staff: a gnarled root gripping a floating crystal, held in two hands and
// planted upright at rest.
//   LMB   unearth: the staff scoops up out of the ground and roots burst from the floor in a cone ahead,
//         row after row, stairs included. They hold Caplings still and slow bigger things for a moment
//         (CONFIG.magic.root).
//   RMB   curse ring where you aim: enemies inside move and attack slower. One per player.
// The roots clench round the crystal and it lights up on every cast. Waves and rings: js/magic.js.
Weapons.register('staff', Magic.def({
    name: 'Briarroot Staff',
    altName: 'Curse ring',
    about: { kind: 'Magic', main: 'A wave of roots that holds small enemies', alt: 'a ring that slows everything in it' },
    offset: [0.26, -0.33, -0.66],
    stats: {
        mag: 0, rate: 1, auto: true, damage: 55, pellets: 1, spread: 0, range: 20,
        hitDelay: 0.2, drawTime: 0.5,
        kick: { back: 0, up: 0.004, roll: 0.004 }
    },
    replayAtSwing: true,
    main: 'wave',
    cost: { wave: 12, ring: 35 },
    // Highest damage per mode, also used by the co-op host to clamp guest shots.
    modeDamage: { wave: 55, ring: 0 },
    // length: metres, arc: degrees across, tall: how far above the floor it still hits, speed: m/s its front
    // moves out at, stay: seconds the roots stand.
    wave: { length: 8, arc: 70, tall: 1.2, speed: 16, stay: 0.9 },
    // radius: metres, tall: metres above and below it that count, time: seconds it lasts, range: metres it
    // can be thrown, move / attack: what is left of the enemies' speed and attack rate, recover: seconds
    // before the next cast.
    ring: { radius: 5, tall: 2.5, time: 8, range: 20, move: 0.6, attack: 0.7, recover: 0.7 },
    altEvery: 0.7,
    noise: 24,
    color: 0xab8fae,
    hands: { left: 'lower', right: 'upper' },
    rest: [0, 0, -0.05, 0, 0, 0],
    moves: {
        // Back over the right shoulder, down and across to the left, and up again with the roots.
        wave: [[0.11, [0.22, -0.2, -0.4, 0.05, 0.05, 0.05], 'outCubic'], [0.22, [-0.75, 0.25, 0.4, -0.07, -0.12, -0.12], 'inCubic'], [0.44, [0.12, 0.12, 0.16, -0.03, 0.1, -0.04], 'outCubic'], [0.9, null]],
        ring: [[0.16, [-0.55, 0.12, 0.1, -0.05, 0.07, -0.12], 'outCubic'], [0.36, [-0.6, 0.12, 0.12, -0.05, 0.08, -0.14]], [0.75, null]]
    },

    // Grey roots grown round each other, bound where the hands go, five of them reaching up round a floating plum-coloured
    // crystal (what makes it this staff).
    build(b) {
        const px = new PixelSkin(b, {
            texel: 0.006,
            mats: {
                root: { ramp: [0x35312e, 0x504a45, 0x6d665d, 0x8a8276, 0xa8a092], pat: 'wood' },
                bind: { ramp: [0x352c2f, 0x4d4145, 0x68595d, 0x847478, 0xa09194], pat: 'wrap' },
                crystal: { ramp: [0x46304c, 0x64466a, 0x846388, 0xa185a4, 0xbeaac0] }
            }
        });
        const m = { skin: px.skin(), crystal: px.skin('crystal', 0x33203a) };
        const model = b.part(b.group());
        const up = [0, 1, 0];
        // ---- shaft: a crooked stem with a thinner root wound round it
        const stem = [[0.006, -0.5, 0.004], [-0.004, -0.38, 0.003], [0.005, -0.25, -0.004], [0, -0.12, 0.002], [0, 0, 0], [0, 0.2, 0], [0, 0.3, 0]];
        px.bar(stem, 0.0165, 0.0185, 'root', model, { sides: 6, ends: [true, false] });
        const twist = [];
        for (let i = 0; i <= 16; i++) {
            const y = -0.47 + 0.77 * i / 16;
            const a = i * 0.95;
            twist.push([Math.cos(a) * 0.019, y, Math.sin(a) * 0.019]);
        }
        px.bar(twist, 0.007, 0.0095, 'root', model, { sides: 4, base: 1 });
        for (const [y0, y1] of [[-0.012, 0.072], [0.14, 0.222]]) {
            px.prism([[0, y0, 0, 0.0265, 0.0265], [0, y1, 0, 0.0265, 0.0265]], 'bind', model, { cut: 0.5, ends: true });
        }
        for (const [y, a] of [[-0.31, 0.6], [-0.1, 3.4], [0.255, 5.2]]) {
            const [x, z] = [Math.cos(a), Math.sin(a)];
            px.bar([[x * 0.012, y, z * 0.012], [x * 0.052, y + 0.028, z * 0.052]], 0.0085, 0.001, 'root', model, { sides: 4, base: 1 });
        }
        // ---- the knot the claws grow from; each turns on its base (`claws`)
        px.prism([[0, 0.262, 0, 0.024, 0.024], [0, 0.286, 0, 0.037, 0.037], [0, 0.312, 0, 0.037, 0.037], [0, 0.326, 0, 0.024, 0.024]], 'root', model, { cut: 0.5, ends: true });
        const claws = [];
        for (let i = 0; i < 5; i++) {
            const turn = b.group(model, [0, 0.305, 0], [0, i / 5 * Math.PI * 2 + 0.3, 0]);
            const c = b.part(b.group(turn, [0.017, 0, 0]));
            const h = i % 2 ? 0.135 : 0.165;
            px.bar([[0, 0, 0], [0.036, h * 0.3, 0], [0.042, h * 0.68, 0], [0.012, h, 0]], 0.015, 0.005, 'root', c, { sides: 4, ends: [false, true], ghost: true, base: 1 });
            claws.push(c);
        }
        // ---- the crystal and two splinters keeping it company
        const crystal = b.part(b.group(model, [0, 0.39, 0]));
        const shard = (r, h, p, rot) => {
            const g = b.group(crystal, p, rot);
            px.prism([[0, -h, 0, 0.0005, 0.0005], [0, -h * 0.35, 0, r, r], [0, h * 0.3, 0, r, r], [0, h, 0, 0.0005, 0.0005]], 'crystal', g, { cut: 0.5, axis: up, mat: m.crystal, ghost: true, bare: true, draw: c => c.side % 2 ? 0 : 1 });
        };
        shard(0.0265, 0.056);
        shard(0.009, 0.021, [0.034, 0.024, 0.012], [0.3, 0, -0.5]);
        shard(0.0075, 0.018, [-0.032, -0.018, -0.014], [-0.2, 0, 0.5]);
        b.grip('lower', model, [0, 0.03, 0], { fingers: [0.2, 0.42, -0.88], back: [-1, 0, -0.2], around: 0.02, curl: 0.95 });
        b.grip('upper', model, [0, 0.18, 0], { fingers: [-0.2, 0.42, -0.88], back: [1, 0, -0.2], around: 0.02, curl: 0.95 });
        px.finish(model);
        return { model, claws, crystal, muzzle: crystal, m };
    },

    altCast(w) {
        w.data.buffer = 0;
        if (!Magic.can(this.cost.ring)) {
            Magic.refuse();
            return;
        }
        w.fire({ mode: 'ring', cooldown: this.ring.recover });
    },

    launch(w, shot) {
        if (shot.mode === 'ring') {
            if (!w.remote) {
                Magic.castRing(Players.local, shot.origin, shot.aim, this.ring);
            }
            return;
        }
        // Along the floor, so that is what the host hears about too.
        Magic.flatDir(shot.aim, w.remote ? 0 : Player.yaw, shot.aim);
        Magic.wave(w, shot, this.wave);
        if (!w.remote) {
            Enemies.shake(0.24);
        }
    },

    // Host: the thorns take hold.
    landed(shot, e) {
        if (shot.mode === 'wave') {
            Magic.root(e);
        }
    },

    // Co-op, host. A wave leaves in one message; what it runs into comes in others, each enemy once.
    check(shot, hits, by, N) {
        const now = performance.now() / 1000;
        const W = this.wave;
        if (shot.mode === 'ring') {
            if (!hits.length) {
                Magic.castRing(by, shot.origin, shot.aim, this.ring);
            }
            return [];
        }
        N.waves = N.waves.filter(v => now - v.t < W.length / W.speed + 1.5);
        if (!hits.length) {
            const dir = Magic.flatDir(shot.aim, by.yaw);
            N.waves.push(Object.assign(Magic.fan(shot.origin.clone(), dir, W), { t: now, hit: new Set() }));
            return hits;
        }
        const v = N.waves.find(v => v.o.distanceTo(shot.origin) < 0.3 && v.dir.dot(shot.aim) > 0.998);
        if (!v) {
            return null;
        }
        shot.origin.copy(v.o);
        const reached = Math.min(v.far, (now - v.t + 0.4) * W.speed);
        return hits.filter(h => {
            const e = Enemies.get(h[0]);
            if (!e || e.dead || v.hit.has(e.id) || !Magic.inWave(v, e, 0, reached, 1)) {
                return false;
            }
            v.hit.add(e.id);
            return true;
        });
    },

    // 0..1: how hard the roots clench and the crystal burns.
    power(w) {
        return w.fireT < 1.2 ? WeaponKit.e('outCubic', w.fireT, 0, 0.12) * (1 - WeaponKit.e('inOutSine', w.fireT, 0.35, 0.95)) : 0;
    },

    pose(w) {
        const P = w.parts;
        const k = this.power(w);
        Magic.lay(w, Magic.poseAt(w, this.rest, this.moves[w.lastMode], w.fireT, w.data.pose));
        P.claws.forEach((c, i) => {
            c.rotation.z += 0.3 * k - 0.1 + 0.025 * Math.sin(w.time * 1.3 + i * 1.7);
        });
        P.crystal.position.y += 0.006 * Math.sin(w.time * 1.9) + 0.008 * k;
        P.crystal.rotation.y += w.time * 0.7;
        P.crystal.scale.multiplyScalar(1 + 0.14 * k);
        P.m.crystal.emissiveIntensity = 0.4 + 0.1 * Math.sin(w.time * 2.3) + 0.8 * k;
    },

    handPose(w, H) {
        const s = 0.25 * WeaponKit.hump(w.fireT, 0, 0.4);
        H.left.squeeze(s);
        H.right.squeeze(s);
    },

    effects(w, dt) {
        const K = WeaponKit;
        const n = w.fx.rate('glow', 4 + 70 * this.power(w), dt);
        for (let i = 0; i < n; i++) {
            const p = w.localPos(w.parts.crystal, K.sphereDir().multiplyScalar(0.05).toArray());
            w.fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.05), life: K.rand(0.25, 0.6), size: 0.004, sizeEnd: 0.001, color: i % 3 ? this.color : 0xffffff, additive: true, opacity: 0.7, drag: 2, gravity: -0.1 });
        }
    },

    mine() {
        return Magic.ringOf(Players.local.id);
    },

    meter() {
        const r = this.mine();
        return r ? r.left / this.ring.time : 0;
    },

    status() {
        const r = this.mine();
        return r ? 'Curse ring ' + Math.ceil(r.left) + 's' : 'Curse ring ' + this.cost.ring + ' mana';
    }
}));
