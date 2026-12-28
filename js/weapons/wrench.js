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
    color: 0xc99a74,
    trailLen: 0.3,

    // A big adjustable wrench: worn iron jaws, chipped orange paint, and a fat toothed wheel that sets them (what makes
    // it this wrench). The turrets are painted from the same pots (`MATS`).
    MATS: {
        iron: { ramp: [0x282b2c, 0x3d4141, 0x575b59, 0x757975, 0x969990], pat: 'steel' },
        paint: { ramp: [0x54362a, 0x774c39, 0x98664c, 0xb28468, 0xc7a48b], pat: 'steel' },
        tape: { ramp: [0x222325, 0x333437, 0x484a4d, 0x616366, 0x7d7f81], pat: 'wrap' }
    },
    build(b) {
        const px = new PixelSkin(b, { texel: 0.0045, mats: this.MATS });
        const model = b.part(b.group());
        // ---- shaft with a sunk panel down both flat sides, tape on the handle, a ring to hang it by
        px.prism([[0, -0.11, 0, 0.0155, 0.0105], [0, 0.225, 0, 0.0165, 0.0115]], 'paint', model, { draw: c => c.side % 2 && c.a > 1 && c.b > 1 && c.x > 38 && c.x < 66 ? { step: c.a === 2 ? 0 : 1 } : 0 });
        px.prism([[0, -0.105, 0, 0.0195, 0.0145], [0, 0.05, 0, 0.0195, 0.0145]], 'tape', model, { cut: 0.35, ends: true });
        for (const [x, y, w, h] of [[-0.017, -0.132, 0.011, 0.034], [0.017, -0.132, 0.011, 0.034], [0, -0.152, 0.045, 0.011], [0, -0.114, 0.045, 0.011]]) {
            px.box(w, h, 0.017, 'iron', model, [x, y, 0]);
        }
        // ---- head: a solid block, the fixed jaw on one side, the one that slides on the other
        px.prism([[0, 0.215, 0, 0.019, 0.0145], [-0.003, 0.24, 0, 0.04, 0.016], [-0.003, 0.287, 0, 0.042, 0.016]], 'iron', model, { ends: true });
        const teeth = left => c => c.side === (left ? 0 : 2) && c.x > 4 ? (c.x % 3 === 0 ? { step: 0 } : 1) : 0;
        px.prism([[-0.031, 0.28, 0, 0.0145, 0.0155], [-0.031, 0.35, 0, 0.0145, 0.0155], [-0.027, 0.385, 0, 0.0085, 0.0125]], 'iron', model, { axis: [0, 1, 0], ends: true, base: 1, draw: teeth(true) });
        px.prism([[0.0265, 0.28, 0, 0.0135, 0.0155], [0.0265, 0.335, 0, 0.0135, 0.0155], [0.0235, 0.362, 0, 0.0085, 0.0125]], 'iron', model, { axis: [0, 1, 0], ends: true, base: 1, draw: teeth(false) });
        // ---- the wheel, and a band of paint round the neck
        px.prism([[0.004, 0.262, 0.0235, 0.025, 0.025], [0.004, 0.262, -0.0235, 0.025, 0.025]], 'paint', model, { cut: 0.58, ends: true, base: 1, draw: c => c.side !== 'end' ? (c.y % 2 ? -2 : 0) : Math.hypot(c.x - (c.W - 1) / 2, c.y - (c.H - 1) / 2) < 2 ? { mat: 'iron', step: 0 } : 0 });
        const tip = b.group(model, [0, 0.36, 0]);
        b.grip('grip', model, [0, -0.02, 0], { fingers: [0, 0, -1], back: [1, 0, 0], around: 0.018, curl: 0.95 });
        px.finish(model);
        return { model, tip, muzzle: tip, m: { skin: px.skin() } };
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
