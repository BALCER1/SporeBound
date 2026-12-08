// Thumpcap: a rare fungal mortar gunner. A small, wiry fungal creature (about 1.5 m with its cap)
// waddling on stubby three-toed legs: a slim warty puffball body, an egg-shaped head of the same
// flesh with a sour slit of a mouth, a broad brown mushroom cap worn tipped forward (spores puff from
// the gills under it), and a watch tinkerer's magnifying goggles: deep brass lens cups with real
// see-through glass on a leather strap, a jeweller's loupe screwed into the right one (its eye looks
// huge through it) and a small magnifier swung down in front of the left on a hinged arm. A little
// armour of hard hoof fungus: a plate over the chest and a domed pauldron on the right shoulder.
// Its mortar is bigger than it is (about 2.4 m) and rides on its right shoulder, held with both
// hands: three hollow mushroom-stalk barrels bound together in a triangle like a gatling (the
// bundle turns one barrel up after each shot, driving a brass ring gear and a pinion with a crank),
// glowing spore lines down the grooves between the barrels, a flared chanterelle muzzle shroud, a
// bolete cap for a breech on a brass hinge, mossy lashings with tiny mushrooms, a long telescopic
// sight on a ring mount and a bearing collar, a clamp rack of two spare pods, a stalk foregrip and a
// root handle. Its "fungal artillery" are glowing spore pods carried in a pouch on its belt.
// - It hangs back and shells players with arcing spore bombs. To fire it plants its feet, crouches
//   and tilts its whole body back so the mortar points up off its shoulder. Every salvo empties all
//   three barrels, in one of four patterns (`ThumpcapMind.pickPattern`, `Rng.ai`, never the same
//   pattern more than `maxRepeat` times in a row). Then it reloads from the top: it stands the
//   mortar on its breech, hops up and clings to the barrels, stuffs a pod from its pouch down each
//   muzzle (the bundle turns a click after each), hops down and heaves the mortar back up.
//   Loading is its main telegraph and the window to punish it.
// - It walks with the mortar shouldered, keeps its distance, backs off from advancing players and
//   braces (the old "plant") to fire. Spots: high ground (it climbs stairs onto ledges and balconies
//   on the Hoardmane's wide nav grid), the back of the room, and behind allies.
// - A player inside panic range makes it swing round, hunch forward to level the barrels from its
//   shoulder and fire point blank, which knocks it back on its heels.
// - No weak point: 250 HP. Hits on the chest plate or pauldron deal `TC.armour` (60%) and never
//   break them; everything else counts the same (and puffs spores).
// - It moves like a jelly: springs for squash, wobble, tip, recoil, the gun bouncing on its shoulder
//   and the barrel bundle turning (`spr`, all cosmetic, `Math.random` timing). Steps, shots, hits,
//   the heave and the stomp kick them.
// Its brain extends `HoardmaneMind` (motion tracking, prediction, the wide nav grid, ballistic arcs).
// It shares sightings with nearby fighting enemies of every type in both directions (`shareVision`),
// so it can shell a player an ally has spotted, at the position their shared memory predicts.
// Shells are `EnemyShots` kinds (`tc-shell`, `tc-heavy`, `tc-point`): finned spore pods with a smoke
// trail that burst in a glowing spore mushroom cloud (`GroundFX` flash, ring, crack and chunks). Every
// hit on a player goes through `Players.hurt` with knockback. Each launch and impact plays a
// synthesized sound (`Sfx.at`). Numbers are in `CONFIG.thumpcap`; senses in `THUMPCAP_DEF.brain`.
// Loads after hoardmane.js and reuses `HoardmaneMind`, `Hoardmane.prototype.walkTo`,
// `HoardmaneKit.shade` / `mottle`, `hmEase`, `hmLerp`, `hmBump`, `CaplingKit.paint` / `merge` /
// `flat` / `prng`, `mergeGeos` and `chip`.

