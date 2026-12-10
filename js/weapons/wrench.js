// Wrench: a rough placeholder. LMB is a one-handed swing (see MeleeKit). RMB places a turret
// where you are looking (see js/turrets.js, numbers in CONFIG.turret).
Weapons.register('wrench', MeleeKit.def({
    name: 'Wrench',
    altName: 'Turret',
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
    },

    // RMB: place a turret. Teammates' copies only play the thrust.
    altPress(w) {
        if (w.state !== 'ready' && w.state !== 'draw') {
            return;
        }
        if (w.remote || Turrets.place()) {
            w.data.placeT = w.time;
        }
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
        return Turrets.cooldownLeft() > 0 ? 1 - Turrets.cooldownLeft() / CONFIG.turret.placeCooldown : 0;
    },

    status() {
        return 'Turrets ' + Turrets.mine() + ' / ' + CONFIG.turret.max;
    }
}));
