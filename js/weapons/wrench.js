// Wrench (rough model). LMB is a one-handed swing (see MeleeKit) that marks the enemy it hits: your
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

    build(b) {
        const m = {
            steel: b.mat('steel', { color: 0x9aa3ab, roughness: 0.35, metalness: 0.6 }),
            dark: b.mat('dark', { color: 0x4a5058, roughness: 0.5, metalness: 0.5 }),
            grip: b.mat('grip', { color: 0xc0392b, roughness: 0.8 })
        };
        const model = b.part(b.group());
        b.box(0.03, 0.2, 0.022, m.grip, model, [0, -0.01, 0]);
        b.box(0.022, 0.2, 0.014, m.steel, model, [0, 0.18, 0]);
        // Open jaw: a block with two prongs.
        b.box(0.075, 0.04, 0.022, m.steel, model, [0.008, 0.3, 0]);
        b.box(0.022, 0.06, 0.022, m.steel, model, [-0.022, 0.345, 0]);
        b.box(0.022, 0.045, 0.022, m.steel, model, [0.034, 0.338, 0]);
        b.mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.026, b.n(10)), m.dark, model, [0.006, 0.282, 0], [Math.PI / 2, 0, 0]);
        const tip = b.group(model, [0, 0.36, 0]);
        b.grip('grip', model, [0, -0.02, 0], { fingers: [0, 0, -1], back: [1, 0, 0], around: 0.018, curl: 0.95 });
        return { model, tip, muzzle: tip, m };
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
