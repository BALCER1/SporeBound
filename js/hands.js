const HandKit = {
    PALM: 0.02,
    _v: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
    _m: new THREE.Matrix4(),

    basis(fingers, back, out = new THREE.Quaternion()) {
        const [x, y, z] = HandKit._v;
        z.fromArray(fingers).normalize().negate();
        y.fromArray(back).addScaledVector(z, -y.dot(z)).normalize();
        x.crossVectors(y, z);
        return out.setFromRotationMatrix(HandKit._m.makeBasis(x, y, z));
    }
};

// The shapes of a hand: smooth tubes (`loft`) round every finger segment, the palm and the wrist. Each
// piece comes in two halves with one shared surface: `shell`, the back of the hand, and `flesh`, the
// palm side. The backs are kept plain, wrist to fingertip, for markings: their texture runs along the
// hand (v 0 at the wrist, 1 at the tip of the middle finger) and across each piece (u 0.5 on its middle
// line, `UV_WIDE` metres for the whole width).
const HandShapes = {
    // Hand detail per level: local hands follow `DETAIL.guns`, teammates' hands `DETAIL.remoteGuns`.
    // round: points round a finger, along: rings along a finger segment, cap: rings of a rounded end,
    // palm: points round and rings along the palm, cuff: points round the cuff.
    LEVELS: {
        high: { round: 16, along: 4, cap: 3, palm: [40, 16], cuff: 32 },
        medium: { round: 10, along: 3, cap: 2, palm: [24, 9], cuff: 18 },
        potato: { round: 6, along: 2, cap: 1, palm: [12, 6], cuff: 10 }
    },
    q: null,
    WRIST: 0.046,
    LONG: 0.125,
    UV_WIDE: 0.1,

    // The palm from the wrist to past the knuckles: [z, half width, half height, middle y, squareness
    // (2 = an ellipse)].
    PALM: [
        [0.046, 0.0238, 0.0176, 0.0022, 2.1],
        [0.036, 0.0242, 0.0168, 0.0016, 2.2],
        [0.025, 0.0272, 0.0158, 0.0008, 2.4],
        [0.011, 0.0306, 0.0154, 0, 2.7],
        [-0.004, 0.0318, 0.0148, 0, 2.8],
        [-0.017, 0.0317, 0.0134, -0.0004, 2.8],
        [-0.026, 0.0306, 0.0112, -0.0012, 2.6],
        [-0.032, 0.0278, 0.0078, -0.002, 2.4],
        [-0.0355, 0.0215, 0.0038, -0.0024, 2.2]
    ],
    // How far each knuckle stands up from the back of the hand, and where they are.
    KNUCKLE: { up: 0.0024, z: -0.0235, x: [-0.0215, -0.0072, 0.0072, 0.0215] },

    // A closed tube through `rings` ([z, half width, half height, middle y, squareness], back to front)
    // with `n` points round it. `tail` / `nose`: the ends come together in a point there (z, y).
    // `shape(v)` may move each point. Returns { shell, flesh }: its upper and lower half.
    loft(rings, n, o = {}) {
        const pos = [];
        const v = new THREE.Vector3();
        const put = (x, y, z) => {
            v.set(x, y, z);
            if (o.shape) {
                o.shape(v);
            }
            pos.push(v.x, v.y, v.z);
        };
        for (const [z, rx, ry, cy, e] of rings) {
            for (let i = 0; i < n; i++) {
                const a = i / n * Math.PI * 2;
                const c = Math.cos(a);
                const s = Math.sin(a);
                put(rx * Math.sign(c) * Math.pow(Math.abs(c), 2 / e), cy + ry * Math.sign(s) * Math.pow(Math.abs(s), 2 / e), z);
            }
        }
        const upper = [];
        const lower = [];
        const half = i => (i < n / 2 ? upper : lower);
        for (let r = 0; r < rings.length - 1; r++) {
            for (let i = 0; i < n; i++) {
                const a = r * n + i;
                const b = r * n + (i + 1) % n;
                half(i).push(a, a + n, b, b, a + n, b + n);
            }
        }
        for (const [end, first] of [[o.tail, 0], [o.nose, (rings.length - 1) * n]]) {
            if (!end) {
                continue;
            }
            const tip = pos.length / 3;
            put(0, end[1], end[0]);
            for (let i = 0; i < n; i++) {
                const a = first + i;
                const b = first + (i + 1) % n;
                half(i).push(...(end === o.nose ? [a, tip, b] : [a, b, tip]));
            }
        }
        // Normals of the whole surface, so the two halves meet without a seam.
        const whole = new THREE.BufferGeometry();
        whole.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        whole.setIndex(upper.concat(lower));
        whole.computeVertexNormals();
        const cut = index => {
            const g = new THREE.BufferGeometry();
            for (const name of ['position', 'normal']) {
                const from = whole.attributes[name].array;
                const arr = new Float32Array(index.length * 3);
                index.forEach((k, i) => arr.set(from.subarray(k * 3, k * 3 + 3), i * 3));
                g.setAttribute(name, new THREE.BufferAttribute(arr, 3));
            }
            return g;
        };
        return { shell: cut(upper), flesh: cut(lower) };
    },

    // `from`: how far along the hand (z) this piece's own origin is when the hand is open.
    uvs(geo, from = 0) {
        const S = HandShapes;
        const pos = geo.attributes.position;
        const uv = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
            uv[i * 2] = 0.5 + pos.getX(i) / S.UV_WIDE;
            uv[i * 2 + 1] = (S.WRIST - from - pos.getZ(i)) / S.LONG;
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        return geo;
    },
    both(piece, from) {
        HandShapes.uvs(piece.shell, from);
        HandShapes.uvs(piece.flesh, from);
        return piece;
    },
    merge(list) {
        const out = new THREE.BufferGeometry();
        for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
            const arr = new Float32Array(list.reduce((n, g) => n + g.attributes.position.count, 0) * size);
            let o = 0;
            for (const g of list) {
                arr.set(g.attributes[name].array, o);
                o += g.attributes[name].array.length;
            }
            out.setAttribute(name, new THREE.BufferAttribute(arr, size));
        }
        list.forEach(g => g.dispose());
        return out;
    },

    // `list` (rows of numbers, evenly spaced) read at `k` 0..1 along a smooth curve through the rows.
    curve(list, k) {
        const f = k * (list.length - 1);
        const i = Math.min(list.length - 2, Math.floor(f));
        const t = f - i;
        const at = n => list[Math.max(0, Math.min(list.length - 1, n))];
        const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        return b.map((v, n) => v + 0.5 * t * (c[n] - a[n] + t * (2 * a[n] - 5 * v + 4 * c[n] - d[n] + t * (3 * (v - c[n]) + d[n] - a[n]))));
    },

    // One finger segment, `len` metres from its joint (the origin) toward -z. It starts with a ball round
    // that joint as wide as the segment before it ends (`r0`), so a bent finger stays closed and round,
    // narrows a little (`waist`) and ends as wide as the next joint (`r1`) or, `tip`, in a fingertip.
    segment(r0, r1, len, tip, from) {
        const S = HandShapes;
        const q = S.q;
        const rings = [];
        for (let i = 1; i <= q.cap; i++) {
            const a = i / (q.cap + 1) * Math.PI / 2;
            rings.push([r0 * Math.cos(a), r0 * Math.sin(a), r0 * Math.sin(a), 0, 2]);
        }
        const waist = tip ? 0.03 : 0.07;
        for (let i = 0; i <= q.along; i++) {
            const k = i / q.along;
            const r = (r0 + (r1 - r0) * k) * (1 - waist * Math.sin(k * Math.PI));
            rings.push([-len * k, r, r, 0, 2]);
        }
        if (!tip) {
            return S.both(S.loft(rings, q.round, { tail: [r0, 0] }), from);
        }
        // The fingertip: a little longer than a ball, its top sloping down to the pad.
        const long = r1 * 1.12;
        for (let i = 1; i <= q.cap; i++) {
            const a = i / (q.cap + 1) * Math.PI / 2;
            rings.push([-len - long * Math.sin(a), r1 * Math.cos(a), r1 * Math.cos(a) * 0.96, -r1 * 0.12 * Math.sin(a), 2]);
        }
        return S.both(S.loft(rings, q.round, { tail: [r0, 0], nose: [-len - long, -r1 * 0.12] }), from);
    },

    build(level) {
        const S = HandShapes;
        const q = S.q = S.LEVELS[level] || S.LEVELS.high;

        const K = S.KNUCKLE;
        const rings = [];
        for (let i = 0; i <= q.palm[1]; i++) {
            rings.push(S.curve(S.PALM, i / q.palm[1]));
        }
        const palm = S.both(S.loft(rings, q.palm[0], {
            nose: [-0.0365, -0.0026],
            shape: v => {
                if (v.y <= 0) {
                    // A hollow in the middle of the palm.
                    v.y += 0.0022 * Math.exp(-Math.pow(v.x / 0.014, 2) - Math.pow((v.z + 0.004) / 0.017, 2));
                    return;
                }
                const near = K.x.reduce((m, x) => Math.max(m, Math.exp(-Math.pow((v.x - x) / 0.0046, 2))), 0);
                v.y += K.up * near * Math.exp(-Math.pow((v.z - K.z) / 0.0075, 2)) * Math.min(1, v.y / 0.006);
            }
        }), 0);

        // The ball of the thumb. It is part of the palm and stays still: only the thumb itself turns.
        const mound = [];
        const m = q.cap * 2 + 1;
        for (let i = 1; i <= m; i++) {
            const a = i / (m + 1) * Math.PI;
            // Fullest near the thumb, thinning toward the wrist.
            const full = Math.sin(a) * (1 - 0.34 * Math.cos(a));
            mound.push([0.006 + 0.026 * Math.cos(a), 0.0142 * full, 0.0108 * full, 0.0012 * Math.cos(a), 2]);
        }
        const base = S.both(S.loft(mound, q.round, { tail: [0.032, 0.0012], nose: [-0.02, -0.0012] }), 0.01);

        const finger = (l1, l2, k) => ({
            prox: S.segment(0.0071 * k, 0.0065 * k, l1, false, -0.028),
            dist: S.segment(0.0065 * k, 0.0058 * k, l2, true, -0.028 - l1),
            len: [l1, l2]
        });

        // The cuff: a soft sleeve that widens to a rolled hem, closed behind.
        const cuff = S.both(S.loft([
            [0.0365, 0.0262, 0.0188, 0.002, 2.1],
            [0.037, 0.0276, 0.0202, 0.0021, 2.1],
            [0.044, 0.0302, 0.0226, 0.0025, 2.05],
            [0.05, 0.0322, 0.0242, 0.0025, 2],
            [0.0535, 0.0335, 0.0252, 0.0025, 2],
            [0.0565, 0.0325, 0.0243, 0.0025, 2],
            [0.0575, 0.029, 0.0212, 0.0025, 2]
        ].reverse(), q.cuff, { tail: [0.0595, 0.0025] }), 0);

        // A thin band round the cuff.
        const ring = (z, r) => [z, r * 1.25, r * 0.935, 0.0024, 2.05];
        const trim = S.both(S.loft([ring(0.0465, 0.0244), ring(0.0462, 0.0256), ring(0.0432, 0.0252), ring(0.0429, 0.0238)], q.cuff), 0);

        return {
            palm,
            fingers: { index: finger(0.023, 0.018, 1), middle: finger(0.025, 0.019, 1.02), ring: finger(0.023, 0.017, 1), little: finger(0.019, 0.015, 0.92) },
            thumb: {
                base,
                prox: S.segment(0.0092, 0.0081, 0.021, false, 0.002), dist: S.segment(0.0081, 0.0072, 0.017, true, -0.019), len: [0.021, 0.017]
            },
            cuff: S.merge([cuff.shell, cuff.flesh]), trim: S.merge([trim.shell, trim.flesh])
        };
    }
};

