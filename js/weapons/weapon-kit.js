const WeaponKit = {
    clamp: (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
    lerp: (a, b, t) => a + (b - a) * t,

    seg(t, a, b) {
        return WeaponKit.clamp((t - a) / (b - a));
    },
    hump(t, a, b) {
        return Math.sin(WeaponKit.seg(t, a, b) * Math.PI);
    },
    e(name, t, a, b) {
        return WeaponKit.ease[name](WeaponKit.seg(t, a, b));
    },

    ease: {
        linear: t => t,
        inQuad: t => t * t,
        outQuad: t => 1 - (1 - t) * (1 - t),
        inCubic: t => t * t * t,
        outCubic: t => 1 - Math.pow(1 - t, 3),
        inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
        inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
        outBack: t => {
            const c1 = 1.70158;
            const c3 = c1 + 1;
            return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
        },
        outElastic: t => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1)
    },

    noise(x, y, z) {
        return (
            Math.sin(x * 1.3 + Math.sin(y * 1.7) * 1.2) * Math.cos(y * 1.1 + Math.sin(z * 1.9)) +
            Math.sin(z * 1.5 + Math.cos(x * 0.9) * 1.3)
        ) * 0.5;
    },

    rng(seed) {
        let a = seed >>> 0;
        return () => {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    },

    grow(mesh, p) {
        const { tub, rad } = mesh.userData.tube;
        const segs = Math.floor(WeaponKit.clamp(p) * tub);
        mesh.geometry.setDrawRange(0, segs * rad * 6);
        mesh.visible = segs > 0;
    },

    rand: (a, b) => a + Math.random() * (b - a),

    sphereDir(out = new THREE.Vector3()) {
        const u = Math.random() * 2 - 1;
        const a = Math.random() * Math.PI * 2;
        const s = Math.sqrt(1 - u * u);
        return out.set(Math.cos(a) * s, u, Math.sin(a) * s);
    },

    cone(dir, spread, out = new THREE.Vector3()) {
        const r = spread * Math.sqrt(Math.random());
        const a = Math.random() * Math.PI * 2;
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
        return out.set(Math.cos(a) * r, Math.sin(a) * r, -1).normalize().applyQuaternion(q);
    }
};

class Spring {
    constructor(stiffness = 220, damping = 16) {
        this.k = stiffness;
        this.c = damping;
        this.x = 0;
        this.v = 0;
    }
    kick(v) {
        this.v += v;
    }
    update(dt) {
        let left = dt;
        while (left > 0) {
            const h = Math.min(left, 1 / 120);
            this.v += (-this.k * this.x - this.c * this.v) * h;
            this.x += this.v * h;
            left -= h;
        }
    }
}

class WeaponBuilder {
    constructor(lod) {
        this.mats = {};
        this.parts = [];
        this.grips = {};
        this.lod = lod || DETAIL.guns;
        this.painted = false;       // has a picture on it (see PixelSkin)
    }

    n(count, min = 3) {
        return DETAIL.seg(this.lod, count, min);
    }

    mat(key, opts) {
        if (!this.mats[key]) {
            this.mats[key] = DETAIL.litMaterial(opts);
        }
        return this.mats[key];
    }
    glow(key, color, intensity = 1, opts = {}) {
        return this.mat(key, Object.assign({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 }, opts));
    }

    place(obj, parent, pos, rot, scale) {
        if (pos) {
            obj.position.set(pos[0], pos[1], pos[2]);
        }
        if (rot) {
            obj.rotation.set(rot[0], rot[1], rot[2]);
        }
        if (scale !== undefined && scale !== null) {
            if (typeof scale === 'number') {
                obj.scale.setScalar(scale);
            } else {
                obj.scale.set(scale[0], scale[1], scale[2]);
            }
        }
        if (parent) {
            parent.add(obj);
        }
        return obj;
    }
    group(parent, pos, rot, scale) {
        return this.place(new THREE.Group(), parent, pos, rot, scale);
    }
    mesh(geo, mat, parent, pos, rot, scale) {
        return this.place(new THREE.Mesh(geo, mat), parent, pos, rot, scale);
    }
    part(obj) {
        obj.userData.rest = {
            p: obj.position.clone(),
            r: obj.rotation.clone(),
            s: obj.scale.clone(),
            v: obj.visible
        };
        this.parts.push(obj);
        return obj;
    }

    grip(name, parent, pos, o = {}) {
        const g = this.group(parent, pos);
        HandKit.basis(o.fingers || [0, 0, -1], o.back || [0, 1, 0], g.quaternion);
        if (o.around !== undefined) {
            g.position.add(new THREE.Vector3(0, 1, 0).applyQuaternion(g.quaternion).multiplyScalar(o.around + HandKit.PALM));
        }
        g.userData.grip = { curl: o.curl === undefined ? 0.85 : o.curl };
        g.name = 'grip:' + name;
        this.grips[name] = g;
        return g;
    }

    wobble(geo, amp, freq = 40, seed = 0) {
        const pos = geo.attributes.position;
        const N = WeaponKit.noise;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i) * freq + seed;
            const y = pos.getY(i) * freq;
            const z = pos.getZ(i) * freq - seed;
            pos.setXYZ(
                i,
                pos.getX(i) + amp * N(x, y, z),
                pos.getY(i) + amp * N(y + 31, z, x),
                pos.getZ(i) + amp * N(z - 17, x, y + 67)
            );
        }
        pos.needsUpdate = true;
        return geo;
    }

    sphere(r, mat, parent, pos, scale, opts = {}) {
        const geo = new THREE.SphereGeometry(r, this.n(opts.ws || 18, 4), this.n(opts.hs || 12, 2), 0, Math.PI * 2, opts.t0 || 0, opts.tl || Math.PI);
        if (opts.wobble) {
            this.wobble(geo, opts.wobble, opts.freq || 40, opts.seed || 0);
        }
        return this.mesh(geo, mat, parent, pos, opts.rot, scale);
    }
    disc(r, mat, parent, pos, rot) {
        return this.mesh(new THREE.CircleGeometry(r, this.n(20, 5)), mat, parent, pos, rot);
    }
    box(w, h, d, mat, parent, pos, rot) {
        return this.mesh(new THREE.BoxGeometry(w, h, d), mat, parent, pos, rot);
    }

    tube(points, r0, r1, mat, parent, opts = {}) {
        const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])));
        const tub = this.n(opts.seg || 24, 2);
        const rad = this.n(opts.radial || 8);
        const geo = new THREE.TubeGeometry(curve, tub, 1, rad, false);
        const pos = geo.attributes.position;
        const c = new THREE.Vector3();
        const v = new THREE.Vector3();
        for (let i = 0; i <= tub; i++) {
            curve.getPointAt(i / tub, c);
            const r = WeaponKit.lerp(r0, r1, i / tub);
            for (let j = 0; j <= rad; j++) {
                const k = i * (rad + 1) + j;
                v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
                pos.setXYZ(k, v.x, v.y, v.z);
            }
        }
        pos.needsUpdate = true;
        if (opts.wobble) {
            this.wobble(geo, opts.wobble, opts.freq || 40, opts.seed || 0);
        }
        const m = this.mesh(geo, mat, parent);
        m.userData.tube = { tub, rad, curve, r0, r1 };
        if (opts.ends) {
            const a = points[0];
            const b = points[points.length - 1];
            this.sphere(r0, mat, parent, a, null, { ws: 10, hs: 8 });
            this.sphere(r1, mat, parent, b, null, { ws: 10, hs: 8 });
        }
        return m;
    }

    // Combines static detail meshes into one mesh per parent and material (a gun drops from up to
    // 190 visible meshes to 43-90), so merging has less to walk each frame and thrown world copies
    // (pistols, spear) draw in fewer calls. Runs for every weapon unless `def.compact === false`. A mesh is
    // only combined when nothing can reach it afterwards: it is not an animated part (`part`), not
    // referenced anywhere in `refs` (the parts object and weapon data), and has no children, name,
    // user data, special drawing (tube growth, draw range, render order) or transparency. Its
    // transform is baked into the vertices, so it looks the same.
    compact(roots, refs) {
        const keep = new Set(this.parts);
        const seen = new Set();
        const scan = v => {
            if (!v || typeof v !== 'object' || seen.has(v)) {
                return;
            }
            seen.add(v);
            if (v.isObject3D) {
                keep.add(v);
            } else if (Array.isArray(v)) {
                v.forEach(scan);
            } else if (Object.getPrototypeOf(v) === Object.prototype) {
                for (const k in v) {
                    scan(v[k]);
                }
            }
        };
        scan(refs);
        const plainDraw = THREE.Object3D.prototype.onBeforeRender;
        // A group nothing moves or looks for: what is in it can be merged with what is around it.
        const loose = o => !o.isMesh && !keep.has(o) && !o.name && o.visible && o.parent && !roots.includes(o) &&
            Object.keys(o.userData).every(k => k === 'capInfo');
        const groups = new Map();
        const found = [];
        const empty = [];
        for (const root of roots) {
            root.updateMatrixWorld(true);
            root.traverse(o => {
                const g = o.geometry;
                const m = o.material;
                if (loose(o)) {
                    empty.push(o);
                }
                if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || keep.has(o) || !o.parent || o.children.length ||
                    o.name || !o.visible || o.renderOrder || Object.keys(o.userData).length || o.onBeforeRender !== plainDraw ||
                    !m || Array.isArray(m) || m.transparent || ((m.vertexColors || m.map) && !m.userData.skin) ||
                    !g.attributes.position || !g.attributes.normal || g.morphAttributes.position ||
                    g.drawRange.start !== 0 || g.drawRange.count !== Infinity) {
                    return;
                }
                found.push(o);
            });
        }
        for (const o of found) {
            const to = o.matrix.clone();
            let at = o.parent;
            while (loose(at)) {
                to.premultiply(at.matrix);
                at = at.parent;
            }
            let byMat = groups.get(at);
            if (!byMat) {
                groups.set(at, byMat = new Map());
            }
            let list = byMat.get(o.material);
            if (!list) {
                byMat.set(o.material, list = []);
            }
            list.push({ o, to });
        }
        let removed = 0;
        for (const [parent, byMat] of groups) {
            for (const [mat, list] of byMat) {
                if (list.length < 2 && list[0].o.parent === parent) {
                    continue;
                }
                const skin = !!mat.userData.skin;
                const names = skin ? [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] : [['position', 3], ['normal', 3]];
                const n = list.reduce((s, { o }) => s + o.geometry.attributes.position.count, 0);
                const data = names.map(([, size]) => new Float32Array(n * size));
                const idx = [];
                const v = new THREE.Vector3();
                const nm = new THREE.Matrix3();
                let start = 0;
                for (const { o, to } of list) {
                    const g = o.geometry;
                    const P = g.attributes.position;
                    const N = g.attributes.normal;
                    nm.getNormalMatrix(to);
                    for (let i = 0; i < P.count; i++) {
                        v.fromBufferAttribute(P, i).applyMatrix4(to).toArray(data[0], (start + i) * 3);
                        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(data[1], (start + i) * 3);
                    }
                    if (skin) {
                        data[2].set(g.attributes.uv.array, start * 2);
                        data[3].set(g.attributes.color.array, start * 3);
                    }
                    // A mirrored transform flips the triangles' winding; keep them facing out.
                    const flip = to.determinant() < 0;
                    const I = g.index;
                    for (let t = 0, m = I ? I.count : P.count; t < m; t += 3) {
                        for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
                            idx.push(start + (I ? I.getX(t + k) : t + k));
                        }
                    }
                    start += P.count;
                    o.parent.remove(o);
                }
                const geo = new THREE.BufferGeometry();
                names.forEach(([name, size], i) => geo.setAttribute(name, new THREE.BufferAttribute(data[i], size)));
                geo.setIndex(idx);
                parent.add(new THREE.Mesh(geo, mat));
                removed += list.length - 1;
            }
        }
        for (const g of empty.reverse()) {
            if (!g.children.length && g.parent) {
                g.parent.remove(g);
            }
        }
        return removed;
    }

    flash(parent, pos, color, size = 0.05, intensity = 3) {
        const g = this.group(parent, pos);
        const mat = new THREE.MeshBasicMaterial({
            color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false
        });
        const geo = new THREE.IcosahedronGeometry(1, 0);
        const core = this.mesh(geo, mat, g);
        const spike = this.mesh(geo, mat, g);
        core.visible = spike.visible = false;
        // Not added to the scene: it only holds the flash's light settings. Arsenal copies them to
        // its fixed muzzle light slots, so switching guns never changes the scene's light count
        // (which would make three.js compile new shaders for every material).
        const light = new THREE.PointLight(color, 0, 2.5, 2);
        return { group: g, core, spike, light, size, intensity, age: 9 };
    }
}

