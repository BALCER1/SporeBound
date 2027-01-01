// The start room: a looters' hideout in an old mine. You wake beside the minecart you crashed in, pick your weapons
// (js/loadout.js: what is on offer, taking and putting back) and leave through the mine station behind the broken
// wall, on a cart that climbs a track into the dark (`MineCart`, which stands in for the room's door).
//
// Looks only, and cheap: everything that never moves is one mesh per material (`HideoutKit`), textured with 64 px
// tiles (media/start: rock, dirt, wood, iron, gravel, paint, 32 px a metre)
// or hand-drawn pictures, a file each in media/start/draw (`Hideout.DRAWN`,
// `Hideout.POSES`). There are no lamps: the light of the fire, the lanterns and the coloured
// bulbs is worked out once per corner when the room is built and kept in the vertex colours. What glows on top is
// points and pictures. Every client builds the same room (its own random stream, not the world's).
const Hideout = {
    // The hand-drawn pictures, a file each (media/start/draw/<name>.png, any size of the same shape). They are put together
    // on one sheet of 256 x `TALL` when a run starts: x, y, width, height there, 8 pixels of the file each and mostly 64 to a metre.
    // The last one, if any, is the colour under what must not have holes. Planks, rods and logs are 3D and wear theirs
    // (`stick`, `drum`). The arrow over the weapons and the chain (a tile) are files of their own, arrow.png and chain.png,
    // as are the fire (four drawings side by side) and all that is written: sign-*, name-<weapon> and line-*.
    DRAWN: {
        'mushrooms': [0, 0, 68, 72], 'poster-map': [69, 0, 88, 64], 'shirt': [158, 0, 56, 56], 'long-johns': [215, 0, 36, 68],
        'crate-1': [0, 73, 48, 48, '#5f4c42'], 'crate-2': [49, 73, 48, 48, '#5f4c42'], 'crate-top': [98, 73, 48, 48, '#5f4c42'],
        'mushrooms-small': [147, 73, 52, 32], 'photo': [200, 73, 28, 36],
        'suitcase': [0, 122, 56, 36, '#6e3f33'], 'sign-up': [57, 122, 60, 32], 'socks': [118, 122, 32, 28],
        'jars': [0, 159, 120, 28], 'tins': [121, 159, 128, 24],
        'boards': [0, 188, 138, 54], 'name-sign': [151, 122, 80, 20], 'sack-1': [188, 188, 32, 36], 'sack-2': [221, 188, 32, 36],
        'boots': [188, 225, 36, 28], 'radio': [225, 225, 28, 18, '#000000'],
        'blanket': [139, 188, 48, 54, '#1e2c28'], 'pillow': [228, 73, 28, 14, '#463e38'], 'mattress': [151, 143, 48, 14, '#422e22'],
        'plank': [0, 243, 80, 12, '#301e18'], 'rod': [81, 243, 56, 8, '#1e2028'], 'log': [139, 243, 48, 12, '#301e18'], 'log-end': [232, 122, 16, 16, '#301e18'],
        'shovel': [0, 257, 14, 46], 'barrel': [15, 257, 48, 36, '#301e18'], 'barrel-end': [15, 294, 20, 20, '#301e18'],
        'fuel-can-1': [64, 257, 24, 32, '#1e2028'], 'fuel-can-2': [89, 257, 24, 32, '#1e2028'], 'can-top': [64, 290, 24, 8],
        'generator': [114, 257, 40, 32, '#1e2028'], 'gen-tank': [114, 290, 48, 14, '#1e2028'], 'alternator': [155, 257, 32, 20, '#1e2028'],
        'alternator-end': [188, 257, 16, 16, '#1e2028'], 'lantern': [205, 257, 16, 26, '#1e2028'], 'lantern-cap': [89, 290, 24, 8, '#1e2028'],
        'lamp-shade': [64, 299, 48, 16, '#1e2028'], 'lamp-shade-end': [36, 294, 16, 16, '#1e2028'], 'bucket': [222, 257, 28, 27], 'pot': [222, 285, 32, 28],
        'buffer': [0, 321, 80, 54, '#301e18'], 'winch-base': [0, 376, 56, 8, '#1e2028'], 'winch-wheel': [81, 321, 40, 40],
        'winch-motor': [122, 321, 40, 36, '#1e2028'], 'vice': [163, 321, 40, 36], 'nail-tin': [204, 321, 20, 24], 'pickaxe': [225, 321, 30, 42],
        'cart-logo': [163, 364, 24, 19], 'stone': [189, 364, 28, 19, '#1e1a20'], 'tin-sheet': [0, 385, 64, 44], 'cart-wheel': [65, 385, 32, 32],
        'brace': [98, 385, 40, 32, '#1e2028'], 'snacks': [139, 385, 64, 22],
        'hoist-beam': [204, 385, 48, 12, '#1e2028'], 'hoist': [204, 398, 26, 26, '#1e2028'], 'hoist-chain': [231, 398, 8, 34], 'hoist-hook': [240, 398, 16, 22]
    },
    TALL: 432,
    // The man by the fire, a file for each pose (man-<pose>.png), and how big one is in the room, in metres.
    POSES: ['sit', 'cook', 'talk-1', 'talk-2', 'wave-1', 'wave-2'],
    // The order they go through while he talks.
    TALK: ['talk-1', 'talk-2', 'sit', 'talk-1', 'sit', 'talk-2'],
    POSE: [1.68, 2.1],
    BULBS: [0xff7a62, 0xffc05e, 0x86d99a, 0x7fb4ff, 0xf08fd0],
    WARM: 0xffc98a,
    LINES: 19,        // what he says: line-01.png to line-19.png, the bubble with its text (and line-cart.png)
    // Where the weapons are: the middle of the picture, the way it faces, and where one stands. All five are shown the same
    // way: on the painted boards, `SIGN` below it the name, `PICK` above it the arrow. Only what stands under them differs.
    SPOTS: [
        { at: [-5.3, 2.02, 0.34], yaw: 0, stand: [-5.2, 1.9] },
        { at: [-3.15, 2.02, 0.34], yaw: 0, stand: [-3.15, 1.9] },
        { at: [3.15, 2.02, 0.34], yaw: 0, stand: [3.15, 1.9] },
        { at: [5.3, 2.02, 0.34], yaw: 0, stand: [5.2, 1.9] },
        { at: [-6.4, 2.02, 3.9], yaw: Math.PI / 2, stand: [-5, 3.9] }
    ],
    SIGN: 0.76,
    PICK: 0.92,
    // Lanterns on brackets: place, and the way the bracket goes back to the wall (x, z).
    LANTERNS: [[-4.22, 3.02, 0.95, 0, -1], [4.22, 3.02, 0.95, 0, -1], [-5.95, 3.02, 5, -1, 0], [-0.2, 2.45, 10.15, 0, 1]],
    FIRE: [3.1, 6],
    // Glowing mushrooms where it is damp: x, y, z, the way they face, size (under 1: the small ones). Away from the weapons.
    SHROOMS: [[-5, 0, 10.05, 2.7, 1.25], [-3.35, 0.95, 10.75, 3, 0.8], [1.05, 0, 10.3, 3.2, 0.9], [3.6, 0, 10.2, 3.3, 1.15], [-6.05, 0, 8.6, 1.8, 1],
        [6.35, 0, 1.55, -1.1, 1.1], [-6.3, 0, 1.5, 1.1, 1.2], [-6.35, 0, 5, 1.6, 0.8], [2.6, 0, -10, -0.2, 1.5], [1.75, 0, -9.7, 0.4, 0.9],
        [-2.7, 0, -10, 0.2, 1.35], [3.75, 0, -9, -1.2, 1], [-3.7, 0, -5.9, 1.4, 0.9], [3.7, 0, -5.9, -1.4, 1.1],
        [-1.4, 2.75, -13.4, 0.35, 0.8], [1.35, 3.95, -16.7, -0.35, 1], [-1.35, 5.4, -20, 0.35, 1]],
    HUNG: [[-1.2, 4.7, 2.3], [2.6, 4.3, 8.7]],   // the tin lamps under the roof
    MAN: [4.35, 6.75],
    W: 7,
    L: 11,
    H: 7.6,
    // The two halls and the tunnel are half round: radius, and the upright part below the curve.
    DEN: [7.1, 0.5],
    SHAFT: [4.4, 1.2],
    BORE: [1.8, 1.5],
    HOLE: [1.7, 1.7],   // in the broken wall between the halls, at z
    WALL: -1,
    CAVE: [1.6, 1.3, 0, -2.4],              // the blocked tunnel in the back wall: radius, upright part, feet, middle
    RIBS: [8.7, 5.5, 2.3, -0.1],            // the arches that hold the hideout up
    SHAFT_RIBS: [-2.4, -5.4, -8.4],
    tex: {},

    texture(name) {
        if (!this.tex[name] && (name === 'drawn' || name === 'man')) {
            this.tex[name] = name === 'man' ? this.gather(512 * this.POSES.length, 640, this.POSES.map((n, i) => ['man-' + n, i * 512, 0, 512, 640])) :
                this.gather(2048, this.TALL * 8, Object.entries(this.DRAWN).map(([n, [x, y, w, h, under]]) => [n, x * 8, y * 8, w * 8, h * 8, under]));
        }
        if (!this.tex[name]) {
            const t = new THREE.TextureLoader().load('media/start/' + name + '.png', x => renderer.initTexture(x));
            if (name.startsWith('draw/')) {
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
                return (this.tex[name] = t);
            }
            t.magFilter = THREE.NearestFilter;
            if (['rock', 'dirt', 'wood', 'iron', 'gravel', 'paint'].includes(name)) {
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
            } else {
                t.minFilter = THREE.NearestFilter;
                if (name === 'glow') {
                    t.magFilter = THREE.LinearFilter;
                }
                t.generateMipmaps = false;
            }
            this.tex[name] = t;
        }
        return this.tex[name];
    },

    // One texture out of many drawings, each [name, x, y, width, height, colour under it, repaint]. A name with a folder is a
    // path under media/. Half the size on Low. Bright pink (#ff00ff) counts as see-through, for a painting program that cannot
    // leave a background empty. `repaint(data)` may change the pixels (the treasure cave's other colours).
    gather(w, h, list) {
        const k = DETAIL.enemies === 'potato' ? 0.5 : 1;
        const c = document.createElement('canvas');
        c.width = w * k;
        c.height = h * k;
        const g = c.getContext('2d', { willReadFrequently: true });
        const t = new THREE.CanvasTexture(c);
        const files = {};
        const file = name => files[name] || (files[name] = new Promise(done => {
            const img = new Image();
            img.onerror = () => done(null);
            img.onload = () => done(img);
            img.src = 'media/' + (name.includes('/') ? name : 'start/draw/' + name) + '.png';
        }));
        Promise.all(list.map(([name, ...at]) => file(name).then(img => {
            if (img) {
                const [px, py, pw, ph] = at.slice(0, 4).map(v => v * k);
                g.drawImage(img, px, py, pw, ph);
                const d = g.getImageData(px, py, pw, ph);
                for (let i = 0; i < d.data.length; i += 4) {
                    if (d.data[i] > 235 && d.data[i + 1] < 40 && d.data[i + 2] > 235) {
                        d.data[i + 3] = 0;
                    }
                }
                if (at[5]) {
                    at[5](d.data);
                }
                g.putImageData(d, px, py);
                if (at[4]) {
                    g.globalCompositeOperation = 'destination-over';
                    g.fillStyle = at[4];
                    g.fillRect(px, py, pw, ph);
                    g.globalCompositeOperation = 'source-over';
                }
            }
        }))).then(() => {
            t.needsUpdate = true;
            renderer.initTexture(t);
        });
        return t;
    },

    // Called when a run starts, so the pictures are here before the room is.
    preload() {
        ['rock', 'dirt', 'wood', 'iron', 'gravel', 'paint', 'draw/chain', 'drawn', 'man', 'draw/fire', 'glow', 'bulb', 'draw/arrow', 'draw/sign-take-2', 'draw/sign-take-1', 'draw/sign-cart', 'draw/name-taken', 'draw/line-cart'].forEach(n => this.texture(n));
        Sfx.preload(['man-talk', 'hk-chains', 'hk-logroll', 'cart-catch', 'cart-clack', 'music-mushrooms']);
    },

    // ------------------------------------------------------------------ building

    build(b) {
        const { W, L, H, LOW, WALL } = this;
        const k = new HideoutKit(b, this.lights());
        this.k = k;
        this.lamps = [];
        this.bulbs = [];
        // Floors, the two vaults, the round hole between them, and the walls that close the ends.
        const { DEN, SHAFT, BORE, HOLE } = this;
        const R = { warp: 0.34, seg: 1.35 };
        const deep = ([rad, knee], more = 0) => [rad + more, knee + 0.5, -0.5];        // its feet under the floor
        k.box('dirt', 0, -0.56, (L + WALL) / 2, W * 2 + 2, 0.5, L - WALL + 2, { faces: '^', warp: 0.09, seg: 1.6 });
        k.box('dirt', 0, -0.56, (WALL - L) / 2, SHAFT[0] * 2 + 1, 0.5, L + WALL + 1, { faces: '^', warp: 0.09, seg: 1.6 });
        k.ray(0, -0.5, 0, W * 2, 0.5, L * 2, 0x5b4f45);
        k.vault('rock', L + 0.6, WALL - 0.3, deep(DEN), R);
        k.vault('rock', WALL, -L - 0.6, deep(SHAFT), R);
        k.vault('rock', WALL + 0.5, WALL - 0.5, deep(HOLE), { warp: 0.12, seg: 1.2 });
        const end = Object.assign({}, R, { warp: 0.35 });
        const { CAVE } = this;
        const cave = [CAVE[0], CAVE[1] + 0.5, -0.5, CAVE[3]];
        k.gable('rock', L, -1, deep(DEN, 0.6), cave, end);
        k.vault('rock', L + 2.4, L - 0.1, cave, { warp: 0.12, seg: 1.2 });
        k.gable('rock', WALL + 0.5, 1, deep(DEN, 0.6), deep(HOLE, 0.08), end);
        k.gable('rock', WALL - 0.5, -1, deep(SHAFT, 0.6), deep(HOLE, 0.08), end);
        const mouth = MineCart.height(-L);
        k.gable('rock', -L, 1, deep(SHAFT, 0.6), [BORE[0] + 0.1, BORE[1] + 0.4, mouth - 0.4], end);
        k.box('rock', 0, -0.5, -L - 0.56, 9.6, mouth + 0.2, 1, { faces: '+^', warp: 0.35, seg: 1.35 });

        // What stops the player follows the curve in steps, in front of the rock, which bulges up to `warp` into the room.
        for (const [[rad, knee], z0, z1, steps] of [[DEN, WALL, L, [2.3, 3.8, 5.2]], [SHAFT, -L, WALL, [2.6, 4, 5]]]) {
            steps.forEach((top, i) => {
                const x = Math.sqrt(rad * rad - (top - knee) ** 2) - 0.45;
                const low = i ? steps[i - 1] : 0;
                for (const side of [-1, 1]) {
                    b.solid(side * (x + 1.5), low, (z0 + z1) / 2, 3, (i === 2 ? H : top) - low, z1 - z0);
                }
            });
        }
        for (const side of [-1, 1]) {
            b.solid(side * (W + HOLE[0]) / 2, 0, WALL, W - HOLE[0], H, 1.7);
        }
        b.solid(0, 3, WALL, HOLE[0] * 2, H - 3, 1);
        b.solid(0, 0, L - 0.1, W * 2, H, 1);
        b.solid(0, 0, -L + 0.1, SHAFT[0] * 2, H, 1);

        this.timber(k);
        this.track(k);
        this.winch(k);
        this.places(k);
        this.junk(k);
        this.strings(k);
        k.finish();

        const cart = this.cart();
        b.door = new MineCart(b, cart, this.lift(b));
        k.solid(0, 0, MineCart.Z, 1.5, 1.15, 2.4, 0xb88a2a);
        b.solid(0, 0, -8.8, 2, H, 4.2);          // the track is not a way up on foot
        this.glow(b);
        this.folk(b);
        b.spawn = { x: 0, z: 9, yaw: 0 };
        b.bounds = { W, L, H };
        b.background = 0x0c0a0f;
        b.fog = new THREE.Fog(b.background, 12, 52);
        this.k = null;
    },

    // x, y, z, reach, strength, colour.
    lights() {
        const list = [[this.FIRE[0], 1, this.FIRE[1], 4.6, 1.35, 0xff9147]];
        const lamp = (x, y, z, r = 3.4, s = 1.05) => list.push([x, y, z, r, s, this.WARM]);
        for (const [x, y, z] of this.LANTERNS) {
            lamp(x, y, z, 3, 1.35);
        }
        for (const [x, y, z] of this.HUNG) {
            lamp(x, y - 0.1, z, 4.2, 0.7);
        }
        lamp(-2.4, 3, -5.4, 3.8, 1.3);
        lamp(2.4, 3, -8.4, 3.8, 1.2);
        for (let z = -14; z > -38; z -= 5.5) {
            lamp(this.side(z), MineCart.height(z) + 2.5, z, 2.6, 1);
        }
        for (const [x, y, z, , s] of this.SHROOMS) {
            list.push([x * 0.94, y + 0.75, z > 9 ? z - 0.4 : z, 1.05 + s * 0.4, 1.3, 0x2f7dff]);
        }
        // The coloured bulbs near the walls and the ceiling leave a little of their colour there.
        return list.map(([x, y, z, r, s, c]) => ({ at: new THREE.Vector3(x, y, z), r, s, c: new THREE.Color(c) }));
    },

    // The tunnel's lanterns hang left and right in turn.
    side(z) {
        return Math.round((z + 14) / 5.5) % 2 ? 1.1 : -1.1;
    },

    // A lantern hanging on a hook, with its glow.
    lantern(k, x, y, z) {
        const ry = Math.sin(x * 3 + z) * 0.4;          // no two hang the same way
        k.block(this.DRAWN.lantern, x, y - 0.2, z, 0.21, 0.37, 0.21, { ry, mat: 'drawn', full: '><+-', own: 1.15 });
        k.drum('drawn', x, y + 0.22, z, 0.19, 0.05, 0.1, { ry: ry + Math.PI / 4, sides: 4, pic: 'lantern-cap', up: true, round: 1 });
        k.drum('drawn', x, y - 0.215, z, 0.155, 0.172, 0.05, { ry: ry + Math.PI / 4, sides: 4, pic: 'lantern-cap', up: true, round: 1 });
        k.box('iron', x, y + 0.2, z, 0.03, 0.35, 0.03, { faces: '><+-' });
        this.lamps.push([x, y, z]);
    },

    // A wooden box with the drawn sides (`kind` 1 or 2) and lid.
    crate(k, x, y, z, s, yaw = 0, kind = 1) {
        k.block(this.DRAWN['crate-' + kind], x, y, z, s, s, s, { ry: yaw, mat: 'drawn', full: '><+-^', top: this.DRAWN['crate-top'] });
    },

    // A barrel, widest in the middle.
    barrel(k, x, z, r, h) {
        const ry = x + z;
        k.drum('drawn', x, h / 4, z, r * 0.86, r, h / 2, { ry, sides: 8, pic: 'barrel', up: true, round: 2, part: [0, 0.5] });
        k.drum('drawn', x, h * 0.75, z, r, r * 0.86, h / 2, { ry, sides: 8, pic: 'barrel', up: true, round: 2, part: [0.5, 1] });
    },

    // A place on the inside of a rib of the hideout (`a` in degrees, 0 right, 90 the top), for what hangs there.
    on(z, a, r = this.DEN[0] - 0.6) {
        a *= Math.PI / 180;
        return [Math.cos(a) * r, this.DEN[1] + Math.sin(a) * r, z];
    },

    // What holds the halls up: timber arches with iron bands, long beams behind them, sheets of tin patching the roof;
    // the frames of the hole and the tunnel; a hoist on a rail with the wreck on its chain; and the lamps.
    timber(k) {
        const { DEN, SHAFT, BORE, HOLE, WALL, L } = this;
        const low = DETAIL.enemies === 'potato';
        const n = low ? 9 : 14;
        const rib = (z, [r, knee], w, t, joints) => {
            k.arch('wood', z, [r, knee, 0], { w, t, n, tint: 0xe6d8cc });
            for (const a of joints) {
                k.brace(z, [r - t, knee, 0], w + 0.07, t, n, a);
            }
        };
        this.RIBS.forEach(z => rib(z, [DEN[0] - 0.08, DEN[1]], 0.4, 0.42, [0.02, 0.21, 0.4, 0.6, 0.79, 0.98]));
        this.SHAFT_RIBS.forEach(z => rib(z, [SHAFT[0] - 0.06, SHAFT[1]], 0.32, 0.38, [0.2, 0.5, 0.8]));
        for (const [z, y] of [[WALL + 0.62, 0], [WALL - 0.62, 0], [-L + 0.42, MineCart.height(-L) - 0.35]]) {
            const [r, knee] = y ? [BORE[0] + 0.2, BORE[1] + 0.35] : [HOLE[0] + 0.3, HOLE[1]];
            k.arch('wood', z, [r, knee, y], { w: 0.34, t: 0.36, n: 10 });
        }
        for (const a of low ? [57.5, 90, 122.5] : [26, 57.5, 90, 122.5, 154]) {
            const [x, y] = this.on(0, a, DEN[0] - 0.4);
            k.box('wood', x, y - 0.1, (L + WALL) / 2, 0.22, 0.2, L - WALL, { rz: (a - 90) * Math.PI / 180, faces: '_><', seg: 1.7, tint: 0xc2b2a6 });
        }
        for (const [z, a, turn] of [[7.3, 0.31, 0], [3.8, 0.43, 1], [1, 0.72, 0]]) {
            k.sheet(z, [DEN[0] - 0.42, DEN[1], 0], a, turn);
        }
        k.sheet(-6.9, [SHAFT[0] - 0.36, SHAFT[1], 0], 0.68, 0);

        // Lamps: a tin shade on a rod from the ridge; lanterns over the weapons, in the station.
        for (const [x, y, z] of this.HUNG) {
            k.drum('drawn', x, y + 0.14, z, 0.46, 0.1, 0.26, { sides: 8, pic: 'lamp-shade', up: true, round: 2 });
            k.box('wood', x, y - 0.1, z, 0.15, 0.13, 0.15, { flat: 0xffdf9a, faces: '><+-_' });
            k.box('iron', x, y + 0.26, z, 0.04, this.on(z, Math.acos(x / 6.5) * 180 / Math.PI)[1] - y - 0.2, 0.04, { faces: '><+-', seg: 9 });
            this.lamps.push([x, y, z]);
        }
        for (const [x, y, z, dx, dz] of this.LANTERNS) {
            this.lantern(k, x, y, z);
            k.box('wood', x + dx * 0.45, y + 0.52, z + dz * 0.6, dx ? 1.2 : 0.1, 0.1, dz ? 1.5 : 0.1, {});
        }
        for (const [x, z] of [[-2.4, -5.4], [2.4, -8.4]]) {
            this.lantern(k, x, 3, z);
            k.box('iron', x, 3.5, z, 0.03, 1, 0.03, { faces: '><+-' });
        }

        // The hoist: a rail under the ribs, a block that runs on it, and the chain down to the wreck.
        const [x, y] = [-4.4, 4.95];
        for (let z = 0.6; z < 9; z += 1.55) {
            k.stick('hoist-beam', x, y, z, 0.2, 0.26, 1.55, {});
        }
        k.block(this.DRAWN.hoist, x, y - 0.34, 8.2, 0.36, 0.36, 0.42, { mat: 'drawn', full: '><+-_' });
        // Two chains, each of two crossed strips, a few links at a time.
        const [sx, sy, sw, sh] = this.DRAWN['hoist-chain'];
        const white = new THREE.Color(0xffffff);
        const [top, parts] = [y - 0.32, 4];
        const len = (top - 2.14) / parts;
        for (const side of [-1, 1]) {
            for (const turn of [0.4, 0.4 + Math.PI / 2]) {
                const [dx, dz] = [Math.cos(turn) * 0.075, Math.sin(turn) * 0.075];
                for (let i = 0; i < parts; i++) {
                    k.weave('drawn', 1, 1, (u, v) => new THREE.Vector3(x + side * 0.1 + (u * 2 - 1) * dx, top - (i + 1 - v) * len, 8.2 + (u * 2 - 1) * dz),
                        (u, v) => HideoutKit.spot('drawn', sx + u * sw, sy + sh - v * sh), white, { both: true });
                }
            }
        }
        // The hook: three cuts of it side by side make it thick.
        for (const i of [-1, 0, 1]) {
            k.flat(this.DRAWN['hoist-hook'], x + i * 0.02, 1.52, 8.2 - i * 0.02, 2.35, { mat: 'drawn', s: 1, tint: i ? 0xffffff : 0x55524e });
        }
    },

    // Sleepers and rails, the trestle under the climb, and the tunnel. Everything follows `MineCart.height`.
    track(k) {
        const at = MineCart.height;
        // Each rail is one strip over the whole way: separate pieces would cut into each other at every joint.
        const zs = [-3.125, -4.3];
        for (let z = MineCart.BEND + 1.6; z > MineCart.BEND - 2; z -= 0.3) {
            zs.push(z);
        }
        while (zs[zs.length - 1] > -37) {
            zs.push(zs[zs.length - 1] - 1.6);
        }
        const edge = [[-0.04, 0.06], [-0.04, 0.16], [0.04, 0.16], [0.04, 0.06], [-0.04, 0.06]];
        const steel = new THREE.Color(0xd8d4cf);
        for (const x of [-0.5, 0.5]) {
            k.weave('iron', 4, zs.length - 1, (i, j) => new THREE.Vector3(x + edge[i][0], at(zs[j]) + edge[i][1], zs[j]), (i, j) => [i * 0.05, zs[j] / 2], steel, {});
        }
        for (let z = -3.5, i = 0; z > -38; z -= 0.75, i++) {
            k.box('wood', 0, at(z) - 0.02, z, 1.5, 0.1, 0.24, { ry: Math.sin(i * 7) * 0.05, rx: MineCart.tilt(z), tint: 0xc8b8a8, faces: z < MineCart.BEND && z > -12 ? '><+-^_' : '><+-^' });
        }
        k.block(this.DRAWN.buffer, 0, 0, -3.1, 1.7, 0.45, 0.24, { ry: 0.03, mat: 'drawn', wrap: true, ends: this.DRAWN['log-end'] });      // buffer stop
        // The signal's post (its light: `folk`).
        k.box('wood', 1.75, 0, -6.6, 0.16, 1.9, 0.16, {});
        k.box('iron', 1.75, 1.88, -6.6, 0.3, 0.34, 0.2, {});
        k.solid(1.75, 0, -6.6, 0.25, 2.2, 0.25);
        for (let z = -8.4; z > -11; z -= 1.2) {
            for (const s of [-1, 1]) {
                k.box('wood', s * 0.72, 0, z, 0.22, at(z), 0.22, {});
            }
            k.box('wood', 0, at(z) * 0.4, z, 0.1, 0.16, 1.7, { ry: Math.PI / 2, rx: 0.35 });
        }
        // The tunnel is a straight vault, sheared to the slope.
        const lean = new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, -MineCart.SLOPE, MineCart.SLOPE * MineCart.BEND, 0, 0, 1, 0, 0, 0, 0, 1);
        const { BORE } = this;
        k.vault('rock', -10.5, -38.4, [BORE[0], BORE[1] + 0.4, -0.4], { warp: 0.2, seg: 1.5, long: 2.3, m: lean });
        k.box('rock', 0, -0.7, -24.6, 4, 0.5, 27.4, { faces: '^', warp: 0.3, seg: 2, m: lean });
        for (let z = -12.6; z > -38; z -= 2.75) {
            k.arch('wood', z, [BORE[0] - 0.05, BORE[1], at(z) - 0.3], { w: 0.24, t: 0.24, n: 7 });
        }
        for (let z = -14; z > -38; z -= 5.5) {
            this.lantern(k, this.side(z), at(z) + 2.5, z);
        }
        this.cave(k);
        this.tub(k, new THREE.Matrix4().compose(new THREE.Vector3(-4.6, 0.72, 8.3),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0.5, -1.25)), new THREE.Vector3(1, 1, 1)), 0.09);
        k.solid(-4.6, 0, 8.3, 1.8, 1.3, 1.9, 0xb88a2a);
    },

    // The tunnel the wreck came out of, full of gravel that ran out into the hall: the frame round its mouth, the slope,
    // stones that rolled off it, a prop it broke, and the rails that come out from under it.
    cave(k) {
        const { CAVE, L } = this;
        const cx = CAVE[3];
        k.arch('wood', L - 0.2, [CAVE[0] + 0.24, CAVE[1], 0, cx], { w: 0.38, t: 0.36, n: 10 });
        k.arch('wood', L + 1.1, [CAVE[0] - 0.02, CAVE[1], 0, cx], { w: 0.26, t: 0.26, n: 8 });
        const n = DETAIL.enemies === 'potato' ? 8 : 12;
        const [half, reach, top, z0] = [CAVE[0] - 0.12, 1.75, 1.35, L - 0.05];
        const dome = u => -0.22 * u * u;
        const white = new THREE.Color(0xffffff);
        const o = { warp: 0.16 };
        // In front of the mouth it fans out, inside it climbs to the roof. Both share the line across the mouth.
        k.weave('gravel', n, 4, (i, j) => {
            const [u, v] = [Math.cos(i / n * Math.PI), Math.sin(i / n * Math.PI)];
            const d = (1 - j / 4) * reach;
            return k.push(new THREE.Vector3(cx + u * (half + d), j ? (top + dome(u)) * Math.pow(j / 4, 1.15) : -0.12, z0 - v * d), j ? o.warp : 0);
        }, (i, j) => {
            const [u, v] = [Math.cos(i / n * Math.PI), Math.sin(i / n * Math.PI)];
            const d = (1 - j / 4) * reach;
            return [u * (half + d) * 0.8, (v * d + Math.abs(u) * (1 - j / 4) * 0.6) * 0.95];
        }, white, o);
        k.weave('gravel', n, 3, (i, j) => {
            const u = Math.cos(i / n * Math.PI);
            return k.push(new THREE.Vector3(cx + u * half, top + dome(u) + j * 0.62, z0 + j * 0.62), o.warp);
        }, (i, j) => [Math.cos(i / n * Math.PI) * half * 0.8, -j * 0.7], white, o);
        k.solid(cx, 0, L - 0.7, 3.6, 3, 1.5, 0x5f5b60);

        for (const [x, y, z, s] of [[1.75, 0.28, 10.1, 0.42], [-1.65, 0.3, 10.2, 0.5], [-0.4, 0.62, 10.3, 0.34], [0.55, 1, 10.7, 0.3], [-0.6, 1.75, 11.5, 0.4],
            [2.4, -0.03, 9.75, 0.26], [1.15, -0.03, 8.95, 0.2], [-1.25, -0.02, 9.25, 0.24], [0.75, 0, 9.05, 0.13], [-2.65, -0.03, 9.7, 0.3]]) {
            k.box('rock', cx + x, y, z, s * 1.2, s, s, { ry: x * 5, rx: 0.25, rz: z - 10, warp: 0.1 });
        }
        k.stick('plank', cx - 0.95, 1.08, 10.35, 0.24, 0.24, 2.3, { rx: -0.93, ry: 0.75 });
        for (const s of [-1, 1]) {
            k.stick('rod', cx + s * 0.5, s > 0 ? 0.083 : 0.142, 8.85, 0.08, 0.1, 2.2, { rx: s > 0 ? 0 : -0.05, ry: s > 0 ? -0.03 : -0.16 });
        }
        for (const [z, ry] of [[9.1, 0.04], [8.4, -0.12], [7.85, 0.3]]) {
            k.stick('plank', cx, -0.02, z, 0.24, 0.1, 1.5, { ry: ry + Math.PI / 2 });
        }
    },

    // A minecart standing on y 0, its front to -z: a hopper of yellow plate with ribs and a steel floor, on a steel frame
    // with striped bumpers and couplings. `dent`: how far its corners are knocked about. The painted parts say which
    // part of paint.png they show (`at`): the plate, or the stripes at its foot.
    tub(k, m, dent = 0) {
        const PLATE = 0.53;
        const paint = (x, y, z, w, h, d, u, v, o) => k.box('paint', x, y, z, w, h, d, Object.assign({ m, warp: dent, at: [u, v] }, o));
        const iron = (x, y, z, w, h, d, o) => k.box('iron', x, y, z, w, h, d, Object.assign({ m, warp: dent }, o));
        for (const s of [-1, 1]) {
            const [out, back] = s > 0 ? ['>', '<'] : ['<', '>'];
            const rz = -s * 0.13;
            paint(s * 0.66, 0.36, 0, 0.07, 0.82, 1.8, 0, PLATE, { rz, faces: out + '+-^_' });
            for (const z of [-0.45, 0.45]) {
                paint(s * 0.66, 0.36, z, 0.07, 0.82, 0.9, 0, 0.5, { rz, faces: back + '^', tint: 0xa89c8c });
            }
            for (const z of [-0.62, 0.02, 0.62]) {
                paint(s * 0.715, 0.35, z, 0.08, 0.8, 0.1, 0.3, 0.3, { rz, faces: out + '+-_', tint: 0xe6dccb });
            }
            // The plates lean outward, so they part toward the top: a post closes each corner.
            for (const t of [-1, 1]) {
                paint(s * 0.67, 0.35, t * 0.89, 0.13, 0.8, 0.13, 0.3, 0.3, { rz, rx: t * 0.13, tint: 0xe6dccb });
            }
            const [front, rear] = s > 0 ? ['+', '-'] : ['-', '+'];
            paint(0, 0.36, s * 0.88, 1.28, 0.82, 0.07, 0, PLATE, { rx: s * 0.13, faces: front + '^_' });
            paint(0, 0.36, s * 0.88, 1.28, 0.82, 0.07, 0, 0.5, { rx: s * 0.13, faces: rear, tint: 0xa89c8c });
            // The rim, the frame, bumpers and couplings.
            paint(s * 0.76, 1.12, 0, 0.14, 0.12, 2.06, 0, 0.32, {});
            paint(0, 1.12, s * 1, 1.4, 0.12, 0.14, 0.4, 0.32, {});
            iron(s * 0.45, 0.17, 0, 0.12, 0.17, 2.1, { tint: 0x8a8682 });
            paint(0, 0.16, s * 1.09, 1.24, 0.22, 0.12, 0, 0, {});
            iron(0, 0.2, s * 1.2, 0.2, 0.12, 0.14, { tint: 0x8a8682 });
            for (const z of [-0.55, 0.55]) {
                k.drum('iron', s * 0.5, 0.21, z, 0.22, 0.2, 0.1, { m, rz: Math.PI / 2, sides: 8, tint: 0x9a9692 });
            }
        }
        iron(0, 0.3, 0, 1.24, 0.08, 1.74, { tint: 0x9a948c });
        // On both sides the drawn wheels, and an old painted mushroom across plate, rib and plate.
        const [lx, ly, lw, lh] = this.DRAWN['cart-logo'];
        const white = new THREE.Color(0xffffff);
        for (const s of [-1, 1]) {
            for (const z of [-0.55, 0.55]) {
                k.flat(this.DRAWN['cart-wheel'], s * 0.558, 0, z, s * Math.PI / 2, { mat: 'drawn', s: 0.42, m });
            }
            const M = k.matrix(s * 0.66, 0.77, 0, { rz: -s * 0.13, m });
            for (const [a, c, out] of [[-0.4, -0.03, 0.041], [-0.03, 0.07, 0.102], [0.07, 0.4, 0.041]]) {
                // From left to right as one looks at it.
                const z = i => s > 0 ? c + (a - c) * i : a + (c - a) * i;
                k.weave('drawn', 1, 1, (i, j) => k.push(new THREE.Vector3(s * (out + dent * 0.12), -0.34 + j * 0.633, z(i)).applyMatrix4(M), dent),
                    (i, j) => HideoutKit.spot('drawn', lx + (0.5 - s * z(i) / 0.8) * lw, ly + (1 - j) * lh), white, {});
            }
        }
    },

    // The winch that pulls the carts up: motor and gears in a yellow housing, a big chain wheel on a stand (it turns, so
    // it is made in `lift`), the shaft to the pit between the rails where the chain comes up.
    winch(k) {
        const [x, y, z] = MineCart.DRIVE;
        const R = Math.PI / 2;
        const up = (px, py, pz, w, len, lean) => k.stick('rod', px, py + len / 2 - w / 2, pz, w, w, len, { rx: lean - R });
        k.stick('rod', 0, 0, -6.42, 0.4, 0.13, 0.46, { ry: R });
        // The shaft to the pit: under the rail, between two sleepers.
        k.stick('rod', (x - 0.2) / 2, -0.05, -6.24, 0.1, 0.1, -x - 0.2, { ry: R });
        k.stick('rod', x, -0.045, -6.6, 0.1, 0.1, 0.72, {});
        for (const s of [-1, 1]) {
            up(x + s * 0.17, 0, z + 0.16, 0.09, y + 0.08, -0.13);
            up(x + s * 0.17, 0, z - 0.16, 0.09, y + 0.08, 0.13);
        }
        k.stick('rod', x, y - 0.05, z, 0.1, 0.1, 0.5, { ry: R });
        k.stick('winch-base', x, 0, z + 1.4, 0.62, 0.12, 1.05, {});
        k.block(this.DRAWN['winch-motor'], x, 0.12, z + 1.4, 0.5, 0.5, 0.6, { mat: 'drawn', full: '><+-^' });
        k.drum('drawn', x, 0.8, z + 1.4, 0.19, 0.19, 0.56, { sides: 8, rz: R, pic: 'alternator', round: 2 });
        up(x - 0.1, 0.98, z + 1.6, 0.07, 0.5, 0.2);
        // The belt from the motor to the wheel's axle.
        for (const s of [-1, 1]) {
            k.wire(new THREE.Vector3(x + 0.24, 0.8 + s * 0.14, z + 1.4), new THREE.Vector3(x + 0.24, y + s * 0.12, z), 0.035);
        }
        k.solid(x, 0, z + 0.55, 0.7, 2.2, 2.9, 0xb88a2a);
    },

    // What moves: the chain between the rails (its picture slides) and the winch's wheel. The chain goes on
    // into the dark as far as the rails do.
    lift(b) {
        const k = new HideoutKit(b, this.lights());
        const at = MineCart.height;
        const end = -38;
        const zs = [-6.35, -6.6, -6.95, -7.3, -7.65, -8, -8.4];
        while (zs[zs.length - 1] > end + 2) {
            zs.push(zs[zs.length - 1] - 1.9);
        }
        zs.push(end);
        const run = [0];
        for (let i = 1; i < zs.length; i++) {
            run.push(run[i - 1] + Math.hypot(zs[i] - zs[i - 1], at(zs[i]) - at(zs[i - 1])));
        }
        const white = new THREE.Color(0xffffff);
        for (const flat of [1, 0]) {
            k.weave('draw/chain', 1, zs.length - 1, (i, j) => new THREE.Vector3((i - 0.5) * 0.25 * flat, at(zs[j]) + MineCart.CHAIN + (i - 0.5) * 0.25 * (1 - flat), zs[j]),
                (i, j) => [i, run[j] / MineCart.LINK + (1 - flat) * 0.5], white, { both: true });
        }
        const chain = k.finish()['draw/chain'].material;
        const wheel = new THREE.Group();
        wheel.position.set(...MineCart.DRIVE);
        const w = new HideoutKit({ group: wheel }, this.lights(), wheel.position);
        // Five discs side by side make it as thick as a real one.
        for (let i = -2; i <= 2; i++) {
            w.flat(this.DRAWN['winch-wheel'], i * 0.022, -MineCart.WHEEL, 0, Math.PI / 2, { mat: 'drawn', s: MineCart.WHEEL / 0.625, tint: Math.abs(i) === 2 ? 0xffffff : 0x55524e });
        }
        w.finish();
        b.group.add(wheel);
        return { chain, wheel };
    },

    // The working cart, in its own group, so it can move. Lit as it stands in the station.
    cart() {
        const g = new THREE.Group();
        const k = new HideoutKit({ group: g }, this.lights(), new THREE.Vector3(0, 0, MineCart.Z));
        this.tub(k, new THREE.Matrix4());
        // A headlamp on the front corner.
        k.box('iron', -0.46, 1.22, -1.06, 0.2, 0.2, 0.16, { tint: 0x8a8682 });
        k.box('paint', -0.46, 1.25, -1.119, 0.14, 0.14, 0.05, { flat: 0xffdf9a, faces: '-' });
        k.box('iron', 0, 0.02, -0.72, 0.09, 0.22, 0.26, { tint: 0xa8a4a0 });       // the hook that takes the chain
        k.finish();
        return g;
    },

    // What holds each weapon, and the fire.
    places(k) {
        const R = Math.PI / 2;
        // The boards the weapons hang on: two on each side of the hole, a shorter piece on the left wall.
        this.flat(k, 'boards', -4.2, 1, 0.2, 0, { s: 2 });
        this.flat(k, 'boards', 4.2, 1, 0.2, 0, { s: 2 });
        const [sx, sy, , sh] = this.DRAWN.boards;
        k.flat([sx, sy, 75, sh], -6.6, 1, 3.9, Math.PI / 2, { mat: 'drawn' });
        // The signs for the names, as bright everywhere so that they are easy to find.
        for (const { at: [x, y, z], yaw } of this.SPOTS) {
            this.flat(k, 'name-sign', x + Math.sin(yaw) * 0.06, y - this.SIGN - 0.245, z + Math.cos(yaw) * 0.06, yaw, { s: 1.568, own: 1 });
        }

        // Under the left ones a workbench: a vice, a tin of nails, offcuts under it.
        // Its top is three rows of two planks, none sawn to the same length.
        for (const [z, a, cut, c, y] of [[0.38, -6.25, -3.9, -1.95, 0.86], [0.68, -6.2, -4.55, -1.92, 0.868], [0.98, -6.23, -3.6, -2, 0.855]]) {
            k.stick('plank', (a + cut) / 2, y, z, 0.3, 0.09, cut - a - 0.02, { ry: R });
            k.stick('plank', (cut + c) / 2, y - 0.006, z, 0.29, 0.09, c - cut - 0.02, { ry: R + 0.006 });
        }
        for (const [x, lean] of [[-6, 0.03], [-4.3, -0.02], [-2.2, 0.04]]) {
            k.stick('plank', x, 0.36, 0.95, 0.15, 0.15, 0.87, { rx: lean - R });
        }
        k.stick('plank', -5.15, 0.24, 0.84, 0.08, 0.13, 1.72, { ry: R });
        k.stick('plank', -3.25, 0.22, 0.84, 0.08, 0.13, 2.1, { ry: R + 0.02 });
        this.flat(k, 'vice', -2.2, 0.93, 0.98, 0.2, { s: 0.75 });
        this.flat(k, 'nail-tin', -5.72, 0.93, 0.95, -0.15, { s: 0.75 });
        for (const [y, z, ry] of [[0, 0.5, 0.05], [0.13, 0.52, -0.04], [0, 0.75, 0.04]]) {
            k.stick('plank', -5.1, y, z, 0.17, 0.12, 1.5, { ry: ry + Math.PI / 2 });
        }
        k.solid(-4.1, 0, 0.55, 4.4, 0.95, 1.1);

        // Under the right ones the big box the scavenger keeps the tools in, a barrel and flour.
        this.crate(k, 2.95, 0, 0.75, 0.86, 0.04);
        this.crate(k, 2.15, 0, 0.62, 0.56, -0.2, 2);
        k.solid(2.8, 0, 0.7, 1.75, 0.88, 1.15);
        this.barrel(k, 5.95, 0.75, 0.42, 0.9);
        this.flat(k, 'sack-1', 4.95, 0, 0.9, -0.15, { s: 1.5 });
        this.flat(k, 'sack-2', 4.3, 0, 0.7, 0.25, { s: 1.3 });
        k.solid(5.2, 0, 0.6, 2.4, 0.9, 1.05);
        // Fire: a ring of stones and three logs.
        const [fx, fz] = this.FIRE;
        [[0.2, 0.44, 0.24], [1.2, 0.5, 0.3], [2.3, 0.42, 0.22], [3.3, 0.5, 0.28], [4.3, 0.44, 0.24], [5.3, 0.48, 0.26]].forEach(([a, w, h]) => {
            k.block(this.DRAWN.stone, fx + Math.cos(a) * 0.72, -0.05, fz + Math.sin(a) * 0.72, 0.3, h, w, { ry: -a, rx: Math.sin(a * 9) * 0.1, warp: 0.1, mat: 'drawn', full: '><+-^' });
        });
        for (let i = 0; i < 3; i++) {
            k.drum('drawn', fx, 0.15, fz, 0.1, 0.09, 1.05, { rz: Math.PI / 2 - 0.12, ry: i * 1.05 + 0.3, pic: 'log', round: 1 });
        }
        k.solid(fx, 0, fz, 1.5, 1.3, 1.5);
    },

    // One drawn picture, `y` its lower edge.
    flat(k, name, x, y, z, yaw = 0, o = {}) {
        k.flat(this.DRAWN[name], x, y, z, yaw, Object.assign({}, o, { mat: 'drawn', s: (o.s || 1) / 2 }));
    },

    // How the scavenger lives. Everything has its place for a reason, none of it is strewn by chance: they sleep in the
    // warm corner behind the fire, keep food on the shelf by it, dry their washing over it, and get light from a
    // generator at the back wall.
    junk(k) {
        const low = DETAIL.enemies === 'potato';
        const R = Math.PI / 2;
        const wood = (...a) => k.box('wood', ...a);
        const pic = (...a) => this.flat(k, ...a);

        // Bed: a pallet, an old mattress, the blanket pulled up askew, a pillow. Boots beside it.
        for (const z of [8.75, 9.4, 10.05]) {
            k.stick('plank', 5.6, 0, z, 0.14, 0.16, 1.25, { ry: R });
        }
        k.stick('plank', 5.6, 0.16, 9.4, 1.3, 0.06, 1.95, {});
        k.block(this.DRAWN.mattress, 5.6, 0.22, 9.4, 1.12, 0.2, 1.87, { mat: 'drawn', full: '><+-^' });
        k.block(this.DRAWN.blanket, 5.58, 0.28, 9.1, 1.2, 0.18, 1.35, { ry: R * 2 + 0.05, mat: 'drawn', full: '^' });
        k.block(this.DRAWN.pillow, 5.62, 0.4, 10.05, 0.8, 0.14, 0.4, { ry: -0.12, mat: 'drawn', full: '^' });
        k.solid(5.6, 0, 9.4, 1.3, 0.5, 1.95, 0x807564);
        pic('boots', 4.75, 0, 9, -2.1, { s: 0.8 });
        // By the head of it a box with the radio. The one photograph is pinned to the rib.
        this.crate(k, 4.55, 0, 10.05, 0.5, 0.1, 2);
        k.block(this.DRAWN.radio, 4.55, 0.5, 10.05, 0.42, 0.27, 0.16, { ry: R * 2 - 0.25, mat: 'drawn', full: '+' });
        k.wire(new THREE.Vector3(4.72, 0.76, 10.05), new THREE.Vector3(4.95, 1.3, 10.12), 0.012);
        // The rib is made of straight pieces, longer ones on Low: where its face is at the photograph's two edges.
        const { at } = HideoutKit.arc([this.DEN[0] - 0.5, this.DEN[1], 0]);
        const n = low ? 9 : 14;
        const face = y => {
            let i = 1;
            while (at(i / n)[1] < y) {
                i++;
            }
            const [[x0, y0], [x1, y1]] = [at((i - 1) / n), at(i / n)];
            return x0 + (x1 - x0) * (y - y0) / (y1 - y0);
        };
        pic('photo', Math.min(face(1.2), face(1.38) + 0.022) - 0.03, 1.2, 8.7, -R, { roll: 0.06, s: 0.66, tilt: Math.atan((face(1.2) - face(1.55)) / 0.35) });
        k.box('iron', face(1.53) - 0.02, 1.52, 8.69, 0.03, 0.03, 0.03, { tint: 0xd8d0c8 });

        // A small shelf behind the bed, for what gets eaten at night.
        for (const [y, ry] of [[1.02, 0.01], [1.48, -0.012]]) {
            k.stick('plank', 6.5, y, 9.92, 0.3, 0.05, 1.5, { ry });
        }
        for (const [z, lean] of [[9.27, -0.015], [10.56, 0.02]]) {
            k.stick('plank', 6.58, 0.84, z, 0.11, 0.11, 1.8, { rx: lean - R });
        }
        pic('snacks', 6.44, 1.07, 9.9, -R, { s: 1.15 });
        const [jx, jy, , jh] = this.DRAWN.jars;
        k.flat([jx + 62, jy, 58, jh], 6.44, 1.53, 10.18, -R, { s: 0.36 });
        const [tx, ty, , th] = this.DRAWN.tins;
        k.flat([tx, ty, 60, th], 6.45, 1.53, 9.5, -R, { s: 0.34 });

        // Washing on a line over the warm side of the fire.
        const [a, c] = [new THREE.Vector3(6.35, 2.5, 5.6), new THREE.Vector3(6.25, 2.45, 8.6)];
        k.wire(a, c, 0.018);
        pic('shirt', 6.24, 1.62, 6.25, -R - 0.08);
        pic('long-johns', 6.22, 1.42, 7.15, -R + 0.06);
        pic('socks', 6.22, 2.03, 7.8, -R, { s: 0.95 });

        // Pantry: two shelves between the ribs, water and a bucket under them.
        for (const [y, z, ry] of [[1.12, 3.9, 0.008], [1.72, 3.93, -0.01]]) {
            k.stick('plank', 6.32, y, z, 0.36, 0.06, 2.9, { ry });
        }
        for (const [z, lean] of [[2.62, 0.015], [5.18, -0.02]]) {
            k.stick('plank', 6.42, 1.08, z, 0.13, 0.13, 2.3, { rx: lean - R });
        }
        pic('tins', 6.26, 1.18, 3.55, -R, { s: 0.75 });
        pic('jars', 6.26, 1.78, 4.3, -R, { s: 0.75 });
        pic('tins', 6.28, 1.78, 2.98, -R, { s: 0.6 });
        pic('pot', 6.2, 1.18, 4.75, -R, { s: 0.85 });
        this.barrel(k, 6.05, 3.3, 0.38, 0.88);
        pic('bucket', 5.62, 0, 4.15, -R + 0.5, { s: 1.1 });
        k.solid(6.15, 0, 3.9, 0.8, 1.8, 2.8);

        // Spare pit props, stacked and wedged, a sign on two posts behind them.
        for (const [x, y, z] of [[-6.15, 0.17, 6.9], [-5.8, 0.17, 6.95], [-5.45, 0.17, 6.82], [-5.98, 0.47, 6.86], [-5.63, 0.47, 6.95]]) {
            k.drum('drawn', x, y, z, 0.17, 0.165, 2.1, { sides: low ? 6 : 8, rx: R, pic: 'log', round: 2 });
        }
        wood(-5.24, 0, 6.3, 0.1, 0.12, 0.2, { rz: 0.5 });
        k.solid(-5.8, 0, 6.9, 1.05, 0.66, 2.1, 0x5f4c42);
        for (const [z, lean] of [[6.55, 0.02], [7.48, -0.03]]) {
            k.stick('plank', -6.48, 1.06, z, 0.13, 0.1, 2.3, { rx: lean - R });
        }
        pic('poster-map', -6.4, 1.3, 7, R, { roll: 0.03, s: 1.05 });

        // The generator that feeds the bulbs: skids, engine, tank, pipe, its cable up the wall (`strings`), fuel beside it.
        const [gx, gz] = [1.5, 9.95];
        for (const z of [gz - 0.25, gz + 0.25]) {
            k.stick('plank', gx, 0, z, 0.12, 0.1, 1.5, { ry: R });
        }
        k.block(this.DRAWN.generator, gx - 0.25, 0.1, gz, 0.62, 0.52, 0.5, { mat: 'drawn', full: '><+-^' });
        k.drum('drawn', gx + 0.35, 0.38, gz, 0.23, 0.23, 0.55, { sides: 8, rz: R, pic: 'alternator', round: 2 });
        k.block(this.DRAWN['gen-tank'], gx - 0.2, 0.62, gz, 0.74, 0.2, 0.4, { ry: 0.04, mat: 'drawn', full: '><+-^' });
        k.stick('rod', gx - 0.42, 1.35, gz + 0.06, 0.08, 0.08, 1.26, { rx: 0.03 - R });       // out of the top, clear of the sides
        k.solid(gx, 0, gz, 1.5, 0.85, 0.75, 0x4b535c);
        for (const [n, x, z, ry] of [[1, 2.6, 9.96, 0.3], [2, 3, 10.06, -0.15]]) {
            k.block(this.DRAWN['fuel-can-' + n], x, 0, z, 0.35, 0.44, 0.2, { ry: ry + R * 2, mat: 'drawn', full: '+-' });
            pic('can-top', x, 0.43, z, ry + R * 2, { s: 0.9 });
        }

        // What was in the cart when it came down.
        k.block(this.DRAWN.suitcase, -3.2, 0, 6.95, 0.8, 0.2, 0.52, { ry: 0.7, mat: 'drawn', full: '^' });
        pic('shovel', -1.4, 0.42, 9.95, 2.9, { roll: 0.3, s: 2 });     // left where somebody gave up digging
        // Duckboards over the mud, from the wreck to the hole. Where two cross they must not be level, or they flicker.
        for (const [x, z, len, ry, y] of [[-1.04, 7.26, 1.05, -1.1, -0.04], [-0.35, 6.2, 2.4, -0.18, -0.02], [0.02, 6.35, 2.2, -0.12, -0.038], [-0.12, 3.8, 2.4, 0.05, -0.04], [0.27, 4.05, 2.3, 0.02, -0.025], [-0.02, 1.5, 2.3, -0.03, -0.018], [0.36, 1.35, 1.9, 0.04, -0.036]]) {
            k.stick('plank', x, y, z, 0.33, 0.08, len, { ry });
        }

        // The station: rails and sleepers for repairs, tools against the wall, two boxes that wait to go up.
        for (const [x, y, ry] of [[-3.35, 0, 0.02], [-3.1, 0, -0.01], [-3.22, 0.11, 0.05]]) {
            k.stick('rod', x, y, -7.6, 0.1, 0.11, 3.3, { ry });
        }
        for (const [y, ry] of [[0, 0.06], [0.13, -0.1], [0.26, 0.03]]) {
            k.stick('plank', -3.15, y, -4.1, 0.25, 0.12, 1.5, { ry });
            k.stick('plank', -2.8, y, -4.15, 0.25, 0.12, 1.5, { ry: -ry * 0.2 });
        }
        k.solid(-3.05, 0, -4.1, 0.85, 0.4, 1.5);
        k.solid(-3.2, 0, -7.6, 0.6, 0.25, 3.3);
        pic('pickaxe', 3.55, 0, -7.1, -R, { roll: -0.14, s: 1.9 });
        pic('shovel', 3.55, 0.02, -7.7, -R, { roll: 0.1, s: 2 });
        this.crate(k, 3.1, 0, -4.3, 0.9, -0.12);
        this.crate(k, 3.2, 0, -3.25, 0.7, 0.2, 2);
        k.block(this.DRAWN.suitcase, 3.1, 0.9, -4.3, 0.78, 0.2, 0.5, { ry: 1.35, mat: 'drawn', full: '^' });
        k.solid(3.15, 0, -3.9, 1, 1, 1.9, 0x5f4c42);
        pic('sign-up', -2.66, 2.2, -10.96, 0, { s: 1.3, roll: 0.07 });
        // The sign hangs from two pegs in the wall.
        for (const x of [-1.05, 1.05]) {
            pic('hoist-chain', x, 5.1, this.WALL + 0.96, 0, { s: 1.9 });
            k.stick('rod', x, 6.02, this.WALL + 0.75, 0.1, 0.1, 0.6, {});
        }
        // Two pictures crossed, so they are not flat from the side.
        for (const [x, y, z, yaw, size] of this.SHROOMS) {
            const name = size < 1 ? 'mushrooms-small' : 'mushrooms';
            pic(name, x, y - 0.03, z, yaw, { s: size < 1 ? size * 1.15 : size, own: 1.1 });
            pic(name, x, y - 0.03, z, yaw + 1.3, { s: (size < 1 ? size * 1.15 : size) * 0.92, own: 0.85 });
        }
    },

    // One long string of coloured bulbs, from the generator round the hall and through the hole. Hung by hand: it sags
    // where it is long, and some bulbs are dead.
    strings(k) {
        const run = (bulbs, ...pts) => {
            for (let i = 0; i + 1 < pts.length; i++) {
                const a = new THREE.Vector3(...pts[i]);
                const c = new THREE.Vector3(...pts[i + 1]);
                const len = a.distanceTo(c);
                const n = Math.max(2, Math.round(len / 0.72));
                const sag = Math.sin(i * 2.3 + 1) * 0.025 + 0.07;
                let last = a;
                for (let j = 1; j <= n; j++) {
                    const t = j / n;
                    const p = a.clone().lerp(c, t);
                    p.y -= Math.sin(t * Math.PI) * len * sag;
                    k.wire(last, p);
                    if (bulbs && j < n) {
                        this.bulbs.push([p.x, p.y - 0.07, p.z]);
                    }
                    last = p;
                }
            }
        };
        const on = (z, a) => this.on(z, a);
        run(false, [1.2, 0.8, 10.2], [1.05, 3.2, 10.45], on(8.7, 78));
        run(true, on(8.7, 78), on(5.5, 38), on(5.5, 74), on(2.3, 122), on(2.3, 152), [-5.3, 4, 0.2], [-2.2, 4.15, 0.2]);
        run(true, on(2.3, 122), on(0.1, 84), [2.3, 4.2, 0.2], [5.4, 3.95, 0.2]);
        run(true, [-1.8, 3.1, -1.9], [-3.1, 3.7, -5.4], [-3.1, 3.6, -8.4], [-1.9, 4.5, -10.2], [1.9, 4.4, -10.2]);
    },

    // The bulbs, the lanterns' glow, dust and embers: one draw call each.
    glow(b) {
        const points = (list, colors, o) => {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3));
            if (colors) {
                g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
            }
            const p = new THREE.Points(g, new THREE.PointsMaterial(Object.assign({ fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: !!colors }, o)));
            p.raycast = () => {};
            p.frustumCulled = false;
            b.group.add(p);
            return p;
        };
        const tint = [];
        this.bulbs.forEach((p, i) => tint.push(...new THREE.Color(i % 9 === 4 || i % 23 === 7 ? 0x0c0a0a : this.BULBS[i % 5]).toArray()));
        // The last bulb is the signal by the track.
        this.bulbs.push([1.75, 2.05, -6.44]);
        tint.push(0, 0, 0);
        // Motes: 16 embers over the fire, 8 of dust, the rest spores.
        const motes = [];
        const shine = [];
        for (let i = 0; i < 58; i++) {
            const ember = i < 16;
            const m = i >= 24 && this.SHROOMS[i % this.SHROOMS.length];      // blue spores over the mushrooms
            motes.push(ember ? [0, -1, 0] : m ? [m[0] * 0.92 + Math.random() - 0.5, m[1] + Math.random() * 1.8, m[2] + Math.random() - 0.5] :
                [(Math.random() * 2 - 1) * 6, Math.random() * 5, (Math.random() * 2 - 1) * 10.5]);
            shine.push(...(ember ? [1, 0.63, 0.25] : m ? [0.3, 0.65, 1] : [0.36, 0.32, 0.27]));
        }
        b.hide = {
            t: 0,
            step: 0,
            base: tint,
            bulbs: points(this.bulbs, tint.slice(), { size: 0.8, map: this.texture('bulb') }),
            lamps: points(this.lamps.concat(this.SHROOMS.map(([x, y, z, , s]) => [x, y + s * 0.7, z])),
                this.lamps.flatMap(() => [1, 0.34, 0.075]).concat(this.SHROOMS.flatMap(() => [0.05, 0.3, 1])), { size: 2.6, map: this.texture('glow') }),
            motes: points(motes, shine, { size: 0.03 }),
            // A soft light in each weapon's colour (js/loadout.js).
            beams: points(this.SPOTS.map(S => S.at), this.SPOTS.map(() => 0).flatMap(() => [0, 0, 0]), { size: 2.4, map: this.texture('glow') }),
            // An arrow hopping over every weapon still to be had.
            picks: points(this.SPOTS.map(S => S.at), null, { size: 0.66, map: this.texture('draw/arrow'), blending: THREE.NormalBlending, alphaTest: 0.5, transparent: false, depthWrite: true, fog: false }),
            life: motes.slice(0, 16).map((e, i) => i / 16)
        };
    },

    line(n) {
        return this.texture('draw/line-' + String(n % this.LINES + 1).padStart(2, '0'));
    },

    // A flat picture on its own; `add`: it only adds light.
    pic(b, name, w, h, x, y, z, add, map = this.texture(name)) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial(add ?
            { map, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } : { map, alphaTest: 0.5, side: THREE.DoubleSide }));
        m.position.set(x, y, z);
        m.raycast = () => {};
        b.group.add(m);
        return m;
    },

    // The fire, and the scavenger beside it with something to say.
    folk(b) {
        const h = b.hide;
        const [fx, fz] = this.FIRE;
        const fire = this.texture('draw/fire');
        fire.repeat.set(1 / 4, 1);
        h.fire = this.pic(b, 'fire', 0.95, 1.18, fx, 0.63, fz, false, fire);
        h.heat = this.pic(b, 'glow', 3.2, 3.2, fx, 0.8, fz, true);
        h.heat.material.color.setHex(0xff8a3c);
        const [mx, mz] = this.MAN;
        const poses = this.texture('man');
        poses.repeat.set(1 / this.POSES.length, 1);
        h.man = this.pic(b, 'man', ...this.POSE, mx, this.POSE[1] / 2, mz, false, poses);
        h.pose = '';
        h.talk = h.wave = 0;
        h.voice = null;
        b.solid(mx, 0, mz, 1, 1.7, 1);
        h.line = Rng.hash(Rng.seed + '/hideout') % this.LINES;
        h.next = 0;
        h.say = this.pic(b, '', 2.1, 0.656, mx, this.POSE[1] + 0.48, mz, false, this.line(h.line));
        h.say.visible = false;
        h.ready = null;
    },

    // ------------------------------------------------------------------ every frame, looks only

    update(dt, room) {
        const h = room.hide;
        const eye = camera.position;
        h.t += dt;
        // The room's song, until the ride goes into the dark.
        if (Game.present && !room.door.leaving()) {
            Sfx.music('music-mushrooms', 2.5);
        } else {
            Sfx.stopMusic(1.4);
        }
        const face = m => {
            m.rotation.y = Math.atan2(eye.x - m.position.x, eye.z - m.position.z);
        };
        face(h.fire);
        face(h.man);
        if (h.say.visible) {
            face(h.say);
        }
        h.heat.quaternion.copy(camera.quaternion);
        h.fire.material.map.offset.x = Math.floor(h.t * 8) % 4 / 4;
        // The man talks when somebody comes near. Else he mumbles to himself and lifts his stick now and then, and breathes.
        h.talk = Math.max(0, h.talk - dt);
        h.wave = Math.max(0, h.wave - dt);
        // He says it through his mask: nobody gets a word, the bubble has it. `wave`: he lifts his hand first.
        const speak = wave => {
            h.wave = wave ? 1.2 : 0;
            Sfx.fade(h.voice, 0.1);
            h.voice = Sfx.clip('man-talk', h.man.position, { gain: 0.9, rate: 0.95 + Math.random() * 0.1, delay: wave ? 0.5 : 0, gap: 0 });
            h.talk = (wave ? 0.5 : 0) + (h.voice ? h.voice.src.buffer.duration : 2);
        };
        const c = h.t % 9;
        const mumble = (c > 1.2 && c < 2.5) || (c > 3.5 && c < 4.2);
        const pose = h.wave > 0 ? 'wave-' + (1 + Math.floor(h.wave * 5) % 2) : h.talk > 0 || mumble ? this.TALK[Math.floor(h.t * (h.talk > 0 ? 7 : 5)) % this.TALK.length] : c > 5.6 && c < 8 && h.t % 1.2 < 0.6 ? 'cook' : 'sit';
        if (h.pose !== pose) {
            h.pose = pose;
            h.man.material.map.offset.x = this.POSES.indexOf(pose) / this.POSES.length;
        }
        h.man.scale.y = 1 + Math.sin(h.t * 2.2) * 0.006;
        h.man.position.y = this.POSE[1] / 2 * h.man.scale.y;
        h.picks.position.y = Math.abs(Math.sin(h.t * 2.6)) * 0.1;
        const near = Math.hypot(eye.x - h.man.position.x, eye.z - h.man.position.z) < 5.5;
        // Another line every time somebody comes back, or after a while.
        h.next -= dt;
        if (h.say.visible !== near || (near && h.next <= 0)) {
            if (near) {
                h.say.material.map = this.line(h.line++);
                this.line(h.line);       // the next one is fetched meanwhile
                speak(!h.say.visible);
                h.next = 8;
            } else {
                h.talk = h.wave = 0;
                Sfx.fade(h.voice, 0.4);
            }
            h.say.visible = near;
        }
        const ready = !room.door.locked;
        if (h.ready !== ready) {
            h.ready = ready;
            if (ready) {
                h.say.material.map = this.texture('draw/line-cart');
                h.next = 8;
                if (near) {
                    speak(true);
                }
            }
            const col = h.bulbs.geometry.attributes.color;
            const c = new THREE.Color(ready ? 0x6fe08a : 0xff5a48);
            col.setXYZ(col.count - 1, c.r, c.g, c.b);
            col.needsUpdate = true;
        }
        // Flicker and twinkle in steps, not smoothly: it is pixel art.
        const step = Math.floor(h.t * 9);
        if (step !== h.step) {
            h.step = step;
            const flick = 0.42 + Math.random() * 0.1;
            h.heat.material.opacity = flick;
            h.lamps.material.opacity = 0.46 + Math.random() * 0.05;
            if (step % 3 === 0) {
                const col = h.bulbs.geometry.attributes.color;
                for (let i = 0; i < col.count - 1; i++) {
                    const k = 0.62 + 0.38 * Math.sin(h.t * 1.7 + (i % 5) * 1.257);
                    col.setXYZ(i, h.base[i * 3] * k, h.base[i * 3 + 1] * k, h.base[i * 3 + 2] * k);
                }
                col.needsUpdate = true;
            }
        }
        const at = h.motes.geometry.attributes.position;
        for (let i = 0; i < at.count; i++) {
            if (i >= h.life.length) {
                const m = i >= 24 && this.SHROOMS[i % this.SHROOMS.length];
                const y = at.getY(i) + dt * (m ? 0.12 : -0.05);
                at.setXYZ(i, at.getX(i) + Math.sin(h.t * 0.3 + i) * dt * 0.08, m ? (y > m[1] + 2 ? m[1] + 0.3 : y) : y < 0 ? 5 : y, at.getZ(i));
                continue;
            }
            h.life[i] += dt * (0.3 + (i % 4) * 0.06);
            if (h.life[i] > 1) {
                h.life[i] = 0;
                at.setX(i, this.FIRE[0] + (Math.random() - 0.5) * 0.6);
                at.setZ(i, this.FIRE[1] + (Math.random() - 0.5) * 0.6);
            }
            at.setX(i, at.getX(i) + Math.sin(h.t * 3 + i * 2) * dt * 0.3);
            at.setY(i, 0.5 + h.life[i] * 3);
        }
        at.needsUpdate = true;
    }
};

