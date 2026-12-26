// Wrench. LMB is a one-handed swing (see MeleeKit) that marks the enemy it hits: your
// turrets aim at it first and hit it harder. Tapping RMB places the chosen turret where you are looking,
// holding it opens a wheel to choose another kind (js/turrets.js, numbers in CONFIG.turret).
Weapons.register('wrench', MeleeKit.def({
    name: 'Wrench',
    altName: 'Turret',
    about: { kind: 'Melee', main: 'Marks an enemy for your turrets', alt: 'build a turret, hold to pick which' },
    offset: [0.28, -0.2, -0.45],
    stats: {
        mag: 0, rate: 1.5, auto: true, damage: 38, pellets: 1, spread: 0, range: 2.6,
        hitDelay: 0.16, drawTime: 0.45,
        kick: { back: 0, up: 0.004, roll: 0.01 }
    },
    color: 0xffc04d,
    trailLen: 0.3,

    // A pipe wrench rebuilt from scrap: flaking yellow paint, hazard tape, a pressure dial and live wires.
    // Pictures: media/weapons/skin/wrench.png.
    build(b) {
        const low = b.lod === 'potato';
        const skin = b.skin();
        const model = b.part(b.group());
        // ---- shaft and the fixed upper jaw, one bent bar
        b.loft([[0, -0.118, 0, 0.0165, 0.011, 3], [0, -0.06, 0, 0.0145, 0.0095, 3], [0, 0.1, 0, 0.0135, 0.0095, 3], [0, 0.2, 0, 0.0155, 0.011, 3], [-0.004, 0.262, 0, 0.026, 0.0135, 3.2], [-0.012, 0.295, 0, 0.0225, 0.0135, 3.2]],
            'rust', model, { rows: 9, radial: 10, u: 1.1 });
        b.loft([[-0.016, 0.285, 0, 0.02, 0.0145, 3], [-0.027, 0.318, 0, 0.0155, 0.014, 3], [-0.031, 0.342, 0, 0.0125, 0.0135, 3], [-0.022, 0.366, 0, 0.0135, 0.0125, 2.6], [-0.012, 0.378, 0, 0.007, 0.009, 2.4]],
            'steel', model, { rows: 6, radial: 10, u: 0.6, ends: true });
        // The jaw that slides, and the screw that moves it.
        b.loft([[0.018, 0.262, 0, 0.011, 0.012, 3], [0.032, 0.284, 0, 0.0145, 0.0135, 3], [0.036, 0.32, 0, 0.0125, 0.0135, 3], [0.029, 0.35, 0, 0.0105, 0.0125, 2.6], [0.021, 0.358, 0, 0.006, 0.009, 2.4]],
            'steel', model, { rows: 6, radial: 10, u: 0.6, from: 0.4, ends: true });
        for (let i = 0; i < (low ? 0 : 4); i++) {
            for (const [x, s] of [[-0.018, 1], [0.024, -1]]) {
                b.paint(b.mesh(new THREE.ConeGeometry(0.0055, 0.009, 4), skin, model, [x, 0.309 + i * 0.0105, 0], [0, 0, -s * Math.PI / 2], [1, 1, 2]), 'steel', { u: [0, 0.1], tint: 0xb8b0a8 });
            }
        }
        b.paint(b.mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.03, b.n(14, 7)), skin, model, [0.004, 0.279, 0], [Math.PI / 2, 0, 0]), 'thread', { u: [0, 0.4], tint: 0xd8d0c4 });

        // ---- handle: tape, with a hole through the end
        b.loft([[0, -0.104, 0, 0.0165, 0.012, 2.8], [0, -0.099, 0, 0.019, 0.0145, 2.8], [0, -0.03, 0, 0.0175, 0.0135, 2.8], [0, 0.044, 0, 0.0185, 0.014, 2.8], [0, 0.05, 0, 0.0155, 0.011, 2.8]],
            'tape', model, { rows: 6, radial: 10, u: 0.75 });
        b.paint(b.ring(0.0135, 0.0065, skin, model, [0, -0.13, 0], null, { ts: 14, rs: 6 }), 'rust', { u: [0, 0.5] });

        // ---- a patch bolted over a crack, the dial, and wires feeding it
        b.loft([[0, 0.093, 0, 0.0155, 0.0115, 3.4], [0, 0.097, 0, 0.0175, 0.0135, 3.4], [0, 0.133, 0, 0.0175, 0.0135, 3.4], [0, 0.137, 0, 0.0155, 0.0115, 3.4]],
            'plate', model, { rows: 3, radial: 12, u: 0.3 });
        b.paint(b.mesh(new THREE.CylinderGeometry(0.0205, 0.022, 0.013, b.n(14, 7)), skin, model, [0, 0.19, 0.0145], [Math.PI / 2, 0, 0]), 'steel', { u: [0, 0.5] });
        b.bit('dial', 0.038, model, [0, 0.19, 0.0218], null, { mid: true });
        b.root([[0.012, 0.176, 0.016], [0.027, 0.15, 0.012], [0.024, 0.115, 0.017], [0.019, 0.075, 0.012], [0.012, 0.045, 0.01]], 0.0034, 0.0034, model, { band: 'wires', seg: 12, radial: 5 });
        b.root([[-0.012, 0.204, 0.014], [-0.034, 0.222, 0.012], [-0.034, 0.255, 0.012], [-0.026, 0.275, 0.013]], 0.0034, 0.003, model, { band: 'wires', from: 0.3, seg: 9, radial: 5 });
        b.bit('loose', 0.05, model, [0.004, 0.262, 0.0142], [0, 0.1, 0], { hang: true });
        b.bit('warn', 0.03, model, [0, 0.19, -0.0118], [0, Math.PI, 0], { mid: true });
        if (!low) {
            b.bit('gun', 0.03, model, [-0.002, 0.245, -0.0138], [0, Math.PI, 0.2], { mid: true });
        }
        const tip = b.group(model, [0, 0.36, 0]);
        b.grip('grip', model, [0, -0.02, 0], { fingers: [0, 0, -1], back: [1, 0, 0], around: 0.018, curl: 0.95 });
        b.bake(model, low ? 0.6 : 1);
        return { model, tip, muzzle: tip, m: { skin } };
    },

    initExtra(w) {
        w.data.placeT = -9;
        w.data.holdT = -1;      // seconds RMB has been down, -1 when it is not
    },

    // RMB: a tap places a turret, holding it opens the wheel.
    altPress(w) {
        if (!w.remote && (w.state === 'ready' || w.state === 'draw')) {
            w.data.holdT = 0;
        }
    },

    altTick(w, dt) {
        const d = w.data;
        if (w.remote || d.holdT < 0) {
            return;
        }
        d.holdT += dt;
        if (d.holdT >= CONFIG.turret.wheel.hold) {
            Turrets.openWheel();
        }
    },

    // Let go: before the wheel opened it was a tap, which places a turret.
    altRelease(w) {
        const d = w.data;
        if (w.remote || d.holdT < 0) {
            return;
        }
        d.holdT = -1;
        if (!Turrets.closeWheel(true) && Turrets.place()) {
            d.placeT = w.time;
        }
    },

    cancel(w) {
        w.data.holdT = -1;
        if (!w.remote) {
            Turrets.closeWheel(false);
        }
    },

    // Host: every enemy a swing hits, a guest's swings included.
    struck(shot, e) {
        Turrets.mark(shot.by, e);
    },

    // Quick downward thrust when a turret is placed.
    poseExtra(w) {
        const t = w.time - w.data.placeT;
        if (t < 0 || t > 0.45) {
            return;
        }
        const k = WeaponKit.hump(t, 0, 0.45);
        const m = w.parts.model;
        m.rotation.x -= k * 0.9;
        m.position.y -= k * 0.07;
        m.position.z -= k * 0.08;
    },

    meter(w) {
        const c = Turrets.cooldown();
        return c.left > 0 ? 1 - c.left / c.of : 0;
    },

    status() {
        const c = Turrets.cooldown();
        return CONFIG.turret.kinds[Turrets.kind].name + (c.left > 1 ? ' ' + Math.ceil(c.left) + 's' : '') + '  ·  ' + Turrets.mine() + ' / ' + CONFIG.turret.max;
    }
}));
