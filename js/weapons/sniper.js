Weapons.register('sniper', {
    name: 'Amanita Longshot',
    // Curve detail at High, on top of DETAIL.scale (see WeaponBuilder).
    segScale: { high: 0.85, medium: 1.15, potato: 1.15 },
    altName: 'Scope',
    about: { kind: 'Sniper', main: 'One slow, heavy shot across the room', alt: 'look through the scope' },
    offset: [0.27, -0.18, -0.6],
    stats: {
        mag: 5, rate: 0.95, auto: true, damage: 95, pellets: 1, spread: 0.028, range: 300,
        reloadTime: 3.0, drawTime: 0.6,
        kick: { back: 0.15, up: 0.3, roll: 0.06 }
    },
    color: 0xc77dff,
    projectile: {
        speed: 130, color: 0xb45cff, core: 0xffffff, maxDist: 120,
        radius: 0.026, length: 0.45, tail: 5,
        impact: { sparks: 6, size: 0.018, ring: 0.35 }
    },
    scope: { fov: 16, sensitivity: 0.3 },
    inspect: { time: 3.4 },
    hands: { left: 'forend', right: 'grip' },

    // A shaggy ivory barrel ringed with runes, plum lacquer, a pewter scope and a fly agaric
    // that feeds it all. Pictures: media/weapons/skin/sniper.png.
    // A shaggy ivory barrel ringed with runes, plum lacquer, a pewter scope and a fly agaric
    // that feeds it all. Pictures: media/weapons/skin/sniper.png.
    build(b) {
        const GLOW = 0xc77dff;
        const low = b.lod === 'potato';
        const skin = b.skin();
        const m = {
            skin,
            spot: b.glow('spot', GLOW, 0.4, { color: 0xe6dccf, roughness: 0.7 }),
            lens: b.glow('lens', GLOW, 1.4),
            lensRear: b.glow('lensRear', 0x3a1850, 0.25, { color: 0x2a1238, roughness: 0.1 }),
            rune: b.skin('rune', GLOW),
            ring: b.glow('ring', GLOW, 1.2)
        };
        const model = b.group();
        const y0 = 0.008;
        const ahead = [-Math.PI / 2, 0, 0];

        // ---- barrel, its seven rune rings, and the torn cup it grew out of at the muzzle
        b.loft([[0, y0, -0.16, 0.0185, 0.0185], [0, y0, -0.4, 0.0155, 0.0155], [0, y0, -0.7, 0.0138, 0.0138], [0, y0, -0.93, 0.0125, 0.0125]],
            'stem', model, { rows: 9, radial: 11 });
        const coils = [];
        for (let i = 0; i < 7; i++) {
            const g = b.group(model, [0, y0, -0.22 - i * 0.095]);
            const r = 0.0235 - i * 0.0008;
            b.hoop(0.008, 0.016, r, 'rune', g, { radial: 11, u: 0.28, from: i * 0.2 }).material = m.rune;
            // Hidden inside the ring until the shot or a reload lights it up.
            const lit = b.part(b.ring(r * 0.9, 0.0032, m.ring, g, null, null, { ts: 14, rs: 4 }));
            coils.push({ g: b.part(g), lit });
        }
        b.paint(b.lathe([[0.013, 0], [0.018, 0.012], [0.02, 0.03], [0.026, 0.047], [0.0335, 0.056]], skin, model, [0, y0, -0.915], ahead, { seg: 14 }), 'gill', { u: [0, 0.5] });
        b.paint(b.lathe([[0.0335, 0.056], [0.021, 0.045], [0.012, 0.02]], skin, model, [0, y0, -0.915], ahead, { seg: 14 }), 'gill', { u: [0, 0.5], v: [1, 0], tint: 0xb9a0c8 });
        b.paint(b.disc(0.0145, skin, model, [0, y0, -0.94], [0, Math.PI, 0]), 'plum', { tint: 0x554050 });

        // ---- forend and receiver: plum lacquer; silk where the hand goes
        b.loft([[0, 0.003, -0.155, 0.026, 0.026, 2.5], [0, 0.003, -0.3, 0.0235, 0.0235, 2.4], [0, 0.005, -0.42, 0.0195, 0.019, 2.2], [0, 0.006, -0.455, 0.013, 0.013, 2]],
            'plum', model, { rows: 7, radial: 12 });
        b.loft([[0, 0.003, -0.232, 0.0245, 0.0245, 2.4], [0, 0.003, -0.24, 0.0262, 0.0262, 2.4], [0, 0.003, -0.302, 0.0255, 0.0255, 2.4], [0, 0.003, -0.31, 0.0235, 0.0235, 2.4]],
            'silk', model, { rows: 3, radial: 12, u: 0.3 });
        b.hoop(-0.405, 0.014, 0.0215, 'pewter', model, { y: 0.005 });
        b.loft([[0, 0, -0.18, 0.026, 0.026, 2.6], [0, 0, -0.155, 0.034, 0.036, 3], [0, 0, 0.09, 0.035, 0.037, 3], [0, 0, 0.14, 0.029, 0.03, 2.8]],
            'plum', model, { rows: 6, radial: 14, ends: true });
        for (const s of [-1, 1]) {
            b.paint(b.rbox(0.004, 0.032, 0.19, 0.004, skin, model, [s * 0.0345, 0, -0.03]), 'pewter', { planar: [2, 1, 0.3] });
        }

        // ---- the fly agaric: warts light up with the rounds left, a lace skirt round its stem
        const reactor = b.part(b.group(model, [0, 0.03, -0.03]));
        b.paint(b.mesh(new THREE.CylinderGeometry(0.017, 0.026, 0.044, b.n(10, 5), 1, true), skin, reactor, [0, 0.012, 0]), 'stem', { u: [0, 0.3] });
        b.bit('lace', 0.19, reactor, [0, 0.014, 0], null, { bend: 0.0303, h: 0.028 });
        const cap = b.part(b.toadcap(0.088, 0.052, reactor, [0, 0.03, 0], null, { seg: 22, flat: 0.7 }));
        cap.userData.capInfo = { r: 0.088, h: 0.052, flat: 0.7 };
        const spots = b.spots(cap, low ? 7 : 12, m.spot, 0.0125, 3).map(s => b.part(s));

        // ---- scope
        const sy = 0.122;
        const tube = b.lathe([[0.0225, -0.12], [0.026, -0.113], [0.026, -0.096], [0.0195, -0.08], [0.0195, 0.12], [0.027, 0.142], [0.0285, 0.15], [0.0285, 0.172], [0.0245, 0.175]],
            skin, model, [0, sy, 0], ahead, { seg: 14 });
        b.paint(tube, 'pewter', { u: [0, 0.3], fold: 4 });
        b.disc(0.0245, m.lens, model, [0, sy, -0.166], [0, Math.PI, 0]);
        b.disc(0.0215, m.lensRear, model, [0, sy, 0.0985]);
        b.paint(b.lathe([[0.0205, -0.099], [0.0225, -0.12]], skin, model, [0, sy, 0], ahead, { seg: 14 }), 'pewter', { u: [0.3, 0], tint: 0x6a6070 });
        b.paint(b.lathe([[0.0235, -0.114], [0.028, -0.121], [0.0305, -0.13]], skin, model, [0, sy, 0], ahead, { seg: 14 }), 'gill', { u: [0, 0.4], v: [1, 0] });
        b.hoop(-0.055, 0.02, 0.0215, 'silk', model, { y: sy, u: 0.16 });
        for (const z of [-0.1, 0.05]) {
            b.loft([[0, 0.03, z, 0.012, 0.011, 2.6], [0, sy - 0.028, z, 0.0075, 0.009, 2.4], [0, sy - 0.016, z, 0.014, 0.01, 2.6]], 'pewter', model, { rows: 2, radial: 6, u: 0.2 });
        }
        const turrets = [];
        for (const [pos, rot] of [[[0, sy + 0.021, -0.03], [0, 0, 0]], [[0.021, sy, -0.03], [0, 0, -Math.PI / 2]]]) {
            const g = b.group(model, pos, rot);
            b.paint(b.mesh(new THREE.CylinderGeometry(0.0095, 0.011, 0.013, b.n(9, 5)), skin, g, [0, 0.004, 0]), 'pewter', { u: [0, 0.15] });
            const dial = b.part(b.group(g, [0, 0.01, 0]));
            b.toadcap(0.0115, 0.007, dial, null, null, { seg: 9, gills: false, u: 0.4 });
            turrets.push(dial);
        }
        const cover = b.part(b.group(model, [0, sy + 0.029, -0.174]));
        b.toadcap(0.0305, 0.01, cover, [0, -0.029, -0.004], [-Math.PI / 2, 0, 0], { seg: 14, flat: 0.5, from: 0.4 });

        // ---- bolt
        const bolt = b.part(b.group(model, [0.036, 0.006, 0.08]));
        b.paint(b.mesh(new THREE.CylinderGeometry(0.0048, 0.0055, 0.045, b.n(7, 5)), skin, bolt, [0.022, 0, 0], [0, 0, Math.PI / 2]), 'pewter', { u: [0, 0.1] });
        b.toadcap(0.0145, 0.0125, bolt, [0.044, 0, 0], [0, 0, -Math.PI / 2], { seg: 12, u: 0.5 });

        // ---- grip, guard, trigger
        b.loft([[0, -0.015, 0.068, 0.0175, 0.0195, 2.4], [0, -0.07, 0.091, 0.0165, 0.018, 2.3], [0, -0.122, 0.112, 0.018, 0.0195, 2.3]],
            'silk', model, { rows: 5, radial: 10, u: 0.55 });
        b.toadcap(0.024, 0.013, model, [0, -0.121, 0.112], [Math.PI - 0.4, 0, 0], { seg: 12, u: 0.6, gills: false });
        b.paint(b.ring(0.022, 0.0032, skin, model, [0, -0.03, 0.03], [0, Math.PI / 2, 0], { arc: Math.PI, rs: 5, ts: 16 }).rotateX(Math.PI), 'pewter', { u: [0, 0.3] });
        b.paint(b.box(0.004, 0.02, 0.007, skin, model, [0, -0.038, 0.035], [0.3, 0, 0]), 'pewter', { u: [0, 0.1] });

        // ---- stock: lacquer, a silk cheek rest, a slice of cap at the shoulder
        b.loft([[0, 0, 0.125, 0.0275, 0.029, 2.8], [0, -0.006, 0.19, 0.024, 0.0265, 2.6], [0, -0.018, 0.28, 0.026, 0.033, 2.6], [0, -0.035, 0.372, 0.0285, 0.045, 2.8]],
            'plum', model, { rows: 8, radial: 14 });
        b.loft([[0, 0.012, 0.185, 0.02, 0.012, 2.4], [0, 0.018, 0.205, 0.0235, 0.018, 2.6], [0, 0.012, 0.295, 0.0245, 0.0185, 2.6], [0, 0.002, 0.318, 0.02, 0.012, 2.4]],
            'silk', model, { rows: 4, radial: 10, u: 0.5, ends: true });
        b.hoop(0.158, 0.014, 0.0285, 'pewter', model, { h: 0.031, square: 2.7, y: -0.002 });
        b.toadcap(0.052, 0.018, model, [0, -0.035, 0.375], [Math.PI / 2, 0, 0], { seg: 18, flat: 0.5, from: 0.2 });
        b.bit('ribbon', 0.045, model, [0.03, -0.012, 0.152], [0, Math.PI / 2 - 0.15, 0], { hang: true });

        const muzzle = b.group(model, [0, y0, -0.975]);
        const flash = b.flash(muzzle, null, GLOW, 0.1, 5);
        b.part(model);
        b.bake(model, low ? 0.6 : 1);

        const lens = b.group(model, [0, sy, -0.165]);

        b.grip('grip', model, [0, -0.08, 0.095], { fingers: [0.65, -0.27, -0.65], back: [0.75, 0.1, 0.6], around: 0.018, curl: 0.9 });
        b.grip('forend', model, [0, 0.004, -0.27], { fingers: [0.8, -0.6, 0], back: [-0.6, -0.8, 0], around: 0.024, curl: 0.85 });
        b.grip('bolt', bolt, [0.044, 0, 0], { fingers: [0, -0.3, -1], back: [1, 0.3, 0], around: 0.014, curl: 0.75 });
        b.grip('cap', model, [-0.115, 0.11, -0.03], { fingers: [0.3, 0.2, -1], back: [-0.6, 0.8, 0], curl: 0.1 });
        b.grip('capSide', model, [0.12, 0.065, 0.02], { fingers: [0, 0, -1], back: [1, 0.3, 0], curl: 0.2 });
        b.grip('cover', cover, [0, -0.1, -0.045], { fingers: [0, 1, 0.2], back: [0, 0, -1], curl: 0.35 });
        return { model, reactor, cap, spots, coils, bolt, turrets, cover, lens, muzzle, flashes: [flash], m };
    },

    init(w) {
        w.data.capPos = new THREE.Vector3();
        w.data.aim = 0;
    },

    altTick(w, dt, move) {
        const K = WeaponKit;
        const d = w.data;
        const bolting = w.fireT > 0.2 && w.fireT < 0.85;
        const want = w.altHeld && w.state === 'ready' && !bolting && !(move && move.sprinting);
        d.aim = K.clamp(d.aim + (want ? dt / 0.24 : -dt / 0.16));
        const a = K.ease.inOutSine(d.aim);
        w.zoom = K.seg(d.aim, 0.7, 1);
        w.steady = a;
        w.spreadScale = 1 - a;
    },
    cancel(w) {
        w.data.aim = 0;
        w.zoom = 0;
        w.steady = 0;
        w.spreadScale = 1;
    },

    charge(w) {
        const r = w.reloadT;
        if (r < 0) {
            return w.ammo / w.stats.mag;
        }
        return WeaponKit.lerp(w.reloadFrom / w.stats.mag, 1, WeaponKit.e('inOutSine', r, 0.4, 2.25));
    },

    boltCycle(P, t, t0) {
        const K = WeaponKit;
        const up = K.e('outCubic', t, t0, t0 + 0.1) * (1 - K.e('inOutCubic', t, t0 + 0.38, t0 + 0.5));
        const slide = K.e('outCubic', t, t0 + 0.1, t0 + 0.22) - K.e('inOutCubic', t, t0 + 0.26, t0 + 0.38);
        P.bolt.rotation.z += up * 1.25;
        P.bolt.position.z += slide * 0.065;
        P.model.rotation.z += up * 0.07;
        P.model.position.y -= up * 0.008;
    },

    pose(w, dt) {
        const P = w.parts;
        const K = WeaponKit;
        const f = w.fireT;
        const r = w.reloadT;
        const charge = this.charge(w);
        const t = w.time;

        P.m.spot.emissiveIntensity = 0.05 + charge * 0.75 + Math.sin(t * 2.2) * 0.1 * charge + (r >= 0 ? WeaponKit.hump(r, 2.2, 2.6) * 1.2 : 0);
        P.m.lens.emissiveIntensity = 0.8 + charge * 0.8;
        P.coils.forEach((c, i) => {
            let e = 0.12 + charge * 0.25;
            e += Math.exp(-Math.max(0, f - i * 0.012) * 18) * (f >= i * 0.012 ? 3 : 0);
            if (r >= 0) {
                const on = K.e('outCubic', r, 1.35 + (6 - i) * 0.11, 1.5 + (6 - i) * 0.11);
                e += on * 1.6 * (1 - K.seg(r, 2.4, 2.9) * 0.6);
                c.g.scale.multiplyScalar(1 + K.hump(r, 1.35 + (6 - i) * 0.11, 1.6 + (6 - i) * 0.11) * 0.35);
            }
            // How bright: how far the light swells out of the ring.
            const swell = Math.min(0.55, Math.max(0, e - 0.4) * 0.22);
            c.lit.visible = swell > 0.08;
            c.lit.scale.multiplyScalar(0.92 + swell);
        });
        P.m.rune.emissiveIntensity = 0.25 + charge * 0.45 + 1.2 * Math.max(0, 1 - f / 0.35) + (r >= 0 ? K.seg(r, 1.35, 2.1) : 0);

        const aim = K.ease.inOutSine(w.data.aim);
        if (aim > 0) {
            P.model.position.x -= 0.27 * aim;
            P.model.position.y += 0.058 * aim;
            P.model.position.z += 0.37 * aim;
            P.model.rotation.z += K.hump(w.data.aim, 0, 1) * 0.08;
        }
        const it = w.inspectT;
        const coverOpen = Math.max(K.ease.outBack(K.seg(w.data.aim, 0, 0.35)), it >= 0 ? K.hump(it, 1.4, 2.4) : 0);
        P.cover.rotation.x += coverOpen * 1.75;
        P.turrets.forEach((d, i) => {
            d.rotation.y += aim * (i ? -0.6 : 0.9) + (it >= 0 ? K.e('inOutCubic', it, 2.0 + i * 0.2, 2.5 + i * 0.2) * Math.PI : 0);
        });

        if (it >= 0) {
            const env = K.e('inOutCubic', it, 0, 0.55) * (1 - K.e('inOutCubic', it, 2.85, 3.4));
            P.model.rotation.y -= env * 0.95;
            P.model.rotation.x -= env * 0.12;
            P.model.rotation.z -= env * 0.38;
            P.model.position.x -= env * 0.16;
            P.model.position.y += env * 0.05;
            P.model.position.z -= env * 0.1;
            P.reactor.rotation.y += K.e('inOutCubic', it, 0.5, 1.6) * Math.PI * 2;
            P.spots.forEach((sp, i) => {
                const t0 = 0.6 + (i / P.spots.length) * 0.9;
                sp.scale.multiplyScalar(1 + K.hump(it, t0, t0 + 0.25) * 0.7);
            });
            P.m.spot.emissiveIntensity += K.hump(it, 0.6, 1.8) * 0.8;
            P.m.lens.emissiveIntensity += K.hump(it, 1.75, 2.0) * 3;
            this.boltCycle(P, Math.min(it, 2.9), 2.4);
        }

        const sq = K.hump(f, 0, 0.16) * 0.16;
        P.cap.scale.y *= 1 - sq;
        P.cap.scale.x *= 1 + sq * 0.4;
        P.cap.scale.z *= 1 + sq * 0.4;
        if (f < 1) {
            this.boltCycle(P, f, 0.22);
        }

        if (r < 0) {
            return;
        }
        const raise = K.e('outCubic', r, 0, 0.45) * (1 - K.e('inOutCubic', r, 2.45, 2.92));
        P.model.rotation.x -= raise * 0.22;
        P.model.rotation.z += raise * 0.3;
        P.model.rotation.y += raise * 0.25;
        P.model.position.x -= raise * 0.09;
        P.model.position.y += raise * 0.035;
        P.model.position.z += raise * 0.06;

        const absorbing = K.seg(r, 0.3, 0.6) * (1 - K.seg(r, 2.15, 2.3));
        const beat = Math.pow(Math.max(0, Math.sin(r * 8.5)), 6) * 0.07 * absorbing;
        const pop = K.hump(r, 2.26, 2.46) * 0.16;
        P.cap.scale.multiplyScalar(1 + beat + pop);
        P.reactor.rotation.y += K.e('inOutCubic', r, 0.3, 2.3) * Math.PI * 2;
        P.spots.forEach((s, i) => {
            const lit = K.seg(charge * P.spots.length, i, i + 1);
            s.scale.multiplyScalar(1 + K.hump(r, 0.4 + i * 0.08, 0.6 + i * 0.08) * 0.6 * (lit > 0 ? 1 : 0));
        });

        this.boltCycle(P, r, 2.48);
    },

    handPose(w, H) {
        const K = WeaponKit;
        if (w.fireT < 1.2) {
            H.right.track(w.fireT, [[0.08, 0.22, 'bolt'], [0.74, 0.92, 'grip']]);
        }
        const it = w.inspectT;
        if (it >= 0) {
            H.left.track(it, [[0.25, 0.42, 'capSide'], [0.72, 0.92, 'forend'], [1.2, 1.4, 'cover'], [1.7, 1.95, 'forend']]);
            H.left.nudge(0, 0, -0.07 * K.e('inOutCubic', it, 0.44, 0.62));
            H.right.track(it, [[2.24, 2.4, 'bolt'], [2.92, 3.12, 'grip']]);
        }
        const r = w.reloadT;
        if (r < 0) {
            return;
        }
        const absorbing = K.seg(r, 0.5, 0.7) * (1 - K.seg(r, 2.15, 2.3));
        H.left.track(r, [[0.2, 0.5, 'cap'], [2.36, 2.6, 'forend']]);
        H.left.nudge(Math.sin(r * 19) * 0.002 * absorbing, Math.sin(r * 8.5) * 0.004 * absorbing, 0);
        H.left.squeeze(-0.15 * absorbing + K.hump(r, 2.2, 2.45) * 0.9);
        H.right.track(r, [[2.32, 2.48, 'bolt'], [2.86, 3.0, 'grip']]);
    },

    effects(w, dt) {
        const P = w.parts;
        const fx = w.fx;
        const K = WeaponKit;
        const glow = this.color;
        if (w.inspectT >= 0 && w.atAct(1.82)) {
            const p = w.localPos(P.lens);
            for (let i = 0; i < 8; i++) {
                fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.2), life: 0.35, size: 0.004, sizeEnd: 0, color: i % 2 ? 0xffffff : glow, drag: 3, stretch: 0.03 });
            }
        }

        if (w.atFire(0) && w.zoom < 0.5) {
            const o = w.worldPos(P.muzzle);
            const d = w.worldDir(P.muzzle);
            for (const [s0, s1, life, sp] of [[0.03, 0.22, 0.25, 2], [0.02, 0.13, 0.18, 4]]) {
                fx.emit({ world: true, shape: 'ring', pos: o, dir: d, vel: d.clone().multiplyScalar(sp), life, size: s0, sizeEnd: s1, color: glow, opacity: 0.9 });
            }
            for (let i = 0; i < 16; i++) {
                fx.emit({ world: true, pos: o, vel: K.cone(d, 0.18).multiplyScalar(K.rand(3, 8)), life: K.rand(0.25, 0.5), size: 0.007, sizeEnd: 0.001, color: i % 3 ? glow : 0xffffff, drag: 3, stretch: 0.012 });
            }
            for (let i = 0; i < 6; i++) {
                fx.emit({ world: true, pos: o, vel: K.cone(d, 0.7).multiplyScalar(K.rand(0.4, 1.2)), life: K.rand(0.8, 1.3), size: 0.02, sizeEnd: 0.1, color: 0xd9c9e6, additive: false, opacity: 0.35, drag: 3, gravity: -0.2 });
            }
            const c = w.localPos(P.cap, [0, 0.03, 0]);
            for (let i = 0; i < 10; i++) {
                fx.emit({ pos: c, vel: K.sphereDir().multiplyScalar(0.25).add(new THREE.Vector3(0, 0.2, 0)), life: 0.5, size: 0.004, color: glow, drag: 2 });
            }
        }
        if (w.atFire(0.38)) {
            const p = w.localPos(P.bolt, [0, 0.02, -0.03]);
            fx.emit({ pos: p, vel: new THREE.Vector3(1.0, 1.3, 0.3), life: 0.9, size: 0.012, sizeEnd: 0.01, color: 0x6a4a7a, additive: false, gravity: 6, drag: 0.3 });
            fx.emit({ pos: p, vel: new THREE.Vector3(0.5, 0.6, 0.1), life: 0.5, size: 0.005, sizeEnd: 0, color: glow, drag: 1 });
        }

        const r = w.reloadT;
        if (r < 0) {
            return;
        }
        const cp = w.localPos(P.cap, [0, 0.025, 0], w.data.capPos);
        if (r > 0.35 && r < 2.15) {
            const n = fx.rate('motes', 85, dt);
            for (let i = 0; i < n; i++) {
                const dir = K.sphereDir();
                dir.y = Math.abs(dir.y) * 0.6 + 0.1;
                dir.normalize();
                const pos = cp.clone().addScaledVector(dir, K.rand(0.14, 0.3));
                const tangent = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(K.rand(0.2, 0.5));
                fx.emit({
                    pos, vel: tangent, attract: cp, pull: 3.2, swirl: 3,
                    life: 1.4, size: K.rand(0.004, 0.008), sizeEnd: 0.002, color: Math.random() < 0.75 ? glow : 0xffd6f6, drag: 1.4, fadeIn: 0.2
                });
            }
        }
        if (w.atAct(2.28)) {
            for (let i = 0; i < 28; i++) {
                const a = (i / 28) * Math.PI * 2;
                fx.emit({ pos: cp, vel: new THREE.Vector3(Math.cos(a) * 0.9, K.rand(-0.1, 0.35), Math.sin(a) * 0.9), life: 0.45, size: 0.005, sizeEnd: 0.001, color: i % 2 ? glow : 0xffffff, drag: 3.5 });
            }
            fx.emit({ pos: cp, shape: 'ring', dir: new THREE.Vector3(0, 1, 0), life: 0.3, size: 0.06, sizeEnd: 0.2, color: glow, opacity: 0.8 });
        }
    }
});