// Gun particles. Every particle of one kind (space, shape, blending) is an instance of one
// InstancedMesh, so a burst of hundreds of particles is a handful of draw calls instead of one each.
// Spaces: 'local' (in the gun's rig, drawn in the gun pass on `layer`) and 'world' (in `worldParent`,
// world layer). Shapes: 'dot' and 'ring'. Blending: additive (glows, order does not matter) or
// normal (smoke, drawn back to front). Colour and opacity are per instance (the `fxTint` attribute).
class SporeFX {
    constructor(local, worldParent, lod) {
        this.lod = lod || DETAIL.guns;
        this.local = local;
        this.worldParent = worldParent || null;
        this.live = [];
        this.pool = [];
        this.geos = {
            // Little cubes and coarse rings, to go with the weapons' pixels.
            dot: new THREE.BoxGeometry(1.5, 1.5, 1.5),
            ring: new THREE.TorusGeometry(1, 0.08, 4, 12)
        };
        this.max = 500;
        this.layer = 0;
        this.acc = {};
        this.buckets = {};
        this._v = new THREE.Vector3();
        this._q = new THREE.Quaternion();
        this._z = new THREE.Vector3(0, 0, 1);
        this._s = new THREE.Vector3();
        this._m = new THREE.Matrix4();
        this._cam = new THREE.Vector3();
    }

