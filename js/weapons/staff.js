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
    color: 0xb58cff,
    hands: { left: 'lower', right: 'upper' },
    rest: [0, 0, -0.05, 0, 0, 0],
    moves: {
        // Back over the right shoulder, down and across to the left, and up again with the roots.
        wave: [[0.11, [0.22, -0.2, -0.4, 0.05, 0.05, 0.05], 'outCubic'], [0.22, [-0.75, 0.25, 0.4, -0.07, -0.12, -0.12], 'inCubic'], [0.44, [0.12, 0.12, 0.16, -0.03, 0.1, -0.04], 'outCubic'], [0.9, null]],
        ring: [[0.16, [-0.55, 0.12, 0.1, -0.05, 0.07, -0.12], 'outCubic'], [0.36, [-0.6, 0.12, 0.12, -0.05, 0.08, -0.14]], [0.75, null]]
    },

    // Two old roots grown round each other, mossy and thorned, clutching a floating crystal.
    // Pictures: media/weapons/skin/staff.png.
    build(b) {
        const low = b.lod === 'potato';
        const skin = b.skin();
        const m = { skin, crystal: b.skin('crystal', 0x9a5cff) };
        const model = b.part(b.group());
        const up = new THREE.Vector3(0, 1, 0);
        // ---- shaft
        for (const [off, r0, r1, from] of [[0, 0.0125, 0.0155, 0], [Math.PI, 0.011, 0.014, 0.45]]) {
            const pts = [];
            for (let i = 0; i <= 12; i++) {
                const y = -0.5 + 0.82 * i / 12;
                const a = off + i * 0.85;
                const r = 0.0085 + (i < 2 ? 0.004 : 0);
                pts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
            }
            b.root(pts, r0, r1, model, { band: 'root', from, seg: 22, radial: 6, dense: 3.5 });
        }
        for (const [y0, y1] of [[-0.012, 0.072], [0.14, 0.222]]) {
            b.loft([[0, y0, 0, 0.021, 0.021], [0, y0 + 0.006, 0, 0.0265, 0.0265], [0, (y0 + y1) / 2, 0, 0.0248, 0.0248], [0, y1 - 0.006, 0, 0.0265, 0.0265], [0, y1, 0, 0.021, 0.021]],
                'grass', model, { rows: 6, radial: 10, u: 0.6 });
        }
        b.loft([[0.002, -0.3, 0, 0.014, 0.014], [0.004, -0.27, 0.002, 0.026, 0.025], [0.003, -0.2, 0, 0.0245, 0.026], [0, -0.165, 0, 0.014, 0.014]], 'moss', model, { rows: 6, radial: 9 });
        const thorn = new THREE.ConeGeometry(0.0062, 0.028, b.n(6, 4));
        const spike = (parent, p, dir) => {
            const t = b.paint(b.mesh(thorn, skin, parent, p), 'thorn', { u: [0, 0.2] });
            t.quaternion.setFromUnitVectors(up, new THREE.Vector3(...dir).normalize());
        };
        for (const [y, a] of [[-0.36, 0.6], [-0.1, 3.4], [0.105, 1.2], [0.25, 4.6], [0.262, 2.2], [0.285, 0.2]]) {
            spike(model, [Math.cos(a) * 0.027, y, Math.sin(a) * 0.027], [Math.cos(a), 0.35, Math.sin(a)]);
        }
        // ---- the knot the claws grow from: moss, a beard of roots
        b.loft([[0, 0.262, 0, 0.0205, 0.0205], [0, 0.285, 0, 0.031, 0.031], [0, 0.308, 0, 0.033, 0.033], [0, 0.326, 0, 0.016, 0.016]], 'moss', model, { rows: 5, radial: 11, u: 0.6 });
        b.bit('beard', 0.17, model, [0, 0.29, 0], null, { bend: 0.0335, h: 0.055 });
        // Five roots reaching up round the crystal; each turns on its base (`claws`).
        const claws = [];
        for (let i = 0; i < 5; i++) {
            const turn = b.group(model, [0, 0.305, 0], [0, i / 5 * Math.PI * 2 + 0.3, 0]);
            const c = b.part(b.group(turn, [0.017, 0, 0]));
            const h = i % 2 ? 0.135 : 0.16;
            b.root([[0, 0, 0], [0.034, h * 0.3, 0.006], [0.042, h * 0.65, -0.004], [0.012, h, 0.004]], 0.0105, 0.0022, c, { band: 'root', from: i * 0.3, seg: 9, radial: 6 });
            spike(c, [0.047, h * 0.5, 0], [1, 0.45, 0]);
            claws.push(c);
        }
        if (!low) {
            b.bit('web', 0.075, claws[3], [0.018, 0.075, 0.02], [0.1, 1.15, 0.1], { mid: true });
        }
        // ---- the crystal: six sides, two points, and a pair of splinters keeping it company
        const crystal = b.part(b.group(model, [0, 0.39, 0]));
        const shard = (r, h, p, rot) => {
            const o = b.lathe([[0.0004, -h], [r * 0.86, -h * 0.42], [r, h * 0.3], [0.0004, h]], skin, crystal, p, rot, { seg: 6 / b.n(1000) * 1000 });
            const from = p ? 0.5 : 0;
            b.paint(o, 'crystal', { swap: true, u: [from, from + h * 6], fold: 1 });
            o.geometry = o.geometry.toNonIndexed();
            o.geometry.computeVertexNormals();
            o.material = m.crystal;
        };
        shard(0.0245, 0.05);
        shard(0.008, 0.019, [0.03, 0.022, 0.012], [0.3, 0, -0.5]);
        shard(0.0065, 0.016, [-0.028, -0.018, -0.014], [-0.2, 0, 0.5]);
        b.grip('lower', model, [0, 0.03, 0], { fingers: [0.2, 0.42, -0.88], back: [-1, 0, -0.2], around: 0.02, curl: 0.95 });
        b.grip('upper', model, [0, 0.18, 0], { fingers: [-0.2, 0.42, -0.88], back: [1, 0, -0.2], around: 0.02, curl: 0.95 });
        b.bake(model, low ? 0.5 : 0.8);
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
