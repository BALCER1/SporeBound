// The Midden: the Hoard King's event room (`Events` id `hoardKing`). An arena: the fighting floor
// (`CONFIG.hoardKing.room` width x length, y = 0) is ringed by a podium wall with chamfered corners
// (an octagon), barred pens and buttresses, and above it tiered stands of concrete and junk rising to
// a tall outer wall with pilasters, recessed bays, a gallery and caged lamps. The exit is a gate in
// the podium wall at the far end, a tunnel under the stands. Above: trusses, cables, cages, tarps,
// hanging lamps and junk, and the heavy chains that lower their netted bundles in phase 2
// (`HKPile.chains`). Four big pillars stand on each side (cover, and one becomes the King's club
// in phase 3). In the middle, the King's heap: an irregular mound of trash built from a
// heightfield, cut into 0.4 m slabs so it can be climbed anywhere, that slumps in two stages as the
// fight goes on (`HKPile.collapse`). Round it four load-bearing junk stacks, by the walls four
// mounds (healing pods in phase 2, fed by roots), and spore fog sealing the gate until the King is
// dead. The King and the breakable pieces are enemies (js/enemies/hoardking.js). Floor telegraphs
// (`HKPile.mark`, `spotMesh`): dark scraped decals with a thin dirty-gold edge. Numbers:
// `CONFIG.hoardKing.room`, `.pile`, `.pillars` and `.chains`.
const HKPile = {
    fogTex: null,
    shaftGeo: null,
    wreckGeo: null,
    discGeo: null,
    spotMat: null,
    // Lamp colour and fog per boss phase (0 asleep, 1 throne, 2 pods, 3 falling ceiling, 4 ruin).
    // Never red.
    MOODS: [
        { fog: 0x14110c, lamp: 0xd89a4a, near: 40, far: 150 },
        { fog: 0x17110b, lamp: 0xffb35a, near: 40, far: 150 },
        { fog: 0x08140a, lamp: 0x7fe85a, near: 22, far: 105 },
        { fog: 0x161411, lamp: 0xcfc2a0, near: 18, far: 95 },
        { fog: 0x1a1309, lamp: 0xffa646, near: 30, far: 125 }
    ],
    MARK_COLOR: 0xe0b040,
    KINDS: [['bag', 5], ['tire', 2], ['crate', 2], ['drum', 2], ['plank', 2], ['pipe', 1], ['fridge', 1],
        ['mattress', 1], ['cone', 1], ['sign', 0.5], ['chair', 1], ['panel', 1], ['box', 2], ['wheel', 1]],

    // A small seeded generator for the room's looks (the same on every client).
    prng(seed) {
        let a = seed >>> 0;
        return () => {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    },

    // One merged mesh of painted pieces: [geometry, colour] pairs, flat-shaded vertex colours.
    // `hide(P, k, ny)`, if given, drops triangles that can never be seen: it gets the position array,
    // the index of the triangle's first float and the face normal's y (see `hidden`).
    junk(list, mat, hide) {
        let count = 0;
        const parts = [];
        for (const [g0, hex] of list) {
            const g = g0.index ? g0.toNonIndexed() : g0;
            g.computeVertexNormals();
            parts.push([g, hex]);
            count += g.attributes.position.count;
        }
        const pos = new Float32Array(count * 3);
        const nor = new Float32Array(count * 3);
        const col = new Float32Array(count * 3);
        const c = new THREE.Color();
        let o = 0;
        for (const [g, hex] of parts) {
            const P = g.attributes.position.array;
            const N = g.attributes.normal.array;
            c.set(hex);
            for (let k = 0; k + 8 < P.length; k += 9) {
                if (hide && hide(P, k, N[k + 1])) {
                    continue;
                }
                pos.set(P.subarray(k, k + 9), o * 3);
                nor.set(N.subarray(k, k + 9), o * 3);
                for (let i = 0; i < 3; i++) {
                    col[(o + i) * 3] = c.r;
                    col[(o + i) * 3 + 1] = c.g;
                    col[(o + i) * 3 + 2] = c.b;
                }
                o += 3;
            }
        }
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.BufferAttribute(o < count ? pos.slice(0, o * 3) : pos, 3));
        out.setAttribute('normal', new THREE.BufferAttribute(o < count ? nor.slice(0, o * 3) : nor, 3));
        out.setAttribute('color', new THREE.BufferAttribute(o < count ? col.slice(0, o * 3) : col, 3));
        return new THREE.Mesh(out, mat);
    },

    // Never seen from anywhere a camera can be (the lowest is a downed player's, 0.45 m up): every
    // corner under the floor (y = 0), or facing down and lying at floor level.
    hidden(P, k, ny) {
        const y0 = P[k + 1];
        const y1 = P[k + 4];
        const y2 = P[k + 7];
        if (y0 < -0.01 && y1 < -0.01 && y2 < -0.01) {
            return true;
        }
        return ny < -0.7 && y0 < 0.03 && y1 < 0.03 && y2 < 0.03;
    },

    // `junk` split into a grid of `size` m cells (and above / below `split` m), one mesh per cell, so
    // the parts of the room behind the camera are skipped (one room-sized mesh is always drawn).
    // Pieces longer than half a cell (walls, tiers, trusses, pipes) go in one mesh of their own: in
    // a cell they would stretch its bounds over the room and it would never be skipped.
    // Returns a group (it can stand in for a mesh: visible, position, rotation).
    chunks(list, mat, size, split, hide) {
        const cells = new Map();
        const box = new THREE.Box3();
        const mid = new THREE.Vector3();
        const dim = new THREE.Vector3();
        for (const e of list) {
            e[0].computeBoundingBox();
            box.copy(e[0].boundingBox).getCenter(mid);
            box.getSize(dim);
            const key = Math.max(dim.x, dim.y, dim.z) > size / 2 ? 'big' :
                Math.floor(mid.x / size) + ',' + Math.floor(mid.z / size) + ',' + (mid.y > split ? 1 : 0);
            if (!cells.has(key)) {
                cells.set(key, []);
            }
            cells.get(key).push(e);
        }
        const g = new THREE.Group();
        for (const part of cells.values()) {
            const m = this.junk(part, mat, hide);
            if (m.geometry.attributes.position.count) {
                g.add(m);
            }
        }
        return g;
    },

    // A soft round puff for the fog wall (cached: room disposal frees materials, not textures).
    puff() {
        if (this.fogTex) {
            return this.fogTex;
        }
        const cv = document.createElement('canvas');
        cv.width = cv.height = 64;
        const g = cv.getContext('2d');
        const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
        grd.addColorStop(0, 'rgba(255,255,255,1)');
        grd.addColorStop(0.5, 'rgba(255,255,255,0.45)');
        grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, 64, 64);
        this.fogTex = new THREE.CanvasTexture(cv);
        return this.fogTex;
    },

    // ---- trash

    // Room detail by graphics level (Settings > Video > Graphics quality, through `DETAIL.enemies`):
    // `q()` scales decoration counts, `sg(n)` curve segments. Gameplay (colliders, heights) never
    // depends on them. Budgets are in CLAUDE.md ("Event rooms and the Hoard King").
    q() {
        return DETAIL.enemies === 'high' ? 1 : DETAIL.enemies === 'medium' ? 0.7 : 0.45;
    },

    sg(n) {
        const k = DETAIL.enemies === 'high' ? 1 : DETAIL.enemies === 'medium' ? 0.8 : 0.6;
        return Math.max(4, Math.round(n * k));
    },

    pickKind(r) {
        let sum = 0;
        for (const k of this.KINDS) {
            sum += k[1];
        }
        let v = r() * sum;
        for (const k of this.KINDS) {
            if ((v -= k[1]) <= 0) {
                return k[0];
            }
        }
        return 'bag';
    },

    // One piece of trash as [geometry, colour] pairs, standing on y = 0, about 1 m across.
    item(r, kind) {
        const out = [];
        const pick = a => a[Math.floor(r() * a.length)];
        const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
        const Cy = (rt, rb, h, n) => new THREE.CylinderGeometry(rt, rb, h, this.sg(n));
        switch (kind) {
            case 'bag': {
                const c = pick([0x1f2224, 0x2b2e30, 0x2f4a6e, 0x3d5a2e, 0x55524a, 0x6e6a5c, 0x1f2224]);
                out.push([new THREE.DodecahedronGeometry(0.5, 0).scale(1, 0.72, 0.9).translate(0, 0.34, 0), c]);
                out.push([B(0.14, 0.2, 0.14).translate(0.05, 0.72, 0), c]);
                break;
            }
            case 'tire':
                out.push([new THREE.TorusGeometry(0.42, 0.17, 5, this.sg(10)).rotateX(Math.PI / 2).translate(0, 0.17, 0), 0x1c1c1c]);
                out.push([Cy(0.26, 0.26, 0.2, 8).translate(0, 0.17, 0), 0x6b6f72]);
                break;
            case 'crate': {
                out.push([B(0.9, 0.8, 0.9).translate(0, 0.4, 0), pick([0x8b6440, 0x7a5636, 0x9a7448])]);
                for (const y of [0.15, 0.65]) {
                    out.push([B(0.96, 0.1, 0.96).translate(0, y, 0), 0x5b3f26]);
                }
                break;
            }
            case 'drum': {
                out.push([Cy(0.34, 0.34, 0.95, 10).translate(0, 0.475, 0), pick([0x8e3b20, 0x2f5f8a, 0xc79a28, 0x4d5a3a, 0x7b4a2b])]);
                for (const y of [0.3, 0.65]) {
                    out.push([Cy(0.36, 0.36, 0.05, 10).translate(0, y, 0), 0x2b2722]);
                }
                break;
            }
            case 'plank':
                out.push([B(2.2, 0.08, 0.26).translate(0, 0.04, 0), pick([0x7b5a3a, 0x6a4c30, 0x8c6a48])]);
                out.push([B(1.4, 0.08, 0.26).rotateY(0.5).translate(0.3, 0.12, 0.2), pick([0x7b5a3a, 0x6a4c30])]);
                break;
            case 'pipe':
                out.push([Cy(0.1, 0.1, 2.4, 6).rotateZ(Math.PI / 2).translate(0, 0.1, 0), pick([0x7c8288, 0x8e5a3a])]);
                out.push([Cy(0.14, 0.14, 0.14, 6).rotateZ(Math.PI / 2).translate(1.15, 0.1, 0), 0x5a5e62]);
                break;
            case 'fridge': {
                out.push([B(0.8, 1.6, 0.72).translate(0, 0.8, 0), pick([0xd8d2c0, 0xc9c3ad, 0xb7b9a8, 0x9aa39a])]);
                out.push([B(0.82, 0.03, 0.74).translate(0, 1.05, 0), 0x3a3a36]);
                out.push([B(0.05, 0.4, 0.06).translate(0.3, 1.3, 0.38), 0x8e959b]);
                out.push([B(0.5, 0.3, 0.02).translate(-0.1, 0.5, 0.37), 0x8e3b20]);
                break;
            }
            case 'mattress':
                out.push([B(1.9, 0.22, 0.95).translate(0, 0.11, 0), pick([0xb9a98a, 0x9c8a6a, 0xa8a07a])]);
                out.push([B(1.92, 0.05, 0.12).translate(0, 0.2, 0.25), 0x6d5e48]);
                out.push([B(0.5, 0.02, 0.4).translate(0.4, 0.23, -0.1), 0x5a4a30]);
                break;
            case 'cone':
                out.push([new THREE.ConeGeometry(0.24, 0.72, this.sg(8)).translate(0, 0.36, 0), 0xf06a1a]);
                out.push([Cy(0.16, 0.19, 0.1, 8).translate(0, 0.3, 0), 0xf0f0e8]);
                out.push([B(0.5, 0.05, 0.5).translate(0, 0.025, 0), 0xf06a1a]);
                break;
            case 'sign':
                out.push([Cy(0.04, 0.04, 2.2, 5).translate(0, 1.1, 0), 0x8e959b]);
                out.push([B(0.75, 0.75, 0.04).rotateZ(Math.PI / 4).translate(0, 2.0, 0.04), pick([0xe0b12a, 0xb02a22, 0x2a6ab0])]);
                break;
            case 'chair': {
                const c = pick([0x2b6a6a, 0xa33a2a, 0x6b5a44, 0x3a3a3a]);
                out.push([B(0.5, 0.06, 0.5).translate(0, 0.45, 0), c]);
                out.push([B(0.5, 0.5, 0.06).translate(0, 0.73, -0.22), c]);
                for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
                    out.push([B(0.04, 0.45, 0.04).translate(x, 0.22, z), 0x8e959b]);
                }
                break;
            }
            case 'panel':
                out.push([B(1.3, 0.9, 0.08).translate(0, 0.45, 0), pick([0x8e3b20, 0x2f5f8a, 0x6e7a3a, 0xb8b2a0, 0x2b2e30])]);
                out.push([B(0.8, 0.34, 0.09).translate(0.1, 0.62, 0), 0x26303a]);
                out.push([B(0.18, 0.05, 0.1).translate(-0.35, 0.4, 0.04), 0x8e959b]);
                break;
            case 'box':
                out.push([B(0.62, 0.46, 0.52).translate(0, 0.23, 0), pick([0xa9814f, 0x9a7448, 0xb58e5c])]);
                out.push([B(0.64, 0.02, 0.1).translate(0, 0.46, 0), 0xc8b48a]);
                break;
            case 'car': {
                const body = pick([0x2f5f8a, 0x8e3b20, 0x6e7a3a, 0x9aa39a, 0x5a3a5a]);
                out.push([B(1.55, 0.75, 3.2).translate(0, 0.55, 0), body]);
                out.push([B(1.35, 0.6, 1.6).rotateX(0.12).rotateZ(0.08).translate(0.05, 1.15, -0.2), body]);
                out.push([B(1.38, 0.42, 1.2).rotateX(0.12).rotateZ(0.08).translate(0.05, 1.17, -0.2), 0x26303a]);
                out.push([B(1.6, 0.18, 0.3).translate(0, 0.35, 1.6), 0x8e959b]);
                for (const [x, z] of [[-0.75, 1.0], [0.75, 1.0], [-0.75, -1.0], [0.75, -1.0]]) {
                    out.push([new THREE.TorusGeometry(0.32, 0.13, 4, this.sg(9)).rotateY(Math.PI / 2).translate(x, 0.15, z), 0x1c1c1c]);
                }
                break;
            }
            case 'wheel':
                out.push([Cy(0.32, 0.32, 0.12, 10).rotateX(Math.PI / 2).translate(0, 0.32, 0), 0x5a5e62]);
                out.push([new THREE.TorusGeometry(0.34, 0.07, 4, this.sg(10)).translate(0, 0.32, 0), 0x1c1c1c]);
                break;
        }
        return out;
    },

    // Drops one piece of trash at (x, y, z), size `s`, at a random angle, half buried.
    put(list, r, kind, x, y, z, s, tilt = 1.1) {
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * tilt, r() * Math.PI * 2, (r() - 0.5) * tilt));
        m.compose(new THREE.Vector3(x, y - 0.16 * s, z), q, new THREE.Vector3(s, s, s));
        for (const [g, hex] of this.item(r, kind)) {
            g.applyMatrix4(m);
            list.push([g, hex]);
        }
    },

    // ---- heaps

    // A heap of trash: a heightfield on a grid (`o.cell` m), one field per collapse stage (each no
    // higher than the one before), cut into `o.tier` m slabs so it can be climbed anywhere (no step
    // between neighbouring cells is more than one slab). Drawn as a faceted surface between the cell
    // centres (so the slab tops are never more than half a slab off it) under piles of junk, merged
    // by the stages each piece is seen in. `o.clip` keeps it inside the room's walls.
    heap(b, o) {
        const r = this.prng(o.seed);
        const cell = o.cell;
        const T = o.tier;
        const n = (Math.ceil(o.R * 2.5 / cell) | 1) + 2;
        const half = (n - 1) / 2;
        const X = i => o.cx + (i - half) * cell;
        const Z = j => o.cz + (j - half) * cell;
        const S = o.fields.length;
        const cw = o.clip ? o.clip.W - 0.45 : 1e9;
        const cl = o.clip ? o.clip.L - 0.45 : 1e9;
        const q = [];
        for (let s = 0; s < S; s++) {
            const g = new Int16Array(n * n);
            for (let j = 1; j < n - 1; j++) {
                for (let i = 1; i < n - 1; i++) {
                    const x = X(i);
                    const z = Z(j);
                    const k = j * n + i;
                    let v = Math.abs(x) < cw && Math.abs(z) < cl ? Math.round(o.fields[s](x, z) / T) : 0;
                    if (s > 0) {
                        v = Math.min(v, q[s - 1][k]);
                    }
                    g[k] = Math.max(0, v);
                }
            }
            // Lower cells until no neighbour is more than one slab below (climbable everywhere).
            let changed = true;
            while (changed) {
                changed = false;
                for (let j = 1; j < n - 1; j++) {
                    for (let i = 1; i < n - 1; i++) {
                        const k = j * n + i;
                        const m = Math.min(g[k - 1], g[k + 1], g[k - n], g[k + n]) + 1;
                        if (g[k] > m) {
                            g[k] = m;
                            changed = true;
                        }
                    }
                }
            }
            q.push(g);
        }
        // Colliders: per stage and per slab, the cells at least that high, merged into rectangles
        // (runs along x, joined across rows with the same run). Only stage 0's are on.
        const cols = [];
        for (let s = 0; s < S; s++) {
            const g = q[s];
            const list = [];
            let top = 0;
            for (let k = 0; k < g.length; k++) {
                top = Math.max(top, g[k]);
            }
            for (let lv = 1; lv <= top; lv++) {
                let open = new Map();
                const close = (R, j1) => list.push(b.solid((X(R.i0) + X(R.i1)) / 2, (lv - 1) * T, (Z(R.j0) + Z(j1)) / 2,
                    (R.i1 - R.i0 + 1) * cell, T, (j1 - R.j0 + 1) * cell));
                for (let j = 0; j <= n; j++) {
                    const next = new Map();
                    if (j < n) {
                        let i = 0;
                        while (i < n) {
                            if (g[j * n + i] >= lv) {
                                const i0 = i;
                                while (i < n && g[j * n + i] >= lv) {
                                    i++;
                                }
                                const key = i0 * 1000 + i - 1;
                                next.set(key, open.get(key) || { i0, i1: i - 1, j0: j });
                                open.delete(key);
                            } else {
                                i++;
                            }
                        }
                    }
                    for (const R of open.values()) {
                        close(R, j - 1);
                    }
                    open = next;
                }
            }
            for (const c of list) {
                c.off = s !== 0;
            }
            cols.push(list);
        }
        // Surface heights per stage at the cell centres, with a little jitter.
        const jit = new Float32Array(n * n);
        const jx = new Float32Array(n * n);
        const jz = new Float32Array(n * n);
        for (let k = 0; k < n * n; k++) {
            jit[k] = (r() - 0.5) * 0.18;
            jx[k] = (r() - 0.5) * 0.34 * cell;
            jz[k] = (r() - 0.5) * 0.34 * cell;
        }
        const V = q.map(g => {
            const v = new Float32Array(n * n);
            for (let k = 0; k < n * n; k++) {
                v[k] = g[k] > 0 ? g[k] * T + jit[k] : -0.08;
            }
            return v;
        });
        // The surface: two triangles per grid square that touches the heap, one colour each.
        const pos = [];
        const col = [];
        const idx = [];
        const c = new THREE.Color();
        const g0 = q[0];
        for (let j = 0; j < n - 1; j++) {
            for (let i = 0; i < n - 1; i++) {
                const a = j * n + i;
                const b1 = a + 1;
                const c1 = a + n + 1;
                const d = a + n;
                if (g0[a] + g0[b1] + g0[c1] + g0[d] === 0) {
                    continue;
                }
                for (const tri of [[a, d, c1], [a, c1, b1]]) {
                    c.set(o.palette[Math.floor(r() * o.palette.length)]);
                    const lo = Math.min(g0[tri[0]], g0[tri[1]], g0[tri[2]]);
                    const k = 0.62 + 0.38 * Math.min(1, lo / 4) + (r() - 0.5) * 0.12;
                    for (const v of tri) {
                        idx.push(v);
                        const vi = v % n;
                        const vj = (v - vi) / n;
                        pos.push(X(vi) + jx[v], 0, Z(vj) + jz[v]);
                        col.push(c.r * k, c.g * k, c.b * k);
                    }
                }
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        const mesh = new THREE.Mesh(geo, o.mat);
        mesh.name = o.name || 'heap';
        b.group.add(mesh);
        const H = { n, q, V, idx, mesh, cols, groups: [], X, Z, cell, stage: 0, morph: null };
        this.shape(H, 0, 0, 0);
        geo.computeBoundingSphere();
        geo.boundingSphere.radius += 6;  // it sinks later, never grows
        // Junk: stage 0 over the whole heap, later stages only where the surface dropped.
        const groups = new Map();
        const detail = this.q();
        const add = (s, x, z, size) => {
            const y = this.hAt(H, s, x, z);
            let mask = 0;
            for (let s2 = s; s2 < S; s2++) {
                if (Math.abs(this.hAt(H, s2, x, z) - y) > 0.3) {
                    break;
                }
                mask |= 1 << s2;
            }
            if (!groups.has(mask)) {
                groups.set(mask, { list: [], pts: [] });
            }
            const G = groups.get(mask);
            this.put(G.list, r, this.pickKind(r), x, y, z, size);
            if (G.pts.length < 30) {
                G.pts.push(new THREE.Vector3(x, y, z));
            }
        };
        for (let s = 0; s < S; s++) {
            const want = Math.round((o.junk[s] || 0) * detail);
            for (let t = 0, made = 0; made < want && t < want * 10; t++) {
                const x = o.cx + (r() * 2 - 1) * o.R * 1.2;
                const z = o.cz + (r() * 2 - 1) * o.R * 1.2;
                const h = this.hAt(H, s, x, z);
                if (h < 0.15 || (s > 0 && this.hAt(H, s - 1, x, z) - h < 0.3)) {
                    continue;
                }
                const up = o.grow ? 1 + o.grow * Math.min(1, h / 5) : 1;
                add(s, x, z, (o.scale[0] + r() * (o.scale[1] - o.scale[0])) * up);
                made++;
            }
        }
        for (const [mask, G] of groups) {
            // Hidden: under the floor, or buried under the surface of the lowest stage this group is
            // shown in (the surface only sinks, so it is buried in every stage it is shown in).
            const last = 31 - Math.clz32(mask);
            const hide = (P, k, ny) => this.hidden(P, k, ny) ||
                (P[k + 1] < this.hAt(H, last, P[k], P[k + 2]) - 0.25 &&
                 P[k + 4] < this.hAt(H, last, P[k + 3], P[k + 5]) - 0.25 &&
                 P[k + 7] < this.hAt(H, last, P[k + 6], P[k + 8]) - 0.25);
            const m = this.chunks(G.list, o.mat, 16, 99, hide);
            m.visible = !!(mask & 1);
            b.group.add(m);
            H.groups.push({ mask, mesh: m, pts: G.pts, drop: 0, show: m.visible });
        }
        return H;
    },

    // Height of a heap's surface at stage `s` (bilinear between the cell centres).
    hAt(H, s, x, z) {
        const fi = (x - H.X(0)) / H.cell;
        const fj = (z - H.Z(0)) / H.cell;
        const i = Math.floor(fi);
        const j = Math.floor(fj);
        if (i < 0 || j < 0 || i >= H.n - 1 || j >= H.n - 1) {
            return 0;
        }
        const u = fi - i;
        const v = fj - j;
        const V = H.V[s];
        const n = H.n;
        const k = j * n + i;
        return Math.max(0, (V[k] * (1 - u) + V[k + 1] * u) * (1 - v) + (V[k + n] * (1 - u) + V[k + n + 1] * u) * v);
    },

    // The surface between two stages (k 0..1).
    shape(H, from, to, k) {
        const g = H.mesh.geometry;
        const p = g.attributes.position.array;
        const A = H.V[from];
        const B = H.V[to];
        for (let i = 0; i < H.idx.length; i++) {
            const v = H.idx[i];
            p[i * 3 + 1] = A[v] + (B[v] - A[v]) * k;
        }
        g.attributes.position.needsUpdate = true;
        g.computeVertexNormals();
    },

    // Slump a heap to `stage`: colliders swap at once, the surface sinks over 2.2 s, junk that no
    // longer rests on it sinks with it and is gone, junk on the new surface shows when it settles.
    heapStage(H, stage, instant) {
        const from = H.stage;
        if (stage <= from) {
            return;
        }
        H.stage = stage;
        for (const c of H.cols[from]) {
            c.off = true;
        }
        for (const c of H.cols[stage]) {
            c.off = false;
        }
        const spills = [];
        for (const G of H.groups) {
            const was = !!(G.mask & (1 << from));
            G.show = !!(G.mask & (1 << stage));
            if (was && !G.show) {
                let d = 0;
                for (const p of G.pts) {
                    d += p.y - this.hAt(H, stage, p.x, p.z);
                    spills.push(p);
                }
                G.drop = G.pts.length ? Math.max(0.5, d / G.pts.length) : 1;
            }
        }
        H.morph = { from, to: stage, t: instant ? 1 : 0, spills };
        this.morphStep(H, 0);
    },

    morphStep(H, dt) {
        const M = H.morph;
        if (!M) {
            return;
        }
        M.t = Math.min(1, M.t + dt / 2.2);
        const k = M.t * M.t * (3 - 2 * M.t);
        this.shape(H, M.from, M.to, k);
        for (const G of H.groups) {
            if (!G.show && G.mesh.visible) {
                G.mesh.position.y = -G.drop * k;
                G.mesh.rotation.z = Math.sin(M.t * 11) * 0.004 * (1 - M.t);
            }
        }
        if (M.t >= 1) {
            for (const G of H.groups) {
                G.mesh.visible = G.show;
                G.mesh.position.y = 0;
                G.mesh.rotation.z = 0;
            }
            H.morph = null;
        }
    },

    // ---- the King's heap and the hall

    build(b, mat) {
        const C = CONFIG.hoardKing;
        const P = C.pile;
        const seed = Math.floor(Rng.w() * 1e9);
        const r = this.prng(seed ^ 0x5eed);
        const cz = P.z;
        const ph = [];
        for (let i = 0; i < 6; i++) {
            ph.push(r() * 6.3);
        }
        const rim = th => P.radius * (1 + 0.1 * Math.sin(2 * th + ph[0]) + 0.07 * Math.sin(3 * th + ph[1]) + 0.04 * Math.sin(5 * th + ph[2]));
        const lumps = [];
        for (let i = 0; i < 8; i++) {
            const a = r() * 6.3;
            const d = P.radius * (0.4 + 0.45 * r());
            lumps.push([Math.cos(a) * d, cz + Math.sin(a) * d, 0.6 + 1.1 * r(), 1.5 + 1.6 * r()]);
        }
        const noise = (x, z) => Math.sin(x * 0.83 + ph[3]) * Math.sin(z * 0.71 + ph[4]) + 0.5 * Math.sin(x * 1.9 + z * 1.3 + ph[5]);
        const H = P.height;
        const polar = (x, z) => {
            const dz = z - cz;
            const rr = Math.hypot(x, dz);
            return [rr, rim(Math.atan2(dz, x))];
        };
        const f0 = (x, z) => {
            const [rr, R] = polar(x, z);
            if (rr > R * 1.12) {
                return 0;
            }
            const u = Math.max(0, (rr - P.seat) / (R - P.seat));
            let h = u < 1 ? H[0] * Math.pow(1 - Math.pow(u, 1.5), 1.25) : 0;
            const flank = clamp01((rr - P.seat) / 2.5) * clamp01((1.06 - rr / R) * 3);
            for (const [lx, lz, lh, ls] of lumps) {
                const d2 = (x - lx) * (x - lx) + (z - lz) * (z - lz);
                h += lh * Math.exp(-d2 / (ls * ls)) * flank;
            }
            return Math.max(0, h + 0.3 * noise(x, z) * flank);
        };
        const f1 = (x, z) => {
            const [rr, R] = polar(x, z);
            const u = Math.min(1, rr / (R * 0.97));
            const flank = clamp01((1.02 - u) * 3);
            return Math.min(f0(x, z), H[1] * Math.pow(1 - Math.pow(u, 1.35), 1.1) + 0.35 * noise(x, z) * flank);
        };
        const f2 = (x, z) => {
            const [rr, R] = polar(x, z);
            const u = Math.min(1, rr / (R * 0.88));
            return Math.min(f1(x, z), H[2] * (1 - Math.pow(u, 1.2)) + 0.4 * Math.max(0, noise(x, z)) * (1 - u));
        };
        const pile = this.heap(b, {
            name: 'kings-heap', cx: 0, cz, R: P.radius, cell: P.cell, tier: P.tier, fields: [f0, f1, f2], seed,
            junk: [360, 150, 90], scale: [0.9, 1.9], grow: 0.5, mat,
            palette: [0x3b3127, 0x463a2c, 0x2f2a22, 0x4f4433, 0x3a3a2a, 0x534632, 0x2b2622, 0x3d3a2e]
        });
        // The throne: a backrest of fridges, drums, a car door and road signs behind the seat, a
        // mattress to sit on. Gone with the top of the heap (stage 0 only), and solid while it stands.
        const n = pile.n;
        const centre = ((n - 1) / 2) * n + (n - 1) / 2;
        const ty = pile.q[0][centre] * P.tier;
        const back = [];
        const tr = this.prng(seed ^ 0x7405e);
        const at = (kind, x, y, z, s, yaw, tilt) => {
            const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
                new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt || 0, yaw || 0, 0)), new THREE.Vector3(s, s, s));
            for (const [g, hex] of this.item(tr, kind)) {
                back.push([g.applyMatrix4(m), hex]);
            }
        };
        at('fridge', -1.6, ty - 0.1, cz - 3.0, 2.1, 0.2, -0.1);
        at('fridge', 1.5, ty - 0.1, cz - 3.1, 2.3, -0.25, -0.08);
        at('drum', -3.2, ty - 0.2, cz - 2.2, 2.4, 0, 0.05);
        at('drum', 3.2, ty - 0.2, cz - 2.3, 2.6, 0, -0.05);
        at('panel', 0, ty + 2.3, cz - 3.4, 2.4, 0.05, -0.15);
        at('sign', 0.6, ty + 2.4, cz - 3.5, 1.6, 0.3, -0.2);
        at('sign', -2.2, ty + 1.6, cz - 3.0, 1.4, -0.5, 0.1);
        at('mattress', 0, ty - 0.12, cz - 0.4, 1.7, 0, 0);
        at('tire', 2.6, ty + 3.0, cz - 3.2, 2.0, 0.3, 1.2);
        at('crate', -3.0, ty + 1.6, cz - 2.8, 1.6, 0.4, 0.2);
        // Wrecked cars rammed into the flanks, nose down.
        for (let k = 0; k < 4; k++) {
            const th = k * 1.57 + 0.4 + tr() * 0.6;
            const d = rim(th) * (0.55 + tr() * 0.15);
            const x = Math.cos(th) * d;
            const z = cz + Math.sin(th) * d;
            const y = this.hAt(pile, 0, x, z);
            const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.7, z),
                new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5 - tr() * 0.4, -th + Math.PI / 2, (tr() - 0.5) * 0.5, 'YXZ')), new THREE.Vector3(1.4, 1.4, 1.4));
            for (const [g, hex] of this.item(tr, 'car')) {
                back.push([g.applyMatrix4(m), hex]);
            }
        }
        const bm = this.junk(back, mat, (P, k, ny) => this.hidden(P, k, ny) ||
            (P[k + 1] < this.hAt(pile, 0, P[k], P[k + 2]) - 0.25 && P[k + 4] < this.hAt(pile, 0, P[k + 3], P[k + 5]) - 0.25 &&
             P[k + 7] < this.hAt(pile, 0, P[k + 6], P[k + 8]) - 0.25));
        b.group.add(bm);
        pile.groups.push({ mask: 1, mesh: bm, pts: [new THREE.Vector3(0, ty + 2, cz - 3)], drop: 0, show: true });
        pile.cols[0].push(b.solid(0, ty, cz - 3.1, 7.2, 4.2, 1.8));

        // Supports lean on the heap's rim on the diagonals.
        const supports = [];
        for (let k = 0; k < 4; k++) {
            const th = Math.PI / 4 + k * Math.PI / 2;
            const d = rim(th) * 1.02 + 0.8;
            supports.push([Math.cos(th) * d, 0, cz + Math.sin(th) * d]);
        }
        const W = C.room.width / 2;
        const mounds = [[-W + 4.5, 0, 13], [W - 4.5, 0, 13], [-W + 4.5, 0, -22], [W - 4.5, 0, -22]];
        b.hk = {
            pile, rim, supports, mounds, throne: new THREE.Vector3(0, ty, cz), stage: 0, fog: null, fogK: 1,
            pillars: [], marks: [], lampMat: null, mood: 0, moodK: 1, moodSet: 0, seed,
            podDead: [false, false, false, false], chainList: [], chainPts: [], chainOn: false
        };
    },

    // ---- the arena

    // The octagon `d` m out from the fighting floor's edge (half sizes W x L, corners cut `c` m):
    // eight [x, z] points, counter-clockwise seen from above, from the +x side's -z end.
    oct(W, L, c, d) {
        const k = c + d * (2 - Math.SQRT2);
        const w = W + d;
        const l = L + d;
        return [[w, -l + k], [w, l - k], [w - k, l], [-w + k, l], [-w, l - k], [-w, -l + k], [-w + k, -l], [w - k, -l]];
    },

    // A flat quad [geometry, colour] from four [x, y, z] corners in order, wound to face along `n`.
    quad(p, n, hex) {
        const [a, b, c] = p;
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const cx = uy * vz - uz * vy;
        const cy = uz * vx - ux * vz;
        const cz = ux * vy - uy * vx;
        const q = cx * n[0] + cy * n[1] + cz * n[2] < 0 ? [p[0], p[3], p[2], p[1]] : p;
        const pos = [];
        for (const i of [0, 1, 2, 0, 2, 3]) {
            pos.push(q[i][0], q[i][1], q[i][2]);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        return [g, hex];
    },

    // A box `th` thick from point a to point b (Vector3s or [x, y, z]).
    rod(a, b, th, hex, th2) {
        const A = Array.isArray(a) ? _hkv.set(a[0], a[1], a[2]) : _hkv.copy(a);
        const Bv = Array.isArray(b) ? _hkv2.set(b[0], b[1], b[2]) : _hkv2.copy(b);
        const len = A.distanceTo(Bv);
        const g = new THREE.BoxGeometry(th, len, th2 || th);
        const dir = Bv.clone().sub(A).normalize();
        g.applyMatrix4(_mdm.makeRotationFromQuaternion(_mdq.setFromUnitVectors(_mdup, dir)));
        g.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2);
        return [g, hex];
    },

    // The arena's shell (instead of `RoomKit.basicRoom`): floor and roof over everything, the podium
    // wall round the fighting floor (colliders the whole height, so nothing gets up into the stands),
    // its cut corners (a staircase of boxes behind each 45 degree face), the gate and its tunnel, the
    // door, spawn and bounds. Bounds are the fighting floor (the nav grid covers only that). The
    // visible walls, stands and decoration are built by `hall`.
    shell(b, o) {
        const C = CONFIG.hoardKing.room;
        const W = C.width / 2;
        const L = C.length / 2;
        const H = C.height;
        const T = 0.5;
        const dw = 2.4;
        const dh = 3.2;
        const c = C.chamfer;
        const ext = C.stands + 3;
        b.deco(0, -0.1, 0, (W + ext) * 2, 0.1, (L + ext) * 2, o.floor);
        b.deco(0, H, 0, (W + ext) * 2, 0.1, (L + ext) * 2, o.ceiling);
        b.solid(-W - T / 2, 0, 0, T, H, L * 2 + T * 2);
        b.solid(W + T / 2, 0, 0, T, H, L * 2 + T * 2);
        b.solid(0, 0, L + T / 2, W * 2, H, T);
        const side = W - dw / 2;
        b.solid(-(dw / 2 + side / 2), 0, -L - T / 2, side, H, T);
        b.solid(dw / 2 + side / 2, 0, -L - T / 2, side, H, T);
        b.solid(0, dh, -L - T / 2, dw, H - dh, T);
        const st = 0.5;
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                for (let u = 0; u < c - 0.01; u += st) {
                    const xm = W - c + u + st / 2;
                    const zl = W + L - c - xm;
                    b.solid(sx * xm, 0, sz * (zl + L + T) / 2, st, H, L + T - zl);
                }
            }
        }
        const depth = 4;
        const cz = -L - T - depth / 2;
        b.dark(0, -0.1, cz, dw + 1, 0.1, depth, false);
        b.dark(0, dh, cz, dw + 1, 0.1, depth, false);
        b.dark(-dw / 2 - 0.25, 0, cz, 0.5, dh, depth);
        b.dark(dw / 2 + 0.25, 0, cz, 0.5, dh, depth);
        b.dark(0, 0, -L - T - depth - 0.25, dw + 1, dh, 0.5);
        b.door = new Door(b, 0, -L, dw, dh, o.doorColor);
        b.spawn = { x: 0, z: L - 2, yaw: 0 };
        b.bounds = { W, L, H };
        return { W, L, H };
    },

    // The arena round the heap: everything static is merged into one painted mesh, plus the lamps
    // (one unlit material, its colour follows the phase), the rags and tarps (double-sided), the
    // pillars (one mesh each, so one can be torn out), the chains (one mesh each, they move) and the
    // junk heaps against the podium wall.
    hall(b, W, L, H, mat) {
        const hk = b.hk;
        const RC = CONFIG.hoardKing.room;
        const r = this.prng(hk.seed ^ 0x4a11);
        const Q = this.q();
        const D = [];
        const lamps = [];
        const rags = [];
        const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
        const Cy = (rt, rb, h, n) => new THREE.CylinderGeometry(rt, rb, h, n);
        const pick = a => a[Math.floor(r() * a.length)];
        const concrete = [0x5a5145, 0x4f473c, 0x625849, 0x57503f];
        const stone = [0x4a4338, 0x524a3e, 0x443e34, 0x5b5245];
        const rust = [0x6b3f24, 0x7b4a2b, 0x5a3820];
        const dark = 0x2b2722;
        const steel = 0x3a3631;
        const T = 0.5;
        const c = RC.chamfer;
        const hp = RC.podium;
        const N = RC.tiers;
        const SD = RC.stands;
        const tread = SD / N;
        const rise = RC.rise;
        const top = hp + (N - 1) * rise;
        const oct = d => this.oct(W, L, c, d);
        const inward = (p, q) => {
            const mx = (p[0] + q[0]) / 2;
            const mz = (p[1] + q[1]) / 2;
            let nx = -(q[1] - p[1]);
            let nz = q[0] - p[0];
            if (nx * -mx + nz * -mz < 0) {
                nx = -nx;
                nz = -nz;
            }
            const l = Math.hypot(nx, nz);
            return [nx / l, 0, nz / l];
        };
        const cageLamp = (x, y, z, ox, oz) => {
            D.push([B(Math.abs(ox) > 0 ? Math.abs(ox) : 0.14, 0.14, Math.abs(oz) > 0 ? Math.abs(oz) : 0.14).translate(x + ox / 2, y + 0.45, z + oz / 2), dark]);
            lamps.push(new THREE.SphereGeometry(0.26, 8, 6).translate(x + ox, y, z + oz));
            for (let k = 0; k < 4; k++) {
                const a = k * Math.PI / 2 + 0.785;
                D.push([B(0.05, 0.7, 0.05).translate(x + ox + Math.cos(a) * 0.3, y, z + oz + Math.sin(a) * 0.3), dark]);
            }
            D.push([B(0.66, 0.07, 0.66).translate(x + ox, y + 0.36, z + oz), dark]);
            D.push([B(0.5, 0.07, 0.5).translate(x + ox, y - 0.36, z + oz), dark]);
        };

        // The podium wall: straight sides between the cut corners (the gate in the far end), the
        // four 45 degree faces, a coping on top.
        const hw = hp - 0.02;
        D.push([B(T, hw, (L - c) * 2).translate(W + T / 2, hw / 2, 0), concrete[0]]);
        D.push([B(T, hw, (L - c) * 2).translate(-W - T / 2, hw / 2, 0), concrete[1]]);
        D.push([B((W - c) * 2, hw, T).translate(0, hw / 2, L + T / 2), concrete[2]]);
        const gs = (W - c - 1.2);
        for (const sx of [-1, 1]) {
            D.push([B(gs, hw, T).translate(sx * (1.2 + gs / 2), hw / 2, -L - T / 2), concrete[3]]);
        }
        D.push([B(2.4, hw - 3.2, T).translate(0, 3.2 + (hw - 3.2) / 2, -L - T / 2), concrete[0]]);
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                const a = Math.atan2(sz, sx);
                const mx = sx * (W - c / 2) + sx * T / 2 / Math.SQRT2;
                const mz = sz * (L - c / 2) + sz * T / 2 / Math.SQRT2;
                D.push([B(c * Math.SQRT2 + T * 0.8, hw, T).rotateY(a).translate(mx, hw / 2, mz), pick(concrete)]);
            }
        }
        const in0 = oct(-0.12);
        const in1 = oct(0.5);
        for (let i = 0; i < 8; i++) {
            const p = in0[i];
            const q = in0[(i + 1) % 8];
            const p1 = in1[i];
            const q1 = in1[(i + 1) % 8];
            D.push(this.quad([[p[0], hp + 0.25, p[1]], [q[0], hp + 0.25, q[1]], [q1[0], hp + 0.25, q1[1]], [p1[0], hp + 0.25, p1[1]]], [0, 1, 0], 0x6a6152));
            D.push(this.quad([[p[0], hp - 0.15, p[1]], [q[0], hp - 0.15, q[1]], [q[0], hp + 0.25, q[1]], [p[0], hp + 0.25, p[1]]], inward(p, q), 0x625a4c));
        }
        // The gate: a heavy rusted frame round the tunnel mouth, a sign hanging off it.
        for (const sx of [-1, 1]) {
            D.push([B(0.5, 3.9, 0.7).translate(sx * 1.45, 1.95, -L + 0.1), pick(rust)]);
            for (let k = 0; k < 4; k++) {
                D.push([B(0.12, 0.12, 0.74).translate(sx * 1.45 + (k % 2 ? 0.18 : -0.18), 0.6 + k * 0.9, -L + 0.1), dark]);
            }
        }
        D.push([B(3.6, 0.6, 0.8).translate(0, 3.6, -L + 0.1), rust[1]]);
        D.push([B(2.0, 0.9, 0.06).rotateZ(0.06).translate(0.2, 4.6, -L + 0.45), 0xc79a28]);
        D.push([B(1.6, 0.12, 0.07).rotateZ(0.06).translate(0.2, 4.6, -L + 0.5), 0x1f1c18]);

        // Buttresses every 8 m along the straight sides, barred pens between them, caged lamps.
        const along = (fn) => {
            let k = 0;
            for (let z = -L + c + 3; z <= L - c - 3; z += 8) {
                fn(W, z, 1, 0, k);
                fn(-W, z, -1, 0, k);
                k++;
            }
            k = 0;
            for (let x = -W + c + 3; x <= W - c - 3; x += 8) {
                fn(x, L, 0, 1, k);
                if (Math.abs(x) > 4) {
                    fn(x, -L, 0, -1, k);
                }
                k++;
            }
        };
        along((x, z, sx, sz, k) => {
            const ax = sx !== 0;
            const w = ax ? 0.4 : 1.4;
            const d = ax ? 1.4 : 0.4;
            const px = x - sx * 0.2;
            const pz = z - sz * 0.2;
            b.solid(px, 0, pz, w, hp, d);
            D.push([B(w, hp + 0.1, d).translate(px, (hp + 0.1) / 2, pz), pick(stone)]);
            D.push([B(w + 0.2, 0.8, d + 0.2).translate(px, 0.4, pz), 0x3f382f]);
            D.push([B(w + 0.12, 0.25, d + 0.12).translate(px, hp - 1.2, pz), pick(rust)]);
            if (k % 2 === 0) {
                cageLamp(px, hp - 0.6, pz, -sx * 0.7, -sz * 0.7);
            }
            // A pen 4 m along (between this buttress and the next): a dark opening, frame and bars.
            const ex = ax ? 0 : 4;
            const ez = ax ? 4 : 0;
            const cx = x + ex - sx * 0.02;
            const czz = z + ez - sz * 0.02;
            if ((ax && Math.abs(z + 4) > L - c - 2) || (!ax && Math.abs(x + 4) > W - c - 2) || (sz < 0 && Math.abs(x + 4) < 3.5)) {
                return;
            }
            const pw = 2.6;
            const ph = 2.7;
            D.push([B(ax ? 0.04 : pw, ph, ax ? pw : 0.04).translate(cx, ph / 2, czz), 0x0e0c0a]);
            D.push([B(ax ? 0.2 : pw + 0.5, 0.35, ax ? pw + 0.5 : 0.2).translate(cx - sx * 0.08, ph + 0.17, czz - sz * 0.08), pick(rust)]);
            for (const s of [-1, 1]) {
                D.push([B(ax ? 0.2 : 0.25, ph, ax ? 0.25 : 0.2).translate(cx + (ax ? 0 : s * pw / 2) - sx * 0.08, ph / 2, czz + (ax ? s * pw / 2 : 0) - sz * 0.08), pick(rust)]);
            }
            const bars = Q < 0.6 ? 4 : Q < 1 ? 5 : 7;
            for (let k2 = 0; k2 < bars; k2++) {
                const o = -pw / 2 + (k2 + 0.5) * pw / bars;
                const bent = k2 === 3 && r() < 0.4 ? 0.25 : 0;
                D.push([B(0.06, ph - 0.1, 0.06).rotateX(ax ? 0 : bent).rotateZ(ax ? bent : 0).translate(cx + (ax ? 0 : o) - sx * 0.14, ph / 2, czz + (ax ? o : 0) - sz * 0.14), steel]);
            }
            D.push([B(ax ? 0.06 : pw, 0.08, ax ? pw : 0.06).translate(cx - sx * 0.14, ph * 0.55, czz - sz * 0.14), steel]);
            // Glowing eyes in some of the pens (something is in there).
            if (r() < 0.3) {
                const o = (r() - 0.5) * 1.2;
                for (const s of [-0.09, 0.09]) {
                    lamps.push(new THREE.SphereGeometry(0.035, 4, 3).translate(cx + (ax ? 0 : o + s) - sx * 0.07, 0.8 + r() * 0.3, czz + (ax ? o + s : 0) - sz * 0.07));
                }
            }
        });

        // Railing on the podium's top: posts, two rails, barbed wire.
        const rail = oct(0.3);
        for (let i = 0; i < 8; i++) {
            const p = rail[i];
            const q = rail[(i + 1) % 8];
            const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
            const n = Math.max(1, Math.round(len / 2.6));
            for (let k = 0; k <= n; k++) {
                const t = k / n;
                const x = p[0] + (q[0] - p[0]) * t;
                const z = p[1] + (q[1] - p[1]) * t;
                D.push([B(0.09, 1.25, 0.09).rotateZ((r() - 0.5) * 0.12).translate(x, hp + 0.25 + 0.62, z), steel]);
            }
            D.push(this.rod([p[0], hp + 1.35, p[1]], [q[0], hp + 1.35, q[1]], 0.07, rust[0]));
            D.push(this.rod([p[0], hp + 0.85, p[1]], [q[0], hp + 0.85, q[1]], 0.05, rust[2]));
            for (let k = 0; k < len * Q / 1.4; k++) {
                const t = (k + 0.5) / (len * Q / 1.4);
                const x = p[0] + (q[0] - p[0]) * t;
                const z = p[1] + (q[1] - p[1]) * t;
                D.push([new THREE.TorusGeometry(0.22, 0.015, 3, 5).rotateY(Math.atan2(q[0] - p[0], q[1] - p[1])).translate(x, hp + 1.62, z), 0x55524c]);
            }
        }

        // The stands: tiers of concrete stepping back and up from the podium to the outer wall.
        for (let k = 0; k < N; k++) {
            const d0 = k * tread;
            const d1 = k === N - 1 ? SD + 0.5 : (k + 1) * tread;
            const h = hp + 0.25 + k * rise;
            const A = oct(k === 0 ? 0.5 : d0);
            const Bq = oct(d1);
            for (let i = 0; i < 8; i++) {
                const j = (i + 1) % 8;
                const tc = pick(concrete);
                D.push(this.quad([[A[i][0], h, A[i][1]], [A[j][0], h, A[j][1]], [Bq[j][0], h, Bq[j][1]], [Bq[i][0], h, Bq[i][1]]], [0, 1, 0], tc));
                if (k > 0) {
                    D.push(this.quad([[A[i][0], h - rise, A[i][1]], [A[j][0], h - rise, A[j][1]], [A[j][0], h, A[j][1]], [A[i][0], h, A[i][1]]], inward(A[i], A[j]), RoomKit.shade(tc, 0.72)));
                    // A dark nosing strip along each step's edge.
                    D.push(this.quad([[A[i][0], h + 0.01, A[i][1]], [A[j][0], h + 0.01, A[j][1]], [A[j][0] * 1.006, h + 0.01, A[j][1] * 1.006], [A[i][0] * 1.006, h + 0.01, A[i][1] * 1.006]], [0, 1, 0], 0x2f2a23));
                }
            }
        }
        // Junk and broken concrete strewn over the stands, a few slumped banners.
        const onStand = (k, f) => {
            const i = Math.floor(r() * 8);
            const P0 = oct(k * tread + tread * 0.5);
            const p = P0[i];
            const q = P0[(i + 1) % 8];
            const t = 0.05 + r() * 0.9;
            f(p[0] + (q[0] - p[0]) * t, hp + 0.25 + k * rise, p[1] + (q[1] - p[1]) * t);
        };
        const nStand = DETAIL.enemies === 'high' ? 120 : DETAIL.enemies === 'medium' ? 75 : 40;
        for (let n = 0; n < nStand; n++) {
            onStand(1 + Math.floor(r() * (N - 1)), (x, y, z) => {
                if (r() < 0.35) {
                    D.push([B(0.4 + r() * 0.8, 0.3 + r() * 0.4, 0.4 + r() * 0.7).rotateY(r() * 3).rotateZ((r() - 0.5) * 0.4).translate(x, y + 0.15, z), pick(concrete)]);
                } else {
                    this.put(D, r, pick(['bag', 'box', 'tire', 'drum', 'chair', 'crate', 'bag', 'cone', 'panel']), x, y + 0.1, z, 0.6 + r() * 0.5, 0.4);
                }
            });
        }
        // Outer wall: from behind the top tier to the roof, pilasters with bays between them.
        const ow = oct(SD + 0.5);
        for (let i = 0; i < 8; i++) {
            const p = ow[i];
            const q = ow[(i + 1) % 8];
            D.push(this.quad([[p[0], top - 0.5, p[1]], [q[0], top - 0.5, q[1]], [q[0], H, q[1]], [p[0], H, p[1]]], inward(p, q), i % 2 ? 0x4a4236 : 0x4d4234));
        }
        const OW = W + SD + 0.5;
        const OL = L + SD + 0.5;
        const kO = c + (SD + 0.5) * (2 - Math.SQRT2);
        const pil = (x, z, ax, k) => {
            const sx = ax ? Math.sign(x) : 0;
            const sz = ax ? 0 : Math.sign(z);
            const w = ax ? 1.6 : 2.0;
            const d = ax ? 2.0 : 1.6;
            const h = H - top + 0.5;
            const px = x - sx * 0.8;
            const pz = z - sz * 0.8;
            D.push([B(w, h, d).translate(px, top - 0.5 + h / 2, pz), pick(concrete)]);
            D.push([B(w + 0.4, 1.0, d + 0.4).translate(px, top + 0.2, pz), 0x3f382f]);
            for (const y of [top + 7.5, H - 2.6]) {
                D.push([B(w + 0.3, 0.45, d + 0.3).translate(px, y, pz), 0x3f382f]);
            }
            for (let i = 0; i < 2; i++) {
                D.push([B(0.06, r() * 2 + 0.6, 0.06).rotateZ((r() - 0.5) * 0.5).translate(px - sx * (w / 2 + 0.01) + (ax ? 0 : (r() - 0.5) * 1.4), top + 2 + r() * (H - top - 5), pz - sz * (d / 2 + 0.01) + (ax ? (r() - 0.5) * 1.4 : 0)), 0x2a251f]);
            }
            if (k % 2 === 0) {
                cageLamp(px, top + 4.5, pz, -sx * 1.3, -sz * 1.3);
            }
        };
        const bay = (x0, x1, z, sz, ax) => {
            // A deep dark bay between two pilasters: shadowed niche, arch lintel, a gallery slab.
            const len = x1 - x0;
            const m = (x0 + x1) / 2;
            const y0 = top + 1;
            const bh = 8;
            const put = (g) => ax ? g.rotateY(Math.PI / 2) : g;
            const P = (along, y, out) => ax ? [z - sz * out, y, along] : [along, y, z - sz * out];
            const p0 = P(m, y0 + bh / 2, 0.03);
            D.push([put(B(len - 1.0, bh, 0.05)).translate(p0[0], p0[1], p0[2]), 0x151210]);
            const p1 = P(m, y0 + bh + 0.4, 0.35);
            D.push([put(B(len - 0.6, 0.8, 0.7)).translate(p1[0], p1[1], p1[2]), 0x3f382f]);
            for (const s of [-1, 1]) {
                const p2 = P(m + s * (len / 2 - 0.9), y0 + bh - 0.5, 0.3);
                D.push([put(B(0.9, 1.0, 0.6)).rotateZ(ax ? 0 : s * 0.6).rotateX(ax ? -s * 0.6 : 0).translate(p2[0], p2[1], p2[2]), 0x3f382f]);
            }
            const gy = top + 10.5;
            const p3 = P(m, gy, 1.0);
            D.push([put(B(len, 0.3, 2.0)).translate(p3[0], p3[1], p3[2]), pick(rust)]);
            const p4 = P(m, gy + 1.0, 1.95);
            D.push([put(B(len, 0.08, 0.08)).translate(p4[0], p4[1], p4[2]), steel]);
            for (let k = 0; k <= 3; k++) {
                const p5 = P(x0 + len * k / 3, gy + 0.55, 1.95);
                D.push([B(0.08, 0.9, 0.08).translate(p5[0], p5[1], p5[2]), steel]);
            }
            if (r() < 0.6 * Q) {
                const p6 = P(m + (r() - 0.5) * len * 0.5, gy + 0.15, 1.0);
                this.put(D, r, pick(['drum', 'crate', 'fridge', 'bag', 'tire']), p6[0], p6[1], p6[2], 0.9, 0.2);
            }
            // A rag over the gallery's edge.
            if (r() < 0.55) {
                const l2 = 2.5 + r() * 3.5;
                const g = new THREE.PlaneGeometry(1.2 + r() * 0.8, l2, 2, 4);
                const pp = g.attributes.position;
                for (let v = 0; v < pp.count; v++) {
                    pp.setZ(v, Math.sin(pp.getY(v) * 2.1 + x0) * 0.1);
                }
                const p7 = P(m + (r() - 0.5) * len * 0.4, gy - l2 / 2, 2.05);
                g.rotateY(ax ? Math.PI / 2 : 0).translate(p7[0], p7[1], p7[2]);
                rags.push([g, pick([0x5e3a1a, 0x6b5a2e, 0x4a3a52, 0x7a6a50, 0x3a4a2e])]);
            }
        };
        let k = 0;
        let prev = null;
        for (let z = -OL + kO + 1; z <= OL - kO - 1 + 0.01; z += (OL - kO - 1) * 2 / 6) {
            pil(OW, z, true, k);
            pil(-OW, z, true, k);
            if (prev !== null) {
                bay(prev + 1, z - 1, OW, 1, true);
                bay(prev + 1, z - 1, -OW, -1, true);
            }
            prev = z;
            k++;
        }
        k = 0;
        prev = null;
        for (let x = -OW + kO + 1; x <= OW - kO - 1 + 0.01; x += (OW - kO - 1) * 2 / 4) {
            pil(x, OL, false, k);
            pil(x, -OL, false, k);
            if (prev !== null) {
                bay(prev + 1, x - 1, OL, 1, false);
                bay(prev + 1, x - 1, -OL, -1, false);
            }
            prev = x;
            k++;
        }
        // A girder ring round the top of the outer wall and one along the gallery line.
        for (const [y, d] of [[H - 1.6, SD - 0.2], [top + 0.4, SD + 0.1]]) {
            const g = oct(d);
            for (let i = 0; i < 8; i++) {
                const p = g[i];
                const q = g[(i + 1) % 8];
                D.push(this.rod([p[0], y, p[1]], [q[0], y, q[1]], 0.7, pick(rust), 0.35));
            }
        }

        // Pipes along the podium's long sides, brackets, valves.
        for (const sx of [-1, 1]) {
            const x = sx * (W - 0.25);
            D.push([Cy(0.18, 0.18, (L - c) * 2 - 1, 8).rotateX(Math.PI / 2).translate(x, 2.5, 0), 0x5d6266]);
            D.push([Cy(0.11, 0.11, (L - c) * 2 - 1, 6).rotateX(Math.PI / 2).translate(x + sx * 0.05, 3.05, 0), 0x7b4a2b]);
            for (let i = 0; i < 3; i++) {
                const z = -L + c + 4 + r() * ((L - c) * 2 - 8);
                D.push([new THREE.TorusGeometry(0.32, 0.05, 4, 10).rotateY(Math.PI / 2).translate(x - sx * 0.25, 2.5, z), 0xa33a2a]);
                D.push([Cy(0.05, 0.05, 0.3, 4).rotateZ(Math.PI / 2).translate(x - sx * 0.1, 2.5, z), dark]);
            }
        }
        // Corrugated sheets nailed over the podium wall.
        for (let i = 0; i < 22; i++) {
            const side = Math.floor(r() * 3);
            const w = 2.0 + r() * 1.6;
            const h = 1.4 + r() * 1.8;
            const y = h / 2 + 0.1 + r() * (hp - h - 0.3);
            const col = pick([0x5d6a5a, 0x6b5a44, 0x4e5a62, 0x6e4a30]);
            if (side < 2) {
                const sx = side ? 1 : -1;
                const z = -L + c + 2 + r() * ((L - c) * 2 - 4);
                const x = sx * (W - 0.06);
                D.push([B(0.06, h, w).rotateX((r() - 0.5) * 0.1).translate(x, y, z), col]);
                for (let k2 = 0; k2 < 4; k2++) {
                    D.push([Cy(0.045, 0.045, h, 4).translate(x - sx * 0.04, y, z - w / 2 + (k2 + 0.5) * w / 4), col]);
                }
            } else {
                const x = -W + c + 2 + r() * ((W - c) * 2 - 4);
                const z = L - 0.06;
                D.push([B(w, h, 0.06).rotateZ((r() - 0.5) * 0.1).translate(x, y, z), col]);
                for (let k2 = 0; k2 < 4; k2++) {
                    D.push([Cy(0.045, 0.045, h, 4).translate(x - w / 2 + (k2 + 0.5) * w / 4, y, z - 0.04), col]);
                }
            }
        }

        // ---- the roof: trusses across, purlins along, cables, cages, tarps, hanging junk and lamps
        const RW = W + SD;
        const RL = L + SD;
        const trusses = [];
        for (let z = -RL + 5; z <= RL - 5; z += 9) {
            const yt = H - 0.4;
            const yb = H - 3.0;
            D.push(this.rod([-RW, yt, z], [RW, yt, z], 0.45, pick(rust), 0.35));
            D.push(this.rod([-RW + 3, yb, z], [RW - 3, yb, z], 0.35, pick(rust), 0.3));
            const n = 14;
            for (let i = 0; i < n; i++) {
                const x0 = -RW + 3 + (RW * 2 - 6) * i / n;
                const x1 = -RW + 3 + (RW * 2 - 6) * (i + 1) / n;
                D.push(this.rod([x0, yb, z], [x1, yt, z], 0.16, rust[2]));
                D.push(this.rod([x1, yb, z], [x1, yt, z], 0.14, steel));
            }
            trusses.push(z);
        }
        for (const x of [-28, -14, 0, 14, 28]) {
            D.push(this.rod([x, H - 0.25, -RL], [x, H - 0.25, RL], 0.3, steel, 0.25));
        }
        const tY = H - 3.0;
        const onTruss = () => [(r() * 2 - 1) * (RW - 6), tY, trusses[Math.floor(r() * trusses.length)]];
        // A short run of chain links (static) from (x, y0, z) down `len` m.
        const links = (x, y0, z, len, s) => {
            const ls = Q < 1 ? 1.5 : 1;   // longer links (fewer) below High
            const n = Math.floor(len / (0.3 * s * ls));
            for (let l = 0; l < n; l++) {
                const y = y0 - (l + 0.5) * 0.3 * s * ls;
                D.push([(l % 2 ? B(0.04 * s, 0.34 * s * ls, 0.13 * s) : B(0.13 * s, 0.34 * s * ls, 0.04 * s)).translate(x, y, z), steel]);
            }
            return y0 - n * 0.3 * s * ls;
        };
        // Sagging cables between trusses.
        for (let i = 0; i < 12; i++) {
            const a = onTruss();
            const z2 = trusses[Math.min(trusses.length - 1, Math.max(0, trusses.indexOf(a[2]) + (r() < 0.5 ? -1 : 1)))];
            const b2 = [(r() * 2 - 1) * (RW - 6), tY, z2];
            if (b2[2] === a[2]) {
                b2[0] = a[0] + (r() < 0.5 ? -12 : 12);
            }
            const sag = 1.2 + r() * 2.5;
            const seg = Q < 1 ? 6 : 8;
            let p = a;
            for (let s = 1; s <= seg; s++) {
                const t = s / seg;
                const q = [a[0] + (b2[0] - a[0]) * t, tY - sag * 4 * t * (1 - t), a[2] + (b2[2] - a[2]) * t];
                D.push(this.rod(p, q, 0.06, 0x1c1a17));
                p = q;
            }
        }
        // Hanging cages, some with a skeleton slumped inside.
        for (let i = 0; i < 5; i++) {
            const [x, , z] = onTruss();
            const end = links(x, tY, z, 4 + r() * 5, 1);
            const ch = 2.2;
            const cr = 0.8;
            const y0 = end - 0.2 - ch;
            D.push([B(0.08, 0.5, 0.08).translate(x, end - 0.1, z), steel]);
            for (const y of [y0, y0 + ch * 0.5, y0 + ch]) {
                D.push([new THREE.TorusGeometry(cr, 0.04, 3, 8).rotateX(Math.PI / 2).translate(x, y, z), rust[0]]);
            }
            for (let k2 = 0; k2 < 8; k2++) {
                const a = k2 * Math.PI / 4;
                D.push([B(0.05, ch, 0.05).translate(x + Math.cos(a) * cr, y0 + ch / 2, z + Math.sin(a) * cr), steel]);
            }
            D.push([new THREE.ConeGeometry(cr * 1.05, 0.6, 8).translate(x, y0 + ch + 0.3, z), rust[1]]);
            D.push([Cy(cr, cr, 0.06, 8).translate(x, y0, z), dark]);
            if (r() < 0.6) {
                D.push([new THREE.SphereGeometry(0.17, 6, 4).translate(x + 0.2, y0 + 0.55, z), 0xd8cfb4]);
                D.push([B(0.32, 0.45, 0.12).rotateZ(0.5).translate(x + 0.05, y0 + 0.3, z), 0xc8bfa4]);
                D.push([B(0.05, 0.6, 0.05).rotateZ(1.2).translate(x - 0.2, y0 + 0.12, z + 0.2), 0xc8bfa4]);
            } else {
                this.put(D, r, pick(['bag', 'tire', 'box']), x, y0 + 0.1, z, 0.8, 0.3);
            }
        }
        // Hooks and junk bundles on chains of their own (fixed).
        for (let i = 0; i < 10; i++) {
            const [x, , z] = onTruss();
            const end = links(x, tY, z, 2 + r() * 6, 1);
            if (i % 2) {
                D.push([new THREE.TorusGeometry(0.28, 0.07, 4, 8, Math.PI * 1.3).rotateZ(Math.PI * 0.85).translate(x, end - 0.28, z), 0x5a5e62]);
            } else {
                this.put(D, r, pick(['tire', 'drum', 'chair', 'crate', 'bag', 'sign']), x, end - 1.1, z, 1.1, 0.4);
            }
        }
        // Pulleys on the trusses with a rope looping down.
        for (let i = 0; i < 6; i++) {
            const [x, , z] = onTruss();
            D.push([Cy(0.45, 0.45, 0.18, 10).rotateX(Math.PI / 2).translate(x, tY - 0.6, z), 0x4a4640]);
            D.push([B(0.12, 0.7, 0.3).translate(x, tY - 0.3, z), dark]);
            const len = 3 + r() * 6;
            D.push(this.rod([x - 0.43, tY - 0.6, z], [x - 0.43, tY - 0.6 - len, z], 0.05, 0x6b5a3a));
            D.push(this.rod([x + 0.43, tY - 0.6, z], [x + 0.43, tY - 0.6 - len * 0.5, z], 0.05, 0x6b5a3a));
            D.push([B(0.3, 0.3, 0.3).translate(x + 0.43, tY - 0.75 - len * 0.5, z), 0x3a3a36]);
        }
        // Tarps sagging between trusses (double-sided, drawn with the rags).
        for (let i = 0; i < 6; i++) {
            const ti = Math.floor(r() * (trusses.length - 1));
            const z0 = trusses[ti];
            const z1 = trusses[ti + 1];
            const x = (r() * 2 - 1) * (RW - 10);
            const w = 4 + r() * 4;
            const g = new THREE.PlaneGeometry(w, z1 - z0, 4, 6).rotateX(-Math.PI / 2);
            const pp = g.attributes.position;
            const sag = 1 + r() * 1.8;
            for (let v = 0; v < pp.count; v++) {
                const u = (pp.getZ(v) + (z1 - z0) / 2) / (z1 - z0);
                const tear = r() < 0.15 ? -r() * 0.8 : 0;
                pp.setY(v, -sag * 4 * u * (1 - u) + tear + Math.sin(pp.getX(v) * 1.3) * 0.15);
            }
            g.translate(x, tY + 0.2, (z0 + z1) / 2);
            rags.push([g, pick([0x3d4a3a, 0x4a3f2e, 0x2f3a44, 0x5a4a30])]);
        }
        // Hanging lamps: a cable, a dented shade, the bulb.
        for (let i = 0; i < 7; i++) {
            const [x, , z] = onTruss();
            const len = 5 + r() * 6;
            D.push(this.rod([x, tY, z], [x, tY - len, z], 0.04, 0x1c1a17));
            D.push([new THREE.ConeGeometry(0.75, 0.55, 8).translate(x, tY - len - 0.2, z), 0x5d6266]);
            D.push([Cy(0.16, 0.16, 0.2, 6).translate(x, tY - len + 0.12, z), dark]);
            lamps.push(new THREE.SphereGeometry(0.24, 8, 6).translate(x, tY - len - 0.58, z));
        }

        // The floor: a dark stain under the heap, puddles, litter.
        const P = CONFIG.hoardKing.pile;
        D.push([new THREE.CircleGeometry(P.radius * 1.35, 24).rotateX(-Math.PI / 2).translate(0, 0.01, P.z), 0x2c261e]);
        for (let i = 0; i < 14; i++) {
            const x = (r() * 2 - 1) * (W - 3);
            const z = (r() * 2 - 1) * (L - 3);
            D.push([new THREE.CircleGeometry(0.8 + r() * 2, 9).rotateX(-Math.PI / 2).scale(1, 1, 0.5 + r() * 0.6).translate(x, 0.015, z), 0x1d1a15]);
        }
        const PL = CONFIG.hoardKing.pillars;
        const inside = (x, z, m) => Math.abs(x) < W - m && Math.abs(z) < L - m && Math.abs(x) + Math.abs(z) < W + L - c - m * 1.5;
        const clearOf = (x, z, d) => {
            if (!inside(x, z, 1)) {
                return false;
            }
            if (Math.hypot(x, z - P.z) < hk.rim(Math.atan2(z - P.z, x)) * 1.15 + d) {
                return false;
            }
            for (const m of hk.mounds) {
                if (Math.hypot(x - m[0], z - m[2]) < 3.4 + d) {
                    return false;
                }
            }
            for (const s of hk.supports) {
                if (Math.hypot(x - s[0], z - s[2]) < 2 + d) {
                    return false;
                }
            }
            return true;
        };
        for (let i = 0; i < Math.round(110 * Q); i++) {
            const x = (r() * 2 - 1) * (W - 1.5);
            const z = (r() * 2 - 1) * (L - 1.5);
            if (clearOf(x, z, 0.5)) {
                this.put(D, r, pick(['bag', 'box', 'plank', 'pipe', 'cone', 'tire', 'wheel', 'panel', 'bag']), x, 0.12, z, 0.45 + r() * 0.45, 0.25);
            }
        }
        // Pillars down both sides: a stump and plinth that stay, a shaft that can be torn off.
        const shaft = this.shaft();
        const R = PL.radius;
        for (const sx of [-1, 1]) {
            for (const z of PL.z) {
                const x = sx * PL.x;
                b.solid(x, 0, z, R * 2, PL.stump, R * 2);
                D.push([B(R * 2.7, 0.6, R * 2.7).translate(x, 0.3, z), 0x3f382f]);
                D.push([B(R * 2.3, 0.3, R * 2.3).rotateY(0.785).translate(x, 0.6, z), 0x4a4338]);
                D.push([Cy(R, R * 1.08, PL.stump, 10).translate(x, PL.stump / 2, z), 0x766c5e]);
                for (let k2 = 0; k2 < 4; k2++) {
                    const a = k2 * 1.6 + r();
                    D.push([B(0.5, 0.3 + r() * 0.3, 0.45).rotateY(a).translate(x + Math.cos(a) * R * 0.55, PL.stump + 0.1, z + Math.sin(a) * R * 0.55), 0x857b6b]);
                }
                for (let k2 = 0; k2 < 3; k2++) {
                    this.put(D, r, pick(['bag', 'box', 'tire', 'drum', 'plank']), x + (r() - 0.5) * 4, 0.1, z + (r() - 0.5) * 4, 0.7 + r() * 0.5, 0.6);
                }
                const col = b.solid(x, PL.stump, z, R * 2, PL.height - PL.stump, R * 2);
                const mesh = new THREE.Mesh(shaft, mat);
                mesh.name = 'pillar';
                mesh.position.set(x, PL.stump, z);
                mesh.rotation.y = hk.pillars.length * 1.7;
                b.group.add(mesh);
                hk.pillars.push({ x, z, mesh, col, torn: false });
            }
        }
        this.hangChains(b, H, mat, D);
        b.group.add(this.chunks(D, mat, 32, 12, this.hidden));
        hk.lampMat = new THREE.MeshBasicMaterial({ color: this.MOODS[0].lamp });
        b.group.add(new THREE.Mesh(mergeGeos(lamps), hk.lampMat));
        const ragMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
        const rm = this.junk(rags, ragMat);
        rm.raycast = () => {};
        b.group.add(rm);
        // Junk heaped against the podium wall and into the cut corners (solid, climbable a little).
        const cc = c / 2 + 0.8;
        const heaps = [[-W, -4, 4.5, 2.2], [W, -4, 4.5, 2.4], [-12, L, 4, 1.8], [12, L, 4.5, 2],
            [-W + cc, L - cc, 5, 2.6], [W - cc, L - cc, 5.5, 2.8], [-W + cc, -L + cc, 4.5, 2.4], [W - cc, -L + cc, 5, 2.5]];
        heaps.forEach(([hx, hz, hr, hh], i) => {
            const hp2 = [r() * 6, r() * 6];
            const f = (x, z) => {
                const d = Math.hypot(x - hx, z - hz) / hr;
                return d >= 1 ? 0 : hh * Math.pow(1 - d * d, 1.2) + 0.25 * Math.sin(x * 1.3 + hp2[0]) * Math.sin(z * 1.1 + hp2[1]) * (1 - d);
            };
            this.heap(b, {
                name: 'wall-heap', cx: hx, cz: hz, R: hr, cell: 1.2, tier: 0.4, fields: [f], seed: hk.seed + 101 * (i + 1),
                junk: [Math.round(hr * hr * 1.4)], scale: [0.7, 1.4], mat, clip: { W, L },
                palette: [0x3b3127, 0x463a2c, 0x2f2a22, 0x4f4433]
            });
        });
        // Keeps the telegraph shader compiled during the loading screen (hidden under the floor).
        const warm = new THREE.Mesh(this.disc(), this.markMat(1));
        warm.position.y = -0.6;
        warm.raycast = () => {};
        b.group.add(warm);
    },

    // A pillar shaft (the part above the stump), base on y = 0: stacked concrete drums slightly off
    // true with chipped edges, a broken capital with rebar, rusted iron bands with rivets, cracks,
    // moss and orange shelf fungus, junk wired on (a road sign, a hubcap, a strapped plank, a drum),
    // and rebar at the break line. Shared by every standing pillar, the club and the rolling one.
    shaft() {
        this.shaftGeos = this.shaftGeos || {};
        if (this.shaftGeos[DETAIL.enemies]) {
            return this.shaftGeos[DETAIL.enemies];
        }
        const low = this.q() < 0.6;
        const PL = CONFIG.hoardKing.pillars;
        const len = PL.height - PL.stump;
        const R = PL.radius;
        const L = [];
        const rnd = (a, b) => a + Math.random() * (b - a);
        const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
        const Cy = (rt, rb, h, n, open, t0, tl) => new THREE.CylinderGeometry(rt, rb, h, this.sg(n), 1, !!open, t0 || 0, tl || Math.PI * 2);
        const drums = 6;
        const dh = (len - 1.0) / drums;
        // Every piece is closed (caps on): the faces are one-sided, so an open end shows straight
        // through the far wall and the pillar looks hollow.
        for (let i = 0; i < drums; i++) {
            const rr = R * rnd(0.94, 1.0);
            L.push([Cy(rr, rr * rnd(1.0, 1.03), dh - 0.08, 10).rotateY(rnd(0, 0.6)).translate(rnd(-0.03, 0.03), dh * (i + 0.5), rnd(-0.03, 0.03)), [0x7d7466, 0x857b6b, 0x736a5c][i % 3]]);
            // The mortar joint fills the gap to the next drum (and sits under the first one).
            L.push([Cy(rr * 0.9, rr * 0.9, 0.2, 10).translate(0, dh * i, 0), 0x3d372f]);
            // A chipped chunk out of the drum's edge.
            const a = rnd(0, 6.28);
            L.push([B(rnd(0.4, 0.7), rnd(0.25, 0.5), 0.2).rotateY(a).translate(Math.sin(a) * rr * 0.97, dh * (i + 1) - 0.25, Math.cos(a) * rr * 0.97), 0x4e473d]);
        }
        // A broken capital: two slabs, the top one cracked off at a slant, rebar poking out.
        L.push([B(R * 2.15, 0.4, R * 2.15).translate(0, len - 0.8, 0), 0x625a4d]);
        L.push([B(R * 2.6, 0.55, R * 2.6).rotateY(0.05).rotateZ(0.06).translate(0.1, len - 0.33, 0), 0x6e6557]);
        L.push([B(R * 1.2, 0.35, R * 1.1).rotateY(0.6).rotateX(0.2).translate(-0.3, len + 0.05, 0.25), 0x5e564a]);
        for (let i = 0; i < 7; i++) {
            const a = rnd(0, 6.28);
            const d = rnd(0.3, R * 0.95);
            L.push([Cy(0.035, 0.035, rnd(0.6, 1.4), 4).rotateZ(rnd(-0.5, 0.5)).rotateX(rnd(-0.5, 0.5)).translate(Math.sin(a) * d, len + 0.2, Math.cos(a) * d), 0x5a3820]);
        }
        // Rusted iron bands with rivets.
        for (const y of [len * 0.2, len * 0.5, len * 0.78]) {
            L.push([Cy(R * 1.06, R * 1.06, 0.32, 10).translate(0, y, 0), y > len * 0.6 ? 0x5a3820 : 0x6b3f24]);
            for (let c = 0; c < (low ? 0 : 4); c++) {
                const a = c * Math.PI / 2 + Math.PI / 4;
                L.push([B(0.1, 0.1, 0.1).translate(Math.sin(a) * R * 1.08, y, Math.cos(a) * R * 1.08), 0x3d2a1c]);
            }
        }
        // Cracks.
        for (let i = 0; i < (low ? 4 : 8); i++) {
            const a = rnd(0, 6.28);
            L.push([B(0.08, rnd(0.6, 2.2), 0.08).rotateZ(rnd(-0.4, 0.4)).translate(Math.sin(a) * R * 0.97, rnd(0.6, len - 1.6), Math.cos(a) * R * 0.97), 0x2a251f]);
        }
        // Moss and shelf fungus.
        for (let i = 0; i < 5; i++) {
            const a = rnd(0, 6.28);
            const y = rnd(0.6, len - 1.8);
            const s = rnd(0.45, 0.8);
            L.push([Cy(s, s * 1.1, 0.14, 7, false, 0, Math.PI).rotateY(a - Math.PI / 2).translate(Math.sin(a) * R * 0.9, y, Math.cos(a) * R * 0.9), i % 2 ? 0xc8742a : 0xb5622a]);
            L.push([B(0.6, rnd(0.5, 1.3), 0.12).rotateY(a).translate(Math.sin(a + 0.5) * R * 0.98, y - 0.6, Math.cos(a + 0.5) * R * 0.98), 0x4e5a2e]);
        }
        // Junk wired on: wire wraps, a road sign, a hubcap, a plank, a small drum.
        const wrap = (y) => L.push([new THREE.TorusGeometry(R * 1.04, 0.035, 3, 10).rotateX(Math.PI / 2).translate(0, y, 0), 0x55524c]);
        const face = (a, y, g, hex) => L.push([g.rotateY(a).translate(Math.sin(a) * R * 1.08, y, Math.cos(a) * R * 1.08), hex]);
        const a0 = rnd(0, 6.28);
        wrap(len * 0.36);
        wrap(len * 0.36 + 0.5);
        face(a0, len * 0.36 + 0.25, B(1.1, 1.1, 0.06).rotateZ(Math.PI / 4), 0xc79a28);
        face(a0, len * 0.36 + 0.25, B(0.7, 0.1, 0.07), 0x1f1c18);
        const a1 = a0 + rnd(1.6, 2.4);
        wrap(len * 0.62);
        face(a1, len * 0.62, Cy(0.42, 0.42, 0.1, 10).rotateX(Math.PI / 2), 0x8e959b);
        face(a1, len * 0.62, Cy(0.18, 0.18, 0.13, 8).rotateX(Math.PI / 2), 0x5a5e62);
        const a2 = a1 + rnd(1.4, 2.2);
        wrap(len * 0.12);
        face(a2, len * 0.15, B(0.28, 2.6, 0.12).rotateZ(rnd(-0.2, 0.2)), 0x7b5a3a);
        face(a2 + 0.25, len * 0.17, B(0.26, 2.0, 0.1).rotateZ(rnd(-0.3, 0.3)), 0x6a4c30);
        const a3 = a2 + rnd(1.2, 2.0);
        wrap(len * 0.88);
        L.push([Cy(0.3, 0.3, 0.8, 8).translate(Math.sin(a3) * (R + 0.3), len * 0.88, Math.cos(a3) * (R + 0.3)), 0x2f5f8a]);
        // The break line (the club's butt end, the stump side): a rough, darker broken face with
        // chunks standing proud of it, then rebar.
        L.push([Cy(R * 0.97, R * 0.82, 0.22, 10).rotateY(0.3).translate(0, -0.1, 0), 0x5a5246]);
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * 6.28 + rnd(0, 0.6);
            const d = rnd(0.15, R * 0.6);
            L.push([B(rnd(0.35, 0.6), rnd(0.15, 0.3), rnd(0.35, 0.6)).rotateY(rnd(0, 3)).rotateX(rnd(-0.3, 0.3)).translate(Math.sin(a) * d, -0.22, Math.cos(a) * d), i % 2 ? 0x4e473d : 0x666052]);
        }
        // Rebar at the break line.
        for (let i = 0; i < 7; i++) {
            const a = (i / 7) * 6.28 + rnd(0, 0.5);
            L.push([Cy(0.045, 0.045, rnd(0.35, 0.9), 4).rotateZ(rnd(-0.35, 0.35)).translate(Math.sin(a) * R * 0.6, -0.15, Math.cos(a) * R * 0.6), 0x5a3820]);
        }
        const geo = this.junk(L, null).geometry;
        geo.computeBoundingSphere();
        this.shaftGeos[DETAIL.enemies] = geo;
        return geo;
    },

    // ---- the chains (phase 2 set piece)

    // Heavy chains from pulleys in the roof (`CONFIG.hoardKing.chains`), each with a hook holding a
    // netted bundle of trash, hung high. Spots come from the room's seed (the same on every client),
    // never over the heap's top or a pillar. Each chain is one mesh in a pivot at the roof: the
    // mesh slides up and down (the slack goes up through the roof), the pivot sways.
    hangChains(b, H, mat, D) {
        const hk = b.hk;
        const CH = CONFIG.hoardKing.chains;
        const P = CONFIG.hoardKing.pile;
        const RC = CONFIG.hoardKing.room;
        const PL = CONFIG.hoardKing.pillars;
        const r = this.prng(hk.seed ^ 0xc4a1);
        const spots = [];
        const ok = (x, z) => {
            if (Math.hypot(x, z - P.z) < P.radius * 0.85) {
                return false;
            }
            for (const sx of [-1, 1]) {
                for (const pz of PL.z) {
                    if (Math.hypot(x - sx * PL.x, z - pz) < PL.radius + 3.2) {
                        return false;
                    }
                }
            }
            for (const s of spots) {
                if (Math.hypot(x - s[0], z - s[1]) < CH.apart) {
                    return false;
                }
            }
            return true;
        };
        for (let t = 0; t < 600 && spots.length < CH.count; t++) {
            const x = (r() * 2 - 1) * (RC.width / 2 - 6);
            const z = (r() * 2 - 1) * (RC.length / 2 - 8);
            if (ok(x, z)) {
                spots.push([x, z]);
            }
        }
        const steel = 0x3a3631;
        const rise = CH.high - CH.low;
        const py = H - 0.7;
        const bh = 2.8;
        const hookL = 1.0;
        const yB = CH.low - py;  // the bundle's bottom, pivot space, lowered
        for (const [x, z] of spots) {
            const L = [];
            const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
            // Chain: from the hook up past the pivot by the rise (that slack is above the roof).
            const yh = yB + bh + hookL;
            const ls = this.q() < 0.6 ? 1.5 : 1;   // longer links (fewer) at Low
            const n = Math.ceil((rise + 0.8 - yh) / (0.44 * ls));
            for (let l = 0; l < n; l++) {
                const y = yh + (l + 0.5) * 0.44 * ls;
                L.push([(l % 2 ? B(0.08, 0.56 * ls, 0.24) : B(0.24, 0.56 * ls, 0.08)).translate(0, y, 0), steel]);
            }
            // The hook and its shackle.
            L.push([B(0.16, 0.5, 0.16).translate(0, yh - 0.2, 0), 0x4a4640]);
            L.push([new THREE.TorusGeometry(0.42, 0.11, 4, 9, Math.PI * 1.4).rotateZ(Math.PI * 0.8).translate(0.05, yh - 0.75, 0), 0x5a5e62]);
            // The bundle: a tarp sack stuffed with junk, netted with rope.
            const yc = yB + bh / 2;
            L.push([new THREE.DodecahedronGeometry(1.2, 0).scale(1.05, 1.1, 1).translate(0, yc, 0), [0x3d4a3a, 0x4a3f2e, 0x2f3a44][Math.floor(r() * 3)]]);
            const kinds = ['tire', 'drum', 'crate', 'bag', 'chair', 'sign', 'panel', 'wheel', 'box', 'fridge'];
            for (let k = 0; k < (this.q() < 1 ? 4 : 7); k++) {
                const a = r() * Math.PI * 2;
                const e = (r() - 0.4) * 1.6;
                const s = 0.7 + r() * 0.4;
                const m = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * 0.85, yc + e * 0.6 - 0.4 * s, Math.sin(a) * 0.85),
                    new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.5, r() * 6.3, (r() - 0.5) * 1.5)), new THREE.Vector3(s, s, s));
                for (const [g, hex] of this.item(r, kinds[Math.floor(r() * kinds.length)])) {
                    L.push([g.applyMatrix4(m), hex]);
                }
            }
            const ico = new THREE.IcosahedronGeometry(1.45, 0).scale(1, 1.05, 1);
            const ip = ico.attributes.position;
            const seen = new Set();
            for (let t = 0; t < ip.count; t += 3) {
                for (let e = 0; e < 3; e++) {
                    const a = new THREE.Vector3().fromBufferAttribute(ip, t + e);
                    const c = new THREE.Vector3().fromBufferAttribute(ip, t + (e + 1) % 3);
                    const key = [a.x.toFixed(2), a.y.toFixed(2), a.z.toFixed(2), c.x.toFixed(2), c.y.toFixed(2), c.z.toFixed(2)];
                    const k1 = key.join();
                    const k2 = key.slice(3).concat(key.slice(0, 3)).join();
                    if (seen.has(k1) || seen.has(k2)) {
                        continue;
                    }
                    seen.add(k1);
                    a.y += yc;
                    c.y += yc;
                    L.push(this.rod(a, c, 0.06, 0x6b5a3a));
                }
            }
            // Ropes from the bundle's top to the hook.
            for (let k = 0; k < 4; k++) {
                const a = k * Math.PI / 2 + 0.4;
                L.push(this.rod([Math.cos(a) * 1.0, yc + 1.0, Math.sin(a) * 1.0], [0.05, yh - 1.0, 0], 0.07, 0x6b5a3a));
            }
            const mesh = this.junk(L, mat);
            mesh.name = 'hk-chain';
            mesh.position.y = rise;
            mesh.geometry.computeBoundingSphere();
            const pivot = new THREE.Group();
            pivot.position.set(x, py, z);
            pivot.add(mesh);
            b.group.add(pivot);
            // The pulley it runs over (static).
            D.push([new THREE.CylinderGeometry(0.6, 0.6, 0.3, 12).rotateX(Math.PI / 2).translate(x, H - 0.75, z), 0x4a4640]);
            D.push([B(0.2, 1.0, 0.5).translate(x - 0.35, H - 0.5, z), 0x2b2722]);
            D.push([B(0.2, 1.0, 0.5).translate(x + 0.35, H - 0.5, z), 0x2b2722]);
            D.push([B(1.2, 0.2, 0.6).translate(x, H - 0.1, z), 0x2b2722]);
            const i = hk.chainList.length;
            hk.chainList.push({
                x, z, pivot, mesh, rise, yB, y: rise, from: rise, to: rise, t: 1, dur: 1, delay: i * 0.13,
                ax: 0, az: 0, vx: 0, vz: 0, ph: r() * 6.3, jit: 0, len: -(yB + bh / 2)
            });
            hk.chainPts.push({ x, y: py + yB + rise, z });
        }
    },

    // Lower (`on`) or raise the chains: every client, from the boss phase. `instant` for a late
    // joiner. Lowering takes `CONFIG.hoardKing.chains.lower` s, raising `raise` s.
    chains(room, on, instant) {
        const hk = room && room.hk;
        if (!hk || !hk.chainList.length || (hk.chainOn === !!on && !instant)) {
            return;
        }
        const CH = CONFIG.hoardKing.chains;
        hk.chainOn = !!on;
        for (const c of hk.chainList) {
            c.from = c.y;
            c.to = on ? 0 : c.rise;
            c.dur = on ? CH.lower : CH.raise;
            c.t = instant ? 1 : -c.delay / c.dur;
            if (instant) {
                c.y = c.to;
                c.mesh.position.y = c.y;
            }
            c.landed = !!instant;
        }
        if (!instant) {
            const c = hk.chainList[0];
            _hkv.set(c.x, CONFIG.hoardKing.room.height - 2, c.z);
            Enemies.shake(0.35);
            if (typeof Sfx !== 'undefined' && Sfx.at) {
                Sfx.at('boom', _hkv);
            }
        }
        this.chainPts(hk);
    },

    // Cosmetic: bundle `i` jolts, sways and sheds dust and a few bits of junk.
    shed(room, i) {
        const hk = room && room.hk;
        const c = hk && hk.chainList[i];
        if (!c) {
            return;
        }
        c.jit = 0.45;
        c.vx += (Math.random() - 0.5) * 0.12;
        c.vz += (Math.random() - 0.5) * 0.12;
        const p = hk.chainPts[i];
        _hkv.set(p.x, p.y + 0.6, p.z);
        Enemies.fx.burst(_hkv, 14, HoardmaneKit.dust, 2.5, 1.0, { up: -0.3, grav: 2, drag: 1.5 });
        if (DETAIL.deathFx !== 'simple') {
            HoardmaneKit.spill(_hkv, 4, 2, HM_BITS);
        }
    },

    // World position of each bundle's bottom (`hk.chainPts`), from the slide and the sway.
    chainPts(hk) {
        for (let i = 0; i < hk.chainList.length; i++) {
            const c = hk.chainList[i];
            const yl = c.yB + c.y;
            const p = hk.chainPts[i];
            p.x = c.pivot.position.x - yl * Math.sin(c.az);
            p.y = c.pivot.position.y + yl * Math.cos(c.az) * Math.cos(c.ax);
            p.z = c.pivot.position.z + yl * Math.cos(c.az) * Math.sin(c.ax);
        }
    },

    updateChains(dt, room) {
        const hk = room.hk;
        const list = hk.chainList;
        if (!list.length) {
            return;
        }
        const CH = CONFIG.hoardKing.chains;
        const now = (hk.chainT = (hk.chainT || 0) + dt);
        let moving = false;
        let boom = false;
        for (const c of list) {
            if (c.t < 1) {
                c.t = Math.min(1, c.t + dt / c.dur);
                const t = Math.max(0, c.t);
                // Lowering speeds up and stops with a jolt; raising eases in and out.
                const e = c.to < c.from ? t * t : t * t * (3 - 2 * t);
                c.y = c.from + (c.to - c.from) * e;
                c.mesh.position.y = c.y;
                if (t > 0) {
                    moving = true;
                    c.vx += Math.sin(now * 7 + c.ph) * dt * 0.05;
                    c.vz += Math.cos(now * 5.3 + c.ph) * dt * 0.05;
                    if (Math.random() < dt * 3) {
                        _hkv.set(c.x + (Math.random() - 0.5), CONFIG.hoardKing.room.height - 0.9, c.z);
                        Enemies.fx.burst(_hkv, 3, HoardmaneKit.dust, 0.6, 1.2, { up: -0.5, grav: 1, drag: 2 });
                    }
                }
                if (c.t >= 1 && !c.landed) {
                    c.landed = true;
                    c.vx += (Math.random() - 0.5) * 0.1 + (c.to < c.from ? 0.05 : 0);
                    c.vz += (Math.random() - 0.5) * 0.1;
                    c.jit = 0.3;
                    if (c.to < c.from) {
                        boom = true;
                        const i = list.indexOf(c);
                        const p = hk.chainPts[i];
                        _hkv.set(p.x, p.y + 1.4, p.z);
                        Enemies.fx.burst(_hkv, 10, HoardmaneKit.dust, 2, 0.9, { up: -0.2, grav: 2, drag: 1.5 });
                        Enemies.shake(0.3, _hkv);
                    }
                }
            }
            // A pendulum from the pivot, plus a slow idle drift.
            const len = Math.max(4, c.len - c.y);
            const K = 9.8 / len;
            const drift = CH.sway * Math.sin(now * 0.37 + c.ph);
            c.vx += (-K * (c.ax - drift * 0.6) - 0.35 * c.vx) * dt;
            c.vz += (-K * (c.az - drift * 0.4) - 0.35 * c.vz) * dt;
            c.ax = Math.max(-0.25, Math.min(0.25, c.ax + c.vx * dt));
            c.az = Math.max(-0.25, Math.min(0.25, c.az + c.vz * dt));
            c.pivot.rotation.x = c.ax;
            c.pivot.rotation.z = c.az;
            if (c.jit > 0) {
                c.jit = Math.max(0, c.jit - dt);
                c.mesh.position.x = Math.sin(now * 61 + c.ph) * 0.12 * c.jit;
                c.mesh.position.z = Math.cos(now * 53 + c.ph) * 0.12 * c.jit;
            }
        }
        if (boom && typeof Sfx !== 'undefined' && Sfx.at && !hk.chainBoomT) {
            Sfx.at('boom', _hkv);
            hk.chainBoomT = 1.5;
        }
        if (hk.chainBoomT) {
            hk.chainBoomT = Math.max(0, hk.chainBoomT - dt);
        }
        if (moving && Math.random() < dt * 0.8) {
            Enemies.shake(0.12);
        }
        this.chainPts(hk);
    },

    // The wrecked car the King hurls (centred on its middle, about 3.2 m long).
    wreck() {
        if (this.wreckGeo) {
            return this.wreckGeo;
        }
        const L = [];
        const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
        const body = [0x2f5f8a, 0x8e3b20, 0x6e7a3a][Math.floor(Math.random() * 3)];
        L.push([B(1.55, 0.75, 3.2), body]);
        L.push([B(1.35, 0.6, 1.6).rotateX(0.12).rotateZ(0.08).translate(0.05, 0.6, -0.2), body]);
        L.push([B(1.38, 0.42, 1.2).rotateX(0.12).rotateZ(0.08).translate(0.05, 0.62, -0.2), 0x26303a]);
        L.push([B(1.6, 0.18, 0.3).translate(0, -0.2, 1.6), 0x8e959b]);
        L.push([B(1.6, 0.18, 0.3).translate(0, -0.2, -1.6), 0x8e959b]);
        for (const [x, z] of [[-0.75, 1.0], [0.75, 1.0], [-0.75, -1.0], [0.75, -1.0]]) {
            L.push([new THREE.TorusGeometry(0.32, 0.13, 4, 9).rotateY(Math.PI / 2).translate(x, -0.4, z), 0x1c1c1c]);
        }
        L.push([B(0.9, 0.5, 0.5).rotateY(0.6).translate(0.3, 0.45, 1.25), 0x6b3f24]);
        this.wreckGeo = this.junk(L, null).geometry;
        this.wreckGeo.computeBoundingSphere();
        return this.wreckGeo;
    },

    // Spore fog over the sealed door: drifting puffs, fades out once the King is dead.
    fog(b, z) {
        const g = new THREE.Group();
        g.name = 'door-fog';
        const tex = this.puff();
        const puffs = [];
        for (let i = 0; i < 18; i++) {
            const m = new THREE.SpriteMaterial({ map: tex, color: i % 3 ? 0xb6c94a : 0xe8e07a, transparent: true, opacity: 0.5, depthWrite: false });
            const s = new THREE.Sprite(m);
            s.raycast = () => {};  // shots pass through the fog (sprites need a camera to raycast)
            const x = (Math.random() - 0.5) * 5;
            const y = 0.4 + Math.random() * 3.4;
            s.position.set(x, y, z + 0.6 + Math.random() * 0.8);
            s.scale.setScalar(1.6 + Math.random() * 1.4);
            g.add(s);
            puffs.push({ s, x, y, ph: Math.random() * 6.3, sp: 0.4 + Math.random() * 0.6 });
        }
        b.group.add(g);
        b.hk.fog = { group: g, puffs, t: 0 };
    },

    // ---- per frame

    update(dt, room) {
        const hk = room.hk;
        if (!hk) {
            return;
        }
        // Sealed while the King lives (and, on a guest, until the host's enemy list arrives).
        const alive = Enemies.list.some(e => e.type === 'hoardking' && !e.dead);
        const waiting = Enemies.puppets && !Enemies.synced;
        if (room.door) {
            room.door.locked = alive || waiting;
        }
        const f = hk.fog;
        if (f) {
            f.t += dt;
            hk.fogK = Math.max(0, Math.min(1, hk.fogK + (room.door && room.door.locked ? dt : -dt * 0.5)));
            f.group.visible = hk.fogK > 0.01;
            for (const p of f.puffs) {
                p.s.position.x = p.x + Math.sin(f.t * p.sp + p.ph) * 0.35;
                p.s.position.y = p.y + Math.sin(f.t * p.sp * 0.7 + p.ph * 2) * 0.25;
                p.s.material.opacity = 0.5 * hk.fogK * (0.75 + 0.25 * Math.sin(f.t * 1.3 + p.ph));
                p.s.material.rotation = f.t * 0.1 * p.sp + p.ph;
            }
        }
        const H = hk.pile;
        if (H.morph) {
            const M = H.morph;
            if (M.spills.length && Math.random() < dt * 24 * (1 - M.t)) {
                const p = M.spills[Math.floor(Math.random() * M.spills.length)];
                _hkv.set(p.x, Math.max(0.3, p.y - 1.5 * M.t), p.z);
                Enemies.fx.burst(_hkv, 8, HoardmaneKit.dust, 3, 1, { up: 0.6, grav: 1, drag: 2 });
                if (DETAIL.deathFx !== 'simple' && Math.random() < 0.6) {
                    HoardmaneKit.spill(_hkv, 2, 3.5, HM_BITS);
                }
            }
            if (Math.random() < dt * 3 * (1 - M.t)) {
                Enemies.shake(0.35);
            }
            this.morphStep(H, dt);
        }
        this.updateMarks(dt, room);
        this.updateMood(dt, room);
        this.updateRoots(dt, room);
        this.updateChains(dt, room);
    },

    // Lamps and fog drift to the phase's colours (`MOODS`).
    mood(room, phase, instant) {
        const hk = room && room.hk;
        if (!hk || hk.mood === phase) {
            return;
        }
        hk.moodFrom = {
            fog: room.fog ? room.fog.color.getHex() : this.MOODS[hk.mood].fog, lamp: hk.lampMat ? hk.lampMat.color.getHex() : this.MOODS[hk.mood].lamp,
            near: room.fog ? room.fog.near : this.MOODS[hk.mood].near, far: room.fog ? room.fog.far : this.MOODS[hk.mood].far
        };
        hk.mood = phase;
        hk.moodK = instant ? 1 : 0;
        hk.moodSet = -1;
    },

    updateMood(dt, room) {
        const hk = room.hk;
        if (hk.moodSet === hk.mood) {
            return;
        }
        hk.moodK = Math.min(1, hk.moodK + dt / 2.5);
        const to = this.MOODS[hk.mood];
        const from = hk.moodFrom || to;
        const c = _hkc.set(from.fog).lerp(_hkc2.set(to.fog), hk.moodK);
        if (room.fog) {
            room.fog.color.copy(c);
            const fn = from.near || to.near;
            const ff = from.far || to.far;
            room.fog.near = fn + (to.near - fn) * hk.moodK;
            room.fog.far = ff + (to.far - ff) * hk.moodK;
        }
        if (scene.fog === room.fog && scene.background && scene.background.isColor) {
            scene.background.copy(c);
        }
        if (hk.lampMat) {
            hk.lampMat.color.copy(_hkc.set(from.lamp).lerp(_hkc2.set(to.lamp), hk.moodK));
        }
        if (hk.moodK >= 1) {
            hk.moodSet = hk.mood;
        }
    },

    // ---- floor telegraphs

    // One shader for every telegraph: mostly a dark scraped decal with a thin dirty-gold edge.
    // Bands (`strip`, `arc`, `ring`: uv.x along, uv.y across) carry chevrons pointing along the blow
    // and scratches, scraped in from the start toward the end as the blow nears. Spots (a unit disc)
    // are an X gouged out from the centre over a shadow that tightens. Cracks spread over the last
    // stretch; it stays dim (`uHot` brightens it only for the last moment). Premultiplied: the dark
    // part darkens the floor, the gold adds on top.
    MARK_VS: [
        'varying vec2 vUv;',
        'varying vec2 vP;',
        'void main() {',
        '    vUv = uv;',
        '    vP = position.xz;',
        '    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
    ].join('\n'),
    MARK_FS: [
        'uniform float uK;',
        'uniform float uHot;',
        'uniform float uFade;',
        'uniform float uLen;',
        'uniform float uWid;',
        'uniform float uR;',
        'uniform float uMode;',
        'uniform float uRing;',
        'uniform float uSeed;',
        'uniform vec3 uCol;',
        'varying vec2 vUv;',
        'varying vec2 vP;',
        'float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'float vn(vec2 p) {',
        '    vec2 i = floor(p);',
        '    vec2 f = fract(p);',
        '    f = f * f * (3.0 - 2.0 * f);',
        '    return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y);',
        '}',
        'float crack(vec2 p) {',
        '    float n = vn(p * 0.9 + uSeed) * 0.65 + vn(p * 2.3 - uSeed) * 0.35;',
        '    return 1.0 - smoothstep(0.0, 0.035, abs(n - 0.5));',
        '}',
        'void main() {',
        '    float glow = 0.0;',
        '    float shade = 0.0;',
        '    float crk = smoothstep(0.62, 1.0, uK);',
        '    if (uMode < 0.5) {',
        '        float along = vUv.x * uLen;',
        '        float across = (vUv.y - 0.5) * uWid;',
        '        float hw = 0.5 * uWid;',
        '        float rv = uK * 1.3;',
        '        float drawn = 1.0 - smoothstep(rv - 0.04, rv, vUv.x);',
        '        float de = hw - abs(across);',
        '        float edge = 1.0 - smoothstep(0.03, 0.09, de);',
        '        float cap = uRing > 0.5 ? 0.0 : 1.0 - smoothstep(0.03, 0.09, min(along, uLen - along));',
        '        float ch = fract((along - abs(across) * 0.8) / 1.8 + uSeed);',
        '        float chev = smoothstep(0.0, 0.06, ch) * (1.0 - smoothstep(0.3, 0.36, ch)) * step(0.2, de);',
        '        float lane = across * 5.0 + (vn(vec2(along * 0.35, uSeed)) - 0.5) * 1.5;',
        '        float scr = (1.0 - smoothstep(0.0, 0.1, abs(fract(lane) - 0.5))) * step(0.55, h2(vec2(floor(lane), uSeed)));',
        '        float cr = crack(vP) * step(abs(across), hw * crk * 1.1);',
        '        glow = (max(edge, cap) * 0.85 + chev * 0.3 + scr * 0.16 * (1.0 - chev) + cr * 0.75) * drawn;',
        '        shade = (0.3 + 0.12 * vn(vP * 1.7)) * drawn;',
        '    } else {',
        '        vec2 p = vP;',
        '        float rr = length(p);',
        '        float m = 1.0 / max(uR, 0.3);',
        '        float sr = mix(1.0, 0.3, uK);',
        '        shade = (1.0 - smoothstep(sr - 0.22, sr, rr)) * (0.12 + 0.45 * uK) + 0.12 * (1.0 - smoothstep(0.92, 1.0, rr));',
        '        float rv = min(1.05, uK * 1.8);',
        '        float drawn = 1.0 - smoothstep(rv - 0.05, rv, rr);',
        '        float w = clamp(0.3 * m, 0.06, 0.16) * (0.75 + 0.5 * vn(vec2(rr * 9.0, uSeed)));',
        '        float d1 = abs(p.x - p.y) * 0.7071;',
        '        float d2 = abs(p.x + p.y) * 0.7071;',
        '        float xa = max(1.0 - smoothstep(w * 0.5, w, d1), 1.0 - smoothstep(w * 0.5, w, d2)) * (1.0 - smoothstep(0.82, 0.9, rr));',
        '        float gr = 0.65 + 0.35 * vn(p * uR * 4.0 + uSeed);',
        '        float rw = 0.07 * m;',
        '        float ang = atan(p.y, p.x);',
        '        float ring = (1.0 - smoothstep(rw * 0.5, rw, abs(rr - 0.96))) * step(0.3, fract(ang * 2.546 + uSeed));',
        '        float cr = crack(p * uR) * (1.0 - smoothstep(crk * 0.85, crk, rr));',
        '        glow = xa * drawn * gr * 0.9 + ring * 0.55 + cr * 0.7;',
        '    }',
        '    float bright = (0.26 + 0.74 * uHot) * uFade;',
        '    vec3 col = uCol * glow * bright * (1.0 + 0.7 * uHot);',
        '    float a = clamp(shade * uFade + glow * bright, 0.0, 1.0);',
        '    gl_FragColor = vec4(col, a);',
        '}'
    ].join('\n'),

    markMat(mode) {
        return new THREE.ShaderMaterial({
            uniforms: {
                uK: { value: 0 }, uHot: { value: 0 }, uFade: { value: 0 }, uLen: { value: 1 }, uWid: { value: 1 },
                uR: { value: 1 }, uMode: { value: mode }, uRing: { value: 0 }, uSeed: { value: Math.random() * 10 },
                uCol: { value: new THREE.Color(this.MARK_COLOR) }
            },
            vertexShader: this.MARK_VS,
            fragmentShader: this.MARK_FS,
            transparent: true,
            depthWrite: false,
            premultipliedAlpha: true,
            side: THREE.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2
        });
    },

    // A unit disc flat on the floor (shared; position.xz runs -1..1).
    disc() {
        if (!this.discGeo) {
            this.discGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
        }
        return this.discGeo;
    },

    // A band: `strip` (z from r0 to r1, w wide) or `arc` / `ring` (bearings a0..a1, + toward +x).
    bandGeo(o) {
        const pos = [];
        const uv = [];
        const idx = [];
        if (o.kind === 'strip') {
            pos.push(-o.w / 2, 0, o.r0, o.w / 2, 0, o.r0, o.w / 2, 0, o.r1, -o.w / 2, 0, o.r1);
            uv.push(0, 0, 0, 1, 1, 1, 1, 0);
            idx.push(0, 1, 2, 0, 2, 3);
        } else {
            const ring = o.kind === 'ring';
            const a0 = ring ? 0 : o.a0;
            const a1 = ring ? Math.PI * 2 : o.a1;
            const seg = Math.max(8, Math.ceil(Math.abs(a1 - a0) / (Math.PI * 2) * 56));
            for (let s = 0; s <= seg; s++) {
                const a = a0 + (a1 - a0) * s / seg;
                pos.push(Math.sin(a) * o.r0, 0, Math.cos(a) * o.r0, Math.sin(a) * o.r1, 0, Math.cos(a) * o.r1);
                uv.push(s / seg, 0, s / seg, 1);
                if (s < seg) {
                    const k = s * 2;
                    idx.push(k, k + 1, k + 3, k, k + 3, k + 2);
                }
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        return g;
    },

    // Telegraphs on the floor for the King's big blows, drawn on every client from the action:
    // `strip` (a lane from `r0` to `r1` m ahead, `w` wide), `arc` (bearings `a0`..`a1` either side of
    // ahead, between `r0` and `r1`; + is toward local +x), `ring` and `spot` (a landing point, radius
    // `r1`). With `follow` (an enemy) the mark moves with it, and with `turn` also turns with its
    // `yaw` (+ `spinYaw`). It scrapes itself in over `dur` s, cracks near the end, kicks up grit just
    // before the blow and brightens only for the last 0.35 s. `color` is ignored (always dirty gold).
    // Returns the mark (`gone = true` ends it).
    mark(room, o) {
        const hk = room && room.hk;
        if (!hk) {
            return null;
        }
        const spot = o.kind === 'spot';
        const mat = this.markMat(spot ? 1 : 0);
        const g = spot ? this.disc() : this.bandGeo(o);
        const u = mat.uniforms;
        if (spot) {
            u.uR.value = o.r1 || 1;
        } else if (o.kind === 'strip') {
            u.uLen.value = Math.abs(o.r1 - o.r0);
            u.uWid.value = o.w;
        } else {
            const ring = o.kind === 'ring';
            u.uLen.value = (ring ? Math.PI * 2 : Math.abs(o.a1 - o.a0)) * (o.r0 + o.r1) / 2;
            u.uWid.value = Math.abs(o.r1 - o.r0);
            u.uRing.value = ring ? 1 : 0;
        }
        const m = new THREE.Mesh(g, mat);
        m.raycast = () => {};
        m.renderOrder = 3;
        m.position.set(o.x, (o.y || 0) + 0.04, o.z);
        m.rotation.y = o.yaw || 0;
        if (spot) {
            m.scale.set(o.r1 || 1, 1, o.r1 || 1);
        }
        room.group.add(m);
        const M = { m, mat, t: 0, dur: Math.max(0.05, o.dur || 1), follow: o.follow || null, turn: !!o.turn, gone: false, o, shared: spot, grit: false };
        hk.marks.push(M);
        return M;
    },

    // A random point on a mark's edge, local space.
    markEdge(o, out) {
        const s = Math.random() < 0.5 ? 0 : 1;
        if (o.kind === 'spot') {
            const a = Math.random() * Math.PI * 2;
            return out.set(Math.sin(a), 0.05, Math.cos(a));
        }
        if (o.kind === 'strip') {
            return out.set((s - 0.5) * o.w, 0.05, o.r0 + Math.random() * (o.r1 - o.r0));
        }
        const a = o.kind === 'ring' ? Math.random() * Math.PI * 2 : o.a0 + Math.random() * (o.a1 - o.a0);
        const rr = s ? o.r1 : o.r0;
        return out.set(Math.sin(a) * rr, 0.05, Math.cos(a) * rr);
    },

    // Grit kicked up along an edge just before the blow.
    grit(m, o, n) {
        if (!Enemies.fx) {
            return;
        }
        m.updateMatrixWorld();
        for (let k = 0; k < n; k++) {
            m.localToWorld(this.markEdge(o, _hkv));
            Enemies.fx.burst(_hkv, 2, HoardmaneKit.dust, 1.3, 0.6, { up: 0.9, grav: 2, drag: 2.5 });
        }
    },

    updateMarks(dt, room) {
        const list = room.hk.marks;
        for (let i = list.length - 1; i >= 0; i--) {
            const M = list[i];
            M.t += dt;
            if (M.t >= M.dur + 0.25 || M.gone || (M.follow && M.follow.dead)) {
                room.group.remove(M.m);
                if (!M.shared) {
                    M.m.geometry.dispose();
                }
                M.mat.dispose();
                list.splice(i, 1);
                continue;
            }
            if (M.follow) {
                M.m.position.x = M.follow.pos.x;
                M.m.position.z = M.follow.pos.z;
                if (M.turn) {
                    M.m.rotation.y = M.follow.yaw + (M.follow.spinYaw || 0);
                }
            }
            const u = M.mat.uniforms;
            const left = M.dur - M.t;
            u.uK.value = Math.min(1, M.t / M.dur);
            u.uHot.value = left > 0 ? clamp01(1 - left / 0.35) : 1;
            u.uFade.value = Math.min(1, M.t / 0.15) * (left < 0 ? Math.max(0, 1 + left / 0.25) : 1);
            if (!M.grit && left < 0.28) {
                M.grit = true;
                this.grit(M.m, M.o, M.o.kind === 'spot' ? 6 : 10);
            }
        }
    },

    // A landing spot for networked hazards (`Hazards` look type 'mesh'): the same look as the `spot`
    // kind, from one shared material and the shared disc, flat at local y = 0.03. Animate it with
    // `spotDraw(obj, k)`. Nothing to dispose.
    spotMesh(radius) {
        if (!this.spotMat) {
            this.spotMat = this.markMat(1);
        }
        const g = new THREE.Group();
        const m = new THREE.Mesh(this.disc(), this.spotMat);
        m.position.y = 0.03;
        m.scale.set(radius, 1, radius);
        m.renderOrder = 3;
        m.raycast = () => {};
        m.userData = { k: 0, r: radius, seed: Math.random() * 10, grit: false };
        // One material for every spot: each sets its own uniforms just before it draws.
        m.onBeforeRender = function (renderer, scene, camera, geo, mat) {
            const u = mat.uniforms;
            const d = this.userData;
            u.uK.value = d.k;
            u.uHot.value = clamp01((d.k - 0.8) / 0.2);
            u.uFade.value = Math.min(1, 0.3 + d.k * 6);
            u.uR.value = d.r;
            u.uSeed.value = d.seed;
            mat.uniformsNeedUpdate = true;
        };
        g.add(m);
        return g;
    },

    // Progress `k` (0 just placed .. 1 impact) of a `spotMesh`.
    spotDraw(obj, k) {
        const m = obj.children[0];
        if (!m) {
            return;
        }
        m.userData.k = clamp01(k);
        if (!m.userData.grit && k > 0.9) {
            m.userData.grit = true;
            this.grit(m, { kind: 'spot' }, 5);
        }
    },

    // The Falling's drop warning: a big red X in a ring on the floor (`hk-fall` hazard). It flashes
    // faster and faster (`CONFIG.hoardKing.rain.flash`) and is solid red for the last moment.
    // One shared material; each X sets its own uniforms just before it draws.
    X_FS: `
        varying vec2 vP;
        uniform float uOn;
        uniform float uK;
        uniform float uFade;
        void main() {
            float r = length(vP);
            if (r > 1.0) discard;
            float d = min(abs(vP.x - vP.y), abs(vP.x + vP.y)) * 0.7071;
            float w = 0.12 + 0.04 * uK;
            float inX = 1.0 - smoothstep(0.72, 0.78, r);
            float bar = (1.0 - smoothstep(w, w + 0.025, d)) * inX;
            float edge = (1.0 - smoothstep(w + 0.05, w + 0.08, d)) * (1.0 - smoothstep(0.78, 0.84, r));
            float ring = smoothstep(0.85, 0.88, r) * (1.0 - smoothstep(0.95, 0.98, r));
            vec3 hot = mix(vec3(0.5, 0.03, 0.02), vec3(1.0, 0.13, 0.06), uOn);
            vec3 col = mix(vec3(0.06, 0.0, 0.0), hot, max(bar, ring));
            float a = max(max(bar, ring * (0.55 + 0.45 * uOn)), edge * 0.8);
            a = max(a, (0.12 + 0.18 * uOn) * (1.0 - r));
            gl_FragColor = vec4(col * a * uFade, a * uFade);
        }`,

    xMesh() {
        if (!this.xMat) {
            this.xMat = new THREE.ShaderMaterial({
                uniforms: { uOn: { value: 0 }, uK: { value: 0 }, uFade: { value: 0 } },
                vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
                fragmentShader: this.X_FS,
                transparent: true,
                depthWrite: false,
                premultipliedAlpha: true,
                side: THREE.DoubleSide,
                polygonOffset: true,
                polygonOffsetFactor: -4,
                polygonOffsetUnits: -4
            });
        }
        const g = new THREE.Group();
        const m = new THREE.Mesh(this.disc(), this.xMat);
        m.position.y = 0.06;
        m.renderOrder = 4;
        m.raycast = () => {};
        m.userData = { on: 0, k: 0, fade: 0, ph: 0 };
        m.onBeforeRender = function (renderer, scene, camera, geo, mat) {
            const u = mat.uniforms;
            u.uOn.value = this.userData.on;
            u.uK.value = this.userData.k;
            u.uFade.value = this.userData.fade;
            mat.uniformsNeedUpdate = true;
        };
        g.add(m);
        return g;
    },

    // `left`: seconds until impact; `warn`: the whole warning. Called every frame with `dt`.
    xDraw(obj, left, warn, dt) {
        const m = obj.children[0];
        if (!m) {
            return;
        }
        const F = CONFIG.hoardKing.rain.flash;
        const d = m.userData;
        const k = clamp01(1 - left / Math.max(0.01, warn));
        d.k = k;
        d.ph += dt * (F[0] + (F[1] - F[0]) * k * k);
        d.on = left < 0.2 ? 1 : (d.ph % 1 < 0.5 ? 1 : 0);
        d.fade = Math.min(1, (warn - left) / 0.12) * (left < -0.05 ? 0 : 1);
    },

    // Dust and junk bursting off the pile somewhere at height `y`.
    spillAt(y, n) {
        const P = CONFIG.hoardKing.pile;
        const r = P.radius * (0.25 + Math.random() * 0.7);
        const a = Math.random() * Math.PI * 2;
        _hkv.set(Math.cos(a) * r, y, P.z + Math.sin(a) * r);
        Enemies.fx.burst(_hkv, 6 * n, HoardmaneKit.dust, 3, 0.9, { up: 0.6, grav: 1, drag: 2 });
        if (DETAIL.deathFx !== 'simple') {
            HoardmaneKit.spill(_hkv, 2 * n, 3, HM_BITS);
        }
    },

    // Phase 2: glowing roots burst out of the floor from the pile to each mound's healing pod.
    // Healing pulses run along every live root from the pod toward the King (it is feeding him).
    // When `hk.podDead[i]` turns true (set on every client by the King's code) that root withers:
    // it darkens, its pulses stop and it sinks into the floor over about a second. Built once, the
    // same on every client.
    roots(room) {
        const hk = room && room.hk;
        if (!hk || hk.roots) {
            return;
        }
        const P = CONFIG.hoardKing.pile;
        const list = [];
        const beadMat = new THREE.MeshBasicMaterial({ color: 0xd8ff8a });
        const beadGeo = new THREE.SphereGeometry(0.4, 8, 6);
        for (let i = 0; i < hk.mounds.length; i++) {
            const m = hk.mounds[i];
            const th = Math.atan2(m[2] - P.z, m[0]);
            const d0 = hk.rim(th) * 0.95;
            const sx = Math.cos(th) * d0;
            const sz = P.z + Math.sin(th) * d0;
            const pts = [];
            const n = 16;
            for (let k = 0; k <= n; k++) {
                const t = k / n;
                const x = sx + (m[0] - sx) * t;
                const z = sz + (m[2] - sz) * t;
                const w = Math.sin(t * Math.PI * 3 + i) * 1.4 * Math.sin(t * Math.PI);
                const dx = m[2] - sz;
                const dz = -(m[0] - sx);
                const dl = Math.hypot(dx, dz) || 1;
                pts.push(new THREE.Vector3(x + dx / dl * w, 0.05, z + dz / dl * w));
            }
            const pos = [];
            for (let k = 0; k < n; k++) {
                const a = pts[k];
                const b = pts[k + 1];
                const dx = b.x - a.x;
                const dz = b.z - a.z;
                const dl = Math.hypot(dx, dz) || 1;
                const w0 = 0.42 * (1 - 0.5 * k / n);
                const w1 = 0.42 * (1 - 0.5 * (k + 1) / n);
                const ox0 = -dz / dl * w0;
                const oz0 = dx / dl * w0;
                const ox1 = -dz / dl * w1;
                const oz1 = dx / dl * w1;
                pos.push(a.x + ox0, a.y, a.z + oz0, b.x + ox1, b.y, b.z + oz1, a.x - ox0, a.y, a.z - oz0);
                pos.push(a.x - ox0, a.y, a.z - oz0, b.x + ox1, b.y, b.z + oz1, b.x - ox1, b.y, b.z - oz1);
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            const mat = new THREE.MeshBasicMaterial({ color: 0x3f9a3a, side: THREE.DoubleSide });
            const mesh = new THREE.Mesh(g, mat);
            mesh.raycast = () => {};
            room.group.add(mesh);
            // Pulses: a few glowing beads travelling from the pod to the pile.
            const beads = [];
            for (let k = 0; k < 3; k++) {
                const b = new THREE.Mesh(beadGeo, beadMat);
                b.raycast = () => {};
                b.visible = false;
                room.group.add(b);
                beads.push(b);
            }
            list.push({ pts, mesh, mat, grow: 0, beads, wither: 0, glow: 0.55 });
        }
        hk.roots = { list, t: 0 };
        for (const m of hk.mounds) {
            _hkv.set(m[0], 0.5, m[2]);
            Enemies.fx.burst(_hkv, 16, HKPile.green || (HKPile.green = new THREE.Color(0x9dff6a)), 3, 0.8, { up: 0.5, grav: 2 });
        }
    },

    updateRoots(dt, room) {
        const R = room.hk.roots;
        if (!R) {
            return;
        }
        R.t += dt;
        const dead = room.hk.podDead || [];
        const king = Enemies.list.some(e => e.type === 'hoardking' && !e.dead);
        for (let i = 0; i < R.list.length; i++) {
            const r = R.list[i];
            const live = king && !dead[i];
            // They grow out along the floor, glow while their pod lives and wither after.
            r.grow = Math.min(1, r.grow + dt * 0.8);
            if (!live && r.wither === 0) {
                r.wither = 1e-4;
                const m = room.hk.mounds[i];
                _hkv.set(m[0], 0.6, m[2]);
                Enemies.fx.burst(_hkv, 12, HoardmaneKit.dust, 2, 0.9, { up: 0.5, grav: 1.5, drag: 2 });
            }
            if (r.wither > 0) {
                r.wither = Math.min(1, r.wither + dt);
                r.glow = Math.max(0.08, r.glow - dt * 0.9);
                r.mesh.position.y = -0.08 * r.wither;
                r.mesh.visible = r.wither < 1;
            } else {
                r.glow = 0.55 + 0.15 * Math.sin(R.t * 2.2 + i);
            }
            if (r.mesh.visible) {
                r.mesh.geometry.setDrawRange(0, Math.ceil(r.grow * (r.pts.length - 1)) * 6);
                const g = r.glow;
                r.mat.color.setRGB(0.25 * g + 0.1 * r.wither * 0.3, g, 0.22 * g);
            }
            for (let k = 0; k < r.beads.length; k++) {
                const b = r.beads[k];
                b.visible = live && r.grow >= 1;
                if (!b.visible) {
                    continue;
                }
                // From the pod (the far end) back toward the pile.
                const t = (1 - ((R.t * 0.4 + k / r.beads.length + i * 0.17) % 1)) * (r.pts.length - 1);
                const j = Math.floor(t);
                const f = t - j;
                const a = r.pts[j];
                const c = r.pts[Math.min(j + 1, r.pts.length - 1)];
                b.position.set(a.x + (c.x - a.x) * f, 0.3, a.z + (c.z - a.z) * f);
                b.scale.setScalar(0.7 + 0.35 * Math.sin(R.t * 8 + k + i));
            }
        }
    },

    // Stage 1: the heap slumps to about half its height. Stage 2: it caves in to rubble. `instant`
    // for a late joiner.
    collapse(room, stage, instant) {
        const hk = room && room.hk;
        if (!hk || stage <= hk.stage) {
            return;
        }
        hk.stage = stage;
        this.heapStage(hk.pile, stage, instant);
        if (!instant) {
            for (let k = 0; k < 10; k++) {
                this.spillAt(1 + Math.random() * CONFIG.hoardKing.pile.height[stage - 1], 2);
            }
            Enemies.shake(1.6);
        }
        Enemies.rebuildNav();
    },

    // A pillar torn off its stump (the King's club from then on).
    tear(room, i, instant) {
        const hk = room && room.hk;
        const p = hk && hk.pillars[i];
        if (!p || p.torn) {
            return;
        }
        p.torn = true;
        p.mesh.visible = false;
        p.col.off = true;
        if (!instant) {
            const PL = CONFIG.hoardKing.pillars;
            for (const y of [PL.stump, PL.stump + 0.6, PL.height * 0.5]) {
                _hkv.set(p.x, y, p.z);
                Enemies.fx.burst(_hkv, 24, HoardmaneKit.dust, 4, 1.1, { up: 0.5, grav: 2, drag: 2 });
            }
            _hkv.set(p.x, PL.stump + 0.3, p.z);
            HoardmaneKit.spill(_hkv, DETAIL.deathFx === 'simple' ? 4 : 14, 5, HM_BITS);
            Enemies.shake(1.5, _hkv);
            Sfx.at('boomHeavy', _hkv);
        }
        Enemies.rebuildNav();
    }
};
const _hkv = new THREE.Vector3();
const _hkv2 = new THREE.Vector3();
const _hkc = new THREE.Color();
const _hkc2 = new THREE.Color();
const _mdm = new THREE.Matrix4();
const _mdq = new THREE.Quaternion();
const _mdup = new THREE.Vector3(0, 1, 0);

Events.register('hoardKing', {
    name: 'The Midden',
    devName: 'Hoard King boss',
    color: 0x6b5a3a,
    build(b, node) {
        const { W, L, H } = HKPile.shell(b, { floor: 0x3a3226, ceiling: 0x221e18, doorColor: 0x3b2c1c });
        const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
        HKPile.build(b, mat);
        HKPile.hall(b, W, L, H, mat);
        // A little cover near the spawn and behind the heap: crate stacks and scrap walls.
        const pal = RoomKit.palette(0x6b5a3a);
        for (const [x, z] of [[-11, 26], [11, 26], [-15, 12], [15, 12], [-15, -26], [15, -26]]) {
            if (Rng.w() < 0.5) {
                RoomKit.cover(b, x + RoomKit.rand(-1.5, 1.5), z, RoomKit.rand(3, 5), Rng.w() < 0.5, pal.cover, RoomKit.rand(1.1, 1.6));
            } else {
                RoomKit.crates(b, x + RoomKit.rand(-1.5, 1.5), z, 2, 2, pal.crate);
            }
        }
        HKPile.fog(b, -L);
        b.background = HKPile.MOODS[0].fog;
        b.fog = new THREE.Fog(HKPile.MOODS[0].fog, HKPile.MOODS[0].near, HKPile.MOODS[0].far);
        // Loading compiles these behind the loading screen and keeps them (see `Loading.warmEffects`):
        // the floor marks (one material each, freed as each fades), the landing spot and the red X.
        b.warm = g => {
            g.add(new THREE.Mesh(HKPile.disc(), HKPile.markMat(0)));
            g.add(HKPile.spotMesh(1));
            g.add(HKPile.xMesh());
        };
        const hk = b.hk;
        b.enemies = [
            { type: 'hk-support', at: hk.supports },
            { type: 'hk-mound', at: hk.mounds },
            { type: 'hoardking', at: [[hk.throne.x, hk.throne.y + 0.05, hk.throne.z]] }
        ];
    },
    update(dt, room) {
        HKPile.update(dt, room);
    }
});
