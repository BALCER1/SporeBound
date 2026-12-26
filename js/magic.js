// What the magic weapons share: the player's mana and its bar, casting, and every spell that lives on
// after the cast (sparks, chain lightning, root waves, curse rings, blinks). Numbers for all of them are in
// `CONFIG.magic`, a weapon's own numbers in its def (js/weapons/wand.js, js/weapons/staff.js).
//
// A weapon built with `Magic.def({...})` has no ammo. Its def adds
//   cost: { mode: mana }      what each fire mode takes (`w.fire({ mode })`)
//   main: 'mode'              the left click's mode
//   altCast(w)                the right click, once the weapon is ready for it
//   launch(w, shot)           the spell leaves (every client; `w.remote` = a teammate's copy)
//   check(shot, hits, by, N)  co-op: the host looks at a guest's cast or hits
//
// Who does what: the caster's own client flies its sparks and waves and finds what they hit (like every
// weapon). The host does the damage, the chain, the root and the curse rings. Teammates' copies only
// fly the pictures. Everything is drawn from flat pictures (media/weapons/fx/), one draw call each.
const Magic = {
    mana: 100,
    group: null,
    kit: null,
    sparks: [],
    waves: [],
    bolts: [],
    rings: [],          // { owner, pos, left }: the host's own list, mirrored on guests (`rg`)
    syncT: 0,
    tickT: 0,
    kickT: 9,           // seconds since the local player's last blink
    noT: -9,            // when the bar last flashed red
    color: new THREE.Color(0x7cc8ff),
    thorn: new THREE.Color(0xb58cff),
    el: null,

    init() {
        this.group = new THREE.Group();
        this.group.name = 'magic';
        scene.add(this.group);
        this._v = new THREE.Vector3();
        this._v2 = new THREE.Vector3();
        this._x = new THREE.Vector3();
        this._y = new THREE.Vector3();
        this._z = new THREE.Vector3();
        this._m = new THREE.Matrix4();
        this.probe = { def: { radius: 0.08 }, scale: 1, pos: null };
        this.makeHud();
        Net.on('rg', msg => this.applyRings(msg));
        Sfx.preload(Sfx.group('magic-'));
    },

    // The pictures. Made behind the first loading screen, which compiles their shaders.
    boards() {
        if (!this.kit) {
            const b = (name, how, kind, max) => TwistKit.board('weapons/fx/' + name, how, kind, max, this.group);
            this.kit = {
                spark: b('spark', 'add', 'face', 256),
                bolt: b('bolt', 'add', 'face', 128),
                spike: b('root-spike', 'cut', 'plant', 640),
                earth: b('earth', 'cut', 'plant', 400),
                vine: b('vines', 'cut', 'plant', 160),
                ring: b('curse-ring', 'soft', 'floor', CONFIG.maxPlayers)
            };
        }
        return this.kit;
    },

    // ------------------------------------------------------------------ mana

    fill() {
        this.mana = CONFIG.magic.mana;
    },

    // Endless ammo (a room twist): spells cost nothing.
    free() {
        return Twists.is('endless');
    },

    can(cost) {
        return this.free() || this.mana >= cost;
    },

    spend(cost) {
        if (!this.free()) {
            this.mana = Math.max(0, this.mana - cost);
        }
    },

    // A cast there is no mana for: the bar flashes, nothing else happens.
    refuse() {
        const now = performance.now() / 1000;
        if (now - this.noT < 0.45) {
            return;
        }
        this.noT = now;
        this.el.box.classList.remove('no');
        void this.el.box.offsetWidth;       // restarts the animation
        this.el.box.classList.add('no');
        Sfx.clip('magic-empty', null, { gain: 0.5 });
    },

    makeHud() {
        const box = document.createElement('div');
        box.id = 'mana';
        box.hidden = true;
        box.innerHTML = '<span>Mana</span><i><b></b></i><em></em>';
        Arsenal.hudEl.prepend(box);
        this.el = { box, fill: box.querySelector('b'), num: box.querySelector('em') };
    },

    // Only writes what changed.
    drawHud() {
        const E = this.el;
        const show = !!(Arsenal.current && Arsenal.current.magic);
        if (E.shown !== show) {
            E.shown = show;
            E.box.hidden = !show;
        }
        if (!show) {
            return;
        }
        const free = this.free();
        const k = free ? 1 : Math.round(200 * this.mana / CONFIG.magic.mana) / 200;
        if (E.k !== k) {
            E.k = k;
            E.fill.style.transform = 'scaleX(' + k + ')';
        }
        const text = free ? '\u221e' : String(Math.floor(this.mana));
        if (E.text !== text) {
            E.text = text;
            E.num.textContent = text;
        }
    },

    // ------------------------------------------------------------------ the shared weapon def

    base: {
        magic: true,
        noise: 20,
        sprintYaw: 0.3,
        // Seconds an early right click is remembered.
        altBuffer: 0.3,

        init(w) {
            const d = w.data;
            d.v2 = new THREE.Vector3();     // the hammer's line of sight test needs it
            d.buffer = 0;
            d.castT = 99;
            d.pose = [0, 0, 0, 0, 0, 0];
            // Weapon.pose copies the rest rotation back every frame, order included.
            const m = w.parts.model;
            m.rotation.order = 'YXZ';
            m.userData.rest.r.order = 'YXZ';
            m.userData.prev.q.setFromEuler(m.rotation);
            if (this.initExtra) {
                this.initExtra(w);
            }
        },

        fireOpts() {
            return { mode: this.main };
        },

        canFire(w) {
            if (w.remote || Magic.can(this.cost[this.main])) {
                return true;
            }
            Magic.refuse();
            return false;
        },

        onFire(w, side, o) {
            if (!w.remote) {
                Magic.spend(this.cost[o.mode] || 0);
            }
        },

        altPress(w) {
            if (!w.remote) {
                w.data.buffer = this.altBuffer;
            }
        },

        altTick(w, dt, move) {
            const d = w.data;
            d.buffer -= dt;
            if (w.remote || d.buffer <= 0 || w.state !== 'ready' || w.pending || w.cooldown > 0 || (move && move.sprinting && !this.altSprint)) {
                return;
            }
            this.altCast(w);
        },

        cancel(w) {
            w.data.buffer = 0;
        },

        // The spell finds its own targets, not the crosshair's trace.
        onTrace(w, shot) {
            const first = shot.hits && shot.hits[0];
            shot.hits = [];
            this.launch(w, shot, first);
        },

        maxHits() {
            return 24;
        },

        // Shots leave from where the player was when they cast, so a hit may come from far off. `check`
        // only takes hits that match a cast it has seen.
        originReach: 80,

        // Co-op, host: a guest's cast (no hits), or what one of its spells ran into.
        validate(shot, hits, by) {
            if (!shot.aim || this.cost[shot.mode] === undefined) {
                return null;
            }
            const N = Magic.netOf(by);
            if (!hits.length) {
                const rate = (shot.mode === this.main ? this.stats.rate : 1 / this.altEvery) * Items.modFor(Items.party[by.id], 'rate', shot.weapon) * Twists.maxRate();
                const cost = Magic.free() || Twists.is('roulette') ? 0 : this.cost[shot.mode];
                // Enough mana, give or take `slack` for messages that bunch up. (Weapon roulette refills it on
                // every swap, which the host does not see.)
                if (shot.origin.distanceTo(by.eye) > 9 || N.mana + CONFIG.magic.slack < cost || !Magic.pace(N, shot.weapon + shot.mode, rate)) {
                    return null;
                }
                N.mana -= cost;
            }
            return this.check(shot, hits, by, N);
        }
    },

    def(o) {
        return Object.assign({}, this.base, o);
    },

    // Pose of a magic weapon's model for this frame: `rest`, with a cast's moves [seconds, pose] laid over it.
    poseAt(w, rest, keys, t, out) {
        const K = WeaponKit;
        let from = rest;
        let t0 = 0;
        for (let i = 0; i < 6; i++) {
            out[i] = rest[i];
        }
        if (!keys || t >= keys[keys.length - 1][0]) {
            return out;
        }
        for (const [t1, pose, ease] of keys) {
            const to = pose || rest;
            if (t < t1) {
                const k = K.e(ease || 'inOutCubic', t, t0, t1);
                for (let i = 0; i < 6; i++) {
                    out[i] = K.lerp(from[i], to[i], k);
                }
                return out;
            }
            from = to;
            t0 = t1;
        }
        return out;
    },

    lay(w, p) {
        const m = w.parts.model;
        m.rotation.x += p[0];
        m.rotation.y += p[1];
        m.rotation.z += p[2];
        m.position.x += p[3];
        m.position.y += p[4];
        m.position.z += p[5];
    },

    // ------------------------------------------------------------------ helpers

    // Giant bullets (a room twist) makes sparks and waves wider.
    big() {
        return Twists.is('giant') ? Twists.fx('giant').magic : 1;
    },

    // Nothing solid between two points, leaving out the last `end` metres.
    clear(a, b, end = 0) {
        const p = this._v2;
        const len = a.distanceTo(b) - end;
        for (let s = 0.2; s < len; s += 0.3) {
            p.copy(b).sub(a).normalize().multiplyScalar(s).add(a);
            if (Enemies.hits(p, 0.04, 0.04)) {
                return false;
            }
        }
        return true;
    },

    // The enemy nearest to the line of sight, within `cone` radians and `far` metres, in the open.
    pick(from, dir, cone, far) {
        const found = [];
        const v = this._v;
        for (const e of Enemies.list) {
            if (e.dead || e.friend || e.immune) {
                continue;
            }
            v.set(e.pos.x, e.pos.y + e.height * 0.55, e.pos.z).sub(from);
            const d = v.length();
            if (d < 0.05 || d > far + e.radius) {
                continue;
            }
            const a = Math.acos(clampN(v.dot(dir) / d, -1, 1));
            if (a < cone) {
                found.push({ e, a });
            }
        }
        found.sort((x, y) => x.a - y.a);
        const at = new THREE.Vector3();
        const hit = found.find(({ e }) => this.clear(from, at.set(e.pos.x, e.pos.y + e.height * 0.55, e.pos.z), e.radius + 0.2));
        return hit ? hit.e : null;
    },

    // The way a wave runs: along the floor, whatever the pitch of the view.
    flatDir(aim, yaw, out = new THREE.Vector3()) {
        out.set(aim.x, 0, aim.z);
        if (out.lengthSq() < 1e-6) {
            out.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        }
        return out.normalize();
    },

    // ------------------------------------------------------------------ sparks (wand)

    // `S`: the def's `spark` numbers. It flies from the eye, so it goes where the crosshair is; the
    // picture starts at the wand's tip and joins it. `first`: what the crosshair is on.
    spark(w, shot, S, first) {
        const H = Weapons.get('hammer');
        const p = {
            w, S, o: shot.origin.clone(), aim: shot.aim.clone(), pos: shot.origin.clone(), dir: shot.aim.clone(),
            off: shot.muzzle.clone().sub(shot.origin), t: 0, s: 0, damage: shot.damage, target: null, y: 0, trail: [], size: S.size * this.big()
        };
        const on = first && H.enemyOf(first.object);
        if (on && !on.friend) {
            // Aimed right at someone: it goes for the very spot (a head stays a head shot).
            p.target = on;
            p.y = first.point.y - on.pos.y;
        } else {
            this.seek(p);
        }
        this.sparks.push(p);
    },

    seek(p) {
        p.target = this.pick(p.pos, p.dir, p.S.cone * Math.PI / 180, p.S.range - p.s);
        p.y = p.target ? p.target.height * 0.55 : 0;
    },

    stepSpark(p, dt) {
        const S = p.S;
        const v = this._v;
        p.t += dt;
        if (p.target && !p.target.dead) {
            const e = p.target;
            v.set(e.pos.x, e.pos.y + p.y, e.pos.z).sub(p.pos).normalize();
            const a = Math.acos(clampN(v.dot(p.dir), -1, 1));
            if (a > Math.PI * 0.6) {
                p.target = null;        // flew past it
            } else if (a > 1e-3) {
                p.dir.lerp(v, Math.min(1, S.turn * dt / a)).normalize();
            }
        }
        p.trail.unshift(this.sparkAt(p, new THREE.Vector3()));
        p.trail.length = Math.min(p.trail.length, 6);
        let left = Math.min(S.speed * dt, S.range - p.s);
        while (left > 1e-4) {
            const step = Math.min(0.35, left);
            left -= step;
            p.s += step;
            p.pos.addScaledVector(p.dir, step);
            this.probe.pos = p.pos;
            const e = this.touching(p);
            if (e && this.sparkHit(p, e)) {
                return false;
            }
            if (EnemyShots.hitRoom(this.probe)) {
                this.crackle(p.pos, 2, 0.5);
                Enemies.fx.burst(p.pos, 6, this.color, 2.5, 0.35, {});
                return false;
            }
        }
        return p.s < S.range - 1e-3;
    },

    // Where it is drawn: the way from the wand's tip closes in the first moments.
    sparkAt(p, out) {
        return out.copy(p.pos).addScaledVector(p.off, 1 - WeaponKit.e('outQuad', p.t, 0, 0.22));
    },

    touching(p) {
        const r = p.S.hit * this.big();
        for (const e of Enemies.list) {
            if (!e.dead && !e.friend && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < e.radius + r &&
                p.pos.y > e.pos.y - r && p.pos.y < e.pos.y + e.height + r) {
                return e;
            }
        }
        return null;
    },

    sparkHit(p, e) {
        const H = Weapons.get('hammer');
        const from = p.pos.clone().addScaledVector(p.dir, -0.6);
        let hit = H.rayTo(from, p.dir, e.radius * 2 + 1.6, e);
        if (!hit) {
            // Between its limbs, or a near miss: whatever part of it is closest to the aim.
            const to = new THREE.Vector3(e.pos.x, e.pos.y + (e === p.target ? p.y : e.height * 0.55), e.pos.z).sub(from);
            const len = to.length();
            hit = (len > 1e-3 && H.rayTo(from, to.multiplyScalar(1 / len), len + 0.6, e)) || H.losHit(p.w, from, e);
        }
        if (!hit) {
            return false;
        }
        this.crackle(hit.point, 3, 0.7);
        Enemies.fx.burst(hit.point, 8, this.color, 3, 0.4, {});
        if (!p.w.remote) {
            p.w.reportHits([hit], { mode: 'spark', damage: p.S.damage, origin: p.o, aim: p.aim });
        }
        return true;
    },

    // ------------------------------------------------------------------ chain lightning (host)

    // From an enemy a spark has just hit on to the nearest others, each for a share of the damage. No enemy twice.
    chain(shot, e, point) {
        const C = CONFIG.magic.chain;
        const done = new Set([e]);
        const by = shot.by || Players.local;
        const pts = [point.clone()];
        const mid = o => new THREE.Vector3(o.pos.x, o.pos.y + o.height * 0.55, o.pos.z);
        let from = mid(e);
        const hits = [];
        for (let i = 0; i < C.jumps; i++) {
            let best = null;
            let bestD = C.reach;
            for (const o of Enemies.list) {
                if (o.dead || o.friend || o.immune || done.has(o)) {
                    continue;
                }
                const at = mid(o);
                const d = at.distanceTo(from) - o.radius;
                if (d < bestD && this.clear(from, at, o.radius + 0.2)) {
                    best = o;
                    bestD = d;
                }
            }
            if (!best) {
                break;
            }
            done.add(best);
            hits.push([best, from]);
            from = mid(best);
            pts.push(from);
        }
        if (!hits.length) {
            return;
        }
        const r = v => Math.round(v * 100) / 100;
        Enemies.emit(['l'].concat(...pts.map(p => [r(p.x), r(p.y), r(p.z)])));
        this.showChain(pts);
        for (const [o, src] of hits) {
            Twists.strike(o, shot.damage * C.share, by, src);
        }
    },

    showChain(pts) {
        for (let i = 1; i < pts.length; i++) {
            this.bolt(pts[i - 1], pts[i], 0.5, 0.24);
            this.crackle(pts[i], 2, 0.6);
        }
        Sfx.clip('magic-chain', pts[0], { gain: 0.6, gap: 0.05, rate: 0.95 + Math.random() * 0.1 });
    },

    bolt(a, b, width, dur) {
        if (this.bolts.length < 120) {
            this.bolts.push({ a: a.clone(), b: b.clone(), width, dur, t: 0, flip: Math.random() * 9 });
        }
    },

    // A few short arcs round a point.
    crackle(p, n, size) {
        for (let i = 0; i < n; i++) {
            const d = WeaponKit.sphereDir().multiplyScalar(size * (0.6 + 0.6 * Math.random()));
            this.bolt(this._v2.copy(p).addScaledVector(d, -0.35).clone(), this._v2.copy(p).addScaledVector(d, 0.65).clone(), size * 0.28, 0.12 + Math.random() * 0.1);
        }
    },

    // ------------------------------------------------------------------ root wave (staff)

    // The floor a wave runs over: points every `STEP` metres. It climbs and goes down stairs, and ends at
    // a wall or a drop.
    STEP: 0.25,
    path(o, dir, len) {
        const p = new THREE.Vector3();
        let y = Enemies.floorAt(o.x, o.y - 1, o.z);
        const pts = [];
        const R = CONFIG.magic.wave;
        for (let s = 0; s <= len + 1e-6; s += this.STEP) {
            const x = o.x + dir.x * s;
            const z = o.z + dir.z * s;
            // (floorAt finds floors up to 0.35 m above the height it is given.)
            const ny = Enemies.floorAt(x, y + R.climb - 0.35, z);
            if (ny < y - R.drop || Enemies.hits(p.set(x, ny + R.climb + 0.02, z), 0.08, 0.4)) {
                break;
            }
            y = ny;
            pts.push(y);
        }
        return pts;
    },

    // The ground a wave tears open: a cone from the caster's feet, `W.arc` degrees wide, as a fan of
    // paths. Each ends at its own wall or drop.
    fan(o, dir, W) {
        const arc = W.arc * this.big() * Math.PI / 180;
        const n = Math.ceil(arc / 0.14);
        const mid = Math.atan2(dir.x, dir.z);
        const rays = [];
        for (let i = 0; i < n; i++) {
            const a = mid + ((i + 0.5) / n - 0.5) * arc;
            const d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
            const pts = this.path(o, d, W.length);
            rays.push({ dir: d, pts, far: Math.max(0, pts.length - 1) * this.STEP });
        }
        // `gap`: how much of the cone a path stands for on either side, per metre along it.
        return { W, o, dir, arc, mid, rays, gap: Math.tan(arc / n / 2), far: Math.max(...rays.map(r => r.far)) };
    },

    wave(w, shot, W) {
        this.waves.push(Object.assign(this.fan(shot.origin.clone(), shot.aim.clone(), W), { w, s: 0, t: 0, hit: new Set(), spikes: [], dust: 0 }));
    },

    stepWave(v, dt) {
        const W = v.W;
        const was = v.s;
        v.t += dt;
        v.s = Math.min(v.far, v.s + W.speed * dt);
        this.grow(v, was);
        if (!v.w.remote && was < v.far) {
            const hits = [];
            for (const e of Enemies.list) {
                const r = !e.dead && !e.friend && !v.hit.has(e) && this.inWave(v, e, was, v.s, 0);
                if (r) {
                    const from = this.wavePoint(v, r, clampN(this.along(v, r, e) - e.radius - 0.5, 0, r.far));
                    const hit = Weapons.get('hammer').losHit(v.w, from, e);
                    if (hit) {
                        v.hit.add(e);
                        hits.push(hit);
                    }
                }
            }
            if (hits.length) {
                v.w.reportHits(hits, { mode: 'wave', damage: v.w.stats.damage, origin: v.o, aim: v.dir });
            }
        }
        for (let i = v.spikes.length - 1; i >= 0; i--) {
            if ((v.spikes[i].t += dt) > W.stay) {
                v.spikes.splice(i, 1);
            }
        }
        return v.s < v.far || v.spikes.length > 0;
    },

    // Roots break out of the floor behind the front, row after row, each an arc round the caster. They lean
    // outward and get taller toward the end, and come up from right to left like the staff's swing.
    grow(v, was) {
        const K = WeaponKit;
        const row = 0.85;
        for (let s = Math.max(1.2, Math.ceil(was / row) * row); s < v.s; s += row) {
            const n = Math.max(2, Math.round(v.arc * s / 0.8));
            for (let i = 0; i < n; i++) {
                const k = clampN((i + 0.5 + K.rand(-0.3, 0.3)) / n, 0, 0.999);
                const ray = v.rays[Math.floor(k * v.rays.length)];
                const d = s + K.rand(-0.2, 0.2);
                if (d > ray.far) {
                    continue;
                }
                const a = v.mid + (k - 0.5) * v.arc;
                const x = Math.sin(a);
                const z = Math.cos(a);
                v.spikes.push({
                    x: v.o.x + x * d, y: ray.pts[Math.floor(d / this.STEP)], z: v.o.z + z * d, t: -0.08 * k - K.rand(0, 0.03),
                    h: K.lerp(0.6, 1.75, s / v.W.length) * K.rand(0.75, 1.15), yaw: Math.atan2(-z, x) + K.rand(-0.5, 0.5), lean: K.rand(0.35, 0.7),
                    earth: K.rand(0.7, 1.2)
                });
            }
        }
        if (v.s - v.dust > 1.5) {
            v.dust = v.s;
            GroundFX.init();
            for (const at of [0.15, 0.5, 0.85]) {
                const ray = v.rays[Math.floor(at * v.rays.length)];
                if (v.s > ray.far) {
                    continue;
                }
                const p = this.wavePoint(v, ray, v.s);
                const fl = GroundFX.sample(p.x, p.y, p.z, 1.5);
                if (fl.hit) {
                    GroundFX.scuff(fl.point, fl.color, 4);
                    for (let i = 0; i < 3; i++) {
                        GroundFX.spawnChunk(fl.point, this._v2.copy(ray.dir).multiplyScalar(K.rand(0.5, 2.5)).add(K.sphereDir()).setY(K.rand(2.5, 4.5)), K.rand(0.05, 0.12), fl.color, 0);
                    }
                }
            }
        }
    },

    along(v, r, e) {
        return (e.pos.x - v.o.x) * r.dir.x + (e.pos.z - v.o.z) * r.dir.z;
    },

    wavePoint(v, r, s) {
        return new THREE.Vector3(v.o.x + r.dir.x * s, (r.pts.length ? r.pts[Math.floor(s / this.STEP)] : v.o.y - 1.6) + 0.8, v.o.z + r.dir.z * s);
    },

    // The path of a wave that reaches this enemy while its front goes from `a` to `b` metres, or null.
    // `slack`: metres of doubt for a guest's report.
    inWave(v, e, a, b, slack) {
        const R = e.radius + slack;
        let best = null;
        let near = Infinity;
        for (const r of v.rays) {
            const s = this.along(v, r, e);
            if (!r.pts.length || a > r.far || s < a - R || s > Math.min(b, r.far) + R) {
                continue;
            }
            const side = Math.abs((e.pos.x - v.o.x) * -r.dir.z + (e.pos.z - v.o.z) * r.dir.x) - Math.max(0, s) * v.gap;
            const y = r.pts[Math.floor(clampN(s, 0, r.far) / this.STEP)];
            if (side < R && side < near && e.pos.y < y + v.W.tall + slack && e.pos.y + e.height > y - 0.3 - slack) {
                best = r;
                near = side;
            }
        }
        return best;
    },

    // Host: the thorns hold on to whoever the wave hit (`CONFIG.magic.root`).
    root(e) {
        const R = CONFIG.magic.root;
        const k = R.move[e.type];
        if (e.dead || e.friend || k === undefined) {
            return;
        }
        Enemies.slow(e, 'root', k, 1, R.time);
        this.showRoot(e, R.time);
        Enemies.emit(['r', e.id, R.time]);
    },

    showRoot(e, time) {
        e.rootT = Enemies.time + time;
    },

    // ------------------------------------------------------------------ curse rings (staff, host)

    // Where a ring lands: on the floor under whatever the crosshair is on, `far` metres away at most.
    landing(o, aim, far) {
        const H = Weapons.get('hammer');
        const ray = Arsenal.ray;
        ray.set(o, aim);
        ray.far = far;
        const hit = Game.room ? ray.intersectObject(Game.room.group, true).find(h => h.object.visible && !(H.enemyOf(h.object) || {}).friend) : null;
        const e = hit && H.enemyOf(hit.object);
        const p = e ? e.pos.clone().setY(e.pos.y + 0.3) : o.clone().addScaledVector(aim, hit ? Math.max(0, hit.distance - 0.3) : far);
        p.y = Enemies.floorAt(p.x, p.y, p.z);
        return p;
    },

    // One ring per player: casting again moves it.
    castRing(by, o, aim, R) {
        if (Enemies.puppets) {
            return;
        }
        this.rings = this.rings.filter(r => r.owner !== by.id);
        this.rings.push({ owner: by.id, pos: this.landing(o, aim, R.range), left: R.time, age: 0 });
        this.tickT = 0;
        this.syncRings();
    },

    ringOf(id) {
        return this.rings.find(r => r.owner === id) || null;
    },

    inRing(e) {
        const R = Weapons.get('staff').ring;
        return this.rings.some(r => Math.hypot(e.pos.x - r.pos.x, e.pos.z - r.pos.z) < R.radius && Math.abs(e.pos.y - r.pos.y) < R.tall);
    },

    updateRings(dt) {
        if (!this.rings.length) {
            return;
        }
        for (const r of this.rings) {
            r.left -= dt;
            r.age += dt;
        }
        this.rings = this.rings.filter(r => r.left > 0);
        if (Enemies.puppets) {
            return;
        }
        this.tickT -= dt;
        if (this.tickT <= 0) {
            this.tickT = 0.2;
            const R = Weapons.get('staff').ring;
            for (const e of Enemies.list) {
                if (!e.dead && this.inRing(e)) {
                    Enemies.slow(e, 'curse', R.move, R.attack, 0.35);
                }
            }
        }
        this.syncT -= dt;
        if (this.syncT <= 0) {
            this.syncRings();
        }
    },

    syncRings() {
        this.syncT = 1;
        if (Coop.running && Net.isHost) {
            const r = v => Math.round(v * 100) / 100;
            Net.broadcast({ t: 'rg', r: Game.roomKey, l: this.rings.map(x => [x.owner, r(x.pos.x), r(x.pos.y), r(x.pos.z), r(x.left)]) });
        }
    },

    applyRings(msg) {
        if (!Net.isGuest || msg.r !== Game.roomKey || !Array.isArray(msg.l)) {
            return;
        }
        this.rings = msg.l.map(([owner, x, y, z, left]) => {
            const pos = new THREE.Vector3(x, y, z);
            const old = this.ringOf(owner);
            return { owner, pos, left, age: old && old.pos.distanceTo(pos) < 0.05 ? old.age : 0 };
        });
    },

    // ------------------------------------------------------------------ blink (wand, local player)

    // How far the player can go along the floor the way they look: over steps, not through anything
    // solid and never off an edge. Null when there is no room for it.
    blinkTo(B) {
        const dir = this.flatDir(this._v.set(0, 0, 0), Player.yaw);
        const p = Player.pos.clone();
        const q = p.clone();
        const r = CONFIG.radius;
        const step = 0.1;
        let gone = 0;
        while (gone < B.range - 1e-6) {
            q.copy(p);
            q.x += dir.x * step;
            q.z += dir.z * step;
            // The highest floor under the player's feet, no more than a step up. In the air only that counts.
            let top = Player.onGround ? (q.y - B.drop <= 0 ? 0 : -1) : q.y;
            for (const b of Player.room.colliders) {
                if (!b.off && q.x + r > b.min.x && q.x - r < b.max.x && q.z + r > b.min.z && q.z - r < b.max.z) {
                    const t = colTop(b, q.x, q.z);
                    if (t <= p.y + CONFIG.step + 0.01 && t >= p.y - B.drop && t > top) {
                        top = t;
                    }
                }
            }
            if (top < 0) {
                break;
            }
            q.y = top;
            if (Player.hits(q)) {
                break;
            }
            p.copy(q);
            gone += step;
        }
        return gone >= B.least ? p : null;
    },

    blink(to) {
        const from = Player.pos.clone();
        Player.pos.copy(to);
        Player.syncCamera();
        this.kickT = 0;
        this.blinkFx(from, to);
    },

    // The crackle left behind, and a thin line of lightning to where they went.
    blinkFx(from, to) {
        const a = from.clone().setY(from.y + 0.9);
        for (let i = 0; i < 7; i++) {
            const x = WeaponKit.rand(-0.35, 0.35);
            const z = WeaponKit.rand(-0.35, 0.35);
            this.bolt(new THREE.Vector3(from.x + x, from.y + 1.9, from.z + z), new THREE.Vector3(from.x - z, from.y, from.z + x), 0.3, WeaponKit.rand(0.15, 0.4));
        }
        this.crackle(a, 6, 0.9);
        Enemies.fx.burst(a, 22, this.color, 3, 0.6, {});
        if (to) {
            this.bolt(from.clone().setY(from.y + 0.25), to.clone().setY(to.y + 0.25), 0.35, 0.2);
        }
    },

    // Degrees the view opens up right after a blink.
    stretch() {
        const B = Weapons.get('wand').blink;
        return this.kickT < B.stretchTime && !Settings.reducedMotion() ? B.stretch * (1 - WeaponKit.e('outCubic', this.kickT, 0, B.stretchTime)) : 0;
    },

    // ------------------------------------------------------------------ co-op: what the host knows of a guest's casting

    netOf(by) {
        const C = CONFIG.magic;
        const now = performance.now() / 1000;
        const N = by.magicNet || (by.magicNet = { mana: C.mana, t: now, room: '', rate: {}, sparks: [], waves: [] });
        if (N.room !== by.room) {
            N.room = by.room;
            N.mana = C.mana;
            N.sparks.length = N.waves.length = 0;
        }
        N.mana = Math.min(C.mana, N.mana + (now - N.t) * C.regen);
        N.t = now;
        return N;
    },

    // No faster than `rate` casts a second, with a small burst allowed for messages that bunch up.
    pace(N, key, rate) {
        const now = performance.now() / 1000;
        const R = N.rate[key] || (N.rate[key] = { n: 2, t: now });
        R.n = Math.min(Math.max(1.6, rate * 0.7), R.n + (now - R.t) * rate * 1.15);
        R.t = now;
        if (R.n < 1) {
            return false;
        }
        R.n--;
        return true;
    },

    // ------------------------------------------------------------------ every frame

    update(dt) {
        this.mana = Math.min(CONFIG.magic.mana, this.mana + CONFIG.magic.regen * dt);
        this.kickT += dt;
        if (this.group && Enemies.room) {
            this.sparks = this.sparks.filter(p => this.stepSpark(p, dt));
            this.waves = this.waves.filter(v => this.stepWave(v, dt));
            this.updateRings(dt);
            for (const b of this.bolts) {
                b.t += dt;
            }
            this.bolts = this.bolts.filter(b => b.t < b.dur);
            this.draw();
        }
        this.drawHud();
    },

    draw() {
        const B = this.boards();
        const K = TwistKit;
        const W = WeaponKit;
        const now = performance.now() / 1000;
        for (const p of this.sparks) {
            const at = this.sparkAt(p, this._v);
            // It burns out over its last metres.
            const s = p.size * (0.85 + 0.3 * Math.random()) * Math.min(1, 0.25 + (p.S.range - p.s) / 5);
            K.put(B.spark, at.x, at.y, at.z, s, s);
            p.trail.forEach((q, i) => K.put(B.spark, q.x, q.y, q.z, s * (0.62 - i * 0.09), s * (0.62 - i * 0.09)));
        }
        for (const b of this.bolts) {
            this.beam(B.bolt, b);
        }
        for (const v of this.waves) {
            for (const q of v.spikes) {
                if (q.t > 0) {
                    const k = W.e('outCubic', q.t, 0, 0.09) * (1 - W.e('inCubic', q.t, v.W.stay * 0.6, v.W.stay));
                    K.put(B.spike, q.x, q.y - 0.04, q.z, q.h * 0.75, q.h * k, q.yaw, -q.lean * k);
                    if (q.earth) {
                        K.put(B.earth, q.x, q.y - 0.02, q.z, q.earth, 0.5 * q.earth * k, q.yaw);
                    }
                }
            }
        }
        const R = this.rings.length ? Weapons.get('staff').ring : null;
        for (const r of this.rings) {
            const k = W.e('outCubic', r.age, 0, 0.35) * (1 - W.e('inCubic', R.time - r.left, R.time - 0.35, R.time));
            const w = R.radius * 2 * 1.035 * k * (1 + 0.006 * Math.sin(now * 4));
            K.put(B.ring, r.pos.x, r.pos.y + 0.05, r.pos.z, w, w, now * 0.12);
            // Thorny plants round the edge, on whatever height the floor has there.
            if (!r.edge) {
                r.edge = [];
                for (let i = 0; i < 28; i++) {
                    const a = i / 28 * Math.PI * 2;
                    const x = r.pos.x + Math.cos(a) * R.radius;
                    const z = r.pos.z + Math.sin(a) * R.radius;
                    r.edge.push([x, Enemies.floorAt(x, r.pos.y + 0.6, z), z, a, 0.4 + 0.25 * Math.random()]);
                }
            }
            for (const [x, y, z, a, h] of r.edge) {
                if (Math.abs(y - r.pos.y) < R.tall) {
                    K.put(B.vine, x, y - 0.03, z, 0.85 * k, h * k, a);
                }
            }
        }
        for (const e of Enemies.list) {
            if (e.dead || e.friend || e.immune) {
                continue;
            }
            const left = (e.rootT || 0) - Enemies.time;
            if (left > 0) {
                const k = Math.min(1, left / 0.2);
                const w = Math.max(0.9, e.radius * 2.6);
                K.put(B.spike, e.pos.x, e.pos.y - 0.03, e.pos.z, w, Math.min(1, e.height * 0.55) * k, e.id);
                K.put(B.spike, e.pos.x, e.pos.y - 0.03, e.pos.z, w * 0.9, Math.min(0.8, e.height * 0.45) * k, e.id + 0.8);
            }
            if (R && this.inRing(e)) {
                const w = Math.max(0.9, e.radius * 2.7);
                const h = Math.min(1.4, e.height * 0.55);
                K.put(B.vine, e.pos.x, e.pos.y - 0.03, e.pos.z, w, h, e.id);
                K.put(B.vine, e.pos.x, e.pos.y - 0.03, e.pos.z, w * 0.85, h * 1.2, e.id + 0.8);
            }
        }
        for (const key in B) {
            B[key].mesh.visible = B[key].n > 0;
            K.flush(B[key]);
        }
    },

    // A lightning picture stretched between two points, its flat side to the camera. It jumps to its
    // mirror image and back while it lasts.
    beam(board, b) {
        if (board.n >= board.max) {
            return;
        }
        const y = this._y.copy(b.b).sub(b.a);
        const len = y.length();
        if (len < 1e-3) {
            return;
        }
        const mid = this._v.copy(b.a).addScaledVector(y, 0.5);
        const z = this._z.copy(camera.position).sub(mid).normalize();
        y.multiplyScalar(1 / len);
        const x = this._x.crossVectors(y, z);
        if (x.lengthSq() < 1e-6) {
            return;
        }
        x.normalize();
        z.crossVectors(x, y);
        const side = Math.floor(b.t / 0.045 + b.flip) % 2 ? 1 : -1;
        x.multiplyScalar(side * b.width * (1 - WeaponKit.e('inCubic', b.t, b.dur * 0.3, b.dur)));
        this._m.makeBasis(x, y.multiplyScalar(len), z).setPosition(mid);
        board.mesh.setMatrixAt(board.n++, this._m);
    },

    reset() {
        this.sparks.length = this.waves.length = this.bolts.length = 0;
        this.rings = [];
        if (this.kit) {
            for (const key in this.kit) {
                this.kit[key].mesh.visible = false;
            }
        }
    }
};
