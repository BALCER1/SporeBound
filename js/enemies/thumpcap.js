// Spitecap (internal id `thumpcap`): an uncommon fungal glass cannon. A small, wiry, two-legged
// fungal gunner (about 1.25 m to the top of its crest) hauling a living cannon bigger than itself
// (about 1.8 m) on its right shoulder. Pale faceted fungal limbs, a narrow chest and pinched waist,
// digitigrade legs on hooked root talons, a jagged charcoal shelf-fungus hood sweeping back into a
// rusty plum crest, slanted amber eyes over pale jaw flanges and a dark gill-slit mouth, a few dark
// plates on the chest and shoulders, pointed hip flaps, and three amber spore pods slung at the left
// hip. The cannon is one thick ivory stalk banded with dark shelf shell, a chunky dark breech housing
// with a fungal flap on its left side, an amber pressure bulb, three amber chamber lights, a trigger
// grip and a foregrip, and a flared three-lobed chanterelle muzzle with amber gills round a deep,
// dark bore. It keeps the internal names of the mortar gunner it replaced (the `thumpcap` type,
// `CONFIG.thumpcap`, `tc-*` shells, `ThumpcapKit` / `Thumpcap` / `ThumpcapMind`), so saves, spawn
// tables and the network format are unchanged.
// - It hangs back and lobs spore seed shells. To fire it plants its feet in a wide firing triangle,
//   tucks its cheek to the breech and raises the cannon along the real launch angle. Every salvo
//   empties all three chambers in one of four patterns (`ThumpcapMind.pickPattern`, `Rng.ai`).
//   Then it reloads at the side breech: it hefts the cannon off its shoulder and swings it down
//   until the bell thunks onto the floor, flicks the flap open, and for each round the right hand
//   snatches a pod from the hip sling and slams it in; it slaps the flap shut and heaves the cannon
//   back up. Loading is its main telegraph and the window to punish it.
// - It walks with the cannon shouldered, keeps its distance, backs off from advancing players and
//   braces (the old "plant") to fire. Spots: high ground (it climbs stairs onto ledges and balconies
//   on the Hoardmane's wide nav grid), the back of the room, and behind allies.
// - A player inside panic range makes it swing round, level the cannon from the hip and fire point
//   blank (with empty chambers it first jams one pod in at the breech).
// - No weak point, no armour: every part takes full damage.
// - Animation is procedural and cosmetic: a two-bone IK leg per side on a stride-matched gait (feet
//   stay planted while it walks, shuffle when it turns on the spot), arms on IK to the cannon's
//   grips, springs for bounce, sway, recoil, the crest, the breech flap and follow-through (`spr`,
//   `Math.random` timing), poses from the replicated action. It has a twitchy, cocky character:
//   quick darts of the head, weight shifting, foot taps, a gloat after every salvo.
// Its brain extends `HoardmaneMind` (motion tracking, prediction, the wide nav grid, ballistic arcs).
// It shares sightings with nearby fighting enemies of every type in both directions (`shareVision`),
// so it can shell a player an ally has spotted, at the position their shared memory predicts.
// Shells are `EnemyShots` kinds (`tc-shell`, `tc-heavy`, `tc-point`): finned seed husks with a spore
// trail that burst in a spore mushroom cloud (`GroundFX` flash, ring, crack and chunks). Every hit on
// a player goes through `Players.hurt` with knockback. Each launch and impact plays a synthesized
// sound (`Sfx.at`). Numbers are in `CONFIG.thumpcap`; senses in `THUMPCAP_DEF.brain`.
// Loads after hoardmane.js and reuses `HoardmaneMind`, `Hoardmane.prototype.walkTo`,
// `HoardmaneKit.shade`, `hmEase`, `hmLerp`, `hmBump`, `CaplingKit.paint` / `merge` / `flat` /
// `prng`, `mergeGeos`, `chip`, `solveTwoBone` and `boneQuat`.

const TC_PATTERNS = ['volley', 'cutoff', 'heavy', 'creep'];
const TC_PATTERN_NAMES = { volley: 'predictive volley', cutoff: 'cut-off', heavy: 'heavy single', creep: 'creeping barrage' };
// Amber: the glow of the gills, seams, chamber lights and shells.
const TC_GLOW = 0xf0a63a;
const TC_EYE = 0xf59a24;
// A pod goes into the breech this far through each loading step (0..1). The host counts a round
// loaded at that moment (`dropped`), so it is part of the timing, not only the look.
const TC_DROP = 0.72;
const _tcm = new THREE.Matrix4();
const _tcs = new THREE.Vector3();
const _tcq3 = new THREE.Quaternion();
const TC = {
    // The whole model's scale (cannon included; everything below is before it). `THUMPCAP_DEF`'s
    // height, eye, radius and cull follow it.
    scale: 1.15,
    // Legs (root space, +z ahead, y up from the floor): hips height standing, hip sockets either side,
    // bone lengths, how steeply the tarsus rises from the ball of the foot (the lifted heel), feet
    // either side of the centre, metres per step (the gait is matched to it, so feet stay planted),
    // and how high a foot lifts.
    hipY: 0.5, hipW: 0.09, thigh: 0.28, shin: 0.29, tarsus: 0.14, heel: 1.0,
    stance: 0.17, stride: 0.62, lift: 0.14,
    // Braced firing triangle: left foot forward and out, right foot back (root space x, z).
    braceL: [0.25, 0.27], braceR: [-0.21, -0.27],
    // The body (body space, origin at the hips): a forward-leaning spine, shoulders, arm bones, the
    // head joint and the head's scale (it is built small and scaled up); eyes and crest (head space).
    lean: 0.36, shX: 0.12, shY: 0.33, upper: 0.27, fore: 0.27,
    neck: [0, 0.39, 0.07], headS: 1.55, eyeAt: [0, 0.07, 0.083], crestAt: [0, 0.125, -0.035],
    // The cannon (gun space: barrel along +z, origin where it rides on the right shoulder): where it
    // sits (body space), its breech and muzzle ends, the bore, and how far it rises when carried.
    gunAt: [-0.235, 0.47, -0.04], back: -0.55, muzzle: 1.22, bore: 0.085, carry: 0.4,
    // Grips (gun space): rear trigger grip (right hand, which also loads), foregrip (left hand).
    rg: [0, -0.25, -0.37], fg: [0.02, -0.31, 0.25],
    // Where the left hand holds while aiming (closer to the shoulder, so the arm reaching across
    // passes in front of the neck, not through the face), and the breech's path between carrying and
    // loading (a curve whose two pulls are these offsets from its ends, body space): forward off the
    // right shoulder, then across in front of the chest, never through the body or the head.
    ag: [0.02, -0.2, 0.08], arcA: [-0.1, 0.06, 0.72], arcB: [-0.12, 0.06, 0.45],
    // The side breech (gun space): the flap's hinge and the port a pod is shoved into.
    hinge: [0.138, 0.095, -0.4], port: [0.12, -0.005, -0.4],
    // Reloading: the cannon swung down across the front (body space) and its yaw, the bell resting on
    // the floor ahead and to the right (the pitch is worked out from the floor), which brings the
    // breech round in front of the left hip with its port facing forward: the left hand loads it
    // from the sling on that hip while the right hand holds the foregrip.
    loadAt: [-0.02, 0.3, 0.36], loadYaw: -1.2,
    // The sling of pods on the left hip (hips space) and each pod in it (sling space).
    sling: [0.115, -0.02, 0.05], podAt: [[-0.025, -0.115, 0.035], [0.035, -0.125, 0.005], [0.0, -0.13, -0.045]],
    // Fallen on death: where the cannon ends up (root space) and its angles.
    rest: [-0.78, 0.2, 0.45], restRot: [-0.1, -0.3, 0.35],
    // Springs (stiffness, damping): bounce, side sway, fore-aft tip, recoil slide, the cannon's
    // bounce on the shoulder, the crest (raised +, flattened -) and the breech flap (its angle,
    // flicked open and slapped shut with a bounce).
    springs: { jig: [170, 12], wob: [90, 8], tip: [80, 8], rec: [150, 13], gun: [120, 9], crest: [150, 7], flap: [320, 15] }
};
// Knees bend forward and a little out; elbows: the left out, down and forward (so the arm reaching
// across to the foregrip wraps round in front of the chest and under the head), the right out to the
// side and back (on the trigger grip behind the shoulder).
const TC_KNEE = [new THREE.Vector3(0.55, 0, 1).normalize(), new THREE.Vector3(-0.55, 0, 1).normalize()];
const TC_POLE = [new THREE.Vector3(0.55, -0.6, 0.6).normalize(), new THREE.Vector3(-0.75, 0.1, -0.6).normalize()];
// The left elbow's direction per pose: forward when aiming (round in front of the neck), out to the left when
// levelling it at the hip in a panic or reaching for the sling while loading.
const TC_POLE_OUT = new THREE.Vector3(1, -0.3, 0.45).normalize();
const TC_POLE_FWD = new THREE.Vector3(0.3, -0.35, 1).normalize();
const _tcv5 = new THREE.Vector3();
const TC_COLOR = {
    // Charcoal / walnut shell, pale fungal flesh, rusty plum crest and flaps, amber, the deep bore.
    shell: 0x302723, shellHi: 0x514036, flesh: 0xd8c59f, fleshDark: 0xa58b67, crest: 0x743f43, crestHi: 0x9a554c,
    amber: 0xe7a238, amberHi: 0xffd17b, amberDark: 0xa8641c, bore: 0x1b1513, root: 0x5a4330, rootDark: 0x3b2b1e,
    talon: 0x6e5a42
};
const _tcv = new THREE.Vector3();
const _tcv2 = new THREE.Vector3();
const _tcv3 = new THREE.Vector3();
const _tcv4 = new THREE.Vector3();
const _tcq = new THREE.Quaternion();
const _tcq2 = new THREE.Quaternion();