// Collects boxes, drums and pictures into one mesh per material, with the light worked out for every corner.
class HideoutKit {
    // `off`: where the finished thing stands, when it is built round 0.
    constructor(b, lights, off = new THREE.Vector3()) {
        this.b = b;
        this.lights = lights;
        this.off = off;
        this.parts = {};
        this.seg = DETAIL.enemies === 'potato' ? 1.8 : 1.1;
        this.rnd = Rng.make(7);
        this.rays = new THREE.Group();
        this.rays.visible = false;
        b.group.add(this.rays);
        this.c = new THREE.Color();
        this.v = new THREE.Vector3();
        this.dark = [0.3, 0.31, 0.38];      // the light where no lamp reaches
        this.wall = Hideout.WALL;           // the broken wall's z (null: none)
    }

    texture(name) {
        return Hideout.texture(name);
    }

    // What a shot or the floor colour finds: plain boxes nobody sees.
    ray(x, y, z, w, h, d, color) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
        m.position.set(x, y + h / 2, z);
        this.rays.add(m);
    }

    solid(x, y, z, w, h, d, color = 0x5f5b60) {
        this.b.solid(x, y, z, w, h, d);
        this.ray(x, y, z, w, h, d, color);
    }

    // The light at `p` on a side facing `n` (none: a picture, lit from everywhere).
    light(p, n) {
        const c = this.c.setRGB(...this.dark);
        const q = this.v;
        for (const l of this.lights) {
            q.copy(l.at).sub(p).sub(this.off);
            const d = q.length();
            if (d > l.r * 5) {
                continue;
            }
            let k = l.s / (1 + 3 * (d / l.r) * (d / l.r));
            k *= n ? 0.3 + 0.7 * Math.max(0, q.dot(n) / (d || 1)) : 0.75;
            // The broken wall keeps most of the light on its own side.
            if (this.wall !== null && (l.at.z > this.wall) !== (p.z + this.off.z > this.wall)) {
                k *= 0.3;
            }
            c.r += l.c.r * k;
            c.g += l.c.g * k;
            c.b += l.c.b * k;
        }
        return c;
    }

    // A point of a sheet as a place in its texture. The drawn ones are taller than they are wide.
    static spot(mat, x, y) {
        return [x / 256, 1 - y / (HideoutKit.TALL[mat] || 256)];
    }

    // Smooth noise, the same for the same place, so that warped pieces still meet.
    noise(x, y, z, s) {
        const f = Math.floor;
        const at = (i, j, k) => {
            let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177) ^ Math.imul(s, 982451653);
            n = Math.imul(n ^ (n >>> 13), 1274126177);
            return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
        };
        const mix = (a, b, t) => a + (b - a) * t;
        const [i, j, k] = [f(x), f(y), f(z)];
        const [u, v, w] = [x - i, y - j, z - k];
        const row = (jj, kk) => mix(at(i, jj, kk), at(i + 1, jj, kk), u);
        return mix(mix(row(j, k), row(j + 1, k), v), mix(row(j, k + 1), row(j + 1, k + 1), v), w);
    }

    part(mat) {
        return this.parts[mat] || (this.parts[mat] = { pos: [], uv: [], col: [] });
    }

    tri(mat, pts, uvs, tint, o) {
        const P = this.part(mat);
        const n = o.flat || o.both ? null : new THREE.Vector3().subVectors(pts[1], pts[0]).cross(this.v.subVectors(pts[2], pts[0])).normalize();
        const facet = o.warp ? 0.86 + this.rnd() * 0.26 : 1;
        pts.forEach((p, i) => {
            const c = o.flat ? this.c.setHex(o.flat).multiplyScalar(5) : o.own ? this.c.setScalar(o.own) : this.light(p, n);
            const g = o.glow || 0;
            P.pos.push(p.x, p.y, p.z);
            P.uv.push(...(o.flat ? [0.3, 0.9] : uvs[i]));
            P.col.push((c.r * facet + g) * tint.r, (c.g * facet + g) * tint.g, (c.b * facet + g) * tint.b);
        });
    }

    matrix(x, y, z, o) {
        const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')).setPosition(x, y, z);
        return o.m ? m.premultiply(o.m) : m;
    }

    // A box standing on `y`. `faces`: which sides, > < right and left, + - front (+z) and back, ^ _ top and bottom.
    // `warp`: metres its corners are pushed about (rock); `flat`: glows in this colour; `own`: this bright, whatever the light; `at`: where in its picture it
    // starts (else anywhere); `m`: a matrix on top.
    box(mat, x, y, z, w, h, d, o) {
        const M = this.matrix(x, y + h / 2, z, o);
        const tint = new THREE.Color(o.tint === undefined ? 0xffffff : o.tint);
        const seg = o.seg || this.seg;
        // Nobody sees the underside of what stands on the floor.
        const all = y <= 0 && !o.rx && !o.rz && !o.m ? '><+-^' : '><+-^_';
        for (const f of o.faces || all) {
            const [a, u, v] = HideoutKit.FACES[f];
            const lu = Math.abs(u[0] * w + u[2] * d);
            const lv = Math.abs(v[1] * h + v[2] * d);
            const nu = Math.max(1, Math.ceil(lu / seg));
            const nv = Math.max(1, Math.ceil(lv / seg));
            const [ou, ov] = o.at || [Math.floor(this.rnd() * 8) / 8, Math.floor(this.rnd() * 4) / 4];
            const turn = mat === 'wood' && lv > lu;
            const at = (i, j) => {
                const p = new THREE.Vector3((a[0] + u[0] * i / nu + v[0] * j / nv) * w, (a[1] + u[1] * i / nu + v[1] * j / nv) * h, (a[2] + u[2] * i / nu + v[2] * j / nv) * d).applyMatrix4(M);
                return this.push(p, o.warp);
            };
            const uv = (i, j) => {
                const s = [i / nu * lu / 2, j / nv * lv / 2];
                return turn ? [s[1] + ou, s[0] + ov] : [s[0] + ou, s[1] + ov];
            };
            this.weave(mat, nu, nv, at, uv, tint, o);
        }
    }

    // A sheet of nu x nv cells through the points `at(i, j)`, with their place in the picture `uv(i, j)`.
    weave(mat, nu, nv, at, uv, tint, o) {
        const grid = [];
        for (let j = 0; j <= nv; j++) {
            for (let i = 0; i <= nu; i++) {
                grid.push([at(i, j), uv(i, j)]);
            }
        }
        for (let j = 0; j < nv; j++) {
            for (let i = 0; i < nu; i++) {
                const q = j * (nu + 1) + i;
                const [A, B, C, D] = [grid[q], grid[q + 1], grid[q + nu + 2], grid[q + nu + 1]];
                for (const t of (i + j) % 2 ? [[A, B, C], [A, C, D]] : [[A, B, D], [B, C, D]]) {
                    this.tri(mat, t.map(e => e[0]), t.map(e => e[1]), tint, o);
                }
            }
        }
    }

    // Pushes a corner about, the same for the same place, so that pieces still meet.
    push(p, warp) {
        if (warp) {
            const q = p.clone().multiplyScalar(0.7);
            p.x += this.noise(q.x, q.y, q.z, 1) * warp;
            p.y += this.noise(q.x, q.y, q.z, 2) * warp;
            p.z += this.noise(q.x, q.y, q.z, 3) * warp;
        }
        return p;
    }

    // A half round line, seen from +z: from the right foot up over the top to the left one, t from 0 to 1. [radius,
    // height of the upright part, height of the feet, middle (0)]; `length` in metres.
    static arc([r, knee, y0, cx = 0]) {
        const length = 2 * knee + Math.PI * r;
        const at = t => {
            const d = t * length;
            if (d < knee || d > length - knee) {
                return d < knee ? [cx + r, y0 + d] : [cx - r, y0 + length - d];
            }
            const a = (d - knee) / r;
            return [cx + Math.cos(a) * r, y0 + knee + Math.sin(a) * r];
        };
        return { at, length };
    }

    // The inside of a half round hall from z0 back to z1. `long`: metres a cell is long, `span`: which part of the arc.
    vault(mat, z0, z1, arc, o) {
        const { at, length } = HideoutKit.arc(arc);
        const [a, c] = o.span || [0, 1];
        const seg = Math.max(o.seg || this.seg, this.seg);
        const nu = o.n || Math.ceil(length / seg);
        const nv = Math.max(1, Math.ceil((z0 - z1) / Math.max(o.long || 0, seg)));
        const tint = new THREE.Color(o.tint || 0xffffff);
        this.weave(mat, nu, nv, (i, j) => {
            const [x, y] = at(a + (c - a) * i / nu);
            const p = new THREE.Vector3(x, y, z0 + (z1 - z0) * j / nv);
            return this.push(o.m ? p.applyMatrix4(o.m) : p, o.warp);
        }, (i, j) => [(a + (c - a) * i / nu) * length / 2, (z0 - z1) * j / nv / 2], tint, o);
    }

    // An upright wall at z between two half round lines, facing `way` (1: +z). Its inner edge stays straight, so that a
    // frame covers it.
    gable(mat, z, way, outer, inner, o) {
        const [A, B] = [HideoutKit.arc(outer), HideoutKit.arc(inner)];
        const [a, c] = o.span || [0, 1];
        const seg = Math.max(o.seg || this.seg, this.seg);
        const nu = o.n || Math.ceil(A.length / seg);
        const nv = o.n ? 1 : Math.max(1, Math.ceil((outer[0] - inner[0]) / seg));
        const tint = new THREE.Color(o.tint || 0xffffff);
        const wood = mat === 'wood';
        const at = (i, j) => {
            const t = a + (c - a) * (way > 0 ? i : nu - i) / nu;
            const [p, q] = [A.at(t), B.at(t)];
            return [p[0] + (q[0] - p[0]) * j / nv, p[1] + (q[1] - p[1]) * j / nv, t * A.length / 2];
        };
        this.weave(mat, nu, nv, (i, j) => this.push(new THREE.Vector3(...at(i, j).slice(0, 2), z), j === nv ? o.warp * 0.2 : o.warp),
            (i, j) => {
                const [x, y, d] = at(i, j);
                return wood ? [d, j / nv * 0.24] : [x / 2, y / 2];
            }, tint, o);
    }

    // An arch of timber or iron round `z`: `w` wide along z, `t` thick inward.
    arch(mat, z, [r, knee, y0, cx], { w, t, n, span, tint }) {
        const inside = [r - t, knee, y0, cx];
        const o = { n, span, tint };
        const [a, c] = span || [0, 1];
        this.vault(mat, z + w / 2, z - w / 2, inside, Object.assign({ long: 9 }, o));
        this.vault(mat, z + w / 2, z - w / 2, [r, knee, y0, cx], Object.assign({ long: 9 }, o, { span: [c, a] }));     // its outer side
        this.gable(mat, z + w / 2, 1, [r, knee, y0, cx], inside, o);
        this.gable(mat, z - w / 2, -1, [r, knee, y0, cx], inside, o);
    }

    // A picture from the sheet bent under a vault, round z and with its middle at `t` of the arc; `turn` mirrors it.
    sheet(z, arc, t, turn) {
        const [sx, sy, sw, sh] = Hideout.DRAWN['tin-sheet'];
        const { at, length } = HideoutKit.arc(arc);
        const [w, half] = [2.75, 1 / length];
        const n = this.seg > 1.5 ? 2 : 3;
        const white = new THREE.Color(0xe8e4e0);
        this.weave('drawn', n, 1, (i, j) => {
            const [x, y] = at(t - half + 2 * half * i / n);
            return new THREE.Vector3(x, y, z + (0.5 - j) * w);
        }, (i, j) => HideoutKit.spot('drawn', sx + (turn ? 1 - j : j) * sw, sy + i / n * sh), white, { both: true });
    }

    // An iron plate bent round a roof arch: its front, and the two sides that go up to the rock. `arc`: the arch's inside,
    // `n`: how many straight pieces it is made of, `a`: where on it (0 to 1).
    brace(z, arc, w, t, n, a) {
        const { at } = HideoutKit.arc(arc);
        const on = (s, out) => {
            const i = Math.min(n - 1, Math.floor(s * n));
            const [[x0, y0], [x1, y1]] = [at(i / n), at((i + 1) / n)];
            const [x, y] = [x0 + (x1 - x0) * (s * n - i), y0 + (y1 - y0) * (s * n - i)];
            const up = Math.max(0, y - arc[1]);
            const d = Math.hypot(x, up);
            return [x + x / d * out, y + up / d * out];
        };
        const [sx, sy, sw, sh] = Hideout.DRAWN.brace;
        const white = new THREE.Color(0xffffff);
        const uv = (i, j) => HideoutKit.spot('drawn', sx + 0.2 + i * (sw - 0.4), sy + sh - 0.2 - j * (sh - 0.4));
        const s = j => a + (j - 0.5) * 0.028;
        this.weave('drawn', 1, 1, (i, j) => new THREE.Vector3(...on(s(j), -0.03), z + (i - 0.5) * w), uv, white, { both: true });
        for (const side of [-1, 1]) {
            this.weave('drawn', 1, 1, (i, j) => new THREE.Vector3(...on(s(j), -0.03 + i * t), z + side * w / 2), uv, white, { both: true });
        }
    }

    // A plank or a rod in its drawn picture (`Hideout.DRAWN`), lying along z on `y`: the whole picture above and below, its
    // lower half on the sides, a bit of its end on the ends. Every other one the other way round.
    stick(name, x, y, z, w, h, len, o) {
        const [sx, sy, sw, sh] = Hideout.DRAWN[name];
        const M = this.matrix(x, y + h / 2, z, o);
        const tint = new THREE.Color(0xffffff);
        const n = Math.ceil(len / this.seg);
        const flip = Math.sin(x * 57 + y * 31 + z * 99) > 0;
        for (const f of y <= 0 && !o.rx ? '><+-^' : '><+-^_') {
            const [a, u, v] = HideoutKit.FACES[f];
            const [nu, nv] = [u[2] ? n : 1, v[2] ? n : 1];
            this.weave('drawn', nu, nv, (i, j) => new THREE.Vector3((a[0] + u[0] * i / nu + v[0] * j / nv) * w, (a[1] + u[1] * i / nu + v[1] * j / nv) * h,
                (a[2] + u[2] * i / nu + v[2] * j / nv) * len).applyMatrix4(M), (i, j) => {
                const [s, t] = [i / nu, j / nv];
                const [long, up] = v[2] ? [t, s] : u[2] ? [s, t / 2] : [s * 0.1, t];
                return HideoutKit.spot('drawn', sx + 0.2 + (flip ? 1 - long : long) * (sw - 0.4), sy + sh - 0.2 - up * (sh - 0.4));
            }, tint, o);
        }
    }

    // A drum round (x, y, z), its axis up unless turned: barrels, logs, wheels. `pic`: the drawn picture it wears, `round` times
    // about it, with `pic`-end on its ends; `up`: the picture stands along the axis, `part` of it from the foot up.
    drum(mat, x, y, z, r0, r1, h, o) {
        const M = this.matrix(x, y, z, o);
        const tint = new THREE.Color(o.tint === undefined ? 0xffffff : o.tint);
        const n = o.sides || 6;
        const on = ([sx, sy, sw, sh], u, v) => HideoutKit.spot('drawn', sx + 0.2 + u * (sw - 0.4), sy + 0.2 + v * (sh - 0.4));
        const [bark, cut] = o.pic ? [Hideout.DRAWN[o.pic], Hideout.DRAWN[o.pic + '-end'] || Hideout.DRAWN[o.pic]] : [];
        const [p0, p1] = o.part || [0, 1];
        // Every log lies turned its own way.
        const roll = o.up ? 0 : Math.floor(Math.abs(Math.sin(x * 57 + y * 31 + (o.ry || 0))) * n);
        const head = roll % 2;
        const at = (i, r, k) => new THREE.Vector3(Math.sin(i / n * Math.PI * 2) * r, k * h / 2, Math.cos(i / n * Math.PI * 2) * r).applyMatrix4(M);
        for (let i = 0; i < n; i++) {
            const [A, B, C, D] = [at(i, r0, -1), at(i + 1, r0, -1), at(i + 1, r1, 1), at(i, r1, 1)];
            const [u0, u1, v] = [i / 8, (i + 1) / 8, h / 2];
            const a = (i + roll) * o.round / n % 1;
            const c = a + o.round / n;
            const uv = bark && o.up ? [on(bark, a, 1 - p0), on(bark, c, 1 - p0), on(bark, c, 1 - p1), on(bark, a, 1 - p1)] : bark ? [on(bark, head, a), on(bark, head, c), on(bark, 1 - head, c), on(bark, 1 - head, a)] : mat === 'wood' ? [[0, u0], [0, u1], [v, u1], [v, u0]] : [[u0, 0], [u1, 0], [u1, v], [u0, v]];
            this.tri(mat, [A, B, C], [uv[0], uv[1], uv[2]], tint, o);
            this.tri(mat, [A, C, D], [uv[0], uv[2], uv[3]], tint, o);
            for (const [k, r] of [[1, r1], [-1, r0]]) {
                const mid = at(0, 0, k);
                const e = k > 0 ? [mid, at(i, r, k), at(i + 1, r, k)] : [mid, at(i + 1, r, k), at(i, r, k)];
                const rim = j => on(cut, 0.5 + Math.sin(j / n * Math.PI * 2) * 0.45, 0.5 + Math.cos(j / n * Math.PI * 2) * 0.45);
                this.tri(mat, e, cut ? [on(cut, 0.5, 0.5), rim(k > 0 ? i : i + 1), rim(k > 0 ? i + 1 : i)] : [[0.4, 0.4], [0.5, 0.4], [0.5, 0.5]], tint, o);
            }
        }
    }

    // A picture from the sheet, 32 px a metre times `s`: upright on `y`, or lying on the floor.
    flat([sx, sy, sw, sh], x, y, z, yaw, o) {
        const s = (o.s || 1) / 32;
        const [w, h] = [sw * s, sh * s];
        const M = this.matrix(x, y, z, { ry: yaw, rz: o.roll || 0, rx: o.floor ? -Math.PI / 2 : o.tilt || 0, m: o.m });
        const low = o.floor ? -h / 2 : 0;
        const n = Math.max(1, Math.round(w / this.seg));
        const N = Math.max(1, Math.round(h / this.seg));
        const both = Object.assign({ both: true }, o);
        const tint = new THREE.Color(o.tint || 0xffffff);
        const at = (i, j) => [new THREE.Vector3((i / n - 0.5) * w, low + j / N * h, 0).applyMatrix4(M), HideoutKit.spot(o.mat || 'drawn', sx + i / n * sw, sy + sh - j / N * sh)];
        this.weave(o.mat || 'drawn', n, N, (i, j) => at(i, j)[0], (i, j) => at(i, j)[1], tint, both);
    }

    // A box that wears a picture from the sheet: whole on the sides in `full`, a strip of its edge on the others. `crop`:
    // the part of the picture to use instead, from its left, top, right and bottom; `top`: another picture for the lid;
    // `wrap`: the picture is the back, the top and the front in one piece, so that lines go on round the edges, with `ends`.
    // `warp`: as in `box`.
    block([sx, sy, sw, sh], x, y, z, w, h, d, o) {
        const M = this.matrix(x, y + h / 2, z, o);
        const [cl, ct, cr, cb] = o.crop || [0, 0, 0, 0];
        const part = (l, t, r, b) => {
            const [[u0, v0], [u1, v1]] = [HideoutKit.spot(o.mat, l, b), HideoutKit.spot(o.mat, r, t)];
            return [u0, u1, v0, v1];
        };
        const side = part(sx + cl, sy + ct, sx + sw - cr, sy + sh - cb);
        const tint = new THREE.Color(o.tint || 0xffffff);
        const fold = [0, h, h + d, h + d + h].map(v => sy + sh * v / (h + d + h));
        const strip = o.wrap && {
            '+': part(sx, fold[2], sx + sw, fold[3]), '^': part(sx, fold[1], sx + sw, fold[2]), '-': part(sx + sw, fold[1], sx, fold[0]),
            '>': part(o.ends[0], o.ends[1], o.ends[0] + o.ends[2], o.ends[1] + o.ends[3])
        };
        for (const f of '><+-^') {
            const [a, u, v] = HideoutKit.FACES[f];
            const at = (i, j) => this.push(new THREE.Vector3((a[0] + u[0] * i + v[0] * j) * w, (a[1] + u[1] * i + v[1] * j) * h, (a[2] + u[2] * i + v[2] * j) * d).applyMatrix4(M), o.warp);
            if (strip) {
                const [u0, u1, v0, v1] = strip[f] || strip['>'];
                this.weave(o.mat, 1, 1, at, (i, j) => [i ? u1 : u0, j ? v1 : v0], tint, o);
                continue;
            }
            const T = f === '^' && o.top;
            const [u0, u1, v0, v1] = T ? part(T[0], T[1], T[0] + T[2], T[1] + T[3]) : side;
            const top = o.full && !o.full.includes(f) ? v0 + (o.mat ? 6 / Hideout.TALL : 3 / 256) : v1;
            this.weave(o.mat || 'drawn', 1, 1, at, (i, j) => [i ? u1 - 0.001 : u0 + 0.001, j ? top - 0.001 : v0 + 0.001], tint, o);
        }
    }

    wire(a, b, thick = 0.02) {
        const mid = a.clone().lerp(b, 0.5);
        const d = b.clone().sub(a);
        this.box('iron', mid.x, mid.y - thick / 2, mid.z, thick, thick, d.length(), { ry: Math.atan2(d.x, d.z), rx: -Math.asin(d.y / d.length()), faces: '><^_', seg: 9, tint: 0x55504e });
    }

    // Makes the meshes, by material.
    finish() {
        const made = {};
        for (const [name, P] of Object.entries(this.parts)) {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(P.pos, 3));
            g.setAttribute('uv', new THREE.Float32BufferAttribute(P.uv, 2));
            g.setAttribute('color', new THREE.Float32BufferAttribute(P.col, 3));
            const o = { map: this.texture(name), vertexColors: true };
            if (name === 'draw/chain' || HideoutKit.TALL[name]) {
                Object.assign(o, { alphaTest: 0.5, side: THREE.DoubleSide });
            }
            const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial(o));
            // Shots hit the real rock. It is drawn last, so what stands in front of it hides it for free.
            if (name !== 'rock') {
                m.raycast = () => {};
            }
            m.renderOrder = name === 'rock' ? 2 : name === 'dirt' ? 1 : 0;
            this.b.group.add(m);
            made[name] = m;
        }
        this.parts = {};
        return made;
    }
}
// Sheets of see-through drawings, and how tall they are.
HideoutKit.TALL = { drawn: Hideout.TALL };
// Corner, then the way across and up, as parts of the box.
HideoutKit.FACES = {
    '>': [[0.5, -0.5, 0.5], [0, 0, -1], [0, 1, 0]],
    '<': [[-0.5, -0.5, -0.5], [0, 0, 1], [0, 1, 0]],
    '+': [[-0.5, -0.5, 0.5], [1, 0, 0], [0, 1, 0]],
    '-': [[0.5, -0.5, -0.5], [-1, 0, 0], [0, 1, 0]],
    '^': [[-0.5, 0.5, 0.5], [1, 0, 0], [0, 0, -1]],
    '_': [[-0.5, -0.5, -0.5], [1, 0, 0], [0, 0, 1]]
};

