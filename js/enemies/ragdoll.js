// The Rotstitch Doll's puppet (js/weapons/doll.js): a hunched clay ghoul about 2.4 m tall that fights for the player
// who made it. The same model as the doll in the hand (`RagKit`). Numbers in CONFIG.magic.puppet.
//
// It is an enemy as far as moving, hits and co-op go (host runs it, guests get a copy through `n`, `es`, `a`,
// `d`), but on the players' side like the Friendly fungus Caplings: `friend` keeps player shots and room clears
// off it, and its player-like record `rec` is what enemies target (`Puppets.addTargets`). It runs at the nearest
// enemy, hits, and infects what it hits (`Magic.infect`). It lasts until it dies, is crushed or its owner leaves.
const RagKit = {
    // Joint heights and bone lengths, metres.
    H: { hip: 0.98, spine: 0.1, neck: 1.0, arm: 0.58, leg: 0.5 },
    CLAY: 0x8a7364,
    NEEDLE: 1.05,           // how long the puppet's needles are, metres
    _mats: null,
    _geo: {},

    // What a doll is painted with (media/weapons/skin/doll.png): { b: its WeaponBuilder, skin, glow, bits, list }.
    // `b`: the builder of the doll in the hand, which owns its materials. Without it, the puppets' own: kept
    // for the session, so their shaders stay compiled, and remade when the graphics settings change.
    mats(b) {
        const lv = DETAIL.lighting + DETAIL.enemies;
        if (!b && this._mats && this._mats.lv === lv) {
            return this._mats;
        }
        const own = b || new WeaponBuilder(DETAIL.enemies, null, 'doll');
        const m = { lv, b: own, skin: own.skin(), glow: own.skin('ooze', 0x62b010) };
        m.glow.emissiveIntensity = 0.9;
        m.bits = own.bit('tag', 0.1, null).material;
        m.list = [...new Set([m.skin, m.glow, m.bits])];
        if (!b) {
            this._mats = m;
        }
        return m;
    },

    // Pressed out of shape, as if by thumbs. Goes by position, so pieces stay closed.
    knead(g, amp, k = 7) {
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i);
            const y = p.getY(i);
            const z = p.getZ(i);
            const a = Math.sin(x * k + y * 2.3 * k + 1.7) * Math.cos(z * k * 1.3 - y * k) + 0.6 * Math.sin(y * k * 2.9 + z * k * 2.1);
            const b = Math.cos(y * k * 1.9 + x * k * 1.4) * Math.sin(z * k * 1.7 + 0.6);
            p.setXYZ(i, x + amp * a, y + amp * 0.7 * b, z + amp * Math.sin(a * 2 + b * 3));
        }
        g.computeVertexNormals();
        return g;
    },

    // Shapes per detail level, shared by every doll and puppet and never disposed (`shared`).
    geo(level) {
        if (this._geo[level]) {
            return this._geo[level];
        }
        const n = level === 'high' ? 12 : level === 'medium' ? 9 : 6;
        // Small pieces get fewer sides.
        const ball = (x, y, z, amp = 0) => {
            const k = Math.max(x, y, z) > 0.21 ? n : Math.max(5, Math.round(n * 0.62));
            const g = new THREE.SphereGeometry(1, k, Math.max(4, Math.round(k * 0.65))).scale(x, y, z);
            return amp ? this.knead(g, amp) : g;
        };
        // A lumpy limb: thick at its joints, thin between them.
        const limb = (r0, r1, len) => {
            const rows = level === 'high' ? 5 : 3;
            const pts = [new THREE.Vector2(0.001, 0.03)];
            for (let i = 0; i <= rows; i++) {
                const u = i / rows;
                pts.push(new THREE.Vector2((r0 + (r1 - r0) * u) * (1 - 0.22 * Math.sin(u * Math.PI)), -len * u));
            }
            pts.push(new THREE.Vector2(0.001, -len - 0.03));
            return this.knead(new THREE.LatheGeometry(pts.reverse(), Math.max(5, n - 4)), 0.011);
        };
        const spike = (r, len, sides = level === 'high' ? 5 : 4) => new THREE.ConeGeometry(r, len, sides).translate(0, len / 2, 0);
        const pin = (r, len, bead) => [
            new THREE.CylinderGeometry(r, r * 0.25, len, 5).translate(0, -len / 2, 0), new THREE.SphereGeometry(bead, 7, 5)
        ];
        const G = {
            pelvis: ball(0.25, 0.2, 0.2, 0.02),
            belly: ball(0.2, 0.32, 0.17, 0.018).translate(0, 0.2, 0),
            chest: ball(0.4, 0.4, 0.31, 0.024).translate(0, 0.62, 0.02),
            hump: ball(0.4, 0.27, 0.27, 0.03).translate(0, 0.88, -0.12),
            shoulder: ball(0.18, 0.17, 0.18, 0.02),
            rib: new THREE.TorusGeometry(0.33, 0.032, 4, level === 'high' ? 7 : 4, 1.25).rotateX(Math.PI / 2),
            skull: ball(0.2, 0.25, 0.24, 0.014).translate(0, 0.13, 0.05),
            brow: ball(0.2, 0.06, 0.1, 0.012),
            jaw: ball(0.14, 0.07, 0.17, 0.01).translate(0, -0.05, 0.1),
            mouth: ball(0.12, 0.13, 0.12).translate(0, -0.03, 0.13),
            socket: ball(0.07, 0.075, 0.05),
            eye: new THREE.SphereGeometry(0.03, 6, 5),
            upper: limb(0.115, 0.085, 0.58), fore: limb(0.085, 0.135, 0.6),
            thigh: limb(0.135, 0.095, 0.5), shin: limb(0.095, 0.085, 0.42),
            hand: ball(0.13, 0.15, 0.09, 0.012), foot: ball(0.12, 0.075, 0.2, 0.012),
            claw: spike(0.032, 0.3), toe: spike(0.035, 0.14), tooth: spike(0.018, 0.075, 4), spine: spike(0.06, 0.2),
            gash: ball(0.075, 0.24, 0.04), wound: ball(0.12, 0.3, 0.05, 0.01),
            needle: pin(0.013, 0.62, 0.05),
            spear: pin(0.026, this.NEEDLE, 0.085)
        };
        return (this._geo[level] = G);
    },

    // A piece painted with one band of the picture, shaded darker underneath. Shared by every doll and puppet.
    _painted: {},
    painted(M, level, name, band, geo, tint) {
        const key = [level, name, band, tint].join();
        if (!this._painted[key]) {
            const o = new THREE.Mesh(geo);
            const g = geo.attributes;
            geo.computeBoundingBox();
            const s = geo.boundingBox.getSize(_ev2.clone());
            const long = geo.type !== 'SphereGeometry';
            const reps = Math.max(0.12, (long ? s.y : Math.max(s.x, s.z) * 2) * (band === 'clay' || band === 'mud' ? 1 : 0.5));
            M.b.paint(o, band, { swap: long, fold: long ? 2 : 1, u: [0, reps], tint });
            const C = o.geometry.attributes.color;
            for (let i = 0; i < C.count; i++) {
                const k = 0.86 + 0.16 * g.normal.getY(i);
                C.setXYZ(i, C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k);
            }
            this._painted[key] = M.b.weld(o.geometry) || o.geometry;
        }
        return this._painted[key];
    },

    // Where the needles go in: joint, place, the way they stick out. The same on the doll and the puppet.
    SITES: [
        ['spine', [-0.22, 0.78, 0.2], [-0.5, 0.5, 0.75]], ['shL', [0.04, 0.05, 0], [0.75, 0.75, 0.05]], ['spine', [0.2, 0.5, 0.24], [0.6, 0.1, 0.8]],
        ['spine', [0.08, 1.05, -0.22], [0.25, 0.8, -0.55]], ['shR', [-0.04, 0.05, 0], [-0.8, 0.65, -0.1]], ['head', [0.1, 0.33, 0.02], [0.45, 0.95, -0.1]],
        ['spine', [-0.26, 0.75, -0.2], [-0.6, 0.35, -0.75]], ['elbL', [0.04, -0.25, 0], [0.9, 0.25, 0.3]], ['hipR', [-0.08, -0.2, 0.04], [-0.8, 0.25, 0.5]],
        ['head', [-0.14, 0.24, 0], [-0.85, 0.6, -0.1]]
    ],

    // Points down its own -y, its bead at the origin. `big`: the puppet's.
    needle(M, big, level = 'medium') {
        const g = new THREE.Group();
        const kind = big ? 'spear' : 'needle';
        const [rod, bead] = this.geo(level)[kind];
        for (const [geo, name, tint] of [[rod, 'rod', 0xb9c2d0], [bead, 'bead', 0xd8302c]]) {
            const m = new THREE.Mesh(this.painted(M, level, kind + name, 'bone', geo, tint), M.skin);
            m.userData.shared = true;
            g.add(m);
        }
        return g;
    },

    // Feet at the parent's origin, facing +z: a starved clay ghoul, hunched over, arms down to its shins. `big`:
    // the puppet, with the large needles. Returns { j: joints, needles }.
    build(parent, M, level, big) {
        const H = this.H;
        const j = {};
        const joint = (name, par, x, y, z) => {
            const o = j[name] = new THREE.Object3D();
            o.position.set(x, y, z);
            o.rotation.order = 'YXZ';
            par.add(o);
            return o;
        };
        const G = this.geo(level);
        const set = (m, par, p, r) => {
            if (p) {
                m.position.fromArray(p);
            }
            if (r) {
                m.rotation.fromArray(r);
            }
            m.userData.shared = true;
            par.add(m);
            return m;
        };
        const add = (name, band, par, p, r) => set(new THREE.Mesh(this.painted(M, level, name, band, G[name]), band === 'ooze' ? M.glow : M.skin), par, p, r);
        // A cut-out from the picture, `bend`: wrapped round a body part of that radius.
        const cut = (name, w, par, p, r, o = {}) => {
            const key = [level, name, w, o.bend, o.hang].join();
            const geo = this._painted[key] || (this._painted[key] = M.b.bit(name, w, null, null, null, o).geometry);
            return set(new THREE.Mesh(geo, M.bits), par, p, r);
        };
        const hips = joint('hips', parent, 0, H.hip, 0);
        add('pelvis', 'mud', hips);
        const spine = joint('spine', hips, 0, H.spine, 0);
        add('belly', 'mud', spine);
        add('chest', 'clay', spine);
        add('hump', 'clay', spine);
        // Ribs show through; the middle of the chest is torn open and badly sewn up again.
        for (let i = 0; i < 3; i++) {
            for (const s of [1, -1]) {
                const r = add('rib', 'bone', spine, [0, 0.42 + i * 0.13, 0.02], [0, 0, 0]);
                r.rotation.y = s > 0 ? 0 : 1.25 - Math.PI;
                r.scale.set(1.12 - 0.05 * Math.abs(i - 1), 1, 0.9);
            }
        }
        add('wound', 'dark', spine, [0.03, 0.55, 0.3], [-0.05, 0, 0.12]);
        add('gash', 'ooze', spine, [0.03, 0.55, 0.325], [-0.05, 0, 0.12]);
        for (let i = 0; i < 3; i++) {
            cut('stitch', 0.24, spine, [0.06 - i * 0.03, 0.42 + i * 0.13, 0.385 - 0.012 * Math.abs(i - 1)], [-0.05, 0, 0.12 + 0.15 * (i % 2)], { mid: true });
        }
        // Sacking patched over the holes, straw coming out of the seams, and whose it is.
        cut('patch', 0.3, spine, [-0.05, 0.86, -0.13], [-0.25, Math.PI + 0.35, 0.15], { bend: 0.315 });
        cut('patch', 0.22, spine, [0.02, 0.62, 0.03], [0, 1.15, -0.2], { bend: 0.4 });
        cut('straw', 0.3, spine, [0, 1.02, 0.02], [0.35, 0.2, 0]);
        cut('straw', 0.22, spine, [0.4, 0.93, 0], [0, 0.6, -0.6]);
        cut('straw', 0.2, spine, [-0.36, 0.95, -0.06], [0, -0.5, 0.5]);
        cut('tag', 0.13, hips, [-0.2, 0.06, 0.17], [0.1, -0.5, 0.1], { hang: true });
        // A row of spikes down the back, and a crack that glows, since its owner mostly sees that side.
        for (let i = 0; i < 5; i++) {
            add('spine', i % 2 ? 'mud' : 'bone', spine, [0, 1.05 - i * 0.17, -0.26 - 0.08 * Math.sin(i / 4 * Math.PI) + 0.045 * i], [-0.9 - 0.25 * i, 0, 0]).scale.setScalar(1.25 - 0.14 * i);
        }
        for (const [x, y, z, r] of [[-0.16, 0.74, -0.275, 0.35], [-0.09, 0.5, -0.265, 0.15], [0.23, 0.8, -0.26, 0.9]]) {
            add('gash', 'ooze', spine, [x, y, z], [0.1, 0, r]).scale.set(0.3, x > 0 ? 0.35 : 0.55, 0.8);
        }
        const head = joint('head', spine, 0, H.neck - 0.08, 0.22);
        add('skull', 'clay', head);
        add('brow', 'clay', head, [0, 0.215, 0.2], [0.35, 0, 0]);
        add('mouth', 'dark', head);
        const jaw = joint('jaw', head, 0, -0.06, 0.04);
        add('jaw', 'mud', jaw);
        for (const s of [1, -1]) {
            add('socket', 'dark', head, [0.088 * s, 0.14, 0.255], [0, 0.35 * s, -0.25 * s]);
            add('eye', 'ooze', head, [0.088 * s, 0.135, 0.29]);
        }
        for (let i = 0; i < 6; i++) {
            const a = (i - 2.5) * 0.36;
            const x = Math.sin(a) * 0.12;
            const z = 0.13 + Math.cos(a) * 0.115;
            add('tooth', 'bone', head, [x, 0.025, z], [Math.PI - 0.1, 0, 0.1 * (i % 2 ? 1 : -1)]).scale.y = i % 2 ? 1.3 : 0.9;
            add('tooth', 'bone', jaw, [x * 0.95, -0.02, z - 0.035], [0.1, 0, 0]).scale.y = i % 2 ? 0.8 : 1.2;
        }
        for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
            const sh = joint('sh' + side, spine, 0.44 * s, 0.84, 0);
            add('shoulder', s > 0 ? 'clay' : 'mud', sh).scale.setScalar(s > 0 ? 1.15 : 0.95);
            add('upper', 'clay', sh);
            const elb = joint('elb' + side, sh, 0, -H.arm, 0);
            add('spine', 'bone', elb, [0, 0, -0.06], [-1.9, 0, 0]);
            add('fore', s > 0 ? 'mud' : 'clay', elb);
            add('hand', 'mud', elb, [0, -0.7, 0.01]);
            for (let i = 0; i < 4; i++) {
                add('claw', 'bone', elb, [(i - 1.5) * 0.065, -0.79, 0.03], [Math.PI - 0.35, 0, (i - 1.5) * 0.14]);
            }
            add('claw', 'bone', elb, [-0.12 * s, -0.68, 0.05], [Math.PI - 0.6, 0, 0.6 * s]).scale.setScalar(0.75);
            const hip = joint('hip' + side, hips, 0.15 * s, -0.04, 0);
            add('thigh', 'clay', hip);
            const knee = joint('knee' + side, hip, 0, -H.leg, 0);
            add('shin', 'mud', knee);
            const foot = add('foot', 'mud', knee, [0, -0.4, 0.07]);
            foot.userData.foot = true;
            for (let i = 0; i < 3; i++) {
                add('toe', 'bone', knee, [(i - 1) * 0.075, -0.42, 0.22], [1.75, 0, 0]);
            }
        }
        const up = new THREE.Vector3(0, 1, 0);
        const needles = this.SITES.map(([name, p, out]) => {
            const g = this.needle(M, big, level);
            const dir = new THREE.Vector3(...out).normalize();
            // Two thirds of it stick out.
            g.position.fromArray(p).addScaledVector(dir, (big ? this.NEEDLE : 0.62) * 0.66);
            g.quaternion.setFromUnitVectors(up, dir);
            g.visible = false;
            j[name].add(g);
            return g;
        });
        return { j, needles };
    },

    showNeedles(doll, n) {
        doll.needles.forEach((g, i) => {
            g.visible = i < n;
        });
    },

    // Poses the joints. `limp` 0..1: how much it just hangs, `walk` 0..1 and `phase`: the lurching walk,
    // `smash`: -1 arms thrown up, 0 none, 1 brought down, `crush` 0..1: folded up into a ball.
    pose(doll, o) {
        const j = doll.j;
        const s = Math.sin(o.phase);
        const c = Math.cos(o.phase);
        const L = o.limp;
        const w = o.walk;
        const breath = Math.sin(o.t * 1.9);
        const twitch = Math.max(0, Math.sin(o.t * 0.9) - 0.93) * 14 * Math.sin(o.t * 37) * (1 - L);
        const up = Math.max(0, -o.smash);
        const down = Math.max(0, o.smash);
        const Q = o.crush || 0;
        j.hips.rotation.set(0.1 + 0.1 * w - 0.12 * L, 0.2 * s * w, 0.1 * c * w);
        j.spine.rotation.set(0.34 + 0.16 * w - 0.2 * L + 0.03 * breath - 0.6 * up + 0.6 * down + 0.9 * Q, -0.3 * s * w, -0.13 * c * w);
        j.head.rotation.set(-0.3 - 0.1 * w + 0.45 * L + 0.35 * up - 0.3 * down + 1.1 * Q, 0.12 * twitch - 0.15 * s * w, 0.14 + 0.2 * L + 0.1 * c * w + 0.12 * twitch);
        j.jaw.rotation.x = 0.28 + 0.05 * breath + 0.45 * up + 0.3 * Q + 0.12 * Math.abs(twitch);
        // The left leg strides, the right one is dragged along behind it.
        j.hipL.rotation.set(-0.35 - 0.6 * s * w - 1.3 * Q + 0.15 * L, 0, 0.08);
        j.kneeL.rotation.x = 0.45 + 0.7 * Math.max(0, c) * w + 1.6 * Q - 0.2 * L;
        j.hipR.rotation.set(-0.3 + 0.35 * w + 0.3 * s * w - 1.3 * Q + 0.15 * L, 0.25 * w, -0.1);
        j.kneeR.rotation.x = 0.4 + 0.15 * w + 1.6 * Q - 0.2 * L;
        for (const [side, sg] of [['L', 1], ['R', -1]]) {
            const swing = sg * 0.45 * s * w + 0.03 * breath * sg;
            j['sh' + side].rotation.set(-0.42 * (1 - L) - swing - 2.3 * up - 1.0 * down - 0.7 * Q, 0, sg * (0.26 - 0.06 * L + 0.2 * up - 0.5 * Q));
            j['elb' + side].rotation.x = -0.35 * (1 - 0.6 * L) - 0.35 * w - 0.7 * up - 0.1 * down - 1.7 * Q;
        }
    }
};

