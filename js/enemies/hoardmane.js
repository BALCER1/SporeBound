// Hoardmane: a rare, hulking fungal brute (about 4.3 m, 2.5 times the player) and a mini-boss in
// all but name. A muscular hunched body of pale, faceted fungal flesh: a huge shoulder hump where a
// head would be, massive forearms and big grasping hands, small stumpy legs, and a lion's-mane growth
// over the hump, back and forearms. No face: only four small beady eyes under the hump. On its back
// it carries a towering pile of scavenged trash strung together with rope: hazmat suits, a tarp, a
// duffel, an oil drum, canisters, pipes, gas masks, a crate, a tyre, a traffic cone, and junk on
// ropes that swings with every step. A greedy hoarder: every few seconds it rummages through the
// pile and pulls out something to use.
// - Tanky: front hits are reduced (`CONFIG.hoardmane.frontArmor`), the pile is the weak point
//   (`packMult`) with its own pool (`packPool`). Emptying the pool rips it open: the junk spills and
//   it goes berserk: melee only, galloping after the nearest player as fast as it runs away (`enrageSpeed`).
// - It turns slowly while it holds its ground, approaches slowly, but turns and runs fast from a
//   player who closes in (showing its pack), and backhands anyone who catches it.
// - Its own brain (`HoardmaneMind`), not part of any pack or colony: it predicts where players will
//   be, picks the best target for each item, keeps its back to walls, and digs only when it is safe.
// Cheap to draw like the Capling: colours painted into the geometry, fur tufts merged into the body
// meshes, three materials (matte, shiny, glow), batched with `colors: true`. Its projectiles and
// clouds use the shared `EnemyShots` and `Hazards` (enemy-kit.js).
// Loads after capling.js and reuses `CaplingKit.prng`, `paint`, `merge` and `flat`, and `mergeGeos`,
// `chip`.

// The attack pool. It draws them like cards from a shuffled deck (`bag`): every attack once, in a
// random order, before any of them comes round again. The healing mushroom is not in the deck.
const HM_ATTACKS = ['spore', 'slime', 'capling', 'gas', 'rock', 'trap'];
const HM_ITEMS = HM_ATTACKS.concat(['heal']);
// Each item glows its own colour in the hand, so a player can read what is coming. The eyes never
// change colour.
const HM_ITEM_COLOR = { spore: 0xffe83a, slime: 0x39ff5a, capling: 0x28e6e0, gas: 0xb04dff, rock: 0xff6a10, log: 0xff6a10, trap: 0xff2626, heal: 0xff5ad8 };
const HM_EYE = 0xfff1a8;
const HM_HITS = ['shell', 'flesh', 'crit', 'break'];
const HM_ITEM_KEYS = ['spore', 'slime', 'gas', 'rock', 'log', 'trap', 'heal'];
const HM_ITEM_MAT = { spore: 'matte', slime: 'matte', gas: 'shell', rock: 'matte', log: 'matte', trap: 'shell', heal: 'matte' };
const HM_ITEM_NAMES = {
    spore: 'a spore bomb', slime: 'a slime glob', capling: 'live Caplings', gas: 'a gas canister',
    rock: 'a rock', log: 'a log', trap: 'bear traps', heal: 'a healing mushroom'
};
const HM = {
    thigh: 0.42, shin: 0.36, foot: 0.2, legX: 0.6, spine: 0.12,
    shX: 1.1, shY: 1.95, shZ: 0.1, upper: 1.0, fore: 0.95,
    packY: 1.1, packZ: -0.7, packTilt: 0.3, packScale: 1.25,
    stride: 0.8, runStride: 2.6,
    torso: { y: 1.3, a: 1.05, b: 1.35, c: 0.85 },
    // Four fingers and a thumb: [x, z, splay] on the palm's bottom edge.
    fingers: [[-0.19, 0.02, -0.12], [-0.065, 0.03, -0.04], [0.065, 0.03, 0.04], [0.19, 0.02, 0.12]]
};
const HM_KEYS = ['lean', 'twist', 'roll', 'sway', 'breath'];
const HM_PAIRS = ['hip', 'knee', 'ankle', 'sh', 'shOut', 'shY', 'elb', 'wr', 'grip'];
const HM_COLOR = {
    flesh: 0xcdbf9c, belly: 0xdcd2b4, back: 0x9c9183, crease: 0x6a604f, spot: 0x8e8168, hand: 0x8f8470,
    maneRoot: 0x8f8a7e, tipA: 0xf3f0e6, tipB: 0xe2ddcf, tipC: 0xcfc9b8,
    bracket: 0xc4642a, bracketRim: 0xe8a65c, claw: 0x2b2722, socket: 0x1a1512,
    hazmat: 0xe0b12a, hazmatDark: 0x8f6d14, reflect: 0xc9cdc6, tarp: 0x3e6fa6, tarpDark: 0x284a73,
    duffel: 0x777247, duffelDark: 0x4d4a2c, bag: 0x2b2e30, bagDark: 0x44494c, card: 0xb08a5a, cardDark: 0x8a6a42,
    rubber: 0x262826, olive: 0x4a5235, lens: 0x1d2a2c, crack: 0xa8c4c2,
    red: 0x9a2c20, green: 0x4d6b38, blue: 0x3b5877, steel: 0x8e959b, rust: 0x7b4a2b, drum: 0x8e3b20,
    wood: 0x8b6440, woodDark: 0x5b3f26, rope: 0xb49a68, ropeDark: 0x7d6744, cone: 0xf06a1a, white: 0xe8e6de,
    hat: 0xe7c21e, sign: 0x9aa3a8
};
const _hdv = new THREE.Vector3();
const _hdv2 = new THREE.Vector3();

function hmEase(x) {
    x = x < 0 ? 0 : x > 1 ? 1 : x;
    return x * x * (3 - 2 * x);
}

function hmLerp(a, b, k) {
    return a + (b - a) * k;
}

// Shoulder angles turn the short way round, so an arm coming out of the pack goes up and over the
// shoulder instead of swinging down through the floor.
function hmLerpA(a, b, k) {
    return a + wrapAngle(b - a) * k;
}

function hmBump(x, c, w) {
    const d = (x - c) / w;
    return d * d < 1 ? (1 - d * d) * (1 - d * d) : 0;
}

function hoardPose() {
    return {
        lean: 0.34, twist: 0, roll: 0, sway: 0, breath: 0,
        hip: [-0.12, -0.12], knee: [0.24, 0.24], ankle: [-0.1, -0.1],
        sh: [-0.12, -0.12], shOut: [0.2, -0.2], shY: [0, 0], elb: [-0.35, -0.35], wr: [0.15, 0.15], grip: [0.35, 0.35]
    };
}

// The torso, sculpted from a sphere: broad traps and shoulders, a deep chest, a narrow waist, a
// belly, and a big hump rising where a head would be and hanging forward over the eyes. `t` runs
// from -1 (bottom) to 1 (top), `th` is the angle around it (0 = front, +z). Body, mane, eyes and
// ropes all sit on this surface.
function hmTorso(th, t, out) {
    const T = HM.torso;
    // Boxy: a superellipse round the middle and a flattened top and bottom.
    const s = Math.cbrt(Math.max(0, 1 - Math.abs(t * t * t)));
    const st = Math.sin(th);
    const ct = Math.cos(th);
    const sq = v => Math.sign(v) * Math.pow(Math.abs(v), 0.55);
    const front = Math.max(0, ct);
    const back = Math.max(0, -ct);
    const rx = T.a * (1 + 0.32 * hmBump(t, 0.42, 0.42) + 0.08 * hmBump(t, -0.75, 0.35)) * (1 - 0.1 * hmBump(t, -0.35, 0.3));
    const rz = T.c * (1 + 0.3 * front * hmBump(t, 0.12, 0.45) + 0.12 * front * hmBump(t, -0.55, 0.3) + 0.18 * back * hmBump(t, 0.45, 0.45));
    const lump = 1 + 0.03 * Math.sin(th * 4 + t * 6);
    const up = Math.max(0, t);
    return out.set(
        rx * s * sq(st) * lump,
        T.y + T.b * t + 0.3 * up * up * (0.6 + 0.4 * (1 - front)),
        rz * s * sq(ct) * lump + 0.18 * up * up
    );
}

function hmTorsoNormal(th, t, out) {
    const a = hmTorso(th - 0.01, t, new THREE.Vector3());
    const b = hmTorso(th + 0.01, t, new THREE.Vector3());
    const c = hmTorso(th, Math.max(-0.999, t - 0.01), new THREE.Vector3());
    const d = hmTorso(th, Math.min(0.999, t + 0.01), new THREE.Vector3());
    return out.crossVectors(b.sub(a), d.sub(c)).normalize();
}