// The way out, in place of a `Door`: E gets in, the cart climbs the track for `CONFIG.startRoom.ride` seconds while the
// fog closes in, and at the top the player has `passed`. Each player rides on their own; a teammate on the track is
// drawn in a cart of their own (`spare`). `isOpen` stays false, so one player leaving moves nobody else.
class MineCart {
    constructor(b, cart, lift) {
        this.b = b;
        this.locked = true;
        this.isOpen = false;
        this.t = -1;            // seconds into the ride; -1: standing
        this.done = false;
        this.roll = 0;
        this.lift = lift;
        this.run = 0;           // metres the chain has run
        this.gone = 0;          // metres the cart has come
        this.from = new THREE.Vector3();
        this.cart = cart;
        cart.position.z = MineCart.Z;
        b.group.add(cart);
        this.spare = [];
        for (let i = 1; Coop.running && i < Players.list.length; i++) {
            const c = cart.clone();
            c.visible = false;
            c.userData.gone = -1;
            b.group.add(c);
            this.spare.push(c);
        }
    }

    // The track's height at `z`: flat, a short bend, then a steady climb.
    static height(z) {
        const d = MineCart.BEND - z;
        return MineCart.SLOPE * (d <= -1 ? 0 : d >= 1 ? d : (d + 1) * (d + 1) / 4);
    }