    // Two materials shared by every gun: additive and normal blending, with per-instance tint.
    static material(additive) {
        const key = additive ? 'add' : 'normal';
        const all = SporeFX._mats || (SporeFX._mats = {});
        if (!all[key]) {
            const mat = new THREE.MeshBasicMaterial({
                transparent: true, depthWrite: false,
                blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
            });
            mat.onBeforeCompile = shader => {
                shader.vertexShader = 'attribute vec4 fxTint;\nvarying vec4 vFxTint;\n' +
                    shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n\tvFxTint = fxTint;');
                shader.fragmentShader = 'varying vec4 vFxTint;\n' +
                    shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor *= vFxTint;');
            };
            mat.customProgramCacheKey = () => 'sporefx-tint';
            all[key] = mat;
        }
        return all[key];
    }

    bucket(world, shape, additive) {
        const key = (world ? 'w' : 'l') + shape + (additive ? 'a' : 'n');
        let b = this.buckets[key];
        if (!b) {
            const geo = this.geos[shape].clone();
            const tint = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4);
            tint.setUsage(THREE.DynamicDrawUsage);
            geo.setAttribute('fxTint', tint);
            const mesh = new THREE.InstancedMesh(geo, SporeFX.material(additive), this.max);
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.frustumCulled = false;
            mesh.visible = false;
            mesh.count = 0;
            mesh.name = 'sporefx';
            (world ? this.worldParent : this.local).add(mesh);
            b = this.buckets[key] = { mesh, tint, world, sorted: !additive, list: [] };
        }
        return b;
    }

    rate(key, perSecond, dt) {
        this.acc[key] = (this.acc[key] || 0) + perSecond * dt;
        const n = Math.floor(this.acc[key]);
        this.acc[key] -= n;
        return n;
    }

    emit(o) {
        const shape = o.shape || 'dot';
        if (this.live.length >= this.max * DETAIL.particles || (shape === 'dot' && DETAIL.skip())) {
            return null;
        }
        const p = this.pool.pop() || { pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), color: new THREE.Color() };
        p.shape = shape;
        // Plain white is a warm off-white, like everything else.
        p.color.set(o.color === undefined || o.color === 0xffffff ? 0xefe9da : o.color);
        p.pos.copy(o.pos);
        p.vel.copy(o.vel || this._v.set(0, 0, 0));
        let world = false;
        if (o.world) {
            if (this.worldParent) {
                world = true;
                this.worldParent.worldToLocal(p.pos);
            } else {
                this.local.worldToLocal(p.pos);
                this.local.getWorldQuaternion(this._q).invert();
                p.vel.applyQuaternion(this._q);
            }
        }
        p.bucket = this.bucket(world, shape, o.additive !== false);
        p.age = 0;
        p.life = o.life || 0.6;
        p.size = o.size || 0.01;
        p.sizeEnd = o.sizeEnd === undefined ? p.size * 0.3 : o.sizeEnd;
        p.opacity = o.opacity === undefined ? 1 : o.opacity;
        p.gravity = o.gravity || 0;
        p.drag = o.drag === undefined ? 1.5 : o.drag;
        p.attract = o.attract || null;
        p.pull = o.pull || 0;
        p.swirl = o.swirl || 0;
        p.stretch = o.stretch || 0;
        p.fadeIn = o.fadeIn === undefined ? 0.04 : o.fadeIn;
        if (shape === 'ring' && o.dir) {
            p.q.setFromUnitVectors(this._z, this._v.copy(o.dir).normalize());
        } else {
            p.q.identity();
        }
        this.live.push(p);
        return p;
    }

    update(dt) {
        const v = this._v;
        for (let i = this.live.length - 1; i >= 0; i--) {
            const p = this.live[i];
            p.age += dt;
            let t = p.age / p.life;
            if (p.attract) {
                v.copy(p.attract).sub(p.pos);
                const d = v.length();
                if (d < 0.01) {
                    t = 1;
                } else {
                    v.multiplyScalar(1 / d);
                    p.vel.addScaledVector(v, p.pull * dt * (1 + 0.3 / (d + 0.05)));
                    p.vel.x += -v.z * p.swirl * dt;
                    p.vel.z += v.x * p.swirl * dt;
                }
            }
            if (t >= 1) {
                this.kill(i);
                continue;
            }
            p.vel.y -= p.gravity * dt;
            p.vel.multiplyScalar(Math.exp(-p.drag * dt));
            p.pos.addScaledVector(p.vel, dt);
            const s = WeaponKit.lerp(p.size, p.sizeEnd, t);
            if (p.stretch && p.shape === 'dot') {
                const sp = p.vel.length();
                if (sp > 0.001) {
                    p.q.setFromUnitVectors(this._z, v.copy(p.vel).multiplyScalar(1 / sp));
                }
                p.sx = s;
                p.sz = s + sp * p.stretch;
            } else {
                p.sx = p.sz = s;
            }
            p.alpha = p.opacity * Math.min(1, p.age / p.fadeIn) * (1 - t * t);
        }
        this.draw();
    }

    // Writes every live particle into its bucket's instances. Smoke (normal blending) is sorted
    // back to front, as separate transparent meshes were before.
    draw() {
        const B = this.buckets;
        for (const k in B) {
            B[k].list.length = 0;
        }
        for (const p of this.live) {
            p.bucket.list.push(p);
        }
        const cam = typeof camera !== 'undefined' ? camera : null;
        for (const k in B) {
            const b = B[k];
            const list = b.list;
            const mesh = b.mesh;
            if (!b.world) {
                mesh.layers.set(this.layer);
            }
            mesh.visible = list.length > 0;
            if (!list.length) {
                mesh.count = 0;
                continue;
            }
            if (b.sorted && cam && list.length > 1) {
                const c = cam.getWorldPosition(this._cam);
                (b.world ? this.worldParent : this.local).worldToLocal(c);
                for (const p of list) {
                    p.depth = p.pos.distanceToSquared(c);
                }
                list.sort((a, b2) => b2.depth - a.depth);
            }
            const T = b.tint.array;
            for (let i = 0; i < list.length; i++) {
                const p = list[i];
                this._m.compose(p.pos, p.q, this._s.set(p.sx, p.sx, p.sz));
                mesh.setMatrixAt(i, this._m);
                T[i * 4] = p.color.r;
                T[i * 4 + 1] = p.color.g;
                T[i * 4 + 2] = p.color.b;
                T[i * 4 + 3] = p.alpha;
            }
            mesh.count = list.length;
            mesh.instanceMatrix.needsUpdate = true;
            b.tint.needsUpdate = true;
        }
    }

    kill(i) {
        const p = this.live[i];
        const last = this.live.pop();
        if (last !== p) {
            this.live[i] = last;
        }
        p.attract = null;
        this.pool.push(p);
    }

    clear() {
        this.pool.push(...this.live);
        this.live.length = 0;
        for (const k in this.buckets) {
            const m = this.buckets[k].mesh;
            m.count = 0;
            m.visible = false;
        }
    }

    dispose() {
        this.clear();
        for (const k in this.buckets) {
            const m = this.buckets[k].mesh;
            if (m.parent) {
                m.parent.remove(m);
            }
            m.geometry.dispose();
            m.dispose();
        }
        this.buckets = {};
        this.geos.dot.dispose();
        this.geos.ring.dispose();
    }
}

class SporeProjectiles {
    constructor(fx) {
        this.fx = fx;
        this.live = [];
        this.pool = [];
        this.texCache = {};
        this.max = 64;
        this.geo = SporeProjectiles.quad();
        this.body = new THREE.CylinderGeometry(1, 1, 1, DETAIL.seg(fx.lod, 10, 4), 1).rotateX(Math.PI / 2);
        this._a = new THREE.Vector3();
        this._p = new THREE.Vector3();
        this._z = new THREE.Vector3(0, 0, 1);
    }