const ThumpcapKit = {
    ready: false,
    build() {
        if (this.ready) {
            return;
        }
        this.ready = true;
        this.mat = {
            // Flesh, cannon stalk, pods, roots: matte, with a little lift so shadowed ivory stays pale.
            matte: new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x100d0a, vertexColors: true }),
            // The shell plates, hood, crest, flaps and housing: faceted with a soft sheen.
            shell: new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x2a2620, shininess: 18, flatShading: true, vertexColors: true }),
            glow: new THREE.MeshBasicMaterial({ color: TC_GLOW }),
            // Eyes are painted; the colour fades them on death (cloned per dying Spitecap).
            eye: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }),
            flash: new THREE.MeshBasicMaterial({ color: 0xffffff }),
            // The optional landing marker (`CONFIG.thumpcap.landMarker`): a faint ring at the blast
            // radius and a disc filling it in the last moment. Shared by every marker.
            ring: new THREE.MeshBasicMaterial({
                color: TC_GLOW, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false,
                side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3
            }),
            fill: new THREE.MeshBasicMaterial({
                color: TC_GLOW, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false,
                side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2
            })
        };
        this.glowColor = new THREE.Color(TC_GLOW);
        this.spore = new THREE.Color(0xffd17b);
        this.haze = new THREE.Color(0xd9cdb0);
        this.smoke = new THREE.Color(0xa59a86);
        this.flesh = new THREE.Color(0xd8c59f);
        this.fibre = new THREE.Color(0xe6d6b0);
        this.dust = new THREE.Color(0x6e6258);
        this.chip = new THREE.Color(0x514036);
        this.eyeColor = new THREE.Color(0xffffff);
        this.ringGeo = new THREE.RingGeometry(0.93, 1, 40).rotateX(-Math.PI / 2);
        this.discGeo = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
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
            const key = o.isMesh && o.geometry.userData.tcKey;
            if (key) {
                o.geometry = this.geo[key];
            }
        });
    },

    // Particle counts follow Settings > Graphics (at least one).
    count(n) {
        return Math.max(1, Math.round(n * Math.min(1, DETAIL.particles)));
    },

    // A soft puff of smoke or spores (GroundFX's sized, normal-blended dust), with its own drag.
    puff(p, v, color, s0, s1, life, alpha, drag) {
        GroundFX.init();
        GroundFX.sync();
        GroundFX.spawnDust(p, v, color, s0, s1, life, alpha);
        if (drag !== undefined) {
            GroundFX.dust[(GroundFX.dustNext + GroundFX.MAX_DUST - 1) % GroundFX.MAX_DUST].drag = drag;
        }
    },

    // Every piece is built once per detail level. Detail only changes curve segments and a few
    // decorations; the pieces (and so the part ids) are the same at every level.
    makeGeo(level) {
        const V = THREE.Vector3;
        const n = (v, min = 3) => DETAIL.seg(level, v, min);
        const lo = level === 'potato';
        const hi = level === 'high';
        const TAU = Math.PI * 2;
        const H = Math.PI / 2;
        const C = TC_COLOR;
        const col = hex => new THREE.Color(hex);
        const paint = (g, hex) => CaplingKit.paint(g, hex);
        const merge = list => CaplingKit.merge(list.filter(Boolean));
        const flat = g => CaplingKit.flat(g);
        const facet = (g, fn) => HoardmaneKit.shade(flat(g), fn);
        const hash = f => {
            const x = Math.sin(f * 12.9898 + 7.3) * 43758.5453;
            return x - Math.floor(x);
        };
        // Two-tone faceting: faces turned up take the light colour, faces turned down the dark one,
        // with a little variation per face.
        const two = (g, hexA, hexB, seed = 0, k = 0.25) => {
            const A = col(hexA);
            const B = col(hexB);
            return facet(g, (x, y, z, nx, ny, nz, c, f) => c.copy(B).lerp(A, clamp01(0.45 + ny * 0.6 + nz * 0.12 + (hash(f + seed) - 0.5) * k)));
        };
        const box = (w, h, d, a = 1, b = 1, c = 1) => new THREE.BoxGeometry(w, h, d, a, b, c);
        // A cylinder along +z from z0 (radius r0) to z1 (radius r1).
        const cylZ = (r0, r1, z0, z1, seg, open = true, hs = 1) => new THREE.CylinderGeometry(r1, r0, z1 - z0, seg, hs, open)
            .rotateX(H).translate(0, 0, (z0 + z1) / 2);
        // A flattened pyramid pointing +y from the origin (plates, spikes, crest, talons).
        const spike = (len, w, t, sides = 4) => new THREE.ConeGeometry(w, len, sides).translate(0, len / 2, 0).scale(1, 1, t);
        // Turned so +y points along `dir`, then moved to `p`.
        const place = (g, p, dir) => g.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), dir.clone().normalize()), new V(1, 1, 1)));
        // A cord or root from point to point.
        const stick = (a, b, r, seg = 4) => {
            const d = new V().subVectors(b, a);
            const g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, true).translate(0, d.length() / 2, 0);
            return g.applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.normalize()), new V(1, 1, 1)));
        };
        // Stacked prisms: [radius, y] from the joint down (limb bones hang along -y).
        const segs = (list, seg) => {
            const out = [];
            for (let i = 0; i < list.length - 1; i++) {
                const [r0, y0] = list[i];
                const [r1, y1] = list[i + 1];
                out.push(new THREE.CylinderGeometry(r0, r1, y0 - y1, seg, 1, false).rotateY(Math.PI / seg).translate(0, (y0 + y1) / 2, 0));
            }
            return mergeGeos(out);
        };
        const ls = hi ? 7 : lo ? 5 : 6;
        // A curved, pointed plate (a feather of shelf fungus): a flattened cone pointing +y from the
        // origin, `t` thick, its tip bent `bend` m toward -z.
        const leaf = (len, w, t, bend, sides = hi ? 6 : 5) => {
            const g = new THREE.ConeGeometry(w, len, sides, hi ? 3 : 2).translate(0, len / 2, 0).scale(1, 1, t);
            const p = g.attributes.position;
            for (let i = 0; i < p.count; i++) {
                const k = p.getY(i) / len;
                p.setZ(i, p.getZ(i) - bend * k * k);
            }
            g.computeVertexNormals();
            return g;
        };
        // Turned so +y points along `dir` and the flat side (-z, the way a leaf bends) faces `out`, then
        // moved to `p`.
        const aim = (g, p, dir, out) => {
            const y = dir.clone().normalize();
            const z = out.clone().addScaledVector(y, -out.dot(y)).normalize().negate();
            const x = new V().crossVectors(y, z);
            return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(p));
        };
        const shellA = C.shellHi;
        const shellB = C.shell;
        const tone = (g, plum, seed) => two(g, plum ? C.crestHi : shellA, plum ? C.crest : shellB, seed, 0.3);

        // ---- torso (body space, origin at the hips joint): a narrow chest on a pinched waist, angular
        // shoulder knobs, a keel of a breastbone, rib ridges and a ridged belly.
        const prof = [[0.001, -0.03], [0.05, -0.02], [0.058, 0.04], [0.062, 0.09], [0.074, 0.14], [0.095, 0.2], [0.114, 0.26], [0.12, 0.3],
            [0.108, 0.34], [0.075, 0.375], [0.04, 0.398], [0.001, 0.405]];
        const torsoG = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), n(10, 6)).scale(1, 1, 0.72);
        const ribs = [];
        if (!lo) {
            for (let k = 0; k < (hi ? 4 : 3); k++) {
                const y = 0.22 + k * 0.03;
                for (const s of [1, -1]) {
                    ribs.push(stick(new V(s * 0.03, y + 0.01, 0.085 - k * 0.002), new V(s * 0.1, y - 0.02, 0.045), 0.007, 3));
                }
            }
        }
        const torso = merge([
            two(torsoG, C.flesh, C.fleshDark, 1),
            two(mergeGeos([1, -1].map(s => chip(box(0.08, 0.07, 0.08, 2, 1, 1), 0.007, 2 + s).translate(s * TC.shX, TC.shY + 0.005, 0))), C.flesh, C.fleshDark, 2),
            two(stick(new V(0, 0.37, 0.01), new V(0, 0.44, 0.035), 0.036, ls), C.flesh, C.fleshDark, 3),
            // Breastbone keel and belly ridges.
            two(place(spike(0.16, 0.022, 0.8, 3), new V(0, 0.2, 0.07), new V(0, 1, 0.2)), C.flesh, C.fleshDark, 4),
            ...(lo ? [] : [0.07, 0.11, 0.15].map((y, i) => two(chip(box(0.07 - i * 0.008, 0.018, 0.02), 0.003, 9 + i).translate(0, y, 0.056 + i * 0.006), C.flesh, C.fleshDark, 5 + i))),
            ribs.length ? two(mergeGeos(ribs), C.fleshDark, C.fleshDark, 8) : null
        ]);
        // Shell plates (body space): three curved plates over the chest, and the mane: two layers of
        // curling plates round the neck, over the left shoulder and down the back (shorter on the
        // right, under the cannon). Every few is rusty plum.
        const plateList = [
            [0.15, 0.062, new V(0.05, 0.37, 0.07), new V(0.3, -1, 0.35), new V(0.4, 0, 1), 0],
            [0.15, 0.062, new V(-0.05, 0.37, 0.07), new V(-0.3, -1, 0.35), new V(-0.4, 0, 1), 0],
            [0.12, 0.052, new V(0, 0.29, 0.085), new V(0, -1, 0.3), new V(0, 0, 1), 1]
        ];
        const ring = (count, y, r, len, w, up, back, from, to, plumEvery, seed) => {
            for (let k = 0; k < count; k++) {
                const a = hmLerp(from, to, count > 1 ? k / (count - 1) : 0.5);
                const sx = Math.sin(a);
                const cz = Math.cos(a);
                const right = sx < -0.3 ? 0.65 : 1;
                const j = hash(k + seed) - 0.5;
                plateList.push([len * right * (1 + 0.25 * j), w * (1 + 0.2 * j), new V(sx * r, y + 0.01 * j, cz * r * 0.75 - 0.015),
                    new V(sx * 0.7, up, cz * 0.6 - back), new V(sx, 0.25, cz), (k + seed) % plumEvery === 0 ? 1 : 0]);
            }
        };
        ring(hi ? 13 : lo ? 7 : 9, 0.37, 0.095, 0.25, 0.05, 0.85, 0.45, Math.PI * 0.32, Math.PI * 1.62, 4, 0);
        ring(hi ? 9 : lo ? 4 : 6, 0.31, 0.11, 0.27, 0.058, 0.35, 1.0, Math.PI * 0.55, Math.PI * 1.45, 3, 1);
        const plates = merge(plateList.map(([len, w, p, dir, out, plum], i) => tone(aim(leaf(len, w, 0.22, len * 0.35), p, dir, out), plum, i * 3)));
        // Pelvis (hips space): a small block and a knotted root belt.
        const pelvis = merge([
            two(chip(box(0.16, 0.1, 0.11, 2, 1, 1), 0.006, 4).translate(0, -0.015, 0), C.fleshDark, C.root, 5),
            two(new THREE.TorusGeometry(0.078, 0.015, 4, n(14, 7)).rotateX(H).scale(1, 1, 0.75).translate(0, 0.03, 0), C.root, C.rootDark, 6),
            two(new THREE.IcosahedronGeometry(0.022, 0).translate(0.06, 0.03, 0.04), C.root, C.rootDark, 7)
        ]);
        // Pointed hip flaps (flap joint, hips space): curled leaves of shell and rusty plum round the
        // waist, longest behind.
        const flapN = hi ? 12 : lo ? 7 : 9;
        const flaps = merge(Array.from({ length: flapN }, (_, i) => {
            const a = (i / flapN) * TAU;
            const len = 0.15 + 0.07 * (0.5 - 0.5 * Math.cos(a)) + 0.02 * hash(i);
            const g = aim(leaf(len, 0.048, 0.22, -0.05), new V(Math.sin(a) * 0.075, 0.015, Math.cos(a) * 0.06),
                new V(Math.sin(a) * 0.35, -1, Math.cos(a) * 0.35), new V(Math.sin(a), 0, Math.cos(a)));
            return tone(g, i % 2 === 0, 20 + i);
        }));

        // ---- head (head space, origin at the neck; scaled by `TC.headS`): a wedge of pale fungal flesh
        // pulled forward into a pointed lower face, cheek wedges, pale jaw flanges either side of a dark
        // gill-slit mouth, slits of nostrils, dark sockets for the eyes and little plum frills behind
        // the cheeks. The hood is a low jagged shelf-fungus brow (`hood`, shell) with curling points
        // sweeping back; the crest (`crest`, plum) is on its own joint for follow-through.
        const skullG = new THREE.SphereGeometry(0.085, n(10, 6), n(7, 4)).scale(0.92, 0.8, 1.05);
        {
            const p = skullG.attributes.position;
            for (let i = 0; i < p.count; i++) {
                const x = p.getX(i);
                const y = p.getY(i);
                const z = p.getZ(i);
                const k = clamp01(z / 0.089);
                const low = clamp01(0.55 - y / 0.068);
                p.setXYZ(i, x * (1 - 0.4 * k * low), y - 0.014 * k * low, z + 0.05 * k * k * low);
            }
            skullG.computeVertexNormals();
        }
        const jaw = s => place(spike(0.058, 0.026, 0.6, hi ? 4 : 3), new V(s * 0.03, 0.045, 0.098), new V(s * 0.4, -0.8, 0.5));
        const cheek = s => place(spike(0.07, 0.02, 0.5, 3), new V(s * 0.055, 0.055, 0.06), new V(s * 1, -0.15, -0.5));
        const darkBits = [
            box(0.05, 0.012, 0.05).rotateX(0.3).translate(0, 0.035, 0.1),
            ...[1, -1].map(s => box(0.06, 0.026, 0.012).rotateZ(s * 0.4).translate(s * 0.04, 0.072, 0.084))
        ];
        if (!lo) {
            darkBits.push(...[1, -1].map(s => box(0.006, 0.004, 0.012).rotateY(s * 0.5).translate(s * 0.012, 0.052, 0.128)));
            for (let k = 0; k < (hi ? 4 : 2); k++) {
                const x = (k - (hi ? 1.5 : 0.5)) * 0.011;
                darkBits.push(box(0.004, 0.022, 0.006).rotateX(0.4).translate(x, 0.017, 0.105));
            }
        }
        const head = merge([
            two(skullG.translate(0, 0.075, 0.015), C.flesh, C.fleshDark, 7, 0.15),
            two(stick(new V(0, -0.07, -0.01), new V(0, 0.04, 0.005), 0.038, ls), C.flesh, C.fleshDark, 8),
            two(mergeGeos([jaw(1), jaw(-1), cheek(1), cheek(-1)]), C.flesh, C.fleshDark, 9),
            paint(mergeGeos(darkBits), C.bore),
            lo ? null : two(mergeGeos([1, -1].map(s => aim(leaf(0.07, 0.025, 0.3, 0.02, 4), new V(s * 0.07, 0.07, -0.01), new V(s * 0.8, 0.3, -1), new V(s, 0, 0)))),
                C.crestHi, C.crest, 10)
        ]);
        const hs = hi ? 4 : 3;
        const hoodG = new THREE.SphereGeometry(0.105, n(12, 7), hs, 0, TAU, 0, 1.25).scale(1, 0.62, 1.18);
        {
            const p = hoodG.attributes.position;
            const ws = hoodG.parameters.widthSegments + 1;
            for (let i = 0; i < p.count; i++) {
                const row = Math.floor(i / ws);
                const col = i % ws;
                let x = p.getX(i);
                let y = p.getY(i);
                let z = p.getZ(i);
                if (row === hs) {
                    // A jagged rim: every other point juts out and down.
                    const j = col % 2 ? 1.24 : 0.95;
                    x *= j;
                    z *= j;
                    y -= col % 2 ? 0.02 : 0;
                }
                // An angry V brow over the eyes.
                if (z > 0) {
                    y -= 0.02 * clamp01(z / 0.11) * clamp01(1 - Math.abs(x) / 0.07);
                }
                p.setXYZ(i, x, y, z);
            }
            hoodG.computeVertexNormals();
        }
        // Points along the back and sides of the hood, curling back (x, z on the hood, length, direction).
        const hoodSpikes = [[0.05, -0.06, 0.15, new V(0.5, 0.25, -1)], [-0.05, -0.06, 0.15, new V(-0.5, 0.25, -1)],
            [0.022, -0.08, 0.17, new V(0.2, 0.4, -1)], [-0.022, -0.08, 0.17, new V(-0.2, 0.4, -1)]];
        if (!lo) {
            hoodSpikes.push([0.08, -0.01, 0.11, new V(1, 0, -0.6)], [-0.08, -0.01, 0.11, new V(-1, 0, -0.6)]);
        }
        if (hi) {
            hoodSpikes.push([0.07, -0.04, 0.12, new V(0.9, -0.3, -0.8)], [-0.07, -0.04, 0.12, new V(-0.9, -0.3, -0.8)]);
        }
        const hood = merge([
            two(hoodG.rotateX(0.1).translate(0, 0.106, -0.004), shellA, shellB, 11, 0.3),
            ...hoodSpikes.map(([x, z, len, dir], i) => tone(aim(leaf(len, 0.036, 0.3, len * 0.3), new V(x, 0.125, z), dir, new V(x, 1, 0)), false, 12 + i))
        ]);
        const crestList = [
            [0, 0.25, 0.045, new V(0, 0.75, -0.65)],
            [0.035, 0.18, 0.035, new V(0.35, 0.6, -0.75)],
            [-0.035, 0.18, 0.035, new V(-0.35, 0.6, -0.75)]
        ];
        if (!lo) {
            crestList.push([0, 0.15, 0.032, new V(0, 0.35, -1)]);
        }
        if (hi) {
            crestList.push([0.05, 0.13, 0.028, new V(0.7, 0.45, -0.6)], [-0.05, 0.13, 0.028, new V(-0.7, 0.45, -0.6)]);
        }
        const crest = merge(crestList.map(([x, len, w, dir], i) =>
            two(aim(leaf(len, w, 0.3, len * 0.25), new V(x, 0, -0.012 * i), dir, new V(x * 8, 1, 0.4)), C.crestHi, C.crest, 30 + i)));
        // Eyes (eye joint): slanted amber slits, outer corners up, a bright core.
        const eyes = facet(mergeGeos([1, -1].map(s => new THREE.OctahedronGeometry(1, hi ? 1 : 0).scale(0.037, 0.014, 0.01).rotateZ(s * 0.4).translate(s * 0.04, 0, 0.006))),
            (x, y, z, nx, ny, nz, c) => c.set(Math.abs(Math.abs(x) - 0.04) < 0.014 ? 0xffd27a : TC_EYE));

        // ---- limbs: pale faceted prisms with a little muscle, thicker at the joints, pointed elbows,
        // three clawed fingers and a thumb, a spur at the heel and hooked root talons
        const upper = merge([
            two(chip(segs([[0.036, 0.02], [0.044, -0.04], [0.041, -0.13], [0.031, -0.21], [0.03, -TC.upper]], ls), 0.003, 40), C.flesh, C.fleshDark, 40),
            two(aim(leaf(0.075, 0.026, 0.6, 0.015, 4), new V(0, -TC.upper, 0.012), new V(0, 0.25, 1), new V(0, 1, 0)), C.fleshDark, C.talon, 41)
        ]);
        const fore = merge([
            two(chip(segs([[0.031, 0.01], [0.04, -0.06], [0.033, -0.16], [0.024, -TC.fore]], ls), 0.003, 42), C.flesh, C.fleshDark, 42),
            two(new THREE.OctahedronGeometry(0.027, 0).scale(1.1, 0.8, 1).translate(0, -TC.fore + 0.01, 0), C.flesh, C.fleshDark, 43)
        ]);
        // The hand (wrist space, hanging -y, fingers curling toward +z round a grip).
        const finger = (x, len, curl) => {
            const a = len * 0.55;
            const b = len * 0.45;
            const g1 = box(0.016, a, 0.018).translate(0, -a / 2, 0).rotateX(-curl);
            const y1 = -a * Math.cos(curl);
            const z1 = a * Math.sin(curl);
            const g2 = box(0.014, b, 0.016).translate(0, -b / 2, 0).rotateX(-curl * 2.1).translate(0, y1, z1);
            const tipY = y1 - b * Math.cos(curl * 2.1);
            const tipZ = z1 + b * Math.sin(curl * 2.1);
            const claw = place(spike(0.02, 0.007, 1, 3), new V(0, tipY, tipZ), new V(0, Math.cos(curl * 3.2) * -1, Math.sin(curl * 3.2)));
            return { flesh: mergeGeos([g1, g2]).translate(x, -0.062, 0.006), claw: claw.translate(x, -0.062, 0.006) };
        };
        const fingers = [finger(-0.019, 0.07, 0.7), finger(0, 0.078, 0.75), finger(0.019, 0.066, 0.8)];
        const thumb = box(0.018, 0.05, 0.02).translate(0, -0.025, 0).rotateZ(-0.5).rotateX(-0.6).translate(0.03, -0.03, 0.02);
        const hand = merge([
            two(mergeGeos([chip(box(0.058, 0.064, 0.046), 0.004, 6).translate(0, -0.032, 0.004), thumb, ...fingers.map(f => f.flesh)]), C.flesh, C.fleshDark, 44),
            paint(mergeGeos(fingers.map(f => f.claw)), C.talon)
        ]);
        const thigh = merge([
            two(chip(segs([[0.05, 0.02], [0.058, -0.06], [0.053, -0.16], [0.038, -0.24], [0.036, -TC.thigh]], ls), 0.003, 44), C.flesh, C.fleshDark, 45),
            two(chip(box(0.062, 0.062, 0.052, 1, 2, 1), 0.004, 7).translate(0, -TC.thigh, 0.02), C.flesh, C.fleshDark, 46)
        ]);
        const shin = merge([
            two(segs([[0.037, 0.0], [0.034, -0.08], [0.029, -0.19], [0.023, -TC.shin]], ls), C.flesh, C.fleshDark, 47),
            lo ? null : two(box(0.012, 0.18, 0.014).translate(0, -0.12, -0.03), C.fleshDark, C.fleshDark, 48)
        ]);
        const tarsus = merge([
            two(segs([[0.026, 0.0], [0.023, -0.07], [0.02, -TC.tarsus]], ls), C.flesh, C.fleshDark, 49),
            two(new THREE.OctahedronGeometry(0.031, 0).scale(1, 1, 1.2), C.flesh, C.fleshDark, 50),
            // A hooked spur at the heel, pointing back.
            two(place(spike(0.06, 0.013, 1, 3), new V(0, 0.005, -0.02), new V(0, 0.4, -1)), C.talon, C.talon, 51)
        ]);
        // The foot (foot joint at the ball of the foot, +z ahead): three broad split root toes, each a
        // knuckled segment and a claw hooked down, a spur behind and a pad under the ball.
        const fleshC = col(C.flesh);
        const darkC = col(C.fleshDark);
        const talonC = col(C.talon);
        const toes = [];
        const claws = [];
        for (const a of [-0.48, 0, 0.48]) {
            const len = a ? 0.085 : 0.1;
            toes.push(new THREE.CylinderGeometry(0.019, 0.026, len, ls, 1, false).translate(0, len / 2, 0).rotateX(H).rotateX(0.12).scale(1, 0.75, 1)
                .rotateY(a).translate(0, 0.024, 0.012));
            const tip = new V(Math.sin(a) * (len + 0.012), 0.02 - len * 0.12, Math.cos(a) * (len + 0.012));
            claws.push(place(spike(0.075, 0.019, 0.7, hi ? 5 : 4), tip, new V(Math.sin(a), -0.55, Math.cos(a))));
            toes.push(new THREE.OctahedronGeometry(0.018, 0).translate(tip.x * 0.92, tip.y + 0.006, tip.z * 0.92));
        }
        claws.push(place(spike(0.07, 0.018, 0.7, 4), new V(0, 0.03, -0.02), new V(0, -0.35, -1)));
        const foot = merge([
            facet(mergeGeos([chip(box(0.08, 0.055, 0.075, 2, 1, 2), 0.005, 9).translate(0, 0.028, 0), ...toes]),
                (x, y, z, nx, ny, nz, c) => c.copy(darkC).lerp(fleshC, clamp01(0.45 + ny * 0.6))),
            facet(mergeGeos(claws), (x, y, z, nx, ny, nz, c) => c.copy(talonC).lerp(darkC, clamp01(0.3 + ny * 0.5)))
        ]);

        // ---- the pods: chunky amber spore pods (pod space, centred) in little root cages, a pale seam
        // glowing round them
        const podC = col(C.amber);
        const podH = col(C.amberHi);
        const podD = col(C.amberDark);
        const podG = new THREE.SphereGeometry(0.042, n(9, 5), hi ? 6 : 4).scale(1, 1.3, 1);
        {
            const p = podG.attributes.position;
            for (let i = 0; i < p.count; i++) {
                const y = p.getY(i);
                const k = clamp01(y / 0.055);
                const lobe = 1 + 0.06 * Math.cos(Math.atan2(p.getX(i), p.getZ(i)) * 4);
                p.setX(i, p.getX(i) * (1 - 0.45 * k * k) * lobe);
                p.setZ(i, p.getZ(i) * (1 - 0.45 * k * k) * lobe);
            }
            podG.computeVertexNormals();
        }
        const cage = [];
        if (!lo) {
            for (let k = 0; k < 3; k++) {
                const a = (k / 3) * TAU + 0.4;
                const o = (r, y) => new V(Math.sin(a) * r, y, Math.cos(a) * r);
                cage.push(stick(o(0.012, 0.06), o(0.035, 0.035), 0.004, 3), stick(o(0.035, 0.035), o(0.044, -0.01), 0.004, 3));
            }
        }
        const pod = merge([
            facet(podG, (x, y, z, nx, ny, nz, c) => c.copy(podD).lerp(podC, clamp01(0.6 + ny * 0.5)).lerp(podH, nx > 0.3 && ny > 0.1 ? 0.5 : 0)),
            paint(mergeGeos([stick(new V(0, 0.05, 0), new V(0, 0.075, 0), 0.008, 4), ...cage]), C.root)
        ]);
        const podGlow = new THREE.TorusGeometry(0.043, 0.005, 3, n(10, 6)).scale(1, 1.3, 1).rotateY(0.6);
        // The sling: knotted root cords from the belt down to the pods.
        const sling = two(mergeGeos([
            stick(new V(-0.02, 0.05, -0.01), new V(0, -0.06, 0), 0.009, 4),
            new THREE.IcosahedronGeometry(0.016, 0).translate(0, -0.06, 0),
            ...TC.podAt.map(p => stick(new V(0, -0.06, 0), new V(p[0], p[1] + 0.07, p[2]), 0.006))
        ]), C.root, C.rootDark, 52);

        // ---- the cannon (gun space, +z along the barrel). One grown fungal weapon with one hollow bore.
        // The stalk: thick, irregular ivory with fibrous grain, a little narrower toward the muzzle.
        const stalkG = chip(cylZ(0.13, 0.112, -0.27, 1.0, n(12, 7), true, hi ? 5 : 3), 0.006, 11);
        const grain = [];
        for (let k = 0; k < (hi ? 9 : lo ? 0 : 5); k++) {
            const a = (k / (hi ? 9 : 5)) * TAU + 0.3 + 0.2 * hash(k);
            const z0 = -0.2 + 0.15 * hash(k + 3);
            const z1 = 0.95 - 0.2 * hash(k + 7);
            grain.push(stick(new V(Math.cos(a) * 0.128, Math.sin(a) * 0.128, z0), new V(Math.cos(a) * 0.112, Math.sin(a) * 0.112, z1), 0.006, 3));
        }
        // Root lashings with knots, and a loose root end hanging off the front one.
        const lash = [0.21, 0.7].map((z, i) => new THREE.TorusGeometry(0.125, 0.017, 4, n(14, 7)).rotateZ(i).translate(0, 0, z));
        lash.push(new THREE.IcosahedronGeometry(0.026, 0).translate(0.12, -0.04, 0.21), new THREE.IcosahedronGeometry(0.024, 0).translate(-0.1, -0.08, 0.7));
        if (!lo) {
            lash.push(stick(new V(-0.1, -0.08, 0.7), new V(-0.12, -0.17, 0.66), 0.009, 3), stick(new V(-0.12, -0.17, 0.66), new V(-0.1, -0.24, 0.69), 0.007, 3));
        }
        // The pressure bulb near the rear, on top, in a cage of roots.
        const bulbCage = [];
        if (!lo) {
            for (let k = 0; k < 3; k++) {
                const a = (k / 3) * TAU;
                bulbCage.push(stick(new V(0.025 + Math.cos(a) * 0.05, 0.13, -0.12 + Math.sin(a) * 0.08), new V(0.025, 0.225, -0.12), 0.006, 3));
            }
        }
        // Grips: the rear trigger grip and the foregrip, stubby root stalks wrapped with cord.
        const grips = [
            stick(new V(0, -0.1, -0.31), new V(0, -0.29, -0.41), 0.03, ls),
            stick(new V(0, -0.1, 0.27), new V(0.015, -0.35, 0.24), 0.032, ls),
            box(0.02, 0.05, 0.02).translate(0, -0.13, -0.27)
        ];
        if (!lo) {
            for (const [y, z] of [[-0.2, -0.36], [-0.25, -0.385]]) {
                grips.push(new THREE.TorusGeometry(0.033, 0.006, 3, 7).rotateX(H - 0.5).translate(0, y, z));
            }
            for (const [y, z] of [[-0.22, 0.252], [-0.28, 0.246]]) {
                grips.push(new THREE.TorusGeometry(0.035, 0.006, 3, 7).rotateX(H + 0.1).translate(0.01, y, z));
            }
        }
        const barrelParts = [
            two(stalkG, C.flesh, C.fleshDark, 53, 0.35),
            grain.length ? paint(mergeGeos(grain), C.fleshDark) : null,
            two(mergeGeos(grips), C.root, C.rootDark, 54),
            two(mergeGeos(lash), C.root, C.rootDark, 55),
            facet(new THREE.IcosahedronGeometry(0.07, hi ? 1 : 0).scale(1, 0.85, 1.3).translate(0.025, 0.16, -0.12),
                (x, y, z, nx, ny, nz, c) => c.copy(podD).lerp(podC, clamp01(0.55 + ny * 0.5)).lerp(podH, ny > 0.6 ? 0.45 : 0)),
            bulbCage.length ? paint(mergeGeos(bulbCage), C.root) : null
        ];
        // The muzzle: a flared three-lobed chanterelle bell. Outer skin ivory, a rolled pale lip, amber
        // gills inside with raised gill ridges, then a deep dark throat with a closed end. Inner
        // surfaces are mirrored (wound inward) rather than double-sided.
        const MZ = TC.muzzle;
        const lobeF = (a, k) => 1 + 0.2 * k * Math.cos(3 * a + Math.PI);
        const lobe = (g, z0) => {
            const p = g.attributes.position;
            for (let i = 0; i < p.count; i++) {
                const x = p.getX(i);
                const y = p.getY(i);
                const z = p.getZ(i);
                const f = lobeF(Math.atan2(x, z), clamp01((y - z0) / (MZ - z0)));
                p.setXYZ(i, x * f, y, z * f);
            }
            return g;
        };
        const bellOut = [[0.112, 0.96], [0.124, 1.02], [0.148, 1.075], [0.186, 1.125], [0.232, 1.165], [0.265, 1.195], [0.282, MZ - 0.01]];
        const bellIn = [[TC.bore, 0.96], [0.1, 1.02], [0.123, 1.075], [0.16, 1.125], [0.205, 1.165], [0.237, 1.195], [0.254, MZ - 0.004]];
        const bs = n(24, 9);
        const lathe = (pts, mirror) => {
            const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), bs);
            return lobe(mirror ? g.scale(-1, 1, 1) : g, 0.96).rotateX(H);
        };
        const amberC = col(C.amber);
        const amberD = col(C.amberDark);
        const rows = bellIn.length - 1;
        // A point on the bell's inner surface (inner radius `r` at `z`, lathe angle `a`).
        const inner = (a, r, z) => {
            const f = lobeF(-a, clamp01((z - 0.96) / (MZ - 0.96)));
            return new V(-r * f * Math.sin(a), -r * f * Math.cos(a), z);
        };
        const ridges = [];
        const rn = hi ? 18 : lo ? 0 : 12;
        for (let k = 0; k < rn; k++) {
            const a = (k / rn) * TAU + 0.15;
            ridges.push(stick(inner(a, 0.094, 1.02), inner(a, 0.155, 1.125), 0.006, 3), stick(inner(a, 0.155, 1.125), inner(a, 0.245, 1.205), 0.006, 3));
        }
        const bell = merge([
            two(lathe(bellOut, false), C.flesh, C.fleshDark, 60, 0.3),
            facet(lathe(bellIn, true), (x, y, z, nx, ny, nz, c, f) => c.copy(Math.floor(f / (2 * rows)) % 2 ? amberD : amberC)
                .lerp(amberD, clamp01((0.06 - (z - 0.96)) * 8))),
            // The rolled lip: out over the top and back in.
            two(lathe([[0.282, MZ - 0.01], [0.292, MZ], [0.284, MZ + 0.012], [0.264, MZ + 0.01], [0.254, MZ - 0.004]], false), C.flesh, C.fleshDark, 61, 0.1),
            ridges.length ? paint(mergeGeos(ridges), C.amberHi) : null
        ]);
        // The throat (`eye` material: unlit, so the hole reads dark in any light): a tube inward from
        // the bell, darker the deeper it goes, closed at the end.
        const throatC = col(C.bore);
        const throat = merge([
            facet(cylZ(TC.bore, TC.bore, 0.5, 0.97, n(10, 6), true, 2).scale(-1, 1, 1), (x, y, z, nx, ny, nz, c) => c.copy(throatC).multiplyScalar(0.4 + 0.9 * clamp01((z - 0.5) / 0.47))),
            paint(new THREE.CircleGeometry(TC.bore + 0.002, n(10, 6)).translate(0, 0, 0.5), 0x080605)
        ]);
        // The housing (shell): a chunky dark breech round the back of the stalk with a gnarled boss at
        // the end and overlapping scale plates; dark shelf-shell bands with hooked plates up the
        // barrel; a saddle plate on top; dark sockets for the chamber lights.
        const scales = [];
        for (let k = 0; k < (hi ? 7 : lo ? 3 : 5); k++) {
            const a = -0.4 + (k / (hi ? 7 : lo ? 3 : 5)) * TAU;
            if (Math.abs(wrapAngle(a)) < 0.6) {
                continue;
            }
            const o = new V(Math.cos(a), Math.sin(a), 0);
            scales.push(aim(leaf(0.2, 0.06, 0.25, 0.02, 4), new V(o.x * 0.15, o.y * 0.15, -0.25), new V(0, 0, -1), o));
        }
        const housing = merge([
            two(chip(cylZ(0.155, 0.142, TC.back + 0.02, -0.23, n(10, 6), false, 2), 0.007, 3), shellA, shellB, 70, 0.3),
            two(chip(cylZ(0.09, 0.125, TC.back - 0.04, TC.back + 0.03, n(9, 6), false), 0.005, 4), shellA, shellB, 71),
            two(new THREE.IcosahedronGeometry(0.06, 0).scale(1, 1, 0.7).translate(0.01, -0.01, TC.back - 0.05), shellA, shellB, 79),
            scales.length ? two(mergeGeos(scales), shellA, shellB, 78) : null,
            // Rings with end faces but open in the middle (closed caps would plug the bore).
            ...[[0.02, 0.148, 0.124], [0.5, 0.14, 0.117], [0.87, 0.132, 0.112]].map(([z, r, r0], i) => two(chip(new THREE.LatheGeometry(
                [[r0 - 0.01, z - 0.045], [r * 0.97, z - 0.045], [r, z - 0.02], [r, z + 0.02], [r * 0.96, z + 0.045], [r0 - 0.01, z + 0.045]]
                    .map(([a, b]) => new THREE.Vector2(a, b)), n(10, 6)).rotateX(H), 0.005, 20 + i), shellA, shellB, 72 + i)),
            two(new THREE.CylinderGeometry(0.152, 0.152, 0.42, n(10, 5), 1, true, Math.PI - 1.2, 2.4).rotateX(H).translate(0, 0, 0.26), shellA, shellB, 76),
            ...[[0.03, -0.42, 0.14], [0.0, 0.05, 0.11], [0.0, 0.53, 0.1], [-0.07, 0.86, 0.08]].map(([x, z, len], i) =>
                tone(aim(leaf(len, 0.05, 0.3, len * 0.4), new V(x, 0.14, z), new V(x, 0.73, -0.68), new V(x * 3, 1, 0)), false, 77 + i)),
            paint(mergeGeos([0, 1, 2].map(k => box(0.02, 0.04, 0.05).translate(0.108, 0.112, -0.48 + k * 0.06))), C.bore)
        ]);
        // Glowing accents (glow): the bulb's seam and a few strips deep in the gills.
        const strip = [];
        for (let k = 0; k < (lo ? 3 : 6); k++) {
            const a = (k / (lo ? 3 : 6)) * TAU + 0.3;
            strip.push(stick(inner(a, 0.092, 1.0), inner(a, 0.15, 1.12), 0.005, 3), stick(inner(a, 0.15, 1.12), inner(a, 0.2, 1.18), 0.005, 3));
        }
        const gunGlow = mergeGeos([
            new THREE.TorusGeometry(0.071, 0.006, 3, n(10, 6)).scale(1, 0.86, 1).translate(0.025, 0.16, -0.12),
            ...strip
        ]);
        // The breech flap (flap joint at the hinge): a curved plate down the housing's left side with a
        // pointed tab and a knob to flick it open.
        const flap = two(mergeGeos([
            chip(box(0.026, 0.17, 0.2, 1, 3, 2), 0.005, 31).translate(0.012, -0.09, 0),
            spike(0.05, 0.03, 0.4).rotateZ(Math.PI).translate(0.018, -0.17, 0.04),
            new THREE.IcosahedronGeometry(0.014, 0).translate(0.03, -0.13, -0.07)
        ]), shellA, shellB, 80);
        // Three chamber lights above the breech (one per loaded round).
        const light = z => new THREE.OctahedronGeometry(0.022, 0).scale(0.7, 1, 1.2).translate(0.118, 0.115, z);

        // ---- a seed shell on its own (in flight): a faceted ivory husk, nose along +z, an amber seam
        // round its waist and three folded fins at the back.
        const huskG = new THREE.SphereGeometry(0.1, n(8, 5), n(6, 4)).scale(1, 1, 1.35);
        {
            const p = huskG.attributes.position;
            for (let i = 0; i < p.count; i++) {
                const k = clamp01(p.getZ(i) / 0.135);
                p.setX(i, p.getX(i) * (1 - 0.35 * k * k));
                p.setY(i, p.getY(i) * (1 - 0.35 * k * k));
            }
            huskG.computeVertexNormals();
        }
        const shellBody = merge([
            two(huskG, C.flesh, C.fleshDark, 90, 0.35),
            two(mergeGeos([0, 1, 2].map(k => spike(0.1, 0.05, 1, 3).scale(0.22, 1, 1).rotateX(-0.85).translate(0, 0.06, -0.08).rotateZ(k * TAU / 3))),
                C.fleshDark, C.root, 91)
        ]);
        const shellGlow = mergeGeos([
            new THREE.TorusGeometry(0.098, 0.012, 3, n(10, 6)).translate(0, 0, -0.005),
            stick(new V(0, 0.07, 0.04), new V(0, 0.035, 0.11), 0.008, 3)
        ]);

        const geo = {
            torso, plates, pelvis, flaps, head, hood, crest, eyes, upper, fore, hand, thigh, shin, tarsus, foot,
            pod, podGlow, sling, barrel: merge(barrelParts), bell, throat, housing, gunGlow, flap,
            load0: light(-0.48), load1: light(-0.42), load2: light(-0.36), shellBody, shellGlow
        };
        for (const key in geo) {
            geo[key].userData.tcKey = key;
        }
        return geo;
    },

    // The angle above level a shell leaves at from (x, y, z) to land on `to`: the same arc as
    // `HoardmaneMind.ballistic` with `CONFIG.thumpcap.shell` (flight time from the distance, flattened
    // under the ceiling), without allocating. Only the pose uses it; the brain fires with `ballistic`.
    launchAngle(x, y, z, to) {
        const it = CONFIG.thumpcap.shell;
        const g = GRAV * (it.gravity || 1);
        const d = Math.hypot(to.x - x, to.z - z);
        let T = clampN(d / it.speed, it.tMin, it.tMax);
        const B = Enemies.room && Enemies.room.bounds;
        const top = (B ? B.H : 9) - 0.8;
        let vy = 0;
        for (let k = 0; k < 8; k++) {
            vy = (to.y - y) / T + 0.5 * g * T;
            if ((vy > 0 ? y + vy * vy / (2 * g) : y) <= top) {
                break;
            }
            T *= 0.85;
        }
        return Math.atan2(vy, d / T);
    },

    // A seed shell on its own (flying shells): shared geometry and materials, nose along +z.
    shellMesh(scale = 1) {
        this.build();
        const g = new THREE.Group();
        g.scale.setScalar(scale);
        g.add(new THREE.Mesh(this.geo.shellBody, this.mat.matte));
        g.add(new THREE.Mesh(this.geo.shellGlow, this.mat.glow));
        return g;
    },

    // An amber pod on its own (one shaken loose on death).
    podMesh(scale = 1) {
        this.build();
        const g = new THREE.Group();
        g.scale.setScalar(scale);
        g.add(new THREE.Mesh(this.geo.pod, this.mat.matte));
        g.add(new THREE.Mesh(this.geo.podGlow, this.mat.glow));
        return g;
    },

    // The optional landing marker on the floor (a `Hazards` mesh look).
    markMesh() {
        this.build();
        const g = new THREE.Group();
        const ring = new THREE.Mesh(this.ringGeo, this.mat.ring);
        const fill = new THREE.Mesh(this.discGeo, this.mat.fill);
        ring.renderOrder = fill.renderOrder = 2;
        g.add(ring, fill);
        return g;
    },

    // Dev console helper (singleplayer or host, in a room that has enemies): a Spitecap `dist` m in
    // front of you on open floor. Returns it, or null.
    spawnNear(dist = 20) {
        const nav = Enemies.nav;
        if (!nav || Enemies.puppets || !Enemies.group) {
            return null;
        }
        const P = Players.local;
        const l = Math.hypot(P.aim.x, P.aim.z) || 1;
        const x = P.pos.x + P.aim.x / l * dist;
        const z = P.pos.z + P.aim.z / l * dist;
        const c = nav.nearest(x, z, i => nav.open(i) && !nav.over[i], 16);
        if (c < 0) {
            return null;
        }
        return Enemies.spawnLive('thumpcap', nav.cx(c), nav.h[c], nav.cz(c));
    }
};