class RagDoll extends Enemy {
    constructor(def, x, y, z) {
        super(def, x, y, z);
        this.friend = true;
        this.noLoot = true;
        this.owner = '';
        this.needles = 0;
        this.rec = null;        // host: what enemies target
        this.phase = 0;
        this.body = new THREE.Group();
        this.root.add(this.body);
        this.doll = RagKit.build(this.body, RagKit.mats(), DETAIL.enemies, true);
        this.dying = null;
        this.stepped = 1;
        Sfx.preload(Sfx.group('ragdoll-'));
    }

    // Out of the room's group, so everyone's shots pass through it.
    release() {
        if (Magic.group && this.root.parent !== Magic.group && !this.dead) {
            Magic.group.add(this.root);
        }
    }

    get growing() {
        return !!this.action && this.action.name === 'grow';
    }

    // Threat scaling is for the others.
    scaleHealth() {}

    partById() {
        return null;
    }

    debugText() {
        return `PUPPET #${this.id}   ${this.thought || this.intent || ''}\nhp ${Math.ceil(this.hp)}/${this.maxHp}   needles ${this.needles}`;
    }

    // Painted: its batch carries colours and picture coordinates.
    syncBatch() {
        if (Batch.supported() && !this.batch) {
            this.batch = new MeshBatch(this.root, { bounds: new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.5), colors: true, uvs: true });
        }
        super.syncBatch();
    }

    packState() {
        return [this.owner, this.needles];
    }

    applyState(a) {
        this.owner = String(a[0]);
        this.needles = a[1] | 0;
        this.release();
        RagKit.showNeedles(this.doll, this.needles);
    }

    animate(dt) {
        const a = this.action;
        const K = WeaponKit;
        const sp = Math.hypot(this.vel.x, this.vel.z);
        this.phase += sp * dt * 1.9;
        this.walk = K.lerp(this.walk || 0, clamp01(sp / 3), 1 - Math.exp(-8 * dt));
        let smash = 0;
        let up = 1;
        let crush = 0;
        let size = 1;
        if (a && a.name === 'grow') {
            up = K.e('outBack', a.t, 0, a.dur);
            smash = -0.8 * (1 - K.e('inOutCubic', a.t, a.dur * 0.55, a.dur));
            if (Math.random() < dt * 40) {
                const r = Math.random() * 6.28;
                Enemies.fx.emit(this.pos.x + Math.cos(r) * 0.6, this.visY + 0.1, this.pos.z + Math.sin(r) * 0.6, Math.cos(r) * 0.8, 1.2, Math.sin(r) * 0.8, Magic.spore, 0.7, 2, 1.5);
            }
        } else if (a && a.name === 'smash') {
            if (!a.thud && a.t >= a.wind) {
                a.thud = true;
                Sfx.clip('ragdoll-hit', this.pos, { gain: 0.7, rate: 0.95 + 0.1 * Math.random() });
            }
            smash = -K.e('outCubic', a.t, 0, a.wind * 0.75) + 2 * K.e('inCubic', a.t, a.wind * 0.75, a.wind) - K.e('inOutCubic', a.t, a.wind + 0.12, a.dur);
        } else if (a && a.name === 'crush') {
            // Squeezed in three goes, each harder: folded up, then down to a lump the size of a fist.
            const T = a.dur;
            crush = K.e('outCubic', a.t, 0, T * 0.45);
            size = 1 - 0.35 * K.e('outCubic', a.t, 0, T * 0.22) - 0.33 * K.e('outCubic', a.t, T * 0.3, T * 0.5) - 0.24 * K.e('outCubic', a.t, T * 0.58, T * 0.78);
            if (!a.thud) {
                a.thud = true;
                Sfx.clip('ragdoll-crush', this.pos, { gain: 0.9 });
            }
            if (Math.random() < dt * 60) {
                GroundFX.spawnDust(_ev2.copy(this.pos).setY(this.pos.y + 1.1), WeaponKit.sphereDir().multiplyScalar(1.5), new THREE.Color(RagKit.CLAY), 0.12, 0.45, 0.5, 0.45);
            }
        }
        RagKit.pose(this.doll, { t: Enemies.time, limp: 0.1, walk: this.walk, phase: this.phase, smash, crush });
        const bob = 0.05 * Math.abs(Math.sin(this.phase)) * this.walk;
        const shake = 0.05 * crush * Math.sin(Enemies.time * 90);
        this.body.position.set(shake, (up - 1) * 2.6 - bob + 1.15 * (1 - size), 0);
        this.body.rotation.set(0, crush * 2.2 * (1 - size), crush * 0.5 * (1 - size));
        this.body.scale.set(size * (1 + 0.25 * crush * size), size, size * (1 + 0.25 * crush * size));
        // A thud as the good foot comes down.
        const step = Math.sin(this.phase) > 0 ? 1 : -1;
        if (step !== this.stepped && this.onGround && sp > 1) {
            Sfx.clip('ragdoll-step', this.pos, { gain: 0.35, gap: 0.1, rate: step > 0 ? 1 : 0.85 });
        }
        this.stepped = step;
        // Spores leak out of the seam, more with every needle.
        if (this.onScreen && Math.random() < dt * (3 + 2 * this.needles)) {
            const p = this.doll.j.spine.localToWorld(_ev2.set((Math.random() - 0.5) * 0.3, Math.random() * 0.5, 0.28));
            Enemies.fx.emit(p.x, p.y, p.z, 0, 0.25, 0, Magic.spore, 0.8, -0.1, 1.5);
        }
    }

    // `lastHeavy`: it burst, so nothing is left. Otherwise it comes apart where it stands.
    die(dir) {
        const r = v => Math.round(v * 100) / 100;
        Enemies.emit(['d', this.id, r(dir.x), r(dir.y), r(dir.z), this.lastHeavy ? 1 : 0]);
        Enemies.kill(this);
        if (!this.puppet) {
            Puppets.lost(this);
        }
        this.stop();
        this.action = null;
        const j = this.doll.j;
        this.dying = {
            t: 0,
            bits: [j.head, j.shL, j.shR, j.hipL, j.hipR, j.spine].map(o => ({
                o, v: new THREE.Vector3((Math.random() - 0.5) * 2, 0.8 + Math.random() * 1.6, (Math.random() - 0.5) * 2), turn: (Math.random() - 0.5) * 5
            }))
        };
        if (this.lastHeavy) {
            this.root.visible = false;
            return;
        }
        // Loose pieces fall by themselves: out of their joints and into the body's space.
        for (const b of this.dying.bits) {
            this.body.attach(b.o);
        }
        Sfx.clip('ragdoll-break', this.pos, { gain: 0.8 });
        Enemies.fx.burst(_ev2.copy(this.pos).setY(this.pos.y + 1.1), 30, Magic.spore, 1.8, 0.9, { up: 0.6, grav: 1, drag: 2 });
        for (let i = 0; i < 8; i++) {
            GroundFX.spawnDust(_ev2, WeaponKit.sphereDir().multiplyScalar(2), new THREE.Color(RagKit.CLAY), 0.25, 1, 0.8, 0.5);
        }
    }

    updateDying(dt) {
        const d = this.dying;
        d.t += dt;
        if (this.lastHeavy) {
            return d.t > 0.1;
        }
        for (const b of d.bits) {
            const p = b.o.position;
            b.v.y -= GRAV * dt;
            p.addScaledVector(b.v, dt);
            b.o.rotation.x += b.turn * dt;
            if (p.y < 0.16) {
                p.y = 0.16;
                b.v.set(b.v.x * 0.5, Math.max(0, -b.v.y * 0.25), b.v.z * 0.5);
                b.turn *= 0.5;
            }
        }
        this.doll.j.hips.position.y = Math.max(0.16, RagKit.H.hip - 5 * d.t * d.t);
        this.root.position.y -= dt * 0.5 * Math.max(0, d.t - 1.3);
        return d.t > 2.4;
    }
}