const HoardmaneKit = {
    ready: false,
    build() {
        if (this.ready) {
            return;
        }
        this.ready = true;
        const glow = {};
        for (const k in HM_ITEM_COLOR) {
            glow[k] = new THREE.MeshBasicMaterial({ color: HM_ITEM_COLOR[k] });
        }
        this.mat = {
            matte: new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x060606, vertexColors: true }),
            shell: new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x7d848a, shininess: 50, flatShading: true, vertexColors: true }),
            eye: new THREE.MeshBasicMaterial({ color: HM_EYE }),
            glow,
            flash: new THREE.MeshBasicMaterial({ color: 0xffffff })
        };
        this.colors = {};
        for (const k in HM_ITEM_COLOR) {
            this.colors[k] = new THREE.Color(HM_ITEM_COLOR[k]);
        }
        this.eyeColor = new THREE.Color(HM_EYE);
        this.rage = new THREE.Color(0xff3a2a);
        this.flesh = new THREE.Color(0xd8ccae);
        this.dust = new THREE.Color(0x6e6258);
        this.scrap = new THREE.Color(0xe0b12a);
        this.tarp = new THREE.Color(0x3e6fa6);
        this.geos = {};
        this.level = DETAIL.enemies;
        this.geo = this.geos[this.level] = this.makeGeo(this.level);
    },

    setDetail(level) {
        if (!this.ready || this.level === level) {
            return;
        }
        this.level = level;
        this.geo = this.geos[level] || (this.geos[level] = this.makeGeo(level));
        scene.traverse(o => {
            const key = o.isMesh && o.geometry.userData.hmKey;
            if (key) {
                o.geometry = this.geo[key];
            }
        });
    },

    // Two colours mixed by a smooth noise over the piece, for folds, blotches and grain.
    mottle(g, hexA, hexB, f = 6, seed = 0) {
        const a = new THREE.Color(hexA);
        const b = new THREE.Color(hexB);
        return this.shade(g, (x, y, z, nx, ny, nz, c) => {
            c.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(x * f + seed) * Math.cos(y * f * 1.3 - z * f * 0.7 + seed * 2));
        });
    },

    // One colour per face (worked out at its centre), for the crisp low-poly look.
    shade(g, fn) {
        const o = g.index ? g.toNonIndexed() : g;
        if (!o.attributes.normal) {
            o.computeVertexNormals();
        }
        const p = o.attributes.position;
        const nr = o.attributes.normal;
        const col = new Float32Array(p.count * 3);
        const c = new THREE.Color();
        for (let i = 0; i + 2 < p.count; i += 3) {
            const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
            const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
            const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
            const nx = (nr.getX(i) + nr.getX(i + 1) + nr.getX(i + 2)) / 3;
            const ny = (nr.getY(i) + nr.getY(i + 1) + nr.getY(i + 2)) / 3;
            const nz = (nr.getZ(i) + nr.getZ(i + 1) + nr.getZ(i + 2)) / 3;
            fn(x, y, z, nx, ny, nz, c, i / 3);
            for (let k = 0; k < 3; k++) {
                col[(i + k) * 3] = c.r;
                col[(i + k) * 3 + 1] = c.g;
                col[(i + k) * 3 + 2] = c.b;
            }
        }
        o.setAttribute('color', new THREE.BufferAttribute(col, 3));
        return o;
    },

    // Clumped lion's-mane fur: each tuft is a thin spike with `sides` sides (4 at high, 3 below),
    // wider than it is thick, from the root colour to a pale tip. Normals lean toward the body's
    // normal, so the mane shades as one soft mass. `list` items: { p, n, d, len, r, rot, tip }.
    tufts(list, sides) {
        const V = THREE.Vector3;
        const pos = [];
        const nor = [];
        const col = [];
        const root = new THREE.Color(HM_COLOR.maneRoot);
        const tip = new THREE.Color();
        const u = new V();
        const v = new V();
        const fn = new V();
        const e1 = new V();
        const e2 = new V();
        const nn = new V();
        const mid = new V();
        const apex = new V();
        const base = [];
        for (let i = 0; i < sides; i++) {
            base.push(new V());
        }
        for (const f of list) {
            u.crossVectors(f.d, f.n);
            if (u.lengthSq() < 1e-6) {
                u.set(1, 0, 0).cross(f.d);
            }
            u.normalize();
            v.crossVectors(f.d, u).normalize();
            for (let i = 0; i < sides; i++) {
                const a = (i / sides) * Math.PI * 2 + f.rot;
                base[i].copy(f.p).addScaledVector(u, Math.cos(a) * f.r).addScaledVector(v, Math.sin(a) * f.r * 0.55);
            }
            apex.copy(f.p).addScaledVector(f.d, f.len);
            tip.set(f.tip);
            for (let i = 0; i < sides; i++) {
                let a = base[i];
                let b = base[(i + 1) % sides];
                e1.subVectors(b, a);
                e2.subVectors(apex, a);
                fn.crossVectors(e1, e2).normalize();
                mid.addVectors(a, b).multiplyScalar(0.5).sub(f.p);
                if (fn.dot(mid) < 0) {
                    const t = a;
                    a = b;
                    b = t;
                    fn.negate();
                }
                nn.copy(f.n).multiplyScalar(0.65).addScaledVector(fn, 0.35).normalize();
                for (const [q, c] of [[a, root], [b, root], [apex, tip]]) {
                    pos.push(q.x, q.y, q.z);
                    nor.push(nn.x, nn.y, nn.z);
                    col.push(c.r, c.g, c.b);
                }
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        return g;
    },

    makeGeo(level) {
        const V = THREE.Vector3;
        const n = (v, min = 3) => DETAIL.seg(level, v, min);
        const lo = level === 'potato';
        const hi = level === 'high';
        const TAU = Math.PI * 2;
        const H = Math.PI / 2;
        const C = HM_COLOR;
        const paint = (g, hex) => CaplingKit.paint(g, hex);
        const merge = list => CaplingKit.merge(list.filter(Boolean));
        const flat = g => CaplingKit.flat(g);
        const mottle = (g, a, b, f, s) => this.mottle(g, a, b, f, s);
        const box = (w, h, d, sx = 1, sy = 1, sz = 1) => new THREE.BoxGeometry(w, h, d, sx, sy, sz);
        const cyl = (rt, rb, h, seg, open = false) => new THREE.CylinderGeometry(rt, rb, h, n(seg, 4), 1, open);
        const down = new V(0, -1, 0);
        // Fur density by detail level: fewer, chunkier tufts lower down, so the silhouette holds.
        const fd = { high: 1, medium: 0.36, potato: 0.2 }[level] || 1;
        const fr = Math.min(1.5, Math.sqrt(1 / fd));
        const sides = hi ? 4 : 3;
        const tips = [C.tipA, C.tipB, C.tipC];
        const ls = n(8, 5);
        const fs = hi ? 6 : lo ? 3 : 4;
        const hash = f => {
            const x = Math.sin(f * 12.9898 + 4.1) * 43758.5453;
            return x - Math.floor(x);
        };
        // A rope or bar from point to point.
        const stick = (a, b, r, seg = 5) => {
            const d = new V().subVectors(b, a);
            const g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, true).translate(0, d.length() / 2, 0);
            return g.applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.normalize()), new V(1, 1, 1)));
        };
        // A rope hugging the torso through surface points (th, t pairs), a little above the skin.
        const bodyRope = (pts, r) => {
            const list = [];
            const steps = hi ? 7 : lo ? 2 : 3;
            let prev = null;
            for (let k = 0; k < pts.length - 1; k++) {
                for (let s = 0; s <= steps; s++) {
                    if (k > 0 && s === 0) {
                        continue;
                    }
                    const f = s / steps;
                    const th = hmLerp(pts[k][0], pts[k + 1][0], f);
                    const t = hmLerp(pts[k][1], pts[k + 1][1], f);
                    const p = hmTorso(th, t, new V()).addScaledVector(hmTorsoNormal(th, t, new V()), r + 0.02);
                    if (prev) {
                        list.push(stick(prev, p, r, hi ? 5 : 3));
                    }
                    prev = p;
                }
            }
            return mergeGeos(list);
        };

        // ---- torso: faceted flesh, darker underneath, in creases and spots, greyer on the back
        const shell = new THREE.SphereGeometry(1, n(22, 8), n(16, 6));
        {
            const p = shell.attributes.position;
            for (let i = 0; i < p.count; i++) {
                const x = p.getX(i);
                const y = p.getY(i);
                const z = p.getZ(i);
                hmTorso(Math.atan2(x, z), y, _hdv);
                p.setXYZ(i, _hdv.x, _hdv.y, _hdv.z);
            }
        }
        const fleshC = new THREE.Color(C.flesh);
        const bellyC = new THREE.Color(C.belly);
        const backC = new THREE.Color(C.back);
        const darkC = new THREE.Color(C.crease);
        const spotC = new THREE.Color(C.spot);
        const fleshShade = (x, y, z, nx, ny, nz, c, f) => {
            c.copy(fleshC);
            if (nz > 0.4 && y < 1.2) {
                c.lerp(bellyC, 0.6);
            }
            if (nz < 0) {
                c.lerp(backC, clamp01(-nz * 1.2));
            }
            if (ny < -0.3) {
                c.lerp(darkC, clamp01((-ny - 0.3) * 1.4));
            }
            if (0.5 + 0.5 * Math.sin(x * 6.1 + y * 3.3) * Math.cos(z * 5.2 - y * 2.1) > 0.84) {
                c.lerp(darkC, 0.4);
            }
            if (Math.sin(x * 13 + z * 11 + y * 7) > 0.93) {
                c.lerp(spotC, 0.8);
            }
            c.multiplyScalar(0.93 + 0.12 * hash(f + x * 3));
        };
        const torsoShell = this.shade(flat(shell), fleshShade);

        // Lion's mane over the hump, the shoulders and down the back; the chest stays bare.
        const rnd = CaplingKit.prng(71);
        const mane = [];
        const want = Math.round(380 * fd);
        for (let tries = 0; mane.length < want && tries < want * 12; tries++) {
            const th = rnd() * TAU - Math.PI;
            const t = -0.3 + rnd() * 1.28;
            const front = Math.cos(th);
            // Mostly on top and behind; thins out toward the front and stops above the eyes.
            const cover = t > 0.62 ? (front > 0.35 ? 0.12 : 1) : front < -0.1 ? 0.9 : front < 0.4 && t > 0.25 ? 0.6 : 0;
            if (rnd() > cover) {
                continue;
            }
            const p = hmTorso(th, t, new V());
            const nrm = hmTorsoNormal(th, t, new V());
            const droop = 0.55 + 0.35 * (1 - (t + 1) / 2);
            const d = nrm.clone().multiplyScalar(1 - droop).addScaledVector(down, droop)
                .add(new V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.3)).normalize();
            p.addScaledVector(nrm, -0.03);
            mane.push({ p, n: nrm, d, len: 0.28 + rnd() * 0.22, r: (0.075 + rnd() * 0.04) * fr, rot: rnd() * 3, tip: tips[Math.floor(rnd() * 3)] });
        }
        // Shelf fungi growing out of the shoulders and back: a splash of rust orange.
        const brackets = [];
        for (const [th, t, r] of [[1.3, 0.55, 0.2], [1.5, 0.35, 0.15], [-1.35, 0.5, 0.18], [-2.3, 0.2, 0.17], [2.5, -0.05, 0.14], [-1.6, 0.25, 0.12], [2.0, 0.6, 0.13]].slice(0, lo ? 4 : 7)) {
            const p = hmTorso(th, t, new V());
            const nrm = hmTorsoNormal(th, t, new V());
            const g = new THREE.CylinderGeometry(r, r * 0.92, 0.07, n(8, 4), 1, false, -H, Math.PI);
            const q = new THREE.Quaternion().setFromUnitVectors(new V(0, 0, 1), new V(nrm.x, 0, nrm.z).normalize());
            g.applyMatrix4(new THREE.Matrix4().compose(p.addScaledVector(nrm, -0.03), q, new V(1, 1, 1)));
            brackets.push(g);
        }
        const bracketGeo = this.shade(flat(mergeGeos(brackets)), (x, y, z, nx, ny, nz, c) => c.set(ny > 0.5 ? C.bracketRim : C.bracket));
        // Four small beady eyes under the hump's brow, in dark sockets.
        const eyeAt = [[0.17, 0.46, 0.085], [-0.17, 0.46, 0.085], [0.4, 0.4, 0.062], [-0.4, 0.4, 0.062]];
        const sockets = [];
        const eyes = [];
        for (const [th, t, r] of eyeAt) {
            const p = hmTorso(th, t, new V());
            const nrm = hmTorsoNormal(th, t, new V());
            sockets.push((hi ? new THREE.SphereGeometry(r * 1.45, 8, 5) : new THREE.OctahedronGeometry(r * 1.45)).scale(1, 0.85, 0.45)
                .applyMatrix4(new THREE.Matrix4().lookAt(new V(), nrm, new V(0, 1, 0))).translate(p.x, p.y, p.z));
            const e = p.clone().addScaledVector(nrm, r * 0.35);
            eyes.push((hi ? new THREE.SphereGeometry(r, 8, 6) : new THREE.IcosahedronGeometry(r, 0)).translate(e.x, e.y, e.z));
        }
        // Ropes strapping the pile on: two over the shoulders and crossing on the chest, and one
        // round the belly.
        const ropes = [
            bodyRope([[2.6, 0.35], [1.3, 0.62], [0.75, 0.2], [0, -0.2], [-0.7, -0.5], [-1.4, -0.5], [-2.5, -0.25]], 0.05),
            bodyRope([[-2.6, 0.35], [-1.3, 0.62], [-0.75, 0.2], [0, -0.2], [0.7, -0.5], [1.4, -0.5], [2.5, -0.25]], 0.05),
            hi ? bodyRope([[-3.0, -0.55], [-1.5, -0.62], [0, -0.6], [1.5, -0.62], [3.0, -0.55]], 0.04) : null
        ].filter(Boolean);
        const ropeGeo = mottle(mergeGeos(ropes), C.rope, C.ropeDark, 14, 1);

        // ---- limbs: chunky stacked prisms, flat-shaded, a face to the front
        const segs = (list, seg) => {
            const out = [];
            for (let i = 0; i < list.length - 1; i++) {
                const [r0, y0] = list[i];
                const [r1, y1] = list[i + 1];
                out.push(new THREE.CylinderGeometry(r0, r1, y0 - y1, seg, 1, false).rotateY(Math.PI / seg).translate(0, (y0 + y1) / 2, 0));
            }
            return mergeGeos(out);
        };
        const limbTufts = (seed, count, L, R, back) => {
            const r = CaplingKit.prng(seed);
            const list = [];
            const m = Math.max(5, Math.round(count * fd));
            for (let i = 0; i < m; i++) {
                const y = -(0.08 + r() * (L - 0.2));
                const a = (back ? Math.PI : 0) + (r() - 0.5) * 2.2;
                const nrm = new V(Math.sin(a), 0, Math.cos(a));
                const p = new V(nrm.x * R * 0.85, y, nrm.z * R * 0.85);
                const d = nrm.clone().multiplyScalar(0.45).addScaledVector(down, 0.85).add(new V(r() - 0.5, 0, r() - 0.5).multiplyScalar(0.2)).normalize();
                list.push({ p, n: nrm, d, len: 0.2 + r() * 0.18, r: (0.07 + r() * 0.03) * fr, rot: r() * 3, tip: tips[Math.floor(r() * 3)] });
            }
            return this.tufts(list, sides);
        };
        const limbShade = (g, seed) => this.shade(flat(g), (x, y, z, nx, ny, nz, c, f) => {
            c.copy(fleshC).lerp(backC, clamp01(-nz * 0.8));
            if (Math.sin(x * 9 + y * 7 + seed) > 0.85) {
                c.lerp(spotC, 0.7);
            }
            c.multiplyScalar(0.92 + 0.12 * hash(f + seed));
        });
        const upper = merge([limbShade(segs([[0.32, 0.05], [0.38, -0.4], [0.28, -HM.upper]], ls), 1), hi ? limbTufts(91, 26, HM.upper, 0.34, true) : null]);
        // Massive forearms with the mane running down their backs.
        const fore = merge([limbShade(segs([[0.29, 0.05], [0.43, -0.45], [0.3, -HM.fore]], ls), 2), limbTufts(92, 44, HM.fore, 0.4, true)]);
        const thigh = merge([limbShade(segs([[0.5, 0.06], [0.55, -0.16], [0.44, -HM.thigh]], ls), 3), limbTufts(93, 16, HM.thigh, 0.54, true)]);
        const shin = limbShade(segs([[0.44, 0.03], [0.46, -0.12], [0.38, -HM.shin]], ls), 4);
        const foot = merge([
            limbShade(chip(box(0.78, 0.3, 0.92, hi ? 2 : 1, 1, hi ? 2 : 1).translate(0, -0.06, 0.14), 0.03), 5),
            paint(mergeGeos([-0.26, 0, 0.26].map(x => new THREE.ConeGeometry(0.075, 0.24, 4, 1, true).rotateX(H + 0.3).translate(x, -0.12, 0.68))), C.claw)
        ]);
        const pelvis = limbShade(new THREE.SphereGeometry(0.95, n(10, 5), n(7, 4)).scale(1.0, 0.55, 0.78).translate(0, 0.05, -0.02), 6);
        // Big grasping hands: a heavy palm with knuckles; the fingers are separate jointed pieces
        // (two segments each, a thick dark claw on the tip) so they can curl, rummage and grip.
        const handShade = g => this.shade(flat(g), (x, y, z, nx, ny, nz, c, f) => {
            c.set(C.hand).lerp(darkC, clamp01(-ny * 0.6));
            c.multiplyScalar(0.92 + 0.12 * hash(f));
        });
        const palm = handShade(mergeGeos([
            chip(box(0.54, 0.36, 0.26, hi ? 2 : 1, hi ? 2 : 1, 1).translate(0, -0.18, 0), 0.02),
            chip(box(0.58, 0.1, 0.3).translate(0, -0.34, 0.01), 0.015, 3)
        ]));
        const fingA = handShade(new THREE.CylinderGeometry(0.075, 0.068, 0.27, fs, 1, false).translate(0, -0.135, 0));
        const fingB = merge([
            handShade(new THREE.CylinderGeometry(0.066, 0.055, 0.22, fs, 1, false).translate(0, -0.11, 0)),
            paint(new THREE.ConeGeometry(0.055, 0.16, 4, 1, true).rotateX(Math.PI - 0.35).translate(0, -0.28, 0.025), C.claw)
        ]);

        // ---- the pile on its back, in the pack joint's space (its front against the back, +z
        // toward the body, growing up and back). The heap is three stuffed bundles (hazmat suits,
        // a blue tarp, a duffel) netted with rope; the junk is in chunks that spill when it rips;
        // the dangles hang on their own pivots and swing.
        const sackBox = (w, h, d, at, rz, a, b, seed) => mottle(chip(box(w, h, d, hi ? 2 : 1, hi ? 2 : 1, hi ? 2 : 1).rotateZ(rz).translate(...at), 0.07, seed), a, b, 5, seed);
        // A stuffed bundle: a lumpy faceted sack.
        const sack = (sx, sy, sz, at, rot, a, b, seed) => mottle(chip(new THREE.DodecahedronGeometry(1, hi ? 1 : 0).scale(sx, sy, sz)
            .rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...at), 0.05, seed), a, b, 5, seed);
        const loop = (r, y, z, sz, rz = 0) => new THREE.TorusGeometry(r, 0.04, 3, n(14, 7)).rotateX(H).rotateZ(rz).scale(1, 1, sz).translate(0, y, z);
        const arc = (x, y, z, r, sz) => new THREE.TorusGeometry(r, 0.04, 3, n(12, 6), Math.PI).rotateY(H).scale(1, 1, sz).translate(x, y, z);
        const net = mottle(mergeGeos([
            loop(1.1, 0.4, -0.75, 0.66),
            loop(0.98, 1.3, -0.8, 0.62, -0.08),
            loop(0.72, 2.0, -0.7, 0.68, 0.12),
            arc(0.45, 1.25, -0.8, 1.45, 0.6),
            arc(-0.45, 1.25, -0.8, 1.45, 0.6),
            hi ? loop(1.08, 0.9, -0.78, 0.64, 0.05) : null,
            hi ? arc(0, 1.15, -0.8, 1.4, 0.62) : null
        ].filter(Boolean)), C.rope, C.ropeDark, 12, 2);
        const heap = merge([
            sack(0.62, 0.55, 0.6, [-0.45, 0.35, -0.62], [0.1, 0.3, 0.1], C.hazmat, C.hazmatDark, 1),
            sack(0.6, 0.52, 0.58, [0.5, 0.4, -0.62], [0, -0.2, -0.15], C.tarp, C.tarpDark, 2),
            sack(0.55, 0.45, 0.55, [0.02, 0.45, -1.15], [0.2, 0, 0], C.bag, C.bagDark, 3),
            sack(0.7, 0.48, 0.55, [0.05, 1.15, -0.7], [0, 0.4, 0.08], C.duffel, C.duffelDark, 4),
            sack(0.46, 0.42, 0.45, [-0.62, 1.25, -0.9], [0.3, 0.2, -0.2], C.hazmat, C.hazmatDark, 5),
            sack(0.5, 0.4, 0.5, [0.58, 1.35, -1.0], [-0.2, 0.5, 0.1], C.bag, C.bagDark, 6),
            sack(0.52, 0.42, 0.48, [-0.1, 1.9, -0.68], [0.1, -0.3, 0.15], C.tarp, C.tarpDark, 7),
            hi ? sack(0.36, 0.32, 0.38, [0.28, 2.42, -0.78], [0.4, 0.2, 0], C.hazmat, C.hazmatDark, 8) : null,
            // A slab of cardboard and the reflective strip of a hazmat suit across the back.
            mottle(chip(box(1.35, 1.5, 0.08).rotateX(0.14).rotateZ(-0.06).translate(0, 1.15, -1.55), 0.02, 4), C.card, C.cardDark, 7, 3),
            paint(box(1.0, 0.08, 0.06).rotateZ(0.3).translate(-0.3, 0.35, -1.2), C.reflect),
            hi ? paint(cyl(0.13, 0.16, 0.9, 7, true).rotateZ(0.6).translate(1.05, 0.0, -0.3), C.hazmat) : null,
            net
        ]);
        const heapTorn = merge([
            sackBox(1.9, 0.8, 1.15, [0, 0.25, -0.6], 0, C.hazmat, C.hazmatDark, 9),
            paint(box(1.2, 0.5, 0.06).translate(0, 0.5, -1.2), C.socket),
            mottle(mergeGeos([-0.5, 0, 0.5].map((x, i) => chip(box(0.5, 0.65, 0.03).translate(0, -0.3, 0).rotateX(-0.6 - i * 0.2).rotateZ((i - 1) * 0.3).translate(x, 0.75, -1.22), 0.03, i))),
            C.tarp, C.tarpDark, 8, 3),
            mottle(mergeGeos([loop(1.0, 0.3, -0.62, 0.62), arc(0.45, 0.6, -0.62, 0.9, 0.6)]), C.rope, C.ropeDark, 12, 2)
        ]);
        const canister = (r, h, at, rx, rz, hex) => merge([
            paint(cyl(r, r, h, 9).rotateX(rx).rotateZ(rz).translate(...at), hex),
            paint(mergeGeos([
                cyl(r * 0.7, r * 0.75, 0.06, 6).translate(0, h / 2 + 0.03, 0),
                lo ? null : cyl(r * 1.04, r * 1.04, 0.05, 9, true).translate(0, h * 0.18, 0)
            ].filter(Boolean)).rotateX(rx).rotateZ(rz).translate(...at), C.steel)
        ]);
        const pipe = (at, rx, rz, hex, len = 1.2) => paint(cyl(0.05, 0.05, len, 6).rotateX(rx).rotateZ(rz).translate(...at), hex);
        const junkA = merge([
            // An oil drum strapped to the side.
            mottle(cyl(0.34, 0.34, 0.9, 10).rotateZ(0.12).translate(1.25, 0.5, -0.7), C.drum, C.rust, 7, 1),
            paint(mergeGeos([cyl(0.35, 0.35, 0.05, 10, true).translate(0, 0.22, 0), cyl(0.35, 0.35, 0.05, 10, true).translate(0, -0.22, 0)]).rotateZ(0.12).translate(1.25, 0.5, -0.7), C.steel),
            canister(0.15, 0.6, [-1.15, 0.4, -0.35], 0.1, 0.15, C.red),
            canister(0.13, 0.55, [0.75, 1.6, -1.25], H, 0.2, C.green),
            pipe([-0.4, 2.75, -0.5], -0.3, 0.35, C.steel),
            pipe([0.3, 2.95, -0.75], -0.5, -0.1, C.rust, 1.3),
            pipe([0.7, 2.35, -0.3], 0.1, -0.7, C.steel),
            hi ? pipe([-0.8, 1.95, -1.05], 0.5, 0.6, C.rust, 1.0) : null,
            paint(new THREE.TorusGeometry(0.1, 0.022, 3, n(8, 5)).rotateX(-0.5).translate(0.3, 3.55, -1.04), C.red),
            // A dented street sign roped to the back.
            merge([paint(box(0.95, 0.62, 0.04).rotateX(0.15).rotateZ(0.2).translate(0.05, 1.15, -1.34), C.sign), paint(box(0.85, 0.1, 0.045).rotateX(0.15).rotateZ(0.2).translate(0.05, 1.25, -1.35), C.cone)])
        ]);
        const mask = (at, ry, rx, crack) => merge([
            paint(new THREE.SphereGeometry(0.24, n(8, 5), n(6, 4)).scale(1, 1.12, 1.05), C.olive),
            paint(mergeGeos([0.1, -0.1].map(sx => cyl(0.075, 0.075, 0.04, 6).rotateX(H).translate(sx, 0.04, 0.22))), C.lens),
            crack ? paint(box(0.13, 0.012, 0.012).rotateZ(0.6).translate(0.1, 0.04, 0.245), C.crack) : null,
            paint(cyl(0.075, 0.085, 0.13, 6).rotateX(H).translate(0, -0.12, 0.25), C.steel),
            hi ? paint(cyl(0.245, 0.245, 0.05, 8, true).translate(0, -0.05, 0), C.rubber) : null
        ]).rotateX(rx).rotateY(ry).translate(...at);
        const junkB = merge([
            mask([0.95, 1.2, -0.3], H, 0.1, true),
            mask([-0.5, 2.85, -0.8], Math.PI, -0.9, false),
            hi ? mask([0.35, 0.0, -1.32], Math.PI, 0.3, true) : null,
            // A hard hat on top of the pile.
            paint(mergeGeos([new THREE.SphereGeometry(0.24, n(8, 5), n(4, 3), 0, TAU, 0, H).scale(1, 0.8, 1.1), cyl(0.3, 0.3, 0.03, 8).translate(0, 0.01, 0.05)]).rotateZ(-0.3).translate(0.45, 2.72, -0.35), C.hat)
        ]);
        const junkC = merge([
            mottle(mergeGeos([
                chip(box(0.72, 0.6, 0.6).rotateY(0.3).translate(-0.78, 1.6, -0.95), 0.02, 3),
                box(1.0, 0.12, 0.05).rotateZ(0.6).translate(0.55, 2.4, -1.0),
                box(0.85, 0.11, 0.05).rotateZ(-0.35).rotateY(0.4).translate(-0.3, 2.85, -0.2),
                hi ? box(0.75, 0.1, 0.05).rotateZ(1.2).translate(-0.9, 0.3, -1.05) : null
            ].filter(Boolean)), C.wood, C.woodDark, 11, 1),
            // A car tyre on its side, a traffic cone sticking out of the top.
            paint(new THREE.TorusGeometry(0.33, 0.12, n(6, 4), n(14, 7)).rotateY(H).translate(-1.22, 0.85, -0.8), C.rubber),
            paint(new THREE.ConeGeometry(0.2, 0.62, n(8, 4), 1, true).rotateZ(0.35).rotateX(-0.25).translate(0.1, 3.05, -0.4), C.cone),
            paint(new THREE.CylinderGeometry(0.125, 0.15, 0.1, n(8, 4), 1, true).rotateZ(0.35).rotateX(-0.25).translate(0.13, 3.02, -0.41), C.white)
        ]);
        // Junk dangling on ropes: each on its own pivot (rope from the pivot down, item at the end).
        const hang = (len, item) => merge([paint(box(0.035, len, 0.035).translate(0, -len / 2, 0), C.rope), item.translate(0, -len, 0)]);
        const dangles = [
            hang(0.5, mask([0, -0.22, 0], H, 0, false)),
            hang(0.4, merge([
                paint(mergeGeos([box(0.18, 0.04, 0.18).translate(0, -0.02, 0), box(0.18, 0.04, 0.18).translate(0, -0.3, 0),
                    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => box(0.025, 0.28, 0.025).translate(x * 0.08, -0.16, z * 0.08))]), C.rust),
                paint(box(0.12, 0.2, 0.12).translate(0, -0.16, 0), 0xd6c27a)
            ])),
            hang(0.35, merge([paint(cyl(0.17, 0.14, 0.2, 8).translate(0, -0.12, 0), C.steel), paint(new THREE.TorusGeometry(0.15, 0.015, 3, 8, Math.PI).translate(0, 0, 0), C.steel)])),
            hang(0.45, canister(0.1, 0.32, [0, -0.16, 0], 0, 0, C.red))
        ];

        // ---- items it pulls out (held in the right hand, and thrown): a main piece and a
        // glowing piece in the item's colour.
        const surf = (seed, r, count, make) => {
            const q = CaplingKit.prng(seed);
            const out = [];
            for (let i = 0; i < count; i++) {
                const d = new V(q() - 0.5, q() - 0.5, q() - 0.5).normalize();
                out.push(make(d.multiplyScalar(r), d, q));
            }
            return mergeGeos(out);
        };
        const item = {
            spore: mottle(chip(new THREE.IcosahedronGeometry(0.32, lo ? 0 : 1), 0.02, 2), 0xd8cfaa, 0xa89a70, 9, 0.5),
            sporeG: surf(81, 0.31, lo ? 5 : 9, p => new THREE.OctahedronGeometry(0.045).translate(p.x, p.y, p.z)),
            slime: paint(mergeGeos([0, 1.6, 3.3, 4.7].map((a, i) => new THREE.ConeGeometry(0.06, 0.2 + i * 0.03, 4, 1, true)
                .rotateX(Math.PI).translate(Math.sin(a) * 0.15, -0.3, Math.cos(a) * 0.15))), 0x1f7a35),
            slimeG: chip(new THREE.IcosahedronGeometry(0.28, lo ? 0 : 1), 0.04, 5),
            gas: merge([
                paint(cyl(0.15, 0.15, 0.55, 10), 0x584a6e),
                paint(mergeGeos([
                    cyl(0.155, 0.155, 0.04, 10).translate(0, 0.26, 0), cyl(0.155, 0.155, 0.04, 10).translate(0, -0.26, 0),
                    cyl(0.04, 0.05, 0.12, 6).translate(0, 0.33, 0)
                ]), C.steel),
                paint(mergeGeos([cyl(0.153, 0.153, 0.05, 10, true).translate(0, 0.14, 0), cyl(0.153, 0.153, 0.05, 10, true).translate(0, -0.14, 0)]), C.hazmat)
            ]),
            gasG: mergeGeos([cyl(0.158, 0.158, 0.05, 10, true), box(0.06, 0.04, 0.04).translate(0, 0.4, 0)]),
            rock: mottle(chip(new THREE.DodecahedronGeometry(0.42, 0), 0.05, 3), 0x77716a, 0x4f4b46, 5, 1),
            rockG: surf(83, 0.39, lo ? 3 : 5, (p, d) => box(0.035, 0.32, 0.03)
                .applyMatrix4(new THREE.Matrix4().lookAt(new V(), d, new V(0, 1, 0))).translate(p.x, p.y, p.z)),
            log: merge([
                mottle(chip(cyl(0.22, 0.26, 1.35, 8).rotateZ(H), 0.025, 4), 0x5a4129, 0x3d2c1b, 13, 2),
                paint(mergeGeos([cyl(0.2, 0.2, 0.02, 8).rotateZ(H).translate(0.68, 0, 0), cyl(0.23, 0.23, 0.02, 8).rotateZ(H).translate(-0.68, 0, 0)]), 0xa07a4e),
                paint(cyl(0.05, 0.08, 0.3, 5).rotateZ(-0.6).translate(0.25, 0.28, 0), 0x5a4129)
            ]),
            logG: mergeGeos([-0.35, 0.05, 0.4].map((x, i) => new THREE.CylinderGeometry(0.15 - i * 0.02, 0.15 - i * 0.02, 0.04, n(8, 4), 1, false, 0, Math.PI)
                .rotateY(i * 2.1).translate(x, 0.05 + i * 0.04, 0.2 * (i % 2 ? -1 : 1)))),
            heal: merge([
                paint(cyl(0.07, 0.09, 0.34, 6).translate(0, -0.13, 0), 0xeae2cc),
                paint(new THREE.SphereGeometry(0.25, n(10, 6), n(5, 3), 0, TAU, 0, H).scale(1, 0.6, 1).translate(0, 0.04, 0), 0xb03c7a)
            ]),
            healG: mergeGeos([
                new THREE.CircleGeometry(0.24, n(10, 6)).rotateX(H).translate(0, 0.035, 0),
                ...[[0.1, 0.17, 0.05], [-0.12, 0.15, -0.03], [0.02, 0.19, -0.12], [-0.05, 0.12, 0.17], [0.16, 0.1, -0.1]]
                    .map(([x, y, z]) => new THREE.SphereGeometry(0.035, 5, 3).translate(x, y, z))
            ])
        };

        // A rusty bear trap: a base plate with a hinge bar and a pressure pad (glows when armed), and
        // two toothed half-ring jaws hinged across the middle (`trapJaw`, +z half; the other is the
        // same piece turned round).
        const trapBase = merge([
            mottle(cyl(0.34, 0.37, 0.05, 10).translate(0, 0.025, 0), C.steel, C.rust, 9, 2),
            paint(mergeGeos([box(0.78, 0.05, 0.07).translate(0, 0.06, 0), ...[0.36, -0.36].map(x => cyl(0.05, 0.05, 0.1, 6).rotateX(H).translate(x, 0.06, 0))]), C.rust)
        ]);
        const trapJaw = merge([
            mottle(new THREE.TorusGeometry(0.33, 0.035, 3, n(10, 6), Math.PI).rotateX(-H).translate(0, 0.05, 0), C.steel, C.rust, 11, 3),
            paint(mergeGeos([0.35, 0.8, 1.25, 1.7, 2.15, 2.6].slice(0, hi ? 6 : 4).map(a => new THREE.ConeGeometry(0.035, 0.11, 4, 1, true)
                .translate(0, 0.1, 0).translate(Math.cos(a) * 0.33, 0.04, Math.sin(a) * 0.33))), C.steel)
        ]);
        const trapPad = cyl(0.12, 0.12, 0.035, 8).translate(0, 0.07, 0);
        // In the hand: three closed traps chained together.
        const oneTrap = () => merge([trapBase.clone(), trapJaw.clone().rotateX(-1.45), trapJaw.clone().rotateY(Math.PI).rotateX(1.45)]);
        item.trap = merge([0, 1, 2].map(i => oneTrap().rotateZ(H).rotateY(i * 0.9).translate((i - 1) * 0.16, (i - 1) * 0.12, 0)));
        item.trapG = mergeGeos([0, 1, 2].map(i => trapPad.clone().rotateZ(H).rotateY(i * 0.9).translate((i - 1) * 0.16, (i - 1) * 0.12, 0)));

        const geo = {
            trapBase, trapJaw, trapPad,
            torso: merge([torsoShell, this.tufts(mane, sides), bracketGeo, paint(mergeGeos(sockets), C.socket), ropeGeo]),
            eyes: mergeGeos(eyes),
            pelvis, upper, fore, thigh, shin, foot, palm, fingA, fingB,
            heap, heapTorn, junkA, junkB, junkC,
            dangle0: dangles[0], dangle1: dangles[1], dangle2: dangles[2], dangle3: dangles[3],
            // Bits that rattle out while it rummages and spill when the pile rips.
            bitScrap: paint(chip(box(0.24, 0.17, 0.03), 0.02), C.hazmat),
            bitTarp: paint(chip(box(0.3, 0.2, 0.03), 0.02, 2), C.tarp),
            bitBolt: paint(cyl(0.03, 0.03, 0.14, 5), C.steel),
            bitCan: paint(cyl(0.06, 0.06, 0.16, 6), C.red),
            bitPlank: paint(box(0.5, 0.08, 0.05), C.wood),
            bitShard: mottle(chip(new THREE.TetrahedronGeometry(0.13), 0.02), 0x77716a, 0x4f4b46, 5),
            bitSplinter: paint(box(0.32, 0.05, 0.05), 0x6a4d31)
        };
        for (const key of HM_ITEM_KEYS) {
            geo['item_' + key] = item[key];
            geo['item_' + key + 'G'] = item[key + 'G'];
        }
        for (const key in geo) {
            geo[key].userData.hmKey = key;
        }
        return geo;
    },

    // A held or thrown copy of an item (shared geometry and materials), a bit bigger than life so
    // it reads from across the room.
    itemMesh(key) {
        this.build();
        const g = new THREE.Group();
        g.scale.setScalar(1.3);
        g.add(new THREE.Mesh(this.geo['item_' + key], this.mat[HM_ITEM_MAT[key]]));
        g.add(new THREE.Mesh(this.geo['item_' + key + 'G'], this.mat.glow[key]));
        return g;
    },

    // A bear trap on its own: base, two jaws on hinges (`userData.jaws`, rotation.x closes them) and
    // the pressure pad (`userData.pad`, glows while armed).
    trapMesh(closed) {
        this.build();
        const G = this.geo;
        const M = this.mat;
        const g = new THREE.Group();
        g.add(new THREE.Mesh(G.trapBase, M.shell));
        const a = new THREE.Mesh(G.trapJaw, M.shell);
        const b = new THREE.Mesh(G.trapJaw, M.shell);
        b.rotation.order = 'YXZ';
        b.rotation.y = Math.PI;
        a.position.y = b.position.y = 0.05;
        const pad = new THREE.Mesh(G.trapPad, M.glow.trap);
        g.add(a, b, pad);
        g.userData.jaws = [a, b];
        g.userData.pad = pad;
        this.closeTrap(g, closed ? 1 : 0);
        return g;
    },

    closeTrap(g, c) {
        const [a, b] = g.userData.jaws;
        a.rotation.x = -1.45 * c;
        b.rotation.x = 1.45 * c;
    },

    // Cosmetic junk: a small piece flying out of the pile, or rock shards and splinters.
    bit(key, at, vel, life = 1.6) {
        const m = new THREE.Mesh(this.geo[key], key === 'bitBolt' || key === 'bitCan' ? this.mat.shell : this.mat.matte);
        m.position.copy(at);
        m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        Enemies.detach(m, vel, life);
        return m;
    },

    spill(at, count, speed, keys) {
        for (let i = 0; i < count; i++) {
            if (DETAIL.skip()) {
                continue;
            }
            const a = Math.random() * Math.PI * 2;
            const s = speed * (0.4 + Math.random() * 0.6);
            _hdv2.set(Math.cos(a) * s, 1.5 + Math.random() * 2.5, Math.sin(a) * s);
            this.bit(keys[Math.floor(Math.random() * keys.length)], at, _hdv2, 2 + Math.random() * 2);
        }
    }
};