class Thumpcap extends Enemy {
    constructor(def, x, y, z) {
        super(def, x, y, z);
        ThumpcapKit.build();
        this.parts = [];
        this.flashList = [];
        this.flashT = 0;
        // It starts braced, with three rounds loaded. `loaded` reaches guests through `packState`,
        // `planted` (braced) through the snapshot flags (bit 64).
        this.loaded = 3;
        this.planted = true;
        this.pattern = '';
        this.hist = [];
        this.aimNote = '';
        this.shareNote = '';
        this.aimPts = null;
        this.aimShowT = 0;
        // Host brain state.
        this.wantMove = false;
        this.urgent = false;
        this.relocate = false;
        this.lostT = 0;
        this.goalT = 0;
        this.lookT = 0;
        this.cd.salvo = 0;
        this.cd.panic = 0;
        // It never leaps, vaults or climbs.
        this.cd.leap = 1e9;
        // Everything below is cosmetic, so Math.random.
        this.phase = Math.random() * Math.PI * 2;
        this.seed = Math.random() * 100;
        this.animAcc = 0;
        this.posed = false;
        this.fxFor = null;
        this.fxMask = 0;
        this.podHeld = false;
        this.maskShown = -1;
        // The direction it is walking in (its own space), kept while it stops.
        this.mdx = 0;
        this.mdz = 1;
        // Springs (`TC.springs`): x the value, v its speed, to its rest.
        this.spr = {};
        for (const k in TC.springs) {
            this.spr[k] = { x: 0, v: 0, to: 0 };
        }
        // Blended pose weights: braced, aiming, reloading (cannon down), the heft before it, panic
        // (levelled), anticipation crouch, backing away, the cannon's elevation, walking, shuffling
        // round on the spot, the eyelids, a glance, where the head looks.
        this.mw = { brace: 1, aim: 0, load: 0, heft: 0, panic: 0, crouch: 0, back: 0, elev: TC.carry, walk: 0, turn: 0, lid: 1, glance: 0, look: 0, lookP: 0 };
        // Idle life: blinks, glances, a hitch of the cannon, an impatient foot tap.
        this.blinkT = -1;
        this.nextBlink = 1 + Math.random() * 3;
        this.nextFidget = 2 + Math.random() * 4;
        this.glanceTo = 0;
        this.glanceT = 0;
        this.hitchT = -1;
        this.tapT = -1;
        this.tapSide = 0;
        this.squintT = -1;
        this.hurtT = -9;
        this.hurtSide = 1;
        // Quick darts of the head, the last shot, the gloat after a salvo, a stagger after a big kick.
        this.saccT = 0;
        this.saccY = 0;
        this.saccP = 0;
        this.shotT = -9;
        this.gloatT = -9;
        this.stagT = -9;
        this.hands = [new THREE.Vector3(), new THREE.Vector3()];
        this.handsSet = false;
        this.feet = [new THREE.Vector3(TC.stance, 0, 0), new THREE.Vector3(-TC.stance, 0, 0)];
        this.dying = null;
        this.buildModel();
    }

    buildModel() {
        const G = ThumpcapKit.geo;
        const M = ThumpcapKit.mat;
        const J = this.j = {};
        const joint = (parent, x = 0, y = 0, z = 0) => {
            const o = new THREE.Object3D();
            o.position.set(x, y, z);
            parent.add(o);
            return o;
        };
        // Every mesh is a part, so a guest's hit on any of them resolves on the host. No weak point and
        // no armour: every part takes full damage (`mult` 1); `zone` only picks the hit effect.
        const add = (key, mat, parent, zone = 'body') => {
            const m = new THREE.Mesh(G[key], mat);
            m.userData.base = mat;
            m.userData.part = { zone, mult: 1, id: this.parts.length };
            this.parts.push(m);
            parent.add(m);
            return m;
        };
        this.root.scale.setScalar(TC.scale);
        J.hips = joint(this.root, 0, TC.hipY, 0);
        J.hips.rotation.order = 'YXZ';
        J.body = joint(J.hips);
        J.body.rotation.order = 'YXZ';
        // Part 0 must exist: the hammer slam falls back to `partById(0)` at point-blank range.
        this.torso = add('torso', M.matte, J.body);
        add('plates', M.shell, J.body, 'shell');
        add('pelvis', M.matte, J.hips);
        J.flaps = joint(J.hips, 0, 0.02, 0);
        J.flaps.rotation.order = 'ZXY';
        add('flaps', M.shell, J.flaps, 'shell');
        J.head = joint(J.body, ...TC.neck);
        J.head.rotation.order = 'YXZ';
        J.head.scale.setScalar(TC.headS);
        this.head = add('head', M.matte, J.head);
        add('hood', M.shell, J.head, 'shell');
        J.crest = joint(J.head, ...TC.crestAt);
        add('crest', M.shell, J.crest, 'shell');
        J.eyes = joint(J.head, ...TC.eyeAt);
        this.eyes = add('eyes', M.eye, J.eyes);
        // Arm 0 is the left (+x when facing +z) on the foregrip, which also loads from the sling on its
        // hip; arm 1 the right on the trigger grip, on the foregrip while it loads.
        J.arms = [];
        for (let s = 0; s < 2; s++) {
            const sh = joint(J.body, TC.shX * (s ? -1 : 1), TC.shY, 0);
            add('upper', M.matte, sh);
            const elb = joint(sh, 0, -TC.upper, 0);
            add('fore', M.matte, elb);
            const wr = joint(elb, 0, -TC.fore, 0);
            add('hand', M.matte, wr);
            const hold = joint(wr, 0, -0.06, 0.035);
            J.arms.push({ sh, elb, wr, hold });
        }
        // Legs live in the root's space: thigh and shin on two-bone IK from the hip socket to the heel,
        // the tarsus from the heel to the ball of the foot, the foot on the floor.
        J.legs = [];
        for (let s = 0; s < 2; s++) {
            const thigh = joint(this.root);
            add('thigh', M.matte, thigh);
            const knee = joint(thigh, 0, -TC.thigh, 0);
            add('shin', M.matte, knee);
            const ankle = joint(this.root);
            add('tarsus', M.matte, ankle);
            const foot = joint(this.root);
            foot.rotation.order = 'YXZ';
            add('foot', M.matte, foot);
            J.legs.push({ thigh, knee, ankle, foot });
        }
        // Three amber pods in a root sling on the left hip.
        J.sling = joint(J.hips, ...TC.sling);
        J.sling.rotation.order = 'ZXY';
        add('sling', M.matte, J.sling);
        J.pods = TC.podAt.map(p => {
            const o = joint(J.sling, ...p);
            add('pod', M.matte, o, 'pod');
            add('podGlow', M.glow, o, 'pod');
            return o;
        });
        // The pod in the left hand while it loads.
        J.handPod = joint(J.arms[0].hold);
        J.handPod.scale.setScalar(1.1);
        add('pod', M.matte, J.handPod, 'pod');
        add('podGlow', M.glow, J.handPod, 'pod');
        J.handPod.visible = false;
        // The cannon on the right shoulder, its breech flap and three chamber lights.
        J.gun = joint(J.body, ...TC.gunAt);
        J.gun.rotation.order = 'YXZ';
        add('barrel', M.matte, J.gun, 'cannon');
        add('housing', M.shell, J.gun, 'cannon');
        add('bell', M.matte, J.gun, 'cannon');
        add('throat', M.eye, J.gun, 'cannon');
        add('gunGlow', M.glow, J.gun, 'cannon');
        J.breech = joint(J.gun, ...TC.hinge);
        add('flap', M.shell, J.breech, 'cannon');
        this.loads = [0, 1, 2].map(k => add('load' + k, M.glow, J.gun, 'cannon'));
    }

    partById(id) {
        const m = this.parts[id];
        return m ? { part: m.userData.part, mesh: m } : null;
    }

