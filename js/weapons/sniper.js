// The Ironcap Siege Rifle: a heavy anti-tank rifle. After its last round the player pulls the stake off its side, forces it
// down the barrel by hand until the steel swells, and fires that (`ram`, `stake`): it throws back who it hits, shoves
// whoever stands next to them aside and makes them bleed, and as long as it sticks in an enemy (`Stakes`, below)
// everyone deals more damage to that enemy.
Weapons.register('sniper', {
    name: 'Ironcap Siege Rifle',
    altName: 'Fire stake',
    about: { kind: 'Heavy rifle', main: 'Four slow, crushing shots, then you ram a stake down the barrel', alt: 'fires that stake too: it throws them back and they bleed' },
    offset: [0.29, -0.2, -0.56],
    stats: {
        mag: 4, rate: 0.62, auto: true, damage: 145, pellets: 1, spread: 0, range: 300,
        reloadTime: 3.2, drawTime: 1.0,
        kick: { back: 0.27, up: 0.44, roll: 0.09 }
    },
    // It is heavy: the move speed while it is out, and how hard a shot and a stake shake the screen.
    moveSpeed: 0.88,
    shake: [0.45, 1.15],
    // `after`: s from the last shot until the hand goes for the stake, `time`: how long pulling it out and ramming it down
    // takes, `beats`: when each of the three shoves lands.
    ram: { after: 0.55, time: 1.9, beats: [0.98, 1.2, 1.46] },
    // `recover`: s before the reload starts, `buffer`: s an early right click is kept, `gap`: the least time between two
    // stakes (host check). `push` / `lift` / `stun`: how the enemy it hits is thrown, `shove`: the same for those
    // within `radius` m of them. `bleed`: see Enemies.bleed. It sticks for `time` s, in which the enemy takes `extra` x
    // all damage. How large and thick it is in them, how deep it goes and how steeply (`slant`: end-on it could not be
    // seen from where it was fired).
    stake: {
        damage: 110, recover: 0.8, buffer: 0.3, gap: 4, push: 12, lift: 4, stun: 0.9,
        shove: { radius: 2.4, push: 6, lift: 2.6, stun: 0.45 },
        bleed: { dps: 14, max: 2, time: 6, tick: 0.5, key: 'stake' },
        time: 5, extra: 1.35, size: 2.1, thick: 1.4, depth: 0.42, slant: 0.65
    },
    modeDamage: { stake: 110 },
    color: 0x9598c4,
    projectile: {
        speed: 130, color: 0x7d81b3, core: 0xeceaf2, maxDist: 120,
        radius: 0.034, length: 0.55, tail: 6,
        impact: { sparks: 9, size: 0.024, ring: 0.5 }
    },
    stakeShot: {
        speed: 150, color: 0x6a6e84, core: 0xb9bcd2, trailColor: 0x7d81b3, maxDist: 120,
        radius: 0.07, length: 1.5, tail: 10, trailWidth: 0.32,
        impact: { sparks: 18, size: 0.035, ring: 1.5 }
    },
    hands: { left: 'forend', right: 'grip' },

    // Long, square and solid: a jacketed barrel with a big slotted brake, folded legs, a box magazine. The accent, a dusty
    // periwinkle, is on the magazine, the stake's bands and the marks for the rounds left. What makes it this gun is the
    // stake strapped to its side, and the barrel that swells round it.
    build(b) {
        const GLOW = 0x474c80;
        const px = new PixelSkin(b, {
            texel: 0.0065,
            mats: {
                steel: { ramp: [0x25282c, 0x373b40, 0x4d5257, 0x666b6f, 0x858a8b], pat: 'steel' },
                stock: { ramp: [0x3d3a35, 0x55514a, 0x716b61, 0x8d867a, 0xa8a193], pat: 'wood' },
                stake: { ramp: [0x4e4f55, 0x6c6e74, 0x8b8d91, 0xa9aaab, 0xc6c6c3], pat: 'steel' },
                blue: { ramp: [0x363856, 0x4d5078, 0x686b97, 0x878ab1, 0xa9abc9], base: 1 }
            }
        });
        const lamp = b.glow('lamp', GLOW, 1.1, { color: 0x878ab1, roughness: 0.9 });
        const model = b.group();
        const y0 = 0.006;
        const hole = () => ({ step: 0 });

        // ---- barrel: it slides back into its jacket with every shot. `tube` and `brake` swell when the stake is forced in,
        // `knot` is the bulge that travels down with it, `seams` are the cracks that glow from the strain.
        const barrel = b.part(b.group(model, [0, y0, 0]));
        const tube = b.part(b.group(barrel, [0, 0, -0.63]));
        px.prism([[0, 0, 0.43, 0.0345, 0.0345], [0, 0, -0.34, 0.031, 0.031]], 'steel', tube, { round: true, cut: 0.25, ghost: true });
        const seams = b.part(b.group(tube));
        for (const [x, y, w, h] of [[0, 0.0325, 0.006, 0.006], [-0.0325, 0.004, 0.006, 0.006], [0.0325, 0.004, 0.006, 0.006]]) {
            for (let i = 0; i < 5; i++) {
                const off = (i % 2 ? 1 : -1) * 0.006;
                b.mesh(new THREE.BoxGeometry(w, h, 0.046), lamp, seams, [x + (x ? 0 : off), y + (x ? off : 0), -0.07 - i * 0.044]);
            }
        }
        const knot = b.part(b.group(barrel, [0, 0, -0.74]));
        px.prism([[0, 0, 0.1, 0.031, 0.031], [0, 0, 0.045, 0.047, 0.047], [0, 0, -0.045, 0.047, 0.047], [0, 0, -0.1, 0.031, 0.031]], 'steel', knot, { round: true, cut: 0.35, ghost: true, bare: true });
        // The brake: three thick fins with gaps between them, and a cap with the bore in it.
        const brake = b.part(b.group(barrel, [0, 0, -0.93]));
        for (let i = 0; i < 3; i++) {
            px.prism([[0, 0, -0.01 - i * 0.056, 0.07, 0.053], [0, 0, -0.042 - i * 0.056, 0.07, 0.053]], 'steel', brake, { cut: 0.3, ends: true, ghost: true });
        }
        px.prism([[0, 0, -0.015, 0.047, 0.036], [0, 0, -0.14, 0.047, 0.036]], 'steel', brake, { ends: true, base: -2, ghost: true });
        px.prism([[0, 0, -0.1545, 0.024, 0.024], [0, 0, -0.1555, 0.024, 0.024]], 'steel', brake, { ends: [false, true], draw: hole, ghost: true });

        // ---- the jacket, with a row of vents down each side
        const vent = c => c.side !== 'end' && c.side % 4 === 0 && c.start > 4 && c.end > 3 && c.x % 9 < 5 && c.a > 1 && c.b > 1 ? { step: 0 } : 0;
        px.prism([[0, y0, -0.2, 0.048, 0.045], [0, y0, -0.6, 0.048, 0.045]], 'steel', model, { round: true, cut: 0.3, ends: true, draw: vent });
        px.prism([[0, y0, -0.585, 0.055, 0.052], [0, y0, -0.63, 0.055, 0.052]], 'steel', model, { round: true, cut: 0.3, ends: true, base: -1 });

        // ---- receiver: one big block, its port on the right
        px.prism([[0, 0, 0.15, 0.043, 0.047], [0, 0, 0.12, 0.05, 0.056], [0, 0, -0.215, 0.05, 0.056]], 'steel', model, {
            round: true, cut: 0.22, ends: true,
            draw: c => c.side === 0 && c.p.z > -0.08 && c.p.z < 0.045 && c.p.y > -0.004 && c.p.y < 0.026 ? { step: 0 } : 0
        });
        // A mark for every round left, down its left side.
        const lit = [];
        for (let i = 0; i < 4; i++) {
            const at = [-0.0505, 0.018, 0.07 - i * 0.034];
            px.box(0.006, 0.026, 0.019, 'blue', model, at, null, { bare: true, draw: hole });
            lit.push(b.part(b.mesh(new THREE.BoxGeometry(0.0075, 0.0195, 0.0125), lamp, model, at)));
        }

        // ---- the box magazine
        const mag = b.part(b.group(model, [0, -0.05, -0.115]));
        px.prism([[0, 0.02, 0, 0.031, 0.055], [0, -0.135, 0.012, 0.031, 0.055]], 'blue', mag, { cut: 0.12, ends: true, ghost: true, draw: c => c.side !== 'end' && c.side % 4 === 0 && c.b > 1 && c.a > 1 && c.y % 5 === 2 ? -1 : 0 });
        px.box(0.072, 0.02, 0.122, 'steel', mag, [0, -0.143, 0.012], null, { base: -1, ghost: true });

        // ---- the legs, folded back along the barrel
        const legs = b.part(b.group(model, [0, -0.034, -0.6]));
        px.box(0.09, 0.03, 0.034, 'steel', legs, [0, -0.014, 0], null, { base: -1 });
        for (const s of [-1, 1]) {
            px.bar([[s * 0.034, -0.02, 0], [s * 0.04, -0.034, 0.2], [s * 0.041, -0.036, 0.24]], 0.0105, 0.009, 'steel', legs, { sides: 4, ends: true });
            px.box(0.026, 0.04, 0.032, 'stock', legs, [s * 0.041, -0.036, 0.252], [0.2, 0, 0], { base: -1 });
        }

        // ---- a carrying handle and a front sight on top
        for (const z of [0.0, -0.17]) {
            px.box(0.026, 0.044, 0.026, 'steel', model, [0, 0.074, z], null, { base: -1 });
        }
        px.box(0.034, 0.024, 0.23, 'stock', model, [0, 0.102, -0.085], null, { draw: c => c.side !== 'end' && c.x % 5 === 2 ? -1 : 0 });
        px.box(0.012, 0.034, 0.02, 'steel', model, [0, 0.074, -0.605], null, { base: 1 });

        // ---- the stake in its two clips on the left. Its own point is its origin, so it can be stuck into things (`Stakes`).
        for (const z of [-0.27, -0.53]) {
            px.box(0.072, 0.012, 0.034, 'steel', model, [-0.082, 0.012, z], null, { base: -1 });
            px.box(0.01, 0.046, 0.034, 'steel', model, [-0.117, 0.028, z], null, { base: 1 });
        }
        const stake = b.part(b.group(model, [-0.084, 0.04, -0.87]));
        px.prism([[0, 0, 0.13, 0.0195, 0.0195], [0, 0, 0.68, 0.0195, 0.0195]], 'stake', stake, {
            round: true, ends: true, ghost: true, bare: true,
            draw: c => c.side !== 'end' && ((c.x > 58 && c.x < 67) || (c.x > 71 && c.x < 75)) ? { mat: 'blue', step: 1 + (c.side === 1 ? 2 : c.side === 3 ? 0 : 1) } : 0
        });
        px.prism([[0, 0, 0, 0.001, 0.001], [0, 0, 0.13, 0.04, 0.034], [0, 0, 0.155, 0.02, 0.02]], 'stake', stake, { round: true, ends: [false, true], ghost: true, bare: true, base: 1 });

        // ---- bolt: a thick arm and a knob
        const bolt = b.part(b.group(model, [0.048, 0.012, 0.09]));
        px.box(0.052, 0.016, 0.018, 'steel', bolt, [0.022, 0, 0], null, { ghost: true, bare: true });
        px.box(0.03, 0.034, 0.034, 'stake', bolt, [0.058, 0, 0], null, { ghost: true, bare: true });

        // ---- grips, guard, trigger
        px.prism([[0, -0.045, 0.075, 0.0205, 0.025], [0, -0.1, 0.098, 0.02, 0.024], [0, -0.17, 0.128, 0.0225, 0.028]], 'stock', model, { cut: 0.35, ends: true, draw: c => c.side !== 'end' && c.x > 4 && c.x % 4 === 0 ? -1 : 0 });
        px.bar([[0, -0.05, -0.03], [0, -0.09, -0.024], [0, -0.094, 0.05], [0, -0.075, 0.085]], 0.006, 0.006, 'steel', model, { sides: 4, base: -1 });
        px.box(0.008, 0.032, 0.01, 'steel', model, [0, -0.068, 0.03], [0.3, 0, 0], { base: 1 });
        px.prism([[0, -0.03, -0.42, 0.022, 0.028], [0, -0.09, -0.415, 0.02, 0.0235], [0, -0.165, -0.4, 0.023, 0.028]], 'stock', model, { cut: 0.35, ends: true, draw: c => c.side !== 'end' && c.x > 5 && c.x % 4 === 0 ? -1 : 0 });

        // ---- the stock: a solid block with a cheek rest and a thick pad at the shoulder
        px.prism([[0, -0.004, 0.14, 0.036, 0.042], [0, -0.012, 0.2, 0.033, 0.042], [0, -0.03, 0.36, 0.036, 0.066]], 'stock', model, { cut: 0.25, ends: true });
        px.prism([[0, 0.04, 0.2, 0.026, 0.016], [0, 0.042, 0.33, 0.028, 0.018]], 'blue', model, { cut: 0.4, ends: true });
        px.box(0.082, 0.148, 0.03, 'steel', model, [0, -0.032, 0.372], [-0.08, 0, 0], { base: -1 });

        const muzzle = b.group(barrel, [0, 0, -1.09]);
        const flash = b.flash(muzzle, null, GLOW, 0.13, 7);
        const jets = [-1, 1].map(s => b.group(barrel, [s * 0.075, 0, -1.0]));
        const port = b.group(model, [0.056, 0.012, -0.02]);
        b.part(model);
        px.finish(model);
        // Only there once a stake is.
        for (const o of [knot, seams]) {
            o.visible = o.userData.rest.v = false;
        }

        b.grip('grip', model, [0, -0.115, 0.104], { fingers: [0.65, -0.27, -0.65], back: [0.75, 0.1, 0.6], around: 0.021, curl: 0.9 });
        b.grip('forend', model, [0, -0.105, -0.412], { fingers: [-0.65, -0.2, -0.65], back: [-0.75, 0.1, 0.6], around: 0.021, curl: 0.9 });
        b.grip('bolt', bolt, [0.058, 0, 0], { fingers: [0, -0.3, -1], back: [1, 0.3, 0], around: 0.018, curl: 0.75 });
        b.grip('stake', stake, [0, 0, 0.2], { fingers: [0.88, 0.25, -0.4], back: [-0.27, 0.96, 0], around: 0.0215, curl: 0.9 });
        b.grip('mag', mag, [-0.032, -0.1, 0.012], { fingers: [0.15, 0.85, -0.5], back: [-1, 0.2, 0.1], around: 0.004, curl: 0.4 });
        return { model, barrel, tube, seams, knot, brake, mag, legs, stake, bolt, lit, muzzle, jets, port, flashes: [flash], lamp };
    },

    // Where the gun is held while the stake goes in: muzzle up in front of the player (in the rig's space).
    ramPos: new THREE.Vector3(0.05, -0.68, 0.3),
    ramTurn: (() => {
        const z = new THREE.Vector3(0.3, -0.75, 0.6).normalize();
        const x = new THREE.Vector3(0.3, 0.5, 0.8).cross(z).normalize();
        return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
    })(),

    init(w) {
        Object.assign(w.data, {
            buffer: 0,          // an early right click
            count: 0,           // shots since the last stake or reload (with endless ammo the magazine never runs out)
            loaded: false,      // the stake is in the barrel
            spent: false,       // it has been fired and there is no new one yet
            grown: 1            // how much of the one in the clips is there
        });
        Sfx.preload(['hammer-hit', 'hammer-impact']);
    },

    move() {
        return { scale: this.moveSpeed, noJump: false };
    },

    // ------------------------------------------------------------------ the stake

    // Its last round is gone.
    empty(w) {
        return w.endless ? w.data.count >= w.stats.mag : w.ammo <= 0;
    },

    // The stake is still to come (the weapon roulette twist waits for it).
    busy(w) {
        return this.empty(w) && !w.data.spent && w.state !== 'reload';
    },

    altPress(w) {
        if (!w.remote) {
            w.data.buffer = this.stake.buffer;
        }
    },

    // Weapon states of its own: `ram` (pulling it out and forcing it in), then `staked` until either button fires it.
    altTick(w, dt, move) {
        const d = w.data;
        d.buffer -= dt;
        if (!this.empty(w)) {
            if (w.state !== 'reload' && w.fireT > this.stake.recover) {
                d.spent = d.loaded = false;
                if (!w.remote && (w.state === 'ram' || w.state === 'staked')) {
                    w.setState('ready');
                }
            }
            return;
        }
        if (w.remote) {
            return;
        }
        if (w.state === 'ready' && !d.spent && (d.loaded || w.fireT > this.ram.after)) {
            w.setState(d.loaded ? 'staked' : 'ram');
        } else if (w.state === 'ram' && w.actT >= this.ram.time) {
            d.loaded = true;
            w.setState('staked', false);
        }
        if (w.state === 'staked' && (w.trigger || w.buffer > 0 || d.buffer > 0) && w.cooldown <= 0 && !(move && move.sprinting)) {
            const S = this.stake;
            d.buffer = 0;
            w.setState('ready', false);
            w.fire({ mode: 'stake', damage: S.damage, cooldown: S.recover, projectile: this.stakeShot, ammo: 0, flashScale: 1.7, kickScale: 1.7 });
        }
    },

    // Teammates' copies too: the stake is gone from theirs as well.
    onFire(w, side, o) {
        const d = w.data;
        const stake = o.mode === 'stake';
        d.count = stake ? 0 : d.count + 1;
        if (stake) {
            d.spent = true;
            d.loaded = false;
            d.grown = 0;
            this.clang(w, 'hammer-impact', 0.9, 0.8);
        }
        if (!w.remote) {
            Enemies.shake(this.shake[stake ? 1 : 0]);
        }
    },

    cancel(w) {
        w.data.buffer = 0;
    },

    clang(w, name, gain, rate) {
        Sfx.clip(name, w.remote ? w.worldPos(w.parts.muzzle) : null, { gain: gain * (w.remote ? 0.6 : 1), rate, gap: 0.05 });
    },

    // How far down the barrel the stake is, 0..1: a push, a harder one, and a last blow that seats it.
    depth(w) {
        if (w.state !== 'ram') {
            return w.state === 'staked' || (w.data.loaded && w.state === 'draw') ? 1 : 0;
        }
        const K = WeaponKit;
        const t = w.actT;
        const [a, b, c] = this.ram.beats;
        return K.e('inOutCubic', t, a - 0.16, a) * 0.42 + K.e('inOutCubic', t, b - 0.12, b) * 0.28 + K.e('outCubic', t, c - 0.07, c) * 0.3;
    },

    meter(w) {
        return w.state === 'ram' ? WeaponKit.clamp(w.actT / this.ram.time) : w.state === 'staked' ? 1 : 0;
    },

    // ------------------------------------------------------------------ hits (host)

    shapeHit(shot, e, hit) {
        if (shot.mode !== 'stake') {
            return null;
        }
        const S = this.stake;
        const push = new THREE.Vector3().subVectors(hit.point, shot.origin).setY(0);
        if (push.lengthSq() < 1e-6) {
            push.set(e.pos.x - shot.origin.x, 0, e.pos.z - shot.origin.z);
        }
        push.normalize().multiplyScalar(S.push).setY(S.lift);
        return { scale: 1, push, stun: S.stun };
    },

    landed(shot, e, point, part) {
        if (shot.mode !== 'stake') {
            return;
        }
        const dir = new THREE.Vector3().subVectors(point, shot.origin).normalize();
        const B = this.stake.bleed;
        Enemies.bleed(e, shot.by || Players.local, Object.assign({}, B, { dps: B.dps * shot.damage / this.stake.damage }));
        Stakes.stick(e, part, point, dir);
        // Whoever stands right next to them is knocked out of the way, to the side they stand on.
        const V = this.stake.shove;
        for (const o of Enemies.list) {
            if (o === e || o.dead || o.friend || !o.launch || (o.action && o.action.carry) || Math.abs(o.pos.y - e.pos.y) > 1.5) {
                continue;
            }
            const x = o.pos.x - e.pos.x;
            const z = o.pos.z - e.pos.z;
            if (Math.hypot(x, z) - o.radius > V.radius) {
                continue;
            }
            const s = x * -dir.z + z * dir.x >= 0 ? 1 : -1;
            const v = new THREE.Vector3(-dir.z * s + dir.x * 0.5, 0, dir.x * s + dir.z * 0.5).normalize().multiplyScalar(V.push);
            o.launch(v.setY(V.lift), V.stun);
        }
    },

    // Host check of a guest's shot: null drops it. Not one stake right after the other.
    validate(shot, hits, by) {
        if (shot.mode === 'stake') {
            const now = performance.now() / 1000;
            if (now - (by.stakeNet || -99) < this.stake.gap) {
                return null;
            }
            by.stakeNet = now;
        }
        return hits;
    },

    // ------------------------------------------------------------------ animation

    // The stake held in front of the muzzle, its flat end at the bore (in the model's space).
    front: new THREE.Vector3(0, 0.006, -1.77),

    boltCycle(P, t, t0) {
        const K = WeaponKit;
        const up = K.e('outCubic', t, t0, t0 + 0.12) * (1 - K.e('inOutCubic', t, t0 + 0.44, t0 + 0.57));
        const slide = K.e('outCubic', t, t0 + 0.12, t0 + 0.26) - K.e('inOutCubic', t, t0 + 0.3, t0 + 0.44);
        P.bolt.rotation.z += up * 1.1;
        P.bolt.position.z += slide * 0.09;
        P.model.rotation.z += up * 0.09;
        P.model.position.y -= up * 0.012;
        P.model.position.z += K.hump(t, t0 + 0.12, t0 + 0.34) * 0.014;
    },

    pose(w, dt) {
        const P = w.parts;
        const K = WeaponKit;
        const f = w.fireT;
        const r = w.reloadT;
        const d = w.data;
        const stake = w.lastMode === 'stake';
        const t = w.state === 'ram' ? w.actT : -1;

        // Rounds left, from the back. New ones light up as the magazine slams home.
        const rounds = r < 0 ? w.ammo : r < 0.46 ? w.reloadFrom : r < 1.7 ? 0 : Math.floor(K.seg(r, 1.7, 2.1) * w.stats.mag + 0.01);
        P.lit.forEach((m, i) => {
            m.visible = i < rounds;
        });
        // The barrel swells round the stake, throbs while it is in there, and rings when it leaves.
        const deep = this.depth(w);
        const strain = deep * (1 + (w.state === 'staked' ? Math.sin(w.time * 9) * 0.1 : 0)) + (t >= 0 ? K.hump(t, this.ram.beats[2] - 0.04, this.ram.beats[2] + 0.22) * 0.7 : 0);
        const ring = stake ? Math.exp(-f * 6) * Math.cos(f * 32) : 0;
        const wide = 1 + strain * 0.17 + ring * 0.3;
        P.tube.scale.set(wide, wide, 1);
        P.brake.scale.set(1 + strain * 0.15 + ring * 0.35, 1 + strain * 0.15 + ring * 0.35, 1 + ring * 0.15);
        P.knot.visible = deep > 0.05;
        P.knot.scale.set(0.7 + strain * 0.42, 0.7 + strain * 0.42, 1);
        P.knot.position.z -= (1 - deep) * 0.13;
        P.seams.visible = strain > 0.5 || (stake && f < 0.5);
        P.lamp.emissiveIntensity = 1 + 1.2 * Math.max(0, 1 - f / 0.4) + strain * 0.8;

        // The stake: in its clips, along the barrel to the muzzle, down it. A new one grows in the clips during the reload.
        d.grown = d.spent ? (r > 1.9 ? Math.min(1, d.grown + dt * 2.4) : 0) : Math.min(1, d.grown + dt * 2.4);
        P.stake.visible = d.grown > 0.02;
        P.stake.scale.z *= Math.max(0.02, d.grown);
        P.stake.position.z += (1 - d.grown) * 0.68;
        const out = t >= 0 ? K.e('inOutCubic', t, 0.34, 0.8) : deep;
        if (out > 0) {
            const arc = t >= 0 ? Math.sin(out * Math.PI) : 0;
            P.stake.position.lerp(this.front, out);
            P.stake.position.x -= arc * 0.09;
            P.stake.position.y += arc * 0.05;
            P.stake.rotation.y += arc * 0.12;
            P.stake.position.z += deep * 0.35;
        }

        // Loaded, it is held a little turned, so the swollen muzzle shows, and shudders under the pressure.
        const held = w.state === 'staked' ? K.seg(w.actT, 0, 0.3) : 0;
        if (held > 0) {
            P.model.rotation.y += held * 0.14;
            P.model.rotation.x += held * 0.03;
            P.model.position.x += held * (0.05 + Math.sin(w.time * 71) * 0.0011);
            P.model.position.y += held * (0.02 + Math.sin(w.time * 83) * 0.0011);
        }

        if (t >= 0) {
            const k = K.e('inOutCubic', t, 0, 0.4) * (1 - K.e('inOutCubic', t, 1.55, 1.88));
            P.model.position.lerp(this.ramPos, k);
            P.model.quaternion.slerp(this.ramTurn, k);
            // Every shove drives the whole gun down, the last one hardest. It shakes with the effort in between.
            const [a, b, c] = this.ram.beats;
            const shove = K.hump(t, a - 0.12, a + 0.14) * 0.03 + K.hump(t, b - 0.1, b + 0.14) * 0.035 + K.hump(t, c - 0.06, c + 0.2) * 0.075 - K.hump(t, b + 0.02, c - 0.04) * 0.03;
            P.model.translateZ(shove);
            P.model.translateX(Math.sin(t * 95) * 0.0025 * K.seg(t, a - 0.1, a) * (1 - K.seg(t, c, c + 0.1)));
        }

        // The barrel runs back into the jacket and creeps out again.
        P.barrel.position.z += K.e('outCubic', f, 0, 0.05) * (1 - K.e('inOutCubic', f, 0.1, 0.42)) * (stake ? 0.17 : 0.12);
        if (!stake && f < 1.2 && w.state === 'ready' && !this.empty(w)) {
            this.boltCycle(P, f, 0.52);
        }
        P.legs.rotation.x += Math.sin(f * 34) * Math.exp(-f * 7) * (stake ? 0.2 : 0.09);
        // It sinks back down heavily after the kick.
        const heavy = stake ? 1.8 : 1;
        P.model.position.y -= K.hump(f, 0.16, 0.6) * 0.022 * heavy;
        P.model.rotation.x -= K.hump(f, 0.16, 0.6) * 0.035 * heavy;

        if (r < 0) {
            return;
        }
        const raise = K.e('outCubic', r, 0, 0.42) * (1 - K.e('inOutCubic', r, 2.72, 3.12));
        P.model.rotation.x += raise * 0.16;
        P.model.rotation.z -= raise * 0.34;
        P.model.rotation.y += raise * 0.2;
        P.model.position.x -= raise * 0.07;
        P.model.position.y += raise * 0.075;
        P.model.position.z += raise * 0.03;
        const away = K.e('inOutCubic', r, 0.46, 0.84) - K.e('inOutCubic', r, 1.14, 1.68);
        P.mag.position.y -= away * 0.46;
        P.mag.position.x -= away * 0.1;
        P.mag.position.z += away * 0.1;
        P.mag.rotation.z -= away * 0.3;
        // The slam lifts the whole gun.
        const slam = K.hump(r, 1.66, 1.92);
        P.model.position.y += slam * 0.024;
        P.model.rotation.x += slam * 0.04;
        this.boltCycle(P, r, 2.14);
    },

    handPose(w, H) {
        const K = WeaponKit;
        if (w.state === 'ram') {
            H.left.track(w.actT, [[0.08, 0.32, 'stake'], [1.54, 1.84, 'forend']]);
            H.left.squeeze(K.hump(w.actT, 0.7, 1.6) * 0.15);
            return;
        }
        if (w.fireT < 1.5 && w.lastMode !== 'stake' && w.state === 'ready' && !this.empty(w)) {
            H.right.track(w.fireT, [[0.3, 0.5, 'bolt'], [1.08, 1.28, 'grip']]);
        }
        const r = w.reloadT;
        if (r < 0) {
            return;
        }
        H.left.track(r, [[0.12, 0.4, 'mag'], [1.86, 2.14, 'forend']]);
        H.left.squeeze(K.hump(r, 0.36, 1.8) * 0.12);
        H.right.track(r, [[1.92, 2.12, 'bolt'], [2.72, 2.92, 'grip']]);
    },

    effects(w, dt) {
        const P = w.parts;
        const fx = w.fx;
        const K = WeaponKit;
        const glow = this.color;
        const stake = w.lastMode === 'stake';
        const smoke = (o, dir, wide, n) => {
            for (let i = 0; i < n; i++) {
                fx.emit({ world: true, pos: o, vel: K.cone(dir, wide).multiplyScalar(K.rand(0.8, 2.6)), life: K.rand(0.6, 1.2), size: 0.03, sizeEnd: 0.15, color: 0xb9b8c6, additive: false, opacity: 0.4, drag: 3.2, gravity: -0.25 });
            }
        };
        if (w.atFire(0)) {
            const o = w.worldPos(P.muzzle);
            const d = w.worldDir(P.muzzle);
            for (const [s0, s1, life, sp] of stake ? [[0.08, 0.7, 0.34, 2], [0.05, 0.4, 0.26, 6], [0.04, 0.24, 0.2, 10]] : [[0.05, 0.34, 0.26, 2], [0.03, 0.2, 0.18, 5]]) {
                fx.emit({ world: true, shape: 'ring', pos: o, dir: d, vel: d.clone().multiplyScalar(sp), life, size: s0, sizeEnd: s1, color: glow, opacity: 0.9 });
            }
            for (let i = 0; i < (stake ? 34 : 18); i++) {
                fx.emit({ world: true, pos: o, vel: K.cone(d, 0.2).multiplyScalar(K.rand(4, 11)), life: K.rand(0.25, 0.5), size: 0.01, sizeEnd: 0.001, color: i % 3 ? glow : 0xffffff, drag: 3, stretch: 0.012 });
            }
            smoke(o, d, 0.6, stake ? 16 : 6);
            // The brake throws the rest of the blast out to both sides.
            P.jets.forEach((j, k) => {
                const at = w.worldPos(j);
                const out = w.worldDir(j, [k ? 1 : -1, 0.1, 0.35]);
                smoke(at, out, 0.3, stake ? 11 : 6);
                for (let i = 0; i < 9; i++) {
                    fx.emit({ world: true, pos: at, vel: K.cone(out, 0.25).multiplyScalar(K.rand(2, 6)), life: K.rand(0.12, 0.28), size: 0.011, sizeEnd: 0.002, color: i % 2 ? glow : 0xffffff, drag: 5, stretch: 0.015 });
                }
            });
        }
        // Forcing the stake in: scraped sparks with every shove, a burst of them as it seats.
        if (w.state === 'ram') {
            if (w.atAct(0.3)) {
                this.clang(w, 'sniper-ready', 0.5, 1.25);
            }
            this.ram.beats.forEach((at, i) => {
                if (!w.atAct(at)) {
                    return;
                }
                const last = i === 2;
                this.clang(w, last ? 'hammer-hit' : 'sniper-ready', last ? 0.9 : 0.6, last ? 0.85 : 0.75 - i * 0.08);
                if (!w.remote) {
                    Enemies.shake(last ? 0.5 : 0.12 + i * 0.08);
                }
                const p = w.localPos(P.muzzle);
                for (let k = 0; k < (last ? 26 : 9); k++) {
                    const v = K.sphereDir();
                    fx.emit({ pos: p, vel: v.multiplyScalar(K.rand(0.4, last ? 1.5 : 0.8)), life: K.rand(0.2, 0.45), size: 0.008, sizeEnd: 0.001, color: k % 2 ? glow : 0xffffff, drag: 3, gravity: 2.5, stretch: 0.02 });
                }
            });
        }
        // Loaded: the pressure leaks out of the cracks and the muzzle.
        if (w.state === 'staked') {
            for (let i = fx.rate('leak', 34, dt); i > 0; i--) {
                const p = w.localPos(P.muzzle, [K.rand(-0.09, 0.09), K.rand(0, 0.07), K.rand(-0.05, 0.36)]);
                fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.1).add(new THREE.Vector3(0, 0.22, 0)), life: K.rand(0.3, 0.65), size: 0.012, sizeEnd: 0.002, color: i % 3 ? glow : 0xffffff, drag: 1.5 });
            }
        }
        // The empty case flies out as the bolt comes back.
        if ((w.atFire(0.7) && !stake && w.state === 'ready' && !this.empty(w)) || (w.atAct(2.32) && w.state === 'reload')) {
            const p = w.localPos(P.port);
            if (w.state !== 'reload') {
                fx.emit({ pos: p, vel: new THREE.Vector3(1.0, 1.5, 0.35), life: 0.9, size: 0.02, sizeEnd: 0.018, color: 0x716b61, additive: false, gravity: 6, drag: 0.3 });
            }
            for (let i = 0; i < 3; i++) {
                fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.12).add(new THREE.Vector3(0.25, 0.25, 0)), life: 0.7, size: 0.01, sizeEnd: 0.05, color: 0xb9b8c6, additive: false, opacity: 0.35, drag: 2 });
            }
        }
        if (w.state === 'reload' && w.atAct(1.68)) {
            const p = w.localPos(P.mag, [-0.03, 0, 0]);
            for (let i = 0; i < 10; i++) {
                fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.5), life: 0.3, size: 0.006, sizeEnd: 0.001, color: i % 2 ? glow : 0xffffff, drag: 4 });
            }
        }
    }
});