const _hp = new THREE.Vector3();
const _hq = new THREE.Quaternion();
const _hs = new THREE.Vector3();
const _hm = new THREE.Matrix4();

class Hand {
    constructor(pair, side) {
        this.pair = pair;
        this.side = side;
        this.name = side < 0 ? 'left' : 'right';
        const tx = -side;
        this.tx = tx;

        const G = Hands.geometry(pair.lod);
        this.root = new THREE.Group();
        this.root.name = 'hand:' + this.name;
        this.meshes = { shell: [], flesh: [], cuff: [], trim: [] };
        // `userData.handGeo` is the piece's path in the geometry set, so `Hands.setDetail` can swap it.
        const mk = (path, parent, pos) => {
            const piece = Hands.piece(G, path);
            for (const region of ['flesh', 'shell']) {
                const m = new THREE.Mesh(piece[region], pair.material(region));
                m.userData.handGeo = path + '.' + region;
                if (pos) {
                    m.position.fromArray(pos);
                }
                parent.add(m);
                this.meshes[region].push(m);
            }
        };
        const group = (parent, pos, rot) => {
            const g = new THREE.Group();
            g.position.fromArray(pos);
            if (rot) {
                g.rotation.fromArray(rot);
            }
            parent.add(g);
            return g;
        };
        const digit = (path, parent, pos, splay) => {
            const knuckle = group(parent, pos, [0, splay, 0]);
            mk(path + '.prox', knuckle);
            const joint = group(knuckle, [0, 0, -Hands.piece(G, path).len[0]]);
            mk(path + '.dist', joint);
            return { knuckle, joint };
        };

        mk('palm', this.root);
        this.fingers = ['index', 'middle', 'ring', 'little'].map((name, i) => {
            const x = tx * (0.0215 - i * 0.0143);
            return digit('fingers.' + name, this.root, [x, -0.002, -0.028 - (i === 1 ? 0.001 : 0) + (i === 3 ? 0.003 : 0)], -x * 6);
        });
        this.thumb = group(this.root, [tx * 0.027, -0.006, 0.01]);
        mk('thumb.base', this.root, [tx * 0.0205, -0.0055, 0.01]);
        this.thumbDigit = digit('thumb', this.thumb, [0, 0, -0.008], -tx * 0.7);
        this.digits = { inner: 0, index: 0, middle: 1, ring: 2, outer: 3, little: 3, thumb: 4 };
        this.bends = [0, 0, 0, 0, 0];

        for (const region of ['cuff', 'trim']) {
            const m = new THREE.Mesh(G[region], pair.material(region));
            m.userData.handGeo = region;
            this.root.add(m);
            this.meshes[region].push(m);
        }

        this.sockets = {
            wrist: group(this.root, [0, 0.0025, 0.044]),
            back: group(this.root, [0, 0.019, 0]),
            palm: group(this.root, [0, -0.017, -0.004]),
            knuckles: group(this.root, [0, 0.004, -0.032])
        };
        this.items = {};

        this.rest = { p: [side * 0.22, -0.42, -0.2], fingers: [0, 1, -0.3], back: [side * 0.3, 0, 1], curl: 0.5 };

        this.pos = new THREE.Vector3();
        this.quat = new THREE.Quaternion();
        this.curl = 0;
        this.prev = { p: new THREE.Vector3(), q: new THREE.Quaternion(), c: 0, ok: false };
        this.cmds = [];
        this.ncmd = 0;
        this.off = new THREE.Vector3();
        this.extraCurl = 0;
        this.scaleUp = 0;
        this.hidden = false;
        this.fromRest = false;
        this.moved = 0;
    }