    static tilt(z) {
        const d = MineCart.BEND - z;
        return Math.atan(MineCart.SLOPE * Math.max(0, Math.min(1, (d + 1) / 2)));
    }

    static put(cart, z) {
        cart.position.set(0, MineCart.height(z) + 0.162, z);       // its wheels stand on the rails
        cart.rotation.x = MineCart.tilt(z);
    }

    near(pos) {
        return this.t < 0 && Math.hypot(pos.x, pos.z - MineCart.Z) < CONFIG.startRoom.reach;
    }

    // `Door`'s E. The cart uses the room's own prompt instead (`offer`).
    open() {
    }

    passed() {
        return this.done;
    }

    // The end of the ride.
    leaving() {
        return this.done || this.t > CONFIG.startRoom.ride - 1.4;
    }

    board() {
        if (this.locked || this.t >= 0) {
            return;
        }
        this.t = 0;
        this.from.copy(Player.pos);
        Sfx.clip('hk-chains', null, { gain: 0.45, delay: 0.1 });
    }

    // How far the cart has come at `k` (0..1) of the ride: it rolls to the foot of the climb, the hook takes the chain
    // there (`HOOK`), and from then on it goes up as steadily as the chain runs.
    static way(k) {
        const { HOOK, ROLL, LENGTH } = MineCart;
        if (k < HOOK) {
            const q = k / HOOK;
            return ROLL * q * q * (3 - 2 * q);
        }
        const u = (k - HOOK) / (1 - HOOK);
        const soft = 0.08;
        return ROLL + (LENGTH - ROLL) * (u < soft ? u * u / (2 * soft) : u - soft / 2) / (1 - soft / 2);
    }

