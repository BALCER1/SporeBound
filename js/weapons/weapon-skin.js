// The painted look of the weapons. Every weapon has its own picture in media/weapons/skin/, drawn like the twist
// cards. A picture holds two kinds of things:
//   bands  strips of material, one above the other. Each repeats left to right, so any shape can use a piece
//          of one, and a whole weapon is one material (one draw call).
//   cuts   small cut-out pictures (threads, feathers, tags) shown on flat cards.
// Redraw a file at any size, as long as everything keeps its place on it.
// The building tools are in WeaponBuilder (weapon-kit.js): `skin`, `paint`, `loft`, `toadcap`, `shelf`, `bit`, `bake`.
const WeaponSkin = {
    path: 'media/weapons/skin/',

    // By weapon. `file`: the picture, `rows`: its height for the numbers here (it is 512 wide), `bands`:
    // [first row, rows] (the rows just outside belong to the same band, a margin for mipmaps), `cuts`:
    // [x, y, width, height]. The carbine's cut-outs are in a file of their own (`bits`, `cutSize`).
    sheets: {
        // `cap` runs from the middle (top) to the rim, `shelf` and `gill` from the root (top) to the rim. The
        // others also join top to bottom.
        rifle: {
            file: 'surfaces', rows: 1024, bits: 'bits', cutSize: [512, 256],
            bands: {
                bark: [4, 120], stem: [132, 120], cap: [260, 120], shelf: [388, 120], morel: [516, 120], leather: [644, 120],
                gill: [772, 56], twine: [836, 56], brass: [900, 56], cloth: [964, 56]
            },
            cuts: {
                threads: [0, 0, 256, 96],
                label: [0, 160, 128, 96], patch: [128, 160, 128, 96], tag: [256, 128, 96, 128], mark: [352, 128, 96, 96]
            }
        },
        // `frill` runs from the root to the rim.
        shotgun: {
            file: 'shotgun', rows: 1024,
            bands: {
                steel: [4, 120], puff: [132, 120], walnut: [260, 120], hide: [388, 88], brass: [484, 56], frill: [548, 56], checker: [612, 56]
            },
            cuts: {
                skull: [0, 672, 96, 128], plate: [96, 672, 256, 96], crest: [352, 672, 128, 96], inlay: [0, 800, 128, 64]
            }
        },
        // `cap` runs from the middle to the rim, `gill` from the root to the rim.
        sniper: {
            file: 'sniper', rows: 1024,
            bands: {
                cap: [4, 120], stem: [132, 120], plum: [260, 120], silk: [388, 88], pewter: [484, 56], gill: [548, 56],
                rune: [612, 56]
            },
            cuts: {
                lace: [0, 672, 256, 96], ribbon: [0, 800, 96, 128]
            }
        },
        // `blade` runs from the back to the cutting edge, `gill` from the root to the rim.
        pistols: {
            file: 'pistols', rows: 1024,
            bands: {
                chant: [4, 120], copper: [132, 88], scale: [228, 120], blade: [356, 88], cream: [452, 56],
                enamel: [516, 56], gill: [580, 56]
            },
            cuts: {
                vine: [128, 640, 256, 64], tassel: [384, 640, 64, 128], eagle: [0, 768, 96, 96]
            }
        },
        // `flint` runs from the ridge to the cutting edge, `cap` from the middle to the rim, `gill` from the root to it.
        spear: {
            file: 'spear', rows: 1024,
            bands: {
                drift: [4, 120], flint: [132, 120], hide: [260, 88], cap: [356, 120], root: [484, 56], gill: [548, 56]
            },
            cuts: {
                feathers: [0, 608, 128, 160], beads: [128, 608, 64, 160], rootlets: [192, 608, 256, 96]
            }
        },
        // `shell` runs from the hinge to the rim.
        hammer: {
            file: 'hammer', rows: 1024,
            bands: { shell: [4, 120], horn: [132, 120], sinew: [260, 88], flesh: [356, 120], limb: [484, 88] },
            cuts: {
                wing: [0, 576, 256, 128], bristles: [256, 576, 128, 64], barb: [384, 576, 64, 96], bug: [0, 704, 96, 96]
            }
        },
        // Also its turrets (js/turrets.js).
        wrench: {
            file: 'wrench', rows: 1024,
            bands: {
                rust: [4, 120], steel: [132, 88], tape: [228, 88], thread: [324, 56], plate: [388, 120], wires: [516, 56]
            },
            cuts: {
                dial: [0, 576, 96, 96], gun: [96, 576, 128, 96], plaster: [224, 576, 96, 96], drip: [320, 576, 96, 96],
                loose: [0, 672, 256, 96], warn: [256, 672, 96, 96]
            }
        },
        // `leaf` runs from the back to the cutting edge, `bone` from the root to the tip, `eye` from the pupil out.
        sword: {
            file: 'sword', rows: 512,
            bands: { leaf: [4, 120], joint: [132, 88], braid: [228, 88], bone: [324, 56], eye: [388, 56] },
            cuts: {}
        },
        wand: {
            file: 'wand', rows: 512,
            bands: { walnut: [4, 120], carved: [132, 120], copper: [260, 56], bone: [324, 56] },
            cuts: { charm: [64, 384, 64, 96] }
        },
        staff: {
            file: 'staff', rows: 1024,
            bands: { root: [4, 120], moss: [132, 88], crystal: [228, 120], thorn: [356, 56], grass: [420, 56] },
            cuts: {
                beard: [0, 480, 256, 96], web: [256, 480, 128, 128]
            }
        },
        // Worn on the wrists.
        symbols: {
            file: 'symbols', rows: 512,
            bands: { linen: [4, 120], bead: [132, 56], cord: [196, 56] },
            cuts: { charm1: [0, 256, 64, 160], charm2: [64, 256, 64, 160], ends: [128, 256, 128, 96] }
        },
        // Also its puppet (js/enemies/ragdoll.js).
        doll: {
            file: 'doll', rows: 1024,
            bands: { clay: [4, 120], mud: [132, 88], bone: [228, 56], sack: [292, 88], dark: [388, 56], ooze: [452, 56] },
            cuts: {
                stitch: [0, 512, 128, 64], straw: [128, 512, 128, 96], patch: [256, 512, 128, 96], tag: [384, 512, 64, 96]
            }
        }
    },

    maps: {},

    // Kept for the session: weapons come and go, and freeing a material does not free its picture.
    map(name) {
        let t = this.maps[name];
        if (!t) {
            t = this.maps[name] = new THREE.TextureLoader().load(this.path + name + '.png');
            t.wrapS = THREE.RepeatWrapping;
            t.anisotropy = 4;
        }
        return t;
    },

    // True once every picture is here (or failed): the loading screen waits for them for a moment.
    ready() {
        return Object.values(this.maps).every(t => t.image && t.image.complete);
    },

    // Hands the pictures to the graphics card now, not when a weapon is first drawn. Cheap once it is done.
    upload() {
        for (const t of Object.values(this.maps)) {
            if (t.image && t.image.complete && t.image.naturalWidth) {
                renderer.initTexture(t);
            }
        }
    },

    // Row `t` (0 top, 1 bottom) of a band as a texture coordinate.
    v(sheet, band, t) {
        const b = sheet.bands[band];
        return 1 - (b[0] + b[1] * t) / sheet.rows;
    }
};
for (const s of Object.values(WeaponSkin.sheets)) {
    WeaponSkin.map(s.file);
    if (s.bits) {
        WeaponSkin.map(s.bits);
    }
}