    static quad() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 0, 1, 0.5, 0, 1], 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
        g.setIndex([0, 2, 1, 1, 2, 3]);
        return g;
    }

    static billboard(renderer, scene, camera) {
        const s = this.userData.seg;
        const B = SporeProjectiles._bb || (SporeProjectiles._bb = {
            cam: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(),
            z: new THREE.Vector3(), sc: new THREE.Vector3()
        });
        const len = B.z.subVectors(s.tail, s.head).length();
        if (len < 1e-4 || s.width <= 0) {
            this.matrixWorld.makeScale(0, 0, 0);
            return;
        }
        B.z.multiplyScalar(1 / len);
        B.cam.setFromMatrixPosition(camera.matrixWorld).sub(s.head);
        B.x.crossVectors(B.z, B.cam);
        if (B.x.lengthSq() < 1e-10) {
            B.x.set(0, 1, 0).cross(B.z);
            if (B.x.lengthSq() < 1e-10) {
                B.x.set(1, 0, 0);
            }
        }
        B.x.normalize();
        B.y.crossVectors(B.z, B.x);
        this.matrixWorld.makeBasis(B.x, B.y, B.z).scale(B.sc.set(s.width, 1, len)).setPosition(s.head);
    }

    trailTex(color, core) {
        const key = color + ':' + core;
        if (this.texCache[key]) {
            return this.texCache[key];
        }
        const c = new THREE.Color(color);
        const h = new THREE.Color(core);
        // A few big pixels in three steps.
        const W = 6;
        const H = 20;
        const step = k => Math.ceil(Math.min(1, k) * 3) / 3;
        const cv = document.createElement('canvas');
        cv.width = W;
        cv.height = H;
        const ctx = cv.getContext('2d');
        const img = ctx.createImageData(W, H);
        const d = img.data;
        for (let y = 0; y < H; y++) {
            const v = (y + 0.5) / H;
            const along = Math.pow(1 - v, 1.4);
            const w = 1 - v * 0.5;
            for (let x = 0; x < W; x++) {
                const u = Math.abs((x + 0.5) / W * 2 - 1);
                const body = u < w ? step(along) * along : 0;
                const hot = u < w * 0.4 ? step(along * (1 - v * 0.7)) * 0.8 : 0;
                const i = (y * W + x) * 4;
                d[i] = Math.min(255, (c.r * body + h.r * hot) * 255);
                d[i + 1] = Math.min(255, (c.g * body + h.g * hot) * 255);
                d[i + 2] = Math.min(255, (c.b * body + h.b * hot) * 255);
                d[i + 3] = 255;
            }
        }
        ctx.putImageData(img, 0, 0);
        const t = new THREE.CanvasTexture(cv);
        t.flipY = false;
        t.magFilter = THREE.NearestFilter;
        this.texCache[key] = t;
        return t;
    }

    static neonMat() {
        return new THREE.ShaderMaterial({
            uniforms: { color: { value: new THREE.Color() }, core: { value: new THREE.Color() } },
            vertexShader: `
                varying vec3 vN;
                varying vec3 vV;
                void main() {
                    vec4 mv = modelViewMatrix * vec4(position, 1.0);
                    vN = normalize(normalMatrix * normal);
                    vV = normalize(-mv.xyz);
                    gl_Position = projectionMatrix * mv;
                }`,
            fragmentShader: `
                uniform vec3 color;
                uniform vec3 core;
                varying vec3 vN;
                varying vec3 vV;
                void main() {
                    float f = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
                    gl_FragColor = vec4(mix(color, core, step(0.8, f) * 0.85), 1.0);
                }`
        });
    }

    make() {
        const tmat = new THREE.MeshBasicMaterial({
            transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
        });
        tmat.fog = false;
        tmat.toneMapped = false;
        const trail = new THREE.Mesh(this.geo, tmat);
        trail.frustumCulled = false;
        trail.userData.seg = { head: new THREE.Vector3(), tail: new THREE.Vector3(), width: 0 };
        trail.onBeforeRender = SporeProjectiles.billboard;

        const body = new THREE.Mesh(this.body, SporeProjectiles.neonMat());
        body.frustumCulled = false;
        return {
            trail,
            body,
            from: new THREE.Vector3(),
            dir: new THREE.Vector3(),
            pos: new THREE.Vector3(),
            side: new THREE.Vector3(),
            up: new THREE.Vector3(),
            normal: new THREE.Vector3()
        };
    }

    spawn(from, to, cfg, hit) {
        const parent = this.fx.worldParent;
        if (!parent || this.live.length >= this.max) {
            return;
        }
        const p = this.pool.pop() || this.make();
        cfg = Twists.bullet(cfg, this.weapon);
        p.trail.material.map = this.trailTex(cfg.trailColor || cfg.color, cfg.core || 0xffffff);
        p.trail.material.opacity = cfg.trailOpacity === undefined ? 1 : cfg.trailOpacity;
        p.body.material.uniforms.color.value.set(cfg.color);
        p.body.material.uniforms.core.value.set(cfg.core || 0xffffff);
        parent.add(p.trail);
        parent.add(p.body);
        p.trail.visible = p.body.visible = true;
        p.cfg = cfg;
        p.hit = hit || null;
        p.from.copy(from);
        p.dir.copy(to).sub(from);
        p.dist = Math.max(0.01, p.dir.length());
        p.dir.multiplyScalar(1 / p.dist);
        p.side.set(0, 1, 0).cross(p.dir);
        if (p.side.lengthSq() < 1e-6) {
            p.side.set(1, 0, 0);
        }
        p.side.normalize();
        p.up.copy(p.dir).cross(p.side).normalize();
        if (p.hit && p.hit.normal) {
            p.normal.copy(p.hit.normal);
        } else {
            p.normal.copy(p.dir).negate();
        }
        p.body.quaternion.setFromUnitVectors(this._z, p.dir);
        p.travelled = 0;
        p.tailD = 0;
        p.age = 0;
        p.done = false;
        p.phase = Math.random() * Math.PI * 2;
        p.pos.copy(from);
        this.live.push(p);
    }

    at(p, d, out) {
        out.copy(p.from).addScaledVector(p.dir, d);
        const w = p.cfg.wobble;
        if (w) {
            const fade = Math.min(1, d / 2);
            out.addScaledVector(p.side, Math.sin(d * 2.2 + p.phase) * w * fade);
            out.addScaledVector(p.up, Math.cos(d * 1.7 + p.phase) * w * 0.6 * fade);
        }
        return out;
    }

    update(dt) {
        const K = WeaponKit;
        for (let i = this.live.length - 1; i >= 0; i--) {
            const p = this.live[i];
            const c = p.cfg;
            p.age += dt;

            if (!p.done) {
                p.travelled = Math.min(p.dist, p.travelled + c.speed * dt);
                if (p.travelled >= p.dist || p.age > 4) {
                    p.done = true;
                    p.body.visible = false;
                    this.impact(p);
                }
            }
            this.at(p, p.travelled, p.pos);

            const len = c.length || 0.2;
            const r = c.radius || 0.015;
            const grow = 0.4 + 0.6 * K.clamp(p.travelled);
            p.body.position.copy(p.pos).addScaledVector(p.dir, -len * grow * 0.5);
            p.body.scale.set(r * grow, r * grow, len * grow);

            const head = Math.max(0, p.travelled - (p.done ? 0 : len * grow));
            p.tailD = Math.max(p.tailD, head - (c.tail || 1.5));
            if (p.done) {
                p.tailD = Math.min(head, p.tailD + c.speed * dt);
            }
            const seg = p.trail.userData.seg;
            this.at(p, head, seg.head);
            this.at(p, p.tailD, seg.tail);
            seg.width = (c.trailWidth || r * 2) * grow;
            p.trail.position.copy(seg.head);

            if (p.done && p.tailD >= head - 1e-3) {
                this.recycle(i);
            }
        }
    }

    impact(p) {
        if (!p.hit) {
            return;
        }
        const c = p.cfg;
        const imp = c.impact || {};
        const fx = this.fx;
        const K = WeaponKit;
        const count = imp.sparks === undefined ? 3 : imp.sparks;
        const size = imp.size || 0.012;
        for (let i = 0; i < count; i++) {
            const v = K.sphereDir(this._p).multiplyScalar(0.8).addScaledVector(p.normal, 1.4).multiplyScalar(K.rand(0.8, 1.6));
            fx.emit({ world: true, pos: p.pos, vel: v, life: K.rand(0.15, 0.3), size, sizeEnd: 0, color: i % 2 ? (c.core || 0xffffff) : c.color, drag: 4, gravity: 3, stretch: 0.03 });
        }
        if (imp.ring) {
            const at = this._a.copy(p.pos).addScaledVector(p.normal, 0.03);
            fx.emit({ world: true, shape: 'ring', pos: at, dir: p.normal, vel: this._p.set(0, 0, 0), life: 0.3, size: size * 2, sizeEnd: imp.ring, color: c.color, opacity: 0.9 });
        }
    }

    recycle(i) {
        const p = this.live[i];
        p.trail.visible = p.body.visible = false;
        this.live.splice(i, 1);
        this.pool.push(p);
    }

    clear() {
        for (let i = this.live.length - 1; i >= 0; i--) {
            this.recycle(i);
        }
    }

    dispose() {
        this.clear();
        for (const p of this.pool) {
            for (const m of [p.trail, p.body]) {
                if (m.parent) {
                    m.parent.remove(m);
                }
                m.material.dispose();
            }
        }
        this.pool.length = 0;
        for (const k in this.texCache) {
            this.texCache[k].dispose();
        }
        this.texCache = {};
        this.geo.dispose();
        this.body.dispose();
    }
}

