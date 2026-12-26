Weapons.register('rifle', {
    name: 'Morel Carbine',
    altName: 'Burst',
    about: { kind: 'Rifle', main: 'Fast automatic fire at any range', alt: 'a burst that hits harder' },
    // Curve detail at High, on top of DETAIL.scale (see WeaponBuilder).
    segScale: { high: 0.5, medium: 0.66, potato: 0.6 },
    offset: [0.27, -0.17, -0.58],
    stats: {
        mag: 24, rate: 8.5, auto: true, damage: 18, pellets: 1, spread: 0.014, range: 120,
        reloadTime: 2.6, drawTime: 0.45,
        kick: { back: 0.028, up: 0.04, roll: 0.02 }
    },
    color: 0xffc44a,
    projectile: {
        speed: 80, color: 0xffb020, core: 0xfff3c8, maxDist: 60,
        radius: 0.02, length: 0.22, tail: 2.2,
        impact: { sparks: 3, size: 0.012 }
    },
    burstProjectile: {
        speed: 95, color: 0xffc940, core: 0xffffff, maxDist: 70,
        radius: 0.022, length: 0.28, tail: 2.8,
        impact: { sparks: 4, size: 0.014 }
    },
    inspect: { time: 3.3 },
    hands: { left: 'handguard', right: 'grip' },

    // Painted (see WeaponSkin): bark, stem and brass from the shared surfaces picture, with cut-out moss, threads and
    // mushrooms growing on it. The grips and moving parts are where the poses below expect them.
    build(b) {
        const GOLD = 0xffc44a;
        const low = b.lod === 'potato';
        const high = b.lod === 'high';
        const m = {
            skin: b.skin(),
            glass: b.glass('glass', 0xfff4dd, 0.26),
            liquid: b.glow('liquid', GOLD, 1.1),
            gills: b.skin('gillGlow', GOLD),
            hatchGlow: b.glow('hatchGlow', GOLD, 0.6),
            pip: b.glow('pip', GOLD, 1.6)
        };
        // On low every light shares one material: fewer draw calls.
        if (low) {
            m.hatchGlow = m.pip = m.liquid;
        }
        const skin = m.skin;
        const model = b.group();
        const brass = (mesh, u = 0.4, tint) => b.paint(mesh, 'brass', { u: [0, u], tint });

        // ---- barrel: a knotted stem, bound with twine, opening into a chanterelle bell
        b.loft([
            [0, 0.012, -0.15, 0.021, 0.021], [0, 0.012, -0.3, 0.019, 0.019], [0, 0.013, -0.4, 0.0165, 0.0165],
            [0, 0.0115, -0.475, 0.0185, 0.018], [0, 0.0125, -0.53, 0.0155, 0.0155], [0, 0.012, -0.62, 0.0172, 0.0168], [0, 0.012, -0.705, 0.0145, 0.0145]
        ], 'stem', model, { rows: 22, radial: 14 });
        for (const [z, len, r] of [[-0.415, 0.034, 0.0195], [-0.56, 0.026, 0.0188], [-0.675, 0.016, 0.0182]]) {
            b.loft([[0, 0.012, z, r * 0.9, r * 0.9], [0, 0.012, z - len * 0.15, r, r], [0, 0.012, z - len * 0.85, r, r], [0, 0.012, z - len, r * 0.88, r * 0.88]],
                'twine', model, { rows: 6, radial: 14, u: len / 0.11, from: z });
        }
        const bell = geo => {
            const p = geo.attributes.position;
            for (let i = 0; i < p.count; i++) {
                const x = p.getX(i);
                const z = p.getZ(i);
                const out = Math.max(0, (Math.hypot(x, z) - 0.02) / 0.018);
                const a = Math.atan2(z, x);
                p.setXYZ(i, x * (1 + 0.07 * out * Math.sin(a * 5 + 1)), p.getY(i) + 0.0045 * out * Math.sin(a * 5), z * (1 + 0.07 * out * Math.sin(a * 5 + 1)));
            }
            geo.computeVertexNormals();
            b.weld(geo);
        };
        const mouth = [0, 0.012, -0.7];
        const ahead = [-Math.PI / 2, 0, 0];
        const outer = b.lathe([[0.0145, 0], [0.016, 0.014], [0.0185, 0.028], [0.0235, 0.041], [0.031, 0.051], [0.0385, 0.056]], skin, model, mouth, ahead, { seg: 26 });
        bell(outer.geometry);
        b.paint(outer, 'shelf', { u: [0, 0.8] });
        const inner = b.lathe([[0.0385, 0.0562], [0.03, 0.0535], [0.022, 0.045], [0.0155, 0.032], [0.0115, 0.016]], skin, model, mouth, ahead, { seg: 26 });
        bell(inner.geometry);
        b.paint(inner, 'gill', { u: [0, 0.75], v: [1, 0] }).material = m.gills;
        b.paint(b.disc(0.0125, skin, model, [0, 0.012, -0.717], [0, Math.PI, 0]), 'bark', { tint: 0x2a1c14 });
        b.part(b.toadcap(0.011, 0.009, model, [0, 0.0455, -0.645], null, { seg: 12, flat: 0.8 }));
        b.loft([[0, 0.027, -0.645, 0.0036, 0.0036], [0, 0.046, -0.645, 0.0026, 0.0026]], 'stem', model, { rows: 1, radial: 6, tint: 0xf0e0c0 });

        // ---- handguard: a split log, leather where the hand goes, shelf fungus growing out of both sides
        b.loft([[0, 0.008, -0.158, 0.0285, 0.0285, 2.6], [0, 0.008, -0.2, 0.0305, 0.03, 2.6], [0, 0.008, -0.33, 0.0275, 0.0275, 2.5], [0, 0.009, -0.385, 0.0235, 0.0235, 2.2]],
            'bark', model, { rows: 10, radial: 16, fold: 2, ends: true, endTint: 0x8a7868 });
        b.loft([[0, 0.007, -0.212, 0.031, 0.0305, 2.5], [0, 0.007, -0.22, 0.0322, 0.0315, 2.5], [0, 0.007, -0.29, 0.0308, 0.0302, 2.5], [0, 0.007, -0.298, 0.029, 0.029, 2.5]],
            'leather', model, { rows: 6, radial: 16, u: 0.75 });
        b.loft([[0, 0.009, -0.362, 0.0245, 0.0245], [0, 0.009, -0.366, 0.0265, 0.0265], [0, 0.009, -0.376, 0.0265, 0.0265], [0, 0.009, -0.381, 0.024, 0.024]],
            'brass', model, { rows: 4, radial: 16, u: 0.4 });
        const brackets = [];
        for (const side of [-1, 1]) {
            [[-0.196, 0.031, 0.036, 0.0245], [-0.262, 0.026, 0.03, 0.0255], [-0.322, 0.03, 0.026, 0.022]].forEach(([z, y, r, x], i) => {
                const g = b.group(model, [side * x, y, z], [0, side > 0 ? 0 : Math.PI, 0]);
                b.shelf(r, g, null, [0, 0, 0.12], { seed: 3 + i + (side > 0 ? 7 : 0) });
                if (!low) {
                    b.shelf(r * 0.62, g, [0.002, -r * 0.42, r * 0.35], [0, 0, 0.05], { seed: 23 + i, seg: 12, tint: 0xf2d8b8 });
                }
                brackets.push(b.part(g));
            });
        }

        // ---- receiver: a carved block with tarnished side plates and glowing gill slits
        b.loft([[0, 0, -0.168, 0.026, 0.028, 3], [0, -0.001, -0.15, 0.0305, 0.034, 3.6], [0, -0.003, 0, 0.0315, 0.035, 3.8], [0, -0.002, 0.11, 0.0305, 0.0325, 3.4], [0, 0, 0.145, 0.025, 0.027, 2.8]],
            'bark', model, { rows: 14, radial: 20, fold: 2, ends: true });
        for (const side of [-1, 1]) {
            const plate = b.rbox(0.005, 0.038, 0.222, 0.004, skin, model, [side * 0.0322, -0.002, -0.022]);
            b.paint(plate, 'brass', { planar: [2, 1, 0.3], tint: 0xe6d6c4 });
            if (!low) {
                for (const [y, z] of [[0.012, -0.124], [-0.016, -0.124], [0.012, 0.081], [-0.016, 0.081]]) {
                    brass(b.sphere(0.0032, skin, model, [side * 0.0345, y, z], [0.6, 1, 1], { ws: 8, hs: 5 }), 0.1, 0xffe2b0);
                }
            }
            for (let i = 0; i < 6; i++) {
                const slit = low ? b.mesh(new THREE.PlaneGeometry(0.0125, 0.025), skin, model, [side * 0.0358, -0.002, -0.104 + i * 0.024], [0, side * Math.PI / 2, 0]) :
                    b.box(0.004, 0.025, 0.0125, skin, model, [side * 0.0338, -0.002, -0.104 + i * 0.024], [side * 0.05, 0, 0]);
                b.paint(slit, 'gill', { u: [0.1 * i, 0.1 * i + 0.06] }).material = m.gills;
            }
        }

        // ---- the morel: magazine, held down by roots
        const L = 0.26;
        const steps = low ? 9 : 18;
        const fat = z => 0.052 * Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, (0.11 - z) / L))), 0.62);
        const pts = [];
        for (let i = 0; i <= steps; i++) {
            const y = (i / steps) * L;
            pts.push([Math.max(0.0008, fat(0.11 - y)), y]);
        }
        const morel = b.lathe(pts, skin, model, [0, 0.036, 0.11], ahead, { seg: 30 });
        const mp = morel.geometry.attributes.position;
        for (let i = 0; i < mp.count; i++) {
            const a = Math.atan2(mp.getZ(i), mp.getX(i));
            const k = 1 + 0.035 * Math.sin(a * 6 + mp.getY(i) * 22) - 0.02 * Math.sin(mp.getY(i) * 95 + a);
            mp.setXYZ(i, mp.getX(i) * k, mp.getY(i), mp.getZ(i) * k);
        }
        morel.geometry.computeVertexNormals();
        b.weld(morel.geometry);
        b.paint(morel, 'morel', { u: [0, 1], fold: 3 });
        const claw = (side, z, reach, bend, r) => {
            const line = [[side * 0.026, -0.006, z + 0.01]];
            for (let i = 0; i <= 5; i++) {
                const a = -0.42 + (reach + 0.42) * i / 5;
                const at = z + bend * i / 5 + Math.sin(i * 1.9 + z * 40) * 0.004;
                const R = fat(at) * (1 + 0.01 * i) + 0.0035 * (1 - i / 6);
                line.push([side * Math.cos(a) * R, 0.036 + Math.sin(a) * R, at]);
            }
            b.root(line, r, 0.0011, model, { seg: 14, radial: 7, from: z * 3, band: 'stem', tint: 0xd8b48c });
        };
        for (const side of [-1, 1]) {
            claw(side, 0.066, 1.05, 0.016, 0.0064);
            claw(side, -0.1, 1.0, -0.014, 0.0058);
            if (!low) {
                claw(side, 0.018, 0.62, 0.02, 0.0046);
                claw(side, -0.055, 0.5, 0.012, 0.0042);
            }
        }

        // ---- loading hatch
        const hz = -0.035;
        const hy = 0.087;
        b.paint(b.disc(0.022, skin, model, [0, hy + 0.0005, hz], [-Math.PI / 2, 0, 0]), 'bark', { tint: 0x2a1c14 });
        brass(b.ring(0.0265, 0.0042, skin, model, [0, hy - 0.002, hz], [Math.PI / 2, 0, 0], { ts: 22, rs: 6 }), 0.5);
        const hatchRim = b.ring(0.0232, 0.0024, m.hatchGlow, model, [0, hy + 0.002, hz], [Math.PI / 2, 0, 0], { ts: 20, rs: 5 });
        const hatch = b.part(b.group(model, [0, hy, hz + 0.028]));
        b.toadcap(0.031, 0.0145, hatch, [0, 0.0035, -0.028], null, { seg: 24, u: 1, flat: 0.55 });
        brass(b.sphere(0.0048, skin, hatch, [0, 0.0185, -0.028], [1, 0.8, 1], { ws: 10, hs: 6 }), 0.1);

        // ---- spore jar
        const vial = b.part(b.group(model, [0, -0.07, -0.085], [0.22, 0, 0]));
        if (!low) {
            b.mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.1, b.n(18, 6), 1, true), m.glass, vial);
            b.sphere(0.021, m.glass, vial, [0, -0.05, 0], null, { t0: Math.PI / 2, tl: Math.PI / 2, ws: 18, hs: 6 });
        }
        const liqGeo = new THREE.CylinderGeometry(0.0165, 0.0165, 0.1, b.n(16, 6));
        liqGeo.translate(0, 0.05, 0);
        const liquid = b.part(b.mesh(liqGeo, m.liquid, vial, [0, -0.052, 0]));
        b.sphere(0.0165, m.liquid, vial, [0, -0.052, 0], null, { t0: Math.PI / 2, tl: Math.PI / 2, ws: 14, hs: 6 });
        b.paint(b.lathe([[0.0225, 0.022], [0.0245, 0.026], [0.0235, 0.034], [0.0255, 0.038], [0.0245, 0.052], [0.012, 0.056]], skin, vial, null, null, { seg: 18 }), 'brass', { u: [0, 0.5] });
        b.paint(b.lathe([[0.001, -0.0755], [0.009, -0.0745], [0.0175, -0.067], [0.0222, -0.056], [0.0236, -0.052], [0.0215, -0.049]], skin, vial, null, null, { seg: 18 }), 'brass', { u: [0, 0.5], tint: 0xe0cdb8 });
        for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2 + 0.5;
            const at = (t, y, r) => [Math.cos(a + t) * r, y, Math.sin(a + t) * r];
            b.root([at(0, 0.046, 0.0245), at(0.25, 0.015, 0.0232), at(0.1, -0.02, 0.0232), at(0.45, -0.056, 0.0228)], 0.0034, 0.0019, vial, { seg: 9, radial: 5, from: i * 0.3 });
        }
        if (!low) {
            b.bit('label', 0.036, vial, [0, -0.012, 0], [0, -Math.PI / 2, 0], { bend: 0.0216 });
        }
        const bubbles = [];
        for (let i = 0; i < 5; i++) {
            const a = i * 2.4;
            bubbles.push(b.part(b.sphere(0.002 + (i % 2) * 0.001, m.hatchGlow, vial, [Math.cos(a) * 0.0165, -0.04, Math.sin(a) * 0.0165], null, { ws: 6, hs: 4 })));
        }

        // ---- fire selector and its three lights
        const selector = b.part(b.group(model, [-0.036, -0.004, 0.045]));
        brass(b.mesh(new THREE.CylinderGeometry(0.0022, 0.003, 0.018, b.n(8, 5)), skin, selector, [0, 0.009, 0]), 0.1);
        brass(b.sphere(0.0042, skin, selector, [0, 0.018, 0], null, { ws: 8, hs: 5 }), 0.1, 0xffe2b0);
        brass(b.sphere(0.005, skin, selector, null, [0.7, 1, 1], { ws: 8, hs: 5 }), 0.1);
        const pips = [];
        for (let i = 0; i < 3; i++) {
            const at = [-0.0352, 0.004, 0.056 + i * 0.0095];
            if (!low) {
                b.paint(b.sphere(0.0036, skin, model, at, [0.6, 1, 1], { ws: 8, hs: 5 }), 'brass', { u: [0, 0.1], tint: 0x6b4a2a });
            }
            pips.push(b.part(b.sphere(0.0031, m.pip, model, [at[0] - 0.0012, at[1], at[2]], [0.7, 1, 1], { ws: 8, hs: 5 })));
        }

        // ---- sights
        b.loft([[0, 0.078, 0.071, 0.0042, 0.0042], [0, 0.09, 0.07, 0.0028, 0.0028], [0, 0.105, 0.07, 0.0026, 0.0026]], 'brass', model, { rows: 3, radial: 8, u: 0.15 });
        brass(b.ring(0.0078, 0.0021, skin, model, [0, 0.1125, 0.07], null, { ts: 16, rs: 6 }), 0.3);

        // ---- sling
        brass(b.ring(0.0062, 0.0017, skin, model, [0, -0.025, -0.3], [0, Math.PI / 2, 0], { ts: 12, rs: 5 }), 0.2);
        brass(b.ring(0.0062, 0.0017, skin, model, [0, -0.062, 0.285], [0, Math.PI / 2, 0], { ts: 12, rs: 5 }), 0.2);
        const sling = b.part(b.group(model, [0, -0.03, 0]));
        b.loft([[0, 0, -0.3, 0.0045, 0.0014, 4], [0.004, -0.06, -0.16, 0.0065, 0.0014, 4], [0.006, -0.1, 0, 0.0065, 0.0014, 4], [0.004, -0.09, 0.16, 0.0065, 0.0014, 4], [0, -0.036, 0.285, 0.0045, 0.0014, 4]],
            'cloth', sling, { rows: 22, radial: 6, u: 5, tint: 0xa87850 });

        // ---- bolt
        const bolt = b.part(b.group(model, [0.03, 0.012, 0.02]));
        brass(b.mesh(new THREE.CylinderGeometry(0.0046, 0.006, 0.03, b.n(10, 5)), skin, bolt, [0.015, 0, 0], [0, 0, Math.PI / 2]), 0.2);
        b.toadcap(0.0145, 0.013, bolt, [0.028, 0, 0], [0, 0, -Math.PI / 2], { seg: 16, flat: 0.8 });

        // ---- grip, guard and trigger
        b.loft([[0, -0.018, 0.068, 0.0165, 0.02, 2.6], [0, -0.05, 0.08, 0.0165, 0.0195, 2.4], [0, -0.095, 0.0985, 0.0172, 0.0205, 2.4], [0, -0.128, 0.114, 0.0185, 0.0225, 2.4]],
            'leather', model, { rows: 10, radial: 14, u: 1.1 });
        b.loft([[0, -0.124, 0.112, 0.0195, 0.0235, 2.4], [0, -0.131, 0.1155, 0.0215, 0.026, 2.4], [0, -0.139, 0.1195, 0.0205, 0.025, 2.4], [0, -0.1445, 0.1225, 0.012, 0.015, 2.2]],
            'bark', model, { rows: 5, radial: 14, ends: true });
        brass(b.ring(0.023, 0.0033, skin, model, [0, -0.031, 0.03], [0, Math.PI / 2, 0], { arc: Math.PI, rs: 6, ts: 22 }).rotateX(Math.PI), 0.4);
        b.loft([[0, -0.03, 0.04, 0.003, 0.0042], [0, -0.041, 0.038, 0.0028, 0.0032], [0, -0.05, 0.0325, 0.0024, 0.0022]], 'brass', model, { rows: 4, radial: 6, u: 0.15 });

        // ---- stock: two limbs of one root, a stitched pad at the shoulder
        b.loft([[0, 0.002, 0.125, 0.0235, 0.029, 2.8], [0, 0.006, 0.165, 0.0215, 0.0235, 2.8], [0, 0.0035, 0.225, 0.021, 0.0225, 2.8], [0, -0.004, 0.303, 0.0205, 0.0285, 2.8]],
            'bark', model, { rows: 12, radial: 18, fold: 2 });
        b.loft([[0, -0.018, 0.13, 0.013, 0.014, 2.4], [0, -0.041, 0.175, 0.0115, 0.0105, 2.2], [0, -0.056, 0.235, 0.0125, 0.0115, 2.2], [0, -0.068, 0.303, 0.0165, 0.017, 2.4]],
            'stem', model, { rows: 10, radial: 12 });
        b.loft([[0, 0.03, 0.309, 0.0175, 0.0115, 2.6], [0, 0.023, 0.311, 0.022, 0.0145, 3], [0, -0.03, 0.315, 0.023, 0.0145, 3], [0, -0.082, 0.309, 0.022, 0.0145, 3], [0, -0.093, 0.3065, 0.016, 0.01, 2.6]],
            'leather', model, { rows: 10, radial: 14, u: 0.9, ends: true });
        for (const [z, len, w, h, y] of [[0.137, 0.024, 0.0265, 0.031, 0.002], [0.262, 0.018, 0.0225, 0.0265, 0]]) {
            b.loft([[0, y, z, w * 0.92, h * 0.92, 2.8], [0, y, z + len * 0.12, w, h, 2.8], [0, y, z + len * 0.88, w, h, 2.8], [0, y, z + len, w * 0.92, h * 0.92, 2.8]],
                'twine', model, { rows: 3, radial: 20, u: len / 0.11 });
        }
        b.shelf(0.024, model, [-0.0185, 0.014, 0.196], [0, Math.PI, 0], { seed: 41, seg: 26 });
        b.shelf(0.017, model, [-0.0195, -0.002, 0.222], [0, Math.PI, 0], { seed: 44, seg: 22 });

        // ---- threads hanging from it, and its tag
        b.bit('threads', 0.13, model, [0, 0.003, -0.52], [0, Math.PI / 2, 0], { hang: true });
        b.bit('threads', 0.15, model, [-0.0305, -0.026, -0.06], [0, Math.PI / 2, 0.08], { hang: true, h: 0.04 });
        b.bit('threads', 0.15, model, [0.0305, -0.026, -0.06], [0, Math.PI / 2, -0.08], { hang: true, h: 0.04 });
        if (!low) {
            b.bit('tag', 0.036, sling, [-0.004, -0.006, -0.292], [0, Math.PI / 2 - 0.35, 0], { hang: true });
        }

        const muzzle = b.group(model, [0, 0.012, -0.77]);
        const flash = b.flash(muzzle, null, GOLD, 0.05, 2.5);

        // ---- the sack of spores it is reloaded from
        const pouch = b.group();
        pouch.visible = false;
        b.part(pouch);
        const sack = b.lathe([[0.001, 0], [0.024, 0.008], [0.036, 0.03], [0.033, 0.055], [0.016, 0.075], [0.011, 0.082], [0.015, 0.09], [0.013, 0.094]], skin, pouch, null, null, { seg: 20 });
        b.wobble(sack.geometry, 0.003, 50);
        sack.geometry.computeVertexNormals();
        b.weld(sack.geometry);
        b.paint(sack, 'cloth', { u: [0, 1.6] });
        b.paint(b.ring(0.0125, 0.0032, skin, pouch, [0, 0.079, 0], [Math.PI / 2, 0, 0], { ts: 18, rs: 6 }), 'twine', { u: [0, 0.6] });
        b.disc(0.012, m.hatchGlow, pouch, [0, 0.092, 0], [-Math.PI / 2, 0, 0]);
        b.root([[0.012, 0.08, 0], [0.03, 0.07, 0.01], [0.034, 0.05, 0.02]], 0.0022, 0.0015, pouch, { band: 'twine', seg: 8, radial: 5, dense: 8 });
        if (!low) {
            b.bit('mark', 0.03, pouch, [-0.0375, 0.038, 0], [0, -Math.PI / 2, 0], { mid: true });
        }
        const pouchMouth = b.group(pouch, [0, 0.095, 0]);
        b.part(model);
        b.bake(model, low ? 0.6 : 1);
        b.bake(pouch, 0.6);

        const steady = b.group();
        b.grip('grip', steady, [0, -0.08, 0.095], { fingers: [0.65, -0.27, -0.65], back: [0.75, 0.1, 0.6], around: 0.018, curl: 0.9 });
        b.grip('handguard', steady, [0, 0.008, -0.255], { fingers: [0.8, -0.6, 0], back: [-0.6, -0.8, 0], around: 0.03, curl: 0.8 });
        b.grip('hatch', hatch, [-0.036, 0.008, -0.042], { fingers: [0.2, 0.3, -1], back: [-1, 0.4, 0], curl: 0.4 });
        b.grip('bolt', bolt, [0.028, 0, 0], { fingers: [0, -0.3, -1], back: [1, 0.3, 0], around: 0.014, curl: 0.75 });
        b.grip('hatchR', hatch, [0.036, 0.008, -0.042], { fingers: [-0.2, 0.3, -1], back: [1, 0.4, 0], curl: 0.4 });
        b.grip('vial', vial, [0.09, 0, 0], { fingers: [-1, 0, 0], back: [0, 1, 0], curl: 0.15 });
        b.grip('pouch', pouch, [0, 0.04, 0], { fingers: [0, 0.3, -1], back: [-1, -0.2, 0], around: 0.034, curl: 0.75 });

        return { model, morel, hatch, hatchRim, vial, liquid, bubbles, bolt, brackets, selector, pips, sling, muzzle, flashes: [flash], pouch, pouchMouth, steady, rigExtras: [pouch, steady], m };
    },

    init(w) {
        w.data.slosh = new Spring(120, 5);
        w.data.slingSpring = new Spring(40, 2.2);
        w.data.target = new THREE.Vector3();
        w.data.burst = 0;
        w.data.burstLeft = 0;
        w.data.sel = 0;
    },

    onFire(w, side, o) {
        w.data.slosh.kick(2 + Math.random() * 2);
        w.data.slingSpring.kick(o && o.mode === 'burst' ? 1.5 : 0.6);
    },

    altPress(w) {
        if (w.state !== 'ready' || w.cooldown > 0 || w.data.burst > 0) {
            return;
        }
        if (w.ammo <= 0) {
            w.reload();
            return;
        }
        w.data.burst = Math.min(3, w.ammo);
        w.data.burstLeft = w.data.burst;
    },
    altTick(w, dt, move) {
        if (w.data.burst <= 0) {
            return;
        }
        if (w.state !== 'ready' || (move && move.sprinting)) {
            w.data.burst = 0;
            return;
        }
        if (w.cooldown <= 0) {
            w.data.burst--;
            w.data.burstLeft = w.data.burst;
            w.fire({
                mode: 'burst', spread: 0.006, kickScale: 0.85, flashScale: 1.35,
                cooldown: w.data.burst > 0 ? 1 / 16 : 0.4,
                projectile: this.burstProjectile
            });
        }
    },
    cancel(w) {
        w.data.burst = 0;
    },

    fill(w) {
        const r = w.reloadT;
        if (r < 0) {
            return w.ammo / w.stats.mag;
        }
        return WeaponKit.lerp(w.reloadFrom / w.stats.mag, 1, WeaponKit.e('inOutSine', r, 0.95, 1.85));
    },

    pose(w, dt) {
        const P = w.parts;
        const K = WeaponKit;
        const f = w.fireT;
        const r = w.reloadT;
        w.data.slosh.update(dt);

        const fill = this.fill(w);
        P.liquid.scale.y = Math.max(0.02, fill);
        P.liquid.rotation.z = w.data.slosh.x * 0.08;
        P.m.liquid.emissiveIntensity = 0.7 + fill * 0.6 + Math.sin(w.time * 4) * 0.1;
        P.m.gills.emissiveIntensity = 0.45 + Math.exp(-f * 14) * 2.6 + (r >= 0 ? K.hump(r, 0.9, 1.9) * 0.9 : 0);
        P.bolt.position.z += K.hump(f, 0, 0.07) * 0.018;
        P.brackets.forEach((g, i) => {
            g.rotation.x += w.data.slosh.x * 0.02 * (i % 3 - 1);
        });

        P.sling.rotation.z += w.dangle(w.data.slingSpring, dt, 1.4) * 0.6;
        P.sling.rotation.x += w.data.slingSpring.v * 0.01;
        P.bubbles.forEach((bub, i) => {
            const ph = (w.time * (0.25 + i * 0.07) + i * 0.37) % 1;
            bub.position.y = -0.045 + ph * 0.095 * Math.max(0.05, fill);
            bub.position.x += Math.sin(w.time * 3 + i) * 0.002;
            bub.visible = fill > 0.05;
        });
        const burstOn = w.data.burst > 0 || (w.lastMode === 'burst' && f < 0.35);
        w.data.sel = K.lerp(w.data.sel, burstOn ? 1 : 0, Math.min(1, dt * 18));
        P.selector.rotation.x -= w.data.sel * 1.1;
        P.pips.forEach((lamp, i) => {
            lamp.visible = burstOn && i < w.data.burstLeft;
        });

        const it = w.inspectT;
        if (it >= 0) {
            const env = K.e('inOutCubic', it, 0, 0.5) * (1 - K.e('inOutCubic', it, 2.75, 3.3));
            P.model.rotation.y -= env * 1.05;
            P.model.rotation.x += env * 0.12;
            P.model.rotation.z -= env * 0.15;
            P.model.position.x -= env * 0.2;
            P.model.position.y += env * 0.07;
            P.model.position.z += env * 0.06;
            P.vial.rotation.z += K.hump(it, 0.85, 1.0) * 0.25;
            P.liquid.rotation.z += K.hump(it, 0.85, 1.3) * 0.15 * Math.sin(it * 30);
            if (w.atAct(0.9)) {
                w.data.slosh.kick(8);
            }
            P.hatch.rotation.x += K.hump(it, 1.25, 1.75) * 0.9;
            w.data.roll = K.e('inOutCubic', it, 1.9, 2.65) * Math.PI * 2;
            P.model.rotation.z += w.data.roll;
            P.bolt.position.z += K.hump(it, 2.75, 3.0) * 0.03;
        }

        if (r < 0) {
            return;
        }
        const tilt = K.e('outCubic', r, 0, 0.36) * (1 - K.e('inOutCubic', r, 2.05, 2.5));
        P.model.rotation.z += tilt * 0.45;
        P.model.rotation.x += tilt * 0.35;
        P.model.rotation.y += tilt * 0.12;
        P.model.position.x -= tilt * 0.1;
        P.model.position.y += tilt * 0.01;

        const open = K.e('outBack', r, 0.2, 0.46) * (1 - K.e('inCubic', r, 1.98, 2.1));
        P.hatch.rotation.x += open * 1.8;
        P.m.hatchGlow.emissiveIntensity = 0.6 + open * 1.4 + K.hump(r, 0.9, 1.9) * 1.5;

        const inP = K.e('outCubic', r, 0.3, 0.72);
        const outP = K.e('inCubic', r, 1.86, 2.16);
        P.pouch.visible = r > 0.3 && r < 2.16;
        if (P.pouch.visible) {
            const tgt = w.localPos(P.model, [0, 0.087, -0.04], w.data.target);
            tgt.x -= 0.088;
            tgt.y += 0.11;
            P.pouch.position.set(
                tgt.x - 0.22 * (1 - inP) + 0.05 * outP,
                tgt.y - 0.24 * (1 - inP) + 0.2 * outP,
                tgt.z + 0.06 * (1 - inP) + 0.12 * outP
            );
            const tip = K.e('outCubic', r, 0.68, 0.92) * (1 - K.e('inOutCubic', r, 1.78, 1.96));
            const pouring = K.seg(r, 0.9, 1.85) > 0 && r < 1.85;
            P.pouch.rotation.set(
                0.15 * tip,
                0,
                -tip * 2.05 + (pouring ? Math.sin(r * 38) * 0.07 : 0) + (1 - inP) * 0.8
            );
            if (pouring) {
                P.pouch.position.y += Math.sin(r * 29) * 0.003;
            }
            P.pouch.scale.multiplyScalar(K.lerp(0.4, 1, inP) * (1 - outP * 0.6));
        }

        const boltBack = K.e('outCubic', r, 2.16, 2.28) - K.e('outBack', r, 2.33, 2.45);
        P.bolt.position.z += boltBack * 0.05;
        P.model.rotation.z += boltBack * 0.06;
    },

    handPose(w, H) {
        const K = WeaponKit;
        const P = w.parts;
        const it = w.inspectT;
        P.steady.position.copy(P.model.position);
        P.steady.rotation.copy(P.model.rotation);
        P.steady.rotation.z -= it >= 0 ? w.data.roll : 0;
        if (it >= 0) {
            H.left.track(it, [[0.55, 0.8, 'vial'], [1.05, 1.25, 'hatchR'], [1.55, 1.8, 'handguard']]);
            const loose = K.hump(it, 1.8, 2.75);
            H.left.squeeze(-0.6 * loose);
            H.right.squeeze(-0.5 * loose);
            H.left.nudge(0, 0, -0.016 * K.hump(it, 0.82, 0.96));
            H.right.track(it, [[2.58, 2.74, 'bolt'], [3.02, 3.22, 'grip']]);
        }
        const r = w.reloadT;
        if (r < 0) {
            return;
        }
        H.left.track(r, [[0.08, 0.2, 'hatch'], [0.3, 0.52, 'pouch'], [1.92, 2.14, 'handguard']]);
        H.right.track(r, [[1.98, 2.15, 'bolt'], [2.42, 2.6, 'grip']]);
    },

    effects(w, dt) {
        const P = w.parts;
        const fx = w.fx;
        const K = WeaponKit;
        const gold = this.color;

        if (w.inspectT >= 0 && w.atAct(0.92)) {
            const p = w.localPos(P.vial, [0, 0.0, 0]);
            for (let i = 0; i < 10; i++) {
                fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.06), attract: p, pull: 0.5, swirl: 4, life: 0.8, size: 0.003, color: gold, drag: 1, fadeIn: 0.05 });
            }
        }
        if (w.atFire(0) && w.lastMode === 'burst') {
            const o = w.worldPos(P.muzzle);
            const d = w.worldDir(P.muzzle);
            fx.emit({ world: true, shape: 'ring', pos: o, dir: d, vel: d.clone().multiplyScalar(2.5), life: 0.16, size: 0.02, sizeEnd: 0.09, color: 0xffffff, opacity: 0.8 });
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2;
                const side = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).applyQuaternion(P.muzzle.getWorldQuaternion(new THREE.Quaternion()));
                fx.emit({ world: true, pos: o, vel: side.multiplyScalar(1.2).addScaledVector(d, 1), life: 0.2, size: 0.004, sizeEnd: 0, color: gold, drag: 4, stretch: 0.02 });
            }
        }
        if (w.atFire(0)) {
            const o = w.worldPos(P.muzzle);
            const d = w.worldDir(P.muzzle);
            for (let i = 0; i < 7; i++) {
                fx.emit({ world: true, pos: o, vel: K.cone(d, 0.35).multiplyScalar(K.rand(1.5, 3.5)), life: K.rand(0.2, 0.4), size: 0.006, sizeEnd: 0.001, color: gold, drag: 3, stretch: 0.01 });
            }
            fx.emit({ world: true, pos: o, vel: d.clone().multiplyScalar(0.8), life: 0.5, size: 0.015, sizeEnd: 0.045, color: 0xd8c9a0, additive: false, opacity: 0.3, drag: 3, gravity: -0.2 });
            fx.emit({ world: true, shape: 'ring', pos: o, dir: d, vel: d.clone().multiplyScalar(1.2), life: 0.12, size: 0.015, sizeEnd: 0.06, color: gold, opacity: 0.7 });
            for (const side of [-1, 1]) {
                const p = w.localPos(P.model, [side * 0.034, 0, -0.05]);
                fx.emit({ pos: p, vel: new THREE.Vector3(side * 0.4, 0.1, 0), life: 0.3, size: 0.004, sizeEnd: 0.012, color: gold, opacity: 0.5, drag: 4 });
            }
        }

        const r = w.reloadT;
        if (r < 0) {
            return;
        }
        if (r > 0.9 && r < 1.85) {
            const mouth = w.localPos(P.pouchMouth);
            const n = fx.rate('pour', 160, dt);
            for (let i = 0; i < n; i++) {
                fx.emit({
                    pos: mouth.clone().add(new THREE.Vector3(K.rand(-0.004, 0.004), 0, K.rand(-0.004, 0.004))),
                    vel: new THREE.Vector3(K.rand(0.05, 0.2), K.rand(-0.15, 0), K.rand(-0.03, 0.03)),
                    life: 0.28, size: K.rand(0.0025, 0.0045), sizeEnd: 0.002, color: Math.random() < 0.8 ? gold : 0xfff2c8,
                    gravity: 3.2, drag: 0.6, fadeIn: 0.01
                });
            }
            const hatchPos = w.localPos(P.model, [0, 0.09, -0.035]);
            const g = fx.rate('glint', 30, dt);
            for (let i = 0; i < g; i++) {
                fx.emit({ pos: hatchPos, vel: K.sphereDir().multiplyScalar(0.12).add(new THREE.Vector3(0, 0.15, 0)), life: 0.4, size: 0.003, color: 0xfff2c8, drag: 2 });
            }
            const dust = fx.rate('dust', 12, dt);
            for (let i = 0; i < dust; i++) {
                fx.emit({ pos: hatchPos, vel: K.sphereDir().multiplyScalar(0.05).add(new THREE.Vector3(0, 0.08, 0)), life: 0.7, size: 0.006, sizeEnd: 0.022, color: 0xe9d9a8, additive: false, opacity: 0.3, drag: 2 });
            }
        }
        if (w.atAct(2.1)) {
            const p = w.localPos(P.model, [0, 0.095, -0.035]);
            for (let i = 0; i < 12; i++) {
                fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.3).add(new THREE.Vector3(0, 0.15, 0)), life: 0.5, size: 0.005, sizeEnd: 0.018, color: 0xe9d9a8, additive: false, opacity: 0.45, drag: 4 });
            }
        }
        if (w.atAct(2.42)) {
            const p = w.localPos(P.bolt, [0.03, 0, 0]);
            for (let i = 0; i < 6; i++) {
                fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.4), life: 0.25, size: 0.003, color: gold, drag: 3 });
            }
        }
    }
});
