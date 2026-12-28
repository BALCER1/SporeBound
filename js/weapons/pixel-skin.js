// The pixel look of the weapons. A weapon is built from simple faceted shapes, and every face gets its own patch of
// square pixels, all the same size on the whole weapon (`texel` metres). A pixel's colour is always one of the five
// steps of its material's ramp, so a weapon only ever has a handful of colours:
//   the step a face starts at   (`base`, one lighter facing the light, one darker facing down)
//   + the material's pattern    (`PixelSkin.patterns`: grain, scratches, wraps, warts, pits)
//   + its edges                 (upper edge lighter, lower edge darker)
//   + shade where parts meet    (worked out from the shapes, dithered)
//   or whatever `draw` returns  (signature details)
// On Medium and Low the same calls make simpler shapes (`PixelSkin.LEVELS`): bends too small to notice are left out, bars
// have fewer sides and thin eight-sided parts become square. The parts, their places and the pixels stay the same.
// One picture and one material per weapon. It is made once per weapon and detail level (`WeaponModels`).
//
//     const px = new PixelSkin(b, { texel: 0.005, mats: { steel: { ramp: [...], pat: 'steel' } } });
//     px.prism([[0, 0, 0, 0.02, 0.02], [0, 0, -0.3, 0.02, 0.02]], 'steel', model, { cut: 0.58, ends: true });
//     px.finish(model);        last, with everything in its resting place
class PixelSkin {
    // `mats`: name -> { ramp: five colours dark to light, pat: a pattern's name, base: the step a side face starts at }.
    constructor(b, o) {
        this.b = b;
        this.texel = o.texel || 0.005;
        this.mats = o.mats;
        this.level = PixelSkin.LEVELS[b.lod] || PixelSkin.LEVELS.high;
        this.faces = [];
        this.picture = new THREE.CanvasTexture(document.createElement('canvas'));
        this.picture.magFilter = THREE.NearestFilter;
        // No anisotropy: graphics cards blur the pixels with it.
        b.painted = true;
        PixelSkin.pictures.push(this.picture);
    }

    // The weapon's material. With `glow` a second one that can light up (`emissiveIntensity`).
    skin(key = 'skin', glow = null) {
        const o = { map: this.picture, vertexColors: true, roughness: 0.95 };
        if (glow !== null) {
            Object.assign(o, { emissive: glow, emissiveMap: this.picture, emissiveIntensity: 0.2 });
        }
        const m = this.b.mat(key, o);
        m.userData.skin = true;
        return m;
    }

    // The rows of a shape without those that hardly bend it: further than `level.bend` pixels off the line between
    // the rows left over. Every number in a row counts, sizes too.
    thin(rows) {
        const far = this.level.bend * this.texel;
        if (!far || rows.length < 3) {
            return rows;
        }
        const keep = new Set([0, rows.length - 1]);
        const split = (a, b) => {
            let [worst, at] = [far, -1];
            const d = rows[b].map((v, k) => v - rows[a][k]);
            const l = d.reduce((sum, v) => sum + v * v, 0) || 1;
            for (let i = a + 1; i < b; i++) {
                const e = rows[i].map((v, k) => v - rows[a][k]);
                const t = Math.max(0, Math.min(1, e.reduce((sum, v, k) => sum + v * d[k], 0) / l));
                const off = Math.hypot(...e.map((v, k) => v - d[k] * t));
                if (off > worst) {
                    [worst, at] = [off, i];
                }
            }
            if (at > 0) {
                keep.add(at);
                split(a, at);
                split(at, b);
            }
        };
        split(0, rows.length - 1);
        return rows.filter((r, i) => keep.has(i));
    }

    // ---- shapes. Shared options: `mat` (a material to use instead of the weapon's own), `base` (steps lighter or
    // darker), `draw(c)` (see `shade`), `ghost`: moves in play, so it throws no shade on what is round it, `bare`:
    // takes no shade itself (it rests inside something else).