const _wv = new THREE.Vector3();
const _wq = new THREE.Quaternion();

// Finished weapon models, built once per weapon and detail level and kept for the session. Every `Weapon` is
// a copy: its own parts and materials, but the same geometry, so taking out a gun (or a teammate doing so)
// costs almost nothing.
const WeaponModels = {
    made: new Map(),

    key(id, lod) {
        return id + '/' + lod + '/' + DETAIL.lighting;
    },

    has(id, lod) {
        return this.made.has(this.key(id, lod));
    },

    get(id, lod) {
        const key = this.key(id, lod);
        let t = this.made.get(key);
        if (!t) {
            const def = Weapons.get(id);
            const b = new WeaponBuilder(lod);
            const parts = def.build(b);
            const roots = [parts.model, ...(parts.rigExtras || [])];
            if (def.compact !== false) {
                b.compact(roots, [parts, b.grips]);
            }
            for (const r of roots) {
                r.traverse(o => {
                    // One that grows (vines, tendrils) draws a part of its geometry, so copies need their own.
                    if (o.geometry && !o.userData.tube) {
                        o.geometry.userData.shared = true;
                    }
                });
            }
            t = { b, parts, roots };
            this.made.set(key, t);
        }
        return t;
    },

    // { b: a builder that holds the copy's parts, grips and materials, parts: what `build` returned }.
    copy(id, lod) {
        const t = this.get(id, lod);
        const twin = new Map();
        const deep = v => {
            if (!v || typeof v !== 'object') {
                return v;
            }
            if (twin.has(v)) {
                return twin.get(v);
            }
            let c = v;
            if (v.isObject3D) {
                return object(v);
            } else if (v.isMaterial || v.isVector3 || v.isQuaternion || v.isEuler || v.isColor || v.isMatrix4) {
                c = v.clone();
            } else if (Array.isArray(v)) {
                twin.set(v, c = []);
                v.forEach(x => c.push(deep(x)));
            } else if (Object.getPrototypeOf(v) === Object.prototype) {
                twin.set(v, c = {});
                for (const k in v) {
                    c[k] = deep(v[k]);
                }
            }
            twin.set(v, c);
            return c;
        };
        const object = o => {
            const data = o.userData;
            o.userData = {};
            const c = o.clone(false);
            o.userData = data;
            twin.set(o, c);
            if (o.geometry && !o.geometry.userData.shared) {
                c.geometry = o.geometry.clone();
            }
            if (o.material) {
                c.material = deep(o.material);
            }
            for (const k of o.children) {
                c.add(twin.get(k) || object(k));
            }
            c.userData = deep(data);
            return c;
        };
        t.roots.forEach(object);
        const b = Object.assign(Object.create(WeaponBuilder.prototype), t.b, { mats: deep(t.b.mats), parts: deep(t.b.parts), grips: deep(t.b.grips) });
        return { b, parts: deep(t.parts) };
    }
};

