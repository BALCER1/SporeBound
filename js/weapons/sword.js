// Twin swords: two short blades, one in each hand, light enough to run with.
//   LMB   wide slashes, right and left hand in turn, as long as it is held. Everyone in the arc is hit.
//   RMB   both blades cut across each other and send out an X that flies through enemies (each hit once)
//         until a wall.
// Every hit makes the enemy bleed (`bleed`, Enemies.bleed). Moving is a little faster with them in hand (`moveSpeed`).
// Fire modes: `swingL` (the right hand, cutting to the left), `swingR` (the left hand) and `wave`. A
// teammate's copy plays them from the fire events. The X and the streak of each slash are one flat
// picture, media/weapons/fx/slash.png.
Weapons.register('sword', MeleeKit.def({
    name: 'Twin Swords',
    altName: 'X slash',
    about: { kind: 'Melee', main: 'Fast slashes that bleed, and you run faster', alt: 'an X that flies through enemies' },
    offset: [0, -0.21, -0.45],
    stats: {
        mag: 0, rate: 3.6, auto: true, damage: 26, pellets: 1, spread: 0, range: 3.0,
        hitDelay: 0.08, drawTime: 0.4,
        kick: { back: 0, up: 0.003, roll: 0.006 }
    },
    // The slash: arc in degrees, the most enemies one can hit, seconds the blade sticks in what it hit.
    swing: { arc: 130, maxTargets: 8, hitStop: 0.035 },
    // Every hit adds a stack (up to `max`): `dps` damage a second each, for `time` seconds after the
    // last hit, taken every `tick` seconds. Ignores armour; damage items raise it.
    bleed: { dps: 3, max: 5, time: 4, tick: 0.5 },
    // Movement speed while the swords are out.
    moveSpeed: 1.12,
    // cooldown: seconds, range: metres, speed: m/s, width / tall: metres across, and above and below its
    // middle that still hit, maxTargets: enemies one X can hit (a guest's message holds 24 at most),
    // recover: seconds before the next attack, buffer: seconds an early press is remembered, drop: metres
    // below the eye it is drawn, tilt / lean: radians each half leans back and to its side.
    wave: { damage: 60, cooldown: 4, range: 18, speed: 26, width: 3, tall: 0.9, maxTargets: 24, recover: 0.4, buffer: 0.4, drop: 0.2, tilt: 0.55, lean: 0.8 },
    // Highest damage per mode, also used by the co-op host to clamp guest shots.
    modeDamage: { wave: 60 },
    color: 0xcdd3ca,
    trailLen: 0.32,
    // Poses of the right blade on top of its place in the hand: [rot x, y, z, pos x, y, z, twist]
    // (order YXZ). Twist rolls the blade about its own length: 0 has the edge lead a cut. At rest it is rolled over, so
    // the edge points away from the player (-1.57 straight ahead, -3.14 straight out to the side).
    // The left blade mirrors them. A hand's cuts take turns: `wind` -> `end` from `cuts`, falling then
    // rising. `aside` is added while the other hand cuts, and the X goes `crossFrom` -> `crossTo` with
    // both at once.
    arcs: {
        rest: [-0.46, 0.1, 0.08, 0.02, -0.01, -0.03, -2.72],
        aside: [0.3, -0.3, -0.25, 0.09, -0.07, 0.1, 0],
        crossFrom: [0.35, -0.6, -1.0, 0.08, 0.2, 0.08, 0],
        crossTo: [-1.9, 1.0, 0.7, -0.16, -0.08, -0.22, 0]
    },
    cuts: [
        { wind: [-0.35, -1.35, -0.95, 0.14, 0.2, 0.06, 0], end: [-1.85, 1.45, 0.35, -0.42, -0.08, -0.2, 0], roll: 0.38 },
        { wind: [-1.75, -1.5, -0.3, 0.16, -0.05, 0.04, 0], end: [-1.05, 1.4, 0.7, -0.4, 0.17, -0.2, 0], roll: -0.3 }
    ],
    // The bright streak of a slash: metres across, where it hangs from the hands' middle, radians it
    // leans up toward the eye and sweeps to each side, seconds it shows.
    streak: { width: 1.8, at: [0, 0.05, -0.55], tilt: 0.48, sweep: 0.75, time: 0.2 },
    hands: { left: 'gripL', right: 'gripR' },

    // A pair of slim sabres: one clean curve of pale chitin each, the dull red edge on the outside of it, a small
    // guard and a red cord grip. Mirrored, so that each hand's cut leads with its edge.
    build(b) {
        const px = new PixelSkin(b, {
            texel: 0.0045,
            mats: {
                chitin: { ramp: [0x3d4643, 0x59645f, 0x77847c, 0x98a498, 0xbcc4b4], pat: 'steel' },
                edge: { ramp: [0x4e2a2c, 0x743c3b, 0x9a5450, 0xb87a70, 0xd2a496], base: 1 },
                horn: { ramp: [0x2f2a28, 0x473f3a, 0x62574c, 0x82766a, 0xa39785] },
                cord: { ramp: [0x351f22, 0x4e2c2d, 0x693c3a, 0x82514b, 0x9a6a60], pat: 'wrap' }
            }
        });
        const model = b.part(b.group());
        const blades = [];
        const turns = [];
        const tips = [];
        for (const side of [1, -1]) {
            const hold = b.part(b.group(model, [0.27 * side, 0, 0]));
            const g = b.part(b.group(hold));
            // Everything below has its edge toward +x: the left blade as it is, the right one turned round.
            const f = b.group(g, null, [0, side > 0 ? Math.PI : 0, 0]);
            // ---- grip, a pommel that hooks toward the edge
            px.prism([[0, -0.085, 0, 0.0135, 0.0155], [0, 0.05, 0, 0.0135, 0.0155]], 'cord', f, { cut: 0.4 });
            px.prism([[0, -0.08, 0, 0.015, 0.017], [0.003, -0.1, 0, 0.0165, 0.0175], [0.012, -0.116, 0, 0.012, 0.014]], 'horn', f, { cut: 0.4, axis: [0, -1, 0], ends: true });
            // ---- guard: a small plate and a collar the blade sits in
            px.prism([[0.002, 0.048, 0, 0.033, 0.024], [0.002, 0.06, 0, 0.033, 0.024]], 'horn', f, { cut: 0.5, ends: true, base: 1 });
            px.prism([[0, 0.06, 0, 0.0185, 0.0125], [0, 0.082, 0, 0.0175, 0.011]], 'horn', f, { cut: 0.4, ends: true, base: -1 });
            // ---- blade: a groove along the back, the edge ground to a bevel
            const rows = [];
            for (let i = 0; i <= 10; i++) {
                const t = i / 10;
                const mid = 0.085 * t - 0.16 * t * t;
                const half = t < 0.7 ? 0.0155 + 0.005 * t : 0.019 * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.7) / 0.3, 2)));
                // The point is on the back's line.
                const back = mid - 0.0155 - 0.005 * Math.min(t, 0.7);
                rows.push([0.07 + 0.44 * t, back, back + Math.max(0.0008, half * 2), 0.0085 - 0.0055 * t * t, back + half * 1.15]);
            }
            px.blade(rows, 'chitin', f, { draw: c => c.part === 'edge' && c.edge < 2 ? { mat: 'edge', step: c.edge ? 1 : 3 } : c.part === 'back' && c.edge === 2 && c.x > 4 && c.x < 62 ? -2 : 0 });
            tips.push(b.group(f, [-0.075, 0.49, 0]));
            b.grip(side > 0 ? 'gripR' : 'gripL', hold, [0, -0.01, 0], { fingers: [0, 0, -1], back: [side, 0, 0], around: 0.018, curl: 0.97 });
            blades.push(hold);
            turns.push(g);
        }
        px.finish(model);
        return { model, blades, turns, tips, muzzle: tips[0], m: { skin: px.skin() } };
    },

    // One streak per hand, hidden until it cuts.
    dress(w) {
        w.parts.streaks = [1, -1].map(() => {
            const s = this.wavePic();
            s.material = s.material.clone();
            s.rotation.order = 'YXZ';
            s.position.fromArray(this.streak.at);
            s.visible = false;
            w.parts.model.add(s);
            return s;
        });
    },

    init(w) {
        const d = w.data;
        d.combo = 0;
        d.lastSwing = -99;
        d.v = new THREE.Vector3();
        d.v2 = new THREE.Vector3();
        d.buffer = 0;       // an early right-click
        d.readyAt = 0;      // when the next X may go
        d.wave = null;
        // Per blade (right, left): the move it is in, how far into it, and the pose it started from.
        d.moves = w.parts.blades.map(() => ({ kind: '', t: 99, n: 0, cut: this.cuts[0], stop: 0, from: this.arcs.rest.slice(), pose: this.arcs.rest.slice() }));
        // Weapon.pose copies the rest rotation back every frame, order included.
        for (const g of w.parts.blades) {
            g.rotation.order = 'YXZ';
            g.userData.rest.r.order = 'YXZ';
            g.userData.prev.q.setFromEuler(g.rotation);
        }
    },

    now() {
        return performance.now() / 1000;
    },

    move() {
        return { scale: this.moveSpeed, noJump: false };
    },

    // Every move starts from wherever the blade is.
    onFire(w, side, o) {
        w.data.moves.forEach((M, i) => {
            if (o.mode === 'wave' || i === (o.mode === 'swingR' ? 1 : 0)) {
                M.kind = o.mode === 'wave' ? 'cross' : 'cut';
                M.t = 0;
                M.stop = 0;
                if (M.kind === 'cut') {
                    M.cut = this.cuts[M.n++ % this.cuts.length];
                }
                for (let k = 0; k < 7; k++) {
                    M.from[k] = M.pose[k];
                }
            }
        });
        // The whole view leans into it.
        const way = o.mode === 'wave' ? 0 : o.mode === 'swingR' ? -1 : 1;
        w.swayX.kick(-way * 2.6);
        w.recoilR.kick(way * 0.7);
        w.recoilZ.kick(way ? -0.5 : -1.2);
    },

    altPress(w) {
        if (!w.remote) {
            w.data.buffer = this.wave.buffer;
        }
    },

    // Runs on teammates' copies too, whose X flies here.
    altTick(w, dt, move) {
        const d = w.data;
        d.buffer -= dt;
        if (d.wave) {
            this.stepWave(w, dt);
        }
        if (w.remote || d.buffer <= 0 || w.state !== 'ready' || w.pending || w.cooldown > 0 || (move && move.sprinting) || this.now() < d.readyAt) {
            return;
        }
        d.buffer = 0;
        d.readyAt = this.now() + this.wave.cooldown;
        w.fire({ mode: 'wave', damage: this.wave.damage, cooldown: this.wave.recover });
    },

    cancel(w) {
        w.data.buffer = 0;
        for (const M of w.data.moves) {
            M.t = 99;
        }
        this.endWave(w);
    },

    // The blades connect: a slash hits everyone in its arc, the X leaves.
    onTrace(w, shot) {
        if (shot.mode === 'wave') {
            shot.hits = [];
            this.startWave(w, shot);
            return;
        }
        if (w.remote) {
            MeleeKit.base.onTrace.call(this, w, shot);
            return;
        }
        const H = Weapons.get('hammer');
        const first = shot.hits && shot.hits[0];
        shot.hits = H.swipeHits(w, shot, this.swing, this.stats.range * Twists.reach(this));
        if (shot.hits.length) {
            w.data.moves[shot.mode === 'swingR' ? 1 : 0].stop = this.swing.hitStop;
            Enemies.shake(0.16, shot.hits[0].point);
            for (const h of shot.hits) {
                this.gash(h.point, shot.mode === 'swingR' ? 1 : -1);
            }
        } else if (first && !H.enemyOf(first.object)) {
            H.scrape(w, first);
        }
    },

    // A spray of blood thrown along the cut.
    gash(point, way) {
        const K = WeaponKit;
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        for (let i = 0; i < 7; i++) {
            const v = K.sphereDir().multiplyScalar(0.7).addScaledVector(right, way * K.rand(1, 3.4));
            Blood.drop(point.x, point.y, point.z, v.x, v.y + K.rand(0.4, 1.6), v.z, K.rand(0.05, 0.11));
        }
    },

    // Host: every enemy a slash or the X hits, a guest's too, starts bleeding.
    struck(shot, e) {
        const base = this.modeDamage[shot.mode] || this.stats.damage;
        const B = this.bleed;
        Enemies.bleed(e, shot.by || Players.local, { dps: B.dps * shot.damage / base, max: B.max, time: B.time, tick: B.tick });
    },

    // ------------------------------------------------------------------ the flying X

    // The shared picture (also a sample for the loading screen's shader compile).
    wavePic() {
        return TwistKit.pic('weapons/fx/slash', 'add', 'floor');
    },

    // Leaves from the eye along the aim. The nearest wall is found once, at the start: enemies do not
    // stop it and rooms do not move.
    startWave(w, shot) {
        const d = w.data;
        const V = this.wave;
        this.endWave(w);
        if (!w.fx.worldParent) {
            return;
        }
        if (!d.waveMesh) {
            // Two of the pictures, one leaning each way.
            d.waveMesh = new THREE.Group();
            d.waveMesh.rotation.order = 'YXZ';
            d.waveMat = null;
            for (const side of [1, -1]) {
                const m = this.wavePic();
                m.material = d.waveMat || (d.waveMat = m.material.clone());
                m.rotation.set(V.tilt, 0, side * V.lean, 'ZXY');
                d.waveMesh.add(m);
            }
        }
        const wall = Weapons.get('pistols').wallAt(shot.origin, shot.aim, V.range);
        d.wave = {
            o: shot.origin.clone(), dir: shot.aim.clone(), s: 0, t: 0, wall: wall >= 0,
            far: wall >= 0 ? wall : V.range, hit: new Set()
        };
        w.fx.worldParent.add(d.waveMesh);
        this.drawWave(w);
    },

    endWave(w) {
        const d = w.data;
        d.wave = null;
        if (d.waveMesh && d.waveMesh.parent) {
            d.waveMesh.parent.remove(d.waveMesh);
        }
    },

    stepWave(w, dt) {
        const V = this.wave;
        const W = w.data.wave;
        const from = W.s;
        W.t += dt;
        W.s = Math.min(W.far, W.s + V.speed * dt);
        if (!w.remote) {
            const hits = [];
            for (const e of Enemies.list) {
                if (e.dead || e.friend || W.hit.has(e)) {
                    continue;
                }
                const h = this.waveHit(w, W, from, e);
                if (h) {
                    W.hit.add(e);
                    hits.push(h);
                }
            }
            if (hits.length) {
                w.reportHits(hits, { mode: 'wave', damage: V.damage, origin: W.o.clone(), aim: W.dir.clone() });
            }
        }
        if (W.s >= W.far) {
            if (W.wall) {
                this.waveBreak(w, W);
            }
            this.endWave(w);
            return;
        }
        this.drawWave(w);
    },

    // Does the slash cross this enemy between `from` and `W.s` metres out? Then a ray at it from just
    // in front finds the part it meets, at the slash's own height (walls between them block it).
    waveHit(w, W, from, e) {
        const p = w.data.v3 || (w.data.v3 = new THREE.Vector3());
        const at = p.set(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z).sub(W.o).dot(W.dir);
        const s = Math.max(from, Math.min(W.s, at));
        if (Math.abs(at - s) > e.radius + 0.2) {
            return null;
        }
        p.copy(W.o).addScaledVector(W.dir, s);
        if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > this.wave.width / 2 + e.radius || p.y < e.pos.y - this.wave.tall || p.y > e.pos.y + e.height + this.wave.tall) {
            return null;
        }
        const y = Math.max(e.pos.y + 0.15, Math.min(e.pos.y + e.height * 0.95, p.y));
        p.copy(W.o).addScaledVector(W.dir, Math.max(0, s - e.radius - 0.6));
        const H = Weapons.get('hammer');
        const to = new THREE.Vector3(e.pos.x, y, e.pos.z).sub(p);
        const len = to.length();
        return (len > 1e-3 && H.rayTo(p, to.multiplyScalar(1 / len), len + 0.6, e)) || H.losHit(w, p, e);
    },

    drawWave(w) {
        const V = this.wave;
        const W = w.data.wave;
        const m = w.data.waveMesh;
        const K = WeaponKit;
        // Opens as it leaves the blades and thins out over the last few metres.
        const k = K.e('outCubic', W.t, 0, 0.12);
        const left = W.wall ? 1 : K.clamp((W.far - W.s) / 4);
        m.position.copy(W.o).addScaledVector(W.dir, Math.max(0.8, W.s));
        m.position.y -= V.drop;
        m.rotation.set(Math.asin(K.clamp(W.dir.y, -1, 1)), Math.atan2(-W.dir.x, -W.dir.z), 0);
        m.scale.setScalar(V.width * (0.45 + 0.55 * k));
        w.data.waveMat.opacity = left;
        if (W.s > 2 && Math.random() < 0.6) {
            const side = K.rand(-0.5, 0.5) * V.width;
            const up = Math.random() < 0.5 ? side : -side;
            const pos = new THREE.Vector3(side * 0.7, up * 0.7, 0.1).applyQuaternion(m.quaternion).add(m.position);
            w.fx.emit({ world: true, pos, vel: K.sphereDir().multiplyScalar(0.4), life: K.rand(0.15, 0.35), size: 0.014, sizeEnd: 0, color: Math.random() < 0.5 ? 0xffffff : this.color, additive: true, opacity: 0.7, drag: 3 });
        }
    },

    // Breaks on a wall: bright splinters thrown back.
    waveBreak(w, W) {
        const K = WeaponKit;
        const at = W.o.clone().addScaledVector(W.dir, Math.max(0, W.far - 0.1));
        const right = new THREE.Vector3(-W.dir.z, 0, W.dir.x).normalize();
        for (let i = 0; i < 16; i++) {
            const side = K.rand(-0.35, 0.35) * this.wave.width;
            const pos = at.clone().addScaledVector(right, side);
            pos.y += i % 2 ? side : -side;
            const vel = K.sphereDir().multiplyScalar(1.6).addScaledVector(W.dir, -1.8);
            w.fx.emit({ world: true, pos, vel, life: K.rand(0.2, 0.45), size: 0.03, sizeEnd: 0, color: i % 3 ? this.color : 0xffffff, additive: true, opacity: 0.8, drag: 3, gravity: 4 });
        }
    },

    dispose(w) {
        this.endWave(w);
        if (w.data.waveMesh) {
            w.data.waveMat.dispose();
            w.data.waveMesh = null;
        }
        for (const s of w.parts.streaks) {
            s.parent.remove(s);
            s.material.dispose();
        }
    },

    // ------------------------------------------------------------------ co-op (host)

    maxHits(mode) {
        return mode === 'wave' ? this.wave.maxTargets : this.swing.maxTargets;
    },

    // Host check of a guest's attack against the swords' own numbers. Returns the hits to keep, or null
    // to drop it. An X comes as one message when it leaves (no hits) and one per hit.
    validate(shot, hits, by) {
        const now = this.now();
        const N = by.swordNet || (by.swordNet = { cut: -99, wave: null });
        const rate = Items.modFor(Items.party[by.id], 'rate', 'sword') * Twists.maxRate();
        if (shot.mode === 'wave') {
            const V = this.wave;
            if (!hits.length) {
                if (!shot.aim || (N.wave && now - N.wave.t < V.cooldown * 0.85)) {
                    return null;
                }
                N.wave = { t: now, o: shot.origin.clone(), dir: shot.aim.clone(), hit: new Set() };
                return hits;
            }
            const W = N.wave;
            if (!W || now - W.t > V.range / V.speed + 1.5) {
                return null;
            }
            shot.origin.copy(W.o);
            return hits.filter(h => {
                const e = Enemies.get(h[0]);
                if (!e || e.dead || W.hit.has(e.id) || !this.onPath(W, e)) {
                    return false;
                }
                W.hit.add(e.id);
                return true;
            });
        }
        if (now - N.cut < 0.55 / (this.stats.rate * rate)) {
            return null;
        }
        const keep = Weapons.get('hammer').keepArc(shot, hits, by, this.swing, this.stats.range * Twists.reach(this));
        if (keep) {
            N.cut = now;
        }
        return keep;
    },

    // Was this enemy in the way of a guest's X (with some slack), with no wall before it?
    onPath(W, e) {
        const V = this.wave;
        const to = new THREE.Vector3(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z).sub(W.o);
        const s = Math.max(0, Math.min(V.range + 1, to.dot(W.dir)));
        const p = W.o.clone().addScaledVector(W.dir, s);
        if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > V.width / 2 + e.radius + 1 || Math.abs(to.y - (p.y - W.o.y)) > e.height / 2 + 1.3) {
            return false;
        }
        const wall = Weapons.get('pistols').wallAt(W.o, W.dir, s);
        return wall < 0 || wall > s - e.radius - 1;
    },

    // ------------------------------------------------------------------ animation and HUD

    // One blade's pose, for the right hand; `other` is what the left one is doing and the other way round.
    // A snap back, a sweep that is fastest as it connects, a long follow-through, then home.
    bladePose(w, M, other) {
        const K = WeaponKit;
        const A = this.arcs;
        const H = w.stats.hitDelay;
        const cross = M.kind === 'cross';
        const long = cross ? this.wave.recover : 2 / w.stats.rate;
        const aside = other.kind === 'cut' ? K.hump(other.t, 0, 1.6 / w.stats.rate) : 0;
        const start = cross ? A.crossFrom : M.cut.wind;
        const end = cross ? A.crossTo : M.cut.end;
        const a = K.e('outCubic', M.t, 0, 0.05);
        const b = K.e('inOutCubic', M.t, 0.02, H + 0.08);
        const r = K.e('inOutCubic', M.t, H + 0.17, long);
        for (let i = 0; i < 7; i++) {
            let v = A.rest[i] + A.aside[i] * aside;
            if (M.t < long) {
                v = K.lerp(K.lerp(K.lerp(M.from[i], start[i], a), end[i], b), v, r);
            }
            M.pose[i] = v;
        }
        return M.pose;
    },

    pose(w, dt) {
        const moves = w.data.moves;
        moves.forEach((M, i) => {
            const p = this.bladePose(w, M, moves[1 - i]);
            const s = i ? -1 : 1;
            const g = w.parts.blades[i];
            g.rotation.x += p[0];
            g.rotation.y += p[1] * s;
            g.rotation.z += p[2] * s;
            g.position.x += p[3] * s;
            g.position.y += p[4];
            g.position.z += p[5];
            w.parts.turns[i].rotation.y += p[6] * s;
            this.drawStreak(w, M, w.parts.streaks[i], s);
        });
        for (const M of moves) {
            // Sticking in what it hit: the hand all but stops, the next slash is not delayed.
            const held = Math.min(dt, M.stop);
            M.stop -= held;
            M.t += dt - held * 0.9;
        }
    },

    // The streak sweeps across with the blade, widening, and fades behind it.
    drawStreak(w, M, m, s) {
        const K = WeaponKit;
        const S = this.streak;
        const t = M.t - w.stats.hitDelay * 0.5;
        m.visible = M.kind === 'cut' && t > 0 && t < S.time;
        if (!m.visible) {
            return;
        }
        const k = K.e('outCubic', t, 0, S.time * 0.6);
        m.rotation.set(S.tilt, s * K.lerp(-S.sweep, S.sweep * 0.5, k), s * M.cut.roll);
        m.scale.set(S.width * K.lerp(0.45, 1.1, k), 1, S.width * K.lerp(0.7, 1.05, k));
        m.material.opacity = 0.9 * (1 - K.e('inOutSine', t, S.time * 0.35, S.time));
    },

    handPose(w, H) {
        const hd = w.stats.hitDelay;
        w.data.moves.forEach((M, i) => {
            (i ? H.left : H.right).squeeze(0.2 * WeaponKit.hump(M.t, 0, hd + 0.2));
        });
    },

    effects(w, dt) {
        const K = WeaponKit;
        const hd = w.stats.hitDelay;
        w.data.moves.forEach((M, i) => {
            const cross = M.kind === 'cross';
            if (M.t < hd * 0.4 || M.t > hd + 0.12) {
                return;
            }
            const n = w.fx.rate('trail' + i, cross ? 220 : 170, dt);
            for (let k = 0; k < n; k++) {
                const p = w.localPos(w.parts.tips[i], [0, -K.rand(0, this.trailLen), 0]);
                w.fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.05), life: K.rand(0.15, 0.32), size: 0.006, sizeEnd: 0.001, color: k % 3 ? this.color : 0xffffff, additive: true, opacity: 0.55, drag: 4 });
            }
        });
    },

    waveLeft(w) {
        return Math.max(0, w.data.readyAt - this.now());
    },

    meter(w) {
        return 1 - this.waveLeft(w) / this.wave.cooldown;
    },

    status(w) {
        const left = this.waveLeft(w);
        return left > 0 ? 'X slash ' + Math.ceil(left) + 's' : 'X slash ready';
    }
}));