    // A bar through cross-sections [x, y, z, half width, half height], widths along x. `cut`: how much of each
    // corner is cut off (0 a box, 0.58 an even octagon). `ends`: true, or [start, end], closes it. `axis`: its
    // direction, needed when sections sit in one place or turn back (a flared mouth and its inside). `diamond`: a
    // two-edged blade instead, sharp at both ends of its width (`c.edge`: rows from the sharp side).
    // `round`: the same on every level, for parts that have to fit each other (a lid and its bowl) or turn.
    // `draw` gets `c.side`: 0 right, 1 top, 2 left, 3 bottom, or with cut corners 0 right, 2 top, 4 left, 6 bottom.
    prism(secs, mat, parent, o = {}) {
        const mesh = this.mesh(parent, o);
        secs = o.round ? secs : this.thin(secs);
        // An eight-sided part too thin to look round is square, a little smaller so that it looks as thick.
        const square = o.cut && !o.round && Math.max(...secs.map(q => Math.max(q[3], q[4]))) < this.level.round * this.texel;
        const at = secs.map(s => new THREE.Vector3(s[0], s[1], s[2]));
        const rings = secs.map((q, i) => {
            const t = o.axis ? new THREE.Vector3(...o.axis) : at[Math.min(i + 1, at.length - 1)].clone().sub(at[Math.max(i - 1, 0)]);
            t.normalize();
            const s = new THREE.Vector3(1, 0, 0).addScaledVector(t, -t.x).normalize();
            const up = new THREE.Vector3().crossVectors(s, t);
            const [w, h] = [q[3], q[4]].map(v => (square ? v * (1 - 0.14 * o.cut) : v));
            const c = square ? 0 : Math.min(w, h) * (o.cut || 0);
            const pts = o.diamond ? [[w, 0], [0, h], [-w, 0], [0, -h]] : c > 0 ?
                [[w, c - h], [w, h - c], [w - c, h], [c - w, h], [-w, h - c], [-w, c - h], [c - w, -h], [w - c, -h]] :
                [[w, -h], [w, h], [-w, h], [-w, -h]];
            return { t, s, up, at: at[i], w, h, pts: pts.map(p => at[i].clone().addScaledVector(s, p[0]).addScaledVector(up, p[1])) };
        });
        const n = rings[0].pts.length;
        for (let j = 0; j < n; j++) {
            this.strip(mesh, rings.map(r => r.pts[j]), rings.map(r => r.pts[(j + 1) % n]), mat, Object.assign({ side: square ? j * 2 : j }, o));
        }
        const ends = o.ends === true ? [true, true] : o.ends || [];
        if (ends[0]) {
            this.lid(mesh, rings[0], -1, o.endMat || mat, o);
        }
        if (ends[1]) {
            this.lid(mesh, rings[rings.length - 1], 1, o.endMat || mat, o);
        }
        this.build(mesh);
        return mesh;
    }