const HM_BITS = ['bitScrap', 'bitTarp', 'bitBolt', 'bitCan', 'bitPlank'];
// Where the dangling junk hangs from, in the pack joint's space.
const HM_DANGLES = [[1.18, 1.85, -0.45], [-1.12, 2.15, -0.4], [0.45, -0.1, -1.25], [-0.55, 0.95, -1.36]];

class Hoardmane extends Enemy {
    constructor(def, x, y, z) {
        super(def, x, y, z);
        HoardmaneKit.build();
        Sfx.preload(Sfx.group('hm-'));
        const C = CONFIG.hoardmane;
        this.parts = [];
        this.flashList = [];
        this.flashT = 0;
        this.packMax = C.packPool;
        this.packHp = C.packPool;
        this.ripped = false;
        this.rage = false;
        this.ripple = 0;
        this.rippleV = 0;
        this.lastDmg = 0;
        this.lastHeavy = false;
        // Sitting until it notices someone (`crouch` is how far down it sits; it reaches guests
        // through the snapshot's crouch field).
        this.crouch = this.crouchTarget = 1;
        // Cosmetic only, so Math.random.
        this.phase = Math.random() * Math.PI * 2;
        this.seed = Math.random() * 100;
        this.animAcc = 0;
        this.posed = false;
        this.fxFor = null;
        this.fxMask = 0;
        this.stepSide = 0;
        this.itemShown = null;
        // The pile's sway and the dangling junk: springs, cosmetic.
        this.sw = { x: 0, z: 0, vx: 0, vz: 0 };
        this.dang = HM_DANGLES.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 }));
        this.prevVel = new THREE.Vector3();
        // Host brain state.
        this.digT = 0;
        this.lostT = 0;
        this.goalT = 0;
        this.fleeing = false;
        this.fleeT = 0;
        this.panicT = -1e9;
        this.panicBy = null;
        this.held = [];
        this.thrown = [];
        // The deck of attacks still to come this round, and the cooldowns outside it.
        this.bag = [];
        this.caplingCd = 0;
        this.healCd = 0;
        this.aimNote = '';
        this.dying = null;
        this.pt = hoardPose();
        this.pc = hoardPose();
        // It never leaps, vaults or climbs.
        this.cd.leap = 1e9;
        this.buildModel();
    }

    buildModel() {
        const G = HoardmaneKit.geo;
        const M = HoardmaneKit.mat;
        const J = this.j = {};
        const joint = (parent, x = 0, y = 0, z = 0) => {
            const o = new THREE.Object3D();
            o.position.set(x, y, z);
            parent.add(o);
            return o;
        };
        const add = (key, mat, parent, part) => {
            const m = new THREE.Mesh(G[key], mat);
            m.userData.base = mat;
            if (part) {
                m.userData.part = part;
                part.id = this.parts.length;
                this.parts.push(m);
            }
            parent.add(m);
            return m;
        };
        const limb = () => ({ zone: 'limb', mult: this.def.brain.limbMult });
        const pack = () => ({ zone: 'pack', mult: 1 });

        const hips = J.hips = joint(this.root, 0, HM.thigh + HM.shin + HM.foot, 0);
        const spine = J.spine = joint(hips, 0, HM.spine, 0);
        // Part 0 must exist: the hammer slam falls back to `partById(0)` at point-blank range.
        this.torso = add('torso', M.matte, spine, { zone: 'body', mult: 1 });
        add('pelvis', M.matte, hips, { zone: 'body', mult: 1 });
        add('eyes', M.eye, spine, { zone: 'body', mult: 1 });

        // The pile: the weak point. A sway joint carries it, so it can shake and lurch.
        J.packSway = joint(spine, 0, HM.packY, HM.packZ);
        J.pack = joint(J.packSway);
        J.pack.scale.setScalar(HM.packScale);
        J.packSway.rotation.x = HM.packTilt;
        this.heap = add('heap', M.matte, J.pack, pack());
        this.junkMeshes = [add('junkA', M.shell, J.pack, pack()), add('junkB', M.shell, J.pack, pack()), add('junkC', M.matte, J.pack, pack())];
        J.dangles = HM_DANGLES.map((p, i) => {
            const pv = joint(J.pack, p[0], p[1], p[2]);
            this.junkMeshes.push(add('dangle' + i, i === 0 ? M.shell : i === 1 ? M.matte : M.shell, pv, pack()));
            return pv;
        });

        J.legs = [];
        for (let s = 0; s < 2; s++) {
            const sg = s ? -1 : 1;
            const hip = joint(hips, HM.legX * sg, 0, 0);
            add('thigh', M.matte, hip, limb());
            const knee = joint(hip, 0, -HM.thigh, 0);
            add('shin', M.matte, knee, limb());
            const ankle = joint(knee, 0, -HM.shin, 0);
            add('foot', M.matte, ankle, limb());
            J.legs.push({ hip, knee, ankle });
        }

        J.arms = [];
        for (let s = 0; s < 2; s++) {
            const sg = s ? -1 : 1;
            const sh = joint(spine, HM.shX * sg, HM.shY, HM.shZ);
            sh.rotation.order = 'YXZ';
            add('upper', M.matte, sh, limb());
            const elb = joint(sh, 0, -HM.upper, 0);
            add('fore', M.matte, elb, limb());
            const wr = joint(elb, 0, -HM.fore, 0);
            // The hand, turned so the palm faces the body and the thumb points forward; the
            // fingers curl in toward the palm (local +z).
            const hj = joint(wr);
            hj.rotation.y = -sg * Math.PI / 2;
            const hand = add('palm', M.matte, hj, limb());
            const fingers = [];
            for (const [x, z, splay] of HM.fingers) {
                const a = joint(hj, x, -0.36, z);
                a.rotation.z = splay;
                add('fingA', M.matte, a, limb());
                const b = joint(a, 0, -0.27, 0);
                add('fingB', M.matte, b, limb());
                fingers.push({ a, b });
            }
            // The thumb, at the front, splayed out and turned toward the palm.
            const ta = joint(hj, 0.25 * sg, -0.14, 0.08);
            ta.rotation.set(-0.45, 0, 0.6 * sg);
            add('fingA', M.matte, ta, limb());
            const tb = joint(ta, 0, -0.27, 0);
            add('fingB', M.matte, tb, limb());
            const hold = joint(hj, 0, -0.52, 0.3);
            J.arms.push({ sh, elb, wr, hold, hand, fingers, thumb: { a: ta, b: tb } });
        }

        // Items, in the right hand, hidden until it pulls one out. A hit on one counts as the hand.
        this.items = {};
        const hold = J.arms[1].hold;
        for (const key of HM_ITEM_KEYS) {
            const g = HoardmaneKit.itemMesh(key);
            g.visible = false;
            g.userData.part = J.arms[1].hand.userData.part;
            hold.add(g);
            this.items[key] = g;
        }
    }

    partById(id) {
        const m = this.parts[id];
        return m ? { part: m.userData.part || { zone: 'pack', mult: 1, id }, mesh: m } : null;
    }

    // Where a held item (or the held Caplings) is: in front of the right palm.
    holdPoint(out) {
        return this.j.arms[1].hold.getWorldPosition(out);
    }

    // No mood colours: the eyes always look the same.
    setMood() {}

    debugText(now) {
        const T = this.target;
        const a = this.action;
        const d = T ? Math.hypot(T.pos.x - this.pos.x, T.pos.z - this.pos.z) : 0;
        const act = a ? `${a.name}${a.item ? ' ' + (a.variant || a.item) + (a.n ? ' x' + a.n : '') : ''} ${a.t.toFixed(1)}/${(a.dur || 0).toFixed(1)}s` : 'none';
        return [
            `HOARDMANE #${this.id}  ${this.intent}${this.rage ? '  [BERSERK]' : ''}${this.fleeing ? '  [FLEEING]' : ''}` +
                `   target ${T ? (T.name || T.id) + ' ' + d.toFixed(1) + 'm' : 'none'}`,
            `> ${this.thought}`,
            `hp ${Math.ceil(this.hp)}/${this.maxHp}  pack ${this.ripped ? 'RIPPED' : Math.ceil(this.packHp) + '/' + this.packMax}` +
                `${this.aimNote ? '  aim: ' + this.aimNote : ''}`,
            `${this.puppet ? '' : 'deck: ' + (this.bag.length ? this.bag.join(' ') : '(new round)') + '   caplings ' + (Enemies.time < this.caplingCd ? (this.caplingCd - Enemies.time).toFixed(0) + 's' : 'ready')}`,
            `attack: ${act}   ${this.puppet ? '' : 'next dig ' + (this.engaged && !this.ripped ? Math.max(0, this.digT).toFixed(1) + 's' : '-') + '   '}` +
                `${this.seesPlayer ? 'SEES TARGET' : 'no sight'}   swipe ${this.cool('swipe') ? 'ready' : this.cd.swipe.toFixed(1) + 's'}`
        ].join('\n');
    }

    // ---- damage

    // Hits from in front land on the thick hide. "In front" is where the shooter stands, so guest
    // shots are judged by the host from the guest's position it already has.
    fromFront(shot) {
        const by = (shot && shot.by) || Players.local;
        const from = by ? by.pos : shot && shot.origin;
        if (!from) {
            return false;
        }
        const dx = from.x - this.pos.x;
        const dz = from.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.01) {
            return true;
        }
        return (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / d > Math.cos((this.def.tune || CONFIG.hoardmane).frontArc * Math.PI / 180);
    }

    // One hit on one part. Returns the hit kind; the health it costs is left in `lastDmg`.
    hitPart(amount, part, hit, dir, shot, quiet) {
        const C = this.def.tune || CONFIG.hoardmane;
        const fx = Enemies.fx;
        const zone = part ? part.zone : 'body';
        let dmg;
        let kind;
        if (zone === 'pack') {
            dmg = amount * C.packMult;
            kind = 'crit';
            fx.burst(hit.point, quiet ? 2 : 5, HoardmaneKit.scrap, 3, 0.45, { grav: 8 });
            // `packLocked`: the Hoard King's pack cannot be torn off before its last phase.
            if (!this.ripped && !this.packLocked) {
                this.packHp -= dmg;
                this.swKick(0.6);
                if (this.packHp <= 0) {
                    this.packHp = 0;
                    kind = 'break';
                }
            }
        } else {
            const front = this.fromFront(shot);
            dmg = amount * ((part && part.mult) || 1) * (front ? C.frontArmor : 1);
            kind = front ? 'shell' : 'flesh';
            fx.burst(hit.point, quiet ? 2 : front ? 3 : 5, HoardmaneKit.flesh, 2, 0.5, { grav: 3 });
        }
        this.lastPack = zone === 'pack';
        this.netHit(part, hit.point, dir, kind);
        if (kind === 'break') {
            this.rip(dir, false);
        }
        this.lastDmg = dmg;
        return kind;
    }

    takeHit(amount, part, hit, dir, shot) {
        if (this.dead) {
            return null;
        }
        if (shot && shot.by) {
            this.hitBy = shot.by;
            this.hitT = Enemies.time;
        }
        this.lastHeavy = !!shot && shot.weapon === 'sniper';
        const kind = this.hitPart(amount, part, hit, dir, shot, false);
        this.flashMesh(hit.object);
        this.hp -= this.absorb(this.lastDmg);
        this.kick(Math.min(0.5, 0.06 + this.lastDmg * 0.004), dir);
        if (this.hp <= 0) {
            this.die(dir);
            return 'kill';
        }
        this.mind.onHurt(this, { dmg: this.lastDmg, by: shot && shot.by, pack: this.lastPack }, Enemies.time);
        return kind;
    }

    takeBlast(hits, shot) {
        if (this.dead) {
            return null;
        }
        if (shot.by) {
            this.hitBy = shot.by;
            this.hitT = Enemies.time;
        }
        this.lastHeavy = hits.length >= 3;
        const dir = new THREE.Vector3();
        for (const h of hits) {
            dir.add(h.dir);
        }
        dir.normalize();
        const rank = { shell: 1, flesh: 2, crit: 3, break: 4 };
        let dmg = 0;
        let kind = 'shell';
        let pack = false;
        for (const h of hits) {
            const k = this.hitPart(shot.damage, h.part, h.hit, dir, shot, true);
            dmg += this.lastDmg;
            pack = pack || this.lastPack;
            if (rank[k] > rank[kind]) {
                kind = k;
            }
            this.flashMesh(h.hit.object);
        }
        this.hp -= this.absorb(dmg);
        this.kick(Math.min(0.6, 0.08 + dmg * 0.004), dir);
        if (this.hp <= 0) {
            this.die(dir);
            return 'kill';
        }
        this.mind.onHurt(this, { dmg, by: shot.by, pack }, Enemies.time);
        return kind;
    }

    netHit(part, point, dir, kind) {
        if (!Enemies.record) {
            return;
        }
        const r = v => Math.round(v * 100) / 100;
        Enemies.out.push([
            'h', this.id, part && part.id !== undefined ? part.id : -1, r(point.x), r(point.y), r(point.z), r(dir.x), r(dir.z),
            Math.max(0, HM_HITS.indexOf(kind)), this.ripped ? -1 : Math.round(100 * this.packHp / this.packMax)
        ]);
    }

    // Guests: replay a host hit event.
    showHit(partId, point, dir, kind, packPct) {
        const fx = Enemies.fx;
        const found = this.partById(partId);
        const pack = !!found && found.part.zone === 'pack';
        if (kind === 3) {
            this.rip(dir, false);
        } else if (pack) {
            fx.burst(point, 5, HoardmaneKit.scrap, 3, 0.45, { grav: 8 });
            this.swKick(0.6);
            if (packPct >= 0 && !this.ripped) {
                this.packHp = this.packMax * packPct / 100;
            }
        } else {
            fx.burst(point, kind === 0 ? 3 : 5, HoardmaneKit.flesh, 2, 0.5, { grav: 3 });
        }
        if (found && found.mesh) {
            this.flashMesh(found.mesh);
        }
    }

    // The pile's pool (-1 = ripped), then berserk.
    // How much of a hit's damage it really takes (the Hoard King caps it at its phase floor).
    absorb(d) {
        return d;
    }

    packState() {
        return [this.ripped ? -1 : Math.max(0, Math.round(100 * this.packHp / this.packMax)), this.rage ? 1 : 0];
    }

    applyState(arr) {
        if (arr[0] < 0) {
            if (!this.ripped) {
                this.rip(null, true);
            }
        } else if (!this.ripped) {
            this.packHp = this.packMax * arr[0] / 100;
        }
        this.rage = !!arr[1];
    }

    // Berserk and fleeing ride in the snapshot's flags (bits 64 and 128), next to the base fields.
    packNet() {
        const row = super.packNet();
        row[8] |= (this.rage ? 64 : 0) | (this.fleeing ? 128 : 0);
        return row;
    }

    applyNet(s, i, players) {
        super.applyNet(s, i, players);
        this.rage = !!(s[i + 8] & 64);
        this.fleeing = !!(s[i + 8] & 128);
    }

    scaleHealth(k) {
        super.scaleHealth(k);
        this.packMax = this.packHp = Math.round(this.packMax * k);
    }

    // It barely reacts to being shot: a shiver through the mane and a rattle of the pile.
    kick(k, dir) {
        if (!this.dead) {
            Enemies.emit(['k', this.id, Math.round(k * 100) / 100, Math.round(dir.x * 100) / 100, Math.round(dir.z * 100) / 100]);
        }
        this.rippleV += k * 6;
        this.swKick(k * 0.5);
    }

    // A jolt to the pile's sway spring (cosmetic).
    swKick(k) {
        this.sw.vx += (Math.random() - 0.3) * k * 3;
        this.sw.vz += (Math.random() - 0.5) * k * 3;
    }

    // Far too heavy to be thrown around (hammer slams and swipes still hurt it).
    launch() {}

    // Only the pile flashes when hit, so you can tell you found the weak spot.
    flashMesh(m) {
        const M = HoardmaneKit.mat;
        if (!m || !m.isMesh || !m.userData.base || m.parent === Enemies.junk || !m.userData.part || m.userData.part.zone !== 'pack') {
            return;
        }
        if (m.material !== M.flash) {
            m.material = M.flash;
            this.flashList.push(m);
        }
        this.flashT = 0.06;
    }

    unflash() {
        for (const m of this.flashList) {
            m.material = m.userData.base;
        }
        this.flashList.length = 0;
    }

    // The pile rips open: the junk spills onto the floor and what is left is a torn, empty heap.
    // `quiet`: a guest joining after it happened, so nothing flies.
    rip(dir, quiet) {
        if (this.ripped) {
            return;
        }
        this.ripped = true;
        this.packHp = 0;
        this.unflash();
        this.heap.geometry = HoardmaneKit.geo.heapTorn;
        this.root.updateMatrixWorld(true);
        const at = this.heap.getWorldPosition(new THREE.Vector3());
        at.y += 1;
        const back = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        for (const m of this.junkMeshes) {
            m.userData.part = null;
            if (quiet || DETAIL.deathFx === 'simple') {
                if (m.parent) {
                    m.parent.remove(m);
                }
                continue;
            }
            Enemies.detach(m, new THREE.Vector3(
                back.x * (2 + Math.random() * 2.5) + (Math.random() - 0.5) * 4, 2 + Math.random() * 3, back.z * (2 + Math.random() * 2.5) + (Math.random() - 0.5) * 4
            ), 5 + Math.random() * 2);
        }
        if (quiet) {
            return;
        }
        HoardmaneKit.spill(at, DETAIL.deathFx === 'simple' ? 6 : 20, 4.5, HM_BITS);
        this.snd('rip', at);
        Enemies.fx.burst(at, 34, HoardmaneKit.scrap, 4, 0.7, { grav: 6 });
        Enemies.fx.burst(at, 20, HoardmaneKit.tarp, 3.5, 0.7, { grav: 6 });
        Enemies.fx.burst(at, 22, HoardmaneKit.dust, 3, 0.9, { up: 0.5, grav: 1, drag: 2 });
        Enemies.shake(0.5, this.pos);
        if (!this.puppet && this.mind) {
            this.mind.onRip(this, Enemies.time);
        }
    }

    // ---- death: it topples backward onto its pile, which crunches under it. It drops nothing.

    die(dir) {
        const r = v => Math.round(v * 100) / 100;
        Enemies.emit(['d', this.id, r(dir.x), r(dir.y), r(dir.z), this.lastHeavy ? 1 : 0]);
        if (this.mind) {
            this.mind.died(this, Enemies.time);
        }
        this.unflash();
        this.showItem(null);
        Enemies.kill(this);
        const simple = DETAIL.deathFx === 'simple';
        const eye = HoardmaneKit.mat.eye.clone();
        for (const m of this.parts) {
            if (m.userData.base === HoardmaneKit.mat.eye) {
                m.material = m.userData.base = eye;
            }
        }
        this.dying = { t: 0, eye, simple, crunched: false, side: Math.random() < 0.5 ? 1 : -1 };
        this.action = { name: 'dying', t: 0, lock: true };
        this.want.set(0, 0, 0);
        this.wantS.set(0, 0, 0);
        this.vel.x *= 0.2;
        this.vel.z *= 0.2;
        _hdv.set(this.pos.x, this.pos.y + 2.4, this.pos.z);
        Enemies.fx.burst(_hdv, simple ? 12 : 26, HoardmaneKit.flesh, 3, 0.8, { up: 0.5, grav: 2 });
        Enemies.shake(0.25, this.pos);
        this.snd('growl');
    }

    // Its body hitting the floor when it dies.
    landSound(at) {
        Sfx.at('boom', at);
        if (!this.ripped) {
            this.snd('clatter', at);
        }
    }

    updateDying(dt, now) {
        const d = this.dying;
        const t = (d.t += dt);
        this.want.set(0, 0, 0);
        if (this.onGround) {
            this.locomote(dt);
        }
        this.physics(dt);
        this.visY = this.onGround ? this.visY + (this.pos.y - this.visY) * (1 - Math.exp(-16 * dt)) : this.pos.y;
        // A stagger back, then the fall picks up speed until the pile hits the floor and gives.
        const sway = hmEase(t / 0.4);
        const f = clamp01((t - 0.3) / 1.0);
        const fall = f * f;
        const crunch = hmEase((t - 1.3) / 0.25);
        const sink = hmEase((t - 4) / 1.4);
        const J = this.j;
        const root = this.root;
        root.rotation.order = 'YXZ';
        root.rotation.set(-0.12 * sway - 0.62 * fall - 0.3 * crunch, this.yaw, d.side * 0.08 * fall);
        root.position.set(this.pos.x, this.visY + 0.3 * fall - 1.8 * sink, this.pos.z);
        J.pack.scale.set(1 + 0.18 * crunch, 1 - 0.32 * crunch, 1 - 0.5 * crunch).multiplyScalar(this.packS || HM.packScale);
        J.spine.rotation.set(0.34 * (1 - fall) - 0.25 * fall, 0, 0);
        for (let i = 0; i < 2; i++) {
            const sg = i ? -1 : 1;
            const L = J.legs[i];
            L.hip.rotation.set(-0.2 - 0.9 * fall + 0.2 * crunch, 0, 0);
            L.knee.rotation.x = 0.4 + 0.5 * fall;
            L.ankle.rotation.x = 0.3 * fall;
            const A = J.arms[i];
            A.sh.rotation.set(-0.3 - 1.6 * fall, -sg * 0.2 * fall, sg * (0.25 + 0.9 * fall - 0.3 * crunch));
            A.elb.rotation.x = -0.4 - 0.4 * sway;
            A.wr.rotation.x = 0.3;
            this.curl(A, 0.3 + 0.6 * sway * (1 - fall));
        }
        if (crunch > 0.05 && !d.crunched) {
            d.crunched = true;
            const at = J.pack.getWorldPosition(new THREE.Vector3());
            at.y = this.visY + 0.3;
            Enemies.fx.burst(at, d.simple ? 10 : 30, HoardmaneKit.dust, 3.5, 1, { up: 0.5, grav: 1, drag: 2.2 });
            Enemies.fx.burst(at, d.simple ? 6 : 16, HoardmaneKit.scrap, 3, 0.8, { up: 0.4, grav: 4 });
            if (!d.simple) {
                HoardmaneKit.spill(at, this.ripped ? 6 : 16, 3.5, HM_BITS);
            }
            Enemies.shake(0.7, this.pos);
            this.landSound(at);
        }
        d.eye.color.copy(HoardmaneKit.eyeColor).multiplyScalar(Math.max(0, 1 - t / 2.2) * (Math.random() < 0.15 ? 0.4 : 1));
        if (t >= 5.5) {
            d.eye.dispose();
            return true;
        }
        return false;
    }

    // ---- per frame

    update(dt, now) {
        this.posed = false;
        super.update(dt, now);
        // Something in its hand must follow the hand even when nobody is looking at it.
        if (!this.posed && this.mustPose()) {
            this.animate(dt, now);
        }
        this.settle(dt, now);
    }

    puppetUpdate(dt, now) {
        this.posed = false;
        super.puppetUpdate(dt, now);
        if (!this.posed && this.mustPose()) {
            this.animate(dt, now);
        }
        this.settle(dt, now);
    }

    mustPose() {
        const a = this.action;
        return this.held.length > 0 || (!!a && !!a.item);
    }

    // Never jumps: steps and ramps only (its nav grid already keeps it on the floor).
    jumpUp() {
        this.stop();
    }

    dropOff() {
        return false;
    }

    unstick() {
        this.vel.x += (Rng.ai() - 0.5) * 1.5;
        this.vel.z += (Rng.ai() - 0.5) * 1.5;
        this.path = null;
    }

    // Walks to a point on the mind's wide nav grid (room for its body, floor only).
    walkTo(x, z, speed, now, keepFace) {
        const g = this.mind.grid();
        let goal = g.cell(x, z);
        if (g.blocked[goal]) {
            goal = g.nearest(x, z, i => g.open(i), 8);
            if (goal < 0) {
                this.stop();
                return;
            }
        }
        let here = g.cell(this.pos.x, this.pos.z);
        if (g.blocked[here]) {
            const h2 = g.nearest(this.pos.x, this.pos.z, i => g.open(i), 3);
            if (h2 >= 0) {
                here = h2;
            }
        }
        if (here === goal || g.straight(here, goal)) {
            this.path = null;
            this.dbgCells = null;
            this.steer(g.cx(goal), g.cz(goal), speed, !keepFace);
            return;
        }
        if ((!this.path || now > this.pathT || this.goalCell !== goal) && Enemies.pathBudget > 0) {
            Enemies.pathBudget--;
            // The whole grid: the way up a ledge can be the stairs at its far end.
            this.path = g.path(here, goal, g.n);
            this.pathI = 1;
            this.goalCell = goal;
            this.pathT = now + 1.5 + Rng.ai() * 0.5;
        }
        const p = this.path;
        if (!p || this.pathI >= p.length) {
            this.steer(x, z, speed, !keepFace);
            return;
        }
        while (this.pathI < p.length - 1 && Math.hypot(g.cx(p[this.pathI]) - this.pos.x, g.cz(p[this.pathI]) - this.pos.z) < 0.8) {
            this.pathI++;
        }
        let t = this.pathI;
        for (let k = Math.min(p.length - 1, this.pathI + 8); k > this.pathI; k--) {
            if (g.straight(here, p[k])) {
                t = k;
                break;
            }
        }
        this.dbgCells = p;
        this.dbgI = this.pathI;
        this.steer(g.cx(p[t]), g.cz(p[t]), speed, !keepFace);
    }

    // The held item follows the action, so a puppet shows the same thing at the same moment.
    heldItem() {
        const a = this.action;
        if (!a || !a.item || a.item === 'capling') {
            return null;
        }
        const key = a.variant || a.item;
        if (a.name === 'pull') {
            return a.t > 0.15 ? key : null;
        }
        if (a.name === 'hold') {
            return key;
        }
        if (a.name === 'throw') {
            return a.t < a.release ? key : null;
        }
        if (a.name === 'eat') {
            return a.t < a.bite ? key : null;
        }
        return null;
    }

    showItem(key) {
        if (key === this.itemShown) {
            return;
        }
        this.itemShown = key;
        for (const k in this.items) {
            this.items[k].visible = k === key;
        }
    }

    settle(dt, now) {
        if (this.flashT > 0) {
            this.flashT -= dt;
            if (this.flashT <= 0) {
                this.unflash();
            }
        }
        this.rippleV += (-70 * this.ripple - 9 * this.rippleV) * dt;
        this.ripple += this.rippleV * dt;
        const key = this.heldItem();
        this.showItem(key);
        if (key) {
            this.items[key].rotation.y += dt * 0.8;
        }
        this.beats(this.action, dt, now);
    }

    // Cosmetic moments of each action, played on every client from the replicated action.
    beats(a, dt, now) {
        if (!a) {
            return;
        }
        if (a !== this.fxFor) {
            this.fxFor = a;
            this.fxMask = 0;
        }
        const beat = (bit, at) => {
            if (!(this.fxMask & bit) && a.t >= at) {
                this.fxMask |= bit;
                return true;
            }
            return false;
        };
        const fx = Enemies.fx;
        const near = camera.position.distanceTo(this.pos) < 50;
        if (a.name === 'dig') {
            // Noisy rummaging: the pile heaves and rattles, junk and scraps tumble out, and now
            // and then it tosses aside something it did not want.
            if (beat(8, 0.05)) {
                this.snd('grunt');
            }
            if (near && a.t > 0.2 && a.t < a.dur - 0.2 && Math.random() < dt * 3.5) {
                this.snd('rummage', this.j.pack.getWorldPosition(_hdv));
            }
            if (near && a.t > 0.3 && a.t < a.dur - 0.25 && Math.random() < dt * 4) {
                const at = this.j.pack.localToWorld(_hdv.set((Math.random() - 0.5) * 1.8, 0.5 + Math.random() * 2.2, -0.6 - Math.random() * 0.7));
                _hdv2.set((Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3);
                HoardmaneKit.bit(HM_BITS[Math.floor(Math.random() * HM_BITS.length)], at, _hdv2, 1.5 + Math.random());
                fx.burst(at, 4, HoardmaneKit.dust, 1.5, 0.6, { grav: 1, drag: 2 });
            }
            if (near && (beat(2, a.dur * 0.35) || beat(4, a.dur * 0.7))) {
                // A rejected find, flung over its shoulder.
                const at = this.holdPoint(_hdv);
                _hdv2.set(-Math.sin(this.yaw) * 3 + (Math.random() - 0.5) * 3, 4 + Math.random() * 2, -Math.cos(this.yaw) * 3 + (Math.random() - 0.5) * 3);
                HoardmaneKit.bit(HM_BITS[Math.floor(Math.random() * HM_BITS.length)], at, _hdv2, 2.5);
                this.snd('whoosh', at);
            }
            if (near && Math.random() < dt * 10) {
                const at = this.j.pack.localToWorld(_hdv.set((Math.random() - 0.5) * 1.8, 1 + Math.random() * 2, -0.7));
                fx.emit(at.x, at.y, at.z, (Math.random() - 0.5) * 0.8, 0.8 + Math.random(), (Math.random() - 0.5) * 0.8, HoardmaneKit.scrap, 0.6, 4, 1);
            }
        } else if (a.name === 'pull') {
            if (beat(2, 0.1)) {
                this.snd('grunt');
            }
            if (beat(1, 0.15) && a.item !== 'capling') {
                const at = this.holdPoint(_hdv);
                fx.burst(at, 14, HoardmaneKit.colors[a.variant || a.item], 2.5, 0.6, { grav: 1 });
                fx.burst(at, 6, HoardmaneKit.scrap, 2, 0.5, { grav: 6 });
            }
        } else if (a.name === 'throw') {
            if (beat(2, Math.max(0, a.release - 0.12))) {
                this.snd('grunt');
                this.snd('whoosh', this.holdPoint(_hdv));
            }
            if (beat(1, a.release) && a.item !== 'capling') {
                const at = this.holdPoint(_hdv);
                fx.burst(at, 8, HoardmaneKit.colors[a.variant || a.item], 3, 0.4, { grav: 0.5 });
            }
        } else if (a.name === 'eat') {
            // No mouth: it crushes the mushroom into its chest and soaks the spores up.
            if (beat(1, a.bite)) {
                this.spine().localToWorld(_hdv.set(0, 1.6, 1.2));
                this.snd('squelch', _hdv);
                fx.burst(_hdv, 26, HoardmaneKit.colors.heal, 2.5, 0.9, { up: 1.2, grav: -0.5 });
                CommFX.ring(_hdv, HM_ITEM_COLOR.heal, 2.4, 0.7);
            }
            if (a.t > a.bite && a.t < a.bite + 0.8 && Math.random() < dt * 20) {
                this.spine().localToWorld(_hdv.set((Math.random() - 0.5) * 1.8, 0.6 + Math.random() * 2, 1.0));
                fx.emit(_hdv.x, _hdv.y, _hdv.z, 0, 0.9 + Math.random(), 0, HoardmaneKit.colors.heal, 0.9, -0.5, 1);
            }
        } else if (a.name === 'roar') {
            if (beat(8, 0.1)) {
                this.roarSound(a);
            }
            if (beat(1, 0.25)) {
                this.spine().localToWorld(_hdv.set(0, 1.8, 1.0));
                fx.burst(_hdv, 40, HoardmaneKit.rage, 4, 0.9, { up: 0.6, grav: 1 });
                CommFX.ring(_hdv, 0xff3a2a, 4, 0.9);
                Enemies.shake(0.7, this.pos);
            }
            if (beat(2, 1.15) || beat(4, 1.5)) {
                Enemies.shake(0.35, this.pos);
                this.swKick(1);
            }
        } else if (a.name === 'swipe') {
            if (beat(2, Math.max(0, a.wind - 0.2))) {
                this.snd('grunt');
                this.snd('whoosh', this.j.arms[a.side].hand.getWorldPosition(_hdv));
            }
            if (beat(1, a.wind + 0.05)) {
                this.j.arms[a.side].hand.getWorldPosition(_hdv);
                fx.burst(_hdv, 10, HoardmaneKit.flesh, 4, 0.4, { grav: 2 });
                Enemies.shake(0.3, this.pos);
                this.swKick(1.2);
            }
        } else if (a.name === 'rise') {
            if (beat(2, 0.05)) {
                this.snd('growl');
            }
            if (beat(1, 0.1)) {
                _hdv.set(this.pos.x, this.pos.y + 0.2, this.pos.z);
                fx.burst(_hdv, 14, HoardmaneKit.dust, 2.5, 0.9, { up: 0.2, grav: 1, drag: 2 });
            }
        }
    }

    spine() {
        this.j.spine.updateWorldMatrix(true, false);
        return this.j.spine;
    }

    // One of its sound files (media/audio/sfx): `def.sfx` picks the set ('hm', or 'hk' for the
    // Hoard King's bigger, lower takes; a sound the set lacks comes from 'hm'), `def.earshot`
    // carries it further. A take at random, pitch varied a little. Every client plays its own.
    snd(name, pos) {
        const key = name.toLowerCase();
        const own = (this.def.sfx || 'hm') + '-' + key;
        Sfx.clip(Sfx.files[own] ? own : 'hm-' + key, pos || this.pos, { reach: this.def.earshot || 1, rate: (0.95 + Math.random() * 0.1) * Twists.pitch(), gap: 0.04 });
    }

    // The roar action's sound (the Hoard King plays a recording instead).
    roarSound() {
        this.snd('roar');
    }

    // Batched with vertex colours: three draw calls (matte, shiny, glow) inside a sphere that fits it
    // and its pile.
    syncBatch() {
        const want = Batch.supported();
        if (want && !this.batch) {
            this.batch = new MeshBatch(this.root, { bounds: new THREE.Sphere(new THREE.Vector3(0, 2.4, -0.4), 3.9), colors: true });
        } else if (!want) {
            this.dropBatch();
        }
        if (this.batch) {
            this.batch.sync();
        }
    }

    // Every frame within 22 m of the camera, 30 Hz to 40 m, 15 Hz beyond.
    animate(dt, now) {
        this.animAcc += dt;
        this.posed = true;
        const d = camera.position.distanceTo(this.pos);
        const every = d < 22 ? 0 : d < 40 ? 1 / 30 : 1 / 15;
        if (this.animAcc < every) {
            return;
        }
        const step = Math.min(this.animAcc, 0.1);
        this.animAcc = 0;
        this.drawPose(step, now);
    }

    // Fingers: 0 open, 1 a fist.
    curl(A, g) {
        for (let i = 0; i < A.fingers.length; i++) {
            const f = A.fingers[i];
            f.a.rotation.x = 0.15 - 1.25 * g;
            f.b.rotation.x = -0.1 - 1.4 * g;
        }
        A.thumb.b.rotation.x = -0.2 - 0.9 * g;
    }

    drawPose(dt, now) {
        const P = this.pt;
        const a = this.action;
        const sp = Math.hypot(this.vel.x, this.vel.z);
        const walk = clamp01(sp / 0.35);
        // Above a brisk walk it drops onto its knuckles and gallops (running away, mostly).
        const run = clamp01((sp - 2.2) / 2.6);
        const kk = clamp01(sp / 1.8);
        const sit = clamp01(this.crouch);
        const stand = 1 - sit;
        const hunt = this.engaged ? 1 : 0;
        if (this.onGround) {
            const before = Math.floor(this.phase / Math.PI);
            this.phase += dt * sp * Math.PI / hmLerp(HM.stride, HM.runStride, run);
            // A heavy footfall: dust, a jolt through the pile, and a thud when close.
            if (Math.floor(this.phase / Math.PI) !== before && walk > 0.5) {
                const L = this.j.legs[this.stepSide = 1 - this.stepSide];
                L.ankle.getWorldPosition(_hdv);
                Enemies.fx.burst(_hdv, 3, HoardmaneKit.dust, 1.2, 0.6, { up: 0.2, grav: 1, drag: 2 });
                Enemies.shake(0.07 + 0.05 * run, _hdv);
                this.sw.vx += 0.5 + 0.8 * run;
                this.snd('step', _hdv);
            }
        }
        const s = Math.sin(this.phase);
        const c = Math.cos(this.phase);
        // Heavy breathing: slow and deep while it sits.
        const br = Math.sin(now * (sit > 0.5 ? 1.6 : 2.2) + this.seed);
        P.breath = br * (0.016 + 0.026 * sit);
        // Standing: hunched; walking: a heavy side-to-side waddle; running: low, on its knuckles.
        P.lean = 0.32 + 0.06 * walk + 0.05 * hunt + 0.55 * run;
        P.roll = s * 0.14 * walk * (1 - 0.6 * run);
        P.sway = s * 0.12 * walk * (1 - run);
        P.twist = -s * (0.06 + 0.1 * run) * walk;
        for (let i = 0; i < 2; i++) {
            const sg = i ? -1 : 1;
            const si = i ? -s : s;
            const ci = i ? -c : c;
            P.hip[i] = -si * (0.36 + 0.3 * run) * walk - 0.12 - 0.4 * run;
            P.knee[i] = 0.24 + Math.max(0, ci) * (0.5 + 0.5 * run) * walk + 0.3 * run;
            P.ankle[i] = -(P.hip[i] + P.knee[i]) * 0.9;
            // Walking, the arms hang heavy and swing against the legs; galloping, they reach out
            // and plant the knuckles in turn, opposite the legs.
            const gal = Math.sin(this.phase + (i ? Math.PI : 0) + Math.PI * 0.5);
            P.sh[i] = hmLerp(si * 0.16 * walk - 0.1 - 0.12 * hunt + 0.03 * br, -0.55 - 0.75 * gal, run);
            P.shOut[i] = sg * (0.2 + 0.04 * walk + 0.03 * Math.abs(s) * walk + 0.08 * run);
            P.shY[i] = 0;
            P.elb[i] = hmLerp(-0.32 - 0.12 * kk - 0.1 * hunt, -0.15 - 0.35 * Math.max(0, -gal), run);
            P.wr[i] = hmLerp(0.15, 0.6, run);
            P.grip[i] = hmLerp(0.35 + 0.1 * Math.sin(now * 1.3 + this.seed + i), 1, run);
        }
        // Sitting: thighs forward, rump on the floor, hands resting on the ground in front.
        if (sit > 0.01) {
            P.lean = hmLerp(P.lean, 0.14 + 0.04 * br, sit);
            for (let i = 0; i < 2; i++) {
                const sg = i ? -1 : 1;
                P.hip[i] = hmLerp(P.hip[i], -1.45, sit);
                P.knee[i] = hmLerp(P.knee[i], 0.45, sit);
                P.ankle[i] = hmLerp(P.ankle[i], 0.65, sit);
                P.sh[i] = hmLerp(P.sh[i], -0.62 + 0.03 * br, sit);
                P.shOut[i] = hmLerp(P.shOut[i], sg * 0.34, sit);
                P.elb[i] = hmLerp(P.elb[i], -0.45, sit);
                P.grip[i] = hmLerp(P.grip[i], 0.4, sit);
            }
        }
        let rate = 7;
        let rummage = 0;
        const R = 1;
        const sgR = -1;
        if (a && a.name === 'dig') {
            // The right arm buried in the pile over the shoulder, digging in and out, the fingers
            // grabbing; the left hand braces on the thigh; the whole pile heaves.
            const g = hmEase(a.t / 0.35) * (1 - hmEase((a.t - a.dur + 0.35) / 0.35));
            const r1 = Math.sin(now * 9 + this.seed);
            const r2 = Math.sin(now * 6.1 + this.seed * 2);
            const r3 = Math.sin(now * 14.3 + this.seed * 3);
            P.sh[R] = hmLerpA(P.sh[R], 2.55 + 0.18 * r1, g);
            P.elb[R] = hmLerp(P.elb[R], -1.1 + 0.35 * r2, g);
            P.shOut[R] = hmLerp(P.shOut[R], sgR * 0.15 + 0.1 * r2, g);
            P.shY[R] = hmLerp(P.shY[R], 0.2 * r1, g);
            P.wr[R] = hmLerp(P.wr[R], 0.3 + 0.4 * r3, g);
            P.grip[R] = hmLerp(P.grip[R], 0.5 + 0.5 * r3, g);
            P.sh[0] = hmLerp(P.sh[0], -0.7, g);
            P.elb[0] = hmLerp(P.elb[0], -0.9, g);
            P.grip[0] = hmLerp(P.grip[0], 0.8, g);
            P.twist = hmLerp(P.twist, 0.3 + 0.08 * r2, g);
            P.lean = hmLerp(P.lean, P.lean + 0.14 + 0.05 * r1, g);
            P.roll = hmLerp(P.roll, 0.07 * r1, g);
            rummage = g;
            rate = 11;
        } else if (a && (a.name === 'pull' || a.name === 'hold')) {
            // Up out of the pile, over the shoulder (the short way round) and held high in front.
            const g = a.name === 'pull' ? hmEase(a.t / Math.max(0.2, a.dur * 0.75)) : 1;
            const bob = Math.sin(now * 3 + this.seed) * 0.06;
            P.sh[R] = hmLerpA(2.55, -2.4 + bob, g);
            P.elb[R] = hmLerp(-1.1, -0.5, g);
            P.shOut[R] = hmLerp(-sgR * 0.3, sgR * 0.3, g);
            P.shY[R] = 0;
            P.wr[R] = -0.35;
            P.grip[R] = 0.75;
            P.twist = hmLerp(0.3, 0.06, g);
            rummage = a.name === 'pull' ? 0.4 * (1 - g) : 0;
            rate = 12;
        } else if (a && a.name === 'throw') {
            // Cock back, then a big overhand hurl with the whole body.
            const w = hmEase(a.t / a.wind);
            const th = hmEase((a.t - a.wind) / 0.28);
            const back = hmEase((a.t - a.wind - 0.3) / Math.max(0.1, a.dur - a.wind - 0.3));
            const blend = (rest, wind, hit) => hmLerp(hmLerp(hmLerp(rest, wind, w), hit, th), rest, back);
            P.sh[R] = blend(-2.4, -3.1, -0.85);
            P.elb[R] = blend(-0.5, -1.5, -0.15);
            P.shOut[R] = blend(sgR * 0.3, sgR * 0.35, sgR * 0.15);
            P.wr[R] = blend(-0.35, 0.3, -0.5);
            P.grip[R] = th > 0.3 ? 0.1 : 0.8;
            P.twist = blend(P.twist, 0.38, -0.4);
            P.lean = blend(P.lean, P.lean - 0.1, P.lean + 0.18);
            P.sh[0] = blend(P.sh[0], -0.9, 0.2);
            rate = 18;
        } else if (a && a.name === 'eat') {
            // The mushroom crushed into the chest, fingers squeezing.
            const g = hmEase(a.t / 0.45) * (1 - hmEase((a.t - a.dur + 0.4) / 0.4));
            P.sh[R] = hmLerpA(-2.4, -0.35, hmEase(a.t / 0.45));
            P.shY[R] = hmLerp(0, -sgR * 0.55, g);
            P.elb[R] = hmLerp(-0.5, -1.5, g);
            P.wr[R] = hmLerp(-0.35, -0.6, g);
            P.shOut[R] = hmLerp(sgR * 0.3, -sgR * 0.05, g);
            P.grip[R] = a.t > a.bite ? 1 : 0.7;
            P.lean = hmLerp(P.lean, P.lean - 0.08, g);
            rate = 12;
        } else if (a && a.name === 'swipe') {
            // A huge backhand: the arm wound across the body, then flung out wide, the torso
            // unwinding with it.
            const i = a.side;
            const sg = i ? -1 : 1;
            const w = hmEase(a.t / a.wind);
            const th = hmEase((a.t - a.wind) / 0.16);
            const back = hmEase((a.t - a.wind - 0.3) / Math.max(0.1, a.dur - a.wind - 0.3));
            const blend = (rest, wind, hit) => hmLerp(hmLerp(hmLerp(rest, wind, w), hit, th), rest, back);
            P.sh[i] = blend(P.sh[i], -1.3, -1.5);
            P.shY[i] = blend(0, -sg * 0.95, sg * 1.25);
            P.elb[i] = blend(P.elb[i], -1.45, -0.1);
            P.shOut[i] = blend(P.shOut[i], sg * 0.1, sg * 0.6);
            P.wr[i] = blend(P.wr[i], 0.4, -0.3);
            P.grip[i] = blend(P.grip[i], 1, 0.6);
            P.twist = blend(P.twist, -sg * 0.45, sg * 0.55);
            P.lean = blend(P.lean, P.lean - 0.04, P.lean + 0.12);
            P.roll = blend(P.roll, -sg * 0.06, sg * 0.08);
            rate = w < 1 ? 14 : 26;
        } else if (a && a.name === 'roar') {
            // The pile is gone: arms flung up and wide, then it pounds its chest.
            const up = hmEase(a.t / 0.3) * (1 - hmEase((a.t - 0.95) / 0.15));
            for (let i = 0; i < 2; i++) {
                const sg = i ? -1 : 1;
                const pound = a.t > 1 ? Math.max(0, Math.sin((a.t - 1) * 9 + (i ? 0 : Math.PI))) : 0;
                P.sh[i] = a.t < 1 ? hmLerp(P.sh[i], -2.6, up) : -1.35 - 0.3 * pound;
                P.shOut[i] = a.t < 1 ? hmLerp(P.shOut[i], sg * 0.95, up) : sg * 0.15;
                P.shY[i] = a.t < 1 ? 0 : -sg * 0.8;
                P.elb[i] = a.t < 1 ? hmLerp(P.elb[i], -0.4, up) : -1.6 + 0.3 * pound;
                P.grip[i] = a.t < 1 ? 0 : 1;
            }
            P.lean = a.t < 1 ? hmLerp(P.lean, 0.02, up) : 0.3;
            rate = 16;
        } else if (a && a.name === 'rise') {
            // Pushing itself up off the floor.
            const g = 1 - hmEase((a.t - a.dur * 0.6) / (a.dur * 0.4));
            for (let i = 0; i < 2; i++) {
                P.sh[i] = hmLerp(P.sh[i], -0.75, g * sit);
                P.elb[i] = hmLerp(P.elb[i], -0.15, g * sit);
                P.grip[i] = hmLerp(P.grip[i], 0.9, g * sit);
            }
            P.lean = hmLerp(P.lean, 0.45, g * stand);
        }
        // Holding Caplings up by the scruff: the fist stays closed round them.
        if (this.held.length || (a && a.item === 'capling' && (a.name === 'pull' || a.name === 'hold' || (a.name === 'throw' && a.t < a.release)))) {
            P.grip[R] = 0.85;
        }
        if (this.rage && !(a && (a.name === 'swipe' || a.name === 'roar'))) {
            // Berserk: hunched lower, arms out and ready, fists clenched.
            P.lean += 0.1;
            for (let i = 0; i < 2; i++) {
                const sg = i ? -1 : 1;
                P.sh[i] -= 0.3 * (1 - run);
                P.shOut[i] += sg * 0.12;
                P.grip[i] = 1;
            }
        }
        // Extra poses for subclasses (the Hoard King's smash, paw, daze...): may change P, returns
        // the blend rate.
        if (this.extraPose) {
            rate = this.extraPose(P, a, now, rate);
        }

        const C = this.pc;
        const kf = 1 - Math.exp(-rate * dt);
        for (const key of HM_KEYS) {
            C[key] += (P[key] - C[key]) * kf;
        }
        for (const key of HM_PAIRS) {
            const t = P[key];
            const cur = C[key];
            if (key === 'sh') {
                cur[0] = wrapAngle(cur[0] + wrapAngle(t[0] - cur[0]) * kf);
                cur[1] = wrapAngle(cur[1] + wrapAngle(t[1] - cur[1]) * kf);
            } else {
                cur[0] += (t[0] - cur[0]) * kf;
                cur[1] += (t[1] - cur[1]) * kf;
            }
        }

        const J = this.j;
        // The hips ride on the legs, so every step and the waddle shows as a bob.
        let reach = 0;
        for (let i = 0; i < 2; i++) {
            reach = Math.max(reach, HM.thigh * Math.cos(C.hip[i]) + HM.shin * Math.cos(C.hip[i] + C.knee[i]));
        }
        J.hips.position.set(C.sway, (this.onGround ? reach : HM.thigh + HM.shin) + HM.foot, 0);
        J.hips.rotation.z = C.roll;
        J.spine.rotation.set(C.lean, C.twist, -C.roll * 0.6);
        const rip = this.ripple;
        const wob = rip * 0.02 * Math.sin(now * 47);
        this.torso.scale.set(1 + C.breath * 0.6 + wob, 1 + C.breath, 1 + C.breath * 0.8 - wob);
        this.swayPile(dt, now, C, run, rummage);
        for (let i = 0; i < 2; i++) {
            const L = J.legs[i];
            L.hip.rotation.set(C.hip[i], 0, -C.roll);
            L.knee.rotation.x = C.knee[i];
            L.ankle.rotation.x = C.ankle[i];
            const A = J.arms[i];
            A.sh.rotation.set(C.sh[i], C.shY[i], C.shOut[i]);
            A.elb.rotation.x = C.elb[i];
            A.wr.rotation.x = C.wr[i];
            this.curl(A, C.grip[i]);
        }
    }

    // The pile on a spring: the waddle rocks it, footfalls jolt it, hits rattle it and rummaging
    // makes it heave and shudder. The dangling junk swings on its ropes, driven by the pile and by
    // the body speeding up and turning.
    swayPile(dt, now, C, run, rummage) {
        const sw = this.sw;
        const J = this.j;
        let fx = run * Math.sin(this.phase * 2) * 6 + this.ripple * 30 * Math.sin(now * 31);
        let fz = -C.roll * 22;
        if (rummage > 0) {
            fx += rummage * (Math.sin(now * 17 + this.seed) * 17 + Math.sin(now * 5.3) * 9 + (Math.random() - 0.5) * 14);
            fz += rummage * (Math.sin(now * 13.7 + this.seed * 2) * 15 + (Math.random() - 0.5) * 12);
        }
        sw.vx += (-55 * sw.x - 5 * sw.vx + fx) * dt;
        sw.vz += (-55 * sw.z - 5 * sw.vz + fz) * dt;
        sw.x = clampN(sw.x + sw.vx * dt, -0.28, 0.28);
        sw.z = clampN(sw.z + sw.vz * dt, -0.28, 0.28);
        J.packSway.rotation.set(HM.packTilt + sw.x, 0, sw.z);
        // Rummaging shudder on top of the sway (a quick small shake of the pile itself).
        const sh = rummage * 0.012;
        J.pack.position.set(sh * Math.sin(now * 41), sh * Math.sin(now * 37 + 1), 0);
        // Body acceleration in its own frame (it swings the dangles back as it sets off).
        const ax = (this.vel.x - this.prevVel.x) / Math.max(dt, 1e-3);
        const az = (this.vel.z - this.prevVel.z) / Math.max(dt, 1e-3);
        this.prevVel.copy(this.vel);
        const sy = Math.sin(this.yaw);
        const cy = Math.cos(this.yaw);
        const fwd = clampN(ax * sy + az * cy, -20, 20);
        const side = clampN(ax * cy - az * sy, -20, 20);
        for (let i = 0; i < this.dang.length; i++) {
            const d = this.dang[i];
            const drive = 1 + i * 0.15;
            d.vx += (-16 * d.x - 1.6 * d.vx - sw.vx * 7 * drive + fwd * 0.25 + rummage * (Math.random() - 0.5) * 22) * dt;
            d.vz += (-16 * d.z - 1.6 * d.vz - sw.vz * 7 * drive - side * 0.25 + rummage * (Math.random() - 0.5) * 22) * dt;
            d.x = clampN(d.x + d.vx * dt, -1.1, 1.1);
            d.z = clampN(d.z + d.vz * dt, -1.1, 1.1);
            // Counter the pile's tilt so they hang roughly straight down.
            J.dangles[i].rotation.set(d.x - HM.packTilt - sw.x - C.lean, 0, d.z - sw.z);
        }
    }
}