    to(target, weight = 1) {
        if (!(weight > 0) || target === null || target === undefined) {
            return this;
        }
        let c = this.cmds[this.ncmd];
        if (!c) {
            c = this.cmds[this.ncmd] = { target: null, w: 0 };
        }
        c.target = target;
        c.w = Math.min(1, weight);
        this.ncmd++;
        return this;
    }
    track(t, keys) {
        for (const k of keys) {
            this.to(k[2], WeaponKit.e(k[3] || 'inOutCubic', t, k[0], k[1]));
        }
        return this;
    }
    nudge(x, y, z) {
        this.off.x += x;
        this.off.y += y;
        this.off.z += z;
        return this;
    }
    squeeze(v) {
        this.extraCurl += v;
        return this;
    }
    bend(digit, v) {
        this.bends[typeof digit === 'number' ? digit : this.digits[digit]] += v;
        return this;
    }
    pop(v) {
        this.scaleUp += v;
        return this;
    }
    hide() {
        this.hidden = true;
        return this;
    }

    attach(socket, obj) {
        this.detach(socket);
        this.sockets[socket].add(obj);
        this.items[socket] = obj;
        this.pair.setLayer(obj);
        return obj;
    }
    detach(socket) {
        const obj = this.items[socket];
        if (obj) {
            obj.parent.remove(obj);
            delete this.items[socket];
        }
        return obj || null;
    }

