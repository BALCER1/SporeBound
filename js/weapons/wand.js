// Coilspark Wand: a long two-pronged fork on a short grip that sparks jump across, right hand only.
//   LMB   held: sparks that bend a little toward an enemy near the crosshair and jump on to two more.
//   RMB   blink: a short hop along the floor the way you look, through enemies but not through walls.
// The marks on its prongs light up from the bottom, as many as there is mana left. Mana, sparks, chains and blinks: js/magic.js.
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
    color: 0x9dbfcc,
    hands: { right: 'grip' },
    rest: [-0.62, 0.12, 0.06, 0, 0, 0],
    moves: {
        spark: [[0.05, [-1.12, 0.05, 0.02, -0.01, 0.015, -0.07], 'outCubic'], [0.3, null]],
        blink: [[0.07, [-0.1, 0.3, 0.5, 0.03, -0.09, 0.08], 'outCubic'], [0.18, [-1.0, -0.1, -0.2, -0.02, 0.03, -0.1]], [0.45, null]]
    },

    // The prongs: how far from the middle, half as thick, from what height to what height, pixels (metres).
    FORK: { x: 0.0385, r: 0.01125, y0: 0.142, y1: 0.395, tip: 0.372, px: 0.0045 },
    // The marks up each prong, three pixels wide and five tall (rows from the top), one pair per step of mana.
    MARKS: ['..x.x.x...x.x..', 'x..x..xxx..x..x', '.x..x.x.x.x..x.', 'x.x.x..x..x..x.', '.x.x.x.x.x...x.', 'x...x...x.x.x..'],
    // Their light: the core's colour and the halo's, pixels the halo reaches past a mark.
    NEON: { core: 0xd2f8ff, halo: 0x0a7dff, reach: 4 },

    // Two long square prongs of dark silver with slanted ends, on a dark iron yoke with a pair of horns curling down
    // over a short leather grip and a round pommel. A little copper coil round its neck. The marks on the prongs are
    // live: neon blue, as many as there is mana left.
    build(b) {
        const F = this.FORK;
        const T = F.px;
        const px = new PixelSkin(b, {
            texel: T,
            mats: {
                silver: { ramp: [0x1c242b, 0x2c373f, 0x414e57, 0x5d6b73, 0x828f94], pat: 'steel' },
                iron: { ramp: [0x25282c, 0x393e43, 0x51585c, 0x6d7576, 0x8d9593] },
                copper: { ramp: [0x4d342b, 0x6e4c3e, 0x906755, 0xad8572, 0xc6a695] },
                leather: { ramp: [0x2c1f1d, 0x432e2a, 0x5b403a, 0x74564e, 0x8e6f65], pat: 'wrap' }
            }
        });
        const m = { skin: px.skin(), glow: b.glow('glow', 0x10303a, 1, { emissive: this.NEON.core }) };
        const model = b.part(b.group());
        const up = [0, 1, 0];
        // ---- pommel: a thick disc with a copper middle, a nub under it
        const oct = { cut: 0.58, ends: true };
        px.prism([[0, -0.117, 0.0085, 0.0205, 0.0205], [0, -0.117, -0.0085, 0.0205, 0.0205]], 'iron', model, oct);
        px.prism([[0, -0.117, 0.011, 0.0105, 0.0105], [0, -0.117, -0.011, 0.0105, 0.0105]], 'copper', model, oct);
        px.prism([[0, -0.134, 0, 0.0085, 0.0075], [0, -0.148, 0, 0.0045, 0.0045]], 'iron', model, { cut: 0.4, axis: [0, -1, 0], ends: true });
        // ---- grip
        px.prism([[0, -0.098, 0, 0.011, 0.011], [0, -0.05, 0, 0.0155, 0.0155], [0, 0.0, 0, 0.0155, 0.0155], [0, 0.045, 0, 0.0115, 0.0115]], 'leather', model, { cut: 0.5 });
        for (const y of [-0.097, 0.043]) {
            px.prism([[0, y, 0, 0.0155, 0.0145], [0, y + 0.011, 0, 0.0155, 0.0145]], 'iron', model, { cut: 0.5, axis: up, ends: true });
        }
        // ---- neck with the coil, horns, yoke
        px.prism([[0, 0.05, 0, 0.0085, 0.0085], [0, 0.112, 0, 0.0085, 0.0085]], 'iron', model, { cut: 0.4, base: -1 });
        for (let i = 0; i < 3; i++) {
            const y = 0.0595 + i * 0.0085;
            px.prism([[0, y, 0, 0.0145, 0.0145], [0, y + 0.0055, 0, 0.0145, 0.0145]], 'copper', model, { cut: 0.58, axis: up, ends: true, base: i % 2 });
        }
        for (const s of [1, -1]) {
            px.bar([[s * 0.004, 0.092, 0], [s * 0.03, 0.1, 0.002], [s * 0.052, 0.088, 0.003], [s * 0.063, 0.064, 0.003], [s * 0.062, 0.036, 0.002]], 0.0078, 0.0012, 'iron', model, { sides: 4, ends: [false, true] });
            px.bar([[0, 0.106, 0], [s * 0.02, 0.107, 0], [s * 0.04, 0.119, 0], [s * F.x, 0.137, 0]], 0.0095, 0.0085, 'iron', model, { sides: 6 });
            px.prism([[s * F.x, 0.131, 0, 0.0155, 0.0155], [s * F.x, 0.147, 0, 0.0155, 0.0155]], 'copper', model, { cut: 0.3, axis: up, ends: true });
            // ---- the prong, its end cut on a slant; the marks' dark beds are drawn on it
            const bed = c => c.side === 1 || c.side === 3 ? this.mark(c.side === 1 ? 4 - c.y : c.y, c.x) ? { step: 0 } : 0 : 0;
            px.prism([[s * F.x, F.y0, 0, F.r, F.r], [s * F.x, F.y1 - 0.016, 0, F.r, F.r], [s * (F.x + F.r * 0.9), F.y1, 0, F.r * 0.1, F.r]], 'silver', model, { axis: up, ends: true, draw: bed });
        }
        px.prism([[0, 0.112, 0, 0.0085, 0.0075], [0, 0.126, 0, 0.006, 0.006], [0, 0.145, 0, 0.0008, 0.0008]], 'iron', model, { cut: 0.3, axis: up, base: 1 });
        // ---- the lit marks, a pair per step
        const lit = this.MARKS.map((x, n) => b.part(b.mesh(this.marks(n), m.glow, model)));
        const tip = b.group(model, [0, F.tip, 0]);
        b.grip('grip', model, [0, -0.015, 0], { fingers: [-0.15, 0.55, -0.82], back: [1, 0.1, -0.1], around: 0.016, curl: 1 });
        px.finish(model);
        return { model, tip, muzzle: tip, lit, m };
    },

    // Whether the pixel in column `i` (0-4 across a prong) and row `j` (up from its foot) belongs to a mark.
    mark(i, j) {
        const n = Math.floor((j - 3) / 8);
        const row = 4 - (j - 3 - n * 8);
        return i > 0 && i < 4 && n >= 0 && n < this.MARKS.length && row >= 0 && this.MARKS[n][row * 3 + i - 1] === 'x';
    },

    // Mark `n` as squares lying just on both flats of both prongs.
    marks(n) {
        const F = this.FORK;
        const T = F.px;
        const pos = [];
        for (let j = 3 + n * 8; j < 8 + n * 8; j++) {
            for (let i = 1; i < 4; i++) {
                if (this.mark(i, j)) {
                    for (const s of [1, -1]) {
                        const [x0, y0] = [s * F.x - F.r + i * T, F.y0 + j * T];
                        for (const z of [F.r + 0.0006, -F.r - 0.0006]) {
                            const q = [[x0, y0, z], [x0 + T, y0, z], [x0 + T, y0 + T, z], [x0, y0 + T, z]];
                            for (const k of z > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
                                pos.push(...q[k]);
                            }
                        }
                    }
                }
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        return g;
    },

    // The halo round every mark: one soft picture of them all, kept for the session, and a square of it over each mark.
    // The squares are in the marks' order, so `pose` can draw as many as are lit.
    halo() {
        const F = this.FORK;
        const E = this.NEON.reach;
        const [cw, ch, n] = [3 + 2 * E, 5 + 2 * E, this.MARKS.length];
        if (!this._halo) {
            const canvas = document.createElement('canvas');
            canvas.width = cw * n;
            canvas.height = ch;
            const ctx = canvas.getContext('2d');
            for (let x = 0; x < cw * n; x++) {
                for (let y = 0; y < ch; y++) {
                    let sum = 0;
                    [...this.MARKS[Math.floor(x / cw)]].forEach((q, i) => {
                        const d = Math.hypot(x % cw - E - i % 3, y - E - Math.floor(i / 3));
                        sum += q === 'x' ? 0.3 * Math.pow(Math.max(0, 1 - d / (E + 0.6)), 2) : 0;
                    });
                    const v = Math.round(255 * Math.min(1, sum));
                    ctx.fillStyle = `rgb(${v},${v},${v})`;
                    ctx.fillRect(x, y, 1, 1);
                }
            }
            this._halo = new THREE.CanvasTexture(canvas);
            this._halo.magFilter = THREE.NearestFilter;
            this._halo.minFilter = THREE.LinearFilter;
            this._halo.generateMipmaps = false;
        }
        const [pos, uv] = [[], []];
        for (let k = 0; k < n; k++) {
            const y = F.y0 + (5.5 + k * 8) * F.px;
            const [w, h] = [cw * F.px / 2, ch * F.px / 2];
            for (const s of [1, -1]) {
                for (const z of [1, -1]) {
                    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
                        pos.push(s * F.x + a * w * z, y + b * h, z * (F.r + 0.0014));
                        uv.push((k + (a * z + 1) / 2) / n, (b + 1) / 2);
                    }
                }
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this._halo, color: this.NEON.halo, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    },

    // Pictures: a flicker of light between the ends and arcs that jump across the fork (`arcs`).
    dress(w) {
        const P = w.parts;
        P.star = TwistKit.pic('weapons/fx/spark', 'add', 'face');
        P.arcs = [0, 1, 2, 3].map(() => TwistKit.pic('weapons/fx/bolt', 'add', 'face'));
        P.halo = this.halo();
        P.model.add(P.star, ...P.arcs, P.halo);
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
        const P = w.parts;
        const burst = Math.max(0, 1 - w.fireT / 0.15);
        P.m.glow.emissiveIntensity = flick + 0.5 * burst;
        let lit = 0;
        P.lit.forEach((o, i) => {
            o.visible = k > (i + 0.25) / P.lit.length;
            lit += o.visible ? 1 : 0;
        });
        P.halo.visible = lit > 0;
        P.halo.geometry.setDrawRange(0, lit * 24);
        P.halo.material.opacity = Math.min(1, 0.8 * flick + 0.3 * burst);
        this.arcs(w, k);
    },

    // 0..1: how much mana is left (a teammate's is not known here).
    charge(w) {
        return w.remote ? 0.7 : Magic.free() ? 1 : Magic.mana / CONFIG.magic.mana;
    },

    // Short arcs that jump from prong to prong and are gone again, the last one off the ends. More of them with more
    // mana and after a cast.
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
                const F = this.FORK;
                const side = i % 2 ? 1 : -1;
                if (i < 3) {
                    const y = K.rand(0.18, F.y1 - 0.02);
                    q.a.set(side * (F.x - F.r), y, 0);
                    q.b.set(-side * (F.x - F.r), K.clamp(y + K.rand(-0.04, 0.05), 0.16, F.y1), 0);
                } else {
                    q.a.set(side * F.x, F.y1, 0);
                    q.b.copy(K.sphereDir()).multiplyScalar(K.rand(0.05, 0.11) * (1 + 0.6 * hot));
                    q.b.y = Math.abs(q.b.y);
                    q.b.add(q.a);
                }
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
        // Sparks fly off the ends and out of the gap, and fall.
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