// The Hoardmane's brain: one per room, but every Hoardmane thinks for itself. It is not part of
// any pack or colony and nothing tells it what to do; it only reads the battlefield. Per Hoardmane:
// - Senses: its own sight and hearing (a loud shot, being hurt). It keeps a motion track of every
//   player (smoothed velocity, acceleration, how long they have stood still), used to predict
//   where they will be.
// - Calm: it sits and breathes until it notices someone, then gets up.
// - Engaged: it holds at range (`keep`, further back when other enemies are pushing in, so they
//   soak the fire), with sight of its target, its back to a wall so its pile is covered, and all
//   players inside its front arc so nobody can get behind it. `pickSpot` scores spots on all of
//   that. It approaches slowly (`approach`) and repositions at `walk`.
// - A player closing in (inside `fleeDist` and coming at it, or inside `fleePanic`): it turns and
//   runs (`flee`, faster than a walking player) to the open spot furthest from every player. That
//   shows its pile; a sprinting player can catch it, and cornered it stands and fights.
// - Anyone within `CONFIG.hoardmane.swipeRange` (or the def's `tune`), or about to be by the time a backhand lands,
//   gets backhanded, whatever it was doing.
// - Digs only when nobody is close (`digSafe`), every `digEvery` seconds. When an item comes out it
//   picks the best target for it (spore bomb: players grouped together or standing still; gas:
//   whoever is camping behind cover; slime: whoever is closing in fastest; rock or log: someone in
//   sight moving predictably; Caplings: whoever is nearest it) and leads them, solving for the
//   flight time, using their acceleration, and stopping the lead at walls. Lobs go over cover;
//   direct throws wait for sight. A healing mushroom it does not need goes back in the pile.
// - Shot in the pile: it whips round to face the shooter (`panicTurn`) for a moment.
// - Pile ripped: berserk. Melee only, hunts the nearest player, faster.
class HoardmaneMind extends HiveMind {
    constructor(def) {
        super(def);
        this.big = null;
        this.trk = new Map();
    }