    _begin(base) {
        this.ncmd = 0;
        this.off.set(0, 0, 0);
        this.extraCurl = 0;
        this.scaleUp = 0;
        this.bends.fill(0);
        this.hidden = false;
        this.fromRest = !base;
        this.to(base || this.rest);
    }

    _solve(f) {
        const P = this.pair;
        let first = true;
        this.moved = 0;
        for (let i = 0; i < this.ncmd; i++) {
            const c = this.cmds[i];
            if (!P.resolve(c.target, _hp, _hq)) {
                continue;
            }
            if (first) {
                this.pos.copy(_hp);
                this.quat.copy(_hq);
                this.curl = P._curl;
                first = false;
            } else {
                this.pos.lerp(_hp, c.w);
                this.quat.slerp(_hq, c.w);
                this.curl += (P._curl - this.curl) * c.w;
                this.moved += c.w;
            }
        }
        const visible = !this.hidden && !first && (!this.fromRest || this.moved > 0.01);
        this.root.visible = visible;
        if (!visible) {
            this.prev.ok = false;
            return;
        }
        this.pos.add(_hp.copy(this.off).applyQuaternion(this.quat));
        this.curl = Math.min(1.1, Math.max(-0.25, this.curl + this.extraCurl));

        const pv = this.prev;
        if (f > 0 && pv.ok) {
            this.pos.lerp(pv.p, f);
            this.quat.slerp(pv.q, f);
            this.curl += (pv.c - this.curl) * f;
        }
        pv.p.copy(this.pos);
        pv.q.copy(this.quat);
        pv.c = this.curl;
        pv.ok = true;

        this.root.position.copy(this.pos);
        this.root.quaternion.copy(this.quat);
        this.root.scale.setScalar(P.scale * (1 + this.scaleUp));
        const c = this.curl;
        const b = this.bends;
        for (let i = 0; i < 4; i++) {
            const k = Math.min(1.2, Math.max(-0.12, c * (1 + i * 0.04) + b[i]));
            this.fingers[i].knuckle.rotation.x = -0.12 - k * 1.05;
            this.fingers[i].joint.rotation.x = -0.25 - Math.max(0, k) * 1.25;
        }
        const t = Math.min(1.2, Math.max(-0.4, c + b[4]));
        this.thumb.rotation.set(0, this.tx * t * 0.35, -this.tx * t * 0.8);
        this.thumbDigit.joint.rotation.x = -0.15 - Math.max(0, t) * 0.9;
    }
}