// Stakes stuck in enemies. The host (or singleplayer) sticks them (`stick`) and makes the enemy take more damage from
// everyone (`scale`, asked wherever an enemy loses health); every client draws its own, held by the part it went into,
// for as long as that lasts (event `j`).
const Stakes = {
    list: [],       // { e, on: the mesh it is stuck in, at, dir: where and which way in that mesh's space, until, t, obj }
    pool: [],
    group: null,
    tint: new THREE.Color(0x8d93d0),
    ahead: new THREE.Vector3(0, 0, -1),
    v: new THREE.Vector3(),
    v2: new THREE.Vector3(),
    q: new THREE.Quaternion(),

    cfg() {
        return Weapons.get('sniper').stake;
    },

    scale(e) {
        return e.stakeT > Enemies.time ? this.cfg().extra : 1;
    },

    stick(e, part, point, dir) {
        let id = part && part.id !== undefined ? part.id : -1;
        const on = this.mesh(e, id);
        if (on === e.root) {
            id = -1;
        }
        on.updateWorldMatrix(true, false);
        const at = on.worldToLocal(point.clone());
        const S = this.cfg();
        const side = (Math.random() < 0.5 ? -1 : 1) * S.slant * 0.6;
        const way = new THREE.Vector3(dir.x - dir.z * side, dir.y - S.slant, dir.z + dir.x * side).normalize().applyQuaternion(on.getWorldQuaternion(this.q).invert());
        this.show(e, id, at, way, S.time);
        const r = v => Math.round(v * 1000) / 1000;
        Enemies.emit(['j', e.id, id, r(at.x), r(at.y), r(at.z), r(way.x), r(way.y), r(way.z), S.time]);
    },

    // The part with this id, or the whole body if that has broken off.
    mesh(e, id) {
        const found = id !== -1 && e.partById ? e.partById(id) : null;
        return found && found.mesh && this.holds(e, found.mesh) ? found.mesh : e.root;
    },

    holds(e, mesh) {
        while (mesh && mesh !== e.root) {
            mesh = mesh.parent;
        }
        return !!mesh;
    },

    show(e, id, at, dir, time) {
        e.stakeT = Enemies.time + time;
        const obj = this.pool.pop() || this.make();
        this.home().add(obj);
        const s = { e, on: this.mesh(e, id), at, dir, until: e.stakeT, t: 0, obj };
        this.list.push(s);
        this.place(s);
        // It goes in hard: blood back along its way, sparks, a thump that is felt close by.
        const p = s.last;
        for (let i = 0; i < 26; i++) {
            const k = 1 + Math.random() * 4;
            const r = () => (Math.random() - 0.5) * 3.4;
            Blood.drop(p.x, p.y, p.z, -s.lastDir.x * k + r(), 1 + Math.random() * 2.6, -s.lastDir.z * k + r(), 0.08 + Math.random() * 0.09);
        }
        Enemies.fx.burst(p, 16, this.tint, 5, 0.45, { grav: 6 });
        Enemies.shake(0.7, p);
        Sfx.clip('hammer-hit', p, { rate: 0.8 });
    },

    home() {
        if (!this.group) {
            this.group = new THREE.Group();
            this.group.name = 'stakes';
            scene.add(this.group);
        }
        return this.group;
    },

    // The one from the rifle's cradle, larger and glowing in its own colours, so it is easy to see who has one.
    make() {
        const src = WeaponModels.get('sniper', DETAIL.guns).parts.stake;
        const o = new THREE.Group();
        for (const c of src.children) {
            if (c.isMesh) {
                const m = c.material.clone();
                m.emissive.set(0x9da2dc);
                m.emissiveMap = m.map;
                m.emissiveIntensity = 0.75;
                o.add(new THREE.Mesh(c.geometry, m));
            }
        }
        return o;
    },

    // Its shader, for the loading compile. The sample goes on to be the first stake.
    warm(g) {
        const o = this.pool.pop() || this.make();
        g.add(o);
        this.pool.push(o);
    },

    place(s) {
        const S = this.cfg();
        // The plate it was in broke off: it stays in the body behind it.
        if (!this.holds(s.e, s.on)) {
            s.e.root.updateWorldMatrix(true, false);
            s.at = s.e.root.worldToLocal(s.last.clone());
            s.dir = s.lastDir.clone().applyQuaternion(s.e.root.getWorldQuaternion(this.q).invert());
            s.on = s.e.root;
        }
        s.on.updateWorldMatrix(true, false);
        s.last = s.on.localToWorld((s.last || new THREE.Vector3()).copy(s.at));
        s.lastDir = (s.lastDir || new THREE.Vector3()).copy(s.dir).applyQuaternion(s.on.getWorldQuaternion(this.q)).normalize();
        // It quivers as it strikes, and sinks in and shrinks away at the end.
        const end = clamp01((s.until - Enemies.time) / 0.3);
        const way = this.v.copy(s.lastDir);
        way.y += Math.sin(s.t * 55) * Math.exp(-s.t * 8) * 0.13;
        s.obj.quaternion.setFromUnitVectors(this.ahead, way.normalize());
        s.obj.position.copy(s.last).addScaledVector(s.lastDir, S.depth);
        const k = S.size * Math.max(0.01, end);
        s.obj.scale.set(k * S.thick, k * S.thick, k);
    },

    update(dt) {
        for (let i = this.list.length - 1; i >= 0; i--) {
            const s = this.list[i];
            s.t += dt;
            if (Enemies.time >= s.until || !s.e.root.parent) {
                this.drop(i);
                continue;
            }
            this.place(s);
            if (Math.random() < dt * 14) {
                Enemies.fx.burst(this.v2.copy(s.last).addScaledVector(s.lastDir, -0.1 - Math.random() * 0.6), 1, this.tint, 0.5, 0.6, { grav: -0.6 });
            }
        }
    },

    drop(i) {
        const s = this.list.splice(i, 1)[0];
        this.group.remove(s.obj);
        this.pool.push(s.obj);
    },

    clear() {
        while (this.list.length) {
            this.drop(this.list.length - 1);
        }
    }
};