    update(dt, now) {
        this.track(dt);
        super.update(dt, now);
    }

    // Motion track per player: smoothed velocity and acceleration, average speed and how long they
    // have stood (nearly) still.
    track(dt) {
        for (const T of Enemies.targets) {
            let k = this.trk.get(T.id);
            if (!k) {
                k = { v: new THREE.Vector3(T.vel.x, 0, T.vel.z), a: new THREE.Vector3(), prev: new THREE.Vector3(), still: 0, speed: 0 };
                this.trk.set(T.id, k);
            }
            k.prev.copy(k.v);
            _hdv.set(T.vel.x, 0, T.vel.z);
            k.v.lerp(_hdv, 1 - Math.exp(-8 * dt));
            _hdv2.subVectors(k.v, k.prev).divideScalar(Math.max(dt, 1e-3));
            k.a.lerp(_hdv2, 1 - Math.exp(-4 * dt));
            if (k.a.lengthSq() > 100) {
                k.a.setLength(10);
            }
            const sp = k.v.length();
            k.speed += (sp - k.speed) * (1 - Math.exp(-1.5 * dt));
            k.still = sp < 1 ? k.still + dt : 0;
        }
    }

    // Where a player will be `time` seconds from now: velocity, plus acceleration over the first
    // moments (strafing players turn back), never through a wall.
    predict(T, time, out) {
        const k = this.trk.get(T.id);
        out.copy(T.pos);
        if (!k || k.still > 0.5) {
            return out;
        }
        const t = Math.min(time, 2.2);
        const ta = Math.min(t, 0.5);
        out.x += k.v.x * t + 0.5 * k.a.x * ta * ta;
        out.z += k.v.z * t + 0.5 * k.a.z * ta * ta;
        const nav = Enemies.nav;
        const len = Math.hypot(out.x - T.pos.x, out.z - T.pos.z);
        const steps = Math.ceil(len / 0.5);
        let ox = T.pos.x;
        let oz = T.pos.z;
        for (let s = 1; s <= steps; s++) {
            const x = T.pos.x + (out.x - T.pos.x) * s / steps;
            const z = T.pos.z + (out.z - T.pos.z) * s / steps;
            if (nav.raw[nav.cell(x, z)] > T.pos.y + 0.6) {
                break;
            }
            ox = x;
            oz = z;
        }
        out.x = ox;
        out.z = oz;
        return out;
    }

