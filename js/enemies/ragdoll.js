// The Rotstitch Doll's puppet (js/weapons/doll.js): a hill of a golem in black fur and a deer's skull, about
// 2.2 m tall and nearly as wide, that fights for the player
// who made it. The same model as the doll in the hand (`RagKit`). Numbers in CONFIG.magic.puppet.
//
// It is an enemy as far as moving, hits and co-op go (host runs it, guests get a copy through `n`, `es`, `a`,
// `d`), but on the players' side like the Friendly fungus Caplings: `friend` keeps player shots and room clears
// off it, and its player-like record `rec` is what enemies target (`Puppets.addTargets`). It runs at the nearest
// enemy, hits, and infects what it hits (`Magic.infect`). It lasts until it dies, is crushed or its owner leaves.
const RagKit = {
    // Joint heights and bone lengths, metres.
    H: { hip: 0.72, spine: 0.08, arm: 0.58, leg: 0.33, ankle: 0.07 },
    DUST: 0x34373d,
    NEEDLE: 1.05,           // how long the puppet's needles are, metres
    _mats: null,
    _geo: {},

    // Its colours: five steps each, dark to light, like the weapons' (js/weapons/pixel-skin.js).
    RAMPS: {
        hide: { ramp: [0x0d0e11, 0x14161a, 0x1c1e22, 0x282b30, 0x3b3f45] },
        fur: { ramp: [0x282b30, 0x3b3f45, 0x4a4e54, 0x575c63, 0x6f7779], pat: 'fur' },
        bone: { ramp: [0x3f3a33, 0x6b6458, 0x958d7d, 0xb8b09f, 0xd2ccbd] },
        glow: { ramp: [0x3f2f0c, 0x7a5c14, 0xc4981f, 0xe8c23c, 0xf8e48c] },
        steel: { ramp: [0x282b30, 0x3b3f45, 0x6f7779, 0x969c9b, 0xc2c5bf] },
        bead: { ramp: [0x3b2022, 0x5e2f30, 0x82433f, 0xa15d55, 0xc38a7e] }
    },
    // What a piece is made of: [ramp, steps lighter or darker, true: that step all over].
    STUFF: {
        hide: ['hide', 0, false], hole: ['hide', -2, true], pelt: ['fur', 0, false], lock: ['fur', 1, false],
        bone: ['bone', 1, false], horn: ['bone', 0, false], glow: ['glow', 2, true], rod: ['steel', 0, false], bead: ['bead', 0, false]
    },
    TEXEL: 0.045,           // one pixel on the puppet, metres

    // A doll's materials: { b: its WeaponBuilder, skin, glow, list }.
    // `b`: the builder of the doll in the hand, which owns its materials. Without it, the puppets' own: kept
    // for the session, so their shaders stay compiled, and remade when the graphics settings change.
    mats(b) {
        const lv = DETAIL.lighting + DETAIL.enemies;
        if (!b && this._mats && this._mats.lv === lv) {
            return this._mats;
        }
        const own = b || new WeaponBuilder(DETAIL.enemies);
        this.tiles = this.tiles || new PixelTiles(this.RAMPS);
        const m = { lv, b: own, skin: this.tiles.skin(own), glow: this.tiles.skin(own, 'glow', 0xa8841e) };
        m.glow.emissiveIntensity = 0.9;
        m.list = [m.skin, m.glow];
        if (!b) {
            this._mats = m;
        }
        return m;
    },

    // A lump rolled and pressed by hand, through `rows` [y, half width, half depth, z of its middle], bottom to
    // top. o: { cap: how far the round ends reach in (metres), square: 2 is round, more is boxier, sides, dents: thumb
    // marks [x, y, z, size, depth], seed: which way it is uneven, rough: how much, metres,
    // rings: how finely its length is cut }.
    lump(rows, o = {}) {
        const sides = o.sides || 14;
        const [lo, hi] = [rows[0][0], rows[rows.length - 1][0]];
        const cap = Math.min(o.cap || 0.1, (hi - lo) / 2);
        const seed = o.seed || 0;
        const rough = o.rough === undefined ? 0.012 : o.rough;
        // The outline between the rows, eased so that it has no corners.
        const size = y => {
            let k = 0;
            while (k < rows.length - 2 && y > rows[k + 1][0]) {
                k++;
            }
            const t = WeaponKit.clamp((y - rows[k][0]) / (rows[k + 1][0] - rows[k][0]));
            const e = t * t * (3 - 2 * t);
            return [1, 2, 3].map(i => WeaponKit.lerp(rows[k][i] || 0, rows[k + 1][i] || 0, e));
        };
        const steps = sides > 7 ? 3 : 2;
        const ys = [];
        for (let i = 1; i <= steps; i++) {
            const a = (i / steps) * Math.PI / 2;
            ys.push([lo + cap * (1 - Math.cos(a)), Math.sin(a)]);
        }
        const mid = o.rings || Math.max(0, Math.round((hi - lo - 2 * cap) / 0.13 * sides / 14));
        for (let i = 1; i <= mid; i++) {
            ys.push([lo + cap + (hi - lo - 2 * cap) * i / (mid + 1), 1]);
        }
        for (let i = steps; i >= 1; i--) {
            const a = (i / steps) * Math.PI / 2;
            if (i < steps || hi - lo - 2 * cap > 0.001) {
                ys.push([hi - cap * (1 - Math.cos(a)), Math.sin(a)]);
            }
        }
        const pos = [];
        const put = (x, y, z, cz) => {
            const f = 1 + rough / 0.2 * Math.sin(x * 9 + seed * 1.7) * Math.cos(y * 8 + seed * 2.3 + z * 7);
            let [px, pz] = [x * f, z * f];
            for (const [dx, dy, dz, r, deep] of o.dents || []) {
                const d = (px - dx) ** 2 + (y - dy) ** 2 + (pz + cz - dz) ** 2;
                const k = deep * Math.exp(-d / (r * r)) / Math.max(0.05, Math.hypot(px, pz));
                px -= px * k;
                pz -= pz * k;
            }
            pos.push(px, y, pz + cz);
        };
        const pw = 2 / (o.square || 2.6);
        put(0, lo, 0, size(lo)[2]);
        for (const [y, r] of ys) {
            const [w, d, cz] = size(y);
            for (let k = 0; k < sides; k++) {
                const a = (k + 0.5) / sides * Math.PI * 2;
                const [ca, sa] = [Math.cos(a), Math.sin(a)];
                put(Math.sign(ca) * Math.pow(Math.abs(ca), pw) * w * r, y, Math.sign(sa) * Math.pow(Math.abs(sa), pw) * d * r, cz);
            }
        }
        put(0, hi, 0, size(hi)[2]);
        const index = [];
        const last = pos.length / 3 - 1;
        for (let k = 0; k < sides; k++) {
            const n = (k + 1) % sides;
            index.push(0, 1 + k, 1 + n, last, last - sides + n, last - sides + k);
            for (let i = 0; i < ys.length - 1; i++) {
                const [a, b] = [1 + i * sides, 1 + (i + 1) * sides];
                index.push(a + k, b + k, a + n, a + n, b + k, b + n);
            }
        }
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(index);
        g.userData.soft = true;
        return g;
    },

    // The hide under the fur: the lump `on` a little thicker wherever `grows(x, y, z)` is over 0 (metres in from its edge).
    pelt(on, grows) {
        on.computeVertexNormals();
        const P = on.attributes.position;
        const N = on.attributes.normal;
        const pos = [];
        const deep = [];
        for (let i = 0; i < P.count; i++) {
            const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)];
            const k = grows(x, y, z);
            // Its edge dives into the body.
            const up = Math.max(-0.02, Math.min(0.03, k * 0.35));
            deep.push(k);
            pos.push(x + N.getX(i) * up, y + N.getY(i) * up, z + N.getZ(i) * up);
        }
        const index = [];
        for (let i = 0; i < on.index.count; i += 3) {
            const t = [0, 1, 2].map(k => on.index.getX(i + k));
            if (t.some(k => deep[k] > 0)) {
                index.push(...t);
            }
        }
        return this.raw(pos, index);
    },

    // `n` pointed locks of fur, about `len` metres long, strewn over the same place. They hang down and back.
    // None reach into `clear` (a ball: x, y, z, radius): behind the skull they would show in its eye holes.
    fur(on, grows, n, len, seed, clear) {
        on.computeVertexNormals();
        const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        const P = on.attributes.position;
        const N = on.attributes.normal;
        const [a, b, c, at, up, flow, side, tip] = Array.from({ length: 8 }, () => new THREE.Vector3());
        const tris = [];
        let area = 0;
        for (let i = 0; i < on.index.count; i += 3) {
            const t = [0, 1, 2].map(k => on.index.getX(i + k));
            [a, b, c].forEach((v, k) => v.fromBufferAttribute(P, t[k]));
            at.copy(a).add(b).add(c).divideScalar(3);
            if (grows(at.x, at.y, at.z) > -0.03) {
                area += up.crossVectors(b.sub(a), c.sub(a)).length();
                tris.push([area, t]);
            }
        }
        const pos = [];
        const index = [];
        for (let i = 0; i < n; i++) {
            // Evenly over the surface, a little shuffled.
            const want = (i + rnd()) / n * area;
            const t = tris.find(q => q[0] >= want)[1];
            let [u, v] = [rnd(), rnd()];
            if (u + v > 1) {
                [u, v] = [1 - u, 1 - v];
            }
            at.set(0, 0, 0);
            up.set(0, 0, 0);
            [1 - u - v, u, v].forEach((k, q) => {
                at.addScaledVector(a.fromBufferAttribute(P, t[q]), k);
                up.addScaledVector(a.fromBufferAttribute(N, t[q]), k);
            });
            up.normalize();
            flow.set(at.x * 0.5 + (rnd() - 0.5) * 0.7, -1, at.z > 0.12 ? 0.3 : -0.7);
            flow.addScaledVector(up, -flow.dot(up)).normalize();
            side.crossVectors(up, flow);
            const l = len * (0.7 + 0.6 * rnd());
            const w = 0.034 + 0.12 * l;
            tip.copy(at).addScaledVector(flow, l * 0.86).addScaledVector(up, l * (0.3 + 0.3 * rnd()));
            tip.y -= l * 0.12;
            if (clear && [0.4, 0.7, 1].some(k => a.lerpVectors(at, tip, k).distanceTo(b.fromArray(clear)) < clear[3])) {
                continue;
            }
            const o = pos.length / 3;
            const root = (x, h, back) => a.copy(at).addScaledVector(side, x * w).addScaledVector(up, h).addScaledVector(flow, back);
            pos.push(...root(-1, 0, 0).toArray(), ...root(0, 0.03 + w * 0.6, -0.03).toArray(), ...root(1, 0, 0).toArray(), ...tip.toArray());
            index.push(o, o + 3, o + 1, o + 1, o + 3, o + 2, o + 2, o + 3, o);
        }
        return this.raw(pos, index);
    },

    // Rounded limbs along curves, all in one shape: fingers, claws, antlers. list: { p: points [x, y, z, radius], n:
    // pieces along it }. It starts open, inside something else, and ends in a point.
    limbs(list, sides) {
        const pos = [];
        const index = [];
        const [x, y] = [new THREE.Vector3(), new THREE.Vector3()];
        for (const { p, n } of list) {
            const curve = new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(q[0], q[1], q[2])));
            const o = pos.length / 3;
            for (let i = 0; i < n; i++) {
                // Curve time, so that a radius goes with its point.
                const f = i / n * (p.length - 1);
                const k = Math.floor(f);
                const r = WeaponKit.lerp(p[k][3], p[k + 1][3], f - k);
                const at = curve.getPoint(i / n);
                const dir = curve.getTangent(i / n);
                x.set(1, 0, 0);
                if (Math.abs(dir.x) > 0.8) {
                    x.set(0, 0, 1);
                }
                y.crossVectors(dir, x).normalize();
                x.crossVectors(y, dir);
                for (let q = 0; q < sides; q++) {
                    const a = (q + 0.5) / sides * Math.PI * 2;
                    const [ca, sa] = [Math.cos(a) * r, Math.sin(a) * r];
                    pos.push(at.x + x.x * ca + y.x * sa, at.y + x.y * ca + y.y * sa, at.z + x.z * ca + y.z * sa);
                }
            }
            pos.push(...p[p.length - 1].slice(0, 3));
            for (let i = 0; i < n; i++) {
                for (let q = 0; q < sides; q++) {
                    const [a, b] = [o + i * sides + q, o + i * sides + (q + 1) % sides];
                    if (i === n - 1) {
                        index.push(a, b, o + n * sides);
                    } else {
                        index.push(a, b, a + sides, b, b + sides, a + sides);
                    }
                }
            }
        }
        return this.raw(pos, index);
    },

    raw(pos, index) {
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(index);
        g.userData.soft = true;
        return g;
    },

    // ---- the body: one smooth skin round a few rounded shapes that melt into each other. A shape is a function of x, y,
    // z: how far that point is outside it, in metres.
    field: {
        // An ellipsoid at `c`, `r` its half sizes.
        egg: (c, r) => (x, y, z) => {
            const [a, b, d] = [x - c[0], y - c[1], z - c[2]];
            const k = Math.hypot(a / r[0], b / r[1], d / r[2]);
            return k * (k - 1) / Math.max(1e-6, Math.hypot(a / r[0] ** 2, b / r[1] ** 2, d / r[2] ** 2));
        },
        // A round bar from `a` to `b` [x, y, z, radius].
        bar: (a, b) => {
            const d = [0, 1, 2].map(i => b[i] - a[i]);
            const l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
            return (x, y, z) => {
                const t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l));
                return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - a[3] - (b[3] - a[3]) * t;
            };
        },
        // Two shapes run together over about `k` metres.
        melt: (f, g, k) => (x, y, z) => {
            const [a, b] = [f(x, y, z), g(x, y, z)];
            const h = Math.max(0, k - Math.abs(a - b)) / k;
            return Math.min(a, b) - h * h * k / 4;
        }
    },

    // The surface where `f` is 0, on a grid with lines at xs, ys, zs. bones(x, y, z): how much each bone moves that
    // place, a list of numbers.
    skinOf(f, xs, ys, zs, bones) {
        const [nx, ny, nz] = [xs.length, ys.length, zs.length];
        const at = (i, j, k) => (k * ny + j) * nx + i;
        const val = new Float32Array(nx * ny * nz);
        for (let k = 0; k < nz; k++) {
            for (let j = 0; j < ny; j++) {
                for (let i = 0; i < nx; i++) {
                    val[at(i, j, k)] = f(xs[i], ys[j], zs[k]);
                }
            }
        }
        // One point in every cell the surface goes through, pulled onto it.
        const pos = [];
        const point = new Int32Array(val.length).fill(-1);
        for (let k = 0; k < nz - 1; k++) {
            for (let j = 0; j < ny - 1; j++) {
                for (let i = 0; i < nx - 1; i++) {
                    const sum = [0, 0, 0];
                    let n = 0;
                    for (let e = 0; e < 12; e++) {
                        // Edge e runs along one axis, from one of four corners.
                        const ax = e >> 2;
                        const o = [0, 0, 0];
                        o[(ax + 1) % 3] = e & 1;
                        o[(ax + 2) % 3] = (e >> 1) & 1;
                        const q = o.slice();
                        q[ax] = 1;
                        const a = val[at(i + o[0], j + o[1], k + o[2])];
                        const b = val[at(i + q[0], j + q[1], k + q[2])];
                        if ((a < 0) !== (b < 0)) {
                            o[ax] = a / (a - b);
                            sum[0] += WeaponKit.lerp(xs[i], xs[i + 1], o[0]);
                            sum[1] += WeaponKit.lerp(ys[j], ys[j + 1], o[1]);
                            sum[2] += WeaponKit.lerp(zs[k], zs[k + 1], o[2]);
                            n++;
                        }
                    }
                    if (n) {
                        const p = sum.map(v => v / n);
                        for (let t = 0; t < 2; t++) {
                            const e = 0.004;
                            const d = f(...p);
                            const g = [0, 1, 2].map(a => (f(p[0] + (a === 0 ? e : 0), p[1] + (a === 1 ? e : 0), p[2] + (a === 2 ? e : 0)) - d) / e);
                            const l = Math.max(0.2, g[0] ** 2 + g[1] ** 2 + g[2] ** 2);
                            for (let a = 0; a < 3; a++) {
                                p[a] -= WeaponKit.clamp(g[a] * d / l, -0.02, 0.02);
                            }
                        }
                        point[at(i, j, k)] = pos.length / 3;
                        pos.push(...p);
                    }
                }
            }
        }
        const index = [];
        const quad = (a, b, d, e, flip) => index.push(...(flip ? [a, d, b, b, d, e] : [a, b, d, b, e, d]));
        for (let k = 1; k < nz - 1; k++) {
            for (let j = 1; j < ny - 1; j++) {
                for (let i = 1; i < nx - 1; i++) {
                    const a = val[at(i, j, k)] < 0;
                    if (a !== val[at(i + 1, j, k)] < 0) {
                        quad(point[at(i, j - 1, k - 1)], point[at(i, j, k - 1)], point[at(i, j - 1, k)], point[at(i, j, k)], !a);
                    }
                    if (a !== val[at(i, j + 1, k)] < 0) {
                        quad(point[at(i - 1, j, k - 1)], point[at(i - 1, j, k)], point[at(i, j, k - 1)], point[at(i, j, k)], !a);
                    }
                    if (a !== val[at(i, j, k + 1)] < 0) {
                        quad(point[at(i - 1, j - 1, k)], point[at(i, j - 1, k)], point[at(i - 1, j, k)], point[at(i, j, k)], !a);
                    }
                }
            }
        }
        const g = this.raw(pos, index);
        const n = pos.length / 3;
        const [si, sw] = [new Uint16Array(n * 4), new Float32Array(n * 4)];
        for (let i = 0; i < n; i++) {
            const top = bones(...pos.slice(i * 3, i * 3 + 3)).map((w, b) => [w, b]).sort((a, b) => b[0] - a[0]).slice(0, 4);
            const all = top.reduce((sum, t) => sum + t[0], 0);
            top.forEach(([w, b], q) => {
                si[i * 4 + q] = b;
                sw[i * 4 + q] = w / all;
            });
        }
        g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
        g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
        return g;
    },

    // Grid lines from `lo` to `hi`, `step(v)` metres apart.
    lines(lo, hi, step) {
        const out = [lo];
        while (out[out.length - 1] < hi) {
            out.push(out[out.length - 1] + step(out[out.length - 1]));
        }
        return out;
    },

    // How far apart the legs stand while their skin is made, radians, so that they do not melt into each other.
    SPLAY: 0.24,

    // Hump, chest, belly, hips and both legs, feet on the floor. `fine`: 1 on High, more for fewer points.
    torso(fine) {
        const { egg, bar, melt } = this.field;
        const H = this.H;
        const base = H.hip + H.spine;
        const [sa, ca] = [Math.sin(this.SPLAY), Math.cos(this.SPLAY)];
        const step = (a, b, v) => { // 0 before a, 1 past b
            const t = WeaponKit.clamp((v - a) / (b - a));
            return t * t * (3 - 2 * t);
        };
        let leg = bar([0, 0.04, 0, 0.175], [0, -H.leg, 0.01, 0.172]);
        leg = melt(leg, bar([0, -H.leg, 0.01, 0.17], [0, -2 * H.leg + 0.06, -0.01, 0.168]), 0.08);
        // A point beside its own hip, turned in line with the leg.
        const local = (x, y) => {
            const [a, b] = [Math.abs(x) - 0.21, y - H.hip + 0.08];
            return [a * ca + b * sa, b * ca - a * sa];
        };
        const foot = egg([0, 0, 0.055], [0.2, 0.125, 0.27]);
        const flat = (x, y, z) => Math.max(foot(x, y, z), -0.07 - y);
        const legs = melt((x, y, z) => leg(...local(x, y), z), (x, y, z) => {
            const [a, b] = local(x, y);
            return flat(a, b + 2 * H.leg, z);
        }, 0.12);
        let body = melt(egg([0, base + 0.72, -0.07], [0.62, 0.5, 0.41]), egg([0, base + 0.92, -0.17], [0.44, 0.33, 0.31]), 0.2);
        body = melt(body, egg([0, base + 0.31, 0.01], [0.43, 0.34, 0.33]), 0.25);
        // The neck.
        body = melt(body, egg([0, base + 0.72, 0.24], [0.21, 0.21, 0.2]), 0.2);
        body = melt(body, egg([0, H.hip - 0.02, 0], [0.28, 0.17, 0.21]), 0.2);
        const f = melt(body, legs, 0.16);
        const g = v => 0.092 * fine * v;
        return this.skinOf(f, this.lines(-0.86, 0.86, () => g(1)), this.lines(-0.3, base + 1.4, y => g(y < 0.7 ? 0.82 : 1.15)), this.lines(-0.66, 0.6, () => g(1)), (x, y, z) => {
            const [, b] = local(x, y);
            const inLeg = (1 - step(-0.16, 0.08, b)) * step(0.01, 0.12, Math.abs(x));
            const knee = 1 - step(-H.leg - 0.11, -H.leg + 0.11, b);
            const ankle = Math.max(1 - step(-2 * H.leg, -2 * H.leg + 0.16, b), step(0.12, 0.26, z) * (1 - step(-1.75 * H.leg, -1.35 * H.leg, b)));
            const up = step(H.hip - 0.02, base + 0.26, y) * (1 - inLeg);
            const side = [inLeg * (1 - knee), inLeg * knee * (1 - ankle), inLeg * knee * ankle];
            return [(1 - inLeg) * (1 - up), up, ...(x > 0 ? side : [0, 0, 0]), ...(x > 0 ? [0, 0, 0] : side)];
        });
    },

    // Where the eye sockets go into the skull: middle, half sizes (the last is how deep), turned out to the side and
    // slanted down to the nose. `eye`: how far in the glowing dot sits.
    SOCKET: { at: [0.096, 0.03, 0.088], r: [0.062, 0.044, 0.1], turn: [0.05, 0.42, 0.42], eye: 0.06 },

    // A deer's skull, nose at the bottom: a long narrow snout, wide at the eyes, a small round crown, and two real
    // holes for eyes. Returns { mask, pits: the dark insides of the holes }.
    skull(fine) {
        const { egg, bar, melt } = this.field;
        const E = this.SOCKET;
        let bone = melt(bar([0, -0.41, 0.02, 0.05], [0, -0.13, 0.008, 0.088]), egg([0, 0.055, -0.005], [0.178, 0.185, 0.125]), 0.13);
        bone = melt(bone, egg([0, 0.15, -0.025], [0.12, 0.11, 0.1]), 0.08);
        // Into a socket's own space and out of it. Both are worked out on the left; m is the side.
        const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...E.turn, 'YXZ')).setPosition(...E.at);
        const back = turn.clone().invert();
        const v = new THREE.Vector3();
        const ball = egg([0, 0, 0], E.r);
        const hole = (x, y, z) => {
            v.set(Math.abs(x), y, z).applyMatrix4(back);
            return ball(v.x, v.y, v.z);
        };
        const mask = this.skinOf(bone, this.lines(-0.27, 0.27, () => 0.036 * fine), this.lines(-0.6, 0.36, y => (y < -0.12 ? 0.062 : 0.036) * fine), this.lines(-0.24, 0.24, () => 0.042 * fine), () => [1]);
        // Each inside runs from the bottom of the hole out to its rim, where it meets the bone.
        const [round, deep] = [Math.max(12, Math.round(16 / fine)), 4];
        const pos = [];
        const index = [];
        const rims = [];
        for (const m of [1, -1]) {
            const o = pos.length / 3;
            const rim = [];
            const at = (a, k) => {
                v.set(E.r[0] * Math.sin(k) * Math.cos(a), E.r[1] * Math.sin(k) * Math.sin(a), -E.r[2] * Math.cos(k)).applyMatrix4(turn);
                return bone(v.x, v.y, v.z);
            };
            for (let q = 0; q < round; q++) {
                const a = q / round * Math.PI * 2;
                let [lo, hi] = [0.3, Math.PI * 0.8];
                for (let t = 0; t < 14; t++) {
                    const k = (lo + hi) / 2;
                    if (at(a, k) < 0) {
                        lo = k;
                    } else {
                        hi = k;
                    }
                }
                for (let i = 1; i <= deep; i++) {
                    at(a, lo * i / deep);
                    pos.push(v.x * m, v.y, v.z);
                }
                rim.push(pos.slice(-3));
            }
            rims.push(rim);
            at(0, 0);
            pos.push(v.x * m, v.y, v.z);
            for (let q = 0; q < round; q++) {
                const n = (q + 1) % round;
                const face = (a, b, d) => index.push(...(m > 0 ? [a, b, d] : [a, d, b]));
                face(o + round * deep, o + q * deep, o + n * deep);
                for (let i = 0; i < deep - 1; i++) {
                    face(o + q * deep + i, o + q * deep + i + 1, o + n * deep + i);
                    face(o + n * deep + i, o + q * deep + i + 1, o + n * deep + i + 1);
                }
            }
        }
        // The bone in and around a hole goes, and the gap is closed again up to its rim.
        const skin = Array.from(mask.attributes.position.array);
        const I = Array.from(mask.index.array);
        // A triangle goes if a corner or the middle of a side is in a hole (big ones can reach across it).
        const gone = (i, j) => hole(...[0, 1, 2].map(a => (skin[i * 3 + a] + skin[j * 3 + a]) / 2)) < 0.004;
        const left = [];
        const cut = [[], []];
        for (let i = 0; i < I.length; i += 3) {
            const t = I.slice(i, i + 3);
            const eye = skin[t[0] * 3] + skin[t[1] * 3] + skin[t[2] * 3] > 0 ? 0 : 1;
            (t.some((q, k) => gone(q, q) || gone(q, t[(k + 1) % 3])) ? cut[eye] : left).push(...t);
        }
        rims.forEach((rim, eye) => {
            const o = skin.length / 3;
            const m = eye ? -1 : 1;
            // The edge of what was cut out: its sides that no other cut triangle shares.
            const sides = new Set(cut[eye].map((q, i) => q + '/' + cut[eye][i % 3 === 2 ? i - 2 : i + 1]));
            rim.forEach(q => skin.push(...q));
            // The rim point at the same angle as bone point i.
            const near = i => {
                v.set(skin[i * 3] * m, skin[i * 3 + 1], skin[i * 3 + 2]).applyMatrix4(back);
                return Math.round(Math.atan2(v.y / E.r[1], v.x / E.r[0]) / (Math.PI * 2) * round + round) % round;
            };
            for (const e of sides) {
                const [a, b] = e.split('/').map(Number);
                if (sides.has(b + '/' + a)) {
                    continue;
                }
                let k = near(a);
                const to = near(b);
                left.push(a, b, o + k);
                const way = (to - k + round) % round <= round / 2 ? 1 : -1;
                while (k !== to) {
                    const n = (k + way + round) % round;
                    left.push(b, o + n, o + k);
                    k = n;
                }
            }
        });
        return { mask: this.raw(skin, left), pits: this.raw(pos, index) };
    },

    // An arm from the shoulder to the ends of its fingers, hanging down. m: the side.
    armSkin(m, fine, digits) {
        const { egg, bar, melt } = this.field;
        const e = -this.H.arm;
        let f = melt(egg([0, 0, 0], [0.27, 0.285, 0.28]), bar([0, -0.1, 0, 0.18], [0.02 * m, e, 0, 0.158]), 0.2);
        f = melt(f, bar([0.02 * m, e, 0, 0.158], [0.02 * m, e - 0.34, 0, 0.226]), 0.12);
        f = melt(f, egg([0.02 * m, e - 0.53, 0.005], [0.225, 0.155, 0.165]), 0.16);
        for (const { p } of digits) {
            const q = p.slice(0, -1).map(([x, y, z, r]) => [x + 0.02 * m, e + y, z, r]);
            let d = bar(q[0], q[1]);
            for (let i = 1; i < q.length - 1; i++) {
                d = melt(d, bar(q[i], q[i + 1]), 0.03);
            }
            f = melt(f, d, 0.04);
        }
        // Wider than the arm all round, or the shoulder is cut off where the lines end.
        const x = this.lines(-0.44, 0.44, () => 0.052 * fine);
        const y = this.lines(-1.6, 0.52, v => (v < e - 0.42 ? 0.05 : 0.115) * fine);
        const z = this.lines(-0.46, 0.46, () => 0.078 * fine);
        return this.skinOf(f, x, y, z, (a, b) => {
            const t = WeaponKit.clamp((e + 0.13 - b) / 0.26);
            const k = t * t * (3 - 2 * t);
            return [1 - k, k];
        });
    },

    // Shapes per detail level, shared by every doll and puppet and never disposed (`shared`).
    geo(level) {
        if (this._geo[level]) {
            return this._geo[level];
        }
        const [big, small] = level === 'high' ? [12, 7] : level === 'medium' ? [10, 6] : [8, 5];
        const s = (rows, cap, seed, square) => this.lump(rows, { cap, seed, square, sides: small, rough: 0.004 });
        const pin = (r, len, bead) => [
            new THREE.CylinderGeometry(r, r * 0.25, len, 5).translate(0, -len / 2, 0), new THREE.SphereGeometry(bead, 7, 5)
        ];
        const [locks, along] = level === 'high' ? [1, 1] : level === 'medium' ? [0.65, 0.75] : [0.38, 0.5];
        const cut = n => Math.max(2, Math.round(n * along));
        // Fur all over the hump and down the back, round the neck and on the shoulders.
        const base = this.H.hip + this.H.spine;
        const back = (x, y, z) => y - base - (z > 0 ? 0.66 + 0.5 * Math.max(0, z - 0.2) : 0.36) + 0.12 * Math.abs(x);
        const cape = (x, y, z) => y + 0.08 - 0.25 * z;
        const both = f => [f(1), f(-1)];
        // Three fingers and a thumb, rooted in the palm, in line with the arm and curling back to the palm behind them; a
        // hooked claw on each. m: the side.
        const three = f => [[-0.15, 0], [0, 0.02], [0.15, 0]].map(([x, l]) => f(x, l));
        const digits = m => three((x, l) => ({
            p: [[x * 0.95, -0.56, 0.01, 0.07], [x * 1.1, -0.66, 0.025, 0.07], [x * 1.16, -0.73 - l, 0.015, 0.058], [x * 1.16, -0.785 - l, 0, 0]]
        })).concat({ p: [[-0.12 * m, -0.49, 0.02, 0.07], [-0.225 * m, -0.55, 0.025, 0.072], [-0.265 * m, -0.615, 0.012, 0.056], [-0.27 * m, -0.655, 0, 0]] });
        const claws = m => three((x, l) => ({
            p: [[x * 1.16, -0.73 - l, 0.015, 0.05], [x * 1.18, -0.79 - l, 0.01, 0.042], [x * 1.18, -0.84 - l, -0.016, 0.024], [x * 1.14, -0.885 - l, -0.075, 0]], n: cut(5)
        })).concat({ p: [[-0.262 * m, -0.61, 0.013, 0.045], [-0.275 * m, -0.67, 0, 0.034], [-0.257 * m, -0.735, -0.055, 0]], n: cut(4) });
        // An antler: a beam out, up and round to the front, with tines standing up off it.
        const antler = m => [
            [[0, -0.04, 0, 0.042], [0.13, 0.12, -0.07, 0.036], [0.3, 0.27, -0.08, 0.031], [0.39, 0.46, 0.0, 0.023], [0.36, 0.64, 0.1, 0]],
            [[0.05, 0.04, -0.03, 0.03], [0.07, 0.13, 0.08, 0.022], [0.06, 0.25, 0.15, 0]],
            [[0.2, 0.18, -0.08, 0.028], [0.18, 0.34, -0.08, 0.02], [0.13, 0.5, -0.03, 0]],
            [[0.32, 0.3, -0.07, 0.026], [0.45, 0.37, -0.09, 0.018], [0.56, 0.5, -0.06, 0]],
            [[0.385, 0.45, -0.01, 0.021], [0.48, 0.54, 0.02, 0.014], [0.53, 0.66, 0.06, 0]]
        ].map((p, i) => ({ p: p.map(([x, y, z, r]) => [x * m, y, z, r]), n: cut(i ? 3 : 7) }));
        const thin = Math.max(4, small - 2);
        const fine = level === 'high' ? 1 : level === 'medium' ? 1.22 : 1.55;
        const torso = this.torso(fine);
        const { mask, pits } = this.skull(fine);
        const [armL, armR] = both(m => this.armSkin(m, fine, digits(m)));
        // What the fur hides is never seen.
        const bald = (g, grows) => {
            const P = g.attributes.position;
            const I = g.index.array;
            const deep = i => grows(P.getX(i), P.getY(i), P.getZ(i)) > 0.09;
            g.setIndex(Array.from(I).filter((v, i) => ![0, 1, 2].every(k => deep(I[i - i % 3 + k]))));
        };
        const onSpine = g => g.translate(0, -base, 0);
        const [clawsL, clawsR] = both(m => this.limbs(claws(m), thin));
        const [antlerL, antlerR] = both(m => this.limbs(antler(m), thin));
        const face = [0, base + 0.88, 0.5, 0.2];
        const G = {
            torso, armL, armR, mask, pits, clawsL, clawsR, antlerL, antlerR,
            hill: onSpine(this.pelt(torso, back)),
            mane: onSpine(this.fur(torso, back, Math.round(150 * locks), 0.21, 11, face)),
            shag: onSpine(this.fur(torso, back, Math.round(150 * locks), 0.17, 29, face)),
            capeL: this.pelt(armL, cape), capeR: this.pelt(armR, cape),
            tufts: this.fur(armL, cape, Math.round(44 * locks), 0.17, 7),
            wisps: this.fur(armL, cape, Math.round(36 * locks), 0.14, 17),
            // The skull's brows, nose, eyes and teeth, and the jaw.
            brow: s([[-0.085, 0.02, 0.03], [0.0, 0.03, 0.04], [0.085, 0.014, 0.024]], 0.03, 2, 2),
            nose: s([[-0.07, 0.02, 0.02], [0.0, 0.03, 0.024], [0.05, 0.012, 0.02]], 0.03, 0, 2),
            eye: s([[-0.015, 0.015, 0.015], [0.015, 0.015, 0.015]], 0.015, 0, 2),
            teeth: this.limbs([1, -1].flatMap(m => [[-0.43, 0.04], [-0.38, 0.052], [-0.32, 0.06], [-0.26, 0.066]].map(([y, x], i) => ({ p: [[x * m, y, -0.01, 0.015], [x * m * 1.05, y - 0.01, -0.085 + 0.012 * i, 0]], n: 1 }))), 3),
            jaw: this.lump([[-0.36, 0.036, 0.022, 0.01], [-0.2, 0.052, 0.028, 0], [-0.02, 0.085, 0.036, -0.01], [0.1, 0.11, 0.04, 0.02]], { cap: 0.03, seed: 8, sides: small + 1, rough: 0.003, rings: cut(3), square: 2.4 }),
            toes: this.limbs([-1, 0, 1].map(x => ({ p: [[x * 0.11, 0.015, 0.2 - 0.02 * Math.abs(x), 0.045], [x * 0.125, 0.005, 0.29 - 0.02 * Math.abs(x), 0.036], [x * 0.13, -0.055, 0.38 - 0.03 * Math.abs(x), 0]], n: cut(3) })), thin),
            needle: pin(0.013, 0.62, 0.05),
            spear: pin(0.026, this.NEEDLE, 0.085)
        };
        bald(torso, back);
        bald(armL, cape);
        bald(armR, cape);
        return (this._geo[level] = G);
    },

    // A piece with its pixels on, made once and shared by every doll and puppet.
    _painted: {},
    painted(level, name, stuff, geo) {
        const key = [level, name, stuff].join();
        return this._painted[key] || (this._painted[key] = this.tiles.cover(geo, ...this.STUFF[stuff], this.TEXEL));
    },

    // Where the needles go in: joint, place, the way they stick out. The same on the doll and the puppet.
    SITES: [
        ['spine', [-0.36, 0.56, 0.26], [-0.55, 0.2, 0.8]], ['shL', [0.06, 0.2, 0], [0.6, 0.8, 0.05]], ['spine', [0.34, 0.36, 0.26], [0.6, 0, 0.8]],
        ['spine', [0.2, 1.04, -0.26], [0.3, 0.85, -0.45]], ['shR', [-0.06, 0.2, 0], [-0.6, 0.8, -0.1]], ['head', [0.06, 0.24, 0], [0.35, 0.95, 0.05]],
        ['spine', [-0.36, 0.72, -0.36], [-0.5, 0.35, -0.8]], ['elbL', [0.18, -0.24, 0], [0.9, 0.25, 0.3]], ['hipR', [-0.13, -0.18, 0.04], [-0.8, 0.25, 0.5]],
        ['head', [-0.16, 0.12, 0], [-0.9, 0.5, -0.1]]
    ],

    // Points down its own -y, its bead at the origin. `big`: the puppet's.
    needle(M, big, level = 'medium') {
        const g = new THREE.Group();
        const kind = big ? 'spear' : 'needle';
        const [rod, bead] = this.geo(level)[kind];
        for (const [geo, name] of [[rod, 'rod'], [bead, 'bead']]) {
            const m = new THREE.Mesh(this.painted(level, kind + name, name, geo), M.skin);
            m.userData.shared = true;
            g.add(m);
        }
        return g;
    },

    // Feet at the parent's origin, facing +z: a golem shaped like a hill, black as a shadow: a humped back full of fur, a
    // deer's skull with antlers for a face, hung low in front of it, long heavy arms with claws on short legs. `big`: the
    // puppet, with the large needles. Returns { j: joints, needles }.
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
        const add = (name, stuff, par, p, r) => set(new THREE.Mesh(this.painted(level, name, stuff, G[name]), stuff === 'glow' ? M.glow : M.skin), par, p, r);
        // A skin moved by several joints. Only `MeshBatch` can draw it.
        const bend = (m, bones, inverses) => {
            m.userData.bones = bones;
            m.userData.inverses = inverses;
        };
        const legs = [];
        const eyes = [];
        const hips = joint('hips', parent, 0, H.hip, 0);
        const spine = joint('spine', hips, 0, H.spine, 0);
        add('hill', 'pelt', spine);
        add('mane', 'pelt', spine);
        add('shag', 'lock', spine);
        const head = joint('head', spine, 0, 0.7, 0.36);
        const jaw = joint('jaw', head, 0, 0.0, 0.06);
        // The mask is worn nose down.
        const mask = new THREE.Object3D();
        mask.position.set(0, 0.14, 0.17);
        mask.rotation.x = -0.5;
        head.add(mask);
        add('mask', 'bone', mask);
        add('pits', 'hole', mask);
        add('teeth', 'horn', mask);
        add('nose', 'hole', mask, [0, -0.4, 0.062], [-0.12, 0, 0]);
        add('jaw', 'horn', jaw, [0, 0.01, 0.075], [-0.46, 0, 0]);
        for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
            const eye = new THREE.Object3D();
            const E = this.SOCKET;
            eye.position.set(E.at[0] * s, E.at[1], E.at[2]);
            eye.rotation.set(E.turn[0], E.turn[1] * s, E.turn[2] * s, 'YXZ');
            mask.add(eye);
            eyes.push(add('eye', 'glow', eye, [0.014 * s, 0, -E.eye]));
            // A heavy brow over it.
            add('brow', 'bone', eye, [0, 0.047, 0.012], [0, 0, (Math.PI / 2) * s]);
            add('antler' + side, 'horn', mask, [0.09 * s, 0.17, -0.02], [0.35, 0, 0]);
        }
        for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
            const sh = joint('sh' + side, spine, 0.64 * s, 0.74, -0.02);
            add('cape' + side, 'pelt', sh);
            add('tufts', 'pelt', sh);
            add('wisps', 'lock', sh);
            const elb = joint('elb' + side, sh, 0.02 * s, -H.arm, 0);
            bend(add('arm' + side, 'hide', parent), [sh, elb], [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(-0.02 * s, H.arm, 0)]);
            add('claws' + side, 'horn', elb);
            const hip = joint('hip' + side, hips, 0.21 * s, -0.08, 0);
            const knee = joint('knee' + side, hip, 0, -H.leg, 0);
            const ankle = joint('ank' + side, knee, 0, -H.leg, 0);
            add('toes', 'horn', ankle);
            // Where the leg stood when the skin was made.
            const m = new THREE.Matrix4().makeRotationZ(this.SPLAY * s).setPosition(0.21 * s, H.hip - 0.08, 0);
            const down = new THREE.Matrix4().makeTranslation(0, -H.leg, 0);
            for (const o of [hip, knee, ankle]) {
                legs.push([o, m.clone().invert()]);
                m.multiply(down);
            }
        }
        bend(add('torso', 'hide', parent), [hips, spine, ...legs.map(l => l[0])], [
            new THREE.Matrix4().makeTranslation(0, -H.hip, 0), new THREE.Matrix4().makeTranslation(0, -H.hip - H.spine, 0), ...legs.map(l => l[1])
        ]);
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
        return { j, needles, eyes };
    },

    showNeedles(doll, n) {
        doll.needles.forEach((g, i) => {
            g.visible = i < n;
        });
    },

    // ---- poses. A pose is 27 numbers: the turn of the hips (3) and how far they are moved (3), the turns of the spine
    // (3), head (3) and jaw (1), of the left shoulder (3) and elbow (1), the same on the right, then each foot, left
    // first: how far ahead, how high, how far its toes point down. The legs are bent to reach the feet.
    // Left is +x. Arms: x below 0 lifts them forward.
    STAND: [0.04, 0, 0, 0, 0, 0, 0.1, 0, 0, -0.08, 0, 0, 0.04, -0.12, 0, 0.17, -0.32, -0.12, 0, -0.17, -0.32, 0.05, 0, 0, -0.05, 0, 0],

    // Dead on its knees, folded forward.
    FALLEN: [0.25, 0, 0.1, 0.03, -0.36, 0, 0.75, 0.08, 0.1, 0.0, 0.3, 0.25, 0.45, -1.45, 0.35, 0.15, -1.0, -1.6, -0.3, -0.12, -0.85, 0.24, 0, 0, 0.12, 0, 0.1],

    // Its blows, thrown with the right arm (`side` -1 mirrors them), as moments: drawn back, on the enemy, carried
    // through. What a moment leaves out is as in STAND.
    BLOWS: {
        hook: [
            { hips: [0.05, -0.35, 0], at: [-0.05, -0.05, -0.14], spine: [0.1, -0.65, 0.12], head: [-0.1, 0.7, 0], R: [-1.1, -1.3, -0.1, -1], L: [-0.7, 0.2, 0.15, -1.2], fL: [0.22, 0, 0], fR: [-0.26, 0, 0.2] },
            { hips: [0.14, 0.2, 0], at: [0, -0.1, 0.3], spine: [0.22, 0.45, -0.08], head: [-0.2, -0.45, 0], jaw: 0.3, R: [-1.4, -0.3, 0, -0.2], L: [-0.1, 0.3, 0.3, -1], fL: [0.42, 0, 0], fR: [-0.28, 0, 0.5] },
            { hips: [0.14, 0.4, 0], at: [0.05, -0.12, 0.32], spine: [0.3, 0.9, -0.14], head: [-0.25, -0.9, 0], jaw: 0.2, R: [-1.15, 0.65, 0, -0.55], L: [0.4, 0.2, 0.35, -0.8], fL: [0.42, 0, 0], fR: [-0.24, 0.02, 0.6] }
        ],
        upper: [
            { hips: [0.15, -0.3, 0], at: [-0.07, -0.17, -0.06], spine: [0.42, -0.55, 0.16], head: [-0.45, 0.6, 0], R: [0.6, -0.25, -0.3, -0.8], L: [-0.8, 0.2, 0.15, -1.2], fL: [0.24, 0, 0], fR: [-0.22, 0, 0.15] },
            { hips: [0, 0.15, 0], at: [0.02, -0.03, 0.28], spine: [-0.02, 0.4, -0.05], head: [0, -0.4, 0], jaw: 0.35, R: [-1.7, 0, 0, -0.9], L: [0.2, 0.1, 0.3, -0.8], fL: [0.38, 0, 0], fR: [-0.26, 0, 0.55] },
            { hips: [-0.08, 0.25, 0], at: [0.04, 0.05, 0.28], spine: [-0.32, 0.6, -0.1], head: [0.15, -0.55, 0], jaw: 0.3, R: [-2.65, 0.1, 0.05, -0.65], L: [0.45, 0.1, 0.35, -0.7], fL: [0.38, 0, 0], fR: [-0.22, 0.03, 0.75] }
        ],
        slam: [
            { hips: [-0.1, 0, 0], at: [0, 0.03, -0.12], spine: [-0.42, 0, 0], head: [0.2, 0, 0], jaw: 0.5, R: [-2.8, 0, 0.12, -0.5], L: [-2.8, 0, -0.12, -0.5], fL: [0.12, 0, 0], fR: [-0.12, 0, 0] },
            { hips: [0.2, 0, 0], at: [0, -0.14, 0.16], spine: [0.52, 0, 0], head: [-0.5, 0, 0], jaw: 0.35, R: [-1.22, 0.15, 0, -0.1], L: [-1.22, -0.15, 0, -0.1], fL: [0.3, 0, 0], fR: [-0.2, 0, 0.35] },
            { hips: [0.23, 0, 0], at: [0, -0.17, 0.16], spine: [0.57, 0, 0], head: [-0.45, 0, 0], jaw: 0.1, R: [-1.34, 0.15, 0, -0.16], L: [-1.34, -0.15, 0, -0.16], fL: [0.3, 0, 0], fR: [-0.2, 0, 0.35] }
        ]
    },
    // The order it throws them in: [blow, side].
    COMBO: [['hook', 1], ['hook', -1], ['upper', 1], ['slam', 1]],
    _blows: {},

    // The three moments of blow `n` of the combo as full poses.
    blow(n) {
        const [name, side] = this.COMBO[n % this.COMBO.length];
        const key = name + side;
        return this._blows[key] || (this._blows[key] = this.BLOWS[name].map(m => {
            const v = this.STAND.slice();
            const put = (at, a) => a && a.forEach((x, i) => {
                v[at + i] = x;
            });
            put(0, m.hips);
            put(3, m.at);
            put(6, m.spine);
            put(9, m.head);
            put(12, m.jaw && [m.jaw]);
            put(13, m.L);
            put(17, m.R);
            put(21, m.fL);
            put(24, m.fR);
            return side > 0 ? v : this.mirror(v);
        }));
    },

    mirror(v) {
        const m = v.slice();
        for (const i of [1, 2, 3, 7, 8, 10, 11]) {
            m[i] = -v[i];
        }
        for (let i = 0; i < 4; i++) {
            const f = i === 1 || i === 2 ? -1 : 1;
            m[13 + i] = f * v[17 + i];
            m[17 + i] = f * v[13 + i];
        }
        for (let i = 0; i < 3; i++) {
            m[21 + i] = v[24 + i];
            m[24 + i] = v[21 + i];
        }
        return m;
    },

    // Lays a blow over the pose `v`. b: { n, t, wind: when it lands, from: the pose it started in }. It is drawn back,
    // whips round faster and faster, carries through and hangs there a moment before the arms sink back.
    strike(v, b) {
        const K = WeaponKit;
        const [back, on, past] = this.blow(b.n);
        const w = b.wind;
        const [k0, k1, k2] = [K.e('outCubic', b.t, 0, w * 0.6), K.e('inCubic', b.t, w * 0.55, w), K.e('outCubic', b.t, w, w + 0.14)];
        const [legs, arms] = [K.e('inOutCubic', b.t, w + 0.16, w + 0.42), K.e('inOutCubic', b.t, w + 0.2, w + 0.66)];
        for (let i = 0; i < 27; i++) {
            const x = K.lerp(K.lerp(K.lerp(b.from[i], back[i], k0), on[i], k1), past[i], k2);
            v[i] = K.lerp(x, v[i], i < 6 || i > 20 ? legs : arms);
        }
    },

    // One foot at `p` (0..1) of its step: on the ground, moving back as fast as the body moves on, then swung through.
    step(p, o, out, at) {
        const K = WeaponKit;
        const S = o.stride;
        if (p < o.duty) {
            const q = p / o.duty;
            out[at] = S * (0.5 - q);
            out[at + 1] = 0.05 * Math.pow(K.seg(q, 0.7, 1), 2);
            out[at + 2] = -0.25 * (1 - K.seg(q, 0, 0.2)) + 0.55 * Math.pow(K.seg(q, 0.6, 1), 2);
        } else {
            const q = (p - o.duty) / (1 - o.duty);
            out[at] = S * (K.lerp(-0.5, 0.5, K.ease.inOutSine(q)) + 0.12 * Math.sin(Math.PI * q) * q);
            out[at + 1] = 0.05 * (1 - q) * (1 - q) + (0.13 + 0.1 * o.run) * Math.sin(Math.PI * Math.min(1, q * 1.02));
            out[at + 2] = K.lerp(0.55 + 0.3 * Math.sin(Math.PI * Math.min(1, q * 2)), -0.25, K.ease.inOutSine(q));
        }
    },

    // Poses the joints. t: a clock, limp 0..1: how much it just hangs, walk 0..1: how much it walks, phase: where in the
    // step (0: the left foot lands, pi: the right), stride: metres a foot is on the ground, duty: the share of a step it is, run
    // 0..1, lean and sink: thrown forward and pressed down by its own weight, rise 0..1: arms up, blow (`strike`),
    // crush 0..1: folded up into a ball.
    pose(doll, o) {
        const j = doll.j;
        const H = this.H;
        const w = o.walk || 0;
        const L = o.limp || 0;
        const Q = o.crush || 0;
        const run = o.run || 0;
        const g = { stride: o.stride || 0.7, duty: o.duty || 0.5, run };
        const v = doll.v || (doll.v = this.STAND.slice());
        const f = doll.f || (doll.f = [0, 0, 0, 0, 0, 0]);
        const ph = o.phase || 0;
        const [s, c] = [Math.sin(ph), Math.cos(ph)];
        // The arms and shoulders come after the legs, the heavy hands last.
        const [c1, c2] = [Math.cos(ph - 0.35), Math.cos(ph - 0.8)];
        const breath = Math.sin(o.t * 1.5);
        const rest = (1 - w) * (1 - L);
        const shift = Math.sin(o.t * 0.55) * rest;
        const low = Math.cos(2 * (ph - Math.PI * g.duty));
        const lean = o.lean || 0;
        const sink = o.sink || 0;
        v[0] = 0.04 + 0.08 * run * w + 0.3 * lean;
        v[1] = -0.2 * c * w;
        v[2] = -0.05 * s * w - 0.02 * shift;
        v[3] = (0.075 - 0.035 * run) * s * w + 0.03 * shift;
        v[4] = -0.03 * w - 0.05 * run * w + w * WeaponKit.lerp(0.025, -0.05, run) * low + sink;
        v[5] = 0;
        v[6] = 0.1 + 0.07 * w + 0.16 * run * w - 0.05 * L + 0.02 * breath + lean - 1.6 * sink;
        v[7] = 0.36 * c1 * w + 0.04 * Math.sin(o.t * 0.4) * rest;
        v[8] = -0.09 * Math.sin(ph - 0.3) * w - 0.03 * shift;
        // The head stays on what is ahead while the shoulders roll under it.
        v[9] = -0.08 - 0.05 * w - 0.2 * run * w + 0.12 * L - 0.8 * lean + 2.2 * sink;
        v[10] = -0.16 * c1 * w + 0.22 * Math.sin(o.t * 0.7) * rest;
        v[11] = 0.09 * Math.sin(ph - 0.3) * w;
        v[12] = 0.04 + 0.03 * breath + 0.12 * run * w;
        for (const [at, sg] of [[13, 1], [17, -1]]) {
            // Against the leg on the same side.
            const [a, b] = [-sg * c1, -sg * c2];
            const swing = (0.42 + 0.3 * run) * w;
            v[at] = -0.12 * (1 - L) - 0.1 * run * w - swing * a + 0.03 * shift * sg - lean;
            v[at + 1] = -sg * 0.25 * Math.max(0, a) * w;
            v[at + 2] = sg * (0.17 + 0.05 * w + 0.015 * breath - 0.03 * L - 0.8 * sink);
            v[at + 3] = -0.32 * (1 - 0.4 * L) - 0.26 * w - 0.38 * run * w - (0.18 + 0.2 * run) * Math.max(0, b) * w + sink;
        }
        const p = ph / (Math.PI * 2);
        this.step(p - Math.floor(p), g, f, 0);
        this.step(p + 0.5 - Math.floor(p + 0.5), g, f, 3);
        for (let i = 0; i < 6; i++) {
            v[21 + i] = WeaponKit.lerp(this.STAND[21 + i], f[i], w);
        }
        if (o.rise) {
            for (const [at, sg] of [[13, 1], [17, -1]]) {
                v[at] = WeaponKit.lerp(v[at], -2.7, o.rise);
                v[at + 2] = WeaponKit.lerp(v[at + 2], sg * 0.1, o.rise);
            }
            v[6] -= 0.3 * o.rise;
            v[12] += 0.4 * o.rise;
        }
        if (o.blow) {
            this.strike(v, o.blow);
        }
        if (Q) {
            v[4] -= 0.2 * Q;
            v[6] += 0.8 * Q;
            v[9] += 0.6 * Q;
            for (const [at, sg] of [[13, 1], [17, -1]]) {
                v[at] -= 0.7 * Q;
                v[at + 2] -= sg * 0.4 * Q;
                v[at + 3] -= 1.4 * Q;
            }
            for (const at of [21, 24]) {
                v[at] += 0.15 * Q;
                v[at + 1] += 0.2 * Q;
            }
        }
        this.set(doll, v);
    },

    // Turns the joints as the pose `v` says.
    set(doll, v) {
        const j = doll.j;
        j.hips.position.set(v[3], this.H.hip + v[4], v[5]);
        j.hips.rotation.set(v[0], v[1], v[2]);
        j.spine.rotation.set(v[6], v[7], v[8]);
        j.head.rotation.set(v[9], v[10], v[11]);
        j.jaw.rotation.x = v[12];
        j.shL.rotation.set(v[13], v[14], v[15]);
        j.elbL.rotation.x = v[16];
        j.shR.rotation.set(v[17], v[18], v[19]);
        j.elbR.rotation.x = v[20];
        this.leg(j, 'L', 1, v, 21);
        this.leg(j, 'R', -1, v, 24);
    },

    // Bends a leg so that the foot is where the pose wants it, knee forward, sole flat but for its own tilt.
    leg(j, side, sg, v, at) {
        const l = this.H.leg;
        // The hip in the body's space, turned with the hips.
        const y = this.H.hip + v[4] - 0.08 + sg * 0.21 * Math.sin(v[2]);
        const z = v[5] - 0.08 * Math.sin(v[0]) - sg * 0.21 * Math.sin(v[1]);
        const dy = v[at + 1] + this.H.ankle - y;
        const dz = v[at] - z;
        const d = Math.min(l * 1.995, Math.max(l * 0.5, Math.hypot(dy, dz)));
        const bend = Math.acos(d / (2 * l));
        const hip = -Math.atan2(dz, -dy) - bend - v[0];
        j['hip' + side].rotation.set(hip, -v[1] * 0.8 + sg * 0.12, -v[2]);
        j['knee' + side].rotation.x = 2 * bend;
        j['ank' + side].rotation.x = v[at + 2] - v[0] - hip - 2 * bend;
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
        this.short = false;     // `navTo`: as near to the goal as it gets on foot
        this.cant = new Map();  // host: enemies it could not get to, and where they stood
        this.blow = null;       // the blow being shown: it goes on a little after the action ends
        this.sink = { x: 0, v: 0 };
        this.lean = { x: 0, v: 0 };
        this.wasSp = 0;
        this.way = new THREE.Vector3();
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
        // Longer steps the faster it goes. A foot is on the ground for as long as the leg can follow it.
        const run = K.clamp((sp - 2) / 3);
        const cycle = K.lerp(1.5, 3.2, K.clamp((sp - 1) / 4));
        const stride = Math.min(0.8, cycle * 0.54);
        this.phase += sp * dt / cycle * Math.PI * 2;
        this.walk = K.lerp(this.walk || 0, clamp01(sp / 0.9), 1 - Math.exp(-9 * dt));
        this.run = K.lerp(this.run || 0, run, 1 - Math.exp(-6 * dt));
        // Its weight: pressed down by every step and blow, thrown forward when it stops and back when it sets off.
        const spring = (q, to, k, c) => {
            q.v += ((to - q.x) * k - q.v * c) * Math.min(dt, 0.03);
            q.x += q.v * Math.min(dt, 0.03);
        };
        const push = dt > 0 ? K.clamp((this.wasSp - sp) / dt / 30, -1, 1) : 0;
        this.wasSp = sp;
        spring(this.sink, 0, 260, 20);
        spring(this.lean, 0.16 * push, 90, 11);
        let rise = 0;
        let up = 1;
        let crush = 0;
        let size = 1;
        if (a && a.name === 'grow') {
            up = K.e('outBack', a.t, 0, a.dur);
            rise = 1 - K.e('inOutCubic', a.t, a.dur * 0.55, a.dur);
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
                GroundFX.spawnDust(_ev2.copy(this.pos).setY(this.pos.y + 1.1), WeaponKit.sphereDir().multiplyScalar(1.5), new THREE.Color(RagKit.DUST), 0.12, 0.45, 0.5, 0.45);
            }
        }
        if (a && a.name === 'smash' && a.n !== (this.blow && this.blow.n)) {
            this.blow = { n: a.n | 0, t: a.t, wind: a.wind, from: (this.doll.v || RagKit.STAND).slice(), landed: false, stick: 0 };
        }
        const b = this.blow;
        if (b) {
            // It sticks for a moment in what it hit.
            const held = Math.min(dt, b.stick);
            b.stick -= held;
            b.t += dt - held;
            if (!b.landed && b.t >= b.wind) {
                b.landed = true;
                b.t = b.wind;
                this.land(b);
            }
            b.done = b.t > b.wind + 0.66;
        }
        RagKit.pose(this.doll, { t: Enemies.time, limp: 0, walk: this.walk, phase: this.phase, stride, duty: stride / cycle, run: this.run, lean: this.lean.x, sink: this.sink.x, rise, crush, blow: b && !b.done && !crush ? b : null });
        const shake = 0.05 * crush * Math.sin(Enemies.time * 90);
        this.body.position.set(shake, (up - 1) * 2.6 + 1.15 * (1 - size), 0);
        this.body.rotation.set(0, crush * 2.2 * (1 - size), crush * 0.5 * (1 - size));
        this.body.scale.set(size * (1 + 0.25 * crush * size), size, size * (1 + 0.25 * crush * size));
        // A thud as each foot comes down.
        const step = Math.sin(this.phase) > 0 ? 1 : -1;
        if (step !== this.stepped && this.onGround && sp > 1) {
            Sfx.clip('ragdoll-step', this.pos, { gain: 0.35, gap: 0.1, rate: step > 0 ? 1 : 0.85 });
            this.sink.v -= 0.45 + 0.35 * this.run;
            if (this.onScreen) {
                this.dust(this.doll.j[step > 0 ? 'ankL' : 'ankR'].getWorldPosition(_ev), 3, 0.8);
            }
        }
        this.stepped = step;
        this.shadow(dt, sp, up, size);
        // Spores leak out round the needles.
        if (this.onScreen && Math.random() < dt * 2 * this.needles) {
            const p = this.doll.j.spine.localToWorld(_ev2.set((Math.random() - 0.5) * 0.4, 0.1 + Math.random() * 0.5, 0.36));
            Enemies.fx.emit(p.x, p.y, p.z, 0, 0.25, 0, Magic.spore, 0.8, -0.1, 1.5);
        }
    }

    // It never jumps or climbs: floor and stairs only, and where they end short of the goal it stops (`short`).
    navTo(x, z, speed, now) {
        const nav = Enemies.nav;
        nav.onFoot = true;
        const d = super.navTo(x, z, speed, now);
        nav.onFoot = false;
        const p = this.path;
        const end = p && p.length ? p[p.length - 1] : -1;
        this.short = end >= 0 && end !== this.goalCell && this.pathI >= p.length - 1 && (p.length < 2 || this.reached(end));
        if (this.short) {
            this.stop();
            this.face(x, z);
        }
        this.around(Players.get(this.owner));
        return d;
    }

    // Its owner stands in the way: past them on the nearer side, not into them.
    around(by) {
        const w = this.want;
        const v = Math.hypot(w.x, w.z);
        const dx = by ? by.pos.x - this.pos.x : 0;
        const dz = by ? by.pos.z - this.pos.z : 0;
        const d = Math.hypot(dx, dz);
        if (v < 0.5 || d < 0.01 || d > this.radius + CONFIG.radius + 0.5 || Math.abs(by.pos.y - this.pos.y) > 1.4 || (w.x * dx + w.z * dz) / (v * d) < 0.5) {
            return;
        }
        const side = w.x * dz - w.z * dx > 0 ? 1 : -1;
        w.set(side * dz / d * v, 0, -side * dx / d * v);
    }

    jumpUp(cells, i) {
        this.steer(Enemies.nav.cx(cells[i]), Enemies.nav.cz(cells[i]), 2.5);
    }

    // A push to the side, no hop.
    unstick() {
        this.vel.x += (Rng.ai() - 0.5) * 3;
        this.vel.z += (Rng.ai() - 0.5) * 3;
    }

    // Walking off an edge does not let it catch the next ledge in the air.
    slide(p, axis, r, h) {
        const on = this.onGround;
        this.onGround = true;
        super.slide(p, axis, r, h);
        this.onGround = on;
    }

    // A little shadow rises off its back, shoulders and arms, more when it runs, grows or is crushed, and pools at its feet.
    shadow(dt, sp, up, size) {
        const S = Magic.shade;
        const a = this.action;
        const wild = a && (a.name === 'grow' || a.name === 'crush');
        this.pool = { x: this.pos.x, y: this.visY + 0.04, z: this.pos.z, size: 3.4 * clamp01(up) * (0.35 + 0.65 * size), t: Enemies.time, seed: (this.id % 13) / 13, solid: 0.8 };
        if (!S || !this.onScreen) {
            return;
        }
        const j = this.doll.j;
        const r = (lo, hi) => lo + Math.random() * (hi - lo);
        for (let i = S.due(wild ? 20 : 4 + sp, dt); i > 0; i--) {
            const k = Math.random();
            const side = Math.random() < 0.5 ? 'L' : 'R';
            const p = k < 0.4 ? j.spine.localToWorld(_ev2.set(r(-0.55, 0.55), r(0.45, 1.05), r(-0.45, -0.1)))
                : k < 0.65 ? j['sh' + side].localToWorld(_ev2.set(r(-0.15, 0.15), r(0, 0.2), r(-0.2, 0.2)))
                : k < 0.88 ? j['elb' + side].localToWorld(_ev2.set(r(-0.2, 0.2), r(-0.65, 0.05), r(-0.1, 0.15)))
                : _ev2.set(this.pos.x + r(-0.8, 0.8), this.visY + 0.05, this.pos.z + r(-0.8, 0.8));
            S.wisp(p.x, p.y, p.z, 0.25 * this.vel.x + r(-0.15, 0.15), r(0.3, 0.75) * (wild ? 1.8 : 1), 0.25 * this.vel.z + r(-0.15, 0.15), r(0.4, 0.7) * (0.4 + 0.6 * size), r(0.7, 1.3), 0.8);
        }
    }

    // All of it at once, as it falls or bursts.
    gasp() {
        for (let i = 0; Magic.shade && i < 8; i++) {
            const a = i / 8 * Math.PI * 2;
            const v = 0.8 + Math.random();
            Magic.shade.wisp(this.pos.x + Math.cos(a) * 0.4, this.pos.y + 0.3 + 1.2 * Math.random(), this.pos.z + Math.sin(a) * 0.4, Math.cos(a) * v, 0.6 + 0.6 * Math.random(), Math.sin(a) * v, 0.7 + 0.5 * Math.random(), 0.8 + 0.7 * Math.random());
        }
    }

    // Dust kicked up round `at` on the floor it stands on.
    dust(at, n, speed) {
        const dark = new THREE.Color(RagKit.DUST);
        for (let i = 0; i < n; i++) {
            const r = Math.random() * 6.28;
            GroundFX.spawnDust(_ev2.set(at.x + 0.15 * Math.cos(r), this.visY + 0.08, at.z + 0.15 * Math.sin(r)), this.way.set(Math.cos(r) * speed, 0.35, Math.sin(r) * speed), dark, 0.12, 0.45, 0.55, 0.35);
        }
    }

    // A blow lands (looks and sound, on every client; the host deals the damage in `RagDollMind.act`).
    land(b) {
        const [name, side] = RagKit.COMBO[b.n % RagKit.COMBO.length];
        const slam = name === 'slam';
        b.stick = slam ? 0.07 : 0.045;
        Sfx.clip('ragdoll-hit', this.pos, { gain: slam ? 0.85 : 0.7, rate: (slam ? 0.8 : name === 'upper' ? 1.08 : 0.97) + 0.08 * Math.random() });
        if (!this.onScreen) {
            return;
        }
        const j = this.doll.j;
        const fist = (side > 0 ? j.elbR : j.elbL).localToWorld(_ev.set(0, -0.7, 0.1));
        if (slam) {
            fist.set(this.pos.x + Math.sin(this.yaw) * 1.1, this.visY, this.pos.z + Math.cos(this.yaw) * 1.1);
            this.dust(fist, 12, 2.6);
            Enemies.shake(0.05, this.pos);
        }
        Enemies.fx.burst(fist, slam ? 14 : 9, Magic.spore, 1.6, 0.4, { up: 0.4, grav: 2, drag: 3 });
    }

    // `lastHeavy`: it burst, so nothing is left. Otherwise its knees give and it folds up where it stands.
    die(dir) {
        const r = v => Math.round(v * 100) / 100;
        Enemies.emit(['d', this.id, r(dir.x), r(dir.y), r(dir.z), this.lastHeavy ? 1 : 0]);
        Enemies.kill(this);
        if (!this.puppet) {
            Puppets.lost(this);
        }
        this.stop();
        this.action = null;
        this.dying = { t: 0, from: (this.doll.v || RagKit.STAND).slice(), down: false };
        this.gasp();
        if (this.lastHeavy) {
            this.root.visible = false;
            return;
        }
        // `Enemies.kill` let go of its batch, but only that can draw its skin.
        this.syncBatch();
        Sfx.clip('ragdoll-break', this.pos, { gain: 0.8 });
        Enemies.fx.burst(_ev2.copy(this.pos).setY(this.pos.y + 1.1), 30, Magic.spore, 1.8, 0.9, { up: 0.6, grav: 1, drag: 2 });
        for (let i = 0; i < 8; i++) {
            GroundFX.spawnDust(_ev2, WeaponKit.sphereDir().multiplyScalar(2), new THREE.Color(RagKit.DUST), 0.25, 1, 0.8, 0.5);
        }
    }

    updateDying(dt) {
        const d = this.dying;
        d.t += dt;
        if (this.lastHeavy) {
            return d.t > 0.1;
        }
        // Slowly at first, then all its weight at once, with a small bounce.
        const K = WeaponKit;
        const k = 0.12 * K.e('outCubic', d.t, 0, 0.2) + 0.88 * K.e('inCubic', d.t, 0.12, 0.6);
        const v = this.doll.v || (this.doll.v = d.from.slice());
        for (let i = 0; i < v.length; i++) {
            v[i] = K.lerp(d.from[i], RagKit.FALLEN[i], k);
        }
        v[4] += 0.05 * K.hump(d.t, 0.6, 0.85);
        v[9] -= 0.25 * K.hump(d.t, 0.6, 0.95);
        RagKit.set(this.doll, v);
        this.syncBatch();
        if (this.pool) {
            this.pool.t += dt;
            this.pool.size = 3.4 * (1 - K.e('inOutCubic', d.t, 0.6, 2.2));
        }
        if (!d.down && d.t > 0.6) {
            d.down = true;
            if (this.onScreen) {
                this.dust(this.pos, 10, 2);
            }
        }
        this.root.position.y -= dt * 0.5 * Math.max(0, d.t - 1.3);
        if (d.t > 2.4) {
            this.dropBatch();
            return true;
        }
        return false;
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
                // Up where no stairs go, and it has not moved since the puppet found that out.
                const no = e.cant.get(o.id);
                if (no && no.distanceTo(o.pos) < 2 && d > C.reach) {
                    continue;
                }
                if (d < best) {
                    best = d;
                    prey = o;
                }
            }
            // An owner up on a ledge or down below is not close by, unless they are only jumping.
            if (by.onGround || by.onGround === undefined) {
                e.apart = Math.abs(by.pos.y - e.pos.y) > Nav.STEP + 0.1 ? this.beside(by) : -1;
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
                    // The next blow of the combo, or the first again after a pause.
                    e.combo = now - (e.blowAt || -9) < 2 ? e.combo + 1 : (Math.floor((e.combo === undefined ? -1 : e.combo) / RagKit.COMBO.length) + 1) * RagKit.COMBO.length;
                    e.blowAt = now;
                    e.action = { name: 'smash', t: 0, dur: 0.6, wind: 0.28, hit: false, lock: true, prey: prey.id, n: e.combo };
                }
            } else if (!prey && e.apart >= 0) {
                e.hurry = true;
                e.navTo(Enemies.nav.cx(e.apart), Enemies.nav.cz(e.apart), C.speed, now);
            } else if (prey || d > C.follow) {
                // It ambles over to an owner close by, and runs to one further off until it has caught up.
                e.hurry = d > C.follow + (e.hurry ? 0.6 : 3);
                this.walk(e, T.pos, prey || e.hurry ? C.speed : C.stroll, now);
                if (prey && e.short) {
                    e.cant.set(prey.id, prey.pos.clone());
                }
            } else {
                e.stop();
            }
        }
        Enemies.enterLayer(null);
    }

    // Room for it next to an owner, as high as they stand: a cell, or -1 (on a small crate there is none, so it waits below).
    // Close enough to count as with them, or it would go up, walk off toward them and go up again.
    beside(by) {
        const nav = Enemies.nav;
        const near = CONFIG.magic.puppet.follow - 0.4;
        return nav.nearest(by.pos.x, by.pos.z, i => {
            const d = Math.hypot(nav.cx(i) - by.pos.x, nav.cz(i) - by.pos.z);
            return d > 1.2 && d < near && nav.open(i) && Math.abs(nav.h[i] - by.pos.y) < 0.3 && Math.abs(Enemies.floorAt(nav.cx(i), by.pos.y + 0.3, nav.cz(i)) - by.pos.y) < 0.3;
        }, 6);
    }

    // To the nearest place it can stand: some seats (the Hoard King's) have nothing to stand on around them.
    walk(e, at, speed, now) {
        const nav = Enemies.nav;
        e.short = false;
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

    // The shadow each one stands in (`RagDoll.shadow`).
    pools() {
        return Enemies.list.concat(Enemies.dying || []).filter(e => e.type === 'ragdoll' && e.pool && e.root.visible && e.pool.size > 0.1).map(e => e.pool);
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
    color: 0xa2a86a,
    hp: CONFIG.magic.puppet.hp,
    radius: 0.5,
    height: 2.3,
    cull: 2.4,
    move: { accel: 7, decel: 12, turn: 6, reach: 1.4 },
    brain: {},
    create: (def, x, y, z) => new RagDoll(def, x, y, z),
    mind: def => new RagDollMind(def)
});