class RagDollMind extends HiveMind {
    hear() {}
    onHurt() {}
    died() {}

    update(dt, now) {
        const C = CONFIG.magic.puppet;
        const foes = Enemies.list.filter(o => !o.dead && !o.friend && !o.immune && !o.def.noKill);
        for (const e of this.members.slice()) {
            if (e.dead) {
                continue;
            }
            const by = Players.get(e.owner);
            if (!by || !by.inRoom) {
                e.die(new THREE.Vector3(0, 0, 1));
                continue;
            }
            Enemies.enterLayer(e);
            const a = e.action;
            if (a) {
                e.stop();
                this.act(e, a, by, C);
                continue;
            }
            let prey = null;
            let best = Infinity;
            for (const o of foes) {
                const d = Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) + 2 * Math.abs(o.pos.y - e.pos.y) - o.radius;
                if (d < best) {
                    best = d;
                    prey = o;
                }
            }
            const T = prey || by;
            const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z);
            e.intent = prey ? 'chase' : 'idle';
            e.thought = prey ? 'fighting for ' + (by.name || 'you') : 'following';
            if (prey && d < C.reach * 0.85 + prey.radius && Math.abs(prey.pos.y - e.pos.y) < 1.8) {
                e.stop();
                e.face(prey.pos.x, prey.pos.z);
                if (e.onGround && e.cool('smash')) {
                    e.cd.smash = C.every;
                    e.action = { name: 'smash', t: 0, dur: 0.6, wind: 0.28, hit: false, lock: true, prey: prey.id };
                }
            } else if (prey || d > C.follow) {
                this.walk(e, T.pos, C.speed, now);
            } else {
                e.stop();
            }
        }
        Enemies.enterLayer(null);
    }

    // To the nearest place it can stand: some seats (the Hoard King's) have nothing to stand on around them.
    walk(e, at, speed, now) {
        const nav = Enemies.nav;
        let { x, z } = at;
        if (nav.blocked[nav.cell(x, z)]) {
            const c = nav.nearest(x, z, i => nav.open(i), 24);
            if (c >= 0) {
                x = nav.cx(c);
                z = nav.cz(c);
            }
        }
        if (Math.hypot(x - e.pos.x, z - e.pos.z) < 0.4) {
            e.stop();
            e.face(at.x, at.z);
        } else {
            e.navTo(x, z, speed, now);
        }
    }

    act(e, a, by, C) {
        if (a.name === 'smash') {
            const o = Enemies.get(a.prey);
            if (o) {
                e.face(o.pos.x, o.pos.z);
            }
            if (!a.hit && a.t >= a.wind) {
                a.hit = true;
                if (o && !o.dead && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < C.reach + o.radius && Math.abs(o.pos.y - e.pos.y) < 2.4) {
                    const k = Magic.boost(by, 'doll');
                    // The infection first, so a killing blow passes it on.
                    Magic.infect(o, by, Puppets.rot(e) * k, true);
                    Twists.strike(o, C.damage * k, by, e.rec.eye.clone(), e.rec);
                }
            }
        }
        if (!a.air && a.t >= (a.dur || 0.4)) {
            e.action = null;
            if (a.name === 'crush') {
                Puppets.pop(e, by);
            }
        }
    }
}