    // How fast a player is coming at it (m/s, negative = moving away).
    closing(e, T) {
        const k = this.trk.get(T.id);
        const dx = e.pos.x - T.pos.x;
        const dz = e.pos.z - T.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        const v = k ? k.v : T.vel;
        return (v.x * dx + v.z * dz) / d;
    }

    // A nav grid with room for its body, built once per room on the host. It walks wherever its
    // feet can step: the floor, mound tiers, stairs and ramps, and the ledges and balconies the
    // stairs lead up to. It never climbs or drops (no rise taller than a step), so crate and cover
    // tops are cut off, and so is anything with a roof low over it or too little headroom.
    grid() {
        const room = Enemies.room;
        if (this.big && this.big.room === room) {
            return this.big;
        }
        const g = new NavGrid(room, { radius: this.def.navRadius });
        g.setLayer(false);
        g.maxClimb = Nav.STEP;
        const n = g.n;
        const nx = g.nx;
        const nz = g.nz;
        // Cells where its body would push into a balcony slab from below or beside it.
        const nearDeck = new Uint8Array(n);
        const R = this.def.navRadius / g.cs + 0.5;
        const r = Math.ceil(R);
        for (let i = 0; i < n; i++) {
            if (!g.deck[i]) {
                continue;
            }
            const ax = i % nx;
            const az = Math.floor(i / nx);
            for (let dz = -r; dz <= r; dz++) {
                for (let dx = -r; dx <= r; dx++) {
                    const x = ax + dx;
                    const z = az + dz;
                    if (x >= 0 && z >= 0 && x < nx && z < nz && dx * dx + dz * dz <= R * R) {
                        nearDeck[z * nx + x] = 1;
                    }
                }
            }
        }
        const roof = room.bounds && room.bounds.H ? room.bounds.H : Infinity;
        for (let i = 0; i < n; i++) {
            if (g.blocked[i] || g.deck[i]) {
                continue;
            }
            if (g.ramp[i]) {
                // Stairs: the height under its feet. Its wide body lets the ledge at the top
                // bleed onto the last steps, which would read as a climb; a small overlap only.
                if (g.h[i] > g.raw[i] + Nav.STEP + 0.3) {
                    g.blocked[i] = 1;
                } else {
                    g.h[i] = g.raw[i];
                }
                continue;
            }
            // Under a roof, against a slab, or beside something taller than a step (its body
            // would be lifted onto it or blocked by it).
            if (g.over[i] || nearDeck[i] || g.h[i] > g.raw[i] + Nav.STEP) {
                g.blocked[i] = 1;
            }
        }
        for (let i = 0; i < n; i++) {
            if (!g.blocked[i] && g.h[i] + this.def.height > roof) {
                g.blocked[i] = 1;
            }
        }
        // Keep only what it can walk to from the main floor (the biggest connected area).
        const comp = new Int32Array(n).fill(-1);
        const stack = [];
        let main = -1;
        let mainN = 0;
        for (let s = 0; s < n; s++) {
            if (g.blocked[s] || comp[s] >= 0) {
                continue;
            }
            let count = 0;
            comp[s] = s;
            stack.push(s);
            while (stack.length) {
                const a = stack.pop();
                count++;
                const ax = a % nx;
                const az = Math.floor(a / nx);
                for (let d = 0; d < 4; d++) {
                    const x = ax + Nav.DX[d];
                    const z = az + Nav.DZ[d];
                    if (x < 0 || z < 0 || x >= nx || z >= nz) {
                        continue;
                    }
                    const b = z * nx + x;
                    if (comp[b] < 0 && g.flat(a, b)) {
                        comp[b] = s;
                        stack.push(b);
                    }
                }
            }
            if (count > mainN) {
                mainN = count;
                main = s;
            }
        }
        for (let i = 0; i < n; i++) {
            if (!g.blocked[i] && comp[i] !== main) {
                g.blocked[i] = 1;
            }
        }
        g.room = room;
        this.big = g;
        return g;
    }

    // ---- senses