class Hands {
    constructor(opts = {}) {
        this.scale = opts.scale || 1;
        this.lod = opts.lod || DETAIL.guns;
        const pick = (v, d) => (v === undefined ? d : v);
        const gray = pick(opts.color, 0x8a8f96);
        const plain = c => Hands.plain(c);
        this.regions = {
            shell: plain(pick(opts.shell, gray)),
            flesh: plain(pick(opts.flesh, gray)),
            cuff: plain(pick(opts.cuff, gray)),
            trim: plain(pick(opts.trim, gray))
        };
        this.root = new THREE.Group();
        this.root.name = 'hands';
        this.left = new Hand(this, -1);
        this.right = new Hand(this, 1);
        this.root.add(this.left.root, this.right.root);
        this.space = null;
        this.grips = null;
        this.layer = 0;
        this._inv = new THREE.Matrix4();
        this._curl = 0;
        this._warned = {};
    }

    static plain(color) {
        return DETAIL.litMaterial({ color, roughness: 0.6, metalness: 0.05, vertexColors: false });
    }

    syncBatch(want) {
        if (want && !this.batch) {
            this.batch = new MeshBatch(this.root);
        } else if (!want && this.batch) {
            this.batch.dispose();
            this.batch = null;
        }
        if (this.batch) {
            this.batch.sync();
        }
    }

