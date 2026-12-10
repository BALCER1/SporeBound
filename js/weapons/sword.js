// Sword: a rough placeholder. A plain one-handed slash that alternates forehand / backhand (see
// MeleeKit). It will get its own ability later.
Weapons.register('sword', MeleeKit.def({
    name: 'Sword',
    offset: [0.28, -0.21, -0.45],
    stats: {
        mag: 0, rate: 1.9, auto: true, damage: 48, pellets: 1, spread: 0, range: 3.0,
        hitDelay: 0.14, drawTime: 0.45,
        kick: { back: 0, up: 0.004, roll: 0.008 }
    },
    color: 0xcfe6ff,
    trailLen: 0.45,

    build(b) {
        const m = {
            steel: b.mat('steel', { color: 0xc9d0d8, roughness: 0.3, metalness: 0.6 }),
            edge: b.mat('edge', { color: 0xeef3f8, roughness: 0.2, metalness: 0.7 }),
            guard: b.mat('guard', { color: 0x8a6a3a, roughness: 0.5, metalness: 0.4 }),
            grip: b.mat('grip', { color: 0x3a2a1e, roughness: 0.9 })
        };
        const model = b.part(b.group());
        b.mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.16, b.n(10)), m.grip, model, [0, -0.01, 0]);
        b.sphere(0.026, m.guard, model, [0, -0.1, 0]);
        b.box(0.17, 0.024, 0.04, m.guard, model, [0, 0.08, 0]);
        b.box(0.05, 0.5, 0.008, m.steel, model, [0, 0.34, 0]);
        b.box(0.012, 0.48, 0.011, m.edge, model, [0, 0.34, 0]);
        const tipGeo = new THREE.CylinderGeometry(0, 0.025, 0.09, 4);
        tipGeo.rotateY(Math.PI / 4);
        tipGeo.scale(1, 1, 0.16);
        b.mesh(tipGeo, m.steel, model, [0, 0.635, 0]);
        const tip = b.group(model, [0, 0.66, 0]);
        b.grip('grip', model, [0, -0.01, 0], { fingers: [0, 0, -1], back: [1, 0, 0], around: 0.02, curl: 0.95 });
        return { model, tip, muzzle: tip, m };
    }
}));