    // The muzzle, in world space (call after the pose is set). One bore: every shot leaves from it,
    // whatever the brain's round index.
    mouth(i, out) {
        return this.j.gun.localToWorld(out.set(0, 0, TC.muzzle));
    }

    // The centre of the muzzle (the heavy shell).
    bore(out) {
        return this.j.gun.localToWorld(out.set(0, 0, TC.muzzle));
    }

    // No mood colours.
    setMood() {}

    debugText(now) {
        const T = this.target;
        const a = this.action;
        const d = T ? Math.hypot(T.pos.x - this.pos.x, T.pos.z - this.pos.z) : 0;
        const act = a ? `${a.name}${a.pattern ? ' ' + a.pattern : ''} ${a.t.toFixed(1)}/${(a.dur || 0).toFixed(1)}s` : 'none';
        const pts = a && a.aim ? a.aim : this.aimPts;
        const imp = pts && pts.length ? pts.map(p => `(${p.x.toFixed(1)}, ${p.z.toFixed(1)})`).join(' ') : '-';
        return [
            `SPITECAP #${this.id}  ${this.intent}  ${this.planted ? '[BRACED]' : '[ON THE MOVE]'}` +
                `   target ${T ? (T.name || T.id) + ' ' + d.toFixed(1) + 'm' : 'none'}`,
            `> ${this.thought}`,
            `hp ${Math.ceil(this.hp)}/${this.maxHp}  rounds ${this.loaded}/3  pattern ${this.pattern ? TC_PATTERN_NAMES[this.pattern] : '-'}` +
                `${this.puppet ? '' : '   history ' + (this.hist.length ? this.hist.join(' > ') : '-')}`,
            `${this.puppet ? '' : 'aim: ' + (this.aimNote || '-') + '   '}impact ${imp}`,
            `action: ${act}   ${this.seesPlayer ? 'SEES TARGET' : 'no sight'}${this.puppet ? '' : '   shared: ' + (this.shareNote || '-')}` +
                `   panic ${this.cool('panic') ? 'ready' : this.cd.panic.toFixed(1) + 's'}`
        ].join('\n');
    }

    // Dev view: a marker on each planned impact point (the current salvo's, or the last one for a
    // moment after). Its meshes go in `d.extra`, which DevView removes with the rest.
    devDraw(d, D, now) {
        if (!d.extra) {
            d.extra = [0, 1, 2].map(() => {
                const m = new THREE.Mesh(D.marker, D.mats.guess);
                m.renderOrder = 1000;
                D.group.add(m);
                return m;
            });
        }
        const a = this.action;
        const pts = a && a.name === 'fire' && a.aim ? a.aim : now < this.aimShowT ? this.aimPts : null;
        for (let k = 0; k < 3; k++) {
            const m = d.extra[k];
            const p = pts && pts[k];
            m.visible = !!p;
            if (p) {
                m.position.set(p.x, p.y + 0.5, p.z);
                m.rotation.y = now * 3;
            }
        }
    }

    // ---- damage: no weak point, no armour; every hit counts in full

    takeHit(amount, part, hit, dir, shot) {
        if (this.dead) {
            return null;
        }
        if (shot && shot.by) {
            this.hitBy = shot.by;
            this.hitT = Enemies.time;
        }
        this.lastHeavy = !!shot && shot.weapon === 'sniper';
        const dmg = amount * ((part && part.mult) || 1);
        this.hitFx(part, hit.point, false);
        this.netHit(part, hit.point, dir);
        this.flashMesh(hit.object);
        this.hp -= dmg;
        this.kick(Math.min(0.5, 0.05 + dmg * 0.006), dir);
        if (this.hp <= 0) {
            this.die(dir);
            return 'kill';
        }
        this.mind.onHurt(this, { dmg, by: shot && shot.by }, Enemies.time);
        return 'flesh';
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
        let dmg = 0;
        for (const h of hits) {
            dmg += shot.damage * ((h.part && h.part.mult) || 1);
            this.hitFx(h.part, h.hit.point, true);
            this.netHit(h.part, h.hit.point, dir);
            this.flashMesh(h.hit.object);
        }
        this.hp -= dmg;
        this.kick(Math.min(0.6, 0.08 + dmg * 0.005), dir);
        if (this.hp <= 0) {
            this.die(dir);
            return 'kill';
        }
        this.mind.onHurt(this, { dmg, by: shot.by }, Enemies.time);
        return 'flesh';
    }

