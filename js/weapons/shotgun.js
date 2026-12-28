Weapons.register('shotgun', {
    name: 'Puffcap Blunderbuss',
    altName: 'Charge',
    about: { kind: 'Shotgun', main: 'A wide blast of spores, brutal up close', alt: 'hold to charge a bigger blast' },
    offset: [0.28, -0.19, -0.64],
    stats: {
        mag: 6, rate: 1.25, auto: true, damage: 9, pellets: 9, spread: 0.09, range: 40,
        reloadTime: 2.35, drawTime: 0.5,
        kick: { back: 0.12, up: 0.22, roll: 0.05 }
    },
    color: 0xaab070,
    projectile: {
        speed: 55, color: 0x949b57, core: 0xe9ead0, maxDist: 28,
        radius: 0.02, length: 0.1, tail: 2.6, trailWidth: 0.05,
        impact: { sparks: 1, size: 0.012 }
    },
    chargedProjectile: {
        speed: 75, color: 0xa9b069, core: 0xf2f1e0, maxDist: 34,
        radius: 0.026, length: 0.14, tail: 3.4, trailWidth: 0.065,
        impact: { sparks: 2, size: 0.014, ring: 0.18 }
    },
    hands: { left: 'pump', right: 'grip' },

    // Twin barrels in worn slate steel, a block of faded wood for a pump and stock, and a puffball full of spore pods
    // sitting on top (what makes it this gun). Colours and patterns: `mats`.
    build(b) {
        const GLOW = 0x7d8c45;
        const px = new PixelSkin(b, {
            texel: 0.006,
            mats: {
                steel: { ramp: [0x23272e, 0x353b44, 0x4b535c, 0x656f76, 0x87918f], pat: 'steel' },
                wood: { ramp: [0x2e2523, 0x453731, 0x5f4c42, 0x7a6554, 0x96816b], pat: 'wood' },
                puff: { ramp: [0x5a5347, 0x807767, 0x9b927e, 0xb3aa93, 0xc6bea7], pat: 'warts' },
                moss: { ramp: [0x35392a, 0x4d523a, 0x686d4c, 0x858962, 0xa3a57f] }
            }
        });
        const m = { skin: px.skin(), glow: b.glow('glow', GLOW, 1, { color: 0x4f5a30, roughness: 0.9 }), inner: px.skin('inner', 0x59643a), bell: px.skin('bell', GLOW) };
        const model = b.group();
        const by = 0.045;
        const ahead = [0, 0, -1];
        const gem = (r, parent, pos, scale) => b.mesh(new THREE.OctahedronGeometry(r, 0), m.glow, parent, pos, null, scale);

        // ---- barrels, each opening into a stubby mossy mouth that lights up with the charge
        for (const x of [-0.031, 0.031]) {
            px.prism([[x, by, -0.075, 0.029, 0.029], [x, by, -0.6, 0.027, 0.027]], 'steel', model, { cut: 0.58 });
            px.prism([[x, by, -0.598, 0.0305, 0.0305], [x, by, -0.625, 0.0305, 0.0305], [x, by, -0.65, 0.04, 0.04], [x, by, -0.6505, 0.032, 0.032], [x, by, -0.615, 0.019, 0.019]],
                'moss', model, { cut: 0.58, axis: ahead, ends: [true, false], mat: m.bell, draw: c => c.end < 3 ? { mat: 'steel', step: 0 } : c.end < 6 ? -1 : 0 });
            px.prism([[x, by, -0.616, 0.02, 0.02], [x, by, -0.6165, 0.02, 0.02]], 'steel', model, { cut: 0.58, axis: ahead, ends: [false, true], draw: () => ({ step: 0 }) });
        }
        // One strap round both, and a bead to aim with.
        px.prism([[0, by, -0.47, 0.063, 0.033], [0, by, -0.5, 0.063, 0.033]], 'steel', model, { cut: 0.4, ends: true, base: -1 });
        px.box(0.01, 0.014, 0.03, 'steel', model, [0, by + 0.036, -0.485], null, { base: -1 });
        gem(0.008, model, [0, by + 0.049, -0.485]);

        // ---- pump: one block with three grooves
        const pump = b.part(b.group(model, [0, 0, -0.38]));
        px.prism([[0, by - 0.006, 0.055, 0.0665, 0.0615], [0, by - 0.006, -0.055, 0.0665, 0.0615]], 'wood', pump,
            { cut: 0.45, ends: true, ghost: true, draw: c => c.side !== 'end' && [4, 9, 14].includes(c.x) ? -2 : 0 });

        // ---- receiver, with the five charge lights in its side
        px.prism([[0, 0.02, 0.085, 0.033, 0.034], [0, 0.02, 0.05, 0.038, 0.037], [0, 0.02, -0.1, 0.038, 0.037]], 'steel', model,
            { cut: 0.28, ends: true, draw: c => c.side === 4 && c.x > 9 && c.x < 30 && c.b > 1 && c.a > 1 ? { step: c.a === 2 ? 0 : 1 } : 0 });
        const gauge = [];
        for (let i = 0; i < 5; i++) {
            gauge.push(b.part(gem(0.0075, model, [-0.0385, 0.02, -0.08 + i * 0.025], [0.6, 1, 1])));
        }

        // ---- the puffball: opens at the top, glows inside
        const R = 0.085;
        const cut = 0.86;
        const chamber = b.part(b.group(model, [0, 0.068, -0.02], null, [1, 0.86, 1.18]));
        const cy = R * Math.cos(cut);
        const cr = R * Math.sin(cut);
        const ring = (a, dy = 0) => [0, R * Math.cos(a) - dy, 0, R * Math.sin(a), R * Math.sin(a)];
        const down = [0, -1, 0];
        px.prism([[0, cy, 0, cr * 0.86, cr * 0.86], ring(cut), ring(1.25), ring(1.75), ring(2.3)], 'puff', chamber, { round: true, cut: 0.58, axis: down, base: 1 });
        // The bowl the pods lie in.
        px.prism([[0, cy - 0.03, 0, cr * 0.7, cr * 0.7], [0, cy, 0, cr * 0.86, cr * 0.86]], 'moss', chamber, { round: true, cut: 0.58, axis: down, ends: [true, false], mat: m.inner });
        const pods = [];
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + 0.5;
            pods.push(b.part(b.mesh(new THREE.IcosahedronGeometry(0.0145, 0), m.glow, chamber, [Math.cos(a) * cr * 0.46, cy - 0.016, Math.sin(a) * cr * 0.46], null, [1, 0.85, 1])));
        }
        const lid = b.part(b.group(chamber, [0, cy, cr]));
        const shell = px.prism([ring(0.28, cy), ring(cut, cy)], 'puff', lid, { round: true, cut: 0.58, ends: [true, false], base: 1, ghost: true });
        // Its lining, seen when it is open.
        const low = R * Math.cos(0.4) - cy - 0.008;
        const lining = px.prism([ring(cut, cy), [0, 0, 0, cr * 0.86, cr * 0.86], [0, low, 0, R * 0.36, R * 0.36]], 'moss', lid,
            { round: true, cut: 0.58, axis: down, ends: [false, true], ghost: true, draw: c => c.side !== 'end' && c.x < 2 ? { mat: 'puff', step: 3 } : c.side === 'end' ? -1 : 0 });
        shell.position.z = lining.position.z = -cr;
        const vents = [];
        for (const [th, ph] of [[1.75, 0.35], [2.05, -0.15], [1.55, -0.55], [2.2, 0.6]]) {
            const n = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
            const g = b.group(chamber);
            g.position.copy(n).multiplyScalar(R * 0.985);
            g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
            vents.push(g);
        }

        // ---- grip, guard, trigger and stock
        px.prism([[0, 0.0, 0.043, 0.019, 0.024], [0, -0.06, 0.064, 0.0195, 0.022], [0, -0.124, 0.092, 0.0205, 0.025]], 'wood', model, { cut: 0.35, ends: true, base: -1 });
        px.prism([[0, -0.014, -0.045, 0.004, 0.0035], [0, -0.042, -0.036, 0.004, 0.0035], [0, -0.046, 0.0, 0.004, 0.0035], [0, -0.03, 0.045, 0.004, 0.0035]], 'steel', model, { base: -1 });
        px.box(0.005, 0.024, 0.008, 'steel', model, [0, -0.024, 0.002], [0.3, 0, 0], { base: 1 });
        px.prism([[0, 0.02, 0.08, 0.029, 0.03], [0, 0.004, 0.17, 0.028, 0.03], [0, -0.03, 0.262, 0.031, 0.042], [0, -0.06, 0.335, 0.032, 0.054]], 'wood', model, { cut: 0.35 });
        px.prism([[0, -0.06, 0.332, 0.035, 0.058], [0, -0.066, 0.356, 0.035, 0.058]], 'steel', model, { cut: 0.35, ends: true, axis: [0, -0.24, 0.97], base: -1 });

        const muzzle = b.group(model, [0, by, -0.66]);
        const flash = b.flash(muzzle, [0, 0, -0.02], GLOW, 0.09, 4);
        b.part(model);
        px.finish(model);

        const bells = [-0.031, 0.031].map(x => b.group(model, [x, by, -0.64]));

        b.grip('grip', model, [0, -0.07, 0.069], { fingers: [0.65, -0.27, -0.65], back: [0.75, 0.1, 0.6], around: 0.021, curl: 0.9 });
        b.grip('pump', pump, [0, by - 0.006, 0], { fingers: [0.8, -0.6, 0], back: [-0.6, -0.8, 0], around: 0.066, curl: 0.7 });
        b.grip('lidL', lid, [-0.088, 0.004, -0.07], { fingers: [0, 0.5, -1], back: [-1, 0.2, 0], curl: 0.45 });
        b.grip('lidTop', lid, [-0.03, 0.045, -0.06], { fingers: [0.2, 0, -1], back: [-0.35, 1, 0], curl: 0.2 });
        const flick = b.grip('flick', null, [-0.4, 0.02, 0.16], { fingers: [1, 0.05, -0.3], back: [0, -0.25, -1], curl: 0.6 });
        const podSlots = [
            [0.045, -0.031, -0.029],
            [0.012, -0.03, -0.03], [-0.006, -0.03, -0.034], [0.012, -0.03, -0.012], [-0.008, -0.031, -0.016], [0.002, -0.032, 0.002]
        ].map(p => new THREE.Vector3(...p).applyQuaternion(flick.quaternion).add(flick.position));
        return { model, chamber, lid, pump, pods, muzzle, flashes: [flash], gauge, vents, bells, podSlots, rigExtras: [flick], m };
    },

    init(w) {
        w.data.jiggle = new Spring(160, 6);
        w.data.charge = 0;
        w.data.lastCharge = 0;
        w.data.bellPos = [new THREE.Vector3(), new THREE.Vector3()];
        w.data.podFrom = new THREE.Vector3();
        w.data.podAt = new THREE.Vector3();
        w.data.podRound = new THREE.Vector3();
        w.data.m4 = new THREE.Matrix4();
    },

    onFire(w, side, o) {
        w.data.jiggle.kick(o && o.mode === 'charged' ? 14 : 9);
    },

    altPress(w) {
        if (w.state !== 'ready' || w.cooldown > 0) {
            return;
        }
        if (w.ammo <= 0) {
            w.reload();
            return;
        }
        w.data.charge = 0;
        w.setState('charge');
    },
    altTick(w, dt, move) {
        if (w.state !== 'charge') {
            return;
        }
        if (move && move.sprinting) {
            w.setState('ready');
            return;
        }
        w.data.charge = Math.min(1, w.data.charge + dt / 1.1);
        if (!w.altHeld) {
            const c = w.data.charge;
            w.data.lastCharge = c;
            w.setState('ready');
            w.fire({
                mode: 'charged',
                ammo: c > 0.5 && w.ammo >= 2 ? 2 : 1,
                pellets: 9 + Math.round(7 * c),
                spread: 0.09 * (1 - 0.55 * c),
                damage: Math.round(9 * (1 + c)),
                kickScale: 1 + 0.8 * c,
                cooldown: 1.05,
                flashScale: 1 + c,
                projectile: c > 0.35 ? this.chargedProjectile : this.projectile
            });
        }
    },
    cancel(w) {
        w.data.charge = 0;
    },

    podWindow(w, k) {
        const missing = w.stats.mag - w.reloadFrom;
        const start = 0.52 + k * (0.85 / Math.max(1, missing));
        return [start, start + 0.28];
    },
    podGap(w) {
        return 0.85 / Math.max(1, w.stats.mag - w.reloadFrom);
    },
    podRoll(w) {
        return Math.min(0.12, this.podGap(w) * 0.6);
    },
    podQueue(w, k, r) {
        let q = k;
        const roll = this.podRoll(w);
        for (let j = 0; j < k; j++) {
            const a = this.podWindow(w, j)[0];
            q -= WeaponKit.e('inOutSine', r, a + 0.05, a + 0.05 + roll);
        }
        return q;
    },

    pose(w, dt) {
        const P = w.parts;
        const K = WeaponKit;
        const f = w.fireT;
        const r = w.reloadT;
        P.m.glow.emissiveIntensity = 1 + Math.sin(w.time * 3.2) * 0.3;
        P.m.inner.emissiveIntensity = 0.35 + 0.15 * Math.sin(w.time * 2.1);

        w.data.jiggle.update(dt);

        const charging = w.state === 'charge';
        const c = charging ? w.data.charge : 0;
        const ce = K.ease.outQuad(c);
        const lastC = w.fireT < 0.5 && w.lastMode === 'charged' ? w.data.lastCharge * (1 - K.seg(w.fireT, 0, 0.5)) : 0;
        P.m.bell.emissiveIntensity = 0.08 + ce * 2.2 + lastC * 2 + (c >= 1 ? Math.sin(w.time * 30) * 0.4 : 0);
        P.gauge.forEach((o, i) => {
            const lit = K.seg(c, i / 5, (i + 1) / 5);
            o.scale.multiplyScalar(0.45 + lit * 0.75 + (c >= 1 ? Math.sin(w.time * 18 + i) * 0.2 : 0));
        });
        if (charging) {
            const tremble = c * c * 0.012;
            P.chamber.scale.multiplyScalar(1 + ce * 0.2 + Math.sin(w.time * 47) * tremble);
            P.pump.position.z += K.e('outCubic', w.actT, 0, 0.3) * 0.07;
            P.lid.rotation.x += ce * 0.12 + Math.max(0, Math.sin(w.time * 23)) * 0.05 * c;
            P.model.position.z += ce * 0.025;
            P.model.rotation.x += ce * 0.05;
            P.model.rotation.z += Math.sin(w.time * 41) * tremble * 0.8;
            P.model.position.x += Math.sin(w.time * 53) * tremble * 0.2;
        }

        if (f < 0.7) {
            const sq = K.hump(f, 0, 0.14) * 0.2;
            P.chamber.scale.y *= 1 - sq;
            P.chamber.scale.x *= 1 + sq * 0.45;
            P.chamber.scale.z *= 1 + sq * 0.3;
            P.lid.rotation.x += K.hump(f, 0, 0.1) * 0.25;
            const rack = K.e('outCubic', f, 0.24, 0.36) - K.e('inOutCubic', f, 0.4, 0.56);
            P.pump.position.z += rack * 0.075;
            P.model.rotation.z += rack * 0.13;
            P.model.rotation.x += rack * 0.05;
            P.model.position.y -= rack * 0.012;
        }

        P.pods.forEach((pod, i) => {
            pod.visible = i < w.ammo;
        });

        if (r >= 0) {
            const tilt = K.e('outCubic', r, 0, 0.32) * (1 - K.e('inOutCubic', r, 1.75, 2.15));
            P.model.rotation.z += tilt * 0.45;
            P.model.rotation.x += tilt * 0.38;
            P.model.rotation.y += tilt * 0.12;
            P.model.position.x -= tilt * 0.1;
            P.model.position.y += tilt * 0.01;

            const open = K.e('outBack', r, 0.12, 0.38) * (1 - K.e('inCubic', r, 1.48, 1.6));
            P.lid.rotation.x += open * 2.55;
            const slam = K.hump(r, 1.6, 1.78);
            P.chamber.scale.y *= 1 - slam * 0.12;
            P.chamber.scale.x *= 1 + slam * 0.06;
            if (w.atAct(1.6)) {
                w.data.jiggle.kick(7);
            }

            P.model.updateMatrix();
            P.chamber.updateMatrix();
            const toChamber = w.data.m4.multiplyMatrices(P.model.matrix, P.chamber.matrix).invert();
            const from = w.data.podFrom.copy(P.podSlots[0]).applyMatrix4(toChamber);
            const at = w.data.podAt;
            const cs = P.chamber.scale;
            const round = w.data.podRound.set(0.7 / cs.x, 0.7 / cs.y, 0.7 / cs.z);
            const missing = w.stats.mag - w.reloadFrom;
            for (let k = 0; k < missing; k++) {
                const pod = P.pods[w.reloadFrom + k];
                const [a, z] = this.podWindow(w, k);
                const p = K.seg(r, a, z);
                const grow = K.ease.outBack(K.seg(r, 0.36 + k * 0.025, 0.5 + k * 0.025));
                pod.visible = grow > 0;
                const rest = pod.userData.rest.p;
                if (pod.visible && r < a) {
                    const q = Math.min(P.podSlots.length - 1, this.podQueue(w, k, r));
                    const i = Math.floor(q);
                    at.copy(P.podSlots[i]).lerp(P.podSlots[Math.min(i + 1, P.podSlots.length - 1)], q - i).applyMatrix4(toChamber);
                    pod.position.copy(at);
                    pod.scale.copy(round).multiplyScalar(Math.max(0.001, grow));
                } else if (pod.visible && p < 1) {
                    const e = K.ease.outQuad(p);
                    pod.position.set(
                        K.lerp(from.x, rest.x, e),
                        K.lerp(from.y, rest.y, e) + Math.sin(e * Math.PI) * 0.2,
                        K.lerp(from.z, rest.z, e)
                    );
                    pod.scale.lerpVectors(round, pod.userData.rest.s, e);
                } else if (p >= 1) {
                    const pop = K.hump(r, z, z + 0.12);
                    pod.scale.multiplyScalar(1 + pop * 0.35);
                }
            }

            const rack = K.e('outCubic', r, 1.82, 1.94) - K.e('inOutCubic', r, 1.98, 2.14);
            P.pump.position.z += rack * 0.075;
            P.model.rotation.z += rack * 0.1;
        }
    },

    handPose(w, H) {
        const K = WeaponKit;
        if (w.state === 'charge') {
            H.left.squeeze(w.data.charge * 0.25);
        }
        const r = w.reloadT;
        if (r < 0) {
            return;
        }
        H.left.track(r, [[0.0, 0.13, 'lidL'], [0.3, 0.46, 'flick'], [1.36, 1.48, 'lidTop'], [1.64, 1.8, 'pump']]);
        const flicking = K.seg(r, 0.3, 0.46) * (1 - K.seg(r, 1.36, 1.48));
        H.left.bend('inner', 0.3 * flicking);
        const missing = w.stats.mag - w.reloadFrom;
        const relax = this.podRoll(w);
        for (let k = 0; k < missing; k++) {
            const a = this.podWindow(w, k)[0];
            const snap = K.e('outQuad', r, a - 0.01, a + 0.04) * (1 - K.e('inOutSine', r, a + 0.05, a + 0.05 + relax));
            H.left.bend('thumb', -1.0 * snap);
        }
        H.left.nudge(0, -0.014 * K.hump(r, 1.46, 1.62), 0);
    },

    effects(w, dt) {
        const P = w.parts;
        const fx = w.fx;
        const K = WeaponKit;
        const glow = this.color;

        const charging = w.state === 'charge';
        const c = charging ? w.data.charge : 0;
        const wisps = fx.rate('wisp', 2.5 + c * 25, dt);
        for (let i = 0; i < wisps; i++) {
            const v = P.vents[(Math.random() * P.vents.length) | 0];
            const p = w.localPos(v, [0, 0.002, 0]);
            const out = w.localPos(v, [0, 0.03, 0]).sub(p).normalize();
            fx.emit({ pos: p, vel: out.multiplyScalar(K.rand(0.05, 0.12)).add(new THREE.Vector3(0, 0.05, 0)), life: K.rand(0.6, 1.1), size: 0.003, sizeEnd: 0.012, color: 0xdfe8c0, additive: false, opacity: 0.35, drag: 1.5, gravity: -0.08 });
        }
        if (charging) {
            P.bells.forEach((bell, k) => {
                const bp = w.localPos(bell, null, w.data.bellPos[k]);
                const n = fx.rate('suck' + k, 20 + c * 70, dt);
                for (let i = 0; i < n; i++) {
                    const pos = bp.clone().add(K.sphereDir().multiplyScalar(K.rand(0.06, 0.16))).add(new THREE.Vector3(0, 0, -0.06));
                    fx.emit({ pos, vel: K.sphereDir().multiplyScalar(0.05), attract: bp, pull: 3 + c * 4, swirl: k ? 3 : -3, life: 0.8, size: K.rand(0.003, 0.006), sizeEnd: 0.001, color: Math.random() < 0.7 ? glow : 0xffffff, drag: 1.2, fadeIn: 0.1 });
                }
            });
            if (c >= 1) {
                const n = fx.rate('crackle', 18, dt);
                for (let i = 0; i < n; i++) {
                    const p = w.localPos(P.chamber, K.sphereDir().multiplyScalar(0.09).toArray());
                    fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.5), life: 0.15, size: 0.003, color: 0xffffff, drag: 4, stretch: 0.03 });
                }
            }
        }

        if (w.atFire(0)) {
            const charged = w.lastMode === 'charged' ? w.data.lastCharge : 0;
            const o = w.worldPos(P.muzzle);
            const d = w.worldDir(P.muzzle);
            if (charged > 0.3) {
                for (let i = 0; i < 3; i++) {
                    fx.emit({ world: true, shape: 'ring', pos: o, dir: d, vel: d.clone().multiplyScalar(2 + i * 1.5), life: 0.25 + i * 0.05, size: 0.04, sizeEnd: 0.2 + charged * 0.15 - i * 0.04, color: i ? glow : 0xffffff, opacity: 0.85 });
                }
                for (let i = 0; i < 20; i++) {
                    fx.emit({ world: true, pos: o, vel: K.cone(d, 0.9).multiplyScalar(K.rand(1, 4)), life: K.rand(0.3, 0.6), size: 0.006, sizeEnd: 0, color: 0xffffff, drag: 3, stretch: 0.02 });
                }
            }
            for (let i = 0; i < 26; i++) {
                fx.emit({
                    world: true, pos: o, vel: K.cone(d, 0.28).multiplyScalar(K.rand(2.5, 6)),
                    life: K.rand(0.3, 0.6), size: K.rand(0.008, 0.014), sizeEnd: 0.002, color: glow, drag: 2.6, stretch: 0.01
                });
            }
            for (let i = 0; i < 7; i++) {
                fx.emit({
                    world: true, pos: o, vel: K.cone(d, 0.5).multiplyScalar(K.rand(0.6, 1.8)),
                    life: K.rand(0.6, 1.0), size: 0.025, sizeEnd: K.rand(0.07, 0.11), color: 0xc9d9a0,
                    additive: false, opacity: 0.4, drag: 3.5, gravity: -0.25, fadeIn: 0.05
                });
            }
            fx.emit({ world: true, shape: 'ring', pos: o, dir: d, vel: d.clone().multiplyScalar(1.5), life: 0.2, size: 0.03, sizeEnd: 0.14, color: glow, opacity: 0.8 });
        }
        if (w.atFire(0.33)) {
            const p = w.localPos(P.chamber, [0.07, 0.03, 0]);
            fx.emit({ pos: p, vel: new THREE.Vector3(1.3, 1.1, 0.5), life: 0.8, size: 0.013, sizeEnd: 0.011, color: 0x7e6440, additive: false, gravity: 6, drag: 0.4 });
            for (let i = 0; i < 4; i++) {
                fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.3).add(new THREE.Vector3(0.4, 0.3, 0)), life: 0.5, size: 0.004, color: glow, drag: 2 });
            }
        }

        const r = w.reloadT;
        if (r < 0) {
            return;
        }
        if (w.atAct(0.16)) {
            const p = w.localPos(P.chamber, [0, 0.07, 0]);
            for (let i = 0; i < 10; i++) {
                fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.25).add(new THREE.Vector3(0, 0.25, 0)), life: 0.6, size: 0.006, sizeEnd: 0.02, color: 0xd9d0b0, additive: false, opacity: 0.5, drag: 3 });
            }
        }
        const missing = w.stats.mag - w.reloadFrom;
        for (let k = 0; k < missing; k++) {
            const pod = P.pods[w.reloadFrom + k];
            const [a, z] = this.podWindow(w, k);
            if (w.atAct(a)) {
                for (let i = 0; i < 6; i++) {
                    fx.emit({ pos: P.podSlots[0], vel: K.sphereDir().multiplyScalar(0.2).add(new THREE.Vector3(0.25, 0.45, -0.1)), life: 0.3, size: 0.004, color: glow, drag: 3 });
                }
            }
            if (r > a && r < z) {
                const n = fx.rate('trail' + k, 90, dt);
                for (let i = 0; i < n; i++) {
                    fx.emit({ pos: w.localPos(pod), vel: K.sphereDir().multiplyScalar(0.05), life: 0.3, size: 0.006, sizeEnd: 0, color: glow, drag: 1 });
                }
            }
            if (w.atAct(z)) {
                const p = w.localPos(pod);
                for (let i = 0; i < 8; i++) {
                    fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.35).add(new THREE.Vector3(0, 0.2, 0)), life: 0.35, size: 0.004, color: glow, drag: 3 });
                }
            }
        }
        if (w.atAct(1.6)) {
            const c = w.localPos(P.chamber, [0, 0.05, 0]);
            for (let i = 0; i < 18; i++) {
                const a = (i / 18) * Math.PI * 2;
                fx.emit({
                    pos: c, vel: new THREE.Vector3(Math.cos(a) * 0.5, K.rand(0.05, 0.25), Math.sin(a) * 0.5),
                    life: 0.7, size: 0.006, sizeEnd: 0.026, color: 0xdcd3b4, additive: false, opacity: 0.55, drag: 4.5
                });
            }
        }
    }
});