    // The chain runs `d` metres on: its picture slides, the wheel turns.
    haul(d) {
        this.run += d;
        this.lift.chain.map.offset.y = -(this.run / MineCart.LINK) % 1;
        this.lift.wheel.rotation.x = this.run / MineCart.WHEEL;
    }

    // The catch under the cart falls into the next notch, so it cannot roll back: the clacking of a chain lift.
    // `pos`: where, null for the player's own cart.
    clack(before, now, pos) {
        const { ROLL, NOTCH } = MineCart;
        if (now > ROLL && Math.floor((now - ROLL) / NOTCH) !== Math.floor((before - ROLL) / NOTCH)) {
            Sfx.clip(before <= ROLL ? 'cart-catch' : 'cart-clack', pos, { gain: before <= ROLL ? 0.8 : 0.6, rate: 0.97 + Math.random() * 0.06, gap: 0.05 });
        }
    }

    // The room's E action while at the cart or in it.
    offer(room) {
        const key = Keys.key('interact');
        if (this.t >= 0) {
            room.use = { from: this, text: this.t > 0.6 && !this.done ? key + ': skip' : '', act: () => this.t > 0.6 && (this.done = true) };
        } else if (!this.locked && Game.present && this.near(Player.pos)) {
            room.use = { from: this, text: key + ': ride up', act: () => this.board() };
        }
    }