    // Shell plates throw dark chips; the cannon splinters pale fibres; a pod spits amber spores; the
    // flesh puffs pale spores.
    hitFx(part, point, quiet) {
        const K = ThumpcapKit;
        const fx = Enemies.fx;
        const zone = part && part.zone;
        if (zone === 'shell') {
            fx.burst(point, quiet ? 3 : 6, K.chip, 3.5, 0.35, { grav: 10 });
            K.puff(point, _tcv2.set((Math.random() - 0.5) * 0.5, 0.3, (Math.random() - 0.5) * 0.5), K.dust, 0.05, 0.22, 0.45, 0.4, 3);
            return;
        }
        if (zone === 'cannon') {
            fx.burst(point, quiet ? 2 : 5, K.fibre, 3, 0.4, { grav: 9 });
            K.puff(point, _tcv2.set((Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 0.6), K.haze, 0.07, 0.28, 0.55, 0.4, 2.5);
            return;
        }
        if (zone === 'pod') {
            fx.burst(point, quiet ? 3 : 6, K.spore, 1.6, 0.8, { up: 0.6, grav: -0.2, drag: 1.2 });
            return;
        }
        fx.burst(point, quiet ? 2 : 4, K.flesh, 2, 0.4, { grav: 5 });
        fx.burst(point, quiet ? 1 : 3, K.spore, 1.2, 0.8, { up: 0.5, grav: -0.2, drag: 1.2 });
        for (let i = 0; i < (quiet ? 1 : K.count(2)); i++) {
            K.puff(point, _tcv2.set((Math.random() - 0.5) * 1.1, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 1.1), K.haze,
                0.07, 0.28 + Math.random() * 0.12, 0.6 + Math.random() * 0.3, 0.45, 2.5);
        }
    }

    netHit(part, point, dir) {
        if (!Enemies.record) {
            return;
        }
        const r = v => Math.round(v * 100) / 100;
        Enemies.out.push(['h', this.id, part && part.id !== undefined ? part.id : -1, r(point.x), r(point.y), r(point.z), r(dir.x), r(dir.z), 0, -1]);
    }

    // Guests: replay a host hit event.
    showHit(partId, point) {
        const found = this.partById(partId);
        this.hitFx(found && found.part, point, false);
        if (found) {
            this.flashMesh(found.mesh);
        }
    }

    packState() {
        return [this.loaded];
    }

    applyState(arr) {
        this.loaded = clampN(arr[0] | 0, 0, 3);
    }

    // Braced rides in the snapshot's flags (bit 64).
    packNet() {
        const row = super.packNet();
        row[8] |= this.planted ? 64 : 0;
        return row;
    }

    applyNet(s, i, players) {
        super.applyNet(s, i, players);
        this.planted = !!(s[i + 8] & 64);
    }

    // A hit jolts it: a sharp flinch away from the blow, the cannon knocked on its shoulder (every
    // client).
    kick(k, dir) {
        if (!this.dead) {
            Enemies.emit(['k', this.id, Math.round(k * 100) / 100, Math.round(dir.x * 100) / 100, Math.round(dir.z * 100) / 100]);
        }
        const S = this.spr;
        const f = dir.x * Math.sin(this.yaw) + dir.z * Math.cos(this.yaw);
        const side = dir.x * Math.cos(this.yaw) - dir.z * Math.sin(this.yaw);
        S.jig.v += k * 6;
        S.tip.v += f * k * 9;
        S.wob.v -= side * k * 9;
        S.gun.v += k * 5;
        S.crest.v -= k * 14;
        this.hurtSide = side > 0 ? 1 : -1;
        this.hurtT = Enemies.time;
        this.blinkT = Enemies.time;
    }

    // Hammer slams and swipes still hurt it, but it is never thrown: it only staggers.
    launch() {
        this.spr.jig.v += 3;
        this.spr.wob.v += (Math.random() - 0.5) * 4;
        this.spr.tip.v -= 2;
    }

    flashMesh(m) {
        const M = ThumpcapKit.mat;
        if (!m || !m.isMesh || !m.userData.base || !m.userData.part || m.userData.base === M.glow || m.userData.base === M.eye) {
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

    // ---- death: a sharp recoil, the knees buckle, the little body folds over sideways and the
    // cannon drags it down onto the floor. A spore exhale, a pod shaken loose. No explosion.

    die(dir) {
        const r = v => Math.round(v * 100) / 100;
        Enemies.emit(['d', this.id, r(dir.x), r(dir.y), r(dir.z), this.lastHeavy ? 1 : 0]);
        this.unflash();
        this.showPod(false);
        for (const m of this.loads) {
            m.visible = false;
        }
        Enemies.kill(this);
        const simple = DETAIL.deathFx === 'simple';
        const eye = ThumpcapKit.mat.eye.clone();
        this.eyes.material = this.eyes.userData.base = eye;
        const J = this.j;
        // From here on the cannon moves in the root's space, on its own.
        this.pose();
        this.root.attach(J.gun);
        // It goes over toward the cannon's side (its right) most of the time.
        const side = Math.random() < 0.75 ? 1 : -1;
        const rr = TC.restRot;
        this.dying = {
            t: 0, eye, simple, side, popped: false, thud: false, acc: 0,
            gp: J.gun.position.clone(), gq: J.gun.quaternion.clone(),
            rq: new THREE.Quaternion().setFromEuler(new THREE.Euler(rr[0], rr[1] * side, rr[2] * side, 'YXZ')),
            lean: J.body.rotation.x, hipY: J.hips.position.y,
            feet: this.feet.map(f => f.clone())
        };
        this.action = { name: 'dying', t: 0, lock: true };
        this.want.set(0, 0, 0);
        this.wantS.set(0, 0, 0);
        this.vel.x *= 0.2;
        this.vel.z *= 0.2;
        this.spr.tip.v -= 4;
        this.spr.gun.v -= 5;
        this.spr.flap.to = 0;
        this.spr.crest.v += 10;
        this.head.localToWorld(_tcv.set(0, 0.035, 0.1));
        Enemies.fx.burst(_tcv, simple ? 6 : 14, ThumpcapKit.spore, 1.6, 1, { up: 0.7, grav: -0.3, drag: 1.2 });
        Enemies.shake(0.12, this.pos);
    }

    updateDying(dt, now) {
        const d = this.dying;
        const t = (d.t += dt);
        const K = ThumpcapKit;
        this.want.set(0, 0, 0);
        if (this.onGround) {
            this.locomote(dt);
        }
        this.physics(dt);
        this.visY = this.onGround ? this.visY + (this.pos.y - this.visY) * (1 - Math.exp(-16 * dt)) : this.pos.y;
        const J = this.j;
        const S = this.spr;
        this.spring(dt);
        // A sharp recoil, then the knees go, then it folds over onto its side with a small bounce.
        const flinch = hmBump(t, 0.07, 0.1);
        const buckle = hmEase((t - 0.06) / 0.4);
        const fall = hmEase((t - 0.28) / 0.5);
        const settle = t > 0.78 ? 0.035 * Math.sin(Math.min(1, (t - 0.78) / 0.25) * Math.PI) : 0;
        const sink = hmEase((t - 3.4) / 1.2);
        this.root.rotation.set(0, this.yaw, 0);
        this.root.position.set(this.pos.x, this.visY - 0.8 * sink, this.pos.z);
        const sd = d.side;
        J.hips.position.set(-0.16 * sd * fall, hmLerp(d.hipY, 0.36, buckle) - 0.2 * fall + settle, -0.06 * flinch - 0.05 * buckle);
        J.hips.rotation.set(0.15 * buckle, 0, sd * 1.3 * fall);
        J.hips.updateMatrix();
        J.body.rotation.set(hmLerp(d.lean, 0.75, buckle) - 0.45 * flinch + S.tip.x, 0.2 * sd * fall, 0.1 * sd * fall);
        // The legs fold under it; the upper one is dragged over as it goes down.
        for (let i = 0; i < 2; i++) {
            const sg = i ? -1 : 1;
            const f = d.feet[i];
            const up = sg === sd ? fall : 0;
            _tcv.set(hmLerp(f.x, -0.12 * sd, up), 0.12 * up + 0.04 * fall, hmLerp(f.z, 0.22, up * 0.8));
            this.legIK(i, _tcv, TC.heel + 0.5 * buckle, sg * 0.2, 0.6 * fall);
        }
        for (let i = 0; i < 2; i++) {
            const sg = i ? -1 : 1;
            const A = J.arms[i];
            A.sh.rotation.set(-0.5 * fall - 0.6 * flinch, 0, sg * (0.3 + 0.9 * fall));
            A.elb.rotation.set(-0.4 - 0.5 * fall, 0, 0);
            A.wr.rotation.set(0.3 * fall, 0, 0);
        }
        // The head snaps back, then lolls; the eyes go wide, then close and fade.
        J.head.rotation.set(-0.55 * flinch + 0.5 * fall - d.lean * 0.6, -0.3 * sd * fall, sd * 0.5 * fall);
        J.crest.rotation.set(-S.tip.x * 0.6 + 0.4 * S.crest.x - 0.5 * fall, 0, 0);
        J.eyes.scale.set(1, t < 0.4 ? 1.3 : hmLerp(1.3, 0.1, hmEase((t - 0.4) / 0.9)), 1);
        d.eye.color.copy(K.eyeColor).multiplyScalar(Math.max(0, 1 - t / 2.2) * (Math.random() < 0.12 ? 0.45 : 1));
        J.flaps.rotation.set(0.3 * fall, 0, 0);
        J.sling.rotation.set(0.2 * Math.sin(t * 9) * Math.exp(-t * 2), 0, 0.5 * Math.sin(t * 7) * Math.exp(-t * 1.6) - sd * 0.6 * fall);
        J.breech.rotation.z = Math.max(-0.1, S.flap.x);
        // The cannon tips off the shoulder and drags it down, landing beside it with a bump.
        const g = hmEase((t - 0.12) / 0.62);
        const land = t > 0.74 ? 0.05 * Math.abs(Math.sin((t - 0.74) * 12)) * Math.exp(-(t - 0.74) * 7) : 0;
        const R = TC.rest;
        J.gun.position.set(
            hmLerp(d.gp.x, R[0] * sd, g),
            hmLerp(d.gp.y, R[1], g * g) + 0.15 * Math.sin(Math.PI * g) * (1 - g) + land,
            hmLerp(d.gp.z, R[2], g)
        );
        J.gun.quaternion.copy(d.gq).slerp(d.rq, g);
        if (t > 0.74 && !d.thud) {
            d.thud = true;
            this.pose();
            J.gun.localToWorld(_tcv.set(0, -0.1, 0.3));
            Enemies.fx.burst(_tcv, d.simple ? 5 : 10, K.dust, 2.2, 0.6, { up: 0.4, grav: 1, drag: 2 });
            if (!d.simple) {
                for (let i = 0; i < K.count(4); i++) {
                    K.puff(_tcv, _tcv2.set((Math.random() - 0.5) * 2.2, 0.3 + Math.random() * 0.4, (Math.random() - 0.5) * 2.2), K.dust, 0.12, 0.5, 0.8, 0.4, 3);
                }
            }
            Enemies.shake(0.22, this.pos);
        }
        // A spore exhale out of the mouth as it goes down.
        if (t > 0.1 && t < 1.2 && !d.simple) {
            d.acc += dt * 10 * Math.min(1, DETAIL.particles);
            if (d.acc >= 1) {
                this.pose();
                this.head.localToWorld(_tcv.set(0, 0.035, 0.11));
                while (d.acc >= 1) {
                    d.acc -= 1;
                    K.puff(_tcv, _tcv2.set((Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4), K.haze, 0.05, 0.3, 0.9, 0.45, 1.8);
                }
            }
        }
        // One pod shaken out of the sling.
        if (t > 0.8 && !d.popped) {
            d.popped = true;
            if (!d.simple) {
                this.pose();
                J.pods[1].getWorldPosition(_tcv);
                J.pods[1].visible = false;
                const m = ThumpcapKit.podMesh(1);
                m.position.copy(_tcv);
                Enemies.junk.add(m);
                _tcv2.set((Math.random() - 0.5) * 2, 1.2 + Math.random(), (Math.random() - 0.5) * 2);
                Enemies.detach(m, _tcv2, 2.5 + Math.random() * 2);
            }
        }
        if (t >= 4.8) {
            d.eye.dispose();
            return true;
        }
        return false;
    }

    // ---- per frame

    update(dt, now) {
        this.posed = false;
        super.update(dt, now);
        // Firing needs the cannon where the animation puts it, even off screen.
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
        return !!a && (a.name === 'fire' || a.name === 'panic');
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

    // Walks on the mind's wide nav grid, stairs included, like the Hoardmane.
    walkTo(x, z, speed, now, keepFace) {
        return Hoardmane.prototype.walkTo.call(this, x, z, speed, now, keepFace);
    }

    // Loading: `lead` s to crouch, swing the breech forward and open the flap, then a pod into the
    // breech every `per` s, then `up` s to slap the flap shut and shoulder the cannon. Rounds in so
    // far (this is the host's count, so the timing is gameplay):
    dropped(a) {
        let k = 0;
        const t = a.t - (a.lead || 0);
        while (k < a.n && t >= (k + TC_DROP) * a.per) {
            k++;
        }
        return k;
    }

    // A hasty breech reload (point blank, empty chambers): the time `u` (0..1) of the way through it.
    // Older hosts sent no `load`: then it is the first 60% of the swing.
    hastyAt(a, u) {
        return (a.load || a.swing * 0.6) * u;
    }

    // Which pod is being loaded (-1 for none) and how far through it (0..1).
    loadStep(a) {
        if (!a || a.name !== 'load') {
            return null;
        }
        const t = a.t - (a.lead || 0);
        if (t < 0 || t >= a.n * a.per) {
            return null;
        }
        const k = Math.min(a.n - 1, Math.floor(t / a.per));
        return { k, u: clamp01((t - k * a.per) / a.per) };
    }

    // Rounds in the chambers (the lights), from the action, so a puppet shows the same thing at the
    // same moment.
    chambers(a) {
        if (a && a.name === 'load') {
            return Math.min(3, a.from + this.dropped(a));
        }
        if (a && a.name === 'fire' && a.times) {
            let m = 0;
            for (let k = 0; k < 3; k++) {
                if (a.t < a.times[Math.min(k, a.times.length - 1)]) {
                    m++;
                }
            }
            return m;
        }
        if (a && a.name === 'panic') {
            if (a.t >= a.fire) {
                return 0;
            }
            return a.hasty ? (a.t > this.hastyAt(a, 0.75) ? 1 : 0) : a.n;
        }
        if (a && a.name === 'dying') {
            return 0;
        }
        return clampN(this.loaded, 0, 3);
    }

    showPod(on) {
        if (on !== this.podHeld) {
            this.podHeld = on;
            this.j.handPod.visible = on;
        }
    }

    // Every frame (on screen or not): springs, flashes, the chamber lights, the pod in hand and the
    // sling (a taken pod regrows in its loop), idle life and the cosmetic beats of the action.
    settle(dt, now) {
        if (this.flashT > 0) {
            this.flashT -= dt;
            if (this.flashT <= 0) {
                this.unflash();
            }
        }
        this.spring(dt);
        if (this.dying) {
            return;
        }
        const a = this.action;
        if (a && a.pattern) {
            this.pattern = a.pattern;
        }
        const n = this.chambers(a);
        if (n !== this.maskShown) {
            this.maskShown = n;
            for (let k = 0; k < 3; k++) {
                this.loads[k].visible = k < n;
            }
        }
        let held = false;
        let take = -1;
        let grow = 1;
        const L = this.loadStep(a);
        if (L) {
            held = L.u >= 0.22 && L.u < TC_DROP;
            take = L.k % 3;
            grow = L.u < 0.22 ? 1 : clamp01((L.u - 0.78) / 0.22);
        } else if (a && a.name === 'panic' && a.hasty && a.t < this.hastyAt(a, 1)) {
            const u = a.t / this.hastyAt(a, 1);
            held = u > 0.22 && u < 0.75;
            take = 0;
            grow = u < 0.22 ? 1 : clamp01((u - 0.82) / 0.18);
        }
        this.showPod(held);
        // The breech flap is open from the flick to the slap (worked out from the action, so a guest
        // that joins mid-reload sees it right); the spring gives it its flick and bounce.
        let open = false;
        if (a && a.name === 'load') {
            open = a.t >= (a.lead || 0) * 0.62 && a.t < a.dur - (a.up || 0) + 0.07;
        } else if (a && a.name === 'panic' && a.hasty) {
            open = a.t >= this.hastyAt(a, 0.24) && a.t < this.hastyAt(a, 0.84);
        }
        this.spr.flap.to = open ? 1.8 : 0;
        for (let k = 0; k < 3; k++) {
            const s = k === take ? grow : 1;
            const P = this.j.pods[k];
            if (P.scale.x !== s) {
                P.scale.setScalar(Math.max(0.001, s));
                P.visible = s > 0.02;
            }
        }
        this.fidget(a, now);
        this.beats(a, dt, now);
    }

    spring(dt) {
        let left = Math.min(dt, 0.1);
        while (left > 1e-5) {
            const h = Math.min(left, 1 / 120);
            left -= h;
            for (const k in this.spr) {
                const s = this.spr[k];
                const [K, D] = TC.springs[k];
                s.v += (-K * (s.x - s.to) - D * s.v) * h;
                s.x += s.v * h;
            }
        }
    }

    // Idle life, cosmetic: blinks, quick bird-like darts of the head while it is fighting, and when it
    // has nothing to do, a glance round, a hitch of the cannon, an impatient foot tap or a twitch of
    // the crest.
    fidget(a, now) {
        if (now > this.nextBlink) {
            this.blinkT = now;
            this.nextBlink = now + (Math.random() < 0.2 ? 0.25 : 1.8 + Math.random() * 3.5);
        }
        if (now > this.saccT) {
            const busy = !!a && (a.name === 'fire' || a.name === 'load');
            this.saccT = now + (this.engaged ? 0.35 + Math.random() * 1.1 : 1.2 + Math.random() * 2);
            this.saccY = busy ? 0 : (Math.random() - 0.5) * (this.engaged ? 0.45 : 0.25);
            this.saccP = busy ? 0 : (Math.random() - 0.5) * 0.2;
        }
        const calm = !a && this.onGround && Math.hypot(this.vel.x, this.vel.z) < 0.3;
        if (!calm || now < this.nextFidget) {
            return;
        }
        this.nextFidget = now + 1.6 + Math.random() * 3;
        const r = Math.random();
        if (r < 0.3) {
            this.glanceTo = (Math.random() - 0.5) * (this.engaged ? 0.7 : 1.4);
            this.glanceT = now + 0.6 + Math.random() * 1.0;
        } else if (r < 0.55) {
            this.hitchT = now;
            this.spr.jig.v -= 2;
            this.spr.gun.v -= 3.5;
        } else if (r < 0.8) {
            this.tapT = now;
            this.tapSide = Math.random() < 0.5 ? 0 : 1;
        } else {
            this.spr.crest.v += 5 + Math.random() * 3;
            this.spr.wob.v += (Math.random() - 0.5) * 1.5;
        }
    }

    // Cosmetic moments of each action, played on every client from the replicated action: shots and
    // the gloat after a salvo, the cannon thunking down and the flap flicked open, each pod slammed
    // home, the flap slapped shut, the heave back up, the stamp when it braces, the startle of a panic.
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
        const S = this.spr;
        const K = ThumpcapKit;
        if (a.name === 'fire' && a.times) {
            const heavy = a.pattern === 'heavy';
            for (let k = 0; k < a.times.length; k++) {
                if (beat(1 << k, a.times[k])) {
                    this.muzzle(k, heavy, false);
                }
            }
            if (beat(8, a.times[a.times.length - 1] + 0.25)) {
                // The gloat: a toss of the head, the crest up, the cannon pumped.
                this.gloatT = Enemies.time;
                S.crest.v += 9;
                S.gun.v += 3;
                S.tip.v += 1.4;
            }
        } else if (a.name === 'panic') {
            if (beat(16, 0)) {
                // Startled: the crest shoots up and it hops back.
                S.crest.v += 11;
                S.jig.v -= 2.5;
                S.tip.v -= 2;
            }
            if (a.hasty && beat(32, this.hastyAt(a, 0.24))) {
                S.flap.to = 1.8;
                this.portPuff();
            }
            if (a.hasty && beat(2, this.hastyAt(a, 0.75))) {
                this.portPuff();
                S.gun.v += 2;
                S.jig.v += 1;
            }
            if (a.hasty && beat(4, this.hastyAt(a, 0.84))) {
                S.flap.to = 0;
                S.flap.v -= 6;
                S.gun.v -= 2.4;
            }
            if (beat(1, a.fire)) {
                this.muzzle(0, true, true);
            }
        } else if (a.name === 'load') {
            const lead = a.lead || 0;
            const back = a.dur - (a.up || 0);
            if (beat(16, lead * 0.48)) {
                // The bell thunks down onto the floor.
                this.pose();
                this.j.gun.localToWorld(_tcv.set(0, -0.15, TC.muzzle - 0.05));
                _tcv.y = Math.max(_tcv.y, this.pos.y + 0.04);
                for (let i = 0; i < K.count(4); i++) {
                    K.puff(_tcv, _tcv2.set((Math.random() - 0.5) * 1.6, 0.2, (Math.random() - 0.5) * 1.6), K.dust, 0.1, 0.42, 0.7, 0.35, 3);
                }
                S.gun.v += 4;
                S.jig.v += 2.2;
                Enemies.shake(0.05, this.pos);
            }
            if (beat(32, lead * 0.62)) {
                // The flap flicked open with a thumb: a puff of spores out of the breech.
                S.flap.to = 1.8;
                this.portPuff();
            }
            for (let k = 0; k < a.n; k++) {
                if (beat(1 << k, lead + (k + TC_DROP) * a.per)) {
                    // A pod slammed home.
                    this.portPuff();
                    S.gun.v += 2.2;
                    S.jig.v += 1.2;
                    S.wob.v -= 1;
                    S.crest.v += 2;
                }
            }
            if (beat(64, back + 0.07)) {
                // The flap slapped shut.
                S.flap.to = 0;
                S.flap.v -= 8;
                S.gun.v -= 2.6;
            }
            if (beat(128, a.dur - 0.12)) {
                // Heaved back onto the shoulder with a little hop.
                S.jig.v -= 3;
                S.gun.v += 3.5;
                S.crest.v += 4;
            }
        } else if (a.name === 'plant') {
            if (beat(1, a.dur * 0.55)) {
                // The front foot snapped out wide and stamped: a scrape of dust.
                S.jig.v += 2.8;
                S.wob.v -= 1.4;
                S.crest.v -= 3;
                this.j.legs[0].foot.getWorldPosition(_tcv);
                _tcv.y = this.pos.y + 0.04;
                for (let i = 0; i < K.count(3); i++) {
                    K.puff(_tcv, _tcv2.set((Math.random() - 0.5) * 1.2, 0.2, (Math.random() - 0.5) * 1.2), K.dust, 0.08, 0.35, 0.6, 0.35, 3);
                }
                Enemies.shake(0.05, this.pos);
            }
        } else if (a.name === 'unplant') {
            if (beat(1, a.dur * 0.25)) {
                S.jig.v -= 2.4;
                S.gun.v -= 2;
                S.crest.v += 3;
            }
        }
    }

    // A puff of spores out of the breech port.
    portPuff() {
        this.pose();
        this.j.gun.localToWorld(_tcv.set(TC.port[0] + 0.06, TC.port[1], TC.port[2]));
        Enemies.fx.burst(_tcv, 5, ThumpcapKit.spore, 1, 0.5, { up: 0.6, grav: -0.2 });
    }

    // Brings the joints' world matrices up to date (before reading the muzzle).
    pose() {
        this.root.updateMatrixWorld(true);
    }

    // A shot (`heavy`: the heavy single, or the point-blank blast): one flash and plume from the one
    // muzzle, a kick back into the shoulder, bent knees, the launch thump. One sound per launch.
    muzzle(k, heavy, level) {
        this.pose();
        const K = ThumpcapKit;
        const fx = Enemies.fx;
        const S = this.spr;
        const g = this.j.gun;
        g.localToWorld(_tcv.set(0, 0, TC.muzzle));
        _tcv2.set(0, 0, 1).transformDirection(g.matrixWorld);
        const big = heavy ? 1.5 : 1;
        // A sharp cone of amber sparks.
        for (let i = 0; i < (heavy ? 16 : 10); i++) {
            const s = (5 + Math.random() * 6) * big;
            fx.emit(_tcv.x, _tcv.y, _tcv.z, _tcv2.x * s + (Math.random() - 0.5) * 2, _tcv2.y * s + (Math.random() - 0.5) * 2,
                _tcv2.z * s + (Math.random() - 0.5) * 2, K.glowColor, 0.2 + Math.random() * 0.2, 2, 4);
        }
        // Pale spore smoke out of the bell.
        for (let i = 0; i < K.count(heavy ? 6 : 4); i++) {
            const s = 1.5 + Math.random() * 3;
            _tcv3.set(_tcv2.x * s + (Math.random() - 0.5) * 0.8, _tcv2.y * s + (Math.random() - 0.5) * 0.8, _tcv2.z * s + (Math.random() - 0.5) * 0.8);
            K.puff(_tcv, _tcv3, i % 2 ? K.smoke : K.haze, 0.12 * big, (0.5 + Math.random() * 0.35) * big, 0.8 + Math.random() * 0.4, 0.5, 2.6);
        }
        // A few slow amber motes.
        fx.burst(_tcv, heavy ? 6 : 3, K.spore, 1, 1, { up: 0.4, grav: -0.2, drag: 1.4 });
        S.rec.v += heavy ? 18 : 11;
        S.jig.v += heavy ? 5 : 2.8;
        S.tip.v -= level ? 5 : heavy ? 4 : 2.2;
        S.gun.v -= heavy ? 7 : 4;
        S.crest.v -= heavy ? 7 : 4;
        this.squintT = Enemies.time + 0.3;
        this.shotT = Enemies.time;
        if (heavy || level) {
            // Shoved back on its heels: a stagger step and dust round its feet.
            this.stagT = Enemies.time;
            _tcv.set(this.pos.x, this.pos.y + 0.05, this.pos.z);
            for (let i = 0; i < K.count(4); i++) {
                const a = Math.random() * Math.PI * 2;
                K.puff(_tcv, _tcv2.set(Math.cos(a) * 2.2, 0.2, Math.sin(a) * 2.2), K.dust, 0.1, 0.45, 0.7, 0.35, 3);
            }
        }
        Enemies.shake(heavy ? 0.45 : 0.25, this.pos);
        Sfx.at(heavy ? 'mortarHeavy' : 'mortar', this.pos);
    }

    // Batched with vertex colours: four draw calls (matte, shell, glow, eyes) inside a sphere that
    // fits it and its cannon in any pose, dying included.
    syncBatch() {
        const want = Batch.supported();
        if (want && !this.batch) {
            this.batch = new MeshBatch(this.root, { bounds: new THREE.Sphere(new THREE.Vector3(0, 0.95, 0.35), 2.1), colors: true });
        } else if (!want) {
            this.dropBatch();
        }
        if (this.batch) {
            this.batch.sync();
        }
    }

    // Every frame within 20 m of the camera, 30 Hz to 38 m, 15 Hz beyond.
    animate(dt, now) {
        this.animAcc += dt;
        this.posed = true;
        const d = camera.position.distanceTo(this.pos);
        const every = d < 20 ? 0 : d < 38 ? 1 / 30 : 1 / 15;
        if (this.animAcc < every) {
            return;
        }
        const step = Math.min(this.animAcc, 0.1);
        this.animAcc = 0;
        this.drawPose(step, now);
    }

    // ---- what each action asks of the pose (from the replicated action, so puppets match)

    // Feet set in the firing triangle.
    braceTarget(a) {
        if (a) {
            if (a.name === 'plant') {
                return hmEase(a.t / (a.dur * 0.6));
            }
            if (a.name === 'unplant') {
                return 1 - hmEase(a.t / (a.dur * 0.7));
            }
            if (a.name === 'load' || a.name === 'fire' || a.name === 'panic') {
                return 1;
            }
        }
        return this.planted ? 1 : 0;
    }

    // Cannon raised to fire: in after the anticipation, out after the last shot.
    aimTarget(a) {
        if (!a || a.name !== 'fire' || !a.times) {
            return 0;
        }
        const end = a.times[a.times.length - 1] + 0.2;
        if (a.t < end) {
            return hmEase((a.t - 0.08) / Math.max(0.2, a.times[0] - 0.2));
        }
        return 1 - hmEase((a.t - end) / Math.max(0.1, a.dur - end));
    }

    // The reload pose (0 carried .. 1 cannon down with its bell on the floor), straight from the
    // action's clock: a heft off the shoulder, then the cannon swung down faster and faster until the
    // bell thunks on the floor (at 0.48 of `lead`), held through the pods, and after the flap is
    // slapped shut, heaved back up past the carry angle and settled (below 0). The hasty reload of a
    // point-blank shot runs the same moves in its `load` window.
    loadTarget(a) {
        const back = (k) => {
            const x = clamp01(k) - 1;
            return 1 - (1 + 2.70158 * x * x * x + 1.70158 * x * x);
        };
        if (a && a.name === 'load') {
            const lead = a.lead || 0.01;
            const up = a.up || 0.01;
            const shut = a.dur - up + 0.1;
            if (a.t < lead) {
                const k = clamp01((a.t - 0.2 * lead) / (0.28 * lead));
                return k * k;
            }
            if (a.t < shut) {
                return 1;
            }
            return back((a.t - shut) / Math.max(0.05, up - 0.12));
        }
        if (a && a.name === 'panic' && a.hasty && a.t < this.hastyAt(a, 1)) {
            const u = a.t / this.hastyAt(a, 1);
            if (u < 0.84) {
                const k = clamp01((u - 0.02) / 0.2);
                return k * k;
            }
            return back((u - 0.86) / 0.14);
        }
        return 0;
    }

    // The heft off the shoulder before the cannon comes down to reload.
    heftTarget(a) {
        if (a && a.name === 'load') {
            return hmBump(a.t, (a.lead || 0) * 0.12, (a.lead || 0) * 0.13);
        }
        return 0;
    }

    // Hunched forward, the cannon levelled from the hip at the player.
    panicTarget(a) {
        if (!a || a.name !== 'panic') {
            return 0;
        }
        const end = a.dur - a.rec;
        if (a.t >= end) {
            return 1 - hmEase((a.t - end) / a.rec);
        }
        // A hasty reload first: it only levels the cannon once the pod is in.
        const ld = a.hasty ? a.load || 0 : 0;
        return hmEase((a.t - ld) / ((a.swing - ld) * 0.7));
    }

    // Anticipation: a dip before each shot, before the panic swing, as it braces, before the heave
    // back up after loading, and for an idle hitch.
    squatTarget(a, now) {
        if (!a) {
            return hmBump(now - this.hitchT, 0.1, 0.12) * 0.5;
        }
        switch (a.name) {
            case 'fire': {
                let k = hmBump(a.t, (a.times ? a.times[0] : 0.6) - 0.16, 0.16);
                for (let i = 1; a.times && i < a.times.length; i++) {
                    k = Math.max(k, 0.5 * hmBump(a.t, a.times[i] - 0.1, 0.1));
                }
                return k;
            }
            case 'panic':
                return hmBump(a.t, a.fire - 0.15, 0.15) * 0.8;
            case 'load':
                return hmBump(a.t, a.dur - (a.up || 0) * 0.55, 0.12) * 0.8;
            case 'plant':
                return hmBump(a.t / a.dur, 0.45, 0.3) * 0.7;
            case 'unplant':
                return hmBump(a.t / a.dur, 0.2, 0.25) * 0.6;
            default:
                return 0;
        }
    }

    // The cannon's angle above level while firing: the real launch angle for the next shell
    // (`launchAngle`, the same arc as the brain's `ballistic`, from about where the muzzle will be),
    // so it visibly lobs steep and close shots alike.
    elevTarget(a) {
        if (a && a.name === 'fire' && a.aim && a.aim.length) {
            const k = Math.min(a.aim.length - 1, (a.times || []).filter(t => a.t >= t).length);
            const p = a.aim[k] || a.aim[0];
            const f = 0.6 * TC.scale;
            return clampN(ThumpcapKit.launchAngle(this.pos.x + Math.sin(this.yaw) * f, this.pos.y + 1.3 * TC.scale, this.pos.z + Math.cos(this.yaw) * f, p),
                0.2, 1.25);
        }
        return this.mw.elev;
    }

    drawPose(dt, now) {
        const a = this.action;
        const J = this.j;
        const W = this.mw;
        const S = this.spr;
        const T0 = Enemies.time;
        const sp = Math.hypot(this.vel.x, this.vel.z);
        const cy = Math.cos(this.yaw);
        const syw = Math.sin(this.yaw);
        // Speed ahead and to its left, in its own space.
        const vf = this.vel.x * syw + this.vel.z * cy;
        const vs = this.vel.x * cy - this.vel.z * syw;
        if (sp > 0.15) {
            this.mdx = vs / sp;
            this.mdz = vf / sp;
        }
        const ease = (key, target, rate) => {
            W[key] += (target - W[key]) * (1 - Math.exp(-rate * dt));
            return W[key];
        };
        // Turning on the spot, it shuffles its feet round instead of sliding them.
        const turnK = this.onGround && sp < 0.6 && !(a && a.lock && a.name !== 'fire') ? clamp01((Math.abs(this.yawVel) - 0.5) / 1.5) : 0;
        const turn = ease('turn', turnK, 10);
        const walk = ease('walk', this.onGround ? clamp01(sp / 0.45) : 0, 12);
        const gait = Math.max(walk, turn * 0.6);
        // The gait: the phase runs with the distance covered, so a foot on the floor moves back at
        // exactly the body's speed (planted). Each footfall bounces the body and the cannon.
        const adv = this.onGround ? Math.max(sp, turn * Math.abs(this.yawVel) * 0.3) : 0;
        if (adv > 0.05) {
            const before = Math.floor(this.phase / Math.PI);
            this.phase += dt * adv * Math.PI / TC.stride;
            const now2 = Math.floor(this.phase / Math.PI);
            if (now2 !== before && gait > 0.3) {
                this.footfall(((now2 % 2) + 2) % 2, gait);
            }
        }
        if (turn > 0.05 && walk < 0.3) {
            this.mdx = this.yawVel > 0 ? -1 : 1;
            this.mdz = 0;
        }
        const brace = ease('brace', this.braceTarget(a), 11);
        const aim = ease('aim', this.aimTarget(a), 14);
        const loading = !!a && (a.name === 'load' || (a.name === 'panic' && a.hasty));
        // The reload follows its own clock exactly (it has its own easing and overshoot); anything
        // that cuts it short eases out.
        const loadT = this.loadTarget(a);
        const load = loading ? (W.load = loadT) : ease('load', loadT, 12);
        const heft = ease('heft', this.heftTarget(a), 30);
        const panic = ease('panic', this.panicTarget(a), 16);
        const crouch = ease('crouch', this.squatTarget(a, now), 20);
        const elev = ease('elev', this.elevTarget(a), 8);
        const back = ease('back', vf < -0.3 ? 1 : 0, 6);
        ease('glance', now < this.glanceT ? this.glanceTo : 0, 5);
        const breath = Math.sin(now * 2.7 + this.seed);
        const still = 1 - gait;
        const jig = clampN(S.jig.x, -0.8, 1.2);
        const rec = S.rec.x;
        const s = Math.sin(this.phase);
        const c = Math.cos(this.phase);
        const hurt = hmBump(T0 - this.hurtT, 0.06, 0.12);
        const gloat = hmBump(T0 - this.gloatT, 0.18, 0.2);
        const stag = hmBump(T0 - this.stagT, 0.14, 0.14);
        const startle = a && a.name === 'panic' ? hmBump(a.t, 0.1, 0.12) : 0;
        const dash = walk * clamp01((vf - 1.5) / 3);
        // Within one pod of a reload: the reach to the sling, the slam into the breech.
        const L = this.loadStep(a);
        let grab = 0;
        let slam = 0;
        if (L) {
            grab = hmBump(L.u, 0.24, 0.16);
            slam = hmBump(L.u, TC_DROP, 0.1);
        } else if (loading && a.name === 'panic') {
            const u = a.t / this.hastyAt(a, 1);
            grab = hmBump(u, 0.24, 0.14);
            slam = hmBump(u, 0.75, 0.08);
        }
        // Idle weight shifting from foot to foot while it waits.
        const shift = still * (1 - load) * Math.sin(now * 1.25 + this.seed);

        // The body: a forward-leaning spine, further into a brisk advance, a guarded lean back when
        // retreating, upright behind a raised cannon, hunched into a panic shot or over the breech.
        const lean = TC.lean + 0.22 * dash - 0.14 * back * walk + 0.14 * crouch - 0.08 * aim + 0.22 * panic + 0.16 * load + 0.1 * grab
            + 0.012 * breath * still + S.tip.x - 0.06 * rec - 0.2 * hurt - 0.12 * gloat - 0.15 * startle + 0.08 * slam;
        const roll = s * 0.075 * gait + S.wob.x + 0.035 * shift - 0.12 * grab;
        // The pelvis turns with each stride and into the firing stance; the chest turns back so the
        // shoulders face the target; it twists to reach the sling and back to slam a pod home.
        const hipYaw = -0.3 * brace * (1 - panic) + 0.12 * s * walk + 0.1 * grab;
        const chestYaw = 0.27 * brace * (1 - panic) - 0.1 * s * walk + 0.05 * load - 0.1 * grab + 0.1 * slam + W.glance * still * 0.3;
        const drop = 0.07 * brace + 0.09 * crouch + 0.15 * load + 0.06 * panic + 0.05 * Math.max(0, jig) + 0.04 * rec + 0.05 * stag;
        const bob = gait * (0.045 * (1 - Math.abs(c)) - 0.035) + 0.05 * gloat;
        J.hips.position.set(0.015 * s * walk + 0.025 * shift, TC.hipY - drop + bob, -0.05 * rec - 0.03 * brace - 0.03 * hurt - 0.06 * startle - 0.05 * stag);
        J.hips.rotation.set(0, hipYaw, roll * 0.5);
        J.hips.updateMatrix();
        J.body.rotation.set(lean, chestYaw, roll * 0.5);
        J.body.updateMatrix();
        this.torso.scale.set(1 + 0.025 * breath * still, 1, 1 + 0.035 * breath * still);

        // Legs: feet on the stride (planted while down, a quick lifted swing), set wide in the firing
        // triangle when braced, wider crouching; the heel rises in the swing and on the rear foot of
        // the stance. Bracing swings the front foot out with a lift; a heavy kick or a point-blank
        // shot rocks it back onto the rear foot.
        const half = TC.stride / 2;
        const plantLift = a && (a.name === 'plant' || a.name === 'unplant') ? Math.sin(Math.PI * clamp01(a.t / (a.dur * 0.6))) : 0;
        for (let i = 0; i < 2; i++) {
            const sg = i ? -1 : 1;
            const t = (((this.phase + i * Math.PI) / (Math.PI * 2)) % 1 + 1) % 1;
            let off;
            let lift = 0;
            if (t < 0.5) {
                off = half - (t / 0.5) * TC.stride;
            } else {
                const k = (t - 0.5) / 0.5;
                off = -half + hmEase(k) * TC.stride;
                lift = Math.sin(k * Math.PI);
            }
            const B = i ? TC.braceR : TC.braceL;
            const amp = gait * (turn > walk ? 0.35 : 1);
            const fx = hmLerp(sg * TC.stance, B[0], brace) + sg * 0.06 * (load + crouch) + this.mdx * off * amp;
            const fz = hmLerp(0, B[1], brace) + this.mdz * off * amp - (i ? 0.06 : 0) * load;
            let fy = TC.lift * lift * gait + (i ? 0 : 0.09 * plantLift + 0.07 * stag);
            if (i === this.tapSide) {
                fy += 0.07 * hmBump(now - this.tapT, 0.13, 0.13);
            }
            this.feet[i].set(fx, fy, fz);
            const yawF = sg * 0.2 + (i ? -0.45 : 0.2) * brace;
            this.legIK(i, this.feet[i], TC.heel + 0.5 * lift * gait + (i ? 0.35 + 0.3 * load : 0) * brace + 0.2 * crouch, yawF, -0.6 * lift * gait);
        }

        // The cannon (body space): carried at `TC.carry` with a little lag on the springs, raised to
        // the launch angle to fire, levelled in a panic, lowered toward the player when backing off,
        // pumped after a salvo, tipped down to reload with its bell resting on the floor. `el` is its
        // angle above level in the root's space; the spine's lean is taken back out.
        const ga = TC.gunAt;
        const la = TC.loadAt;
        let el = hmLerp(TC.carry + 0.02 * breath * still + 0.04 * gait * c, elev, aim);
        el = hmLerp(el, 0.18, back * walk * (1 - aim));
        el = hmLerp(el, 0.05, panic) + 0.25 * heft + 0.2 * gloat;
        const yawC = 0.06 - hipYaw - chestYaw;
        J.gun.position.set(ga[0], ga[1] + 0.025 * S.gun.x - 0.06 * panic + 0.04 * heft, ga[2] + 0.08 * panic);
        if (load > 0.001) {
            // Reloading: the breech travels its own curve (up and forward over the right shoulder,
            // then down in front) between where it is when carried and where it is with the bell on
            // the floor, so the cannon never sweeps through the body; the cannon turns as it goes and
            // hangs from the breech.
            const k = Math.min(1, load);
            const yawL = TC.loadYaw - hipYaw - chestYaw;
            // The pitch that rests the bell on the floor (from the gun's height in the root's space).
            _tcv.set(la[0], la[1], la[2]).applyMatrix4(J.body.matrix).applyMatrix4(J.hips.matrix);
            const elL = -Math.asin(clampN((_tcv.y - 0.3) / TC.muzzle, 0.05, 0.9));
            const breech = TC.back + 0.15;
            J.gun.rotation.set(-el - lean, yawC, 0);
            J.gun.updateMatrix();
            _tcv2.set(0, 0, breech).applyMatrix4(J.gun.matrix);
            J.gun.position.set(la[0], la[1], la[2]);
            J.gun.rotation.set(-elL - lean, yawL, 0);
            J.gun.updateMatrix();
            _tcv3.set(0, 0, breech).applyMatrix4(J.gun.matrix);
            // A cubic through the two pulls.
            const u = 1 - k;
            const A = TC.arcA;
            const B = TC.arcB;
            _tcv.copy(_tcv2).multiplyScalar(u * u * u).addScaledVector(_tcv3, k * k * k);
            _tcv.addScaledVector(_tcv4.set(_tcv2.x + A[0], _tcv2.y + A[1], _tcv2.z + A[2]), 3 * u * u * k);
            _tcv.addScaledVector(_tcv4.set(_tcv3.x + B[0], _tcv3.y + B[1], _tcv3.z + B[2]), 3 * u * k * k);
            el = hmLerp(el, elL, k);
            J.gun.rotation.set(-el - lean + S.gun.x * 0.3, hmLerp(yawC, yawL, k), -roll * 0.4);
            J.gun.updateMatrix();
            // Hang the cannon from the breech point.
            _tcv2.set(0, 0, breech).applyMatrix4(J.gun.matrix).sub(J.gun.position);
            J.gun.position.copy(_tcv).sub(_tcv2);
        } else {
            if (load < 0) {
                // The heave back up overshoots the carry angle a little before it settles.
                el -= load * 0.6;
            }
            J.gun.rotation.set(-el - lean + S.gun.x * 0.3, yawC, -roll * 0.4);
        }
        J.gun.translateZ(-0.13 * rec + 0.07 * aim);
        J.breech.rotation.z = Math.max(-0.1, S.flap.x);

        // The head: it looks where it is about to turn (leading the body), at its target when it has
        // one, darting about in quick little jerks; it stays steady while the body bobs. It tucks its
        // cheek to the breech to aim, tosses back to gloat, watches the hand while loading.
        let ly = wrapAngle(this.faceYaw - this.yaw);
        let lp = 0;
        const T = this.target;
        if (T && T.pos && this.engaged) {
            const dx = T.pos.x - this.pos.x;
            const dz = T.pos.z - this.pos.z;
            ly = wrapAngle(Math.atan2(dx, dz) - this.yaw);
            lp = -Math.atan2(T.pos.y + 1.3 - (this.pos.y + 1.1), Math.hypot(dx, dz) || 1);
        }
        const free = (1 - load) * (1 - aim);
        const look = ease('look', clampN(ly + this.saccY * free, -1.1, 1.1) * (1 - load), 14);
        const lookP = ease('lookP', clampN(lp + this.saccP * free, -0.6, 0.5) * free, 12);
        J.head.rotation.set(-lean * 0.8 + lookP + 0.12 * aim + 0.25 * load + 0.12 * grab + 0.22 * slam - 0.4 * gloat + 0.06 * jig
            + 0.02 * breath * still - 0.3 * hurt - 0.15 * startle - bob * 1.5,
        look - hipYaw - chestYaw - 0.28 * aim + 0.3 * load + 0.25 * grab + this.hurtSide * 0.4 * hurt + W.glance * 0.6 * still + 0.25 * Math.sin(T0 * 30) * gloat * 0.4,
        -roll * 0.7 - 0.2 * aim - 0.1 * grab);
        J.crest.rotation.set(-0.6 * S.tip.x + 0.4 * S.crest.x - 0.35 * aim - 0.1 * jig + 0.05 * gait * c, 0, -S.wob.x * 0.6);
        // Eyes: blinks, a narrow squint while aiming and on each shot, wide in a panic.
        let lid = 1 - 0.45 * aim + 0.3 * panic + 0.4 * startle;
        if (T0 < this.squintT) {
            lid = Math.min(lid, 0.4);
        }
        if (now - this.blinkT < 0.12) {
            lid = 0.1;
        }
        J.eyes.scale.set(1, ease('lid', lid, 30), 1);
        J.eyes.position.set(W.glance * 0.008, TC.eyeAt[1], TC.eyeAt[2]);
        // Follow-through: the hip flaps trail a stride, the sling of pods swings.
        J.flaps.rotation.set(-0.35 * dash + 0.25 * back * walk + 0.45 * S.tip.x - 0.08 * Math.abs(s) * gait - 0.2 * S.jig.v * 0.02, 0, -roll * 0.8);
        J.sling.rotation.set(-0.3 * dash + 0.5 * S.tip.x + 0.06 * c * gait + 0.25 * grab, 0, 0.25 * S.wob.x + 0.16 * s * gait - 0.15 * load - 0.2 * grab);

        // Arms (two-bone IK in body space) to the grips, or loading. While it loads, the left hand
        // follows its path exactly (no lag), so every grab and slam lands on the beat.
        this.pose();
        for (let i = 0; i < 2; i++) {
            const exact = this.handTarget(i, a, L, load, _tcv);
            const h = this.hands[i];
            if (!this.handsSet) {
                h.copy(_tcv);
            } else if (exact) {
                h.lerp(_tcv, 1 - Math.exp(-60 * dt));
            } else {
                h.lerp(_tcv, 1 - Math.exp(-18 * dt));
            }
            const A = J.arms[i];
            let pole = TC_POLE[i];
            if (i === 0) {
                const out = Math.max(panic, Math.min(1, Math.abs(load)));
                pole = _tcv5.copy(TC_POLE[0]).lerp(TC_POLE_FWD, aim * (1 - out)).lerp(TC_POLE_OUT, out).normalize();
            }
            solveTwoBone(A.sh.position, h, TC.upper, TC.fore, pole, _tcq, _tcq2);
            A.sh.quaternion.copy(_tcq);
            A.elb.quaternion.copy(_tcq2);
            A.wr.rotation.set(-0.35 + (i ? 0 : 0.5 * slam - 0.3 * grab), 0, i ? 0 : -0.4 * slam);
        }
        this.handsSet = true;
    }

    // A foot lands (`side` 0 left, 1 right): a bounce, a sway onto it, the cannon bobs, a little dust.
    footfall(side, walk) {
        const S = this.spr;
        S.jig.v += 1.2 * walk;
        S.wob.v += (side ? -1 : 1) * 0.9 * walk;
        S.gun.v += 1.4 * walk;
        S.crest.v -= 1.2 * walk;
        if (!DETAIL.skip() && walk > 0.6) {
            const f = this.feet[side];
            _tcv.set(f.x, 0.03, f.z).applyMatrix4(this.root.matrixWorld);
            ThumpcapKit.puff(_tcv, _tcv2.set((Math.random() - 0.5) * 0.5, 0.12, (Math.random() - 0.5) * 0.5), ThumpcapKit.dust, 0.05, 0.2, 0.45, 0.25, 3);
        }
    }

    // Poses leg `i` (root space) to put the ball of its foot at `foot`: the heel `heel` rad up from
    // the floor behind it, thigh and shin on two-bone IK from the hip socket to the heel (knee
    // forward), the tarsus from the heel to the ball, the foot turned `yawF` and pitched `pitch`.
    // Call after `J.hips.updateMatrix()`.
    legIK(i, foot, heel, yawF, pitch) {
        const J = this.j;
        const Lg = J.legs[i];
        const hp = _tcv2.set((i ? -1 : 1) * TC.hipW, -0.02, 0).applyMatrix4(J.hips.matrix);
        const ch = Math.cos(heel) * TC.tarsus;
        const hv = _tcv3.set(foot.x - Math.sin(yawF) * ch, foot.y + Math.sin(heel) * TC.tarsus, foot.z - Math.cos(yawF) * ch);
        solveTwoBone(hp, hv, TC.thigh, TC.shin, TC_KNEE[i], _tcq, _tcq2);
        Lg.thigh.position.copy(hp);
        Lg.thigh.quaternion.copy(_tcq);
        Lg.knee.quaternion.copy(_tcq2);
        // Where the shin really ends (short of the heel if it was out of reach).
        const d = _tcv4.subVectors(hv, hp);
        const len = clampN(d.length(), Math.abs(TC.thigh - TC.shin) + 0.02, (TC.thigh + TC.shin) * 0.999);
        d.setLength(len).add(hp);
        Lg.ankle.position.copy(d);
        hv.subVectors(foot, d);
        if (hv.lengthSq() > 1e-6) {
            hv.normalize();
            boneQuat(hv, _tcv2.set(Math.sin(yawF), 0, Math.cos(yawF)), Lg.ankle.quaternion);
        }
        Lg.foot.position.copy(foot);
        Lg.foot.rotation.set(pitch, yawF, 0);
    }

    // A point in the gun's space, in the body's space (after `pose`).
    gunToBody(x, y, z, out) {
        this.j.gun.localToWorld(out.set(x, y, z));
        return this.j.body.worldToLocal(out);
    }

    // Where hand `i` goes (body space, into `out`). Returns true when it must follow exactly (the
    // reload's hand path), false when it eases there (grips, getting into or out of a reload).
    handTarget(i, a, L, load, out) {
        if (i === 1 && load > 0.5) {
            // The right hand holds the barrel while the left loads.
            this.gunToBody(TC.fg[0], TC.fg[1], TC.fg[2], out);
            return false;
        }
        // The left hand goes for the sling as soon as a reload starts.
        if (i === 0 && (load > 0.5 || (a && a.name === 'load' && a.t > (a.lead || 0) * 0.15 && Math.abs(load) > 0.15))) {
            if (L) {
                return this.loadHand(L.k, L.u, L.k > 0 || L.u >= 0.2, a, out);
            }
            if (a && a.name === 'load') {
                const back = a.dur - (a.up || 0);
                if (a.t < (a.lead || 0)) {
                    // While the cannon comes down: down to the sling for the first pod.
                    this.podPoint(0, out);
                    out.x += 0.02;
                    out.y += 0.02;
                    return false;
                }
                if (a.t >= back - 0.02) {
                    // Slapping the flap shut with the back of the hand, then riding the housing back
                    // up onto the shoulder.
                    const f = hmEase((a.t - back + 0.02) / 0.1);
                    const p = TC.port;
                    this.gunToBody(p[0] + 0.2 - 0.12 * f, p[1] + 0.12 - 0.08 * f, p[2], out);
                    return a.t < back + 0.16;
                }
            }
        }
        // In a hasty reload it stays at the breech until the cannon is back up.
        if (i === 0 && a && a.name === 'panic' && a.hasty && (a.t < this.hastyAt(a, 0.9) || Math.abs(load) > 0.15)) {
            const u = a.t / this.hastyAt(a, 1);
            // The same moves squeezed into the hasty window: grab at 0.24, home at 0.75.
            const v = u < 0.56 ? u : 0.56 + (u - 0.56) * (TC_DROP - 0.56) / (0.75 - 0.56);
            return this.loadHand(0, Math.min(v, 0.99), u >= 0.2, a, out);
        }
        const G = i ? TC.rg : TC.fg;
        this.gunToBody(G[0], G[1], G[2], out);
        if (i === 0 && this.mw.aim > 0.001) {
            const g = TC.ag;
            out.lerp(this.gunToBody(g[0], g[1], g[2], _tcs), this.mw.aim);
        }
        return false;
    }

    // Pod `k` in the sling, in body space (after `pose`).
    podPoint(k, out) {
        this.j.pods[k].getWorldPosition(out);
        return this.j.body.worldToLocal(out);
    }

    // A quadratic curve from `p0` through the pull of `p1` to `p2`, at `t`.
    curve(p0, p1, p2, t, out) {
        const u = 1 - t;
        return out.set(u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y, u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z);
    }

    // The left hand through one round (`u` 0..1) of pod `k`, in body space: back from the breech and
    // down the outside of the left hip to the sling, a quick grab (the pod is in the hand from 0.22),
    // up and out in front of the open port, a hard shove home (TC_DROP, when the round counts), a
    // twist to seat it, and away toward the next pod. The curves bow outward and forward, clear of
    // the body. Returns `exact`.
    loadHand(k, u, exact, a, out) {
        const p = TC.port;
        const I = this.gunToBody(p[0] + 0.03, p[1], p[2], _tcv3);
        const A = this.gunToBody(p[0] + 0.21, p[1] + 0.06, p[2] + 0.02, _tcv4);
        const H = this.podPoint(k % 3, _tcv2);
        H.x += 0.025;
        H.y += 0.02;
        if (u < 0.2) {
            // From the breech (or from the trigger grip, for the first pod) down to the sling.
            const t = hmEase((u + (k > 0 ? 0.18 : 0)) / (k > 0 ? 0.38 : 0.2));
            _tcs.lerpVectors(I, H, 0.5);
            _tcs.x += 0.07;
            _tcs.z += 0.06;
            this.curve(I, _tcs, H, t, out);
            return exact;
        }
        if (u < 0.28) {
            out.copy(H);
            out.y -= 0.025 * Math.sin(Math.PI * (u - 0.2) / 0.08);
            return exact;
        }
        if (u < 0.56) {
            // Up and out round the housing.
            const t = hmEase((u - 0.28) / 0.28);
            _tcs.lerpVectors(H, A, 0.5);
            _tcs.x += 0.06;
            _tcs.z += 0.08;
            this.curve(H, _tcs, A, t, out);
            return exact;
        }
        if (u < TC_DROP) {
            // The shove: faster and faster into the port.
            const t = (u - 0.56) / (TC_DROP - 0.56);
            out.lerpVectors(A, I, t * t);
            return exact;
        }
        if (u < 0.82 || !a || a.name !== 'load' || k >= a.n - 1) {
            // Seated: a little push to finish it.
            out.copy(I);
            out.x -= 0.012 * Math.sin(Math.PI * clamp01((u - TC_DROP) / 0.1));
            return exact;
        }
        // Away toward the next pod (the first part of the trip the next round finishes).
        const H2 = this.podPoint((k + 1) % 3, _tcv2);
        H2.y += 0.02;
        _tcs.lerpVectors(I, H2, 0.5);
        _tcs.x += 0.07;
        _tcs.z += 0.06;
        this.curve(I, _tcs, H2, hmEase((u - 0.82) / 0.38), out);
        return exact;
    }
}

// The Thumpcap's brain: one per room, every Thumpcap thinks for itself. Built on `HoardmaneMind`
// (motion tracking and prediction per player, the wide nav grid with stairs and ledges, ballistic
// arcs flattened under the ceiling, the threat check). It is not part of any pack and never charges.
// - Senses: its own sight and hearing, targets picked by the shared rules (`HiveMind.retarget`,
//   `CONFIG.targeting`). It trades sightings with every fighting enemy within `comm` m, of any type
//   (`shareVision`): it takes in what they (or their pack) know and reports who it sees. It may
//   shell a player nobody can see if a sighting is younger than `sharedMemory` seconds, aiming at
//   where that shared memory predicts them.
// - Calm: it stands braced with its loaded mortar on its shoulder, looking around. Sight, noise, a
//   hit or allies fighting nearby (`comm`) engage it.
// - Engaged: braced, it loads up to three pods and fires a salvo; between salvos it reloads by
//   hand. It hefts the mortar and moves when a player advances inside `range.min`, when it has
//   no fix on anyone, when the target is beyond `range.max`, or (checked after each reload) when a
//   clearly better spot exists (`relocateGain`). `pickSpot` scores range, sight, high ground, the
//   back of the room, allies between it and the target and the walk. It braces again on arrival.
// - Panic: a player inside `panic.range` makes it swing round, hunch forward to level the barrels
//   from its shoulder and fire point blank (a hasty single pod if the barrels were empty), whatever
//   it was doing.
class ThumpcapMind extends HoardmaneMind {
    // ---- senses

    sense(e, now) {
        const cfg = this.cfg;
        const s = this.retarget(e, now);
        const T = e.target;
        e.seesPlayer = s > 0;
        if (s > 0 && T) {
            e.mem.saw(T, T.pos, T.vel, now);
        }
        this.shareVision(e, now);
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
        if (!e.engaged && e.shared > 0) {
            this.engage(e, now, 'allies are fighting');
        }
    }

    // Sightings both ways with every fighting enemy within `comm` (any type): it absorbs what each
    // one (or its pack) remembers, and pushes its own sighting into their memory.
    shareVision(e, now) {
        const R = CONFIG.thumpcap.comm;
        const T = e.target;
        e.shared = 0;
        for (const o of Enemies.list) {
            if (o === e || o.dead || !o.engaged || Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) > R) {
                continue;
            }
            e.shared++;
            e.mem.absorb(o.pack ? o.pack.mem : o.mem);
            if (e.engaged && e.seesPlayer && T) {
                if (o.pack) {
                    o.pack.share(T, T.pos, now, T.vel);
                } else {
                    o.mem.saw(T, T.pos, T.vel, now);
                }
            }
        }
        const age = T && e.mem.known(T) ? e.mem.age(T, now) : Infinity;
        e.shareNote = e.shared + ' allies, fix on target ' + (age < 99 ? age.toFixed(1) + 's old' : 'none');
    }

    // It knows where its target is: it sees them, or someone saw them recently enough.
    knows(e, T, now) {
        return e.seesPlayer || (e.mem.known(T) && e.mem.age(T, now) < CONFIG.thumpcap.sharedMemory);
    }

    engage(e, now, why) {
        if (e.engaged) {
            return;
        }
        e.engaged = true;
        e.alert = 1;
        e.intent = 'hold';
        e.thought = why + ' - manning the mortar';
        e.cd.salvo = Math.max(e.cd.salvo || 0, CONFIG.thumpcap.firstSalvo);
        if (!e.target && Enemies.targets.length) {
            this.retarget(e, now);
        }
    }

    onHurt(e, hit, now) {
        if (hit.by && Enemies.targets.includes(hit.by)) {
            e.mem.saw(hit.by, hit.by.pos, hit.by.vel, now - 0.5);
        }
        if (!e.engaged) {
            this.engage(e, now, 'got hit');
        }
    }

    died() {}

    // ---- decisions, a few times a second: should it move, and where to

    think(e, now) {
        const cfg = this.cfg;
        const C = CONFIG.thumpcap;
        const T = e.target;
        if (!e.engaged || !T) {
            return;
        }
        e.lostT = this.knows(e, T, now) ? 0 : e.lostT + cfg.thinkEvery;
        const busy = !!(e.action && e.action.lock);
        const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z);
        const th = this.threat(e);
        let why = '';
        let intent = 'hold';
        let urgent = false;
        if (th && th.d < C.range.min && (th.closing > 0.4 || th.d < C.range.min - 3)) {
            why = (th.T.name || 'you') + ' advancing - backing off';
            intent = 'retreat';
            urgent = true;
        } else if (e.lostT > cfg.lostMove) {
            why = 'no fix on anyone - moving for a view';
            intent = 'search';
        } else if (d > C.range.max + (e.planted ? C.range.slack : -C.range.slack)) {
            // Hysteresis: it walks in a little past max range, and once dug in it stays put until
            // the target is clearly beyond it.
            why = 'out of range - moving up';
            intent = 'chase';
        } else if (e.relocate) {
            why = 'heading for a better firing spot';
            intent = 'flank';
        }
        e.urgent = urgent;
        if (!why) {
            e.wantMove = false;
            if (!busy) {
                e.intent = 'hold';
                e.thought = e.planted ? 'braced, ' + d.toFixed(0) + 'm out' : 'setting up';
            }
            return;
        }
        e.wantMove = true;
        e.stayN = 0;
        if (!e.goalSet || now > e.goalT || (urgent && !e.goalUrgent)) {
            const pick = this.pickSpot(e, T);
            const g = this.grid();
            if (pick) {
                e.goal.set(g.cx(pick.i), g.h[pick.i], g.cz(pick.i));
                e.goalSet = true;
                e.goalT = now + (urgent ? 1.5 : cfg.spotHold);
                e.goalUrgent = urgent;
            } else if (intent === 'search' && e.mem.known(T)) {
                e.goal.copy(e.mem.track(T).pos);
                e.goalSet = true;
                e.goalT = now + 2;
                e.goalUrgent = false;
            } else {
                e.wantMove = false;
                e.relocate = false;
                why = 'cornered - standing its ground';
            }
        }
        if (!busy) {
            e.intent = e.wantMove ? intent : 'hold';
        }
        e.thought = why;
    }

    // How good a cell is to fire from: preferred range, sight of the target, high ground, the back of
    // the room, allies between it and the target, no player close, and not a long walk.
    spotScore(e, T, i, g) {
        const C = CONFIG.thumpcap;
        const W = C.prefer;
        const x = g.cx(i);
        const z = g.cz(i);
        const h = g.h[i];
        const P = T.pos;
        const d = Math.hypot(x - P.x, z - P.z);
        // Closer than it likes costs more than further: a high ledge must never pull it in close.
        let s = d < C.range.keep ? -(C.range.keep - d) * 1.2 : -(d - C.range.keep) * 0.5;
        if (d < C.range.min) {
            s -= (C.range.min - d) * 4;
        } else if (d > C.range.max) {
            s -= (d - C.range.max) * 2;
        }
        if (this.sightTo(e, P, 1.3, x, h, z)) {
            s += 6;
        }
        for (const Q of Enemies.targets) {
            const dq = Math.hypot(Q.pos.x - x, Q.pos.z - z);
            if (dq < C.panic.range + 2) {
                s -= 25;
            } else if (dq < C.range.min) {
                s -= 8;
            }
        }
        // Spread out from other Thumpcaps (where they stand and where they are heading).
        for (const o of Enemies.list) {
            if (o === e || o.dead || o.type !== e.type) {
                continue;
            }
            const q = o.goalSet ? o.goal : o.pos;
            const dq = Math.min(Math.hypot(q.x - x, q.z - z), Math.hypot(o.pos.x - x, o.pos.z - z));
            if (dq < C.spread) {
                s -= (C.spread - dq) * 1.5;
            }
        }
        const floor = T.nav && T.nav.floor !== undefined ? T.nav.floor : P.y;
        s += clampN(h - floor, 0, 4) * W.high;
        const room = Enemies.room;
        if (room && room.spawn && room.bounds) {
            s += clamp01((room.spawn.z - z) / (room.bounds.L * 2)) * W.back;
        }
        s += this.screened(e, T, x, z) * W.screen;
        const front = this.frontLine(e, T);
        if (front < Infinity) {
            s += clampN(d - front, -6, 3) * 0.5;
        }
        // Room for the mortar in front: no wall or drop right ahead (toward the target).
        const l = d || 1;
        const nav = Enemies.nav;
        const ahead = nav.raw[nav.cell(x + (P.x - x) / l * 1.3, z + (P.z - z) / l * 1.3)];
        if (ahead > h + 0.4 || ahead < h - 0.6) {
            s -= 3;
        }
        s -= Math.hypot(x - e.pos.x, z - e.pos.z) * 0.15;
        return s;
    }

    // Fighting allies standing between a spot and the target (they screen it), at most 3.
    screened(e, T, x, z) {
        const dx = T.pos.x - x;
        const dz = T.pos.z - z;
        const L = Math.hypot(dx, dz) || 1;
        let n = 0;
        for (const o of Enemies.list) {
            if (o === e || o.dead || !o.engaged || o.type === e.type) {
                continue;
            }
            const t = ((o.pos.x - x) * dx + (o.pos.z - z) * dz) / (L * L);
            if (t < 0.15 || t > 0.92) {
                continue;
            }
            const side = Math.abs((o.pos.x - x) * dz - (o.pos.z - z) * dx) / L;
            if (side < 2.5 && ++n >= 3) {
                break;
            }
        }
        return n;
    }

    // Cells well above the floor on its own grid (ledges, balconies, mound tops it can walk onto).
    highCells() {
        const g = this.grid();
        if (!g.tcHigh) {
            g.tcHigh = [];
            for (let i = 0; i < g.n; i++) {
                if (!g.blocked[i] && g.h[i] > 1.2) {
                    g.tcHigh.push(i);
                }
            }
        }
        return g.tcHigh;
    }

    // The best spot: random cells round it plus a few high ones further off. { i, s } or null.
    pickSpot(e, T) {
        const C = CONFIG.thumpcap;
        const g = this.grid();
        const score = i => this.spotScore(e, T, i, g);
        const near = g.scan(e.pos.x, e.pos.z, 2.5, C.moveMax, score, 28);
        const ns = near >= 0 ? score(near) : -Infinity;
        let best = near;
        let bs = ns;
        const hi = this.highCells();
        for (let k = 0; k < Math.min(10, hi.length); k++) {
            const i = hi[Math.floor(Rng.ai() * hi.length)];
            if (Math.hypot(g.cx(i) - e.pos.x, g.cz(i) - e.pos.z) > C.moveMax * 2) {
                continue;
            }
            const s = score(i);
            if (s > bs) {
                bs = s;
                best = i;
            }
        }
        // High ground further off only if the walk there is reasonable (one A* for the winner).
        if (best !== near && !this.routeOk(e, g, best)) {
            best = near;
            bs = ns;
        }
        return best >= 0 ? { i: best, s: bs } : null;
    }

    // The walk to a spot: it gets there, is not too long, and never passes within `range.min` of
    // a player (stairs up to a ledge are often on the players' side).
    routeOk(e, g, i) {
        const C = CONFIG.thumpcap;
        const path = g.path(g.cell(e.pos.x, e.pos.z), i);
        if (!path.length || path[path.length - 1] !== i) {
            return false;
        }
        let len = 0;
        for (let k = 1; k < path.length; k++) {
            const a = path[k - 1];
            const b = path[k];
            len += Math.hypot(g.cx(b) - g.cx(a), g.cz(b) - g.cz(a));
            if (k % 4 && k !== path.length - 1) {
                continue;
            }
            for (const Q of Enemies.targets) {
                if (Math.hypot(Q.pos.x - g.cx(b), Q.pos.z - g.cz(b)) < C.range.min) {
                    return false;
                }
            }
        }
        return len <= C.moveMax * 2;
    }

    // After each reload: move if a clearly better spot exists (that is how it ends up on high ground).
    afterReload(e, now) {
        const T = e.target;
        if (!T || !Enemies.targets.includes(T)) {
            return;
        }
        // It stays put for a few salvos before it even looks for a better spot.
        e.stayN = (e.stayN || 0) + 1;
        if (e.stayN < CONFIG.thumpcap.stay) {
            return;
        }
        const g = this.grid();
        const here = g.cell(e.pos.x, e.pos.z);
        const pick = this.pickSpot(e, T);
        if (!pick) {
            return;
        }
        const cur = g.blocked[here] ? -Infinity : this.spotScore(e, T, here, g);
        if (pick.s > cur + CONFIG.thumpcap.relocateGain && Math.hypot(g.cx(pick.i) - e.pos.x, g.cz(pick.i) - e.pos.z) > 3) {
            e.relocate = true;
            e.stayN = 0;
            // Move now, loaded, rather than after one more salvo from here.
            e.wantMove = true;
            e.goal.set(g.cx(pick.i), g.h[pick.i], g.cz(pick.i));
            e.goalSet = true;
            e.goalUrgent = false;
            e.goalT = now + this.cfg.spotHold * 3;
            e.thought = 'better spot ' + pick.s.toFixed(0) + ' vs ' + cur.toFixed(0) + ' here';
        }
    }

    // ---- per frame

    act(e, dt, now) {
        if (this.tryPanic(e, now)) {
            return;
        }
        const a = e.action;
        if (a && this.runAction(e, a, dt, now)) {
            return;
        }
        if (!e.engaged || !e.target) {
            this.idle(e, now);
            return;
        }
        const T = e.target;
        e.turnRate = this.def.move.turn;
        e.strafe = false;
        if (e.planted) {
            e.stop();
            e.dbgCells = null;
            if (e.wantMove && e.goalSet) {
                this.unplant(e);
                return;
            }
            this.guess(e, T, now, _tcv);
            e.face(_tcv.x, _tcv.z);
            if (e.loaded < 3) {
                this.startLoad(e);
                return;
            }
            const off = Math.abs(wrapAngle(Math.atan2(_tcv.x - e.pos.x, _tcv.z - e.pos.z) - e.yaw));
            if (this.knows(e, T, now) && e.cool('salvo') && off < 0.45) {
                this.startFire(e, now);
            }
            return;
        }
        if (e.goalSet) {
            // Once it no longer needs to move (in range, no relocation), it only finishes a short
            // walk; otherwise it sets up where it stands and improves its spot after a reload.
            const left = Math.hypot(e.goal.x - e.pos.x, e.goal.z - e.pos.z);
            if (left > 1 && (e.wantMove || left < 4)) {
                this.carry(e, now);
                return;
            }
            e.goalSet = false;
            e.relocate = false;
        }
        if (e.wantMove) {
            // Waiting for `think` to pick a spot: stand, watching.
            e.stop();
            this.guess(e, T, now, _tcv);
            e.face(_tcv.x, _tcv.z);
            return;
        }
        this.plant(e);
    }

    // Before it notices anyone: stands by its mortar and looks around now and then.
    idle(e, now) {
        e.stop();
        e.intent = 'idle';
        if (e.alert < 0.05) {
            e.thought = 'minding its mortar';
        }
        if (now > e.lookT) {
            e.lookT = now + 3 + Rng.ai() * 4;
            e.faceYaw = wrapAngle(e.yaw + (Rng.ai() - 0.5) * 1.6);
        }
    }

    // Walking with the mortar. Backing away from a close player it keeps facing them.
    carry(e, now) {
        const C = CONFIG.thumpcap;
        const th = this.threat(e);
        const back = !!(e.urgent && th && th.d < C.range.min + 3);
        e.strafe = back;
        e.walkTo(e.goal.x, e.goal.z, back ? C.retreat : C.walk, now, back);
        if (back) {
            e.face(th.T.pos.x, th.T.pos.z);
        }
    }

    plant(e) {
        e.stop();
        e.action = { name: 'plant', t: 0, dur: CONFIG.thumpcap.plantTime, lock: true };
        e.intent = 'plant';
        e.thought = 'bracing';
    }

    unplant(e) {
        e.stop();
        e.action = { name: 'unplant', t: 0, dur: CONFIG.thumpcap.unplantTime, lock: true };
        e.intent = 'plant';
        e.thought = 'hefting the mortar';
    }

    startLoad(e) {
        const C = CONFIG.thumpcap;
        const n = 3 - e.loaded;
        // Mortar down (`lead`), a pod every `per`, cap shut and mortar back up (`up`).
        e.action = { name: 'load', t: 0, lead: C.loadDown, per: C.loadShell, up: C.loadUp, from: e.loaded, n, dur: C.loadDown + n * C.loadShell + C.loadUp, lock: true };
        e.intent = 'load';
        e.thought = 'hand-loading ' + n + ' pod' + (n > 1 ? 's' : '');
    }

    // A player inside panic range: swing round, level the barrels and fire point blank, whatever it
    // was doing (a load or a salvo is dropped). With empty barrels it stuffs one shell in as it swings.
    tryPanic(e, now) {
        const C = CONFIG.thumpcap.panic;
        const a = e.action;
        if (!e.engaged || !e.onGround || !e.cool('panic') || (a && (a.name === 'panic' || a.name === 'dying' || a.air))) {
            return false;
        }
        let best = null;
        let bd = Infinity;
        for (const T of Enemies.targets) {
            if (Math.abs(T.pos.y - e.pos.y) > 2.5) {
                continue;
            }
            const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z) - CONFIG.radius;
            if (d < C.range && d < bd) {
                bd = d;
                best = T;
            }
        }
        if (!best) {
            return false;
        }
        if (best !== e.target) {
            e.target = best;
            e.targetT = now + CONFIG.targeting.hold;
        }
        if (a && a.name === 'load') {
            e.loaded = Math.min(3, a.from + e.dropped(a));
        }
        // Empty barrels: it first pulls a pod from its backpack and shoves it in at the breech
        // (`load` s), then swings and fires.
        const hasty = e.loaded === 0;
        const load = hasty ? C.hastyLoad : 0;
        e.action = { name: 'panic', t: 0, load, swing: C.swing + load, fire: C.swing + load, rec: C.recover, dur: C.swing + load + 0.1 + C.recover, n: Math.max(1, e.loaded), hasty, lock: true };
        e.cd.panic = e.action.dur + C.cooldown;
        e.planted = false;
        e.goalSet = false;
        e.relocate = false;
        e.stop();
        e.face(best.pos.x, best.pos.z);
        e.intent = 'panic';
        e.thought = (best.name || 'you') + ' too close - point blank!';
        return true;
    }

    runAction(e, a, dt, now) {
        const C = CONFIG.thumpcap;
        const T = e.target;
        switch (a.name) {
            case 'plant':
                e.stop();
                if (a.t >= a.dur) {
                    e.planted = true;
                    e.action = null;
                }
                return true;
            case 'unplant':
                e.stop();
                if (a.t >= a.dur) {
                    e.planted = false;
                    e.action = null;
                }
                return true;
            case 'load':
                e.stop();
                if (T) {
                    e.turnRate = this.def.move.turn * 0.6;
                    this.guess(e, T, now, _tcv);
                    e.face(_tcv.x, _tcv.z);
                }
                e.loaded = Math.min(3, a.from + e.dropped(a));
                if (a.t >= a.dur) {
                    e.loaded = 3;
                    e.action = null;
                    e.turnRate = this.def.move.turn;
                    this.afterReload(e, now);
                }
                return true;
            case 'fire': {
                e.stop();
                const k = Math.min(a.aim.length - 1, a.sent || 0);
                e.turnRate = this.def.move.turn * 1.2;
                e.face(a.aim[k].x, a.aim[k].z);
                while ((a.sent || 0) < a.times.length && a.t >= a.times[a.sent || 0]) {
                    this.shoot(e, a, a.sent || 0, now);
                    a.sent = (a.sent || 0) + 1;
                }
                if (a.t >= a.dur) {
                    e.action = null;
                    e.loaded = 0;
                    e.turnRate = this.def.move.turn;
                    e.aimShowT = now + 2.5;
                }
                return true;
            }
            case 'panic':
                e.stop();
                if (a.t < a.fire && T) {
                    e.turnRate = this.def.move.turn * this.cfg.panicTurn;
                    e.face(T.pos.x, T.pos.z);
                }
                if (!a.sent && a.t >= a.fire) {
                    a.sent = 1;
                    this.pointBlank(e, now);
                }
                if (a.t >= a.dur) {
                    e.action = null;
                    e.turnRate = this.def.move.turn;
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

    // ---- salvos

    // Weighted by CONFIG (`Rng.ai`), nudged by the situation, and never the same pattern more than
    // `maxRepeat` times in a row.
    pickPattern(e, T) {
        const C = CONFIG.thumpcap;
        const w = Object.assign({}, C.patterns);
        const k = this.trk.get(T.id);
        if (!(k && k.speed > 1.5)) {
            w.cutoff *= 0.25;
        }
        w.creep *= this.closing(e, T) > 1 ? 2.5 : 0.6;
        if (!e.seesPlayer) {
            w.heavy *= 1.5;
        }
        const h = e.hist;
        const last = h[h.length - 1];
        if (h.length >= C.maxRepeat && h.slice(-C.maxRepeat).every(p => p === last)) {
            w[last] = 0;
        }
        let sum = 0;
        for (const p of TC_PATTERNS) {
            sum += Math.max(0, w[p] || 0);
        }
        let r = Rng.ai() * sum;
        for (const p of TC_PATTERNS) {
            const wp = Math.max(0, w[p] || 0);
            r -= wp;
            if (wp > 0 && r < 0) {
                return p;
            }
        }
        return TC_PATTERNS.find(p => w[p] > 0) || 'volley';
    }

    startFire(e, now) {
        const C = CONFIG.thumpcap;
        const T = e.target;
        const pattern = this.pickPattern(e, T);
        e.hist.push(pattern);
        if (e.hist.length > 4) {
            e.hist.shift();
        }
        e.pattern = pattern;
        const t0 = C.aimTime;
        const gap = pattern === 'creep' ? C.creepGap : C.gap;
        const times = pattern === 'heavy' ? [t0 + 0.2] : [t0, t0 + gap, t0 + 2 * gap];
        e.pose();
        const aim = this.plan(e, T, pattern, now);
        e.aimPts = aim;
        e.action = { name: 'fire', t: 0, dur: times[times.length - 1] + C.salvoRest, pattern, times, aim, n: 3, lock: true };
        e.intent = 'fire';
        e.thought = TC_PATTERN_NAMES[pattern] + ' at ' + (T.name || 'you');
    }

    // One barrel (or, for the heavy single, all three as one big shell) fires. Predictive patterns
    // re-plan at the moment of firing, so each shell leads where the target is going now.
    shoot(e, a, k, now) {
        const C = CONFIG.thumpcap;
        const T = e.target;
        const heavy = a.pattern === 'heavy';
        e.pose();
        let q = a.aim[Math.min(k, a.aim.length - 1)];
        if (T && Enemies.targets.includes(T)) {
            const fresh = this.plan(e, T, a.pattern, now);
            q = fresh[Math.min(k, fresh.length - 1)] || q;
        }
        a.aim = a.aim.slice();
        a.aim[Math.min(k, a.aim.length - 1)] = q;
        e.aimPts = a.aim;
        const from = heavy ? e.bore(new THREE.Vector3()) : e.mouth(k, new THREE.Vector3());
        const B = heavy ? C.heavy : C.blast;
        const vel = this.ballistic(from, q, C.shell);
        const flight = Math.hypot(q.x - from.x, q.z - from.z) / Math.max(0.1, Math.hypot(vel.x, vel.z));
        EnemyShots.fire(heavy ? 'tc-heavy' : 'tc-shell', from, vel, e, { blast: B });
        if (C.landMarker > 0) {
            Hazards.spawn('tc-mark', q, { radius: B.radius, dur: flight + 0.1 });
        }
        e.loaded = heavy ? 0 : Math.max(0, 2 - k);
    }

    // Landing points for a pattern (3, or 1 for the heavy single), with aim error from `Rng.ai`.
    // - volley: all three at where the target will be when they land (leading its movement).
    // - cutoff: one ahead on its path, one either side of where it will be (bracketing it).
    // - heavy: one big shell at where it is now (no lead).
    // - creep: a creeping barrage that walks in along the line from the target toward the mortar,
    //   ending on the target: punishes advancing.
    // A target nobody can see is aimed at from shared memory (`e.mem.predict`).
    plan(e, T, pattern, now) {
        const C = CONFIG.thumpcap;
        const S = C.shell;
        const V = THREE.Vector3;
        const from = e.bore(_tcv3);
        const seen = e.seesPlayer;
        const here = new V();
        if (seen || !e.mem.known(T)) {
            here.copy(T.pos);
        } else {
            e.mem.predict(T, now, here);
        }
        const lead = here.clone();
        const k = this.trk.get(T.id);
        let vx = 0;
        let vz = 0;
        if (seen) {
            let flight = 1.6;
            for (let i = 0; i < 3; i++) {
                this.predict(T, flight * S.lead, lead);
                flight = clampN(Math.hypot(lead.x - from.x, lead.z - from.z) / S.speed, S.tMin, S.tMax);
            }
            if (k) {
                vx = k.v.x;
                vz = k.v.z;
            }
            e.aimNote = (T.name || 'target') + ': ' + (k && k.still > 0.5 ? 'standing still' : 'leading ' + (k ? k.speed.toFixed(1) : '?') + ' m/s');
        } else {
            const tr = e.mem.track(T);
            vx = tr.vel.x;
            vz = tr.vel.z;
            e.aimNote = (T.name || 'target') + ': shared sighting ' + e.mem.age(T, now).toFixed(1) + 's old';
        }
        // Their direction of travel (or across the line of fire when they stand still).
        let dx = vx;
        let dz = vz;
        let sp = Math.hypot(dx, dz);
        if (sp < 1) {
            dx = -(here.z - e.pos.z);
            dz = here.x - e.pos.x;
            sp = Math.hypot(dx, dz) || 1;
            if (Rng.ai() < 0.5) {
                dx = -dx;
                dz = -dz;
            }
        }
        dx /= sp;
        dz /= sp;
        let ux = e.pos.x - here.x;
        let uz = e.pos.z - here.z;
        const ul = Math.hypot(ux, uz) || 1;
        ux /= ul;
        uz /= ul;
        const jit = (p, r) => {
            p.x += (Rng.ai() - 0.5) * 2 * r;
            p.z += (Rng.ai() - 0.5) * 2 * r;
            return p;
        };
        const at = (p, ax, az) => new V(p.x + ax, p.y, p.z + az);
        const sc = S.spread;
        let pts;
        if (pattern === 'heavy') {
            pts = [jit(here.clone(), sc * 0.5)];
        } else if (pattern === 'cutoff') {
            pts = [
                jit(at(lead, dx * C.cutAhead, dz * C.cutAhead), sc * 0.4),
                jit(at(lead, -dz * C.cutSide, dx * C.cutSide), sc * 0.4),
                jit(at(lead, dz * C.cutSide, -dx * C.cutSide), sc * 0.4)
            ];
        } else if (pattern === 'creep') {
            pts = [
                jit(at(lead, ux * C.creepStep * 2, uz * C.creepStep * 2), sc * 0.4),
                jit(at(lead, ux * C.creepStep, uz * C.creepStep), sc * 0.4),
                jit(lead.clone(), sc * 0.4)
            ];
        } else {
            pts = [jit(lead.clone(), sc), jit(lead.clone(), sc), jit(lead.clone(), sc)];
        }
        return pts.map(p => this.landing(p, T));
    }

    // A landing point inside the room, out of walls, on the floor at about the target's level.
    landing(p, T) {
        const nav = Enemies.nav;
        const B = Enemies.room && Enemies.room.bounds;
        if (B) {
            p.x = clampN(p.x, -B.W + 0.6, B.W - 0.6);
            p.z = clampN(p.z, -B.L + 0.6, B.L - 0.6);
        }
        const floor = T.nav && T.nav.floor !== undefined ? T.nav.floor : T.pos.y;
        if (nav && nav.raw[nav.cell(p.x, p.z)] > floor + 1.5) {
            const c = nav.nearest(p.x, p.z, i => nav.raw[i] <= floor + 1.2, 8);
            if (c >= 0) {
                p.x = nav.cx(c);
                p.z = nav.cz(c);
            }
        }
        p.y = Enemies.floorAt(p.x, floor + 0.6, p.z) + 0.1;
        return p;
    }

    // Point blank: straight at the player's chest, fast and flat, blasting them away from it. A
    // player closer than the muzzle is hit from in front of its body instead.
    pointBlank(e, now) {
        const C = CONFIG.thumpcap.panic;
        const T = e.target;
        e.loaded = 0;
        if (!T || !Enemies.targets.includes(T)) {
            return;
        }
        e.pose();
        const from = e.mouth(0, new THREE.Vector3());
        const dT = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z);
        const dM = Math.hypot(from.x - e.pos.x, from.z - e.pos.z);
        if (dT < dM + 0.3) {
            from.set(e.pos.x + Math.sin(e.yaw) * 0.9 * TC.scale, e.pos.y + 1.1 * TC.scale, e.pos.z + Math.cos(e.yaw) * 0.9 * TC.scale);
        }
        this.predict(T, 0.1, _tcv);
        const dir = _tcv.set(_tcv.x, T.pos.y + 1, _tcv.z).sub(from).normalize();
        EnemyShots.fire('tc-point', from, dir.multiplyScalar(C.speed), e, { blast: C, away: true });
    }
}

// ---- the def, and its shells (shared EnemyShots kinds) and optional landing marker (a Hazards kind)

const THUMPCAP_DEF = {
    name: 'Spitecap',
    color: TC_GLOW,
    hp: CONFIG.thumpcap.hp,
    radius: 0.5 * TC.scale,     // a small body (the cannon is hit on its own meshes)
    height: 1.25 * TC.scale,    // to the top of the crest
    cull: 2.2 * TC.scale,       // frustum sphere radius (with the cannon raised or lying beside it)
    navRadius: 1.0,     // clearance its own nav grid keeps (room for the cannon)
    hearing: 1,
    move: {
        accel: 5,
        decel: 10,
        turn: 1.6,      // rad/s: a flanking player can get round it while it is busy
        reach: 2
    },
    brain: {
        senseEvery: 0.2,
        thinkEvery: 0.3,
        sight: 52,
        cone: 1.35,
        near: 7,
        spotGain: 3,
        eye: 1.05 * TC.scale,   // eye height (head carried low and forward)
        spotHold: 5,        // seconds before it rethinks where it is walking to
        lostMove: 3.5,      // seconds with no fix on its target before it moves for a view
        panicTurn: 6        // turn rate multiplier while swinging round to fire point blank
    },
    // Room for its body and its mortar, on the floor, well away from the entrance.
    spawnFits(nav, i, room) {
        if (nav.cz(i) > room.spawn.z - CONFIG.thumpcap.spawnBack) {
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
    mind: def => new ThumpcapMind(def),
    create: (def, x, y, z) => new Thumpcap(def, x, y, z)
};

(() => {
    const C = CONFIG.thumpcap;
    const Z = new THREE.Vector3(0, 0, 1);
    const flat = v => {
        const d = new THREE.Vector3(v.x, 0, v.z);
        return d.lengthSq() > 1e-6 ? d.normalize() : d.set(0, 0, 1);
    };
    // Host: the blast hurts and knocks back every player within its radius (less toward the edge,
    // not through walls). A direct hit counts as the centre. `away`: pushed along the shot instead
    // of out from the impact (point blank).
    const blast = (p, at, who, def) => {
        const B = p.data.blast || def;
        const nav = Enemies.nav;
        const along = flat(p.vel);
        for (const T of Enemies.targets) {
            let k = 0;
            if (T !== who) {
                const dy = Math.max(0, Math.abs(T.pos.y + 0.9 - at.y) - 0.9);
                const d = Math.hypot(T.pos.x - at.x, dy, T.pos.z - at.z);
                if (d >= B.radius || (nav && !nav.sight(at.x, at.y + 0.6, at.z, T.pos.x, T.pos.y + 0.9, T.pos.z))) {
                    continue;
                }
                k = d / B.radius;
            }
            let dir = p.data.away ? along.clone() : new THREE.Vector3(T.pos.x - at.x, 0, T.pos.z - at.z);
            if (dir.lengthSq() < 0.04) {
                dir = along.clone();
            }
            dir.normalize();
            Players.hurt(T, B.damage * (1 - B.falloff * k), {
                from: at, dir, knock: B.knock * (1 - (1 - B.knockEdge) * k), stun: B.stun * (1 - 0.5 * k),
                push: 0, shake: 0.3 + 0.7 * (1 - k), by: p.by
            });
        }
    };
    // Every client, in flight: the pod flies nose first along its path, rolling about its own axis,
    // and leaves a trail of soft spore smoke with glowing embers in it.
    const trail = (rate, size) => (p, dt) => {
        const K = ThumpcapKit;
        const m = p.mesh;
        _tcv.copy(p.vel).normalize();
        if (m) {
            m.quaternion.setFromUnitVectors(Z, _tcv);
            m.quaternion.multiply(_tcq.setFromAxisAngle(Z, p.t * 4));
        }
        p.acc = (p.acc || 0) + rate * dt * Math.min(1, DETAIL.particles);
        while (p.acc >= 1) {
            p.acc -= 1;
            _tcv2.copy(p.pos).addScaledVector(_tcv, -0.2 * size);
            _tcv3.set((Math.random() - 0.5) * 0.35, 0.25 + Math.random() * 0.2, (Math.random() - 0.5) * 0.35);
            K.puff(_tcv2, _tcv3, Math.random() < 0.3 ? K.haze : K.smoke, 0.12 * size, (0.55 + Math.random() * 0.25) * size, 0.75 + Math.random() * 0.3, 0.5, 1.6);
        }
        const fx = Enemies.fx;
        const n = Math.floor(rate * 1.5 * dt + Math.random());
        for (let i = 0; i < n; i++) {
            fx.emit(p.pos.x - _tcv.x * 0.15 * size + (Math.random() - 0.5) * 0.1, p.pos.y - _tcv.y * 0.15 * size + (Math.random() - 0.5) * 0.1,
                p.pos.z - _tcv.z * 0.15 * size + (Math.random() - 0.5) * 0.1,
                -_tcv.x + (Math.random() - 0.5) * 0.8, -_tcv.y + (Math.random() - 0.5) * 0.8 + 0.3, -_tcv.z + (Math.random() - 0.5) * 0.8,
                Math.random() < 0.6 ? K.glowColor : K.spore, 0.35 + Math.random() * 0.35, 0.5, 2);
        }
    };
    // Every client, on impact: a glowing spore mushroom. A flash and a shock ring across the floor
    // at the blast radius, a glowing crack, floor chunks thrown up, a column of spore smoke rolling
    // up into a cap, a skirt of haze rushing out along the floor, embers, a shake and the boom.
    const burst = (R, big) => (p, at) => {
        const K = ThumpcapKit;
        K.build();
        GroundFX.init();
        GroundFX.sync();
        const fx = Enemies.fx;
        const fl = GroundFX.sample(at.x, at.y + 0.6, at.z, 2.2);
        const ground = fl.hit && at.y - fl.point.y < 1.2;
        const pt = ground ? fl.point : at;
        const rnd = (a, b) => a + Math.random() * (b - a);
        if (ground) {
            GroundFX.spawnFlash(pt, R * 0.8, K.glowColor);
            GroundFX.spawnRing(pt, R, K.glowColor, big ? 0.9 : 0.4);
            GroundFX.spawnDecal(pt, fl.color, big ? 3.85 : 2.75, fl.box, TC_GLOW);
            for (let i = 0; i < K.count(big ? 12 : 7); i++) {
                const a = Math.random() * Math.PI * 2;
                const s = rnd(1.5, 4);
                GroundFX.spawnChunk(_tcv.set(pt.x + Math.cos(a) * 0.2, pt.y + 0.08, pt.z + Math.sin(a) * 0.2),
                    _tcv2.set(Math.cos(a) * s, rnd(4, 7.5), Math.sin(a) * s), rnd(0.05, big ? 0.15 : 0.11), fl.color, 0);
            }
            // The skirt of haze along the floor.
            for (let i = 0; i < K.count(big ? 14 : 9); i++) {
                const a = (i / (big ? 14 : 9)) * Math.PI * 2 + Math.random() * 0.4;
                const s = rnd(5, 8) * (big ? 1.2 : 1);
                K.puff(_tcv.set(pt.x, pt.y + 0.15, pt.z), _tcv2.set(Math.cos(a) * s, rnd(0.1, 0.5), Math.sin(a) * s),
                    Math.random() < 0.5 ? K.haze : K.dust, 0.25, rnd(0.7, 1.0) * (big ? 1.3 : 1), rnd(0.8, 1.1), 0.45, 2.8);
            }
        }
        // The stem and cap of the spore mushroom.
        const sz = big ? 1.35 : 1;
        for (let i = 0; i < K.count(big ? 8 : 5); i++) {
            K.puff(_tcv.set(pt.x + rnd(-0.15, 0.15), pt.y + 0.2, pt.z + rnd(-0.15, 0.15)), _tcv2.set(rnd(-0.3, 0.3), rnd(3.5, 6) * sz, rnd(-0.3, 0.3)),
                K.haze, 0.3 * sz, rnd(0.7, 0.95) * sz, rnd(1.2, 1.6), 0.55, 2.4);
        }
        for (let i = 0; i < K.count(big ? 11 : 7); i++) {
            const a = Math.random() * Math.PI * 2;
            const s = rnd(1.2, 2.2) * sz;
            K.puff(_tcv.set(pt.x, pt.y + 1.4 * sz, pt.z), _tcv2.set(Math.cos(a) * s, rnd(1.5, 2.6) * sz, Math.sin(a) * s),
                Math.random() < 0.6 ? K.haze : K.smoke, 0.35 * sz, rnd(1.0, 1.35) * sz, rnd(1.3, 1.8), 0.5, 2);
        }
        fx.burst(pt, big ? 60 : 36, K.glowColor, big ? 8 : 6.5, 0.7, { up: 1.4, grav: 6 });
        fx.burst(_tcv.set(pt.x, pt.y + 0.8, pt.z), big ? 34 : 20, K.spore, big ? 3 : 2.2, 1.8, { up: 0.9, grav: -0.3, drag: 1.4 });
        Enemies.shake(big ? 0.75 : 0.45, pt);
        Sfx.at(big ? 'boomHeavy' : 'boom', pt);
    };

    EnemyShots.register('tc-shell', {
        radius: 0.28, spin: 0, life: 7, gravity: C.shell.gravity,
        mesh: () => ThumpcapKit.shellMesh(1.5),
        trail: trail(24, 1.45),
        burst: burst(C.blast.radius, false),
        hit(p, at, who) {
            blast(p, at, who, C.blast);
        }
    });
    EnemyShots.register('tc-heavy', {
        radius: 0.47, spin: 0, life: 7, gravity: C.shell.gravity,
        mesh: () => ThumpcapKit.shellMesh(2.4),
        trail: trail(34, 2.25),
        burst: burst(C.heavy.radius, true),
        hit(p, at, who) {
            blast(p, at, who, C.heavy);
        }
    });
    EnemyShots.register('tc-point', {
        radius: 0.36, spin: 0, life: 2, gravity: 0.15,
        mesh: () => ThumpcapKit.shellMesh(1.55),
        trail: trail(30, 1.55),
        burst: burst(C.panic.radius, true),
        hit(p, at, who) {
            blast(p, at, who, Object.assign({}, C.panic));
        }
    });
    // Where a shell will land: a faint ring at the blast radius that tightens and fills in only the
    // last `landMarker` seconds before impact (no gameplay effect). Off when that is 0.
    Hazards.register('tc-mark', {
        radius: C.blast.radius, dur: 2, height: 2,
        look: {
            type: 'mesh',
            mesh: () => ThumpcapKit.markMesh(),
            draw(obj, z) {
                const lead = CONFIG.thumpcap.landMarker;
                const left = z.dur - z.t;
                obj.visible = lead > 0 && left < lead;
                const f = lead > 0 ? clamp01(1 - left / lead) : 0;
                obj.children[0].scale.setScalar(z.radius * (1.3 - 0.3 * f));
                obj.children[1].scale.setScalar(Math.max(0.01, z.radius * f));
            }
        }
    });
})();

Enemies.register('thumpcap', THUMPCAP_DEF);