// The players' puppets, one each. The host makes, pricks and crushes them; guests ask through their casts.
const Puppets = {
    el: null,
    shown: '',
    askT: -9,           // when the local player last asked for one
    goneT: -9,          // when the local player's last one was gone
    had: false,
    until: new Map(),   // host: when each player may make another one

    now() {
        return performance.now() / 1000;
    },

    of(id) {
        return Enemies.list.find(e => e.type === 'ragdoll' && !e.dead && e.owner === id) || null;
    },

    addTargets(out) {
        for (const e of Enemies.list) {
            if (e.type === 'ragdoll' && !e.dead && e.rec) {
                e.rec.eye.copy(e.pos).y += e.height * 0.8;
                e.rec.hpF = Math.max(0, e.hp / e.maxHp);
                e.rec.onGround = e.onGround;
                out.push(e.rec);
            }
        }
        return out;
    },

    // Every frame: notices when the local player's puppet is gone.
    update() {
        const has = !!(Players.local && this.of(Players.local.id));
        if (this.had && !has) {
            this.goneT = this.now();
        }
        this.had = has;
        this.drawHud();
    },

    // The local player's puppet's health, above their own.
    drawHud() {
        if (!this.el) {
            const box = document.createElement('div');
            box.id = 'puppetHp';
            box.hidden = true;
            box.innerHTML = '<div><span>Puppet</span><span></span></div><i><b></b></i>';
            document.getElementById('hud').appendChild(box);
            this.el = { box, text: box.querySelectorAll('span')[1], fill: box.querySelector('b') };
        }
        const e = this.had ? this.of(Players.local.id) : null;
        const key = e ? Math.ceil(e.hp) + '/' + e.needles : '';
        if (key === this.shown) {
            return;
        }
        this.shown = key;
        this.el.box.hidden = !e;
        if (e) {
            this.el.text.textContent = Math.ceil(e.hp) + ' / ' + e.maxHp;
            this.el.fill.style.transform = 'scaleX(' + clamp01(e.hp / e.maxHp) + ')';
        }
    },

    reset() {
        this.had = false;
        this.askT = this.goneT = -9;
        this.until.clear();
    },

    asked() {
        this.askT = this.now();
    },

    // Seconds until the local player may make one. (A guest waits a moment for the host's answer.)
    wait() {
        const now = this.now();
        return Math.max(0, CONFIG.magic.puppet.wait - (now - this.goneT), (Enemies.puppets ? 0.7 : 0.2) - (now - this.askT));
    },

    // Room for it right in front of a player, on the floor they stand on; null in a room with no enemies to come.
    spot(by) {
        if (!Enemies.nav || !Enemies.group) {
            return null;
        }
        const dir = Magic.flatDir(by.aim, by.yaw);
        const def = Enemies.defs.ragdoll;
        const eye = by.eye.clone();
        for (const d of [2, 1.6, 1.2, 0.9]) {
            const p = new THREE.Vector3(by.pos.x + dir.x * d, 0, by.pos.z + dir.z * d);
            p.y = Enemies.floorAt(p.x, by.pos.y + 0.3, p.z);
            const c = Enemies.nav.cell(p.x, p.z);
            if (by.pos.y - p.y < 1.5 && !Enemies.nav.blocked[c] && !Enemies.hits(_ev.copy(p).setY(p.y + 0.02), def.radius, def.height) &&
                Magic.clear(eye, _ev2.copy(p).setY(eye.y).clone())) {
                return p;
            }
        }
        return null;
    },

    // What its hits infect with, damage a second.
    rot(e) {
        return CONFIG.magic.infect.dps + CONFIG.magic.infect.perNeedle * e.needles;
    },

    conjure(by) {
        const at = !this.of(by.id) && !(this.now() < (this.until.get(by.id) || 0) - 0.5) && this.spot(by);
        if (!at) {
            return;
        }
        const C = CONFIG.magic.puppet;
        const dir = Magic.flatDir(by.aim, by.yaw);
        Enemies.spawnLive('ragdoll', at.x, at.y, at.z, e => {
            e.owner = by.id;
            e.hp = e.maxHp = C.hp;
            e.spd = e.atk = 1;
            e.yaw = e.faceYaw = Math.atan2(dir.x, dir.z);
            e.rec = Players.make('puppet' + e.id, { name: 'Puppet', pos: e.pos, vel: e.vel });
            e.rec.friend = e;
            e.rec.lure = C.lure;
            e.release();
            // Under the floor until its first frame.
            e.body.position.y = -2.6;
            e.action = { name: 'grow', t: 0, dur: C.grow, lock: true };
        });
        Sfx.clip('ragdoll-rise', at, { gain: 0.8 });
    },

    // One more needle. It costs health but never the last of it.
    needle(by) {
        const C = CONFIG.magic.puppet;
        const e = this.of(by.id);
        if (!e || e.growing || e.needles >= C.needles) {
            return;
        }
        e.needles++;
        e.hp = Math.max(1, e.hp - C.needleHp);
        RagKit.showNeedles(e.doll, e.needles);
    },

    burst(by) {
        const e = this.of(by.id);
        if (e && !e.growing && !(e.action && e.action.name === 'crush')) {
            e.stop();
            // Nothing can take it now, or its needles would be lost.
            e.immune = true;
            e.action = { name: 'crush', t: 0, dur: CONFIG.magic.puppet.squeeze, lock: true };
        }
    },

    // Host: it is crushed, and its needles fly: each at an enemy it can reach, shared out nearest first, the rest
    // all round.
    pop(e, by) {
        const C = CONFIG.magic.puppet;
        const k = Magic.boost(by, 'doll');
        const at = Magic.mid(e);
        const rot = this.rot(e) * k;
        const near = [];
        const far = [];
        Magic.around(at, C.radius, e, o => near.push(o));
        Magic.around(at, C.fling.range, e, o => far.push(o));
        far.sort((a, b) => a.pos.distanceToSquared(at) - b.pos.distanceToSquared(at));
        const dirs = [];
        const n = e.needles * C.volley;
        for (let i = 0; i < n; i++) {
            const o = far[i % (far.length || 1)];
            const a = i / n * Math.PI * 2;
            // A little beside each other, but never past the enemy.
            const to = o && Magic.mid(o).sub(at);
            const side = o && (i % 2 ? 1 : -1) * o.radius * 0.5 * Math.random();
            dirs.push(o ? to.add(new THREE.Vector3(to.z, 0, -to.x).normalize().multiplyScalar(side)).normalize() : new THREE.Vector3(Math.sin(a), 0.1 * (i % 3 - 1), Math.cos(a)));
        }
        e.lastHeavy = true;
        e.die(new THREE.Vector3(0, 0, 1));
        for (const p of Magic.blast(1, at, C.radius, dirs)) {
            Object.assign(p, { hit: new Set(), by, rot, damage: C.perNeedle * k });
        }
        for (const o of near) {
            Magic.infect(o, by, rot, true);
            Twists.strike(o, C.crush * k, by, at.clone());
        }
    },

    // Host: one is gone, however it went.
    lost(e) {
        this.until.set(e.owner, this.now() + CONFIG.magic.puppet.wait);
    }
};

Enemies.register('ragdoll', {
    name: 'Puppet',
    color: 0xa8cf3a,
    hp: CONFIG.magic.puppet.hp,
    radius: 0.5,
    height: 2.3,
    cull: 2.4,
    move: { accel: 7, decel: 12, turn: 6, reach: 1.4 },
    brain: {},
    create: (def, x, y, z) => new RagDoll(def, x, y, z),
    mind: def => new RagDollMind(def)
});