    // After `Player.update`, whose movement it overrules during the ride.
    update(dt) {
        this.others();
        if (this.t < 0 || !Game.present) {
            return;
        }
        const C = CONFIG.startRoom;
        const calm = Settings.stillCards();
        const ride = calm ? C.calm : C.ride;
        this.t = Math.min(ride, this.t + dt);
        const hop = Math.min(1, this.t / 0.5);
        const k = Math.max(0, (this.t - 0.5) / (ride - 0.5));
        const { HOOK, ROLL, NOTCH } = MineCart;
        const gone = MineCart.way(k);
        const z = MineCart.Z - gone;
        MineCart.put(this.cart, z);
        // The chain starts first; once the cart hangs on it they move as one.
        const step = gone - this.gone;
        this.haul(k < HOOK ? dt * 4 * Math.min(1, this.t / 0.6) : step);
        if (!calm || gone < ROLL + NOTCH) {
            this.clack(this.gone, gone, null);      // the short ride only gets the catch: all the clacks would be one rattle
        }
        this.gone = gone;
        if (!calm && k >= HOOK) {
            // A jolt as the chain takes it, a small one at every notch.
            const jolt = Math.exp(-(this.t - 0.5 - HOOK * (ride - 0.5)) * 6);
            const q = (gone - ROLL) / NOTCH % 1;
            this.cart.rotation.x += jolt * 0.07 * Math.cos(jolt * 9);
            this.cart.position.y += Math.exp(-q * 7) * 0.018;
            this.cart.rotation.z = Math.sin(gone * 0.8) * 0.014;
        }
        const e = hop * hop * (3 - 2 * hop);
        Player.pos.set(this.from.x * (1 - e), 0, this.from.z + (z + 0.1 - this.from.z) * e);
        Player.pos.y = this.from.y + (this.cart.position.y + 0.4 - this.from.y) * e + Math.sin(hop * Math.PI) * 0.35;
        Player.vel.set(0, 0, 0);
        Player.onGround = true;
        Player.syncCamera();
        camera.rotation.z = this.cart.rotation.z * 1.4;
        if (gone > this.roll && !this.done) {
            this.roll = gone + 2.4;
            Sfx.clip('hk-logroll', null, { gain: 0.26, rate: 1.3 });
        }
        // The dark at the top.
        const dark = Math.max(0, (k - 0.55) / 0.45);
        this.b.fog.near = 12 * (1 - dark);
        this.b.fog.far = 52 - 51.8 * Math.pow(dark, 0.6);
        // The glows have no fog (it would show as grey squares), so they go out with the light.
        const h = this.b.hide;
        [h.bulbs, h.lamps, h.motes, h.beams].forEach(p => p.material.color.setScalar(Math.max(0, 1 - dark * 1.5)));
        h.heat.visible = !dark;
        if (this.t >= ride) {
            this.done = true;
        }
    }