    vision(e, T) {
        const cfg = this.cfg;
        const P = T.pos;
        const sneak = T.crouching && !e.engaged;
        const C = CONFIG.crouch;
        const sight = sneak ? cfg.sight * C.sight : cfg.sight;
        const dx = P.x - e.pos.x;
        const dz = P.z - e.pos.z;
        const hd = Math.hypot(dx, dz);
        const d = Math.hypot(hd, P.y - e.pos.y);
        if (d > sight) {
            return 0;
        }
        const dot = hd > 0.01 ? (dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw)) / hd : 1;
        const cosH = Math.cos(cfg.cone);
        const inCone = dot > cosH;
        if (!inCone && d > (sneak ? cfg.near * C.near : cfg.near)) {
            return 0;
        }
        if (!this.sightTo(e, P, sneak ? 0.9 : 1.3) && !this.sightTo(e, P, 0.4)) {
            return 0;
        }
        let s = (1 - d / cfg.sight) * (inCone ? 0.5 + 0.5 * (dot - cosH) / (1 - cosH) : 0.4);
        if (T.sprinting) {
            s *= 1.4;
        }
        s = Math.max(0.1, s);
        return sneak ? s * C.vision : s;
    }

    // Line of sight from its eyes (high on its chest, lower while it sits) to a height on the player.
    sightTo(e, P, h, x = e.pos.x, y = e.pos.y, z = e.pos.z) {
        const eye = y + this.cfg.eye * (1 - 0.4 * e.crouch);
        return Enemies.nav.sight(x, eye, z, P.x, P.y + h, P.z);
    }

    sense(e, now) {
        const cfg = this.cfg;
        let s;
        if (e.rage) {
            this.nearest(e, now);
            s = e.target ? this.vision(e, e.target) : 0;
        } else {
            s = this.retarget(e, now);
        }
        const T = e.target;
        e.seesPlayer = s > 0;
        if (s > 0 && T) {
            e.mem.saw(T, T.pos, T.vel, now);
        }
        if (e.engaged) {
            return;
        }
        if (s > 0) {
            e.alert = Math.min(1, e.alert + s * cfg.senseEvery * cfg.spotGain);
            e.thought = 'something there... ' + Math.round(e.alert * 100) + '%';
            if (e.alert >= 1) {
                this.engage(e, now, 'spotted you');
            }
        } else {
            e.alert = Math.max(0, e.alert - cfg.senseEvery * 0.1);
        }
    }

    hear(e, n, now) {
        const who = n.by || e.target;
        if (who) {
            e.mem.heard(who, n.src, now);
        }
        if (e.engaged) {
            return;
        }
        const gain = n.kind === 'shot' ? 1.3 : n.kind === 'impact' ? 0.9 : n.kind === 'land' ? 0.6 : 0.35;
        e.alert = Math.min(1, e.alert + n.loud * gain + 0.05);
        e.thought = 'heard a ' + n.kind + ' - ' + Math.round(e.alert * 100) + '%';
        if (e.alert >= 1 || (n.kind === 'shot' && n.loud > 0.4)) {
            if (who && !e.target) {
                e.target = who;
            }
            this.engage(e, now, 'heard a ' + n.kind);
        }
    }

    // Berserk: the nearest player, held for a short while so it does not flicker between two.
    nearest(e, now, force) {
        const list = Enemies.targets;
        if (!force && e.target && list.includes(e.target) && now < e.targetT) {
            return;
        }
        let best = null;
        let bd = Infinity;
        for (const p of list) {
            const d = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
            if (d < bd) {
                bd = d;
                best = p;
            }
        }
        if (best !== e.target) {
            e.target = best;
            e.path = null;
        }
        e.targetT = now + 1.5;
    }

    engage(e, now, why) {
        if (e.engaged) {
            return;
        }
        const cfg = this.cfg;
        e.engaged = true;
        e.alert = 1;
        e.intent = 'hold';
        e.thought = why + ' - getting up';
        e.digT = cfg.firstDig[0] + Rng.ai() * (cfg.firstDig[1] - cfg.firstDig[0]);
        if (!e.target && Enemies.targets.length) {
            this.retarget(e, now);
        }
        if (e.crouch > 0.3 && !e.action) {
            // Someone already close: it scrambles up.
            const th = this.threat(e);
            e.action = { name: 'rise', t: 0, dur: th && th.d < cfg.fleeDist ? cfg.riseTime * 0.5 : cfg.riseTime, lock: true };
        }
    }

    onHurt(e, hit, now) {
        if (hit.by && Enemies.targets.includes(hit.by)) {
            e.mem.saw(hit.by, hit.by.pos, hit.by.vel, now - 0.5);
            if (hit.pack && !e.rage) {
                // Someone is at its pile: whip round to face them.
                e.panicT = now + this.cfg.panicFor;
                e.panicBy = hit.by;
                if (!(e.action && e.action.lock)) {
                    e.thought = 'my pile! - turning on ' + (hit.by.name || 'you');
                }
            }
        }
        if (!e.engaged) {
            this.engage(e, now, 'got hit');
        }
    }

    onRip(e, now) {
        e.rage = true;
        e.fleeing = false;
        this.dropHeld(e);
        e.goalSet = false;
        e.path = null;
        e.intent = 'rage';
        e.thought = 'MY HOARD! - berserk';
        e.action = { name: 'roar', t: 0, dur: this.cfg.roarTime, lock: true };
        e.cd.swipe = Math.max(e.cd.swipe || 0, 0.4);
        e.accel = this.def.move.accel;
        e.decel = this.def.move.decel;
        if (!e.engaged) {
            this.engage(e, now, 'pack ripped');
        }
        e.crouchTarget = 0;
        this.nearest(e, now, true);
    }

    died(e) {
        this.dropHeld(e);
    }

    // Lets go of the Caplings it is holding up: they drop and fight.
    dropHeld(e) {
        for (const c of e.held) {
            if (c && !c.dead && c.action && c.action.carry) {
                _hdv.set(Math.sin(e.yaw) * 1.5 + (Rng.ai() - 0.5), 1.5, Math.cos(e.yaw) * 1.5 + (Rng.ai() - 0.5));
                c.launch(_hdv, 0.4);
            }
        }
        e.held = [];
    }

    liveThrown(e) {
        e.thrown = e.thrown.filter(c => !c.dead);
        return e.thrown.length + e.held.filter(c => !c.dead).length;
    }

    // The nearest player and how fast they are coming at it.
    threat(e) {
        let best = null;
        let bd = Infinity;
        for (const T of Enemies.targets) {
            const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z);
            if (d < bd) {
                bd = d;
                best = T;
            }
        }
        return best ? { T: best, d: bd, closing: this.closing(e, best) } : null;
    }

    // ---- decisions, a few times a second

    think(e, now) {
        const cfg = this.cfg;
        const T = e.target;
        if (!e.engaged || !T) {
            return;
        }
        if (e.rage) {
            e.intent = 'rage';
            e.thought = 'berserk - hunting ' + (T.name || 'you');
            return;
        }
        const P = T.pos;
        const d = Math.hypot(P.x - e.pos.x, P.z - e.pos.z);
        e.lostT = e.seesPlayer ? 0 : e.lostT + cfg.thinkEvery;
        const locked = !!(e.action && e.action.lock);
        // Someone coming for it: turn and run, unless it is in the middle of something. With
        // Caplings in its fist it never runs: it stands and throws them.
        const th = this.threat(e);
        const clutching = e.held.length > 0 || (!!e.action && e.action.item === 'capling');
        if (clutching && e.fleeing) {
            e.fleeing = false;
            e.goalSet = false;
        }
        if (e.fleeing) {
            const safe = !th || th.d > cfg.fleeStop || (th.closing < 0.3 && th.d > cfg.fleeDist);
            if (safe || now > e.fleeT) {
                e.fleeing = false;
                e.goalSet = false;
                e.thought = safe ? 'got away - turning back' : 'stopped running';
            } else if (!e.goalSet || now > e.goalT || Math.hypot(e.goal.x - e.pos.x, e.goal.z - e.pos.z) < 1.5) {
                if (!this.pickFlee(e, now)) {
                    e.fleeing = false;
                    e.goalSet = false;
                    e.thought = 'cornered - standing its ground';
                }
            }
            if (e.fleeing) {
                e.intent = 'retreat';
                return;
            }
        } else if (!locked && !clutching && th && th.d < cfg.fleeDist && (th.closing > cfg.fleeClosing || th.d < cfg.fleePanic)) {
            if (this.pickFlee(e, now)) {
                e.fleeing = true;
                e.fleeT = now + cfg.fleeMax;
                e.intent = 'retreat';
                e.thought = (th.T.name || 'you') + ' coming in - running!';
                return;
            }
            e.thought = 'cornered - standing its ground';
        }
        const front = this.frontLine(e, T);
        const pref = Math.max(cfg.keep, front < Infinity ? front + cfg.behind : 0);
        let why = '';
        let intent = 'flank';
        if (d < cfg.keepMin) {
            why = 'too close - backing off';
            intent = 'retreat';
        } else if (e.lostT > cfg.lostMove) {
            why = 'lost sight - moving';
            intent = 'search';
        } else if (d > cfg.keepMax) {
            why = 'too far - creeping closer';
            intent = 'chase';
        } else if (front < Infinity && d < front + 1 && d < pref - 3) {
            why = 'hanging back behind the others';
        } else if (!this.backCovered(e, e.pos.x, e.pos.z, e.pos.y) && now > e.goalT + 4) {
            why = 'finding a wall for its back';
        }
        if (!why) {
            e.goalSet = false;
            if (!locked) {
                e.intent = 'hold';
                e.thought = 'holding at ' + d.toFixed(0) + 'm, watching';
            }
            return;
        }
        if (!e.goalSet || now > e.goalT) {
            const g = this.grid();
            const c = this.pickSpot(e, T, pref);
            if (c >= 0) {
                e.goal.set(g.cx(c), g.h[c], g.cz(c));
                e.goalSet = true;
                e.goalT = now + cfg.spotHold;
                e.approaching = intent === 'chase';
            } else if (e.lostT > cfg.lostMove && e.mem.known(T)) {
                e.goal.copy(e.mem.track(T).pos);
                e.goalSet = true;
                e.goalT = now + 2;
                e.approaching = true;
            }
        }
        if (!locked) {
            e.intent = intent;
        }
        e.thought = why;
    }

    // How close the nearest other fighting enemy is to the player: the front line it hangs behind.
    frontLine(e, T) {
        let best = Infinity;
        for (const o of Enemies.list) {
            if (o === e || o.dead || !o.engaged || o.type === e.type || !o.onGround) {
                continue;
            }
            const d = Math.hypot(o.pos.x - T.pos.x, o.pos.z - T.pos.z);
            if (d < best) {
                best = d;
            }
        }
        return best;
    }

    // The middle of all the players (where "away from the players" points from).
    centroid(out) {
        out.set(0, 0, 0);
        const list = Enemies.targets;
        for (const T of list) {
            out.add(T.pos);
        }
        return list.length ? out.divideScalar(list.length) : out;
    }

    // Is there a wall behind a spot (away from the players), close enough to cover its pile?
    backCovered(e, x, z, y = 0) {
        const nav = Enemies.nav;
        const c = this.centroid(_hdv2);
        const dx = x - c.x;
        const dz = z - c.z;
        const d = Math.hypot(dx, dz) || 1;
        for (const r of [1.8, 2.6, 3.4]) {
            for (const off of [0, 0.4, -0.4]) {
                const a = Math.atan2(dx, dz) + off;
                if (nav.raw[nav.cell(x + Math.sin(a) * r, z + Math.cos(a) * r)] > y + 2) {
                    return true;
                }
            }
        }
        return false;
    }

    // The widest angle between two players as seen from a spot: if they are spread wide, one of
    // them is getting round to its pile.
    spread(x, z) {
        const list = Enemies.targets;
        let worst = 0;
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const a = Math.atan2(list[i].pos.x - x, list[i].pos.z - z);
                const b = Math.atan2(list[j].pos.x - x, list[j].pos.z - z);
                worst = Math.max(worst, Math.abs(wrapAngle(a - b)));
            }
        }
        return worst;
    }

    // The best spot within `moveMax` of where it is now: at its preferred range, with sight of its
    // target (and of the others), its back to a wall, every player in front of it, behind the
    // other enemies, away from every player, and not a long walk.
    pickSpot(e, T, pref) {
        const cfg = this.cfg;
        const g = this.grid();
        const P = T.pos;
        const front = this.frontLine(e, T);
        const targets = Enemies.targets;
        const score = i => {
            const x = g.cx(i);
            const z = g.cz(i);
            const d = Math.hypot(x - P.x, z - P.z);
            let s = -Math.abs(d - pref) * 0.7;
            if (this.sightTo(e, P, 1.3, x, g.h[i], z)) {
                s += 10;
            }
            for (const Q of targets) {
                if (Q !== T && this.sightTo(e, Q.pos, 1.3, x, g.h[i], z)) {
                    s += 1.5;
                }
                if (Math.hypot(Q.pos.x - x, Q.pos.z - z) < cfg.keepMin) {
                    s -= 8;
                }
            }
            if (this.backCovered(e, x, z, g.h[i])) {
                s += 4;
            }
            if (targets.length > 1) {
                s -= Math.max(0, this.spread(x, z) - 2) * 6;
            }
            if (front < Infinity) {
                s += clampN(d - front, -6, 3) * 0.6;
            }
            s -= Math.hypot(x - e.pos.x, z - e.pos.z) * 0.3;
            return s;
        };
        return g.scan(e.pos.x, e.pos.z, 2, cfg.moveMax, score, 30);
    }

    // Where to run: away from every player, gaining real distance, into open floor (not a dead
    // end), ideally somewhere it can still see its target. False when cornered.
    pickFlee(e, now) {
        const cfg = this.cfg;
        const g = this.grid();
        const nav = Enemies.nav;
        const targets = Enemies.targets;
        const minD = (x, z) => {
            let m = Infinity;
            for (const Q of targets) {
                m = Math.min(m, Math.hypot(Q.pos.x - x, Q.pos.z - z));
            }
            return m;
        };
        const here = minD(e.pos.x, e.pos.z);
        const c0 = this.centroid(new THREE.Vector3());
        let ax = e.pos.x - c0.x;
        let az = e.pos.z - c0.z;
        const al = Math.hypot(ax, az) || 1;
        ax /= al;
        az /= al;
        let best = -1;
        let bs = -Infinity;
        const score = i => {
            const x = g.cx(i);
            const z = g.cz(i);
            const md = minD(x, z);
            if (md < here + 3) {
                return -1e9;
            }
            const dx = x - e.pos.x;
            const dz = z - e.pos.z;
            const l = Math.hypot(dx, dz) || 1;
            if ((dx * ax + dz * az) / l < 0.1) {
                return -1e9;
            }
            let s = md;
            // Open floor round it: fewer walls = more room to keep running.
            let walls = 0;
            for (let k = 0; k < 8; k++) {
                const a = k * Math.PI / 4;
                if (g.blocked[g.cell(x + Math.sin(a) * 3, z + Math.cos(a) * 3)]) {
                    walls++;
                }
            }
            s -= walls * 1.5;
            if (e.target && this.sightTo(e, e.target.pos, 1.3, x, g.h[i], z)) {
                s += 3;
            }
            if (!g.straight(g.cell(e.pos.x, e.pos.z), i)) {
                s -= 4;
            }
            return s;
        };
        const c = g.scan(e.pos.x, e.pos.z, 5, cfg.fleeReach, score, 32);
        if (c >= 0 && score(c) > -1e8) {
            best = c;
            bs = score(c);
        }
        if (best < 0) {
            return false;
        }
        e.goal.set(g.cx(best), g.h[best], g.cz(best));
        e.goalSet = true;
        e.goalT = now + 1.2;
        e.approaching = false;
        return bs > -1e8;
    }

    // ---- per frame

    act(e, dt, now) {
        const cfg = this.cfg;
        if (this.trySwipe(e, now)) {
            return;
        }
        const a = e.action;
        if (a && this.runAction(e, a, dt, now)) {
            return;
        }
        if (!e.engaged || !e.target) {
            this.idle(e);
            return;
        }
        if (e.rage) {
            this.hunt(e, now);
            return;
        }
        this.move(e, now);
        if (!e.ripped && !e.action) {
            e.digT -= dt;
            const T = e.target;
            const th = this.threat(e);
            // Digging is risky with someone close, except for Caplings: it will happily dig those
            // out with a player a few metres off (just not in backhand reach).
            const safe = !th || th.d > cfg.digSafe ||
                (th.d > (this.def.tune || CONFIG.hoardmane).swipeRange + 1.5 && this.nextAttack(e, now) === 'capling');
            if (e.digT <= 0 && !e.fleeing && safe && e.mem.known(T) && e.mem.age(T, now) < cfg.digMemory) {
                this.startDig(e, now);
            }
        }
    }

    idle(e) {
        e.stop();
        e.crouchTarget = 1;
        e.intent = 'sit';
        if (e.alert < 0.05) {
            e.thought = 'sitting, breathing heavily';
        }
    }

    // Engaged movement. Fleeing: fast, facing where it runs (its pile shows). Otherwise to the spot
    // `think` picked (slowly when that is toward the players), or stand and turn slowly to face the
    // player it is watching (quickly toward one who just shot its pile).
    move(e, now) {
        const cfg = this.cfg;
        const T = e.target;
        e.strafe = false;
        if (e.fleeing && e.goalSet) {
            e.turnRate = this.def.move.turn * cfg.fleeTurn;
            e.accel = cfg.fleeAccel;
            e.decel = cfg.fleeAccel;
            e.walkTo(e.goal.x, e.goal.z, cfg.flee, now);
            return;
        }
        e.accel = this.def.move.accel;
        e.decel = this.def.move.decel;
        const panic = now < e.panicT && e.panicBy && Enemies.targets.includes(e.panicBy);
        e.turnRate = this.def.move.turn * (panic ? cfg.panicTurn : 1);
        if (e.goalSet) {
            const d = Math.hypot(e.goal.x - e.pos.x, e.goal.z - e.pos.z);
            if (d < 0.9) {
                e.goalSet = false;
            } else {
                e.walkTo(e.goal.x, e.goal.z, e.approaching ? cfg.approach : cfg.walk, now);
                return;
            }
        }
        e.stop();
        e.dbgCells = null;
        this.guess(e, panic ? e.panicBy : T, now, _hdv);
        e.face(_hdv.x, _hdv.z);
    }

    // Where it thinks a player is: where it sees them, else where its memory predicts.
    guess(e, T, now, out) {
        return e.seesPlayer || !e.mem.known(T) ? out.copy(T.pos) : e.mem.predict(T, now, out);
    }

    // Berserk: straight for the nearest player.
    hunt(e, now) {
        const cfg = this.cfg;
        const T = e.target;
        // As fast as it runs away: a full knuckle-gallop.
        e.turnRate = this.def.move.turn * cfg.rageTurn;
        e.accel = cfg.fleeAccel;
        e.decel = cfg.fleeAccel;
        e.strafe = false;
        e.intent = 'rage';
        const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z);
        if (d > (this.def.tune || CONFIG.hoardmane).swipeRange * 0.75) {
            e.walkTo(T.pos.x, T.pos.z, (this.def.tune || CONFIG.hoardmane).enrageSpeed, now);
        } else {
            e.stop();
            e.face(T.pos.x, T.pos.z);
        }
    }

    // A player within reach, or about to be by the time the backhand lands, gets it, whatever it
    // was doing (a dig is dropped and comes back after `redig`, a held item goes back, held
    // Caplings are dropped).
    trySwipe(e, now) {
        const cfg = this.cfg;
        const a = e.action;
        if (!e.engaged || !e.onGround || !e.cool('swipe') || (a && (a.name === 'swipe' || a.name === 'dying'))) {
            return false;
        }
        const R = (this.def.tune || CONFIG.hoardmane).swipeRange;
        let best = null;
        let bd = Infinity;
        for (const T of Enemies.targets) {
            if (Math.abs(T.pos.y - e.pos.y) > 2.2) {
                continue;
            }
            const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z) - CONFIG.radius;
            const p = this.predict(T, cfg.swipeWind * 0.8, _hdv);
            const dp = Math.hypot(p.x - e.pos.x, p.z - e.pos.z) - CONFIG.radius;
            const m = Math.min(d, dp + 0.5);
            if (m < R && m < bd) {
                bd = m;
                best = T;
            }
        }
        if (!best) {
            return false;
        }
        if (a && a.name === 'dig') {
            e.digT = Math.min(e.digT, cfg.redig);
        } else if (a && a.item) {
            this.dropHeld(e);
            e.digT = cfg.redig;
        }
        if (best !== e.target) {
            e.target = best;
            e.targetT = now + CONFIG.targeting.hold;
        }
        e.fleeing = false;
        const dx = best.pos.x - e.pos.x;
        const dz = best.pos.z - e.pos.z;
        // Left arm for a player on its left (+x when facing +z), so the backhand sweeps out at them.
        const side = dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw) > 0 ? 0 : 1;
        e.action = { name: 'swipe', t: 0, dur: cfg.swipeTime, wind: cfg.swipeWind, side, hit: false, lock: true };
        e.cd.swipe = cfg.swipeTime + (e.rage ? cfg.rageSwipeCd : cfg.swipeCd);
        e.crouchTarget = 0;
        e.stop();
        e.face(best.pos.x, best.pos.z);
        e.intent = e.rage ? 'rage' : 'hold';
        e.thought = 'too close - backhand!';
        return true;
    }

    // The backhand lands: everyone in reach inside the sweep gets hit and flung sideways.
    backhand(e, a) {
        const cfg = this.cfg;
        const sg = a.side ? -1 : 1;
        const fx = Math.sin(e.yaw);
        const fz = Math.cos(e.yaw);
        // The sweep goes out toward the arm's side: local +x for the left arm.
        const sx = Math.cos(e.yaw) * sg;
        const sz = -Math.sin(e.yaw) * sg;
        const cosArc = Math.cos(cfg.swipeArc);
        for (const T of Enemies.targets) {
            const dx = T.pos.x - e.pos.x;
            const dz = T.pos.z - e.pos.z;
            const d = Math.hypot(dx, dz) || 1;
            if (d > cfg.swipeReach + CONFIG.radius || Math.abs(T.pos.y - e.pos.y) > 2.4 || (dx * fx + dz * fz) / d < cosArc) {
                continue;
            }
            const dir = new THREE.Vector3(dx / d * 0.6 + sx * 0.8, 0, dz / d * 0.6 + sz * 0.8).normalize();
            Players.hurt(T, cfg.swipeDmg, { from: e.pos, dir, knock: cfg.swipeKnock, stun: cfg.swipeStun, push: 5, shake: 1.2, by: e.id });
        }
    }

    // What comes out of the pile. Hurt (below `healBelow`), and with the mushroom off cooldown, it
    // may reach for a healing mushroom (`healChance`); that is outside the deck. Otherwise it draws
    // the next attack from its shuffled deck (`Rng.ai`): each attack once per round, in a random
    // order. Caplings are strong, so they also have their own cooldown (`items.capling.cooldown`)
    // and need room under `caplingCap`; while they are not ready they are skipped, and if they are
    // all that is left the next round starts with them saved for its end.
    pickItem(e, now) {
        const cfg = this.cfg;
        const C = this.def.tune || CONFIG.hoardmane;
        if (e.hp < e.maxHp * C.healBelow && now >= e.healCd && Rng.ai() < cfg.healChance) {
            e.healCd = now + cfg.healCooldown;
            return 'heal';
        }
        const room = C.caplingCap - this.liveThrown(e);
        const ready = k => k !== 'capling' || (now >= e.caplingCd && room >= this.def.items.capling.count[0]);
        if (!e.bag.length) {
            e.bag = this.shuffle(HM_ATTACKS.slice());
        }
        let i = e.bag.findIndex(ready);
        if (i < 0) {
            e.bag = this.shuffle(HM_ATTACKS.filter(k => k !== 'capling')).concat(['capling']);
            i = 0;
        }
        return e.bag.splice(i, 1)[0];
    }

    shuffle(a) {
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Rng.ai() * (i + 1));
            const t = a[i];
            a[i] = a[j];
            a[j] = t;
        }
        return a;
    }

    startDig(e, now) {
        const cfg = this.cfg;
        const item = this.pickItem(e, now);
        const variant = item === 'rock' ? (Rng.ai() < 0.5 ? 'rock' : 'log') : item;
        e.action = { name: 'dig', t: 0, dur: cfg.digTime[0] + Rng.ai() * (cfg.digTime[1] - cfg.digTime[0]), item, variant, lock: true };
        e.digT = cfg.digEvery[0] + Rng.ai() * (cfg.digEvery[1] - cfg.digEvery[0]);
        e.goalSet = false;
        e.stop();
        e.intent = 'dig';
        e.thought = 'rummaging through its hoard';
    }

    // The best target for an item, and why (shown in dev mode). With one player it is always them.
    pickTarget(e, item, now) {
        const list = Enemies.targets;
        if (list.length < 2) {
            const T = list[0] || null;
            if (T) {
                const k = this.trk.get(T.id);
                e.aimNote = k && k.still > 0.5 ? 'standing still - easy' : 'leading ' + (k ? k.speed.toFixed(1) : '?') + ' m/s';
            }
            return T;
        }
        let best = null;
        let bs = -Infinity;
        let note = '';
        for (const T of list) {
            const k = this.trk.get(T.id) || { still: 0, speed: 0, a: _hdv.set(0, 0, 0) };
            const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z);
            const los = this.sightTo(e, T.pos, 1.3);
            let s = -d * 0.3 + this.lure(e, T) * 0.25;
            let why = '';
            if (item === 'spore') {
                let near = 0;
                for (const Q of list) {
                    if (Q !== T && Q.pos.distanceTo(T.pos) < 5.5) {
                        near++;
                    }
                }
                s += near * 8 + Math.min(k.still, 3) * 1.5;
                why = near ? 'players bunched up' : 'standing still';
            } else if (item === 'gas') {
                s += Math.min(k.still, 4) * 2 + (los ? 0 : 3);
                why = los ? 'camping' : 'hiding behind cover';
            } else if (item === 'slime') {
                s += Math.max(0, this.closing(e, T)) * 2 + k.speed + (d < 14 ? 4 : 0);
                why = 'closing in fast';
            } else if (item === 'capling') {
                s += Math.max(0, this.closing(e, T)) * 1.5 - d * 0.3;
                why = 'nearest';
            } else if (item === 'trap') {
                s += k.speed * 1.5 + Math.max(0, this.closing(e, T)) * 1.5 + (los ? 2 : 0);
                why = 'cutting off their path';
            } else {
                s += (los ? 0 : -20) + Math.min(k.still, 3) * 2 - k.a.length() * 0.5 + (1 - (T.hpF !== undefined ? T.hpF : 1)) * 3;
                why = 'in sight, predictable';
            }
            if (T === e.panicBy && now < e.panicT + 3) {
                s += 5;
                why = 'shot its pile';
            }
            if (s > bs) {
                bs = s;
                best = T;
                note = why;
            }
        }
        e.aimNote = (best && (best.name || best.id)) + ': ' + note;
        return best;
    }

    // 2-4 live Caplings, clutched by the scruff in one big hand until they are thrown.
    pullCaplings(e) {
        const it = this.def.items.capling;
        const room = (this.def.tune || CONFIG.hoardmane).caplingCap - this.liveThrown(e);
        const want = it.count[0] + Math.floor(Rng.ai() * (it.count[1] - it.count[0] + 1));
        const n = Math.min(want, room);
        e.caplingCd = Enemies.time + it.cooldown;
        const p = e.holdPoint(new THREE.Vector3());
        e.held = [];
        for (let k = 0; k < n; k++) {
            const c = Enemies.spawnLive('capling', p.x, Math.max(0, p.y - 0.9), p.z);
            if (!c) {
                break;
            }
            const a = (k / n) * Math.PI * 2 + 0.4;
            c.action = {
                name: 'held', t: 0, carry: true, by: e.id, dy: -0.9 - 0.12 * k, ox: Math.cos(a) * 0.32, oz: Math.sin(a) * 0.32,
                turn: (Rng.ai() - 0.5) * 2, air: true, lock: true
            };
            c.onGround = false;
            e.held.push(c);
        }
        const first = e.held[0];
        if (first && first.mind && first.mind.engage) {
            first.mind.engage(first, Enemies.time, 'pulled out of a hoard');
        }
        return e.held.length;
    }

    // Straight at the player for direct throws (rock, log, slime) only with sight; lobs (spore, gas,
    // traps) go over cover at where it last saw them, and so do Caplings (it never hangs on to them).
    readyToThrow(e, item, now) {
        const T = e.target;
        if (!T) {
            return false;
        }
        const it = this.def.items[item] || {};
        return e.seesPlayer || ((!!it.lob || item === 'capling') && e.mem.age(T, now) < 4);
    }

    // The attack the deck will give next, without drawing it (heal aside).
    nextAttack(e, now) {
        const room = (this.def.tune || CONFIG.hoardmane).caplingCap - this.liveThrown(e);
        const ready = k => k !== 'capling' || (now >= e.caplingCd && room >= this.def.items.capling.count[0]);
        return e.bag.find(ready) || (e.bag.length ? 'trap' : null);
    }

    startThrow(e, a, now) {
        const cfg = this.cfg;
        const T = this.pickTarget(e, a.item, now) || e.target;
        if (T && T !== e.target) {
            e.target = T;
            e.targetT = now + CONFIG.targeting.hold;
        }
        e.action = {
            name: 'throw', t: 0, dur: cfg.throwTime, wind: cfg.throwWind, release: cfg.throwWind + 0.12,
            item: a.item, variant: a.variant, n: a.n, lock: true
        };
        if (T) {
            this.guess(e, T, now, _hdv);
            e.face(_hdv.x, _hdv.z);
        }
        e.intent = 'throw';
        e.thought = 'throwing ' + HM_ITEM_NAMES[a.variant || a.item];
    }

    // Where to aim: solve for where the player will be when the throw arrives (the flight time
    // depends on the distance, so it is iterated), a little off (`spread`).
    aimPoint(e, it, from, now, T = e.target) {
        const cfg = this.cfg;
        const q = new THREE.Vector3();
        if (!e.seesPlayer && e.mem.known(T) && T === e.target) {
            e.mem.predict(T, now, q);
        } else {
            let flight = 0.8;
            for (let i = 0; i < 3; i++) {
                this.predict(T, flight * cfg.lead, q);
                flight = clampN(Math.hypot(q.x - from.x, q.z - from.z) / it.speed, it.tMin, it.tMax);
            }
        }
        const sp = it.spread || 0;
        q.x += (Rng.ai() - 0.5) * 2 * sp;
        q.z += (Rng.ai() - 0.5) * 2 * sp;
        const floor = T.nav && T.nav.floor !== undefined ? T.nav.floor : T.pos.y;
        q.y = it.lob ? floor + 0.2 : (e.seesPlayer ? T.pos.y : floor) + 1.0;
        return q;
    }

    // Launch velocity to land on `to` after a flight time from the item's speed, flattened when
    // the arc would hit the ceiling.
    ballistic(from, to, it, scale = 1) {
        const g = GRAV * (it.gravity || 1);
        const dx = to.x - from.x;
        const dz = to.z - from.z;
        let T = clampN(Math.hypot(dx, dz) / it.speed, it.tMin, it.tMax) * scale;
        const B = Enemies.room && Enemies.room.bounds;
        const top = (B ? B.H : 9) - 0.8;
        let vy = 0;
        for (let k = 0; k < 8; k++) {
            vy = (to.y - from.y) / T + 0.5 * g * T;
            const apex = vy > 0 ? from.y + vy * vy / (2 * g) : from.y;
            if (apex <= top) {
                break;
            }
            T *= 0.85;
        }
        return new THREE.Vector3(dx / T, vy, dz / T);
    }

    release(e, a, now) {
        const T = e.target;
        const from = e.holdPoint(new THREE.Vector3());
        if (a.item === 'capling') {
            const held = e.held.filter(c => !c.dead && c.action && c.action.carry);
            if (!held.length) {
                e.held = [];
                return;
            }
            if (!T) {
                this.dropHeld(e);
                return;
            }
            e.held = [];
            // A ring of landing spots round where the player will be: a few metres off, spread
            // round them so they are surrounded, each on a lob you can see coming.
            const it = this.def.items.capling;
            const q = this.aimPoint(e, it, from, now);
            const base = Math.atan2(from.x - q.x, from.z - q.z);
            const nav = Enemies.nav;
            for (let k = 0; k < held.length; k++) {
                const ang = base + (k - (held.length - 1) / 2) * (Math.PI * 1.6 / Math.max(1, held.length)) + (Rng.ai() - 0.5) * 0.4;
                const r = it.ring[0] + Rng.ai() * (it.ring[1] - it.ring[0]);
                let x = q.x + Math.sin(ang) * r;
                let z = q.z + Math.cos(ang) * r;
                const c = nav.cell(x, z);
                if (nav.blocked[c]) {
                    const o = nav.nearest(x, z, i => nav.open(i), 6);
                    if (o >= 0) {
                        x = nav.cx(o);
                        z = nav.cz(o);
                    }
                }
                const to = new THREE.Vector3(x, Enemies.floorAt(x, T.pos.y + 0.5, z), z);
                held[k].launch(this.ballistic(held[k].pos, to, it, 0.9 + Rng.ai() * 0.25), it.stun);
                e.thrown.push(held[k]);
            }
            return;
        }
        if (!T) {
            return;
        }
        if (a.item === 'trap') {
            // One where the player is heading and the rest across their path, so they must turn.
            const it = this.def.items.trap;
            const q = this.aimPoint(e, it, from, now);
            const k = this.trk.get(T.id);
            let ax = k && k.speed > 1 ? k.v.x : q.x - from.x;
            let az = k && k.speed > 1 ? k.v.z : q.z - from.z;
            const al = Math.hypot(ax, az) || 1;
            ax /= al;
            az /= al;
            const nav = Enemies.nav;
            for (let j = 0; j < it.count; j++) {
                const side = j === 0 ? 0 : (j % 2 ? 1 : -1) * (it.across[0] + Rng.ai() * (it.across[1] - it.across[0])) * Math.ceil(j / 2);
                let x = q.x - az * side + (Rng.ai() - 0.5) * 0.6;
                let z = q.z + ax * side + (Rng.ai() - 0.5) * 0.6;
                if (nav.blocked[nav.cell(x, z)]) {
                    const o = nav.nearest(x, z, c => nav.open(c), 6);
                    if (o >= 0) {
                        x = nav.cx(o);
                        z = nav.cz(o);
                    }
                }
                const to = new THREE.Vector3(x, Enemies.floorAt(x, T.pos.y + 0.5, z) + 0.1, z);
                EnemyShots.fire('hm-trap', from, this.ballistic(from, to, it, 0.9 + 0.12 * j), e, it);
            }
            return;
        }
        const it = this.def.items[a.variant];
        const q = this.aimPoint(e, it, from, now);
        EnemyShots.fire('hm-' + a.variant, from, this.ballistic(from, q, it), e, it);
    }

    runAction(e, a, dt, now) {
        const cfg = this.cfg;
        const T = e.target;
        switch (a.name) {
            case 'rise':
                e.stop();
                e.crouchTarget = 1 - hmEase(a.t / a.dur);
                if (a.t >= a.dur) {
                    e.crouchTarget = 0;
                    e.action = null;
                }
                return true;
            case 'dig':
                e.stop();
                e.turnRate = this.def.move.turn * 0.5;
                if (T) {
                    e.face(T.pos.x, T.pos.z);
                }
                if (a.t >= a.dur) {
                    e.turnRate = this.def.move.turn;
                    let n = 0;
                    if (a.item === 'capling') {
                        n = this.pullCaplings(e);
                        if (!n) {
                            e.action = null;
                            return true;
                        }
                    }
                    // Caplings are heavier and wriggle: a slower pull out of the pile.
                    e.action = { name: 'pull', t: 0, dur: cfg.pullTime * (n ? 1.4 : 1), item: a.item, variant: a.variant, n, lock: true };
                    e.thought = 'pulled out ' + (n ? n + ' ' : '') + HM_ITEM_NAMES[a.variant || a.item];
                }
                return true;
            case 'pull':
                e.stop();
                if (T) {
                    e.face(T.pos.x, T.pos.z);
                }
                if (a.t >= a.dur) {
                    if (a.item === 'heal') {
                        e.action = { name: 'eat', t: 0, dur: cfg.eatTime, bite: cfg.eatBite, item: 'heal', variant: 'heal', lock: true };
                        e.thought = 'crushing a healing mushroom into itself';
                    } else if (this.readyToThrow(e, a.item, now)) {
                        this.startThrow(e, a, now);
                    } else {
                        e.action = { name: 'hold', t: 0, dur: cfg.holdMax, item: a.item, variant: a.variant, n: a.n };
                        e.thought = 'holding ' + HM_ITEM_NAMES[a.variant || a.item] + ', looking for a shot';
                    }
                }
                return true;
            case 'hold':
                // Not locked: it may move (or run) to get a shot, the item held high.
                if (!T) {
                    return true;
                }
                if (!e.fleeing && (this.readyToThrow(e, a.item, now) || a.t >= a.dur)) {
                    this.startThrow(e, a, now);
                    return true;
                }
                // With Caplings in its fist it plants its feet and waits for a throw.
                if (a.item === 'capling') {
                    e.stop();
                    this.guess(e, T, now, _hdv);
                    e.face(_hdv.x, _hdv.z);
                    return true;
                }
                this.move(e, now);
                return true;
            case 'throw':
                e.stop();
                if (T && a.t < a.release) {
                    e.turnRate = this.def.move.turn * cfg.throwTurn;
                    this.guess(e, T, now, _hdv);
                    e.face(_hdv.x, _hdv.z);
                }
                if (!a.sent && a.t >= a.release) {
                    a.sent = true;
                    this.release(e, a, now);
                }
                if (a.t >= a.dur) {
                    e.action = null;
                    e.turnRate = this.def.move.turn;
                }
                return true;
            case 'eat':
                e.stop();
                if (!a.sent && a.t >= a.bite) {
                    a.sent = true;
                    e.hp = Math.min(e.maxHp, e.hp + e.maxHp * (this.def.tune || CONFIG.hoardmane).heal);
                    e.thought = 'healed';
                }
                if (a.t >= a.dur) {
                    e.action = null;
                }
                return true;
            case 'swipe':
                e.stop();
                if (a.t < a.wind && T) {
                    e.turnRate = this.def.move.turn * cfg.swipeTurn;
                    e.face(T.pos.x, T.pos.z);
                } else {
                    e.turnRate = this.def.move.turn * (e.rage ? cfg.rageTurn : 1);
                }
                if (!a.hit && a.t >= a.wind + cfg.swipeHitAt) {
                    a.hit = true;
                    this.backhand(e, a);
                }
                if (a.t >= a.dur) {
                    e.action = null;
                }
                return true;
            case 'roar':
                e.stop();
                if (a.t >= a.dur) {
                    e.action = null;
                }
                return true;
            case 'dying':
                return true;
            default:
                if (a.air) {
                    e.stop();
                    return true;
                }
                e.action = null;
                return false;
        }
    }
}

