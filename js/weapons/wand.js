// Coilspark Wand: a crooked wooden wand with a turned handle, wound with copper wire that
// spits sparks, right hand only.
//   LMB   held: sparks that bend a little toward an enemy near the crosshair and jump on to two more.
//   RMB   blink: a short hop along the floor the way you look, through enemies but not through walls.
// One wire glows as brightly as there is mana left. Mana, sparks, chains and blinks: js/magic.js.
Weapons.register('wand', Magic.def({
    name: 'Coilspark Wand',
    altName: 'Blink',
    about: { kind: 'Magic', main: 'Sparks that jump between enemies', alt: 'blink forward' },
    offset: [0.25, -0.19, -0.54],
    stats: {
        mag: 0, rate: 3, auto: true, damage: 22, pellets: 1, spread: 0, range: 20, drawTime: 0.35,
        kick: { back: 0.012, up: 0.012, roll: 0.01 }
    },
    main: 'spark',
    cost: { spark: 4, blink: 25 },
    // Highest damage per mode, also used by the co-op host to clamp guest shots.
    modeDamage: { spark: 22, blink: 0 },
    // speed: m/s, range: metres, cone: degrees round the crosshair in which it looks for a target,
    // turn: how fast it curves (rad/s), hit: metres it may miss a body by, size: metres it is drawn.
    spark: { damage: 22, speed: 30, range: 20, cone: 5, turn: 0.9, hit: 0.18, size: 0.5 },
    // range: metres at most, least: less room than this and nothing happens, drop: the highest step down it
    // follows, cooldown: seconds, stretch: degrees the view opens for `stretchTime` seconds.
    blink: { range: 6, least: 0.7, drop: 0.6, cooldown: 1.5, stretch: 16, stretchTime: 0.24 },
    altEvery: 1.5,
    altSprint: true,
    noise: 22,
    color: 0x7cc8ff,
    hands: { right: 'grip' },
    rest: [-0.62, 0.12, 0.06, 0, 0, 0],
    moves: {
        spark: [[0.05, [-1.12, 0.05, 0.02, -0.01, 0.015, -0.07], 'outCubic'], [0.3, null]],
        blink: [[0.07, [-0.1, 0.3, 0.5, 0.03, -0.09, 0.08], 'outCubic'], [0.18, [-1.0, -0.1, -0.2, -0.02, 0.03, -0.1]], [0.45, null]]
    },

    // The shaft: its middle line, a little crooked like the twig it was, and its thickness, by height.
    bend(y) {
        return [0.0035 * Math.sin(y * 21 - 1.9), 0.003 * Math.sin(y * 27 - 2.6)];
    },
    thick(y) {
        return 0.0108 - 0.0068 * (y - 0.09) / 0.28;
    },

    // A crooked walnut wand with a carved handle and a bone pommel, bound in copper wire. One of the wires
    // is live. Pictures: media/weapons/skin/wand.png.
    build(b) {
        const low = b.lod === 'potato';
        const skin = b.skin();
        const m = { skin, glow: b.glow('glow', 0x8fd4ff, 0.8, { emissive: 0x2f9bff }) };
        const model = b.part(b.group());
        const turned = (pts, band, u, seg = 12) => b.paint(b.lathe(pts, skin, model, null, null, { seg }), band, { swap: true, u: [0, u], fold: 2 });
        // ---- handle: carved in vines, between a bone knob and a copper collar
        turned([[0.0005, -0.127], [0.008, -0.124], [0.0145, -0.114], [0.0135, -0.103], [0.0092, -0.094]], 'bone', 0.2, 10);
        turned([[0.0092, -0.094], [0.0142, -0.084], [0.0172, -0.05], [0.0172, -0.012], [0.0152, 0.03], [0.0112, 0.056]], 'carved', 0.9, 14);
        turned([[0.0112, 0.055], [0.0178, 0.06], [0.0178, 0.069], [0.0125, 0.0725], [0.0158, 0.078], [0.0158, 0.086], [0.0105, 0.092]], 'copper', 0.2, 12);
        // ---- shaft, with knots where twigs once were
        const line = [];
        for (let i = 0; i <= 9; i++) {
            const y = 0.085 + 0.287 * i / 9;
            const [x, z] = this.bend(y);
            const r = this.thick(y);
            line.push([x, y, z, r, r]);
        }
        b.loft(line, 'walnut', model, { rows: 11, radial: 8, ends: true });
        for (const [y, a] of [[0.165, 0.7], [0.235, 3.6], [0.3, 1.9]]) {
            const [x, z] = this.bend(y);
            const r = this.thick(y);
            b.root([[x, y - 0.012, z], [x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x + Math.cos(a) * r * 2.3, y + 0.013, z + Math.sin(a) * r * 2.3]], r * 0.8, r * 0.42, model, { band: 'walnut', seg: 4, radial: 5 });
        }
        // ---- wire: `turns` round the shaft from one height to another, lying on the wood
        const wind = (y0, y1, turns, off, r, live, ends = []) => {
            const pts = [];
            const n = Math.ceil(turns * 8);
            for (let i = 0; i <= n; i++) {
                const y = y0 + (y1 - y0) * i / n;
                const a = off + i / 8 * Math.PI * 2;
                const [x, z] = this.bend(y);
                const R = this.thick(y) + r * 0.7;
                pts.push([x + Math.cos(a) * R, y, z + Math.sin(a) * R]);
            }
            // The same number of pieces a turn at every quality, or it would cut through the wood.
            const seg = (turns + ends.length * 0.5) * (low ? 5 : 8) * 1000 / b.n(1000);
            if (live) {
                delete b.tube(pts.concat(ends), r, r, m.glow, model, { seg, radial: 4 }).userData.tube;
            } else {
                b.root(pts.concat(ends), r, r, model, { band: 'copper', seg, radial: 4 });
            }
        };
        // A tight binding above the collar is a painted sleeve; the same wire goes on up the shaft.
        const [bx, bz] = this.bend(0.112);
        b.loft([[bx, 0.095, bz, 0.0118, 0.0118], [bx, 0.098, bz, 0.014, 0.014], [bx, 0.126, bz, 0.0132, 0.0132], [bx, 0.129, bz, 0.011, 0.011]], 'copper', model, { rows: 4, radial: 10, u: 0.35 });
        wind(0.128, 0.335, 5.5, 0, 0.0021, false);
        wind(0.335, 0.356, low ? 2 : 3.5, Math.PI, 0.0021, false, [[-0.014, 0.366, 0.004], [-0.02, 0.382, 0.002]]);
        wind(0.13, 0.334, 5.5, Math.PI, 0.0016, true);                       // the live one: as bright as there is mana
        b.root([[0.0125, 0.1, 0], [0.026, 0.088, 0.006], [0.031, 0.068, 0.002], [0.025, 0.055, -0.004]], 0.0024, 0.0018, model, { band: 'copper', seg: 7, radial: 4 });
        // ---- a charm on a thread
        const charm = b.part(b.group(model, [0, 0.057, 0.0135]));
        b.bit('charm', 0.02, charm, null, [0, 0.35, 0], { hang: true });
        const [tx, tz] = this.bend(0.372);
        const tip = b.group(model, [tx, 0.372, tz]);
        b.grip('grip', model, [0, -0.015, 0], { fingers: [-0.15, 0.55, -0.82], back: [1, 0.1, -0.1], around: 0.016, curl: 1 });
        b.bake(model, low ? 0.6 : 1);
        return { model, tip, charm, muzzle: tip, m };
    },

    // Pictures: a flicker of light on the tip and arcs that jump off the wire (`arcs`).
    dress(w) {
        const P = w.parts;
        P.star = TwistKit.pic('weapons/fx/spark', 'add', 'face');
        P.arcs = [0, 1, 2, 3].map(() => TwistKit.pic('weapons/fx/bolt', 'add', 'face'));
        P.model.add(P.star, ...P.arcs);
    },

    initExtra(w) {
        Object.assign(w.data, { ax: new THREE.Vector3(), ay: new THREE.Vector3(), az: new THREE.Vector3(), am: new THREE.Matrix4() });
    },

    now() {
        return performance.now() / 1000;
    },

    launch(w, shot, first) {
        if (shot.mode === 'blink') {
            // A teammate's: where they stood until now (`Avatar`). The local player's own is in `altCast`.
            if (w.remote && w.data.was) {
                Magic.blinkFx(w.data.was);
            }
            return;
        }
        Magic.spark(w, shot, this.spark, first);
    },

    altCast(w) {
        const d = w.data;
        if (this.now() < (d.readyAt || 0)) {
            return;
        }
        d.buffer = 0;
        if (!Magic.can(this.cost.blink)) {
            Magic.refuse();
            return;
        }
        const to = Magic.blinkTo(this.blink);
        if (!to) {
            return;
        }
        d.readyAt = this.now() + this.blink.cooldown;
        w.fire({ mode: 'blink', cooldown: 0.2 });
        Magic.blink(to);
    },

    // Host: the lightning goes on from whoever a spark hit.
    landed(shot, e, point) {
        if (shot.mode === 'spark') {
            Magic.chain(shot, e, point);
        }
    },

    // Co-op, host. A spark leaves in one message and reports its one hit in another.
    check(shot, hits, by, N) {
        const now = this.now();
        const S = this.spark;
        if (shot.mode !== 'spark') {
            return [];
        }
        N.sparks = N.sparks.filter(p => now - p.t < S.range / S.speed + 1.5);
        if (!hits.length) {
            N.sparks.push({ t: now, o: shot.origin.clone(), dir: shot.aim.clone() });
            return hits;
        }
        return Magic.matchHit(N.sparks, shot, hits, S, 0.75);
    },

    pose(w) {
        Magic.lay(w, Magic.poseAt(w, this.rest, this.moves[w.lastMode], w.fireT, w.data.pose));
        const k = this.charge(w);
        const flick = 0.9 + 0.1 * Math.sin(w.time * 31) * Math.sin(w.time * 17);
        w.parts.m.glow.emissiveIntensity = (0.05 + 0.75 * k) * flick + 1.2 * Math.max(0, 1 - w.fireT / 0.15);
        w.parts.m.glow.color.setHex(0x8fd4ff).multiplyScalar(0.2 + 0.6 * k);
        this.arcs(w, k);
    },

    // 0..1: how much mana is left (a teammate's is not known here).
    charge(w) {
        return w.remote ? 0.7 : Magic.free() ? 1 : Magic.mana / CONFIG.magic.mana;
    },

    // Short arcs that jump off the wire and are gone again, more of them with more mana and after a cast.
    // They lie in the model's space and turn their flat side to the camera.
    arcs(w, k) {
        const K = WeaponKit;
        const P = w.parts;
        const d = w.data;
        const eye = P.model.worldToLocal(d.v2.copy(camera.position));
        const hot = Math.max(0, 1 - w.fireT / 0.25);
        const list = d.arcs || (d.arcs = P.arcs.map(() => ({ end: 0, next: 0, a: new THREE.Vector3(), b: new THREE.Vector3(), wide: 0 })));
        list.forEach((q, i) => {
            if (w.time > q.next) {
                q.end = w.time + K.rand(0.05, 0.12);
                q.next = q.end + K.rand(0.05, 0.6) * (1 - 0.85 * hot) / (0.3 + k);
                const y = i ? K.rand(0.13, 0.37) : 0.372;
                const [x, z] = this.bend(y);
                q.a.set(x, y, z);
                q.b.copy(K.sphereDir()).multiplyScalar(K.rand(0.05, 0.11) * (1 + 0.6 * hot));
                q.b.y = Math.abs(q.b.y);
                q.b.add(q.a);
                q.wide = K.rand(0.02, 0.034);
            }
            const o = P.arcs[i];
            o.visible = w.time < q.end;
            if (o.visible) {
                const y = d.ay.copy(q.b).sub(q.a);
                const len = y.length();
                const x = d.ax.crossVectors(y, d.az.copy(eye).sub(q.a)).normalize();
                d.az.crossVectors(x, y).normalize();
                d.am.makeBasis(x, y.multiplyScalar(1 / len), d.az);
                o.quaternion.setFromRotationMatrix(d.am);
                o.position.copy(q.a).add(q.b).multiplyScalar(0.5);
                o.scale.set(q.wide, len, 1);
            }
        });
        const s = (0.025 + 0.035 * k) * K.rand(0.8, 1.2) + 0.06 * hot;
        P.star.position.copy(P.tip.position);
        P.star.scale.set(s, s, 1);
        P.star.quaternion.setFromUnitVectors(d.az.set(0, 0, 1), d.ay.copy(eye).sub(P.tip.position).normalize());
    },

    handPose(w, H) {
        H.left.hide();
        H.right.squeeze(0.25 * WeaponKit.hump(w.fireT, 0, 0.2));
    },

    effects(w, dt) {
        const K = WeaponKit;
        // Sparks fly off the tip and the wire, and fall.
        const n = w.fx.rate('idle', w.fireT < 0.15 ? 150 : 10 + 14 * this.charge(w), dt);
        for (let i = 0; i < n; i++) {
            const up = Math.random() < 0.6 ? 0 : K.rand(0, 0.24);
            const p = w.localPos(w.parts.tip, [0, -up, 0]);
            w.fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(K.rand(0.15, 0.55)), life: K.rand(0.15, 0.45), size: K.rand(0.002, 0.0042), sizeEnd: 0.0008, color: i % 3 ? this.color : 0xffffff, additive: true, opacity: 0.95, drag: 1.5, gravity: 1.1 });
        }
    },

    left(w) {
        return Math.max(0, (w.data.readyAt || 0) - this.now());
    },

    meter(w) {
        return 1 - this.left(w) / this.blink.cooldown;
    },

    status(w) {
        const left = this.left(w);
        return left > 0 ? 'Blink ' + Math.ceil(left) + 's' : 'Blink ready';
    }
}));