const TC_PATTERNS = ['volley', 'cutoff', 'heavy', 'creep'];
const TC_PATTERN_NAMES = { volley: 'predictive volley', cutoff: 'cut-off', heavy: 'heavy single', creep: 'creeping barrage' };
const TC_GLOW = 0xd6ff5c;
const TC_EYE = 0xffb347;
// A pod leaves the hand this far through each loading step (0..1).
const TC_DROP = 0.72;
const _tcm = new THREE.Matrix4();
const _tcm2 = new THREE.Matrix4();
const _tce = new THREE.Euler();
const _tcs = new THREE.Vector3();
const _tcq3 = new THREE.Quaternion();
const TC = {
    // The whole model's scale (the mortar too). `THUMPCAP_DEF` height and eye follow it.
    scale: 1.15,
    // Six stubby tentacles round the bottom of the belly (from the hips joint): how many, the
    // ring they grow from, four segments each (length, radius at the root and at the tip), and
    // how far the body travels per gait cycle. Short arms from the shoulders.
    legs: 6, legRing: 0.12, seg: 0.13, tentR: [0.062, 0.022], stride: 0.55,
    shX: 0.29, shY: 0.5, shZ: 0.04, upper: 0.37, fore: 0.35,
    // The head: neck height on the body, its radius, the eyes (head space).
    neckY: 0.6, headR: 0.17, eyeY: 0.17, eyeZ: 0.15,
    // The goggles (head space): lens centres' x, lens radius, the glass's z, the loupe on the right
    // eye (length, radius) and the small swing-in magnifier on the left.
    lensX: 0.088, lensR: 0.068, lensZ: 0.215, loupe: 0.095, loupeR: 0.05, flipR: 0.04,
    // The small cap on top of the head (head space, and its radius), worn tipped forward, and where
    // spores puff out from under its brim (cap space).
    hatAt: [0, 0.31, -0.01], capR: 0.27, capTip: 0.2, spores: [0, -0.02, 0.2],
    // A little armour: the domed pauldron on the right shoulder (body space) and what hits on the
    // chest plate or pauldron deal (x damage).
    paul: [-0.26, 0.5, -0.02], armour: 0.6,
    // The mortar (gun space: barrels along +z, origin where it sits on the shoulder): barrel radius,
    // their distance from the axis (touching in a triangle), breech and muzzle ends, scale. Every
    // point read from it goes through localToWorld, so `size` is free to tune.
    br: 0.1, ring: 0.1155, back: -0.62, muzzle: 1.5, size: 1.15,
    // Where it sits on the right shoulder (body space), and the grips (gun space): foregrip and rear
    // handle.
    shoulder: [-0.4, 0.92, -0.06],
    fg: [0.2, -0.33, 0.39], rg: [0, -0.3, -0.34],
    // The pinion that meshes with the drum's ring gear (gun space) and how fast it spins with it.
    pinion: [-0.26, 0.24, -0.21], pinionRatio: 3.6,
    // Loading from the top: the mortar stood on its breech in front of it (gun origin, root space;
    // barrels straight up, muzzles about 2.6 m up), and the hips while it clings to the barrels
    // (root space), hauling itself up `pull` m each time it reaches over a muzzle.
    stand: [0.04, 0.86, 0.45], climb: [0, 1.58, -0.04], pull: 0.12,
    // The backpack of spare pods (torso space): its centre, and where the right hand reaches to
    // pull a pod out (over the right shoulder, the top of the pack).
    pack: [0, 0.4, -0.33], pods: [-0.1, 0.68, -0.3],
    // The breech port (gun space): where a pod is shoved in by hand when it has to reload in a
    // hurry (point blank with empty barrels), under the bolete cap.
    port: [0, 0.115, -0.62],
    // Fallen on death: where the gun ends up (root space) and its angles.
    rest: [-1.1, 0.24, 0.55], restRot: [0.04, 0.25, 0.62],
    // Springs (stiffness, damping): squash, side wobble, fore-aft tip, recoil slide, the gun's bounce
    // on the shoulder, and the barrel bundle turning.
    springs: { jig: [150, 9], wob: [80, 6], tip: [70, 7], rec: [120, 14], gun: [110, 8], drum: [170, 15] }
};
// Each tentacle's angle round the belly (0 = straight ahead), and the standing curl: each
// segment's angle out from straight down (rad), root to tip, so the tips splay out on the floor.
TC.legAt = Array.from({ length: TC.legs }, (_, i) => (i + 0.5) * Math.PI * 2 / TC.legs);
TC.curl = [0.9, 0.55, 0.35, 1.1];
TC.hip = TC.seg * TC.curl.reduce((h, a) => h + Math.cos(a), 0);
// Barrel centres round the axis: 0 on top, 1 lower left, 2 lower right (seen from behind).
TC.barrel = [0, 1, 2].map(i => {
    const t = Math.PI / 2 + i * Math.PI * 2 / 3;
    return [Math.cos(t) * TC.ring, Math.sin(t) * TC.ring];
});
// Elbows bend out: the left one up as well, so the arm reaching across to the foregrip passes over
// the face, not in front of it; the right one down.
const TC_POLE = [new THREE.Vector3(0.8, 0.45, -0.1).normalize(), new THREE.Vector3(-0.85, -0.5, -0.2).normalize()];
const TC_COLOR = {
    sac: 0x7b6690, sacTop: 0x9a88ad, sacDark: 0x4b3b5c, scale: 0x5f4d73, wart: 0xe6d8ee, pore: 0x1f1711, poreLip: 0x6b5a46,
    leg: 0x6a5780, legUnder: 0xcdb8d8, sucker: 0xf0e2f2, socket: 0x1a130e, brow: 0xcdbb96, mouth: 0x22180f, pupil: 0x2a1508,
    belt: 0x4a3526, beltDark: 0x2f2118, pouch: 0x6b4a30, pouchDark: 0x45301f,
    stalk: 0xdfd2b5, stalkDark: 0xb6a385, streak: 0x9c8a6c, gill: 0x8f7a5c, gillDark: 0x564634, lip: 0xf0e6cf,
    volva: 0xcbb998, volvaDark: 0x957f60, moss: 0x5d6b3a, mossDark: 0x3c4724,
    bolete: 0x74401f, boleteRim: 0xa8693c, poreFace: 0xbfae4c, poreDot: 0x786a1e,
    shelf: 0xc4662a, shelfRim: 0xf0bc84, myco: 0xeee7d3, sprout: 0xc98a45, root: 0x5a4330, rootDark: 0x3b2b1e,
    husk: 0x4d3b29, fin: 0xdac9a6, deep: 0x0d0906,
    // The cap on its head, its brass goggles with a glint and a leather strap, the hoof-fungus armour.
    cap: 0x5b1f38, capRim: 0x8f3c5e, capSpot: 0xf2dde6, brass: 0xb38a3c, brassDark: 0x6e5222, glint: 0xf3f0e4,
    strap: 0x4a3526,
    // The mortar's fittings: chanterelle muzzle shroud, lacquered scope tube and its lens tint.
    chant: 0xd08a2e, chantDark: 0x9a5a1c, chantGill: 0xeec27c, scope: 0x3a2c22, lensTint: 0x6fb9b0,
    hoof: 0x4f6466, hoofDark: 0x334346, hoofRim: 0x9fb6b3,
    // The pods: a fat cream body, a big red nose and red fins, a glowing band.
    pod: 0xf1e2bf, podDark: 0xc9b48a, nose: 0xd8322a, noseDark: 0x9c1f1a, noseHi: 0xff8a70
};
const _tcv = new THREE.Vector3();
const _tcv2 = new THREE.Vector3();
const _tcv3 = new THREE.Vector3();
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
            matte: new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x060606, vertexColors: true }),
            // The barrels and the bolete cap: a soft, damp sheen.
            shell: new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x3c3a34, shininess: 22, flatShading: true, vertexColors: true }),
            glow: new THREE.MeshBasicMaterial({ color: TC_GLOW }),
            // Eyes are painted (amber with a dark slit pupil); the colour fades them on death.
            eye: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }),
            // The goggle glass: see-through with a bright highlight. Transparent, so MeshBatch draws
            // it on its own (one extra draw call per Thumpcap).
            lens: new THREE.MeshPhongMaterial({ color: 0xcfe9e4, specular: 0xffffff, shininess: 90, transparent: true, opacity: 0.3, depthWrite: false }),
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
        this.spore = new THREE.Color(0xc8f05a);
        this.haze = new THREE.Color(0xc9d3a4);
        this.smoke = new THREE.Color(0x9fa58a);
        this.flesh = new THREE.Color(0x9a86ad);
        this.fibre = new THREE.Color(0xdfd2b5);
        this.dust = new THREE.Color(0x6e6258);
        this.chip = new THREE.Color(0x8a7a64);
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
        const shade = (g, fn) => HoardmaneKit.shade(g, fn);
        const mottle = (g, a, b, f, s) => HoardmaneKit.mottle(g, a, b, f, s);
        const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
        const cyl = (rt, rb, h, seg, open = false, hs = 1) => new THREE.CylinderGeometry(rt, rb, h, n(seg, 4), hs, open);
        const hash = f => {
            const x = Math.sin(f * 12.9898 + 7.3) * 43758.5453;
            return x - Math.floor(x);
        };
        const rnd = CaplingKit.prng(91);
        const rs = hi ? 5 : lo ? 3 : 4;
        // A cord or root from point to point.
        const stick = (a, b, r, seg = rs) => {
            const d = new V().subVectors(b, a);
            const g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, true).translate(0, d.length() / 2, 0);
            return g.applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.normalize()), new V(1, 1, 1)));
        };
        const line = (pts, r, seg) => mergeGeos(pts.slice(1).map((p, i) => stick(pts[i], p, r, seg)));
        // Stacked prisms: [radius, y] from the joint down.
        const segs = (list, seg) => {
            const out = [];
            for (let i = 0; i < list.length - 1; i++) {
                const [r0, y0] = list[i];
                const [r1, y1] = list[i + 1];
                out.push(new THREE.CylinderGeometry(r0, r1, y0 - y1, seg, 1, false).rotateY(Math.PI / seg).translate(0, (y0 + y1) / 2, 0));
            }
            return mergeGeos(out);
        };
        // Something growing out of a surface: built pointing up, turned to `nrm`, moved to `p`.
        const place = (g, p, nrm) => g.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), nrm), new V(1, 1, 1)));
        // A pod (pod space, +z is its nose), cartoonishly fat, too big for the bore it is stuffed
        // down: a cream body darker at the back, a big glossy red nose with a highlight, three red
        // fins and a stub of stalk (`body`, matte, painted), and a glowing band round its middle
        // (`glow`). `m` places it. `top`: only what shows above the backpack (nose, body, band).
        const podR = 0.13;
        const noseC = col(C.nose);
        const noseD = col(C.noseDark);
        const noseH = col(C.noseHi);
        const noseShade = (x, y, z, nx, ny, nz, c) => c.copy(noseC).lerp(noseD, clamp01(-ny * 0.7)).lerp(noseH, ny > 0.5 && nx > 0.15 ? 0.75 : 0);
        const pod = (m, top) => {
            const ps = n(top ? 7 : 9, 5);
            const body = merge([
                shade(flat(mergeGeos([
                    cyl(podR, podR * 0.96, 0.2, top ? 7 : 9, true).rotateX(H),
                    top ? null : new THREE.SphereGeometry(podR * 0.96, ps, 2, 0, TAU, H, H).rotateX(H).scale(1, 1, 0.75).translate(0, 0, -0.1)
                ].filter(Boolean))), (x, y, z, nx, ny, nz, c, f) => c.set(z < -0.06 ? C.podDark : C.pod).multiplyScalar(0.94 + 0.08 * hash(f))),
                shade(flat(new THREE.SphereGeometry(podR * 1.02, ps, n(top ? 3 : 4, 3), 0, TAU, 0, H).rotateX(H).scale(1, 1, 1.25).translate(0, 0, 0.1)), noseShade),
                top ? null : paint(mergeGeos([0, 1, 2].map(k => box(0.02, 0.09, 0.15).translate(0, podR + 0.03, -0.13).rotateZ(k * TAU / 3 + 0.5))), C.nose),
                top ? null : paint(cyl(0.04, 0.025, 0.08, 5, true).rotateX(H).translate(0, 0, -0.2), C.husk)
            ]);
            const glow = new THREE.TorusGeometry(podR + 0.004, 0.02, 3, n(top ? 8 : 10, 6));
            return { body: m ? body.applyMatrix4(m) : body, glow: m ? glow.applyMatrix4(m) : glow };
        };
        const podAt = (x, y, z, rx, ry, rz, s) => new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V(s, s, s));

        // ---- the torso (body space, origin at the hips): a stout, round puffball belly, a little
        // flatter front to back, warty and scaly on the back and sides
        const prof = [[0.001, -0.04], [0.15, -0.03], [0.22, 0.05], [0.26, 0.17], [0.275, 0.29], [0.27, 0.41], [0.25, 0.51],
            [0.2, 0.58], [0.12, 0.63], [0.001, 0.655]];
        const DZ = 0.92;
        const rAt = y => {
            for (let i = 1; i < prof.length; i++) {
                if (y <= prof[i][1]) {
                    const [r0, y0] = prof[i - 1];
                    const [r1, y1] = prof[i];
                    return r0 + (r1 - r0) * clamp01((y - y0) / (y1 - y0));
                }
            }
            return 0;
        };
        const sacC = col(C.sac);
        const topC = col(C.sacTop);
        const darkC = col(C.sacDark);
        const scaleC = col(C.scale);
        const sacG = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), n(16, 8)).scale(1, 1, DZ);
        const sacSkin = shade(flat(sacG), (x, y, z, nx, ny, nz, c, f) => {
            c.copy(sacC).lerp(topC, clamp01((y - 0.3) * 1.8)).lerp(darkC, clamp01((0.2 - y) * 2.5));
            if (y > 0.35 && hash(f * 1.31 + 3) > 0.7) {
                c.lerp(scaleC, 0.55);
            }
            c.multiplyScalar(0.93 + 0.1 * hash(f));
        });
        // Pale warts on the back and sides (the front is under the plate).
        const warts = [];
        const wn = hi ? 34 : lo ? 10 : 20;
        for (let i = 0; i < wn; i++) {
            const y = 0.08 + rnd() * 0.5;
            const t = rnd() * TAU;
            const s = 0.016 + rnd() * 0.018;
            if (Math.abs(wrapAngle(t)) < 1.0) {
                continue;
            }
            const r = rAt(y);
            const dr = (rAt(y + 0.02) - rAt(y - 0.02)) / 0.04;
            const nrm = new V(Math.sin(t), -dr, Math.cos(t) / DZ).normalize();
            const p = new V(Math.sin(t) * r, y, Math.cos(t) * r * DZ).addScaledVector(nrm, s * 0.5);
            warts.push(place(new THREE.ConeGeometry(s, s * 1.6, 4, 1, true), p, nrm));
        }
        // A bracket fungus growing on its left side.
        const shelfC = col(C.shelf);
        const shelfR = col(C.shelfRim);
        const sideShelf = shade(flat(mergeGeos([
            new THREE.SphereGeometry(1, n(9, 6), 3, 0, TAU, 0, H).scale(0.08, 0.035, 0.12).translate(0.26, 0.3, -0.06),
            new THREE.SphereGeometry(1, n(8, 5), 3, 0, TAU, 0, H).scale(0.06, 0.028, 0.085).translate(0.25, 0.2, 0.04)
        ])), (x, y, z, nx, ny, nz, c, f) => c.copy(shelfC).lerp(shelfR, ny < 0.5 ? 0.7 : 0).multiplyScalar(0.92 + 0.1 * hash(f)));
        // A mossy cord belt, and a woven backpack of spare pods (noses up, poking out of the top)
        // on two leather straps over the shoulders.
        const beltY = 0.16;
        const belt = mottle(new THREE.TorusGeometry(rAt(beltY) + 0.01, 0.026, 3, n(18, 9)).rotateX(H).scale(1, 1, DZ).translate(0, beltY, 0),
            C.belt, C.beltDark, 21, 1);
        const PK = TC.pack;
        const pack = merge([
            mottle(chip(box(0.42, 0.3, 0.18), 0.02, 8).rotateX(-0.12).translate(PK[0], PK[1], PK[2]), C.pouch, C.pouchDark, 30, 2),
            paint(chip(box(0.44, 0.045, 0.2), 0.01, 9).rotateX(-0.12).translate(PK[0], PK[1] + 0.14, PK[2] - 0.015), C.beltDark),
            paint(mergeGeos([1, -1].map(sg => new THREE.TorusGeometry(0.2, 0.016, 3, n(10, 6), Math.PI * 0.85).rotateY(H)
                .scale(1, 1.1, 1).translate(sg * 0.12, 0.42, -0.1))), C.strap)
        ]);
        const packPods = [[-0.14, 0.03], [0, 0.03], [0.14, 0.03], [-0.07, -0.05], [0.07, -0.05]]
            .map(([x, z], k) => pod(podAt(PK[0] + x, PK[1] + 0.17 + (z < 0 ? 0.03 : 0), PK[2] + z, -H - 0.15, 0, (k - 2) * 0.06, 0.55), true));
        const sac = merge([sacSkin, paint(mergeGeos(warts), C.wart), sideShelf, belt, pack, ...packPods.map(q => q.body)]);
        // The glowing bands of the pods in the pack.
        const rack = mergeGeos(packPods.map(q => q.glow));

        // ---- armour (a little): plates of hardened hoof fungus, grey-brown with growth bands and a
        // pale rim. A curved plate over the upper chest and a domed pauldron on the right shoulder,
        // under the mortar. Hits on them deal `TC.armour` of the damage.
        const hoofC = col(C.hoof);
        const hoofD = col(C.hoofDark);
        const hoofR = col(C.hoofRim);
        const banded = (g, cy, k) => shade(flat(g), (x, y, z, nx, ny, nz, c, f) => {
            const band = Math.sin((y - cy) * k);
            c.copy(hoofC).lerp(hoofD, band > 0.5 ? 0.35 : 0).lerp(hoofR, clamp01(ny) * 0.25).multiplyScalar(0.93 + 0.1 * hash(f));
        });
        const PR = 0.3;
        const plateShell = new THREE.SphereGeometry(PR, n(9, 6), n(4, 3), H - 0.62, 1.24, 0.78, 0.86).scale(1, 1, DZ).translate(0, 0.27, 0);
        const plate = merge([
            banded(plateShell, 0.27, 22),
            paint(mergeGeos([-1, 1].map(s => new THREE.SphereGeometry(0.018, 5, 3).translate(s * 0.15, 0.42, Math.sqrt(PR * PR - 0.0457) * DZ + 0.006))), C.hoofRim)
        ]);
        const pauldron = merge([
            banded(new THREE.SphereGeometry(0.17, n(10, 6), n(5, 3), 0, TAU, 0, H * 1.1).scale(1.2, 0.62, 1.15).translate(TC.paul[0], TC.paul[1], TC.paul[2]), TC.paul[1], 60),
            banded(new THREE.SphereGeometry(0.145, n(9, 6), n(4, 3), 0, TAU, H * 0.5, H * 0.6).scale(1.25, 0.8, 1.15).translate(TC.paul[0] - 0.03, TC.paul[1] - 0.07, TC.paul[2]), TC.paul[1], 60),
            paint(new THREE.TorusGeometry(0.2, 0.014, 3, n(12, 7)).rotateX(H).scale(1, 1, 0.95).translate(TC.paul[0], TC.paul[1] - 0.005, TC.paul[2]), C.hoofRim),
            // Tiny mushrooms sprouting from the pauldron's edge.
            ...(lo ? [] : [[0.135, 0.0], [-0.1, 0.145]].flatMap(([ox, oz]) => [
                paint(cyl(0.008, 0.011, 0.06, 4).translate(TC.paul[0] + ox, TC.paul[1] + 0.03, TC.paul[2] + oz), C.myco),
                paint(new THREE.SphereGeometry(0.028, 6, 3, 0, TAU, 0, H).scale(1, 0.6, 1).translate(TC.paul[0] + ox, TC.paul[1] + 0.06, TC.paul[2] + oz), C.sprout)
            ]))
        ]);

        // ---- the head (head space, origin at the neck): an egg-shaped knob of the same warty fungal
        // flesh as the body, a small sour slit of a mouth, and a watch tinkerer's magnifying goggles
        const hr = TC.headR;
        const headC = col(C.sacTop);
        const headBall = shade(flat(new THREE.SphereGeometry(hr, n(12, 7), n(9, 5)).scale(1, 1.1, 0.95).translate(0, hr * 0.95, 0)),
            (x, y, z, nx, ny, nz, c, f) => {
                c.copy(headC).lerp(sacC, clamp01(0.4 - ny * 0.6)).lerp(darkC, ny < -0.5 ? 0.35 : 0);
                if (nz < 0.2 && hash(f * 1.31 + 7) > 0.72) {
                    c.lerp(scaleC, 0.5);
                }
                c.multiplyScalar(0.93 + 0.1 * hash(f));
            });
        const ey = TC.eyeY;
        const ez = TC.eyeZ;
        const hwarts = [];
        for (let i = 0; i < (lo ? 4 : 9); i++) {
            const t = Math.PI * (0.55 + rnd() * 0.9) * (rnd() < 0.5 ? 1 : -1);
            const y = hr * (0.5 + rnd() * 0.8);
            const nrm = new V(Math.sin(t), (y - hr * 0.95) / hr, Math.cos(t)).normalize();
            const p = new V(0, hr * 0.95, 0).addScaledVector(nrm, hr * 0.98);
            hwarts.push(place(new THREE.ConeGeometry(0.014, 0.022, 4, 1, true), p, nrm));
        }
        const face = merge([
            paint(mergeGeos([1, -1].map(s => new THREE.CircleGeometry(TC.lensR, n(12, 7)).translate(s * TC.lensX, ey, ez - 0.004))), C.socket),
            paint(chip(box(0.07, 0.012, 0.02), 0.003, 9).rotateZ(0.12).translate(0.005, ey - 0.095, ez - 0.012), C.mouth),
            paint(mergeGeos(hwarts), C.wart)
        ]);
        const head = merge([headBall, face]);
        // A watch tinkerer's magnifying goggles (head space). Brass parts are `specs` (`shell`, with
        // a sheen): two deep lens cups with knurled rims and a bridge, a jeweller's loupe screwed
        // into the right cup, two small magnifiers on hinged arms swung down in front of the left
        // (stacked), and one swung out beside the right cup.
        // The leather strap round the head is matte (part of `strap`). The glass is `lens`
        // (see-through, drawn on its own, `ThumpcapKit.mat.lens`).
        const lx = TC.lensX;
        const lr = TC.lensR;
        const cupZ0 = ez - 0.07;
        const lensZ = TC.lensZ;
        const loupeZ = lensZ + TC.loupe;
        const flipP = new V(lx + 0.012, ey - 0.012, lensZ + 0.05);
        const flip2P = new V(lx + 0.03, ey - 0.03, lensZ + 0.1);
        const flip2R = TC.flipR * 0.65;
        // Swung out beside the right cup, tipped up a little.
        const browR = TC.flipR * 0.8;
        const browP = new V(-lx - lr - browR - 0.012, ey + 0.045, lensZ - 0.03);
        const browTilt = 0.35;
        const ring = (r, tube, x, y, z, seg) => new THREE.TorusGeometry(r, tube, 3, n(seg, 7)).translate(x, y, z);
        const brass = [];
        for (const s of [1, -1]) {
            brass.push(cyl(lr + 0.006, lr + 0.012, lensZ - cupZ0, 12, true).rotateX(H).translate(s * lx, ey, (lensZ + cupZ0) / 2));
            brass.push(ring(lr + 0.004, 0.011, s * lx, ey, lensZ, 13));
        }
        brass.push(new THREE.TorusGeometry(0.028, 0.008, 3, 6, Math.PI).translate(0, ey + 0.012, lensZ - 0.012));
        // The loupe: a tapered barrel with two knurled bands, its own lens at the end.
        brass.push(cyl(TC.loupeR, lr * 0.8, TC.loupe, 12, true).rotateX(H).translate(-lx, ey, lensZ + TC.loupe / 2));
        brass.push(ring(TC.loupeR + 0.004, 0.008, -lx, ey, loupeZ, 12));
        brass.push(ring(lr * 0.8 + 0.004, 0.007, -lx, ey, lensZ + TC.loupe * 0.35, 12));
        // The swing-in magnifier: a hinge on the strap at the left temple, a bent arm, a small rim.
        const hingeP = new V(hr * 0.98, ey + 0.01, 0.02);
        brass.push(new THREE.SphereGeometry(0.016, 6, 4).translate(hingeP.x, hingeP.y, hingeP.z));
        brass.push(line([hingeP, new V(hr * 0.9, ey + 0.02, 0.12), new V(lx + TC.flipR + 0.01, flipP.y + 0.01, flipP.z)], 0.006, 4));
        brass.push(ring(TC.flipR, 0.007, flipP.x, flipP.y, flipP.z, 12));
        // A second, smaller one further out on the same hinge.
        brass.push(line([hingeP, new V(hr * 0.95, ey - 0.01, 0.13), new V(flip2P.x + flip2R + 0.008, flip2P.y, flip2P.z)], 0.005, 4));
        brass.push(ring(flip2R, 0.006, flip2P.x, flip2P.y, flip2P.z, 10));
        // The one beside the right cup, on a short arm from the strap at the right temple.
        const hinge2 = new V(-hr * 0.98, ey + 0.03, 0.02);
        brass.push(new THREE.SphereGeometry(0.015, 6, 4).translate(hinge2.x, hinge2.y, hinge2.z));
        brass.push(line([hinge2, new V(-hr * 1.12, browP.y + 0.01, 0.08), new V(browP.x - browR - 0.006, browP.y, browP.z - 0.01)], 0.006, 4));
        brass.push(new THREE.TorusGeometry(browR, 0.007, 3, n(12, 7)).rotateX(-browTilt).translate(browP.x, browP.y, browP.z));
        const glintR = (r, x, y, z) => new THREE.RingGeometry(r * 0.55, r * 0.78, 6, 1, 1.9, 0.9).translate(x, y, z + 0.003);
        const specs = merge([
            paint(mergeGeos(brass), C.brass),
            paint(mergeGeos([1, -1].map(s => mergeGeos(Array.from({ length: lo ? 0 : hi ? 7 : 5 }, (_, k) => {
                const a = (k / (hi ? 7 : 5)) * TAU;
                return box(0.01, 0.006, 0.014).translate(0, lr + 0.016, 0).rotateZ(a).translate(s * lx, ey, lensZ - 0.012);
            })))), C.brassDark),
            paint(mergeGeos([glintR(lr, lx, ey, lensZ), glintR(TC.loupeR, -lx, ey, loupeZ), glintR(TC.flipR, flipP.x, flipP.y, flipP.z),
                glintR(flip2R, flip2P.x, flip2P.y, flip2P.z)]), C.glint)
        ]);
        // The strap runs from one cup round the back of the head to the other (an arc of a torus).
        const strap = paint(mergeGeos([
            new THREE.TorusGeometry(hr * 1.0, 0.017, 3, n(18, 10), 4.89).rotateX(H).rotateY(-2.27).scale(1, 1.6, 0.97).translate(0, ey + 0.005, 0),
            box(0.03, 0.05, 0.03).translate(-hr * 0.97, ey, 0.01)
        ]), C.strap);
        // The glass: slightly domed discs in each cup, the loupe and the magnifier.
        const dome = (r, x, y, z, tilt = 0) => new THREE.SphereGeometry(r * 2.2, n(12, 7), 2, 0, TAU, 0, Math.asin(1 / 2.2))
            .rotateX(H).translate(0, 0, -r * 2.2 * Math.cos(Math.asin(1 / 2.2))).rotateX(-tilt).translate(x, y, z);
        const lens = mergeGeos([dome(lr, lx, ey, lensZ), dome(lr, -lx, ey, lensZ), dome(TC.loupeR, -lx, ey, loupeZ), dome(TC.flipR, flipP.x, flipP.y, flipP.z),
            dome(flip2R, flip2P.x, flip2P.y, flip2P.z), dome(browR, browP.x, browP.y, browP.z, browTilt)]);
        // Eyes (the eye joint's space): amber beads with a dark slit pupil behind the glass; the
        // right one looks huge through the loupe.
        const eyeC = col(TC_EYE);
        const pupilC = col(C.pupil);
        const eyes = shade(mergeGeos([[1, 0.042], [-1, 0.06]].map(([s, r]) => new THREE.SphereGeometry(r, n(10, 6), n(8, 4)).scale(1, 1.1, 0.75).translate(s * lx, 0, 0))),
            (x, y, z, nx, ny, nz, c) => {
                c.copy(eyeC);
                const w = x < 0 ? 0.015 : 0.011;
                if (!lo && nz > 0.5 && Math.abs(Math.abs(x) - lx) < w) {
                    c.copy(pupilC);
                }
            });
        // The cap (hat space, origin on top of the head): a small, low brown dome with pale
        // speckles and a wavy rim, gills underneath, worn tipped forward over the glasses.
        const capG = new THREE.SphereGeometry(TC.capR, n(14, 8), n(5, 3), 0, TAU, 0, H * 0.92).scale(1, 0.5, 1);
        {
            const p = capG.attributes.position;
            for (let i = 0; i < p.count; i++) {
                const a = Math.atan2(p.getX(i), p.getZ(i));
                if (p.getY(i) < 0.02) {
                    p.setY(i, p.getY(i) + 0.012 * Math.sin(a * 6));
                }
            }
        }
        const hatCapC = col(C.cap);
        const hatRimC = col(C.capRim);
        const hat = merge([
            shade(flat(capG), (x, y, z, nx, ny, nz, c, f) => {
                c.copy(hatCapC).lerp(hatRimC, clamp01((0.04 - y) * 20));
                if (y > 0.03 && hash(f * 1.9 + 5) > (hi ? 0.86 : 0.8)) {
                    c.set(C.capSpot);
                }
                c.multiplyScalar(0.93 + 0.1 * hash(f));
            }),
            shade(flat(new THREE.RingGeometry(0.05, TC.capR * 0.97, n(14, 8), 1).rotateX(H).translate(0, 0.004, 0)),
                (x, y, z, nx, ny, nz, c, f) => c.set(Math.floor(f / 2) % 2 ? C.gill : C.gillDark))
        ]);

        // ---- six tentacles (four tapering segments each, a knuckle at every joint, pale suckers
        // underneath) and short arms with mitten hands
        const ls = n(7, 4);
        const legC = col(C.leg);
        const limb = (g, seed, base = legC) => shade(flat(g), (x, y, z, nx, ny, nz, c, f) => {
            c.copy(base).lerp(sacC, clamp01(nz * 0.5 + 0.3) * (base === legC ? 1 : 0.2));
            if (hash(f * 1.7 + seed) > 0.8) {
                c.lerp(darkC, 0.4);
            }
            c.multiplyScalar(0.92 + 0.1 * hash(f + seed));
        });
        // Segment space: hanging down -y from its joint, +z is the top (outer) side, -z the
        // underside that meets the floor.
        const underC = col(C.legUnder);
        const tr = k => hmLerp(TC.tentR[0], TC.tentR[1], k / 4);
        const tent = k => {
            const L = TC.seg;
            const r0 = tr(k);
            const r1 = tr(k + 1);
            const parts = [
                cyl(r0, r1, L, 6, true).translate(0, -L / 2, 0),
                new THREE.SphereGeometry(r0 * 1.04, n(6, 4), 3).scale(1, 0.9, 1)
            ];
            if (k === 3) {
                parts.push(new THREE.SphereGeometry(r1 * 1.1, n(6, 4), 3).scale(1, 1.4, 1).translate(0, -L, 0));
            }
            const skin = shade(flat(mergeGeos(parts)), (x, y, z, nx, ny, nz, c, f) => {
                c.copy(legC).lerp(underC, clamp01(-nz * 1.3 - 0.1)).lerp(sacC, clamp01(nz) * 0.25);
                if (nz > 0.3 && hash(f * 1.7 + k) > 0.84) {
                    c.lerp(darkC, 0.35);
                }
                c.multiplyScalar(0.93 + 0.09 * hash(f + k * 5));
            });
            // Two suckers on the underside.
            const suck = lo ? [] : [0.35, 0.75].map(v => new THREE.CircleGeometry(hmLerp(r0, r1, v) * 0.5, 5)
                .rotateY(Math.PI).translate(0, -L * v, -hmLerp(r0, r1, v) * 0.97));
            return merge([skin, suck.length ? paint(mergeGeos(suck), C.sucker) : null]);
        };
        const upper = limb(segs([[0.08, 0.03], [0.085, -0.1], [0.07, -TC.upper]], ls), 4);
        const fore = limb(segs([[0.07, 0.02], [0.08, -0.12], [0.064, -TC.fore]], ls), 5);
        // A mitten hand with a thumb.
        const hand = merge([
            limb(chip(box(0.13, 0.13, 0.1).translate(0, -0.07, 0.01), 0.012, 6), 6),
            limb(box(0.05, 0.085, 0.055).rotateX(0.45).translate(0, -0.055, 0.075), 7)
        ]);

        // ---- the mortar. Barrels (drum space, along +z): three hollow mushroom stalks touching in a
        // triangle, fibrous and streaked, each flaring into a gilled lip at the muzzle.
        const stalkC = col(C.stalk);
        const stalkD = col(C.stalkDark);
        const streakC = col(C.streak);
        const z0 = TC.back + 0.1;
        const z1 = TC.muzzle - 0.12;
        const barrels = [];
        for (let i = 0; i < 3; i++) {
            const [bx, by] = TC.barrel[i];
            const tube = shade(flat(cyl(TC.br * 0.94, TC.br, z1 - z0, 9, true, hi ? 4 : 2).rotateX(H).translate(bx, by, (z0 + z1) / 2)),
                (x, y, z, nx, ny, nz, c, f) => {
                    const a = Math.atan2(y - by, x - bx);
                    c.copy(stalkC).lerp(stalkD, clamp01((z - 0.4) * 0.45));
                    if (hash(Math.round(a * 1.5) + i * 7) > 0.55) {
                        c.lerp(streakC, 0.4);
                    }
                    c.multiplyScalar(0.94 + 0.08 * hash(f + i * 13));
                });
            const lipOut = paint(cyl(0.13, TC.br * 0.94, 0.13, 10, true).rotateX(H).translate(bx * 1.12, by * 1.12, TC.muzzle - 0.065), C.lip);
            const lipIn = shade(flat(cyl(0.118, TC.br * 0.84, 0.13, 10, true).scale(-1, 1, 1).rotateX(H).translate(bx * 1.12, by * 1.12, TC.muzzle - 0.06)),
                (x, y, z, nx, ny, nz, c, f) => c.set(Math.floor(f / 2) % 2 ? C.gill : C.gillDark));
            const bore = paint(new THREE.CircleGeometry(TC.br * 0.86, n(9, 6)).translate(bx, by, TC.muzzle - 0.14), C.deep);
            barrels.push(tube, lipOut, lipIn, bore);
        }
        // Mossy lashings round the bundle, mycelium strands running along it and tiny mushrooms
        // sprouting from the lashings (drum space, they turn with the barrels).
        const bands = [-0.3, 0.42, 1.14].map((z, i) => mottle(new THREE.TorusGeometry(0.212, 0.03, 3, n(14, 8)).rotateZ(i).translate(0, 0, z),
            C.moss, C.mossDark, 40, i));
        const strands = [];
        for (let s = 0; s < (lo ? 1 : hi ? 3 : 2); s++) {
            const pts = [];
            const a0 = rnd() * TAU;
            const k = lo ? 4 : 8;
            for (let i = 0; i <= k; i++) {
                const a = a0 + (i / k) * 1.6 * (s % 2 ? -1 : 1) + (rnd() - 0.5) * 0.2;
                pts.push(new V(Math.cos(a) * 0.205, Math.sin(a) * 0.205, -0.35 + (i / k) * 1.55));
            }
            strands.push(line(pts, hi ? 0.011 : 0.016, 3));
        }
        const sprouts = [];
        for (let i = 0; i < (lo ? 2 : hi ? 7 : 4); i++) {
            const a = rnd() * TAU;
            const z = [-0.3, 0.42, 1.14][i % 3] + (rnd() - 0.5) * 0.06;
            const nrm = new V(Math.cos(a), Math.sin(a), (rnd() - 0.5) * 0.4).normalize();
            const p = new V(Math.cos(a) * 0.225, Math.sin(a) * 0.225, z);
            const h = 0.05 + rnd() * 0.05;
            sprouts.push(paint(place(cyl(0.008, 0.012, h, 4).translate(0, h / 2, 0), p.clone(), nrm), C.myco));
            sprouts.push(paint(place(new THREE.SphereGeometry(0.03 + rnd() * 0.015, 6, 3, 0, TAU, 0, H).scale(1, 0.6, 1).translate(0, h, 0), p.clone(), nrm), C.sprout));
        }
        const lash = merge([...bands, paint(mergeGeos(strands), C.myco), ...sprouts]);
        // A loaded pod's red nose bulging out of each muzzle (matte, painted).
        const peek = i => {
            const [bx, by] = TC.barrel[i];
            return merge([
                shade(flat(new THREE.SphereGeometry(0.12, n(8, 6), n(4, 3), 0, TAU, 0, H).rotateX(H).scale(1, 1, 1.25)
                    .translate(bx * 1.06, by * 1.06, TC.muzzle - 0.08)), noseShade),
                paint(cyl(0.118, 0.118, 0.05, 8, true).rotateX(H).translate(bx * 1.06, by * 1.06, TC.muzzle - 0.105), C.pod)
            ]);
        };

        // Frame (gun space, does not turn): a wrinkled volva cup round the back, the mossy cushion it
        // rests on, a stalk foregrip with a little cap and a root handle.
        const volvaC = col(C.volva);
        const volvaD = col(C.volvaDark);
        const volva = shade(flat(new THREE.LatheGeometry([[0.2, 0], [0.27, 0.05], [0.3, 0.18], [0.29, 0.32], [0.255, 0.4]]
            .map(([r, y]) => new THREE.Vector2(r, y)), n(14, 7)).rotateX(H).translate(0, 0, TC.back - 0.04)),
            (x, y, z, nx, ny, nz, c, f) => {
                c.copy(volvaC);
                if (hash(Math.round(Math.atan2(y, x) * 2.2)) > 0.5 || z > TC.back + 0.3) {
                    c.lerp(volvaD, 0.5);
                }
                c.multiplyScalar(0.93 + 0.1 * hash(f));
            });
        const cushion = mottle(new THREE.SphereGeometry(1, n(8, 5), n(5, 3)).scale(0.17, 0.07, 0.22).translate(0, -0.25, -0.02), C.moss, C.mossDark, 30, 3);
        const grip = merge([
            mottle(stick(new V(0, -0.15, TC.fg[2]), new V(0.24, -0.42, TC.fg[2] - 0.01), 0.05, 6), C.stalk, C.stalkDark, 25, 4),
            paint(new THREE.TorusGeometry(0.058, 0.014, 3, 7).rotateX(H).translate(0.01, -0.18, TC.fg[2]), C.mossDark),
            paint(new THREE.SphereGeometry(0.075, n(8, 5), 3, 0, TAU, 0, H).scale(1, 0.55, 1).rotateX(Math.PI).rotateZ(0.72).translate(0.26, -0.43, TC.fg[2] - 0.01), C.sprout)
        ]);
        const handle = mottle(line([new V(0, -0.14, -0.2), new V(0, -0.26, -0.27), new V(0, -0.36, -0.36), new V(0, -0.4, -0.48)], 0.032),
            C.root, C.rootDark, 30, 5);
        const frame = merge([volva, cushion, grip, handle]);
        // The breech (cap space, hinged at its top edge): a glossy bolete cap whose spongy yellow
        // pore face closes over the back of the barrels.
        const capC = col(C.bolete);
        const capR = col(C.boleteRim);
        const poreC = col(C.poreFace);
        const poreD = col(C.poreDot);
        const cap = merge([
            shade(flat(new THREE.SphereGeometry(0.31, n(12, 6), n(6, 3), 0, TAU, 0, H).rotateX(-H).scale(1, 1, 0.6).translate(0, -0.27, -0.02)),
                (x, y, z, nx, ny, nz, c, f) => c.copy(capC).lerp(capR, clamp01((z + 0.08) * 12)).multiplyScalar(0.92 + 0.12 * hash(f))),
            shade(flat(new THREE.CircleGeometry(0.3, n(12, 6), 1).translate(0, -0.27, -0.015)),
                (x, y, z, nx, ny, nz, c, f) => c.copy(hash(f * 3.1) > 0.6 ? poreD : poreC))
        ]);

        // ---- clockwork and fittings: brass and lacquered wood with a sheen (`shell`), the parts a
        // fungal tinkerer bolted onto its mortar.
        const gearRing = (r, teeth, depth, th, z) => mergeGeos([
            new THREE.TorusGeometry(r, 0.024, 3, n(teeth, 10)).scale(1, 1, depth / 0.048).translate(0, 0, z),
            ...Array.from({ length: teeth }, (_, k) => box(0.03, th, depth * 0.9).translate(0, r + 0.018 + th / 2, z).rotateZ((k / teeth) * TAU))
        ]);
        const tc = lo ? 10 : hi ? 18 : 14;
        // On the drum (turns with the barrels): a toothed ring gear just ahead of the breech cup,
        // a brass band near the muzzles with rivets, and a boss between the three muzzles.
        const cogs = merge([
            paint(gearRing(0.232, tc, 0.05, 0.03, -0.21), C.brass),
            paint(new THREE.TorusGeometry(0.218, 0.016, 3, n(16, 9)).translate(0, 0, 1.3), C.brass),
            paint(mergeGeos(Array.from({ length: lo ? 0 : 8 }, (_, k) => new THREE.SphereGeometry(0.012, 3, 2).translate(0, 0.232, 1.3).rotateZ((k / 8) * TAU + 0.2))), C.brassDark),
            paint(cyl(0.035, 0.045, 0.08, 6).rotateX(H).translate(0, 0, TC.muzzle - 0.08), C.brassDark)
        ]);
        // The pinion meshing with the ring gear (pinion space, it spins as the bundle turns), with
        // a little crank handle.
        const pinion = merge([
            paint(mergeGeos([
                cyl(0.058, 0.058, 0.045, 10).rotateX(H),
                ...Array.from({ length: lo ? 6 : 9 }, (_, k) => box(0.024, 0.022, 0.04).translate(0, 0.068, 0).rotateZ((k / (lo ? 6 : 9)) * TAU))
            ]), C.brass),
            paint(mergeGeos([
                cyl(0.018, 0.018, 0.07, 6).rotateX(H).translate(0, 0, -0.01),
                stick(new V(0, 0, -0.045), new V(0.075, 0, -0.045), 0.009, 4),
                cyl(0.013, 0.013, 0.05, 5).rotateX(H).translate(0.075, 0, -0.07)
            ]), C.brassDark)
        ]);
        // Glowing spore lines running down the grooves between the barrels (drum space, glow).
        const veins = mergeGeos([30, 150, 270].map(d => {
            const a = d * Math.PI / 180;
            return stick(new V(Math.cos(a) * 0.13, Math.sin(a) * 0.13, -0.15), new V(Math.cos(a) * 0.13, Math.sin(a) * 0.13, 1.22), 0.013, 4);
        }));
        // A chanterelle muzzle shroud flaring round all three muzzles (drum space): orange outside,
        // false gills ridged down the inside, a wavy rim.
        const shroudP = [[0.226, 1.2], [0.25, 1.31], [0.29, 1.43], [0.335, 1.515], [0.355, 1.555]];
        const wavy = (g, k) => {
            const p = g.attributes.position;
            for (let i = 0; i < p.count; i++) {
                if (p.getZ(i) > 1.53) {
                    p.setZ(i, p.getZ(i) + 0.018 * Math.sin(Math.atan2(p.getY(i), p.getX(i)) * 7) * k);
                }
            }
            return g;
        };
        const chantC = col(C.chant);
        const chantD = col(C.chantDark);
        const shroud = merge([
            shade(flat(wavy(new THREE.LatheGeometry(shroudP.map(([r, z]) => new THREE.Vector2(r, z)), n(18, 9)).rotateX(H), 1)),
                (x, y, z, nx, ny, nz, c, f) => c.copy(chantC).lerp(chantD, clamp01((1.45 - z) * 2.5)).multiplyScalar(0.92 + 0.1 * hash(f))),
            shade(flat(wavy(new THREE.LatheGeometry(shroudP.map(([r, z]) => new THREE.Vector2(r - 0.014, z)), n(18, 9)).scale(-1, 1, 1).rotateX(H), 1)),
                (x, y, z, nx, ny, nz, c, f) => c.set(Math.floor(f / 2) % 2 ? C.chantGill : C.chantDark))
        ]);
        // On the frame (does not turn): a telescopic sight along the top (lacquered tube, brass
        // bands, bells, turrets, lenses) on a ring mount at the breech cup and a post on a bearing
        // collar near the front, a brass band with rivets round the cup, the breech hinge and latch,
        // the pinion's bracket, and a clamp rack of two spare pods on the outer side.
        const sy = 0.335;
        const scopeC = col(C.scope);
        const scope = shade(flat(mergeGeos([
            cyl(0.033, 0.033, 1.3, 10).rotateX(H).translate(0, sy, 0.27),
            cyl(0.036, 0.05, 0.14, 10).rotateX(H).translate(0, sy, -0.43),
            cyl(0.058, 0.038, 0.18, 10).rotateX(H).translate(0, sy, 1.0)
        ])), (x, y, z, nx, ny, nz, c, f) => c.copy(scopeC).multiplyScalar(0.9 + 0.12 * hash(f)));
        const fit = [];
        for (const z of [-0.33, 0.12, 0.62]) {
            fit.push(new THREE.TorusGeometry(0.036, 0.008, 3, n(10, 6)).translate(0, sy, z));
        }
        fit.push(new THREE.TorusGeometry(0.05, 0.009, 3, n(10, 6)).translate(0, sy, -0.5));
        fit.push(new THREE.TorusGeometry(0.058, 0.009, 3, n(10, 6)).translate(0, sy, 1.09));
        fit.push(cyl(0.02, 0.02, 0.06, 6).translate(0, sy + 0.055, 0.28), cyl(0.024, 0.024, 0.014, 8).translate(0, sy + 0.088, 0.28));
        fit.push(cyl(0.018, 0.018, 0.05, 6).rotateZ(H).translate(-0.058, sy, 0.28));
        // Mounts: a clamp on the cup and a post up from the bearing collar.
        fit.push(box(0.05, 0.06, 0.05).translate(0, sy - 0.05, -0.36));
        fit.push(new THREE.TorusGeometry(0.25, 0.02, 3, n(16, 9)).translate(0, 0, 0.9));
        fit.push(box(0.04, 0.07, 0.04).translate(0, 0.28, 0.9));
        // The cup band with rivets, the breech hinge and latch, the pinion bracket.
        fit.push(new THREE.TorusGeometry(0.3, 0.016, 3, n(18, 9)).translate(0, 0, -0.33));
        for (let k = 0; k < (lo ? 0 : 10); k++) {
            fit.push(new THREE.SphereGeometry(0.013, 3, 2).translate(0, 0.31, -0.33).rotateZ((k / 10) * TAU));
        }
        fit.push(cyl(0.024, 0.024, 0.14, 6).rotateZ(H).translate(0, 0.27, TC.back - 0.02));
        fit.push(box(0.06, 0.04, 0.05).translate(0, -0.28, TC.back - 0.01));
        fit.push(box(0.03, 0.03, 0.13).translate(TC.pinion[0] * 0.8, TC.pinion[1] * 0.8, TC.pinion[2] - 0.06));
        // The pod rack: two clamps on a plate.
        const rackX = -0.36;
        fit.push(box(0.03, 0.3, 0.2).translate(rackX + 0.04, -0.04, -0.42));
        for (const ry of [0.1, -0.17]) {
            fit.push(new THREE.TorusGeometry(0.112, 0.011, 3, n(10, 6)).translate(rackX - 0.05, ry, -0.39));
        }
        const fittings = merge([
            scope,
            paint(mergeGeos(fit), C.brass),
            paint(mergeGeos([
                new THREE.CircleGeometry(0.046, n(10, 6)).rotateY(Math.PI).translate(0, sy, -0.503),
                new THREE.CircleGeometry(0.052, n(10, 6)).translate(0, sy, 1.091)
            ]), C.lensTint),
            paint(mergeGeos([new THREE.RingGeometry(0.02, 0.03, 5, 1, 1.9, 0.9).translate(0, sy, 1.094)]), C.glint)
        ]);
        const spares = [0.1, -0.17].map(ry => pod(podAt(rackX - 0.05, ry, -0.4, 0, 0, 0, 0.8)));
        const spare = mergeGeos(spares.map(q => q.glow));
        const spareBody = merge(spares.map(q => q.body));

        // ---- a pod on its own (in the hand, in flight).
        const single = pod();
        const shellBody = single.body;
        const shellGlow = single.glow;

        const geo = {
            sac, rack, plate, pauldron, head, specs, strap, lens, eyes, hat, tent0: tent(0), tent1: tent(1), tent2: tent(2), tent3: tent(3), upper, fore, hand,
            frame: merge([frame, spareBody]), barrels: merge(barrels), lash, cap, cogs, pinion, veins, shroud, fittings, spare, load0: peek(0), load1: peek(1), load2: peek(2), shellBody, shellGlow
        };
        for (const key in geo) {
            geo[key].userData.tcKey = key;
        }
        return geo;
    },

    // A pod on its own (flying shells, debris): shared geometry and materials, nose along +z.
    shellMesh(scale = 1) {
        this.build();
        const g = new THREE.Group();
        g.scale.setScalar(scale);
        g.add(new THREE.Mesh(this.geo.shellBody, this.mat.matte));
        g.add(new THREE.Mesh(this.geo.shellGlow, this.mat.glow));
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

    // Dev console helper (singleplayer or host, in a room that has enemies): a Thumpcap `dist` m in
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
        // It starts braced, with three pods loaded. `loaded` reaches guests through `packState`,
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
        this.stepSide = 0;
        this.shellShown = false;
        this.maskShown = -1;
        this.drumIdx = 0;
        // Springs (`TC.springs`): x the value, v its speed, to its rest.
        this.spr = {};
        for (const k in TC.springs) {
            this.spr[k] = { x: 0, v: 0, to: 0 };
        }
        // Blended pose weights: braced, aiming (leaning back), the mortar stood up to load
        // (`cradle`), clinging to it (`climb`), panic (levelled),
        // crouch (anticipation), backing away, the breech cap open, the barrels' elevation, the eyes.
        this.mw = { brace: 1, aim: 0, cradle: 0, climb: 0, panic: 0, crouch: 0, back: 0, open: 0, port: 0, elev: 1, lid: 1, glance: 0 };
        // Idle life: blinks, glances, a hitch of the mortar on its shoulder, a huff of spores from under its hat.
        this.blinkT = -1;
        this.nextBlink = 1 + Math.random() * 3;
        this.nextFidget = 2 + Math.random() * 4;
        this.glanceTo = 0;
        this.glanceT = 0;
        this.hitchT = -1;
        this.squintT = -1;
        this.hands = [new THREE.Vector3(), new THREE.Vector3()];
        this.handsSet = false;
        this.curls = Array.from({ length: TC.legs }, () => TC.curl.slice());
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
        // Every mesh is a part, so a guest's hit on any of them resolves on the host. No weak point;
        // the armour (zone `armour`) takes `TC.armour` of the damage, `zone` also picks the effect.
        const add = (key, mat, parent, zone = 'body', mult = 1) => {
            const m = new THREE.Mesh(G[key], mat);
            m.userData.base = mat;
            m.userData.part = { zone, mult, id: this.parts.length };
            this.parts.push(m);
            parent.add(m);
            return m;
        };
        this.root.scale.setScalar(TC.scale);
        J.hips = joint(this.root, 0, TC.hip, 0);
        J.body = joint(J.hips);
        J.body.rotation.order = 'YXZ';
        // Part 0 must exist: the hammer slam falls back to `partById(0)` at point-blank range. The
        // torso is squashed and stretched by scaling it; what sits on it (pouch pods, armour, the
        // armour) is parented to it and squashes along. The head rides on the neck.
        this.sac = add('sac', M.matte, J.body);
        add('rack', M.glow, this.sac);
        add('plate', M.shell, this.sac, 'armour', TC.armour);
        add('pauldron', M.shell, this.sac, 'armour', TC.armour);
        J.head = joint(J.body, 0, TC.neckY, 0.02);
        J.head.rotation.order = 'YXZ';
        this.head = add('head', M.matte, J.head);
        add('specs', M.shell, J.head);
        add('strap', M.matte, J.head);
        add('lens', M.lens, J.head);
        J.eyes = joint(J.head, 0, TC.eyeY, TC.eyeZ);
        this.eyes = add('eyes', M.eye, J.eyes);
        J.hat = joint(J.head, ...TC.hatAt);
        J.hat.rotation.order = 'ZXY';
        add('hat', M.matte, J.hat);
        // Six tentacles round the bottom of the belly. Each root turns (YXZ: `y` round the belly,
        // `x` out from straight down); the segments below it only curl (`x`). `tip` is the end.
        J.legs = [];
        for (let i = 0; i < TC.legs; i++) {
            const at = TC.legAt[i];
            const root = joint(J.hips, Math.sin(at) * TC.legRing, -0.02, Math.cos(at) * TC.legRing);
            root.rotation.order = 'YXZ';
            const segs = [root];
            add('tent0', M.matte, root);
            for (let k = 1; k < 4; k++) {
                segs.push(joint(segs[k - 1], 0, -TC.seg, 0));
                add('tent' + k, M.matte, segs[k]);
            }
            const tip = joint(segs[3], 0, -TC.seg, 0);
            J.legs.push({ root, segs, tip, at: wrapAngle(at) });
        }
        // Arm 0 is the left (+x when facing +z) on the foregrip, arm 1 the right on the handle,
        // which also loads.
        J.arms = [];
        for (let s = 0; s < 2; s++) {
            const sg = s ? -1 : 1;
            const sh = joint(J.body, TC.shX * sg, TC.shY, TC.shZ);
            add('upper', M.matte, sh);
            const elb = joint(sh, 0, -TC.upper, 0);
            add('fore', M.matte, elb);
            const wr = joint(elb, 0, -TC.fore, 0);
            add('hand', M.matte, wr);
            const hold = joint(wr, 0, -0.1, 0.06);
            J.arms.push({ sh, elb, wr, hold });
        }
        // The pod in the right hand while it loads.
        this.handShell = [add('shellBody', M.matte, J.arms[1].hold), add('shellGlow', M.glow, J.arms[1].hold)];
        for (const m of this.handShell) {
            m.visible = false;
        }
        // The mortar on the right shoulder: frame, the turning barrel bundle, the hinged cap.
        J.gun = joint(J.body, ...TC.shoulder);
        J.gun.rotation.order = 'YXZ';
        J.gun.scale.setScalar(TC.size);
        add('frame', M.matte, J.gun, 'mortar');
        J.drum = joint(J.gun);
        add('barrels', M.shell, J.drum, 'mortar');
        add('lash', M.matte, J.drum, 'mortar');
        add('cogs', M.shell, J.drum, 'mortar');
        add('veins', M.glow, J.drum, 'mortar');
        add('shroud', M.matte, J.drum, 'mortar');
        add('fittings', M.shell, J.gun, 'mortar');
        add('spare', M.glow, J.gun, 'mortar');
        J.pinion = joint(J.gun, ...TC.pinion);
        add('pinion', M.shell, J.pinion, 'mortar');
        this.loads = [0, 1, 2].map(i => add('load' + i, M.matte, J.drum, 'mortar'));
        J.breech = joint(J.gun, 0, 0.27, TC.back - 0.02);
        add('cap', M.shell, J.breech, 'mortar');
    }

    partById(id) {
        const m = this.parts[id];
        return m ? { part: m.userData.part, mesh: m } : null;
    }

    // The mouth of barrel `i`, in world space (call after the pose is set).
    mouth(i, out) {
        return this.j.drum.localToWorld(out.set(TC.barrel[i][0], TC.barrel[i][1], TC.muzzle));
    }

    // The middle of the three muzzles (the heavy shot leaves from all of them at once).
    bore(out) {
        return this.j.drum.localToWorld(out.set(0, 0, TC.muzzle));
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
            `THUMPCAP #${this.id}  ${this.intent}  ${this.planted ? '[BRACED]' : '[ON THE MOVE]'}` +
                `   target ${T ? (T.name || T.id) + ' ' + d.toFixed(1) + 'm' : 'none'}`,
            `> ${this.thought}`,
            `hp ${Math.ceil(this.hp)}/${this.maxHp}  pods ${this.loaded}/3  pattern ${this.pattern ? TC_PATTERN_NAMES[this.pattern] : '-'}` +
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

    // ---- damage: no weak point; a little armour (chest plate, pauldron) takes `TC.armour` of a hit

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
        return part && part.zone === 'armour' ? 'shell' : 'flesh';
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
        let armour = true;
        for (const h of hits) {
            armour = armour && !!h.part && h.part.zone === 'armour';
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
        return armour ? 'shell' : 'flesh';
    }

    // The mortar splinters pale fibres; the armour throws chips and dust; the body puffs spores out
    // of the wound (it is a puffball under that tunic).
    hitFx(part, point, quiet) {
        const K = ThumpcapKit;
        const fx = Enemies.fx;
        if (part && part.zone === 'armour') {
            fx.burst(point, quiet ? 3 : 7, K.chip, 4, 0.35, { grav: 10 });
            K.puff(point, _tcv2.set((Math.random() - 0.5) * 0.5, 0.3, (Math.random() - 0.5) * 0.5), K.dust, 0.06, 0.25, 0.5, 0.45, 3);
            return;
        }
        if (part && part.zone === 'mortar') {
            fx.burst(point, quiet ? 2 : 5, K.fibre, 3, 0.4, { grav: 9 });
            K.puff(point, _tcv2.set((Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 0.6), K.haze, 0.08, 0.3, 0.6, 0.4, 2.5);
            return;
        }
        fx.burst(point, quiet ? 2 : 4, K.flesh, 2, 0.45, { grav: 4 });
        fx.burst(point, quiet ? 2 : 4, K.spore, 1.3, 0.9, { up: 0.5, grav: -0.2, drag: 1.2 });
        for (let i = 0; i < (quiet ? 1 : K.count(3)); i++) {
            K.puff(point, _tcv2.set((Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2), K.haze,
                0.08, 0.32 + Math.random() * 0.15, 0.7 + Math.random() * 0.4, 0.5, 2.5);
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

    // A hit jiggles it: the sac squashes and it rocks the way it was pushed (every client).
    kick(k, dir) {
        if (!this.dead) {
            Enemies.emit(['k', this.id, Math.round(k * 100) / 100, Math.round(dir.x * 100) / 100, Math.round(dir.z * 100) / 100]);
        }
        const S = this.spr;
        const f = dir.x * Math.sin(this.yaw) + dir.z * Math.cos(this.yaw);
        const side = dir.x * Math.cos(this.yaw) - dir.z * Math.sin(this.yaw);
        S.jig.v += k * 8;
        S.tip.v += f * k * 7;
        S.wob.v -= side * k * 7;
        S.gun.v += k * 4;
        this.blinkT = Enemies.time;
    }

    // Hammer slams and swipes still hurt it, but it is never thrown: it only wobbles.
    launch() {
        this.spr.jig.v += 3;
        this.spr.wob.v += (Math.random() - 0.5) * 4;
    }

    flashMesh(m) {
        const M = ThumpcapKit.mat;
        if (!m || !m.isMesh || !m.userData.base || !m.userData.part || m.userData.base === M.glow || m.userData.base === M.eye || m.userData.base === M.lens) {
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

    // ---- death: it flinches, deflates with a long spore sigh, topples over backwards with its
    // little legs kicking, and the mortar slides off its shoulder and thuds down beside it. No
    // explosion.

    die(dir) {
        const r = v => Math.round(v * 100) / 100;
        Enemies.emit(['d', this.id, r(dir.x), r(dir.y), r(dir.z), this.lastHeavy ? 1 : 0]);
        this.unflash();
        this.showShell(false);
        for (const m of this.loads) {
            m.visible = false;
        }
        Enemies.kill(this);
        const simple = DETAIL.deathFx === 'simple';
        const eye = ThumpcapKit.mat.eye.clone();
        this.eyes.material = this.eyes.userData.base = eye;
        const J = this.j;
        // From here on the mortar moves in the root's space, on its own.
        this.pose();
        this.root.attach(J.gun);
        const side = Math.random() < 0.5 ? 1 : -1;
        const rr = TC.restRot;
        this.dying = {
            t: 0, eye, simple, side, spilled: false, thud: false, acc: 0,
            gp: J.gun.position.clone(), gq: J.gun.quaternion.clone(),
            rq: new THREE.Quaternion().setFromEuler(new THREE.Euler(rr[0], rr[1], rr[2], 'YXZ')),
            lean: J.body.rotation.x, hipY: J.hips.position.y
        };
        this.action = { name: 'dying', t: 0, lock: true };
        this.want.set(0, 0, 0);
        this.wantS.set(0, 0, 0);
        this.vel.x *= 0.2;
        this.vel.z *= 0.2;
        this.spr.jig.v -= 5;
        this.j.hat.localToWorld(_tcv.set(...TC.spores));
        Enemies.fx.burst(_tcv, simple ? 8 : 18, ThumpcapKit.spore, 2, 1.2, { up: 0.8, grav: -0.3, drag: 1.2 });
        Enemies.shake(0.15, this.pos);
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
        const deflate = hmEase((t - 0.15) / 1.4);
        const fall = hmEase((t - 0.35) / 0.7);
        const settle = t > 1.05 ? 0.07 * Math.sin(Math.min(1, (t - 1.05) / 0.45) * Math.PI) : 0;
        const sink = hmEase((t - 4.2) / 1.4);
        this.root.rotation.set(0, this.yaw, 0);
        this.root.position.set(this.pos.x, this.visY - 1.1 * sink, this.pos.z);
        const jig = clampN(S.jig.x, -0.8, 1.2);
        const sy = (1 - 0.42 * deflate) * (1 - 0.2 * jig);
        const sx = (1 + 0.16 * deflate) * (1 + 0.1 * jig);
        this.sac.scale.set(sx, sy, sx);
        // Over backwards and a little to one side, landing on its back with a small bounce.
        J.hips.position.set(0, hmLerp(d.hipY, 0.24, fall) + settle, -0.12 * fall);
        J.hips.rotation.set(-1.3 * fall + settle, 0, d.side * 0.3 * fall);
        J.body.rotation.set(hmLerp(d.lean, 0.1, Math.min(1, fall * 1.5)), 0, 0);
        // Its tentacles curl up and writhe a few times, then go still.
        const writhe = t > 0.9 && t < 3.6 ? 1 - (t - 0.9) / 2.7 : 0;
        for (let i = 0; i < J.legs.length; i++) {
            const Lg = J.legs[i];
            const w = Math.sin(t * 9 + i * 1.7) * writhe;
            const a = this.curls[i];
            for (let k = 0; k < 4; k++) {
                a[k] = hmLerp(TC.curl[k], [0.5, 1.2, 1.9, 2.6][k], fall) + w * (0.15 + 0.15 * k);
            }
            this.curlLeg(Lg, Lg.at + 0.2 * w, a);
        }
        for (let i = 0; i < 2; i++) {
            const sg = i ? -1 : 1;
            const A = J.arms[i];
            A.sh.rotation.set(-0.3 * fall, 0, sg * (0.35 + 1.0 * fall));
            A.elb.rotation.set(-0.3 - 0.4 * fall, 0, 0);
            A.wr.rotation.set(0, 0, 0);
        }
        // The head lolls to one side and sinks into the deflating body; the hat flops over.
        J.head.position.set(0, TC.neckY * (1 - 0.3 * deflate), 0.02);
        J.head.rotation.set(-0.5 * fall + 0.25 * deflate, d.side * 0.3 * fall, d.side * 0.45 * fall);
        J.hat.rotation.set(TC.capTip + 0.5 * fall, 0, -0.12 + d.side * 0.4 * fall);
        // Eyes wide at the hit, then they close and fade.
        J.eyes.scale.set(1, t < 0.5 ? 1.25 : hmLerp(1.25, 0.1, hmEase((t - 0.5) / 1.0)), 1);
        d.eye.color.copy(K.eyeColor).multiplyScalar(Math.max(0, 1 - t / 2.4) * (Math.random() < 0.12 ? 0.45 : 1));
        // The mortar slides off the shoulder and drops beside it, with a bump as it lands.
        const g = hmEase((t - 0.3) / 0.65);
        const land = t > 0.95 ? 0.06 * Math.abs(Math.sin((t - 0.95) * 11)) * Math.exp(-(t - 0.95) * 6) : 0;
        J.gun.position.set(
            hmLerp(d.gp.x, TC.rest[0], g),
            hmLerp(d.gp.y, TC.rest[1], g * g) + 0.2 * Math.sin(Math.PI * g) + land,
            hmLerp(d.gp.z, TC.rest[2], g)
        );
        J.gun.quaternion.copy(d.gq).slerp(d.rq, g);
        J.breech.rotation.z = 0;
        if (t > 0.95 && !d.thud) {
            d.thud = true;
            this.pose();
            J.gun.localToWorld(_tcv.set(0, -0.1, 0.4));
            Enemies.fx.burst(_tcv, d.simple ? 6 : 12, K.dust, 2.4, 0.7, { up: 0.4, grav: 1, drag: 2 });
            if (!d.simple) {
                for (let i = 0; i < K.count(5); i++) {
                    K.puff(_tcv, _tcv2.set((Math.random() - 0.5) * 2.5, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 2.5), K.dust, 0.15, 0.6, 0.9, 0.4, 3);
                }
            }
            Enemies.shake(0.28, this.pos);
        }
        // The spore sigh out from under its hat while it deflates.
        if (t > 0.2 && t < 1.9 && !d.simple) {
            d.acc += dt * 14 * Math.min(1, DETAIL.particles);
            if (d.acc >= 1) {
                this.pose();
                J.hat.localToWorld(_tcv.set(...TC.spores));
                while (d.acc >= 1) {
                    d.acc -= 1;
                    K.puff(_tcv, _tcv2.set((Math.random() - 0.5) * 0.5, 0.8 + Math.random() * 0.8, (Math.random() - 0.5) * 0.5), K.haze,
                        0.08, 0.45, 1.2, 0.5, 1.6);
                }
                if (Math.random() < 0.4) {
                    Enemies.fx.burst(_tcv, 2, K.spore, 0.8, 1.2, { up: 0.9, grav: -0.3, drag: 1 });
                }
            }
        }
        if (t > 1.2 && !d.spilled) {
            // A couple of pods roll out of the backpack.
            d.spilled = true;
            if (!d.simple) {
                this.pose();
                this.sac.localToWorld(_tcv.set(...TC.pods));
                for (let k = 0; k < 2; k++) {
                    const m = ThumpcapKit.shellMesh(0.6);
                    m.position.copy(_tcv);
                    Enemies.junk.add(m);
                    _tcv2.set((Math.random() - 0.5) * 2.5, 1 + Math.random(), (Math.random() - 0.5) * 2.5);
                    Enemies.detach(m, _tcv2, 3 + Math.random() * 2);
                }
            }
        }
        if (t >= 5.8) {
            d.eye.dispose();
            return true;
        }
        return false;
    }

    // ---- per frame

    update(dt, now) {
        this.posed = false;
        super.update(dt, now);
        // Firing needs the barrels where the animation puts them, even off screen.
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

    // Loading: `lead` s to stand the mortar on its breech and climb up it, then a pod down a muzzle
    // every `per` s, then `up` s to hop down and heave it back onto the shoulder. Pods in so far:
    dropped(a) {
        let k = 0;
        const t = a.t - (a.lead || 0);
        while (k < a.n && t >= (k + TC_DROP) * a.per) {
            k++;
        }
        return k;
    }

    // A hasty breech reload (point blank, empty barrels): the time `u` (0..1) of the way through it.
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

    // Which barrels show a pod in the mouth (bit per barrel), from the action, so a puppet shows the
    // same thing at the same moment. It loads barrels 0, 1, 2 and fires them in that order.
    barrelMask(a) {
        if (a && a.name === 'load') {
            return (1 << Math.min(3, a.from + this.dropped(a))) - 1;
        }
        if (a && a.name === 'fire' && a.times) {
            let m = 0;
            for (let k = 0; k < 3; k++) {
                if (a.t < a.times[Math.min(k, a.times.length - 1)]) {
                    m |= 1 << k;
                }
            }
            return m;
        }
        if (a && a.name === 'panic') {
            if (a.t >= a.fire) {
                return 0;
            }
            return a.hasty ? (a.t > this.hastyAt(a, 0.75) ? 1 : 0) : (1 << a.n) - 1;
        }
        if (a && a.name === 'dying') {
            return 0;
        }
        return (1 << clampN(this.loaded, 0, 3)) - 1;
    }

    // Which barrel the bundle turns to the top: the next to fire, or the next to load.
    topBarrel(a) {
        if (a && a.name === 'fire' && a.times && a.pattern !== 'heavy') {
            let k = 0;
            while (k < a.times.length && a.t >= a.times[k]) {
                k++;
            }
            return k;
        }
        if (a && a.name === 'load') {
            return a.from + this.dropped(a);
        }
        if (a && a.name === 'panic') {
            return 0;
        }
        return (3 - clampN(this.loaded, 0, 3)) % 3;
    }

    showShell(on) {
        if (on !== this.shellShown) {
            this.shellShown = on;
            for (const m of this.handShell) {
                m.visible = on;
            }
        }
    }

    // Every frame (on screen or not): springs, flashes, which pods show, the barrel bundle's turn,
    // idle life and the cosmetic beats of the current action.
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
        const mask = this.barrelMask(a);
        if (mask !== this.maskShown) {
            this.maskShown = mask;
            for (let k = 0; k < 3; k++) {
                this.loads[k].visible = !!(mask & (1 << k));
            }
        }
        // The bundle always turns the same way, one click (a third of a turn) at a time.
        const want = this.topBarrel(a) % 3;
        const cur = ((this.drumIdx % 3) + 3) % 3;
        if (want !== cur) {
            this.drumIdx += (want - cur + 3) % 3;
        }
        this.spr.drum.to = -this.drumIdx * Math.PI * 2 / 3;
        let held = false;
        const L = this.loadStep(a);
        if (L) {
            held = L.u >= 0.24 && L.u < TC_DROP;
        } else if (a && a.name === 'panic' && a.hasty) {
            held = a.t > this.hastyAt(a, 0.22) && a.t < this.hastyAt(a, 0.75);
        }
        this.showShell(held);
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

    // Idle life, cosmetic: blinks, and when it has nothing to do, a glance round, a hitch of the
    // mortar on its shoulder or a huff of spores.
    fidget(a, now) {
        if (now > this.nextBlink) {
            this.blinkT = now;
            this.nextBlink = now + (Math.random() < 0.2 ? 0.25 : 1.8 + Math.random() * 3.5);
        }
        const calm = !a && this.onGround && Math.hypot(this.vel.x, this.vel.z) < 0.3;
        if (!calm || now < this.nextFidget) {
            return;
        }
        this.nextFidget = now + 2.5 + Math.random() * 4;
        const r = Math.random();
        if (r < 0.45) {
            this.glanceTo = (Math.random() - 0.5) * (this.engaged ? 0.5 : 1.1);
            this.glanceT = now + 0.8 + Math.random() * 1.2;
        } else if (r < 0.8) {
            this.hitchT = now;
            this.spr.jig.v -= 2.4;
            this.spr.gun.v -= 3;
        } else {
            this.porePuff(2);
        }
    }

    // A huff of spores from the gills under its hat brim, drifting out and up.
    porePuff(n) {
        const K = ThumpcapKit;
        this.pose();
        this.j.hat.localToWorld(_tcv.set(...TC.spores));
        for (let i = 0; i < K.count(n); i++) {
            const a = Math.random() * Math.PI * 2;
            K.puff(_tcv, _tcv2.set(Math.sin(a) * 0.7, 0.3 + Math.random() * 0.5, Math.cos(a) * 0.7), K.haze, 0.07, 0.36, 1, 0.5, 2);
        }
        Enemies.fx.burst(_tcv, n + 1, K.spore, 0.9, 0.9, { up: 1, grav: -0.3, drag: 1.2 });
    }

    // Cosmetic moments of each action, played on every client from the replicated action: shots,
    // the breech thumping down, the hop up, each pod going in, the hop down, the heave back onto the
    // shoulder, the stomp when it braces.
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
                // Follow-through: it rocks forward off the lean.
                S.tip.v += 2.2;
            }
        } else if (a.name === 'panic') {
            if (a.hasty && beat(2, this.hastyAt(a, 0.75))) {
                // The pod shoved home at the breech: a puff of spores out of the port.
                this.pose();
                this.j.gun.localToWorld(_tcv.set(TC.port[0], TC.port[1], TC.port[2] - 0.05));
                Enemies.fx.burst(_tcv, 5, K.spore, 1, 0.5, { up: 0.6, grav: -0.2 });
                S.gun.v += 1.2;
            }
            if (a.hasty && beat(4, this.hastyAt(a, 0.82))) {
                // The cap slapped shut.
                S.gun.v -= 2.4;
                S.jig.v += 1.2;
            }
            if (beat(1, a.fire)) {
                this.muzzle(0, true, true);
            }
        } else if (a.name === 'load') {
            const lead = a.lead || 0;
            if (beat(16, lead * 0.42)) {
                // The breech thumps down on the floor, barrels straight up.
                this.pose();
                this.j.gun.localToWorld(_tcv.set(0, 0, TC.back - 0.1));
                _tcv.y = this.pos.y + 0.05;
                for (let i = 0; i < K.count(4); i++) {
                    K.puff(_tcv, _tcv2.set((Math.random() - 0.5) * 1.8, 0.25, (Math.random() - 0.5) * 1.8), K.dust, 0.12, 0.5, 0.8, 0.35, 3);
                }
                S.gun.v += 2;
                Enemies.shake(0.04, this.pos);
            }
            if (beat(32, lead * 0.5)) {
                // A hop up onto the barrels.
                S.jig.v -= 2.4;
                S.wob.v += (Math.random() - 0.5) * 2;
            }
            for (let k = 0; k < a.n; k++) {
                if (beat(1 << k, lead + (k + TC_DROP) * a.per)) {
                    // A pod stuffed down a muzzle: a puff of spores out of the top.
                    this.pose();
                    this.mouth(Math.min(2, a.from + k), _tcv);
                    Enemies.fx.burst(_tcv, 6, K.spore, 1.2, 0.6, { up: 1, grav: -0.2 });
                    K.puff(_tcv, _tcv2.set(0, 0.7, 0), K.haze, 0.06, 0.3, 0.6, 0.4, 2);
                    S.gun.v += 0.8;
                    S.jig.v += 0.6;
                }
            }
            if (beat(64, a.dur - (a.up || 0) * 0.55)) {
                // Hops down and lands on its heels.
                S.jig.v += 2.6;
                S.tip.v += 0.8;
                for (let i = 0; i < this.j.legs.length; i += 2) {
                    this.j.legs[i].tip.getWorldPosition(_tcv);
                    _tcv.y = this.pos.y + 0.04;
                    K.puff(_tcv, _tcv2.set((Math.random() - 0.5) * 1.2, 0.2, (Math.random() - 0.5) * 1.2), K.dust, 0.1, 0.4, 0.7, 0.35, 3);
                }
            }
            if (beat(128, a.dur - 0.12)) {
                // Heaved back onto the shoulder: it lands on its heels with a wobble.
                S.jig.v += 3.4;
                S.gun.v += 3.5;
                S.tip.v -= 1.2;
            }
        } else if (a.name === 'plant') {
            if (beat(1, a.dur * 0.55)) {
                // Tentacles slapped down wide.
                S.jig.v += 3;
                for (let i = 0; i < this.j.legs.length; i += 2) {
                    this.j.legs[i].tip.getWorldPosition(_tcv);
                    _tcv.y = this.pos.y + 0.04;
                    for (let i = 0; i < K.count(2); i++) {
                        K.puff(_tcv, _tcv2.set((Math.random() - 0.5) * 1.4, 0.2, (Math.random() - 0.5) * 1.4), K.dust, 0.1, 0.4, 0.7, 0.35, 3);
                    }
                }
                Enemies.shake(0.08, this.pos);
            }
        } else if (a.name === 'unplant') {
            if (beat(1, a.dur * 0.3)) {
                S.jig.v -= 2.6;
                S.gun.v -= 2;
            }
        }
    }

    // Brings the joints' world matrices up to date (before reading a barrel's mouth).
    pose() {
        this.root.updateMatrixWorld(true);
    }

    // A barrel fires (`heavy`: all three at once): sparks and a gout of spore smoke out of the mouth,
    // a huff of spores, the bundle and the body kick, the launch thump.
    muzzle(k, heavy, level) {
        this.pose();
        const K = ThumpcapKit;
        const fx = Enemies.fx;
        const S = this.spr;
        for (const b of heavy ? [0, 1, 2] : [k]) {
            this.mouth(b, _tcv);
            this.j.drum.localToWorld(_tcv2.set(TC.barrel[b][0], TC.barrel[b][1], TC.muzzle + 1)).sub(_tcv).normalize();
            for (let i = 0; i < (heavy ? 10 : 9); i++) {
                const s = 4 + Math.random() * 5;
                fx.emit(_tcv.x, _tcv.y, _tcv.z, _tcv2.x * s + (Math.random() - 0.5) * 1.6, _tcv2.y * s + (Math.random() - 0.5) * 1.6,
                    _tcv2.z * s + (Math.random() - 0.5) * 1.6, K.glowColor, 0.35 + Math.random() * 0.3, 2, 3);
            }
            for (let i = 0; i < K.count(heavy ? 4 : 5); i++) {
                const s = 1.5 + Math.random() * 3;
                _tcv3.set(_tcv2.x * s + (Math.random() - 0.5) * 0.8, _tcv2.y * s + (Math.random() - 0.5) * 0.8, _tcv2.z * s + (Math.random() - 0.5) * 0.8);
                K.puff(_tcv, _tcv3, K.smoke, 0.14, 0.6 + Math.random() * 0.4, 1 + Math.random() * 0.5, 0.5, 2.4);
            }
        }
        this.porePuff(heavy ? 3 : 1);
        S.rec.v += heavy ? 15 : 8;
        S.jig.v += heavy ? 5.5 : 3;
        S.tip.v -= level ? 6 : heavy ? 4.5 : 2.4;
        S.gun.v -= heavy ? 6 : 3.5;
        this.squintT = Enemies.time + 0.3;
        if (heavy || level) {
            // Shoved back on its heels: dust kicks up round its feet.
            _tcv.set(this.pos.x, this.pos.y + 0.05, this.pos.z);
            for (let i = 0; i < K.count(5); i++) {
                const a = Math.random() * Math.PI * 2;
                K.puff(_tcv, _tcv2.set(Math.cos(a) * 2.5, 0.2, Math.sin(a) * 2.5), K.dust, 0.12, 0.55, 0.8, 0.35, 3);
            }
        }
        Enemies.shake(heavy ? 0.45 : 0.25, this.pos);
        Sfx.at(heavy ? 'mortarHeavy' : 'mortar', this.pos);
    }

    // Batched with vertex colours: four draw calls (matte, sheen, glow, eyes) inside a sphere that
    // fits it and its mortar in any pose.
    syncBatch() {
        const want = Batch.supported();
        if (want && !this.batch) {
            this.batch = new MeshBatch(this.root, { bounds: new THREE.Sphere(new THREE.Vector3(0, 1.2, 0.8), 2.6), colors: true });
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

    // ---- what each action asks of the pose (0..1, from the replicated action, so puppets match)

    // Feet set wide and low.
    braceTarget(a) {
        if (a) {
            if (a.name === 'plant') {
                return hmEase(a.t / a.dur);
            }
            if (a.name === 'unplant') {
                return 1 - hmEase(a.t / a.dur);
            }
            if (a.name === 'load' || a.name === 'fire' || a.name === 'panic') {
                return 1;
            }
        }
        return this.planted ? 1 : 0;
    }

    // Leaning back to fire up off the shoulder: in after the crouch, out after the last shot.
    aimTarget(a) {
        if (!a || a.name !== 'fire' || !a.times) {
            return 0;
        }
        const end = a.times[a.times.length - 1] + 0.2;
        if (a.t < end) {
            return hmEase((a.t - 0.1) / Math.max(0.2, a.times[0] - 0.2));
        }
        return 1 - hmEase((a.t - end) / Math.max(0.1, a.dur - end));
    }

    // The mortar off the shoulder and stood upright on its breech in front of it, for loading.
    cradleTarget(a) {
        if (!a || a.name !== 'load') {
            return 0;
        }
        const lead = a.lead || 0.01;
        const up = a.up || 0.01;
        if (a.t < lead) {
            return hmEase(a.t / (lead * 0.5));
        }
        const from = a.dur - up * 0.55;
        return a.t < from ? 1 : 1 - hmEase((a.t - from) / (up * 0.55));
    }

    // Clinging to the standing barrels: it hops up once the mortar is down, hops off after the last
    // pod.
    climbTarget(a) {
        if (!a || a.name !== 'load') {
            return 0;
        }
        const lead = a.lead || 0.01;
        const up = a.up || 0.01;
        const off = a.dur - up;
        if (a.t < off) {
            return hmEase((a.t - lead * 0.45) / (lead * 0.55));
        }
        return 1 - hmEase((a.t - off) / (up * 0.5));
    }

    // Hunched forward, barrels levelled from the shoulder at the player.
    panicTarget(a) {
        if (!a || a.name !== 'panic') {
            return 0;
        }
        const end = a.dur - a.rec;
        if (a.t >= end) {
            return 1 - hmEase((a.t - end) / a.rec);
        }
        // A hasty reload first: only half hunched while it shoves a pod in at the breech.
        const ld = a.hasty ? a.load || 0 : 0;
        return Math.max(ld ? 0.3 * hmEase(a.t / 0.2) : 0, hmEase((a.t - ld) / ((a.swing - ld) * 0.8)));
    }

    // Anticipation: a squat before the lean back, before the heave, before the panic swing, as it
    // stamps its feet down, and for an idle hitch.
    squatTarget(a, now) {
        if (!a) {
            return hmBump(now - this.hitchT, 0.1, 0.12) * 0.5;
        }
        switch (a.name) {
            case 'fire':
                return hmBump(a.t, 0.12, 0.14);
            case 'panic':
                return hmBump(a.t, (a.hasty ? a.load || 0 : 0) + 0.1, 0.15) * 0.8;
            case 'load':
                return Math.max(hmBump(a.t, (a.lead || 0) * 0.38, 0.12), hmBump(a.t, a.dur - (a.up || 0) * 0.3, 0.12)) * 0.9;
            case 'plant':
                return hmBump(a.t / a.dur, 0.5, 0.3);
            case 'unplant':
                return hmBump(a.t / a.dur, 0.2, 0.25) * 0.6;
            default:
                return 0;
        }
    }

    // The breech cap: shut, except in a hasty reload, when it flips open for the pod to go in
    // and is slapped shut after it. (A normal reload goes down the muzzles.)
    capTarget(a) {
        if (!a || a.name !== 'panic' || !a.hasty) {
            return 0;
        }
        const u = a.t / this.hastyAt(a, 1);
        return u < 0.78 ? hmEase((u - 0.15) / 0.25) : 1 - hmEase((u - 0.78) / 0.1);
    }

    // The mortar slid forward on the shoulder and tipped up, so the breech comes within reach, for
    // a hasty reload.
    portTarget(a) {
        if (!a || a.name !== 'panic' || !a.hasty) {
            return 0;
        }
        const u = a.t / this.hastyAt(a, 1);
        return u < 0.85 ? hmEase(u / 0.25) : 1 - hmEase((u - 0.85) / 0.25);
    }

    // How steeply the barrels point up while firing (rad above level): steep for a close target,
    // down to 46 degrees for a far one.
    elevTarget(a) {
        if (a && a.name === 'fire' && a.aim && a.aim.length) {
            const k = Math.min(a.aim.length - 1, (a.times || []).filter(t => a.t >= t).length);
            const p = a.aim[k] || a.aim[0];
            const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
            return 1.2 - 0.4 * clamp01((d - 8) / 24);
        }
        return this.mw.elev;
    }

    drawPose(dt, now) {
        const a = this.action;
        const J = this.j;
        const W = this.mw;
        const S = this.spr;
        const sp = Math.hypot(this.vel.x, this.vel.z);
        const fwd = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw);
        const walk = this.onGround ? clamp01(sp / 0.35) : 0;
        // Quick little steps; each one lands with a squash and a wobble onto that foot, and the
        // mortar bounces on the shoulder.
        if (this.onGround) {
            const before = Math.floor(this.phase / Math.PI);
            this.phase += dt * sp * Math.PI / TC.stride;
            if (Math.floor(this.phase / Math.PI) !== before && walk > 0.3) {
                this.stepSide = 1 - this.stepSide;
                S.jig.v += 1.8 * walk;
                S.wob.v += (this.stepSide ? 1 : -1) * 1.4 * walk;
                S.gun.v += 1.5 * walk;
                if (!DETAIL.skip()) {
                    J.legs[this.stepSide + 2 * Math.floor(Math.random() * 3)].tip.getWorldPosition(_tcv);
                    _tcv.y = this.pos.y + 0.03;
                    ThumpcapKit.puff(_tcv, _tcv2.set((Math.random() - 0.5) * 0.6, 0.15, (Math.random() - 0.5) * 0.6), ThumpcapKit.dust, 0.06, 0.25, 0.5, 0.3, 3);
                }
            }
        }
        const ease = (key, target, rate) => {
            W[key] += (target - W[key]) * (1 - Math.exp(-rate * dt));
            return W[key];
        };
        const brace = ease('brace', this.braceTarget(a), 10);
        const aim = ease('aim', this.aimTarget(a), 16);
        const cradle = ease('cradle', this.cradleTarget(a), 14);
        const climb = ease('climb', this.climbTarget(a), 14);
        const panic = ease('panic', this.panicTarget(a), 16);
        const crouch = ease('crouch', this.squatTarget(a, now), 18);
        const open = ease('open', this.capTarget(a), 14);
        const port = ease('port', this.portTarget(a), 12);
        const elev = ease('elev', this.elevTarget(a), 6);
        const back = ease('back', fwd < -0.3 ? 1 : 0, 6);
        ease('glance', now < this.glanceT ? this.glanceTo : 0, 4);
        const br = Math.sin(now * 2.1 + this.seed);
        const still = 1 - walk;
        const jig = clampN(S.jig.x, -0.8, 1.2);

        // The body: leans into a walk, back while backing off, way back to fire, forward over the
        // mortar while loading and when hunched for a point-blank shot.
        const lean = 0.06 + 0.1 * walk * (1 - back) - 0.1 * back
            - aim * (0.34 + 0.16 * clamp01((elev - 0.8) / 0.4))
            + 0.12 * cradle * (1 - climb) + 0.3 * climb + 0.36 * panic + 0.14 * crouch + S.tip.x;
        const s = Math.sin(this.phase);
        const c = Math.cos(this.phase);
        const roll = s * 0.11 * walk + S.wob.x + 0.03 * Math.sin(now * 0.7 + this.seed) * still;
        const L = this.loadStep(a);
        const toPouch = L ? hmBump(L.u, 0.12, 0.2) : a && a.name === 'panic' && a.hasty ? hmBump(a.t / this.hastyAt(a, 1), 0.15, 0.2) : 0;
        const twist = W.glance * still - 0.22 * toPouch + 0.06 * Math.sin(now * 0.43 + this.seed) * still * (1 - aim);
        // Squash and stretch: breathing, the jelly spring, crouching.
        const sy = 1 - 0.2 * jig + 0.025 * br * (1 - aim) - 0.09 * crouch;
        const sx = 1 + 0.12 * jig - 0.012 * br + 0.05 * crouch;
        this.sac.scale.set(sx, sy, sx);

        // Tentacles: a rippling gait in the direction it is moving (alternate tentacles together,
        // each a little behind its neighbour): a tip pushes back along the floor, then lifts, curls
        // and reaches forward again. Splayed wide and flat when braced (which lowers the body), and
        // wrapped round the barrels while it clings to them.
        const spread = 0.28 * brace + 0.18 * aim + 0.3 * crouch + 0.15 * cradle * (1 - climb);
        const cy = Math.cos(this.yaw);
        const syw = Math.sin(this.yaw);
        const vx = this.vel.x * cy - this.vel.z * syw;
        const dl = Math.max(0.05, sp);
        const dx = sp > 0.05 ? vx / dl : 0;
        const dz = sp > 0.05 ? fwd / dl : 1;
        const amp = 0.11 * walk;
        let legH = 0;
        for (let i = 0; i < J.legs.length; i++) {
            const Lg = J.legs[i];
            const at = Lg.at;
            const ph = this.phase + (i % 2) * Math.PI + i * 0.4;
            const m = Math.sin(ph) * amp;
            const lift = Math.max(0, Math.cos(ph)) * walk;
            const rad = m * (dx * Math.sin(at) + dz * Math.cos(at));
            const tan = m * (dx * Math.cos(at) - dz * Math.sin(at));
            const wig = Math.sin(now * 2.3 + i * 1.3 + this.seed) * still;
            const a = this.curls[i];
            a[0] = TC.curl[0] + 0.45 * spread + rad * 2.2 - 0.3 * lift;
            a[1] = TC.curl[1] + 0.1 * spread + 0.2 * lift;
            a[2] = TC.curl[2] + 0.1 * spread + 0.45 * lift + 0.04 * wig;
            a[3] = TC.curl[3] + 0.25 * spread + 0.6 * lift + 0.08 * wig;
            let yaw = at + tan / 0.42;
            if (climb > 0.001) {
                // Fanned forward and curled up round the standing bundle, squirming.
                const q = Math.sin(now * 6 + i * 1.9) * 0.15;
                const W4 = [0.6, 1.3 + q, 2.0 - q, 2.6 + q];
                for (let k = 0; k < 4; k++) {
                    a[k] = hmLerp(a[k], W4[k], climb);
                }
                yaw = hmLerp(yaw, at * 0.35, climb);
            }
            legH = Math.max(legH, this.curlLeg(Lg, yaw, a));
        }
        J.hips.position.set(0.02 * Math.sin(this.phase * 2) * walk + 0.02 * Math.sin(now * 0.7 + this.seed) * still,
            legH + 0.04 - 0.025 * Math.max(0, jig), -0.08 * S.rec.x - 0.04 * aim);
        // Clinging to the standing barrels: hips up the bundle, hauling itself up as it reaches over.
        if (climb > 0.001) {
            const C = TC.climb;
            const haul = L ? TC.pull * hmBump(L.u, 0.6, 0.35) : 0;
            J.hips.position.lerp(_tcv.set(C[0], C[1] + haul + 0.02 * Math.sin(now * 5 + this.seed), C[2]), climb);
        }
        J.hips.rotation.set(0, 0, roll * 0.4);
        J.body.rotation.set(lean, twist, roll * 0.6);
        // Eyes: blinks, a squint while aiming and on each shot, wide in a panic, looking down at the
        // muzzle while loading, and darting toward a glance.
        let lid = 1 - 0.35 * aim - 0.15 * cradle + 0.3 * panic;
        if (Enemies.time < this.squintT) {
            lid = Math.min(lid, 0.45);
        }
        if (now - this.blinkT < 0.13) {
            lid = 0.1;
        }
        J.eyes.scale.set(1, ease('lid', lid, 30), 1);
        J.eyes.position.set(W.glance * 0.02, TC.eyeY, TC.eyeZ);
        // The head rides on the neck and takes most of the body's lean back out, so it keeps
        // looking at its target: up along the barrels while aiming, down at the breech while
        // loading, nodding with each squash, turning further into a glance. The floppy hat lags
        // behind on the springs.
        J.head.position.set(0, TC.neckY * sy, 0.02);
        const reach = L ? hmBump(L.u, 0.62, 0.3) : 0;
        J.head.rotation.set(-lean * 0.7 - 0.22 * aim + 0.3 * cradle * (1 - climb) - (0.25 + 0.35 * reach) * climb + 0.12 * jig + 0.03 * br * still,
            W.glance * 0.5 * still - 0.3 * toPouch, -roll * 0.3 - S.wob.x * 0.3);
        J.hat.rotation.set(TC.capTip - S.tip.x * 0.25 - 0.06 * jig, 0, -0.12 - S.wob.x * 0.3);
        for (let i = 0; i < 2; i++) {
            J.arms[i].sh.position.set((i ? -1 : 1) * TC.shX * sx, TC.shY * sy, TC.shZ);
        }

        // The mortar: on the shoulder (tilting up with the body to fire, levelled in a panic), or
        // stood upright on its breech in front of it to load (`standGun`). `el` is the barrels' angle
        // above level in the world; the body's lean is taken back out of it.
        const sh = TC.shoulder;
        let el = 0.2 + (elev - 0.2) * aim;
        el = hmLerp(el, 0.02, panic) + 0.5 * port;
        J.gun.position.set(sh[0] * sx, sh[1] * sy + 0.03 * S.gun.x, sh[2]);
        J.gun.rotation.set(-el - lean + S.gun.x * 0.35, 0.05, -roll * 0.5);
        J.gun.translateZ(-0.16 * S.rec.x + 0.38 * port);
        if (cradle > 0.001) {
            this.standGun(cradle);
        }
        J.drum.rotation.z = S.drum.x;
        J.pinion.rotation.z = -S.drum.x * TC.pinionRatio;
        J.breech.rotation.z = -1.9 * open;

        // Arms (two-bone IK in body space): left hand on the foregrip (on the barrels while
        // loading), right hand on the handle, or loading.
        this.pose();
        for (let i = 0; i < 2; i++) {
            const tgt = this.handTarget(i, a, L, cradle, climb, _tcv);
            const h = this.hands[i];
            if (!this.handsSet) {
                h.copy(tgt);
            } else {
                h.lerp(tgt, 1 - Math.exp(-(L ? 18 : 14) * dt));
            }
            const A = J.arms[i];
            solveTwoBone(A.sh.position, h, TC.upper, TC.fore, TC_POLE[i], _tcq, _tcq2);
            A.sh.quaternion.copy(_tcq);
            A.elb.quaternion.copy(_tcq2);
            A.wr.rotation.set(-0.3, 0, 0);
        }
        this.handsSet = true;
    }

    // Poses tentacle `Lg`: `yaw` round the belly, `a` each segment's angle out from straight down
    // (root to tip). Returns how far below its root the tip reaches.
    curlLeg(Lg, yaw, a) {
        Lg.root.rotation.set(-a[0], yaw, 0);
        let h = Math.cos(a[0]);
        for (let k = 1; k < 4; k++) {
            Lg.segs[k].rotation.set(a[k - 1] - a[k], 0, 0);
            h += Math.cos(a[k]);
        }
        return h * TC.seg;
    }

    // A point in the gun's space, in the body's space.
    gunToBody(x, y, z, out) {
        this.j.gun.localToWorld(out.set(x, y, z));
        return this.j.body.worldToLocal(out);
    }

    // The mortar's origin and turn while it stands on its breech (root space), worked back into the
    // body's space and blended in by `w`, so it stays planted on the floor while the body climbs.
    standGun(w) {
        const J = this.j;
        const S = this.spr;
        J.hips.updateMatrix();
        J.body.updateMatrix();
        _tcm.multiplyMatrices(J.hips.matrix, J.body.matrix).invert();
        const st = TC.stand;
        const lift = 4 * w * (1 - w) * 0.35;
        // Rolled a quarter turn about the barrels so its clean side (+x) faces the body and the
        // scope, rack and pinion face away.
        _tcq3.setFromEuler(_tce.set(-Math.PI / 2 + 0.05 + 0.03 * S.gun.x, 0, Math.PI / 2 + 0.04 * S.wob.x, 'YXZ'));
        _tcm2.compose(_tcv3.set(st[0], st[1] + lift, st[2]), _tcq3, _tcs.setScalar(TC.size)).premultiply(_tcm);
        _tcm2.decompose(_tcv3, _tcq3, _tcs);
        J.gun.position.lerp(_tcv3, w);
        J.gun.quaternion.slerp(_tcq3, w);
    }

    // Barrel `b`'s mouth, `lift` (gun units) beyond it, in body space.
    muzzleBody(b, lift, out) {
        const B = TC.barrel[clampN(b, 0, 2)];
        this.j.drum.localToWorld(out.set(B[0], B[1], TC.muzzle + lift));
        return this.j.body.worldToLocal(out);
    }

    handTarget(i, a, L, cradle, climb, out) {
        if (cradle > 0.5) {
            if (i === 1 && L && climb > 0.5) {
                return this.loadHand(Math.min(2, a.from + L.k), L.u, out);
            }
            // Hugging the bundle on the side facing it: low while it stands the mortar up, high
            // (hanging on) once it has climbed.
            return i === 0 ? this.gunToBody(0.21, -0.12, hmLerp(0.1, 1.02, climb), out)
                : this.gunToBody(0.21, 0.12, hmLerp(0.0, 0.86, climb), out);
        }
        if (i === 1 && a && a.name === 'panic' && a.hasty && a.t < this.hastyAt(a, 0.9)) {
            return this.hastyHand(a.t / this.hastyAt(a, 1), out);
        }
        const G = i ? TC.rg : TC.fg;
        return this.gunToBody(G[0], G[1], G[2], out);
    }

    // Where the right hand pulls a pod out of the backpack, in body space (it squashes with the
    // sac).
    packPoint(out) {
        const s = this.sac.scale;
        return out.set(TC.pods[0] * s.x, TC.pods[1] * s.y, TC.pods[2] * s.z);
    }

    // The right hand in a hasty reload (`u` 0..1): over the shoulder to the backpack for a pod, up
    // behind the open breech, shove it in (it goes in at 0.75), back to the handle.
    hastyHand(u, out) {
        const P = this.packPoint(_tcv2);
        const p = TC.port;
        const behind = this.gunToBody(p[0], p[1] + 0.16, p[2] - 0.32, _tcv3);
        if (u < 0.3) {
            out.copy(P);
            out.y -= 0.05 * Math.sin(Math.PI * clamp01((u - 0.12) / 0.18));
            return out;
        }
        if (u < 0.58) {
            return out.lerpVectors(P, behind, hmEase((u - 0.3) / 0.28));
        }
        const f = hmEase((u - 0.58) / 0.17);
        return this.gunToBody(p[0], p[1] + 0.16 * (1 - f), p[2] - 0.32 + 0.36 * f, out);
    }

    // The right hand while loading barrel `b` (0..1 through that pod as `u`), clinging to the
    // standing mortar: down to the pouch, grab a pod, up over the top of the barrel, stuff it down
    // the mouth (it drops in at TC_DROP), and back down for the next.
    loadHand(b, u, out) {
        const P = this.packPoint(_tcv2);
        const over = this.muzzleBody(b, 0.3, _tcv3);
        if (u < 0.22) {
            out.copy(P);
            out.y -= 0.04 * Math.sin(Math.PI * u / 0.22);
            return out;
        }
        if (u < 0.52) {
            const f = hmEase((u - 0.22) / 0.3);
            out.lerpVectors(P, over, f);
            // Swing out round the bundle rather than through it.
            out.x -= 0.18 * Math.sin(Math.PI * f);
            return out;
        }
        if (u < TC_DROP) {
            return this.muzzleBody(b, hmLerp(0.3, -0.06, hmEase((u - 0.52) / (TC_DROP - 0.52))), out);
        }
        this.muzzleBody(b, -0.06, out);
        return out.lerp(P, hmEase((u - TC_DROP) / (1 - TC_DROP)));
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
            from.set(e.pos.x + Math.sin(e.yaw) * 0.9, e.pos.y + 1.3, e.pos.z + Math.cos(e.yaw) * 0.9);
        }
        this.predict(T, 0.1, _tcv);
        const dir = _tcv.set(_tcv.x, T.pos.y + 1, _tcv.z).sub(from).normalize();
        EnemyShots.fire('tc-point', from, dir.multiplyScalar(C.speed), e, { blast: C, away: true });
    }
}

// ---- the def, and its shells (shared EnemyShots kinds) and optional landing marker (a Hazards kind)

const THUMPCAP_DEF = {
    name: 'Thumpcap',
    color: 0xd6ff5c,
    hp: CONFIG.thumpcap.hp,
    radius: 0.65,
    height: 1.5 * TC.scale,
    cull: 2.9 * TC.scale,   // frustum sphere radius (with the mortar, which reaches well past it)
    navRadius: 0.95,    // clearance its own nav grid keeps (room for the mortar)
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
        sight: 42,
        cone: 1.35,
        near: 7,
        spotGain: 3,
        eye: 1.18 * TC.scale,   // eye height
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
            m.quaternion.multiply(_tcq.setFromAxisAngle(Z, p.t * 9));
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
            GroundFX.spawnDecal(pt, fl.color, big ? 3.2 : 2.3, fl.box, TC_GLOW);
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
        radius: 0.23, spin: 0, life: 7, gravity: C.shell.gravity,
        mesh: () => ThumpcapKit.shellMesh(1.2),
        trail: trail(24, 1.15),
        burst: burst(C.blast.radius, false),
        hit(p, at, who) {
            blast(p, at, who, C.blast);
        }
    });
    EnemyShots.register('tc-heavy', {
        radius: 0.39, spin: 0, life: 7, gravity: C.shell.gravity,
        mesh: () => ThumpcapKit.shellMesh(1.9),
        trail: trail(34, 1.8),
        burst: burst(C.heavy.radius, true),
        hit(p, at, who) {
            blast(p, at, who, C.heavy);
        }
    });
    EnemyShots.register('tc-point', {
        radius: 0.3, spin: 0, life: 2, gravity: 0.15,
        mesh: () => ThumpcapKit.shellMesh(1.25),
        trail: trail(30, 1.25),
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