class Weapon {
    constructor(id, opts = {}) {
        const def = Weapons.get(id);
        if (!def) {
            throw new Error('Unknown weapon: ' + id);
        }
        this.id = id;
        this.def = def;
        this.name = def.name;
        this.stats = Object.assign({
            mag: 10, rate: 5, auto: true, damage: 10, pellets: 1, spread: 0,
            reloadTime: 2, drawTime: 0.45, range: 100,
            kick: { back: 0.04, up: 0.06, roll: 0.01 }
        }, def.stats);

        this.lod = opts.lod || null;
        this.remote = !!opts.remote;
        this.root = new THREE.Group();
        this.root.name = 'weapon:' + id;
        this.root.position.fromArray(def.offset || [0.2, -0.2, -0.42]);
        this.root.scale.setScalar(def.scale || 1);
        this.rig = new THREE.Group();
        this.root.add(this.rig);

        // Melee weapons have no ammo or reload. `stats.hitDelay` holds the hit back until the
        // swing connects (see `fire` / `release`).
        this.melee = !!def.melee;
        // Magic weapons run on mana instead (js/magic.js).
        this.magic = !!def.magic;
        this.noAmmo = this.melee || this.magic;
        this.pending = null;

        this.data = {};
        this.hands = null;
        const made = WeaponModels.copy(id, this.lod || DETAIL.guns);
        this.b = made.b;
        this.parts = made.parts;
        // What every copy needs its own of, or shares with the rest of the game (pictures from TwistKit).
        if (def.dress) {
            def.dress(this);
        }
        this.grips = this.b.grips;
        this.rig.add(this.parts.model);
        for (const o of this.parts.rigExtras || []) {
            this.rig.add(o);
        }
        this.fx = new SporeFX(this.rig, opts.worldParent, this.lod);
        this.projectiles = new SporeProjectiles(this.fx);
        this.projectiles.weapon = id;
        this.bulk = 1;
        this.onShot = opts.onShot || null;
        // `def.replayAtSwing`: tells other players about a swing when it starts (`onSwing`), not when
        // its hit lands, so a long wind-up replays in step. The released shot is then marked `early`.
        this.onSwing = opts.onSwing || null;
        this.trace = opts.trace || null;
        this.view = null;

        this.ammo = this.stats.mag;
        this.reloadFrom = this.ammo;
        this.shots = 0;
        this.lastSide = 0;
        this.time = 0;
        this.timeScale = 1;
        this.trigger = false;
        this.buffer = 0;
        this.cooldown = 0;
        this.fireT = 99;
        this.prevFireT = 99;
        this.altHeld = false;
        this.lastMode = 'primary';
        // Fire rate multiplier: the local player's run items (`Arsenal.update`). Teammates' copies keep 1.
        this.rateScale = 1;
        // Shots cost no ammo (the Endless ammo room twist, local player only).
        this.endless = false;
        this.smooth = 0;
        this.rigVel = new THREE.Vector3();
        this._prevRig = new THREE.Vector3();
        this.setState('draw', false);

        this.move = {};
        this.moveBlend = 0;
        this.sprintBlend = 0;
        this.airBlend = 0;
        this.bobPhase = 0;
        this.swayX = new Spring(90, 11);
        this.swayY = new Spring(90, 11);
        this.recoilZ = new Spring(240, 20);
        this.recoilX = new Spring(200, 17);
        this.recoilR = new Spring(160, 14);

        for (const o of this.b.parts) {
            o.userData.prev = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() };
        }
        if (def.init) {
            def.init(this);
        }
    }

    setTrigger(down) {
        if (down && !this.trigger) {
            this.buffer = 0.18;
        }
        this.trigger = down;
    }
    setAlt(down) {
        if (down && !this.altHeld) {
            this.altHeld = true;
            if (this.def.altPress && (!this.move.sprinting || this.def.altSprint)) {
                this.def.altPress(this);
            }
        } else if (!down && this.altHeld) {
            this.altHeld = false;
            if (this.def.altRelease) {
                this.def.altRelease(this);
            }
        }
    }
    reload() {
        if (this.noAmmo) {
            return false;
        }
        if (this.state === 'ready' && this.ammo < this.stats.mag) {
            this.reloadFrom = this.ammo;
            this.setState('reload');
            return true;
        }
        return false;
    }
    equip() {
        this.trigger = false;
        this.buffer = 0;
        this.altHeld = false;
        this.pending = null;
        if (this.def.cancel) {
            this.def.cancel(this);
        }
        this.setState('draw', false);
    }
    look(dx, dy) {
        this.swayX.kick(WeaponKit.clamp(-dx * 0.0011, -0.25, 0.25));
        this.swayY.kick(WeaponKit.clamp(-dy * 0.0011, -0.25, 0.25));
    }
    get reloading() {
        return this.state === 'reload';
    }
    get reloadProgress() {
        return this.state === 'reload' ? WeaponKit.clamp(this.actT / this.stats.reloadTime) : 0;
    }

    setHands(hands) {
        if (this.hands === hands) {
            return;
        }
        if (this.hands && this.hands.space === this.rig) {
            this.hands.unmount();
        }
        // A weapon that wears something on the hands (the symbol hands' tattoos) puts it on and takes it off here.
        if (this.def.onHands) {
            this.def.onHands(this, hands, this.hands);
        }
        this.hands = hands;
        if (hands) {
            hands.mount(this.rig, { grips: this.grips, layer: this.view ? this.view.layer : 0 });
        }
    }

    // Plays this weapon's sound `<id>-<name>` if `Sfx.files` has one: at full level in the player's own
    // hands, placed in the room for a teammate's copy. Attacks play their mode's sound or else `fire`
    // (`fire`), weapon states the one named after them (`setState`: reload, charge, throw, slam...).
    sound(name, o = {}) {
        const key = this.id + '-' + name;
        if (!Sfx.files[key]) {
            return false;
        }
        const C = CONFIG.sfx.weapons;
        const pos = this.remote ? _wv.setFromMatrixPosition((this.root.parent || this.root).matrixWorld) : null;
        this.sounding = Sfx.clip(key, pos, Object.assign({ gap: 0.03, gain: this.remote ? C.others : C.own, rate: 1 + (Math.random() - 0.5) * C.vary }, o));
        return true;
    }

    setState(s, blend = true) {
        if (s !== this.state) {
            // Letting go of a charge ends its sound. The end of a reload plays `ready` itself.
            if (this.state === 'charge') {
                Sfx.fade(this.charging, 0.08);
            }
            const heard = s !== 'ready' && this.sound(s);
            this.charging = heard && s === 'charge' ? this.sounding : null;
        }
        this.state = s;
        this.actT = 0;
        this.prevActT = -1e-4;
        this.smooth = blend ? 1 : 0;
    }
    atAct(t) {
        return this.prevActT < t && this.actT >= t;
    }
    atFire(t) {
        return this.prevFireT < t && this.fireT >= t;
    }
    get reloadT() {
        return this.state === 'reload' ? this.actT : -1;
    }
    worldPos(obj, offset, out = new THREE.Vector3()) {
        out.set(offset ? offset[0] : 0, offset ? offset[1] : 0, offset ? offset[2] : 0);
        obj.localToWorld(out);
        return this.view ? this.view.toWorld(out) : out;
    }
    rawWorldPos(obj, offset, out = new THREE.Vector3()) {
        out.set(offset ? offset[0] : 0, offset ? offset[1] : 0, offset ? offset[2] : 0);
        return obj.localToWorld(out);
    }
    worldDir(obj, local, out = new THREE.Vector3()) {
        out.set(local ? local[0] : 0, local ? local[1] : 0, local ? local[2] : -1);
        return out.applyQuaternion(obj.getWorldQuaternion(_wq)).normalize();
    }
    localPos(obj, offset, out = new THREE.Vector3()) {
        this.rawWorldPos(obj, offset, out);
        return this.rig.worldToLocal(out);
    }
    muzzle(side = this.lastSide) {
        return this.def.muzzle ? this.def.muzzle(this, side) : this.parts.muzzle;
    }

    fire(o = {}) {
        const side = this.def.side ? this.def.side(this) : 0;
        this.lastSide = side;
        this.lastMode = o.mode || 'primary';
        this.lastFire = o;
        if (!this.noAmmo && !this.endless) {
            this.ammo = Math.max(0, this.ammo - (o.ammo === undefined ? 1 : o.ammo));
        }
        this.shots++;
        this.cooldown = (o.cooldown !== undefined ? o.cooldown : 1 / this.stats.rate) / this.rateScale;
        this.buffer = 0;
        this.fireT = 0;
        this.prevFireT = -1e-4;
        if (!this.sound(this.lastMode)) {
            this.sound('fire');
        }

        const k = this.stats.kick;
        const ks = (o.kickScale || 1) * 22;
        this.recoilZ.kick(k.back * ks);
        this.recoilX.kick(k.up * ks);
        this.recoilR.kick((Math.random() * 2 - 1) * k.roll * ks);

        const fl = this.parts.flashes ? this.parts.flashes[side] || this.parts.flashes[0] : null;
        if (fl) {
            fl.age = 0;
            fl.scale = o.flashScale || 1;
        }
        if (this.def.onFire) {
            this.def.onFire(this, side, o);
        }
        if (this.def.replayAtSwing && this.onSwing) {
            o.early = true;
            this.onSwing(this.id, o);
        }
        if (this.stats.hitDelay > 0) {
            this.pending = { t: this.stats.hitDelay, side, o };
            return;
        }
        this.release(side, o);
    }

    // Traces and reports the shot. Called by `fire`, or `stats.hitDelay` seconds later.
    release(side, o) {
        const shot = this.makeShot(side, o);
        shot.fire = o;
        if (this.trace) {
            shot.hits = shot.dirs.map(d => this.trace(shot.origin, d, shot.range));
        }
        // Sees the traced hits before any damage is applied.
        if (this.def.onTrace) {
            this.def.onTrace(this, shot);
        }
        if (this.melee && !this.remote && shot.hits && shot.hits.some(h => h && Weapons.get('hammer').enemyOf(h.object))) {
            this.sound('hit');
        }
        if (this.onShot) {
            this.onShot(shot);
        }
        const cfg = o.projectile || this.def.projectile;
        if (cfg) {
            shot.dirs.forEach((d, i) => {
                const hit = shot.hits && shot.hits[i];
                const end = hit ? hit.point : shot.origin.clone().addScaledVector(d, Math.min(shot.range, cfg.maxDist || 60));
                this.projectiles.spawn(shot.muzzle, end, cfg, hit);
            });
        }
    }

    clearEffects() {
        this.pending = null;
        Sfx.fade(this.charging, 0.08);
        this.charging = null;
        if (this.def.cancel) {
            this.def.cancel(this);
        }
        this.projectiles.clear();
        this.fx.clear();
    }

    reportHits(hits, extra = {}) {
        this.sound('hit');
        if (this.onShot) {
            this.onShot(Object.assign({ weapon: this.id, damage: this.stats.damage, dirs: [], hits }, extra));
        }
    }

    makeShot(side, o = {}) {
        const eye = this.root.parent || this.root;
        eye.updateWorldMatrix(true, false);
        const origin = new THREE.Vector3().setFromMatrixPosition(eye.matrixWorld);
        const aim = new THREE.Vector3(0, 0, -1).applyQuaternion(eye.getWorldQuaternion(new THREE.Quaternion()));
        const dirs = [];
        const pellets = o.pellets || this.stats.pellets;
        const spread = o.spread !== undefined ? o.spread : this.stats.spread;
        for (let i = 0; i < pellets; i++) {
            dirs.push(spread ? WeaponKit.cone(aim, spread) : aim.clone());
        }
        this.root.updateWorldMatrix(true, true);
        const muzzle = this.worldPos(this.muzzle(side));
        return {
            weapon: this.id,
            origin,
            aim,
            dirs,
            damage: o.damage || this.stats.damage,
            mode: this.lastMode,
            range: (o.range || this.stats.range) * Twists.reach(this.def),
            muzzle,
            side
        };
    }

    update(dt, move = {}) {
        this.move = move;
        if (this.view) {
            this.view.sync();
        }
        dt *= this.timeScale;
        this.time += dt;
        this.cooldown -= dt;
        this.buffer -= dt;
        const st = this.stats;

        if (this.state === 'draw' && this.actT >= st.drawTime) {
            this.setState('ready');
        }
        if (this.state === 'reload' && this.actT >= st.reloadTime) {
            this.sound('ready');
            this.ammo = st.mag;
            this.setState('ready');
        }
        const wants = (this.trigger && st.auto) || this.buffer > 0;
        if (this.def.altTick) {
            this.def.altTick(this, dt, move);
        }
        if (this.pending) {
            this.pending.t -= dt;
            if (this.pending.t <= 0) {
                const p = this.pending;
                this.pending = null;
                this.release(p.side, p.o);
            }
        }
        if (wants && this.state === 'ready' && this.cooldown <= 0 && !move.sprinting) {
            if (this.def.canFire && !this.def.canFire(this)) {
                this.buffer = 0;
            } else if (this.noAmmo || this.ammo > 0) {
                this.fire(this.def.fireOpts ? this.def.fireOpts(this) : undefined);
            } else {
                this.buffer = 0;
                this.reload();
            }
        }
        if (this.state === 'ready' && !this.noAmmo && this.ammo <= 0 && this.cooldown <= 0) {
            this.reload();
        }

        this.setBulk(Twists.gunSize());
        this.pose(dt, move);
        this.root.updateWorldMatrix(true, true);
        if (this.def.effects) {
            this.def.effects(this, dt);
        }
        this.projectiles.update(dt);
        this.fx.update(dt);

        this.prevActT = this.actT;
        this.actT += dt;
        this.prevFireT = this.fireT;
        this.fireT += dt;
        this.syncBatch();
    }

    // Size of the whole model (the Giant bullets twist): it grows from the grip, down and to the side,
    // so the middle of the view stays free.
    setBulk(k) {
        if (k === this.bulk) {
            return;
        }
        this.bulk = k;
        const o = this.def.offset || [0.2, -0.2, -0.42];
        this.root.scale.setScalar((this.def.scale || 1) * k);
        this.root.position.set(o[0] * (1 + (k - 1) * 0.5), o[1] * (1 + (k - 1) * 0.9), o[2]);
    }

    // Merged into a few draw calls at every detail level (a gun is 95-295 meshes). Detail levels
    // only change how finely the parts are modelled.
    syncBatch() {
        const want = Batch.supported();
        if (want && !this.batch) {
            this.batch = new MeshBatch(this.root, { skip: o => o.name === 'hands', colors: this.b.painted, uvs: this.b.painted });
        } else if (!want && this.batch) {
            this.batch.dispose();
            this.batch = null;
        }
        if (this.batch) {
            this.batch.sync();
        }
        if (this.hands) {
            this.hands.syncBatch(want);
        }
    }

    pose(dt, move) {
        const K = WeaponKit;
        for (const o of this.b.parts) {
            const r = o.userData.rest;
            o.position.copy(r.p);
            o.rotation.copy(r.r);
            o.scale.copy(r.s);
            o.visible = r.v;
        }
        if (this.hands) {
            this.hands.begin(this.def.hands);
        }

        const speed = move.speed || 0;
        const grounded = move.grounded !== false;
        const sprint = !!move.sprinting && this.state !== 'reload' && this.state !== 'ram';
        this.moveBlend = K.lerp(this.moveBlend, K.clamp(speed / 6) * (grounded ? 1 : 0.2), Math.min(1, dt * 8));
        this.sprintBlend = K.lerp(this.sprintBlend, sprint ? 1 : 0, Math.min(1, dt * 7));
        this.airBlend = K.lerp(this.airBlend, grounded ? 0 : 1, Math.min(1, dt * 6));
        this.bobPhase += dt * (5.5 + speed * 0.75);
        for (const s of [this.swayX, this.swayY, this.recoilZ, this.recoilX, this.recoilR]) {
            s.update(dt);
        }

        const rig = this.rig;
        const bob = 0.011 * this.moveBlend * (1 + this.sprintBlend * 0.8);
        const t = this.time;
        const sx = this.swayX.x;
        const sy = this.swayY.x;
        rig.position.set(
            Math.sin(this.bobPhase) * bob + sx * 0.05,
            -Math.abs(Math.cos(this.bobPhase)) * bob + Math.sin(t * 1.6) * 0.0018 + sy * 0.04 + this.airBlend * 0.015,
            this.recoilZ.x
        );
        rig.rotation.set(
            this.recoilX.x + sy * 0.5 + Math.sin(t * 1.3) * 0.004 - this.sprintBlend * 0.32,
            sx * 0.6 + this.sprintBlend * (this.def.sprintYaw === undefined ? 0.6 : this.def.sprintYaw),
            this.recoilR.x + sx * 0.5 + Math.sin(this.bobPhase) * 0.012 * this.moveBlend
        );
        rig.position.y += this.recoilX.x * 0.08 - this.sprintBlend * 0.05;
        rig.position.x -= this.sprintBlend * 0.04;

        if (this.state === 'draw') {
            const p = K.e('outCubic', this.actT, 0, this.stats.drawTime);
            rig.position.y -= (1 - p) * 0.32;
            rig.rotation.x -= (1 - p) * 0.9;
            rig.rotation.z += (1 - p) * 0.35;
        }

        for (const f of this.parts.flashes || []) {
            f.age += dt;
            const k = Math.max(0, 1 - f.age / (0.07 * (f.scale || 1)));
            f.core.visible = f.spike.visible = k > 0;
            if (k > 0) {
                const s = f.size * (f.scale || 1) * (0.7 + Math.random() * 0.6) * (0.5 + k * 0.5);
                f.core.scale.setScalar(s);
                f.core.rotation.z = Math.random() * 6;
                f.spike.scale.set(s * 0.45, s * 0.45, s * 2.6);
                f.spike.position.z = -s * 1.4;
            }
            f.light.intensity = k * f.intensity;
        }

        if (this.def.pose) {
            this.def.pose(this, dt);
        }

        if (dt > 0) {
            this.rigVel.copy(rig.position).sub(this._prevRig).multiplyScalar(1 / dt);
        }
        this._prevRig.copy(rig.position);

        let smoothF = 0;
        if (this.smooth > 0) {
            this.smooth = Math.max(0, this.smooth - dt / 0.22);
            const f = this.smooth * 0.9;
            smoothF = f;
            for (const o of this.b.parts) {
                const pv = o.userData.prev;
                o.position.lerp(pv.p, f);
                o.quaternion.slerp(pv.q, f);
                o.scale.lerp(pv.s, f);
            }
        }
        for (const o of this.b.parts) {
            const pv = o.userData.prev;
            pv.p.copy(o.position);
            pv.q.copy(o.quaternion);
            pv.s.copy(o.scale);
        }

        if (this.hands) {
            if (this.def.handPose) {
                this.def.handPose(this, this.hands, dt);
            }
            this.hands.solve(smoothF);
        }
    }

    dangle(spring, dt, gain = 1) {
        spring.v += (-this.rigVel.x * 6 - this.swayX.v * 0.8 + this.recoilX.v * 0.3) * gain * dt * 8;
        spring.update(dt);
        return spring.x;
    }

    dispose() {
        this.setHands(null);
        if (this.batch) {
            this.batch.dispose();
            this.batch = null;
        }
        if (this.def.dispose) {
            this.def.dispose(this);
        }
        if (this.root.parent) {
            this.root.parent.remove(this.root);
        }
        this.projectiles.dispose();
        this.fx.dispose();
        const geos = new Set();
        const mats = new Set();
        this.root.traverse(o => {
            if (o.geometry) {
                geos.add(o.geometry);
            }
            if (o.material) {
                mats.add(o.material);
            }
        });
        geos.forEach(g => {
            if (!g.userData.shared) {
                g.dispose();
            }
        });
        mats.forEach(m => m.dispose());
    }
}

