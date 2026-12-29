// The start room: a looters' hideout in an old mine. You wake beside the minecart you crashed in, pick your weapons
// (js/loadout.js: what is on offer, taking and putting back) and leave through the mine station behind the broken
// wall, on a cart that climbs a track into the dark (`MineCart`, which stands in for the room's door).
//
// Looks only, and cheap: everything that never moves is one mesh per material (`HideoutKit`), textured with 64 px
// tiles (media/start: rock, dirt, wood, iron, gravel, paint, 32 px a metre) or, for the hoard, pictures cut from one sheet
// (hoard.png, places in `Hideout.SHEET`). There are no lamps: the light of the fire, the lanterns and the coloured
// bulbs is worked out once per corner when the room is built and kept in the vertex colours. What glows on top is
// points and pictures. Every client builds the same room (its own random stream, not the world's).
const Hideout = {
    // hoard.png: x, y, width, height of each picture.
    SHEET: {
        tin: [0, 0, 88, 64], boards: [89, 0, 138, 54], shovel: [228, 0, 12, 46], blanket: [0, 65, 56, 42],
        pickaxe: [57, 65, 30, 42], wheel: [88, 65, 40, 40], shrooms: [129, 65, 34, 36], johns: [164, 65, 18, 34],
        map: [183, 65, 44, 32], shirt: [0, 108, 28, 28], sack: [29, 108, 20, 24], pot: [50, 108, 18, 18],
        case: [69, 108, 28, 18], photo: [98, 108, 14, 18], sprouts: [113, 108, 26, 16], arrow: [140, 108, 30, 16],
        bucket: [171, 108, 14, 14], boots: [186, 108, 18, 14], socks: [205, 108, 16, 14], jars: [0, 137, 60, 14],
        radio: [61, 137, 22, 14], tins: [84, 137, 64, 12]
    },
    BULBS: [0xff7a62, 0xffc05e, 0x86d99a, 0x7fb4ff, 0xf08fd0],
    WARM: 0xffc98a,
    LINES: [
        'Take two. I need the rest.', 'Watch the cart, it\'s sharp.', 'Soup\'s not ready.', 'Leave me one I can chop wood with.',
        'Don\'t touch the washing.', 'That rope\'s older than me.', 'Find any coffee, bring it back.', 'My brakes went too.',
        'Still raining up there?', 'Third cart this month.'
    ],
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
        if (!this.tex[name]) {
            const t = new THREE.TextureLoader().load('media/start/' + name + '.png', x => renderer.initTexture(x));
            t.magFilter = THREE.NearestFilter;
            if (['rock', 'dirt', 'wood', 'iron', 'gravel', 'paint', 'chain'].includes(name)) {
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

    // Called when a run starts, so the pictures are here before the room is.
    preload() {
        ['rock', 'dirt', 'wood', 'iron', 'gravel', 'paint', 'chain', 'hoard', 'fire', 'glow', 'bulb', 'pick'].forEach(n => this.texture(n));
        // The writing on the signs: a canvas only uses a font that is already here.
        document.fonts.load('700 40px "Barlow Condensed"').catch(() => {});
        Sfx.preload(['hk-chains', 'hk-logroll', 'cart-catch', 'cart-clack', 'music-mushrooms']);
    },

    // A picture with writing on it. `draw(g)` paints it; kept for the session.
    canvas(key, w, h, draw) {
        if (!this.tex[key]) {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            draw(c.getContext('2d'));
            this.tex[key] = new THREE.CanvasTexture(c);
        }
        return this.tex[key];
    },

    write(g, text, x, y, size, most, color) {
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = color;
        do {
            g.font = '700 ' + size + 'px "Barlow Condensed", sans-serif';
            size -= 2;
        } while (size > 12 && g.measureText(text).width > most);
        g.fillText(text, x, y);
    },

    // A plate of coarse pixels: body, a lighter top edge, a darker bottom one.
    plate(g, w, h, body, lit, dark, px = 8) {
        g.fillStyle = body;
        g.fillRect(0, 0, w, h);
        g.fillStyle = dark;
        g.fillRect(0, h - px, w, px);
        g.fillStyle = lit;
        g.fillRect(0, 0, w, px);
        for (const x of [0, w - px]) {
            g.clearRect(x, 0, px, px);
            g.clearRect(x, h - px, px, px);
        }
    },

    // The painted board over the broken wall.
    board(text, good) {
        return this.canvas('board:' + text, 512, 128, g => {
            this.plate(g, 512, 128, '#5f4c42', '#7a6554', '#453731');
            this.write(g, text, 256, 66, 78, 460, good ? '#a9d8bd' : '#e6d6ae');
        });
    },

    // The board with a weapon's name: dark with a pale rim, so it stands out from the painted boards and the rock alike.
    tag(name, mine) {
        return this.canvas('tag:' + name + mine, 512, 128, g => {
            const rim = mine ? '#5f584e' : '#f0e4c0';
            this.plate(g, 512, 128, rim, rim, rim);
            g.fillStyle = mine ? '#2e2b2a' : '#2a2320';
            g.fillRect(12, 12, 488, 104);
            this.write(g, mine ? 'Taken' : name, 256, 67, 76, 464, mine ? '#8a8378' : '#fff3cf');
        });
    },

    // The tags of all the weapons are one mesh with one picture; `set(i, tag)` puts one on it.
    tags(b) {
        const n = this.SPOTS.length;
        const map = this.canvas('tags', 512, 128 * n, () => {});
        const g = new THREE.BufferGeometry();
        const pos = [];
        const uv = [];
        const M = new THREE.Matrix4();
        this.SPOTS.forEach((S, i) => {
            const [x0, y0, z0] = S.at;
            M.makeRotationY(S.yaw).setPosition(x0 + Math.sin(S.yaw) * 0.08, y0 - this.SIGN, z0 + Math.cos(S.yaw) * 0.08);
            for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
                pos.push(...new THREE.Vector3(x * 0.98, y * 0.245, 0).applyMatrix4(M).toArray());
                uv.push((x + 1) / 2, 1 - (i + (1 - y) / 2) / n);
            }
        });
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 }));
        m.raycast = () => {};
        b.group.add(m);
        return {
            set(i, tag) {
                const c = map.image.getContext('2d');
                c.clearRect(0, i * 128, 512, 128);
                c.drawImage(tag.image, 0, i * 128);
                map.needsUpdate = true;
            }
        };
    },

    words(text) {
        return this.canvas('say:' + text, 512, 128, g => {
            this.plate(g, 512, 100, '#c1b79d', '#d8d0b8', '#b3a98f');
            g.fillStyle = '#c1b79d';
            g.fillRect(240, 100, 24, 8);
            g.fillRect(248, 108, 8, 8);
            this.write(g, text, 256, 52, 54, 470, '#2a2524');
        });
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
        k.box('iron', x, y + 0.16, z, 0.2, 0.05, 0.2, {});
        k.box('iron', x, y - 0.19, z, 0.2, 0.05, 0.2, {});
        k.box('wood', x, y - 0.14, z, 0.13, 0.3, 0.13, { flat: 0xffdf9a, faces: '><+-' });
        k.box('iron', x, y + 0.2, z, 0.03, 0.35, 0.03, { faces: '><+-' });
        this.lamps.push([x, y, z]);
    },

    crate(k, x, y, z, s, yaw = 0, tint = 0xffffff) {
        k.box('wood', x, y, z, s, s, s, { ry: yaw, tint, faces: '><+-' });
        for (const h of [0, s - s * 0.16]) {
            k.box('wood', x, y + h - 0.01, z, s * 1.06, s * 0.16, s * 1.06, { ry: yaw, tint: 0xd8c8b8, faces: h ? '><+-^' : '><+-' });
        }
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
                k.arch('iron', z, [r, knee, 0], { w: w + 0.07, t: t + 0.03, n: 1, span: [a - 0.014, a + 0.014], tint: 0xcfc4bb });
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
            k.sheet(this.SHEET.tin, z, [DEN[0] - 0.42, DEN[1], 0], a, turn);
        }
        k.sheet(this.SHEET.tin, -6.9, [SHAFT[0] - 0.36, SHAFT[1], 0], 0.68, 0);

        // Lamps: a tin shade on a rod from the ridge; lanterns over the weapons, in the station.
        for (const [x, y, z] of this.HUNG) {
            k.drum('iron', x, y + 0.14, z, 0.46, 0.1, 0.26, { sides: 8, tint: 0xb9c4b4 });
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
        for (const h of [0, 0.2]) {
            k.box('iron', x, y + h, 4.4, 0.2, 0.05, 9.2, { faces: '><_^', seg: 2.4 });
        }
        k.box('iron', x, y + 0.05, 4.4, 0.06, 0.15, 9.2, { faces: '><', seg: 2.4 });
        k.box('iron', x, y - 0.32, 8.2, 0.34, 0.34, 0.42, { tint: 0xe0a060 });
        for (const side of [-1, 1]) {
            k.box('iron', x + side * 0.08, 1.75, 8.2, 0.05, y - 2, 0.05, { faces: '><+-', seg: 1.6, tint: 0xb0aaa4 });
        }
        k.box('iron', x, 1.45, 8.2, 0.24, 0.32, 0.12, { rz: 0.2, tint: 0xe0a060 });
    },

    // Sleepers and rails, the trestle under the climb, and the tunnel. Everything follows `MineCart.height`.
    track(k) {
        const at = MineCart.height;
        const rail = (a, c) => {
            const len = Math.hypot(a - c, at(c) - at(a));
            for (const x of [-0.5, 0.5]) {
                k.box('iron', x, (at(a) + at(c)) / 2 + 0.06, (a + c) / 2, 0.08, 0.1, len + 0.04, { rx: Math.atan2(at(c) - at(a), a - c), tint: 0xd8d4cf, faces: '><+^_', seg: 1.7 });
            }
        };
        for (let z = -3.5, i = 0; z > -38; z -= 0.75, i++) {
            k.box('wood', 0, at(z) - 0.02, z, 1.5, 0.1, 0.24, { ry: Math.sin(i * 7) * 0.05, rx: MineCart.tilt(z), tint: 0xc8b8a8, faces: z < MineCart.BEND && z > -12 ? '><+-^_' : '><+-^' });
            // Short rails in the bend, long ones where the track is straight.
            const bend = z < MineCart.BEND + 2 && z > MineCart.BEND - 2;
            if (bend || i % 2 === 0) {
                rail(z + 0.375, z - (bend ? 0.375 : 1.125));
            }
        }
        k.box('wood', 0, 0, -3.1, 1.7, 0.45, 0.22, {});                             // buffer stop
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
            [2.4, -0.03, 9.75, 0.26], [1.15, -0.03, 8.95, 0.2], [-1.25, -0.02, 9.25, 0.24], [0.6, 0, 9.05, 0.13], [-2.65, -0.03, 9.7, 0.3]]) {
            k.box('rock', cx + x, y, z, s * 1.2, s, s, { ry: x * 5, rx: 0.25, rz: z - 10, warp: 0.1 });
        }
        k.box('wood', cx - 0.95, 0.05, 10.35, 0.24, 2.3, 0.24, { rx: 0.5, rz: -0.42 });
        for (const s of [-1, 1]) {
            k.box('iron', cx + s * 0.5, 0.05, 8.85, 0.08, 0.1, 2.2, { rx: s > 0 ? 0 : -0.1, ry: s > 0 ? -0.03 : -0.16 });
        }
        for (const [z, ry] of [[9.1, 0.04], [8.4, -0.12], [7.85, 0.3]]) {
            k.box('wood', cx, -0.02, z, 1.5, 0.1, 0.24, { ry });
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
    },

    // The winch that pulls the carts up: motor and gears in a yellow housing, a big chain wheel on a stand (it turns, so
    // it is made in `lift`), the shaft to the pit between the rails where the chain comes up.
    winch(k) {
        const [x, y, z] = MineCart.DRIVE;
        const paint = (px, py, pz, w, h, d, u, v, o = {}) => k.box('paint', px, py, pz, w, h, d, Object.assign({ at: [u, v] }, o));
        k.box('iron', 0, 0, -6.42, 0.46, 0.13, 0.4, { tint: 0x8a8682 });
        k.box('iron', (x - 0.2) / 2, 0.02, -6.42, -x - 0.2, 0.1, 0.12, { tint: 0x8a8682 });
        for (const s of [-1, 1]) {
            k.box('iron', x + s * 0.17, 0, z + 0.16, 0.07, y + 0.08, 0.09, { rx: -0.13, tint: 0xa8a4a0 });
            k.box('iron', x + s * 0.17, 0, z - 0.16, 0.07, y + 0.08, 0.09, { rx: 0.13, tint: 0xa8a4a0 });
        }
        k.box('iron', x, y - 0.05, z, 0.5, 0.1, 0.1, { tint: 0x8a8682 });
        paint(x, 0, z + 1.4, 0.62, 0.12, 1.05, 0, 0);
        paint(x, 0.12, z + 1.4, 0.5, 0.5, 0.6, 0.05, 0.53);
        k.drum('iron', x, 0.8, z + 1.4, 0.19, 0.19, 0.56, { sides: 8, rz: Math.PI / 2, tint: 0xb0aca6 });
        k.box('iron', x - 0.1, 0.98, z + 1.6, 0.07, 0.5, 0.07, { tint: 0x7a7672 });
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
            k.weave('chain', 1, zs.length - 1, (i, j) => new THREE.Vector3((i - 0.5) * 0.25 * flat, at(zs[j]) + MineCart.CHAIN + (i - 0.5) * 0.25 * (1 - flat), zs[j]),
                (i, j) => [i, run[j] / MineCart.LINK + (1 - flat) * 0.5], white, { both: true });
        }
        const chain = k.finish().chain.material;
        const wheel = new THREE.Group();
        wheel.position.set(...MineCart.DRIVE);
        const w = new HideoutKit({ group: wheel }, this.lights(), wheel.position);
        // Five discs side by side make it as thick as a real one.
        for (let i = -2; i <= 2; i++) {
            w.flat(this.SHEET.wheel, i * 0.022, -MineCart.WHEEL, 0, Math.PI / 2, { s: MineCart.WHEEL / 0.625, tint: Math.abs(i) === 2 ? 0xffffff : 0x8a8682 });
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
        const wood = (...a) => k.box('wood', ...a);
        // The boards the weapons hang on: two on each side of the hole, a shorter piece on the left wall.
        this.flat(k, 'boards', -4.2, 1, 0.2, 0);
        this.flat(k, 'boards', 4.2, 1, 0.2, 0);
        const [sx, sy, , sh] = this.SHEET.boards;
        k.flat([sx, sy, 75, sh], -6.6, 1, 3.9, Math.PI / 2, {});

        // Under the left ones a workbench: a vice, a tin of nails, offcuts under it.
        for (const [z, tint] of [[0.38, 0xffffff], [0.68, 0xe9ddd2], [0.98, 0xffffff]]) {
            wood(-4.1, 0.86, z, z > 0.9 ? 4.2 : 4.3, 0.09, 0.29, { tint });
        }
        for (const x of [-6, -4.3, -2.2]) {
            wood(x, 0, 0.95, 0.14, 0.86, 0.14, { faces: '><+-' });
        }
        wood(-4.1, 0.24, 0.85, 4, 0.12, 0.08, {});
        k.box('iron', -4.2, 0.95, 0.95, 0.16, 0.2, 0.3, {});
        k.box('iron', -4.2, 1.05, 1.17, 0.24, 0.12, 0.08, {});
        k.box('iron', -4.2, 1.02, 1.24, 0.34, 0.03, 0.03, {});
        k.drum('iron', -5.75, 1.02, 0.95, 0.07, 0.07, 0.15, { sides: 6, tint: 0xd8a090 });
        for (const [y, z, ry] of [[0, 0.5, 0.05], [0.13, 0.52, -0.04], [0, 0.72, -0.08]]) {
            wood(-5.1, y, z, 1.5, 0.12, 0.17, { ry, tint: 0xd8c4b0 });
        }
        k.solid(-4.1, 0, 0.55, 4.4, 0.95, 1.1);

        // Under the right ones the big box the scavenger keeps the tools in, a barrel and flour.
        this.crate(k, 2.95, 0, 0.75, 0.86, 0.04);
        wood(2.15, 0, 0.62, 0.62, 0.5, 0.62, { ry: -0.2 });
        k.solid(2.8, 0, 0.7, 1.75, 0.88, 1.15);
        k.drum('wood', 5.95, 0.45, 0.75, 0.4, 0.4, 0.9, { sides: 8 });
        for (const y of [0.18, 0.72]) {
            k.drum('iron', 5.95, y, 0.75, 0.42, 0.42, 0.07, { sides: 8 });
        }
        this.flat(k, 'sack', 4.95, 0, 0.9, -0.15, { s: 1.15 });
        this.flat(k, 'sack', 4.35, 0, 0.7, 0.25);
        k.solid(5.2, 0, 0.6, 2.4, 0.9, 1.05);
        // Fire: stones, logs, a pot on three poles.
        const [fx, fz] = this.FIRE;
        [[0, 0.4, 0.26], [0.62, 0.3, 0.2], [1.15, 0.44, 0.3], [1.9, 0.34, 0.22], [2.55, 0.42, 0.24], [3.3, 0.28, 0.2], [3.9, 0.4, 0.3], [4.75, 0.36, 0.2], [5.5, 0.44, 0.27]].forEach(([a, w, h]) => {
            k.box('rock', fx + Math.cos(a) * 0.76, -0.05, fz + Math.sin(a) * 0.76, 0.3, h, w, { ry: -a, warp: 0.1 });
        });
        // Three poles, a chain and the soup.
        for (const a of [0.5, 2.6, 4.7]) {
            const [x, z] = [Math.cos(a) * 0.62, Math.sin(a) * 0.62];
            k.wire(new THREE.Vector3(fx + x, 0, fz + z), new THREE.Vector3(fx - x * 0.08, 1.95, fz - z * 0.08), 0.045);
        }
        k.wire(new THREE.Vector3(fx, 1.85, fz), new THREE.Vector3(fx + 0.01, 1.45, fz), 0.025);
        k.drum('iron', fx, 1.26, fz, 0.17, 0.23, 0.3, { sides: 8, tint: 0x9a9490 });
        k.drum('iron', fx, 1.42, fz, 0.26, 0.26, 0.04, { sides: 8 });
        for (let i = 0; i < 4; i++) {
            k.drum('wood', fx, 0.16, fz, 0.09, 0.08, 1.15, { rz: Math.PI / 2 - 0.12, ry: i * 0.8 + 0.3, tint: 0x9a8478 });
        }
        k.solid(fx, 0, fz, 1.5, 1.3, 1.5);
        // The box the scavenger sits on.
        const [mx, mz] = this.MAN;
        this.crate(k, mx - 0.05, 0, mz + 0.03, 0.48, Math.atan2(fx - mx, fz - mz));
    },

    // One picture of the hoard, `y` its lower edge.
    flat(k, name, x, y, z, yaw = 0, o = {}) {
        k.flat(this.SHEET[name], x, y, z, yaw, o);
    },

    // How the scavenger lives. Everything has its place for a reason, none of it is strewn by chance: they sleep in the
    // warm corner behind the fire, keep food on the shelf by it, dry their washing over it, and get light from a
    // generator at the back wall.
    junk(k) {
        const low = DETAIL.enemies === 'potato';
        const R = Math.PI / 2;
        const wood = (...a) => k.box('wood', ...a);
        const pic = (...a) => this.flat(k, ...a);

        // Bed: a pallet, a mattress of sacks, the blanket pulled up askew, a rolled coat for a pillow. Boots beside it.
        for (const z of [8.75, 9.4, 10.05]) {
            wood(5.6, 0, z, 1.25, 0.16, 0.14, { faces: '><+-' });
        }
        wood(5.6, 0.16, 9.4, 1.3, 0.06, 1.95, {});
        k.block(this.SHEET.sack, 5.6, 0.22, 9.4, 1.1, 0.16, 1.85, { crop: [6, 9, 5, 9] });
        k.block(this.SHEET.blanket, 5.58, 0.26, 9.12, 1.2, 0.17, 1.35, { ry: 0.05, full: '^' });
        k.block(this.SHEET.shirt, 5.62, 0.38, 10.08, 0.75, 0.17, 0.32, { ry: -0.12, crop: [8, 4, 5, 20] });
        k.solid(5.6, 0, 9.4, 1.3, 0.5, 1.95, 0x807564);
        pic('boots', 4.75, 0, 9, -2.1, { s: 0.8 });
        // By the head of it a box with the radio, and the one photograph.
        this.crate(k, 4.55, 0, 10.05, 0.5, 0.1);
        k.block(this.SHEET.radio, 4.55, 0.5, 10.05, 0.42, 0.27, 0.16, { ry: R * 2 - 0.25, full: '+' });
        k.wire(new THREE.Vector3(4.72, 0.76, 10.05), new THREE.Vector3(4.95, 1.3, 10.12), 0.012);
        pic('photo', 6.42, 1.2, 9.5, -R, { roll: 0.06, s: 0.62 });

        // Washing on a line over the warm side of the fire.
        const [a, c] = [new THREE.Vector3(6.35, 2.5, 5.6), new THREE.Vector3(6.25, 2.45, 8.6)];
        k.wire(a, c, 0.018);
        pic('shirt', 6.24, 1.62, 6.25, -R - 0.08);
        pic('johns', 6.22, 1.42, 7.15, -R + 0.06);
        pic('socks', 6.22, 2.03, 7.8, -R, { s: 0.95 });

        // Pantry: two shelves between the ribs, water and a bucket under them.
        for (const [y, w] of [[1.12, 2.9], [1.72, 2.9]]) {
            wood(6.32, y, 3.9, 0.36, 0.06, w, { faces: '<^_+-' });
        }
        for (const z of [2.62, 5.18]) {
            wood(6.4, 0, z, 0.12, 2.3, 0.12, { faces: '><+-' });
        }
        pic('tins', 6.26, 1.18, 3.55, -R, { s: 0.75 });
        pic('jars', 6.26, 1.78, 4.3, -R, { s: 0.75 });
        pic('tins', 6.28, 1.78, 2.98, -R, { s: 0.6 });
        pic('pot', 6.2, 1.18, 4.75, -R, { s: 0.8 });
        k.drum('wood', 6.05, 0.45, 3.3, 0.36, 0.36, 0.9, { sides: 8 });
        k.drum('iron', 6.05, 0.72, 3.3, 0.38, 0.38, 0.06, { sides: 8 });
        pic('bucket', 5.62, 0, 4.15, -R + 0.5, { s: 1.05 });
        k.solid(6.15, 0, 3.9, 0.8, 1.8, 2.8);

        // Spare pit props, stacked and wedged, the plan of the mine over them.
        for (const [x, y, z] of [[-6.15, 0.17, 6.9], [-5.8, 0.17, 6.95], [-5.45, 0.17, 6.82], [-5.98, 0.47, 6.86], [-5.63, 0.47, 6.95]]) {
            k.drum('wood', x, y, z, 0.17, 0.165, 2.1, { sides: low ? 6 : 8, rx: R, tint: x > -5.7 ? 0xd8c8bc : 0xf0e4da });
        }
        wood(-5.24, 0, 6.3, 0.1, 0.12, 0.2, { rz: 0.5 });
        k.solid(-5.8, 0, 6.9, 1.05, 0.66, 2.1, 0x5f4c42);
        pic('map', -6.4, 1.3, 7, R, { roll: 0.03, s: 1.05 });

        // The generator that feeds the bulbs: skids, engine, tank, pipe, its cable up the wall (`strings`), fuel beside it.
        const [gx, gz] = [1.5, 9.95];
        for (const z of [gz - 0.25, gz + 0.25]) {
            wood(gx, 0, z, 1.5, 0.1, 0.12, {});
        }
        k.box('iron', gx - 0.25, 0.1, gz, 0.6, 0.5, 0.5, {});
        k.drum('iron', gx + 0.35, 0.38, gz, 0.23, 0.23, 0.55, { sides: 8, rz: R, tint: 0xd8d0c8 });
        k.box('iron', gx - 0.2, 0.62, gz, 0.72, 0.2, 0.4, { tint: 0xd88a6a });
        k.box('iron', gx - 0.52, 0.5, gz + 0.18, 0.07, 1.5, 0.07, { faces: '><+-', tint: 0x9a9490 });
        k.solid(gx, 0, gz, 1.5, 0.85, 0.75, 0x4b535c);
        k.box('iron', 2.62, 0, 9.98, 0.34, 0.46, 0.2, { ry: 0.3, tint: 0xd88a6a });
        k.box('iron', 2.98, 0, 10.06, 0.34, 0.46, 0.2, { ry: -0.15, tint: 0xb8c0a0 });

        // What was in the cart when it came down.
        k.block(this.SHEET.case, -3.2, 0, 6.95, 0.8, 0.2, 0.52, { ry: 0.7, full: '^' });
        pic('shovel', -1.4, 0.42, 9.95, 2.9, { roll: 0.3 });     // left where somebody gave up digging
        // Duckboards over the mud, from the wreck to the hole.
        for (const [x, z, len, ry] of [[-1.5, 7.5, 2.1, -1.1], [-0.35, 6.2, 2.4, -0.18], [0.02, 6.35, 2.2, -0.12], [-0.12, 3.8, 2.4, 0.05], [0.27, 4.05, 2.3, 0.02], [-0.02, 1.5, 2.3, -0.03], [0.36, 1.35, 1.9, 0.04]]) {
            wood(x, -0.02, z, 0.33, 0.08, len, { ry, faces: '><+-^', tint: 0xcabcae });
        }

        // The station: rails and sleepers for repairs, tools against the wall, two boxes that wait to go up.
        for (const [x, y, ry] of [[-3.35, 0, 0.02], [-3.1, 0, -0.01], [-3.22, 0.11, 0.05]]) {
            k.box('iron', x, y, -7.6, 0.1, 0.11, 3.3, { ry });
        }
        for (const [y, ry] of [[0, 0.06], [0.13, -0.1], [0.26, 0.03]]) {
            wood(-3.15, y, -4.1, 1.5, 0.12, 0.25, { ry: ry + R });
            wood(-2.8, y, -4.15, 1.5, 0.12, 0.25, { ry: -ry + R });
        }
        k.solid(-3.05, 0, -4.1, 0.85, 0.4, 1.5);
        k.solid(-3.2, 0, -7.6, 0.6, 0.25, 3.3);
        pic('pickaxe', 3.55, 0, -7.1, -R, { roll: -0.14, s: 0.95 });
        pic('shovel', 3.55, 0.02, -7.7, -R, { roll: 0.1 });
        this.crate(k, 3.1, 0, -4.3, 0.9, -0.12);
        this.crate(k, 3.2, 0, -3.25, 0.7, 0.2);
        k.block(this.SHEET.case, 3.1, 0.9, -4.3, 0.78, 0.2, 0.5, { ry: 1.35, full: '^' });
        k.solid(3.15, 0, -3.9, 1, 1, 1.9, 0x5f4c42);
        pic('arrow', -2.5, 2.2, -10.42, 0, { s: 1.3, roll: 0.07 });
        for (const x of [-1.05, 1.05]) {
            k.box('iron', x, 4.3, this.WALL + 0.96, 0.03, 2, 0.03, { faces: '><+-', seg: 9 });      // the sign's chains
        }
        // Two pictures crossed, so they are not flat from the side.
        for (const [x, y, z, yaw, size] of this.SHROOMS) {
            const name = size < 1 ? 'sprouts' : 'shrooms';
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
            const p = new THREE.Points(g, new THREE.PointsMaterial(Object.assign({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: !!colors }, o)));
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
            picks: points(this.SPOTS.map(S => S.at), null, { size: 0.66, map: this.texture('pick'), blending: THREE.NormalBlending, alphaTest: 0.5, transparent: false, depthWrite: true, fog: false }),
            life: motes.slice(0, 16).map((e, i) => i / 16)
        };
    },

    // A flat picture on its own; `add`: it only adds light.
    pic(b, name, w, h, x, y, z, add, map = this.texture(name)) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial(add ?
            { map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } : { map, alphaTest: 0.5, side: THREE.DoubleSide }));
        m.position.set(x, y, z);
        m.raycast = () => {};
        b.group.add(m);
        return m;
    },

    // The fire, and the scavenger beside it with something to say.
    folk(b) {
        const h = b.hide;
        const [fx, fz] = this.FIRE;
        const fire = this.texture('fire');
        fire.repeat.set(1 / 4, 1);
        h.fire = this.pic(b, 'fire', 0.95, 1.18, fx, 0.63, fz, false, fire);
        h.heat = this.pic(b, 'glow', 3.2, 3.2, fx, 0.8, fz, true);
        h.heat.material.color.setHex(0xff8a3c);
        const [mx, mz] = this.MAN;
        h.man = this.scavenger();
        h.man.position.set(mx, 0, mz);
        h.man.rotation.y = Math.atan2(fx - mx, fz - mz);
        b.group.add(h.man);
        [h.body, h.head, h.arm, h.eyes] = [h.man.children[0], h.man.children[1], h.man.children[2], h.man.children[1].getObjectByName('eyes')];
        b.solid(mx, 0, mz, 1, 1.7, 1);
        const line = this.LINES[Rng.hash(Rng.seed + '/hideout') % this.LINES.length];
        h.lines = [this.words(line), this.words('Cart\'s yours. Arms in.')];
        h.say = this.pic(b, '', 1.9, 0.475, mx, 2.2, mz, false, h.lines[0]);
        h.say.visible = false;
        h.ready = null;
    },

    // The scavenger, sitting, facing +z: body, head (with `eyes`) and the arm with the stick, in the weapons' pixels
    // (js/weapons/pixel-skin.js). Unlit like the room: the light of the fire goes into the vertex colours. Made once
    // per detail level.
    scavenger() {
        const lod = DETAIL.enemies;
        this.men = this.men || {};
        if (this.men[lod]) {
            return this.men[lod].clone();
        }
        const b = new WeaponBuilder(lod);
        const px = new PixelSkin(b, { texel: 0.02, mats: {
            coat: { ramp: [0x25332f, 0x374a43, 0x4f655b, 0x6b8175, 0x8b9f90], pat: 'steel' },
            jeans: { ramp: [0x232c38, 0x344152, 0x495a70, 0x63768d, 0x8294a8], pat: 'steel' },
            fur: { ramp: [0x5a4d40, 0x7d6c59, 0xa08d75, 0xbfae95, 0xdacdb6], pat: 'fur' },
            skin: { ramp: [0x5e3a2e, 0x855544, 0xab735c, 0xc89379, 0xdeb299] },
            hair: { ramp: [0x2a1c17, 0x412b22, 0x5d3f30, 0x7b5843, 0x99745b], pat: 'fur' },
            hat: { ramp: [0x5d4120, 0x8a6430, 0xb58a43, 0xd2ab62, 0xe8cb8c], pat: 'steel' },
            cloth: { ramp: [0x4e2a2c, 0x743c3b, 0x9a5450, 0xb87a70, 0xd2a496], pat: 'steel' },
            dark: { ramp: [0x1c1b20, 0x2a292f, 0x3b3a41, 0x504f57, 0x6a6972], pat: 'steel' },
            wood: { ramp: [0x2e2523, 0x453731, 0x5f4c42, 0x7a6554, 0x96816b], pat: 'wood' },
            lit: { ramp: [0x9a5a22, 0xc98a35, 0xefb84e, 0xffe08a, 0xfff6d0], base: 3 }
        } });
        const man = b.group();
        const body = b.group(man);
        const head = b.group(man, [0, 1.17, 0.13]);
        const arm = b.group(man, [0.27, 1.02, 0.1]);
        const eyes = b.group(head, [0, 0.165, 0.135]);
        eyes.name = 'eyes';
        const up = { cut: 0.42, ends: true, axis: [0, 1, 0] };
        const ring = (y, w, d = w, z = 0) => [0, y, z, w, d];
        const limb = { sides: 6, ends: true };

        // Coat: leaning toward the fire, belted, its skirt over the box; a patch and a line of buttons.
        const front = c => (c.p.z > 0.12 && Math.abs(c.p.x) < 0.014 ? { mat: 'dark', step: 1 } :
            c.p.z > 0 && Math.abs(c.p.x - 0.13) < 0.05 && Math.abs(c.p.y - 0.84) < 0.045 ? { mat: 'cloth', step: 2 } :
            c.p.y < 0.35 ? { mat: 'coat', step: 0 } : 0);
        px.prism([ring(0.3, 0.29, 0.2, -0.06), ring(0.52, 0.25, 0.21, -0.02), ring(0.7, 0.2, 0.155, 0.02), ring(0.95, 0.25, 0.17, 0.08), ring(1.1, 0.2, 0.13, 0.11)], 'coat', body, Object.assign({ draw: front }, up));
        px.prism([ring(0.66, 0.222, 0.178, 0.01), ring(0.725, 0.222, 0.178, 0.02)], 'dark', body, up);
        px.box(0.08, 0.075, 0.03, 'hat', body, [0, 0.69, 0.19]);
        // Fur collar and what shows of a red scarf.
        px.prism([ring(1.03, 0.235, 0.18, 0.1), ring(1.12, 0.21, 0.185, 0.11), ring(1.2, 0.145, 0.14, 0.11)], 'fur', body, up);
        px.box(0.12, 0.17, 0.05, 'cloth', body, [0.02, 0.98, 0.265], [-0.12, 0, 0.12]);
        // Legs, knee pads, boots.
        for (const s of [-1, 1]) {
            px.prism([[s * 0.12, 0.55, 0.02, 0.105, 0.1], [s * 0.17, 0.57, 0.5, 0.085, 0.085]], 'jeans', body, { cut: 0.4, ends: true });
            px.prism([[s * 0.17, 0.62, 0.47, 0.08, 0.08], [s * 0.185, 0.16, 0.42, 0.07, 0.075]], 'jeans', body, { cut: 0.4, axis: [0, -1, 0] });
            px.box(0.15, 0.17, 0.05, 'dark', body, [s * 0.172, 0.53, 0.575], [0.12, 0, 0], { base: 1 });
            px.prism([ring(0.12, 0.092, 0.1), ring(0.28, 0.098, 0.105)].map(q => [s * 0.185, q[1], 0.42, q[3], q[4]]), 'wood', body, { cut: 0.4, ends: true, axis: [0, 1, 0] });
            px.prism([[s * 0.185, 0.09, 0.32, 0.085, 0.07], [s * 0.19, 0.09, 0.52, 0.09, 0.07], [s * 0.2, 0.07, 0.68, 0.08, 0.05]], 'wood', body, { cut: 0.4, ends: true });
            px.box(0.18, 0.035, 0.38, 'dark', body, [s * 0.192, 0.018, 0.5], [0, s * 0.04, 0]);
        }
        // The arm that rests on the knee, its glove. Braces over the back.
        px.bar([[-0.25, 1.02, 0.1], [-0.36, 0.78, 0.2], [-0.2, 0.7, 0.47]], 0.088, 0.066, 'coat', body, limb);
        px.box(0.12, 0.1, 0.16, 'hair', body, [-0.17, 0.685, 0.53], [0, 0.4, 0], { base: 1 });

        // Head: jaw, brow, nose, ears; a beard and moustache; tired eyes.
        px.prism([ring(-0.08, 0.07, 0.07, -0.02), ring(0.03, 0.075, 0.075, 0)], 'skin', head, { cut: 0.4, axis: [0, 1, 0], base: -1 });
        px.prism([ring(0.0, 0.08, 0.075, 0.03), ring(0.06, 0.105, 0.105, 0.015), ring(0.18, 0.115, 0.12, 0.01), ring(0.27, 0.11, 0.115, 0)], 'skin', head, Object.assign({}, up, { cut: 0.34 }));
        px.prism([ring(-0.055, 0.055, 0.045, 0.075), ring(0.0, 0.1, 0.09, 0.045), ring(0.075, 0.117, 0.118, 0.018), ring(0.13, 0.119, 0.09, -0.02)], 'hair', head, Object.assign({}, up, { ends: [true, false] }));
        px.box(0.13, 0.032, 0.03, 'hair', head, [0, 0.093, 0.138], null, { base: 1 });
        px.box(0.036, 0.07, 0.045, 'skin', head, [0, 0.135, 0.145], [-0.15, 0, 0], { base: 1 });
        for (const s of [-1, 1]) {
            px.box(0.024, 0.055, 0.04, 'skin', head, [s * 0.122, 0.145, -0.005]);
            px.box(0.062, 0.02, 0.022, 'hair', head, [s * 0.052, 0.2, 0.135], [0, 0, s * -0.16], { base: -1 });
            px.box(0.044, 0.03, 0.012, 'fur', eyes, [s * 0.052, 0, 0], null, { base: 2, bare: true, rim: 0, draw: () => ({ mat: 'fur', step: 4 }) });
            px.box(0.018, 0.03, 0.014, 'dark', eyes, [s * 0.05, 0, 0.002], null, { bare: true, rim: 0, draw: () => ({ mat: 'dark', step: 0 }) });
        }
        // Miner's helmet, dented, with a lit lamp.
        px.prism([ring(0.215, 0.155, 0.17, 0.01), ring(0.24, 0.155, 0.17, 0.01)], 'hat', head, Object.assign({ base: -1 }, up));
        px.prism([ring(0.235, 0.137, 0.148), ring(0.315, 0.125, 0.135), ring(0.37, 0.075, 0.085)], 'hat', head, Object.assign({}, up, { cut: 0.5 }));
        px.box(0.035, 0.03, 0.22, 'hat', head, [0, 0.372, 0], null, { base: 1 });
        px.box(0.17, 0.02, 0.07, 'hat', head, [0, 0.222, 0.195], [0.15, 0, 0]);
        px.prism([[0, 0.3, 0.19, 0.046, 0.046], [0, 0.3, 0.11, 0.04, 0.04]], 'dark', head, { cut: 0.58, ends: true, base: 1 });
        px.prism([[0, 0.3, 0.198, 0.034, 0.034], [0, 0.3, 0.185, 0.034, 0.034]], 'lit', head, { cut: 0.58, ends: true, bare: true, rim: 0 });

        // The other arm, and the stick with a mushroom roasting at its end.
        px.bar([[0, 0, 0], [0.1, -0.24, 0.12], [-0.05, -0.27, 0.42]], 0.088, 0.066, 'coat', arm, limb);
        px.box(0.12, 0.11, 0.15, 'hair', arm, [-0.07, -0.27, 0.47], null, { base: 1 });
        px.bar([[-0.07, -0.31, 0.34], [-0.15, -0.16, 1.1]], 0.02, 0.014, 'wood', arm, { sides: 4, ends: true });
        px.prism([[-0.15, -0.2, 1.08, 0.032, 0.032], [-0.15, -0.14, 1.09, 0.078, 0.078], [-0.15, -0.08, 1.1, 0.036, 0.036]], 'cloth', arm, { cut: 0.5, ends: true, axis: [0, 1, 0], base: 1 });
        px.finish(man);

        // One mesh a part, lit by the fire where they sit.
        for (const g of [body, head, arm]) {
            const home = g.position.clone();
            g.position.set(0, 0, 0);
            man.remove(g);
            g.updateMatrixWorld(true);
            b.compact([g], g === head ? [eyes] : []);
            g.position.copy(home);
            man.add(g);
        }
        head.userData.y = head.position.y;
        const [mx, mz] = this.MAN;
        const kit = new HideoutKit({ group: new THREE.Group() }, this.lights());
        const place = new THREE.Matrix4().makeRotationY(Math.atan2(this.FIRE[0] - mx, this.FIRE[1] - mz)).setPosition(mx, 0, mz);
        const flat = new THREE.MeshBasicMaterial({ map: px.picture, vertexColors: true });
        man.updateMatrixWorld(true);
        man.traverse(m => {
            if (!m.isMesh) {
                return;
            }
            const M = place.clone().multiply(m.matrixWorld);
            const turn = new THREE.Matrix3().getNormalMatrix(M);
            const { position, normal, color } = m.geometry.attributes;
            for (let i = 0; i < position.count; i++) {
                const p = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(M);
                const n = new THREE.Vector3().fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
                const c = kit.light(p, n);
                color.setXYZ(i, ...[c.r, c.g, c.b].map(v => 0.16 + v / (1 + v * 0.45)));
            }
            m.material = flat;
        });
        this.men[lod] = man;
        return man.clone();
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
        if (h.say.visible) {
            face(h.say);
        }
        h.heat.quaternion.copy(camera.quaternion);
        h.fire.material.map.offset.x = Math.floor(h.t * 8) % 4 / 4;
        // The scavenger breathes, blinks, turns the stick now and then, and looks at whoever is near.
        const to = wrapAngle(Math.atan2(eye.x - h.man.position.x, eye.z - h.man.position.z) - h.man.rotation.y);
        const c = h.t % 9;
        const watch = Math.abs(to) < 2 && !(c > 6.4 && c < 7.8);
        const turn = 1 - Math.exp(-5 * dt);
        h.head.rotation.y += ((watch ? Math.max(-1.15, Math.min(1.15, to)) : 0) - h.head.rotation.y) * turn;
        h.head.rotation.x += ((watch ? -0.2 : 0.16) - h.head.rotation.x) * turn;
        const breath = Math.sin(h.t * 1.8);
        h.body.scale.y = 1 + breath * 0.008;
        h.head.position.y = h.head.userData.y + breath * 0.008;
        h.arm.rotation.x = Math.sin(h.t * 0.7) * 0.03 - (c > 6.4 && c < 7.8 ? Math.sin((c - 6.4) / 1.4 * Math.PI) * 0.16 : 0);
        h.eyes.scale.y = h.t % 3.7 < 0.13 ? 0.12 : 1;
        h.picks.position.y = Math.abs(Math.sin(h.t * 2.6)) * 0.1;
        const near = Math.hypot(eye.x - h.man.position.x, eye.z - h.man.position.z) < 5.5;
        if (h.say.visible !== near) {
            h.say.visible = near;
        }
        const ready = !room.door.locked;
        if (h.ready !== ready) {
            h.ready = ready;
            h.say.material.map = h.lines[ready ? 1 : 0];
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
        const c = this.c.setRGB(0.3, 0.31, 0.38);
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
            if ((l.at.z > Hideout.WALL) !== (p.z + this.off.z > Hideout.WALL)) {
                k *= 0.3;
            }
            c.r += l.c.r * k;
            c.g += l.c.g * k;
            c.b += l.c.b * k;
        }
        return c;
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
    sheet([sx, sy, sw, sh], z, arc, t, turn, o = {}) {
        const { at, length } = HideoutKit.arc(arc);
        const [w, half] = [sw / 32, sh / 64 / length];
        const n = this.seg > 1.5 ? 2 : 3;
        const white = new THREE.Color(o.tint || 0xc4c0bc);
        this.weave('hoard', n, 1, (i, j) => {
            const [x, y] = at(t - half + 2 * half * i / n);
            return new THREE.Vector3(x, y, z + (0.5 - j) * w);
        }, (i, j) => [(sx + (turn ? 1 - j : j) * sw) / 256, 1 - (sy + i / n * sh) / 256], white, { both: true, glow: o.glow });
    }

    // A drum round (x, y, z), its axis up unless turned: barrels, logs, wheels.
    drum(mat, x, y, z, r0, r1, h, o) {
        const M = this.matrix(x, y, z, o);
        const tint = new THREE.Color(o.tint === undefined ? 0xffffff : o.tint);
        const n = o.sides || 6;
        const at = (i, r, k) => new THREE.Vector3(Math.sin(i / n * Math.PI * 2) * r, k * h / 2, Math.cos(i / n * Math.PI * 2) * r).applyMatrix4(M);
        for (let i = 0; i < n; i++) {
            const [A, B, C, D] = [at(i, r0, -1), at(i + 1, r0, -1), at(i + 1, r1, 1), at(i, r1, 1)];
            const [u0, u1, v] = [i / 8, (i + 1) / 8, h / 2];
            const uv = mat === 'wood' ? [[0, u0], [0, u1], [v, u1], [v, u0]] : [[u0, 0], [u1, 0], [u1, v], [u0, v]];
            this.tri(mat, [A, B, C], [uv[0], uv[1], uv[2]], tint, o);
            this.tri(mat, [A, C, D], [uv[0], uv[2], uv[3]], tint, o);
            for (const [k, r] of [[1, r1], [-1, r0]]) {
                const mid = at(0, 0, k);
                const e = k > 0 ? [mid, at(i, r, k), at(i + 1, r, k)] : [mid, at(i + 1, r, k), at(i, r, k)];
                this.tri(mat, e, [[0.4, 0.4], [0.5, 0.4], [0.5, 0.5]], tint, o);
            }
        }
    }

    // A picture from the sheet, 32 px a metre times `s`: upright on `y`, or lying on the floor.
    flat([sx, sy, sw, sh], x, y, z, yaw, o) {
        const s = (o.s || 1) / 32;
        const [w, h] = [sw * s, sh * s];
        const M = this.matrix(x, y, z, { ry: yaw, rz: o.roll || 0, rx: o.floor ? -Math.PI / 2 : 0 });
        const low = o.floor ? -h / 2 : 0;
        const n = Math.max(1, Math.round(w / this.seg));
        const N = Math.max(1, Math.round(h / this.seg));
        const both = Object.assign({ both: true }, o);
        const tint = new THREE.Color(o.tint || 0xffffff);
        const at = (i, j) => [new THREE.Vector3((i / n - 0.5) * w, low + j / N * h, 0).applyMatrix4(M), [(sx + i / n * sw) / 256, 1 - (sy + sh - j / N * sh) / 256]];
        this.weave('hoard', n, N, (i, j) => at(i, j)[0], (i, j) => at(i, j)[1], tint, both);
    }

    // A box that wears a picture from the sheet: whole on the sides in `full`, a strip of its edge on the others. `crop`:
    // the part of the picture to use instead, from its left, top, right and bottom.
    block([sx, sy, sw, sh], x, y, z, w, h, d, o) {
        const M = this.matrix(x, y + h / 2, z, o);
        const [cl, ct, cr, cb] = o.crop || [0, 0, 0, 0];
        const [u0, u1, v0, v1] = [(sx + cl) / 256, (sx + sw - cr) / 256, 1 - (sy + sh - cb) / 256, 1 - (sy + ct) / 256];
        const tint = new THREE.Color(o.tint || 0xffffff);
        for (const f of '><+-^') {
            const [a, u, v] = HideoutKit.FACES[f];
            const at = (i, j) => new THREE.Vector3((a[0] + u[0] * i + v[0] * j) * w, (a[1] + u[1] * i + v[1] * j) * h, (a[2] + u[2] * i + v[2] * j) * d).applyMatrix4(M);
            const top = o.full && !o.full.includes(f) ? v0 + 3 / 256 : v1;
            this.weave('hoard', 1, 1, at, (i, j) => [i ? u1 - 0.001 : u0 + 0.001, j ? top - 0.001 : v0 + 0.001], tint, o);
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
            const o = { map: Hideout.texture(name), vertexColors: true };
            if (name === 'hoard' || name === 'chain') {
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
        cart.position.set(0, MineCart.height(z) + 0.1, z);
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
MineCart.LINK = 0.25;         // metres of chain in chain.png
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
