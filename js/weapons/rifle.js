Weapons.register('rifle', {
    name: 'Morel Carbine',
    altName: 'Burst',
    about: { kind: 'Rifle', main: 'Fast automatic fire at any range', alt: 'a burst that hits harder' },
    offset: [0.27, -0.17, -0.58],
    stats: {
        mag: 24, rate: 8.5, auto: true, damage: 18, pellets: 1, spread: 0.014, range: 120,
        reloadTime: 2.6, drawTime: 0.45,
        kick: { back: 0.028, up: 0.04, roll: 0.02 }
    },
    color: 0xc9ab70,
    projectile: {
        speed: 80, color: 0xb0935a, core: 0xf0e8d2, maxDist: 60,
        radius: 0.02, length: 0.22, tail: 2.2,
        impact: { sparks: 3, size: 0.012 }
    },
    burstProjectile: {
        speed: 95, color: 0xc2a469, core: 0xf6f1e2, maxDist: 70,
        radius: 0.022, length: 0.28, tail: 2.8,
        impact: { sparks: 4, size: 0.014 }
    },
    hands: { left: 'handguard', right: 'grip' },

    // Olive wood and dull iron round one big pitted morel, which is the magazine (what makes it this gun). Dusty ochre
    // for the few parts that matter: muzzle, vents, hatch, bolt.
    build(b) {
        const GOLD = 0x5c4620;
        const px = new PixelSkin(b, {
            texel: 0.0055,
            mats: {
                wood: { ramp: [0x2f2b23, 0x464034, 0x5f5745, 0x7a7059, 0x958b72], pat: 'wood' },
                iron: { ramp: [0x242829, 0x373c3c, 0x4e5452, 0x696f6a, 0x878c83], pat: 'steel' },
                morel: { ramp: [0x3a3027, 0x54473a, 0x736351, 0x92816b, 0xad9c84], pat: 'pits', base: 3 },
                gold: { ramp: [0x55411f, 0x765c2e, 0x97793f, 0xb3965b, 0xccb47f] }
            }
        });
        const m = {
            skin: px.skin(),
            liquid: b.glow('liquid', GOLD, 1.1, { color: 0x7d6330, roughness: 0.9 }),
            gills: px.skin('gillGlow', GOLD),
            hatchGlow: b.glow('hatchGlow', GOLD, 0.6, { color: 0x7d6330, roughness: 0.9 })
        };
        m.pip = m.hatchGlow;
        const model = b.group();
        const ahead = [0, 0, -1];

        // ---- barrel, opening into a gilled mouth that lights up with every shot
        px.prism([[0, 0.012, -0.15, 0.019, 0.019], [0, 0.012, -0.7, 0.0165, 0.0165]], 'iron', model, { cut: 0.58 });
        px.prism([[0, 0.012, -0.44, 0.024, 0.024], [0, 0.012, -0.475, 0.024, 0.024]], 'iron', model, { cut: 0.58, ends: true, base: -1 });
        px.prism([[0, 0.012, -0.685, 0.021, 0.021], [0, 0.012, -0.715, 0.022, 0.022], [0, 0.012, -0.75, 0.036, 0.036], [0, 0.012, -0.7505, 0.028, 0.028], [0, 0.012, -0.72, 0.012, 0.012]],
            'gold', model, { cut: 0.58, axis: ahead, ends: [true, false], mat: m.gills, draw: c => c.end < 5 ? -2 : c.x > 5 && c.y % 3 === 1 ? -1 : 0 });
        px.prism([[0, 0.012, -0.7205, 0.013, 0.013], [0, 0.012, -0.721, 0.013, 0.013]], 'iron', model, { axis: ahead, ends: [false, true], draw: () => ({ step: 0 }) });
        px.box(0.007, 0.022, 0.014, 'iron', model, [0, 0.038, -0.655], null, { base: -1 });

        // ---- handguard: one block with two grooves
        px.prism([[0, 0.008, -0.16, 0.031, 0.0305], [0, 0.008, -0.34, 0.0285, 0.028], [0, 0.009, -0.39, 0.0235, 0.0235]], 'wood', model, { cut: 0.45, ends: true, draw: c => c.side !== 'end' && (c.x === 29 || c.x === 34) ? -2 : 0 });

        // ---- receiver, a vent down each side
        px.prism([[0, 0, -0.17, 0.028, 0.03], [0, -0.002, -0.145, 0.0325, 0.036], [0, -0.002, 0.115, 0.0325, 0.035], [0, 0, 0.145, 0.026, 0.028]], 'iron', model, { cut: 0.3, ends: true });
        for (const side of [-1, 1]) {
            px.box(0.005, 0.0275, 0.132, 'gold', model, [side * 0.0325, 0, -0.045], null, { mat: m.gills, draw: c => c.side === 'end' || c.x % 4 === 3 || c.a < 1 || c.b < 1 ? { mat: 'iron', step: 0 } : 0 });
        }

        // ---- the morel, strapped down
        const cap = [[0.108, 0.018], [0.082, 0.037], [0.035, 0.0505], [-0.02, 0.053], [-0.075, 0.0465], [-0.12, 0.031], [-0.146, 0.01]];
        const morel = px.prism(cap.map(([z, r]) => [0, 0.036, z, r, r]), 'morel', model, { cut: 0.58, ends: true });
        for (const [z, r] of [[0.052, 0.049], [-0.092, 0.0445]]) {
            px.prism([[0, 0.036, z + 0.009, r, r], [0, 0.036, z - 0.009, r, r]], 'wood', model, { cut: 0.58, ends: true, base: -1 });
        }

        // ---- loading hatch on top of it: a dark rim round glowing spores, and its lid
        const hz = -0.035;
        const hy = 0.087;
        const up = [0, 1, 0];
        px.prism([[0, hy - 0.014, hz, 0.029, 0.029], [0, hy + 0.004, hz, 0.029, 0.029], [0, hy + 0.0045, hz, 0.022, 0.022], [0, hy - 0.004, hz, 0.022, 0.022]], 'iron', model, { cut: 0.58, axis: up });
        const hatchRim = b.mesh(new THREE.CircleGeometry(0.0225, 8), m.hatchGlow, model, [0, hy - 0.002, hz], [-Math.PI / 2, 0, Math.PI / 8]);
        const hatch = b.part(b.group(model, [0, hy + 0.004, hz + 0.028]));
        px.prism([[0, 0, -0.028, 0.031, 0.031], [0, 0.008, -0.028, 0.031, 0.031], [0, 0.017, -0.028, 0.018, 0.018]], 'gold', hatch, { cut: 0.58, axis: up, ends: true, ghost: true, bare: true, base: -1 });

        // ---- spore jar: a caged column that empties with the magazine
        const vial = b.part(b.group(model, [0, -0.07, -0.085], [0.22, 0, 0]));
        px.box(0.046, 0.034, 0.046, 'iron', vial, [0, 0.035, 0]);
        px.box(0.046, 0.016, 0.046, 'iron', vial, [0, -0.06, 0]);
        for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            px.box(0.007, 0.08, 0.007, 'iron', vial, [x * 0.0195, -0.015, z * 0.0195], null, { base: -1 });
        }
        const liqGeo = new THREE.BoxGeometry(0.03, 0.07, 0.03);
        liqGeo.translate(0, 0.035, 0);
        const liquid = b.part(b.mesh(liqGeo, m.liquid, vial, [0, -0.052, 0]));

        // ---- fire selector and its three lights
        const selector = b.part(b.group(model, [-0.036, -0.02, 0.045]));
        px.box(0.007, 0.024, 0.009, 'gold', selector, [0, 0.007, 0]);
        const pips = [];
        for (let i = 0; i < 3; i++) {
            pips.push(b.part(b.box(0.005, 0.0075, 0.0075, m.pip, model, [-0.0335, 0.014, 0.05 + i * 0.014])));
        }

        // ---- rear sight
        px.box(0.026, 0.012, 0.012, 'iron', model, [0, 0.081, 0.07]);
        for (const x of [-0.0095, 0.0095]) {
            px.box(0.007, 0.022, 0.012, 'iron', model, [x, 0.097, 0.07]);
        }

        // ---- bolt
        const bolt = b.part(b.group(model, [0.03, 0.012, 0.02]));
        px.box(0.026, 0.011, 0.011, 'iron', bolt, [0.013, 0, 0], null, { ghost: true });
        px.box(0.017, 0.023, 0.023, 'gold', bolt, [0.03, 0, 0], null, { ghost: true });

        // ---- grip, guard and trigger
        px.prism([[0, -0.015, 0.066, 0.0175, 0.021], [0, -0.07, 0.088, 0.0175, 0.0205], [0, -0.142, 0.118, 0.0195, 0.024]], 'wood', model, { cut: 0.35, ends: true, base: -1 });
        px.bar([[0, -0.03, 0.008], [0, -0.056, 0.014], [0, -0.059, 0.05], [0, -0.046, 0.074]], 0.0045, 0.0045, 'iron', model, { sides: 4, base: -1 });
        px.box(0.006, 0.024, 0.008, 'gold', model, [0, -0.04, 0.036], [0.3, 0, 0]);

        // ---- stock: a beam, a strut under it, an iron plate at the shoulder
        px.prism([[0, 0.002, 0.13, 0.0245, 0.027], [0, 0.004, 0.18, 0.0215, 0.0225], [0, -0.004, 0.306, 0.0215, 0.028]], 'wood', model, { cut: 0.35 });
        px.prism([[0, -0.02, 0.13, 0.0125, 0.013], [0, -0.05, 0.2, 0.0125, 0.011], [0, -0.07, 0.306, 0.0145, 0.016]], 'wood', model, { cut: 0.35, base: -1 });
        px.box(0.048, 0.122, 0.022, 'iron', model, [0, -0.031, 0.314], null, { base: -1 });

        const muzzle = b.group(model, [0, 0.012, -0.77]);
        const flash = b.flash(muzzle, null, GOLD, 0.05, 2.5);

        // ---- the sack of spores it is reloaded from. It waits away from the gun, so neither shades the other.
        const pouch = b.group(null, [0, 1, 0]);
        pouch.visible = false;
        b.part(pouch);
        px.prism([[0, 0, 0, 0.024, 0.024], [0, 0.012, 0, 0.035, 0.035], [0, 0.05, 0, 0.035, 0.035], [0, 0.074, 0, 0.015, 0.015], [0, 0.081, 0, 0.012, 0.012], [0, 0.094, 0, 0.0175, 0.0175]], 'wood', pouch,
            { cut: 0.5, axis: up, ends: true, base: 1, draw: c => c.end === 4 || c.end === 3 ? { mat: 'gold', step: c.end - 2 } : 0 });
        b.disc(0.0135, m.hatchGlow, pouch, [0, 0.0945, 0], [-Math.PI / 2, 0, 0], { seg: 8 });
        const pouchMouth = b.group(pouch, [0, 0.095, 0]);
        b.part(model);
        px.finish(model);

        const steady = b.group();
        b.grip('grip', steady, [0, -0.08, 0.095], { fingers: [0.65, -0.27, -0.65], back: [0.75, 0.1, 0.6], around: 0.018, curl: 0.9 });
        b.grip('handguard', steady, [0, 0.008, -0.255], { fingers: [0.8, -0.6, 0], back: [-0.6, -0.8, 0], around: 0.03, curl: 0.8 });
        b.grip('hatch', hatch, [-0.036, 0.008, -0.042], { fingers: [0.2, 0.3, -1], back: [-1, 0.4, 0], curl: 0.4 });
        b.grip('bolt', bolt, [0.028, 0, 0], { fingers: [0, -0.3, -1], back: [1, 0.3, 0], around: 0.014, curl: 0.75 });
        b.grip('pouch', pouch, [0, 0.04, 0], { fingers: [0, 0.3, -1], back: [-1, -0.2, 0], around: 0.034, curl: 0.75 });

        return { model, morel, hatch, hatchRim, vial, liquid, bolt, selector, pips, muzzle, flashes: [flash], pouch, pouchMouth, steady, rigExtras: [pouch, steady], m };
    },

    init(w) {
        w.data.slosh = new Spring(120, 5);
        w.data.target = new THREE.Vector3();
        w.data.burst = 0;
        w.data.burstLeft = 0;
        w.data.sel = 0;
    },

    onFire(w, side, o) {
        w.data.slosh.kick(2 + Math.random() * 2);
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
        const burstOn = w.data.burst > 0 || (w.lastMode === 'burst' && f < 0.35);
        w.data.sel = K.lerp(w.data.sel, burstOn ? 1 : 0, Math.min(1, dt * 18));
        P.selector.rotation.x -= w.data.sel * 1.1;
        P.pips.forEach((lamp, i) => {
            lamp.visible = burstOn && i < w.data.burstLeft;
        });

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
        P.steady.position.copy(P.model.position);
        P.steady.rotation.copy(P.model.rotation);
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