class WeaponView {
    constructor(camera, opts = {}) {
        this.camera = camera;
        this.layer = opts.layer || 1;
        this.cam = new THREE.PerspectiveCamera(opts.fov || 55, camera.aspect, opts.near || 0.01, opts.far || 50);
        this.cam.layers.set(this.layer);
        this._p = new THREE.Vector3();
        this._d = new THREE.Vector3();
    }
    attach(weapon) {
        weapon.view = this;
        weapon.fx.layer = this.layer;
        weapon.root.traverse(o => {
            if (o.isLight) {
                o.layers.enable(0);
                o.layers.enable(this.layer);
            } else {
                o.layers.set(this.layer);
            }
        });
    }
    detach(weapon) {
        weapon.view = null;
        weapon.fx.layer = 0;
        weapon.root.traverse(o => o.layers.set(0));
    }
    addLights() {
        const c = this.camera;
        const mk = (color, intensity, pos, target) => {
            const l = new THREE.DirectionalLight(color, intensity);
            l.position.fromArray(pos);
            l.target.position.fromArray(target);
            l.layers.set(this.layer);
            c.add(l);
            c.add(l.target);
            return l;
        };
        this.lights = [
            mk(0xfff1dc, 0.16, [-1.2, 1.6, 0.6], [0.2, -0.2, -0.6]),
            mk(0xbfe4ff, 0.42, [1.6, 0.9, -1.8], [0.2, -0.2, -0.5]),
            mk(0xffe0b0, 0.08, [0, -1, -0.2], [0.1, 0, -0.5])
        ];
        // Both passes share one light state in three.js r128. If their light counts differ, every
        // lit material re-checks its shader twice a frame. These unlit stand-ins (world layer only)
        // give the world pass the same number of directional lights as the gun pass.
        this.pads = this.lights.map(() => {
            const l = new THREE.DirectionalLight(0xffffff, 0);
            l.layers.set(0);
            c.add(l);
            return l;
        });
        return this.lights;
    }
    shareLights(scene) {
        scene.traverse(o => {
            if (o.isLight) {
                o.layers.enable(this.layer);
            }
        });
    }
    sync() {
        const c = this.camera;
        c.updateMatrixWorld();
        c.getWorldPosition(this.cam.position);
        c.getWorldQuaternion(this.cam.quaternion);
        if (this.cam.aspect !== c.aspect) {
            this.cam.aspect = c.aspect;
            this.cam.updateProjectionMatrix();
        }
        this.cam.updateMatrixWorld();
    }
    toWorld(v) {
        const eye = this._p.setFromMatrixPosition(this.cam.matrixWorld);
        const dist = v.distanceTo(eye);
        v.project(this.cam);
        this._d.set(v.x, v.y, 0.5).unproject(this.camera).sub(eye).normalize();
        return v.copy(eye).addScaledVector(this._d, dist);
    }
    render(renderer, scene) {
        this.sync();
        const auto = renderer.autoClear;
        renderer.autoClear = false;
        renderer.clearDepth();
        const bg = scene.background;
        const matrices = scene.autoUpdate;
        scene.background = null;
        scene.autoUpdate = false;
        renderer.render(scene, this.cam);
        scene.autoUpdate = matrices;
        scene.background = bg;
        renderer.autoClear = auto;
    }
}

const Weapons = {
    defs: {},
    order: [],
    register(id, def) {
        def.id = id;
        this.defs[id] = def;
        this.order.push(id);
    },
    get(id) {
        return this.defs[id];
    },
    create(id, opts) {
        return new Weapon(id, opts);
    }
};