    // A thin bar along any bent line of `points`, from `r0` to `r1` thick, with `sides` (5) flat sides.
    bar(points, r0, r1, mat, parent, o = {}) {
        const mesh = this.mesh(parent, o);
        const rows = this.thin(points.map((p, i) => [...p, r0 + (r1 - r0) * i / (points.length - 1)]));
        const at = rows.map(p => new THREE.Vector3(p[0], p[1], p[2]));
        const n = Math.min(o.sides || 5, this.level.sides);
        let s = null;
        const rings = at.map((p, i) => {
            const t = at[Math.min(i + 1, at.length - 1)].clone().sub(at[Math.max(i - 1, 0)]).normalize();
            s = s ? s.clone() : Math.abs(t.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
            s.addScaledVector(t, -s.dot(t)).normalize();
            const up = new THREE.Vector3().crossVectors(s, t);
            const r = rows[i][3];
            const pts = [];
            for (let j = 0; j < n; j++) {
                const a = (j + 0.5) / n * Math.PI * 2;
                pts.push(p.clone().addScaledVector(s, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r));
            }
            return { t, s, up, at: p, w: r, h: r, pts };
        });
        for (let j = 0; j < n; j++) {
            this.strip(mesh, rings.map(r => r.pts[j]), rings.map(r => r.pts[(j + 1) % n]), mat, Object.assign({ side: j }, o));
        }
        const ends = o.ends === true ? [true, true] : o.ends || [];
        ends[0] && this.lid(mesh, rings[0], -1, mat, o);
        ends[1] && this.lid(mesh, rings[rings.length - 1], 1, mat, o);
        this.build(mesh);
        return mesh;
    }

    // A bent plate `thick` metres thick along z, from `z0` to `z1`, round the outline `line` ([x, y] points, clockwise
    // seen from +z). `flare`: how much larger it is at `z1`. `inner`: the material of its inside.
    plate(line, z0, z1, thick, mat, parent, o = {}) {
        const mesh = this.mesh(parent, o);
        line = this.thin(line);
        const at = (i, z, k) => {
            const [x, y] = line[i];
            const f = (z === z1 ? o.flare || 1 : 1) * (1 - k * thick / Math.hypot(x, y));
            return new THREE.Vector3(x * f, y * f, z);
        };
        const quad = (a, b, c, d, m, q) => this.strip(mesh, [a, b], [c, d], m, Object.assign({}, o, q));
        const inner = o.inner || mat;
        for (let i = 0; i < line.length - 1; i++) {
            quad(at(i, z0, 0), at(i, z1, 0), at(i + 1, z0, 0), at(i + 1, z1, 0), mat, { side: i });
            quad(at(i + 1, z0, 1), at(i + 1, z1, 1), at(i, z0, 1), at(i, z1, 1), inner, { side: 'in' });
            quad(at(i, z1, 1), at(i + 1, z1, 1), at(i, z1, 0), at(i + 1, z1, 0), mat, { side: 'rim', base: 1 });
            quad(at(i, z0, 0), at(i + 1, z0, 0), at(i, z0, 1), at(i + 1, z0, 1), mat, { side: 'rim' });
        }
        const n = line.length - 1;
        quad(at(0, z0, 1), at(0, z1, 1), at(0, z0, 0), at(0, z1, 0), mat, { side: 'rim' });
        quad(at(n, z0, 0), at(n, z1, 0), at(n, z0, 1), at(n, z1, 1), mat, { side: 'rim' });
        this.build(mesh);
        return mesh;
    }

    // A box with its own place and turn.
    box(w, h, d, mat, parent, pos, rot, o = {}) {
        const m = this.prism([[0, 0, d / 2, w / 2, h / 2], [0, 0, -d / 2, w / 2, h / 2]], mat, parent, Object.assign({ ends: true }, o));
        return this.b.place(m, null, pos, rot);
    }

    // A flat blade along +y with its cutting edge toward +x, through rows [y, x of the back, x of the edge, half
    // thickness]. It is thickest at `ridge` (0 back .. 1 edge), or at a row's own fifth number, an x; `edge`: the
    // material from there to the cutting edge.
    blade(rows, mat, parent, o = {}) {
        const mesh = this.mesh(parent, o);
        rows = this.thin(rows);
        const k = o.ridge === undefined ? 0.4 : o.ridge;
        const line = (x, z) => rows.map(([y, back, edge, t, top]) => new THREE.Vector3(x === k && top !== undefined ? top : back + (edge - back) * x, y, t * z));
        for (const s of [1, -1]) {
            const [back, ridge, edge] = [line(0, 0.6 * s), line(k, s), line(1, 0)];
            const face = (a, c, m, q) => this.strip(mesh, s > 0 ? c : a, s > 0 ? a : c, m, Object.assign({}, o, q, { rim: 0, anchor: s > 0 ? 'a' : 'b' }));
            face(back, ridge, mat, { part: 'back' });
            face(ridge, edge, o.edge || mat, { part: 'edge', base: (o.base || 0) + 1 });
        }
        this.strip(mesh, line(0, 0.6), line(0, -0.6), mat, Object.assign({}, o, { part: 'spine', rim: 0, base: (o.base || 0) - 1 }));
        this.build(mesh);
        return mesh;
    }

    // ---- faces

    mesh(parent, o) {
        const m = this.b.mesh(new THREE.BufferGeometry(), o.mat || this.skin(), parent);
        this.data = { pos: [], nor: [], faces: [] };
        return m;
    }

    tri(a, b, c) {
        const D = this.data;
        const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
        for (const p of [a, b, c]) {
            D.pos.push(p.x, p.y, p.z);
            D.nor.push(n.x, n.y, n.z);
        }
        return n;
    }

    // A ribbon of quads between the lines A and B, unrolled onto one patch: pixels run along it, rows from A to B.
    // `anchor`: rows stay parallel to line 'a' or 'b' where it gets wider or narrower, not to its middle.
    strip(mesh, A, B, mat, o) {
        const T = this.texel;
        const mid = A.map((a, i) => a.clone().add(B[i]).multiplyScalar(0.5));
        const w = A.map((a, i) => a.distanceTo(B[i]) / T);
        const far = [0];
        for (let i = 1; i < A.length; i++) {
            far.push(far[i - 1] + mid[i].distanceTo(mid[i - 1]) / T);
        }
        const W = Math.max(1, Math.ceil(far[far.length - 1] - 0.01));
        const H = Math.max(1, Math.ceil(Math.max(...w) - 0.01));
        const top = k => o.anchor === 'a' ? 0 : o.anchor === 'b' ? H - k : (H - k) / 2;
        const f = { mesh, mat, o, W, H, first: this.data.pos.length / 3, uv: [], normals: [], strip: { A, B, mid, w, far, top } };
        for (let i = 0; i < A.length - 1; i++) {
            const a0 = [far[i], top(w[i])];
            const b0 = [far[i], top(w[i]) + w[i]];
            const a1 = [far[i + 1], top(w[i + 1])];
            const b1 = [far[i + 1], top(w[i + 1]) + w[i + 1]];
            f.normals.push(this.tri(A[i], A[i + 1], B[i]));
            const n = this.tri(B[i], A[i + 1], B[i + 1]);
            // A section with no width has one flat triangle.
            if (w[i] < 0.01) {
                f.normals[i] = n;
            }
            f.uv.push(...a0, ...a1, ...b0, ...b0, ...a1, ...b1);
        }
        this.faces.push(f);
    }

    // The flat end of a bar.
    lid(mesh, r, way, mat, o) {
        const T = this.texel;
        const W = Math.max(1, Math.ceil(r.w * 2 / T - 0.01));
        const H = Math.max(1, Math.ceil(r.h * 2 / T - 0.01));
        const f = { mesh, mat, o: Object.assign({}, o, { side: 'end', end: way }), W, H, first: this.data.pos.length / 3, uv: [], normals: [], flat: r };
        const to = p => {
            const d = p.clone().sub(r.at);
            return [W / 2 + d.dot(r.s) / T, H / 2 - d.dot(r.up) / T];
        };
        const n = r.pts.length;
        for (let j = 1; j < n - 1; j++) {
            const q = way > 0 ? [r.pts[0], r.pts[j + 1], r.pts[j]] : [r.pts[0], r.pts[j], r.pts[j + 1]];
            // Sections run counter-clockwise seen from their start.
            f.normals[0] = this.tri(...q);
            q.forEach(p => f.uv.push(...to(p)));
        }
        this.faces.push(f);
    }

    build(mesh) {
        const D = this.data;
        const g = mesh.geometry;
        const n = D.pos.length / 3;
        g.setAttribute('position', new THREE.Float32BufferAttribute(D.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(D.nor, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
        this.data = null;
    }

    // ---- the picture

    // Lays all patches out on one picture and colours every pixel.
    finish(root) {
        const width = 256;
        root.updateMatrixWorld(true);
        const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
        for (const f of this.faces) {
            f.mesh.updateWorldMatrix(true, false);
            f.to = new THREE.Matrix4().multiplyMatrices(inv, f.mesh.matrixWorld);
        }
        const solid = this.solid();
        // Rows of patches, tallest first, each with a pixel of its own colour round it.
        const list = this.faces.slice().sort((a, b) => b.H - a.H || b.W - a.W);
        let x = 0;
        let y = 0;
        let tall = 0;
        for (const f of list) {
            if (x + f.W + 2 > width) {
                x = 0;
                y += tall;
                tall = 0;
            }
            f.x = x + 1;
            f.y = y + 1;
            x += f.W + 2;
            tall = Math.max(tall, f.H + 2);
        }
        const height = Math.pow(2, Math.ceil(Math.log2(y + tall)));
        const canvas = this.picture.image;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(width, height);
        const px = new Uint32Array(img.data.buffer);
        list.forEach((f, id) => {
            this.fill(f, id, solid, px, width);
            const uv = f.mesh.geometry.attributes.uv;
            for (let i = 0; i < f.uv.length; i += 2) {
                uv.setXY(f.first + i / 2, (f.x + f.uv[i]) / width, 1 - (f.y + f.uv[i + 1]) / height);
            }
        });
        ctx.putImageData(img, 0, 0);
        this.picture.needsUpdate = true;
        this.faces = null;
    }

    // Where one pixel of a patch is: its place, its normal and how far it is from the patch's edges (in pixels).
    spot(f, x, y, c) {
        const T = this.texel;
        if (f.flat) {
            const r = f.flat;
            const dx = x + 0.5 - f.W / 2;
            const dy = f.H / 2 - y - 0.5;
            c.p.copy(r.at).addScaledVector(r.s, dx * T).addScaledVector(r.up, dy * T);
            c.n.copy(f.normals[0]);
            c.a = y;
            c.b = f.H - 1 - y;
            c.start = x;
            c.end = f.W - 1 - x;
            c.wide = f.H;
            c.level = true;
            return;
        }
        const S = f.strip;
        const u = Math.min(x + 0.5, S.far[S.far.length - 1]);
        let i = 0;
        while (i < S.far.length - 2 && S.far[i + 1] < u) {
            i++;
        }
        const k = (u - S.far[i]) / (S.far[i + 1] - S.far[i] || 1);
        const a = c.v.copy(S.A[i]).lerp(S.A[i + 1], k);
        const b = c.v2.copy(S.B[i]).lerp(S.B[i + 1], k);
        const w = S.w[i] + (S.w[i + 1] - S.w[i]) * k;
        const e = Math.max(0, Math.min(w, y + 0.5 - S.top(w)));
        c.p.copy(a).lerp(b, w ? e / w : 0);
        c.n.copy(f.normals[i]);
        c.a = Math.floor(e);
        c.b = Math.floor(w - e);
        c.edge = (f.o.diamond ? f.o.side % 2 === 0 : a.x > b.x) ? c.a : c.b;
        // Rows count from the upper edge.
        c.level = Math.abs(a.y - b.y) < T * 0.5;
        if (b.y > a.y) {
            [c.a, c.b] = [c.b, c.a];
        }
        c.start = x;
        c.end = f.W - 1 - x;
        c.wide = w;
    }

    fill(f, id, solid, px, width) {
        const c = { p: new THREE.Vector3(), n: new THREE.Vector3(), v: new THREE.Vector3(), v2: new THREE.Vector3(), side: f.o.side, part: f.o.part, W: f.W, H: f.H };
        const M = this.mats[f.mat];
        const nm = new THREE.Matrix3().getNormalMatrix(f.to);
        const row = new Uint32Array(f.W * f.H);
        for (let y = 0; y < f.H; y++) {
            for (let x = 0; x < f.W; x++) {
                this.spot(f, x, y, c);
                c.x = x;
                c.y = y;
                c.r = (a = 0, b = 0, s = 0) => PixelSkin.hash(a, b, id * 31 + s);
                row[y * f.W + x] = this.shade(f, c, M, nm, solid);
            }
        }
        for (let y = -1; y <= f.H; y++) {
            for (let x = -1; x <= f.W; x++) {
                px[(f.y + y) * width + f.x + x] = row[Math.max(0, Math.min(f.H - 1, y)) * f.W + Math.max(0, Math.min(f.W - 1, x))];
            }
        }
    }

    // One pixel's colour. `c`: x, y its place on the patch; a, b rows from the patch's upper and lower edge; start,
    // end columns from its ends; wide: rows here; p, n: place and normal; r(i, j, k): a fixed random number 0..1.
    // On a blade `part` is back, edge or spine and `edge` counts rows from the cutting side.
    // `draw(c)` may return a step to add, or { mat, step } (step: 0-4) to paint that instead.
    shade(f, c, M, nm, solid) {
        c.p.applyMatrix4(f.to);
        c.n.applyMatrix3(nm).normalize();
        const own = f.o.draw ? f.o.draw(c) : 0;
        if (own && typeof own === 'object') {
            return PixelSkin.pack(this.mats[own.mat || f.mat].ramp[own.step]);
        }
        let k = (M.base === undefined ? 2 : M.base) + (f.o.base || 0) + (own || 0);
        const light = c.n.x * -0.2 + c.n.y * 0.92 + c.n.z * 0.3;
        k += light > 0.5 ? 1 : light < -0.45 ? -1 : 0;
        const pat = M.pat && PixelSkin.patterns[M.pat];
        k += pat ? pat(c) : 0;
        if (f.o.rim !== 0 && c.wide >= 3.5 && !c.level) {
            k += c.a < 1 ? 1 : c.b < 1 ? -1 : 0;
        }
        const dark = f.o.bare ? 0 : this.shadow(c, solid);
        k -= dark > 0.62 || (dark > 0.5 && (c.x + c.y) % 2) ? 2 : dark > 0.3 || (dark > 0.18 && (c.x + c.y) % 2) ? 1 : 0;
        return PixelSkin.pack(M.ramp[Math.max(0, Math.min(4, k))]);
    }

    // Everything the weapon fills, as small cells, to find where parts meet.
    solid() {
        const full = new Set();
        const p = new THREE.Vector3();
        const T = this.texel;
        for (const f of this.faces) {
            if (f.o.ghost) {
                continue;
            }
            const c = { p, n: new THREE.Vector3(), v: new THREE.Vector3(), v2: new THREE.Vector3() };
            for (let y = 0; y < f.H; y++) {
                for (let x = 0; x < f.W; x++) {
                    this.spot(f, x, y, c);
                    p.applyMatrix4(f.to);
                    full.add(PixelSkin.cell(p.x, p.y, p.z, T));
                }
            }
        }
        return full;
    }

    // 0 in the open .. 1 deep in a corner: looks a few cells out from the surface.
    shadow(c, solid) {
        const T = this.texel;
        let k = 0;
        for (const [d, w] of [[1.7, 0.4], [2.7, 0.3], [4, 0.2], [5.5, 0.1]]) {
            if (solid.has(PixelSkin.cell(c.p.x + c.n.x * d * T, c.p.y + c.n.y * d * T, c.p.z + c.n.z * d * T, T))) {
                k += w;
            }
        }
        return k;
    }

    static cell(x, y, z, T) {
        return (Math.floor(x / T) + 512) * 1048576 + (Math.floor(y / T) + 512) * 1024 + Math.floor(z / T) + 512;
    }

    static hash(a, b, c) {
        let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177);
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    // 0xrrggbb as a canvas pixel.
    static pack(hex) {
        return (0xff000000 | (hex & 0xff) << 16 | hex & 0xff00 | hex >> 16) >>> 0;
    }

    // Hands the pictures to the graphics card before a weapon is first drawn.
    static upload() {
        for (const t of PixelSkin.pictures) {
            renderer.initTexture(t);
        }
    }
}

// The same pixels for shapes that are not flat patches (the doll and its puppet, js/enemies/ragdoll.js): one small
// picture with a tile per colour step of every material. `cover` gives a shape hard faces and lays the tiles on them.
class PixelTiles {
    // `mats` as in `PixelSkin`.
    constructor(mats) {
        const S = PixelTiles.SIZE;
        this.mats = mats;
        this.names = Object.keys(mats);
        this.w = 256;
        this.h = Math.pow(2, Math.ceil(Math.log2(this.names.length * S)));
        const canvas = document.createElement('canvas');
        canvas.width = this.w;
        canvas.height = this.h;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(this.w, this.h);
        const px = new Uint32Array(img.data.buffer);
        this.names.forEach((name, row) => {
            const M = mats[name];
            const pat = PixelSkin.patterns[M.pat];
            for (let y = 0; y < S; y++) {
                for (let x = 0; x < S * 5; x++) {
                    const k = Math.floor(x / S) + (pat ? pat({ x: x % S, y, r: (a, b, s) => PixelSkin.hash(a, b, s + row * 9) }) : 0);
                    px[(row * S + y) * this.w + x] = PixelSkin.pack(M.ramp[Math.max(0, Math.min(4, k))]);
                }
            }
        });
        ctx.putImageData(img, 0, 0);
        this.picture = new THREE.CanvasTexture(canvas);
        this.picture.magFilter = THREE.NearestFilter;
        PixelSkin.pictures.push(this.picture);
    }

    // A material of builder `b`, like `PixelSkin.skin`.
    skin(b, key, glow) {
        b.painted = true;
        return PixelSkin.prototype.skin.call({ b, picture: this.picture }, key, glow);
    }

    // A copy of `geo` in material `name`, `texel` metres a pixel. `base`: steps lighter or darker; faces looking up
    // are one lighter and faces looking down one darker, unless `flat`. A shape with `userData.soft` keeps its round
    // normals, and only the light shades it.
    cover(geo, name, base, flat, texel) {
        const S = PixelTiles.SIZE;
        const soft = geo.userData.soft;
        if (soft) {
            geo.computeVertexNormals();
        }
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        if (!soft) {
            g.computeVertexNormals();
        }
        g.computeBoundingBox();
        const lo = g.boundingBox.min;
        const P = g.attributes.position;
        const N = g.attributes.normal;
        const uv = new Float32Array(P.count * 2);
        const row = this.names.indexOf(name);
        const at = [0, 1, 2].map(() => new THREE.Vector3());
        for (let i = 0; i < P.count; i++) {
            let [nx, ny, nz] = [N.getX(i), N.getY(i), N.getZ(i)];
            if (soft) {
                // Which way the whole face looks, so that its corners agree on where the pixels come from.
                at.forEach((v, k) => v.fromBufferAttribute(P, i - i % 3 + k));
                [nx, ny, nz] = at[1].sub(at[0]).cross(at[2].sub(at[0])).normalize().toArray();
            }
            const [x, y, z] = [P.getX(i) - lo.x, P.getY(i) - lo.y, P.getZ(i) - lo.z];
            const k = Math.max(0, Math.min(4, 2 + base + (flat || soft ? 0 : ny > 0.5 ? 1 : ny < -0.35 ? -1 : 0)));
            const [ax, ay, az] = [Math.abs(nx), Math.abs(ny), Math.abs(nz)];
            const [u, v] = ay >= ax && ay >= az ? [x, z] : ax > az ? [z, y] : [x, y];
            uv[i * 2] = u / texel;
            uv[i * 2 + 1] = v / texel;
            if (i % 3 === 2) {
                // On a shape larger than its tile, each face starts again in the tile it begins in.
                const o = (i - 2) * 2;
                for (const a of [0, 1]) {
                    const from = Math.floor(Math.min(uv[o + a], uv[o + 2 + a], uv[o + 4 + a]) / S) * S;
                    for (const q of [o + a, o + 2 + a, o + 4 + a]) {
                        const t = 0.5 + Math.min(S - 1, uv[q] - from);
                        uv[q] = a ? 1 - (row * S + t) / this.h : (k * S + t) / this.w;
                    }
                }
            }
        }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.count * 3).fill(1), 3));
        return PixelTiles.weld(g);
    }

    // The same shape with every point that is there more than once kept only once, so the graphics card has far fewer
    // to move. Only exact copies go: it looks the same to the pixel.
    static weld(g) {
        const all = Object.values(g.attributes);
        const n = all[0].count;
        const first = new Map();
        const index = [];
        const keep = [];
        for (let i = 0; i < n; i++) {
            const key = all.map(a => a.array.slice(i * a.itemSize, (i + 1) * a.itemSize).join()).join();
            if (!first.has(key)) {
                first.set(key, keep.length);
                keep.push(i);
            }
            index.push(first.get(key));
        }
        const out = new THREE.BufferGeometry();
        for (const name in g.attributes) {
            const a = g.attributes[name];
            const to = new a.array.constructor(keep.length * a.itemSize);
            keep.forEach((i, o) => to.set(a.array.subarray(i * a.itemSize, (i + 1) * a.itemSize), o * a.itemSize));
            out.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize));
        }
        out.setIndex(index);
        Object.assign(out.userData, g.userData);
        return out;
    }
}