    // Teammates on the track.
    others() {
        this.spare.forEach(c => {
            c.visible = false;
        });
        let n = 0;
        let far = 0;
        for (const p of Players.list) {
            const c = this.spare[n];
            if (c && !p.local && p.inRoom && !p.down && Math.abs(p.pos.x) < 0.3 && p.pos.z < MineCart.Z - 0.1 && p.pos.y > 0.3) {
                const av = Coop.avatars.get(p.id);
                MineCart.put(c, (av ? av.base.z : p.pos.z) - 0.1);
                c.visible = true;
                const gone = MineCart.Z - c.position.z;
                const was = c.userData.gone;
                if (was >= 0 && gone > was) {
                    far = Math.max(far, gone - was);
                    this.clack(was, gone, c.position);
                }
                c.userData.gone = gone;
                n++;
            }
        }
        for (let i = n; i < this.spare.length; i++) {
            this.spare[i].userData.gone = -1;
        }
        if (far && this.t < 0) {
            this.haul(far);
        }
    }
}
MineCart.Z = -5.2;            // where it waits
MineCart.BEND = -7.2;      // where the climb begins
MineCart.SLOPE = 0.46;
MineCart.LENGTH = 17;
MineCart.HOOK = 0.24;         // of the ride: when the chain takes the cart
MineCart.ROLL = 1.4;          // metres it rolls until then
MineCart.NOTCH = 0.72;        // metres from one clack to the next
MineCart.CHAIN = 0.17;        // the chain's height over the track
MineCart.LINK = 0.25;         // metres of chain in draw/chain.png
MineCart.DRIVE = [-1.42, 1.35, -8.75];     // the winch's wheel, in view from the cart
MineCart.WHEEL = 0.85;        // its radius

Rooms.register('start', {
    name: 'Start',
    color: 0xf2f2f2,
    // The cart leaves once the player has picked their weapons (js/loadout.js).
    lockText() {
        const n = Loadout.own.length;
        return 'Take ' + (CONFIG.loadout.start - n) + (n ? ' more weapon first' : ' weapons first');
    },
    build(b) {
        Hideout.build(b);
        Loadout.build(b);
    },
    update(dt, room) {
        Loadout.update(dt, room);
        room.door.offer(room);
        Hideout.update(dt, room);
    }
});