// ---- the def, and its projectiles and clouds (shared EnemyShots / Hazards kinds)

const HOARDMANE_DEF = {
    name: 'Hoardmane',
    color: 0xfff1a8,
    hp: 900,
    radius: 1.0,
    height: 4.3,
    cull: 3.8,          // frustum sphere radius (tall, with its pile)
    navRadius: 1.05,    // clearance its own nav grid keeps
    hearing: 1,
    move: {
        accel: 2.2,
        decel: 8,       // it stops hard, so it never slides into a dig or a throw
        turn: 0.9,      // rad/s holding its ground: a quick player can circle round to the pile
        reach: 3.5
    },
    brain: {
        senseEvery: 0.2,
        thinkEvery: 0.3,
        sight: 38,
        cone: 1.3,
        near: 6,
        spotGain: 3.5,
        eye: 3.0,           // eye height: high on its chest
        approach: 1.15,     // m/s closing in on the players (the player walks at 6)
        walk: 1.6,          // m/s repositioning
        flee: 7,            // m/s running from a player (faster than walking, slower than sprinting)
        fleeAccel: 9,
        fleeTurn: 7,        // turn rate multiplier while running (it spins round to bolt)
        fleeDist: 11,       // a player this close and coming at it makes it run...
        fleeClosing: 1,     // ...when closing faster than this (m/s)...
        fleePanic: 7,       // ...or this close whatever they do
        fleeStop: 17,       // it stops running at this distance
        fleeReach: 16,      // how far one dash may go
        fleeMax: 4,         // seconds before it rethinks a dash
        keepMin: 10,        // range it keeps: never nearer than this...
        keep: 17,           // ...ideally this...
        keepMax: 28,        // ...never further than this
        behind: 5,          // metres behind the nearest other enemy when they push in
        moveMax: 12,        // how far a new spot may be
        spotHold: 2.5,      // seconds before it rethinks a spot
        lostMove: 1.0,      // seconds without sight before it moves
        firstDig: [1, 2],   // seconds from waking to its first dig
        digEvery: [3, 4.5], // seconds between digs
        digTime: [2, 2.8],  // how long a dig takes
        digSafe: 10,        // only digs with no player this close
        digMemory: 12,      // only digs if it saw a player this recently
        redig: 1.5,         // after a backhand broke off a dig or a throw
        riseTime: 1.2,
        pullTime: 0.7,      // the item held up before it is thrown or eaten
        holdMax: 3,         // a direct throw waits this long for sight, then goes anyway
        throwTime: 1.05,
        throwWind: 0.45,
        throwTurn: 2,       // turn rate multiplier while winding up a throw
        eatTime: 1.5,
        eatBite: 0.7,
        roarTime: 2,
        lead: 0.9,          // share of the predicted movement it leads throws by
        swipeTime: 1.3,
        swipeWind: 0.6,     // wind-up: time to get out of reach
        swipeHitAt: 0.1,    // after the wind-up
        swipeReach: 4.8,    // the backhand's reach once it swings (a little more than the trigger)
        swipeArc: 1.9,      // rad either side of facing
        swipeDmg: 28,
        swipeKnock: 15,
        swipeStun: 0.6,
        swipeCd: 1.4,
        rageSwipeCd: 0.8,
        swipeTurn: 3,       // turn rate multiplier while winding up a backhand
        rageTurn: 3.5,      // and while berserk (galloping, it has to steer)
        panicTurn: 2,       // and for `panicFor` seconds after its pile is shot
        panicFor: 1.5,
        healChance: 0.4,    // chance a dig is a healing mushroom while it is hurt...
        healCooldown: 14,   // ...at most this often (outside the attack deck)
        limbMult: 0.75      // arms and legs
    },
    // Thrown items: `speed` sets the flight time (clamped to `tMin`..`tMax`), `spread` the aim error
    // in metres, `lob` = may be thrown over cover.
    items: {
        spore: { speed: 11, tMin: 0.9, tMax: 1.7, spread: 0.6, lob: true },
        slime: { speed: 16, tMin: 0.4, tMax: 1.1, spread: 0.3, damage: 6, slow: 0.45, slowFor: 3.5, splash: 3.2, splashSlow: 0.6, splashFor: 2.5 },
        gas: { speed: 12, tMin: 0.9, tMax: 1.6, spread: 0.6, lob: true },
        rock: { speed: 21, tMin: 0.35, tMax: 1.0, spread: 0.25, damage: 32, knock: 12, stun: 0.5, splash: 2.5, splashDmg: 12, splashKnock: 6 },
        log: { speed: 18, tMin: 0.4, tMax: 1.1, spread: 0.25, damage: 30, knock: 14, stun: 0.6, splash: 2.8, splashDmg: 12, splashKnock: 6 },
        capling: { speed: 11, tMin: 0.9, tMax: 1.5, spread: 0.4, count: [2, 4], ring: [2.5, 4], stun: 0.4, cooldown: 22 },
        // Bear traps: `count` thrown at once, one where the player is heading and the rest `across` m
        // to either side of their path.
        trap: { speed: 11, tMin: 0.8, tMax: 1.4, spread: 0.3, lob: true, count: 3, across: [1.6, 2.4] }
    },
    hazards: {
        spores: { radius: 5.5, dur: 4, burst: 16, falloff: 0.5, dps: 3, tick: 0.5, height: 2.6, shake: 0.4 },
        gas: { radius: 6.5, dur: 9, dps: 7, tick: 0.5, height: 2.8, grow: [0.35, 1.2] },
        puddle: { radius: 3.4, dur: 6, slow: [0.55, 0.6], tick: 0.3, height: 1 },
        // A trap arms after `arm` s, snaps on the first player inside `radius` (damage and a near-root),
        // and rusts away after `dur` s if nobody steps in it.
        trap: { radius: 0.95, dur: 25, arm: 0.6, trigger: true, snapDmg: 14, snapSlow: [0.12, 1.3], linger: 0.9, height: 1.2 }
    },
    // Room for its body, on the floor, well away from the entrance.
    spawnFits(nav, i, room) {
        if (nav.cz(i) > room.spawn.z - CONFIG.hoardmane.spawnBack) {
            return false;
        }
        const x0 = i % nav.nx;
        const z0 = Math.floor(i / nav.nx);
        for (let dz = -3; dz <= 3; dz++) {
            for (let dx = -3; dx <= 3; dx++) {
                const x = x0 + dx;
                const z = z0 + dz;
                if (x < 0 || z < 0 || x >= nav.nx || z >= nav.nz) {
                    return false;
                }
                const c = z * nav.nx + x;
                if (nav.blocked[c] || nav.over[c] || nav.h[c] > 0.3) {
                    return false;
                }
            }
        }
        return true;
    },
    mind: def => new HoardmaneMind(def),
    create: (def, x, y, z) => new Hoardmane(def, x, y, z)
};

(() => {
    const D = HOARDMANE_DEF;
    const col = hex => new THREE.Color(hex);
    const spore = col(0xf3ee9a);
    const slime = col(0x39ff5a);
    const gas = col(0xb04dff);
    const dust = col(0x8a8178);
    const em = (p, color, n, speed, life, o) => Enemies.fx.burst(p, n, color, speed, life, o);
    const trail = (color, rate, grav) => (p, dt) => {
        if (Math.random() < dt * rate) {
            Enemies.fx.emit(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, color, 0.6, grav, 1.5);
        }
    };
    const flat = v => {
        const d = new THREE.Vector3(v.x, 0, v.z);
        return d.lengthSq() > 1e-6 ? d.normalize() : d;
    };
    // Direct hits hurt the player they touched; heavy things also hurt anyone near the impact.
    const direct = (p, who, at) => {
        const it = p.data;
        if (who) {
            Players.hurt(who, it.damage, { from: p.pos, dir: flat(p.vel), knock: it.knock || 0, stun: it.stun || 0, push: it.knock ? 0 : 3, shake: it.knock ? 0.9 : 0.3, by: p.by });
        }
        if (it.splash && it.splashDmg) {
            for (const T of Enemies.targets) {
                if (T === who) {
                    continue;
                }
                const d = Math.hypot(T.pos.x - at.x, T.pos.z - at.z);
                if (d < it.splash && Math.abs(T.pos.y + 0.9 - at.y) < 2) {
                    const dir = flat(new THREE.Vector3(T.pos.x - at.x, 0, T.pos.z - at.z));
                    Players.hurt(T, it.splashDmg * (1 - 0.5 * d / it.splash), { from: at, dir, knock: it.splashKnock, push: 0, shake: 0.5, by: p.by });
                }
            }
        }
    };

    EnemyShots.register('hm-spore', {
        radius: 0.42, spin: 3, life: 6,
        mesh: () => HoardmaneKit.itemMesh('spore'),
        trail: trail(spore, 30, -0.2),
        burst(p, at) {
            em(at, spore, 50, 5, 1, { up: 0.6, grav: 0.5 });
            Sfx.clip('hm-puff', at);
            CommFX.ring(at, HM_ITEM_COLOR.spore, D.hazards.spores.radius, 0.6);
            Enemies.shake(0.3, at);
        },
        hit(p, at) {
            Hazards.spawn('hm-spores', at, { by: p.by });
        }
    });
    EnemyShots.register('hm-slime', {
        radius: 0.36, spin: 5, life: 5,
        mesh: () => HoardmaneKit.itemMesh('slime'),
        trail: trail(slime, 25, 4),
        burst(p, at) {
            em(at, slime, 36, 4.5, 0.6, { grav: 8 });
            Sfx.clip('hm-squelch', at);
            CommFX.ring(at, HM_ITEM_COLOR.slime, D.items.slime.splash, 0.5);
        },
        hit(p, at, who) {
            const it = p.data;
            direct(p, who, at);
            if (who) {
                Players.slow(who, it.slow, it.slowFor);
            }
            for (const T of Enemies.targets) {
                if (T !== who && Math.hypot(T.pos.x - at.x, T.pos.z - at.z) < it.splash && Math.abs(T.pos.y + 0.9 - at.y) < 2.5) {
                    Players.slow(T, it.splashSlow, it.splashFor);
                }
            }
            Hazards.spawn('hm-puddle', at, { by: p.by });
        }
    });
    EnemyShots.register('hm-gas', {
        radius: 0.3, spin: 6, life: 6,
        mesh: () => HoardmaneKit.itemMesh('gas'),
        trail: trail(gas, 30, -0.3),
        burst(p, at) {
            em(at, gas, 30, 3.5, 0.8, { up: 0.5, grav: 0 });
            Sfx.clip('hm-hiss', at);
            HoardmaneKit.spill(at, 3, 2, ['bitBolt']);
        },
        hit(p, at) {
            Hazards.spawn('hm-gas', at, { by: p.by });
        }
    });
    for (const [kind, key, bits] of [['hm-rock', 'rock', 'bitShard'], ['hm-log', 'log', 'bitSplinter']]) {
        EnemyShots.register(kind, {
            radius: key === 'rock' ? 0.52 : 0.55, spin: key === 'rock' ? 4 : 7, life: 5,
            mesh: () => HoardmaneKit.itemMesh(key),
            trail: trail(dust, 20, 2),
            burst(p, at) {
                em(at, dust, 26, 3.5, 0.8, { up: 0.3, grav: 2, drag: 2 });
                em(at, HoardmaneKit.colors[key], 10, 3, 0.5, { grav: 4 });
                CommFX.ring(at, HM_ITEM_COLOR[key], D.items[key].splash, 0.4);
                HoardmaneKit.spill(at, DETAIL.deathFx === 'simple' ? 3 : 8, 3.5, [bits]);
                Enemies.shake(0.5, at);
                Sfx.at('boom', at);
                Sfx.clip(key === 'rock' ? 'hm-clatter' : 'hm-logbump', at);
            },
            hit(p, at, who) {
                direct(p, who, at);
            }
        });
    }

    // Bear traps: a direct hit snaps on the player at once; otherwise it lands and waits.
    EnemyShots.register('hm-trap', {
        radius: 0.3, spin: 5, life: 5,
        mesh: () => HoardmaneKit.trapMesh(true),
        trail: trail(col(0xff2626), 14, 1),
        burst(p, at) {
            em(at, col(0xd0d4d8), 8, 2.5, 0.35, { grav: 10 });
            Sfx.clip('hm-clink', at);
        },
        hit(p, at, who) {
            const H = D.hazards.trap;
            if (who) {
                Players.hurt(who, H.snapDmg, { from: at, shake: 0.6, by: p.by });
                Players.slow(who, H.snapSlow[0], H.snapSlow[1]);
                return;
            }
            Hazards.spawn('hm-trap', at, { by: p.by });
        }
    });
    Hazards.register('hm-trap', Object.assign({
        look: {
            type: 'mesh',
            mesh: () => HoardmaneKit.trapMesh(false),
            draw(obj, z) {
                const H = z.def;
                const sprung = z.sprung !== undefined;
                const c = sprung ? hmEase((z.t - z.sprung) / 0.08) : Math.max(0, 1 - z.t / 0.25) * 0.6;
                HoardmaneKit.closeTrap(obj, c);
                // The pad glows once it is armed (and blinks just before).
                obj.userData.pad.visible = !sprung && (z.t >= H.arm || Math.sin(z.t * 40) > 0);
                if (sprung && !obj.userData.snapped) {
                    obj.userData.snapped = true;
                    em(obj.position, col(0xffd0a0), 14, 3.5, 0.3, { up: 1, grav: 10 });
                    Sfx.clip('hm-snap', obj.position);
                    Enemies.shake(0.35, obj.position);
                }
                const end = clamp01((z.t - (z.dur - 0.4)) / 0.4);
                obj.position.y = z.pos.y + 0.02 - 0.25 * end;
                obj.scale.setScalar(1 - 0.5 * end);
            }
        }
    }, D.hazards.trap));
    Hazards.register('hm-spores', Object.assign({
        look: { type: 'cloud', color: 0xe8e07a, color2: 0xb6c94a, puffs: 30, size: 2.4, opacity: 0.38, rise: 0.15, spores: 50 }
    }, D.hazards.spores));
    Hazards.register('hm-gas', Object.assign({
        look: { type: 'cloud', color: 0x9a52d8, color2: 0x5e2c8c, puffs: 40, size: 2.8, opacity: 0.4, rise: 0.02, spores: 30 }
    }, D.hazards.gas));
    Hazards.register('hm-puddle', Object.assign({
        look: { type: 'puddle', color: 0x1f9e3a, color2: 0x5cff7a, opacity: 0.55, spores: 10 }
    }, D.hazards.puddle));
})();

Enemies.register('hoardmane', HOARDMANE_DEF);