PixelTiles.SIZE = 32;

// How simple shapes get (`thin`, `prism`, `bar`): the smallest bend kept, in pixels, how thick (half, in pixels) an
// eight-sided part must be to stay round, and the most sides a bar has.
PixelSkin.LEVELS = {
    high: { bend: 0, round: 0, sides: 99 },
    medium: { bend: 0.75, round: 4.6, sides: 4 },
    potato: { bend: 1.4, round: 9, sides: 3 }
};

// Every weapon's picture, kept for the session like the models themselves.
PixelSkin.pictures = [];

// What a material looks like up close: steps lighter or darker per pixel. Sparse on purpose.
PixelSkin.patterns = {
    // A rare short scratch and a rare dark nick.
    steel(c) {
        const s = c.r(Math.floor(c.x / 3), c.y, 1);
        return s > 0.965 ? 1 : s < 0.02 ? -1 : 0;
    },
    // Long lines of grain with gaps.
    wood(c) {
        const line = c.r(0, c.y, 2) > 0.55;
        return line && c.r(Math.floor((c.x + c.y * 3) / 7), c.y, 3) > 0.35 ? -1 : 0;
    },
    // A cord wound round: slanted turns.
    wrap(c) {
        const k = (c.x * 2 + c.y) % 8;
        return k < 2 ? -1 : k === 4 ? 1 : 0;
    },
    // Scattered warts, a light pixel or two with a dark one under them.
    warts(c) {
        const [i, j] = [Math.floor(c.x / 5), Math.floor(c.y / 5)];
        if (c.r(i, j, 4) < 0.45) {
            return 0;
        }
        const x = c.x - i * 5 - Math.floor(c.r(i, j, 5) * 3);
        const y = c.y - j * 5 - Math.floor(c.r(i, j, 6) * 3);
        return x >= 0 && x < 2 && y === 0 ? 1 : x >= 0 && x < 2 && y === 1 ? -1 : 0;
    },
    // Fur: short dark and light strands, all lying the same way.
    fur(c) {
        const s = c.r(c.x, Math.floor((c.y + 3 * c.r(c.x, 0, 11)) / 4), 10);
        return s > 0.86 ? 1 : s < 0.2 ? -1 : 0;
    },
    // Rows of round dark pits between light ridges, like a morel.
    pits(c) {
        const j = Math.floor(c.y / 4);
        const x = (c.x + (j % 2) * 3 + (c.r(j, 0, 7) > 0.6 ? 1 : 0)) % 6;
        const y = c.y % 4;
        const deep = y === 1 ? x < 4 : y === 0 || y === 2 ? x > 0 && x < 3 : false;
        return deep ? (y === 0 || (y === 1 && x < 2) ? -2 : -1) : 0;
    }
};