    relight() {
        for (const region in this.regions) {
            const old = this.regions[region];
            const mat = Hands.plain(old.color);
            if (old.emissive && mat.emissive) {
                mat.emissive.copy(old.emissive);
                mat.emissiveIntensity = old.emissiveIntensity;
            }
            this.setMaterial(region, mat);
            old.dispose();
        }
    }

    // One shared geometry set per detail level, built on first use.
    static geometry(level) {
        const key = HandShapes.LEVELS[level] ? level : 'high';
        Hands._geo = Hands._geo || {};
        if (!Hands._geo[key]) {
            Hands._geo[key] = HandShapes.build(key);
        }
        return Hands._geo[key];
    }
    static piece(G, path) {
        return path.split('.').reduce((o, k) => o[k], G);
    }

    // Swaps every hand mesh to another detail level's geometry (same pieces in the same places).
    // A batch notices the new geometry and rebuilds itself.
    setDetail(level) {
        if (level === this.lod) {
            return;
        }
        this.lod = level;
        const G = Hands.geometry(level);
        for (const h of this.both) {
            for (const region in h.meshes) {
                for (const m of h.meshes[region]) {
                    m.geometry = Hands.piece(G, m.userData.handGeo);
                }
            }
        }
    }

    get both() {
        return [this.left, this.right];
    }
    material(region) {
        return this.regions[region];
    }

    paint(color, region = 'shell') {
        this.regions[region].color.set(color);
        return this;
    }
    setSkin(skin) {
        for (const region in skin) {
            const mat = this.regions[region];
            const o = skin[region];
            for (const key in o) {
                if (mat[key] && mat[key].isColor) {
                    mat[key].set(o[key]);
                } else {
                    mat[key] = o[key];
                }
            }
            mat.needsUpdate = true;
        }
        return this;
    }
    setMaterial(region, mat) {
        this.regions[region] = mat;
        for (const h of this.both) {
            for (const m of h.meshes[region]) {
                m.material = mat;
            }
        }
        return this;
    }
    equip(socket, make) {
        return this.both.map(h => h.attach(socket, make(h)));
    }
    unequip(socket) {
        return this.both.map(h => h.detach(socket));
    }

    mount(parent, opts = {}) {
        parent.add(this.root);
        this.space = parent;
        this.grips = opts.grips || null;
        this.layer = opts.layer || 0;
        this.setLayer(this.root);
        for (const h of this.both) {
            h.prev.ok = false;
        }
    }
    unmount() {
        if (this.root.parent) {
            this.root.parent.remove(this.root);
        }
        this.space = null;
        this.grips = null;
    }
    setLayer(obj) {
        obj.traverse(o => {
            if (o.isLight) {
                o.layers.enable(0);
                o.layers.enable(this.layer);
            } else {
                o.layers.set(this.layer);
            }
        });
    }

    begin(base) {
        this.left._begin(base && base.left);
        this.right._begin(base && base.right);
    }
    solve(smooth = 0) {
        if (!this.space) {
            return;
        }
        this.space.updateWorldMatrix(true, false);
        this._inv.copy(this.space.matrixWorld).invert();
        this.left._solve(smooth);
        this.right._solve(smooth);
    }

    resolve(t, p, q) {
        if (typeof t === 'string') {
            const g = this.grips && this.grips[t];
            if (!g) {
                if (!this._warned[t]) {
                    this._warned[t] = true;
                    console.warn('Hands: no grip called "' + t + '"');
                }
                return false;
            }
            t = g;
        }
        if (t.isObject3D) {
            t.updateWorldMatrix(true, false);
            _hm.multiplyMatrices(this._inv, t.matrixWorld).decompose(p, q, _hs);
            const g = t.userData.grip;
            this._curl = g ? g.curl : 0.85;
            return true;
        }
        if (!t._q) {
            t._q = HandKit.basis(t.fingers || [0, 0, -1], t.back || [0, 1, 0]);
        }
        p.fromArray(t.p);
        q.copy(t._q);
        this._curl = t.curl === undefined ? 0.85 : t.curl;
        return true;
    }
}
