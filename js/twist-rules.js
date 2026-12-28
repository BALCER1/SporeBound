// The room twists themselves (js/twists.js picks one and calls these). Numbers in
// `CONFIG.twists.fx`. A twist is
//   Twists.register(id, { name, bad, desc(),
//       mult: { speed, hp, count }     room-wide enemy scaling
//       build(s)                       room and enemies are in (every client; check `Twists.host()`)
//       spawn(e, s)                    an enemy was made (host), also ones that join mid-fight
//       land(s)                        the card strip stopped for the local player
//       update(dt, s, foes)            every frame after that, on the enemies' clock (every client);
//                                      `foes`: enemies still to kill, 0 once the room is cleared
//       death(e, s)  myKill(s)         an enemy died (host) / the local player killed one
//       hit(e, shot, s)                damage multiplier of a shot on an enemy (host)
//       soak(e, damage, point, shot, s)   share (0..1) of a hit that gets through (host)
//       after(e, shot, point, s)       a shot has just hurt an enemy (host)
//       taken(p, amount, o, s)         what a hit on a player comes to (host)
//       myShot(shot, s)  myHit(s)      the local player attacked / hurt something
//       move(s)                        the local player's speed multiplier
//       gold: true                     a golden card glow and name instead of the green one
//       clear(s)  stop(s)              the room is cleared / unloaded
//       meter(s)                       { icon, text, k, hot, size } under the crosshair, or null
//       net(s)  fromNet(d, s)          host state sent to guests every `netEvery` (1) s
//   })
// `s` is the twist's own state for this room. World objects go into `Twists.group`, made in `build`,
// so the loading screen compiles them. A new one also needs its card, media/twists/cards/<id>.png.
//
// Everything a twist adds to a room is a flat picture from media/twists/fx/ (`TwistKit.board`, or
// `pic` for a single one): one draw call a kind, however many there are, and redrawing the file is all
// it takes to change how it looks.
const TwistKit = {
    color: {
        bounty: new THREE.Color(0xff4a3a), golden: new THREE.Color(0xffd24a), friend: new THREE.Color(0x6dffa0),
        spore: new THREE.Color(0x8dffb0), acid: new THREE.Color(0xa8f03a), shield: new THREE.Color(0x8fdcff), heal: new THREE.Color(0xff8fc0),
        speed: new THREE.Color(0xffd84a)
    },
    // Material colour and own light for an enemy a twist marks.
    looks: {
        bounty: [0xff9a86, 0x6a0a06], golden: [0xffdc6a, 0x8a5c00], friend: [0x9affb4, 0x0a5a28]
    },
    mats: new Map(),
    cfgs: new Map(),
    marks: [],
    gold: null,
    _v: new THREE.Vector3(),
    _o: new THREE.Object3D(),

    // ---- pictures

    FX: ['cross', 'bomb', 'trail', 'marked', 'acid', 'acid-glob', 'aura', 'shield', 'rot', 'vine', 'bounty',
        'pad-bounce', 'pad-boom', 'pad-heal', 'pad-speed', 'potato', 'move', 'frenzy', 'swap', 'glass', 'dash', 'cracks',
        'card-glow-bad', 'card-glow-good', 'card-glow-gold', 'weapons/fx/slash', 'weapons/fx/blood', 'weapons/fx/mark', 'weapons/fx/heal-ring',
        'weapons/fx/spark', 'weapons/fx/bolt', 'weapons/fx/root-spike', 'weapons/fx/earth', 'weapons/fx/vines', 'weapons/fx/curse-ring',
        'weapons/fx/symbol-1', 'weapons/fx/symbol-2', 'weapons/fx/symbol-3', 'weapons/fx/symbol-4', 'weapons/fx/symbol-5',
        'weapons/fx/symbol-ring', 'weapons/fx/blast', 'weapons/fx/flame', 'weapons/fx/tattoo', 'weapons/fx/rot', 'weapons/fx/needle',
        'weapons/fx/bar-back', 'weapons/fx/bar-fill'],
    texs: new Map(),
    picMats: new Map(),
    geos: {},

    // A name with a folder in it is a picture of something else that uses this kit
    // ('weapons/fx/slash': media/weapons/fx/slash.png).
    path(name) {
        return name.includes('/') ? 'media/' + name + '.png' : 'media/twists/fx/' + name + '.png';
    },

    // Fetched when a run starts, so nothing pops in; the files are kept for the session.
    preload() {
        this.imgs = this.imgs || this.FX.map(name => {
            const img = new Image();
            img.src = this.path(name);
            return img;
        });
    },

    tex(name) {
        if (!this.texs.has(name)) {
            // Straight to the graphics card once it is here, not on the first frame that shows it.
            const t = new THREE.TextureLoader().load(this.path(name), x => renderer.initTexture(x));
            if (name.startsWith('weapons/')) {
                // Pixel art: the weapons' effects are a few dozen pixels wide.
                t.magFilter = THREE.NearestFilter;
            } else {
                t.anisotropy = 4;
            }
            this.texs.set(name, t);
        }
        return this.texs.get(name);
    },

    // `how`: 'cut' (solid, hard edge), 'soft' (see-through, flat on the floor) or 'add' (glows).
    mat(name, how) {
        const key = name + how;
        if (!this.picMats.has(key)) {
            const o = { map: this.tex(name), side: THREE.DoubleSide };
            if (how === 'cut') {
                o.alphaTest = 0.5;
            } else {
                Object.assign(o, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
                if (how === 'add') {
                    o.blending = THREE.AdditiveBlending;
                }
            }
            this.picMats.set(key, new THREE.MeshBasicMaterial(o));
        }
        return this.picMats.get(key);
    },

    // One-metre shapes to put a picture on: 'floor' (its top points to -z), 'face' (turned to the camera),
    // 'cross' (two upright planes through each other) and 'plant' (the same, standing on its base).
    geo(kind) {
        if (!this.geos[kind]) {
            const plane = () => new THREE.PlaneGeometry(1, 1);
            let g = plane();
            if (kind === 'floor') {
                g.rotateX(-Math.PI / 2);
            } else if (kind !== 'face') {
                const b = plane().rotateY(Math.PI / 2);
                const both = n => Array.from(g.attributes[n].array).concat(Array.from(b.attributes[n].array));
                const m = new THREE.BufferGeometry();
                m.setAttribute('position', new THREE.Float32BufferAttribute(both('position'), 3));
                m.setAttribute('normal', new THREE.Float32BufferAttribute(both('normal'), 3));
                m.setAttribute('uv', new THREE.Float32BufferAttribute(both('uv'), 2));
                m.setIndex([0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5]);
                g = kind === 'plant' ? m.translate(0, 0.5, 0) : m;
            }
            this.geos[kind] = g;
        }
        return this.geos[kind];
    },

    pic(name, how, kind) {
        const m = new THREE.Mesh(this.geo(kind), this.mat(name, how));
        m.userData.shared = true;
        return m;
    },

    // Up to `max` copies of a picture in one draw call. Each frame: `put` every one, then `flush`.
    // `group`: what to put it in, when it is not a twist's.
    board(name, how, kind, max, group = Twists.group) {
        const mesh = new THREE.InstancedMesh(this.geo(kind), this.mat(name, how), max);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.userData.shared = true;
        mesh.renderOrder = how === 'cut' ? 0 : how === 'soft' ? 1 : 3;
        group.add(mesh);
        return { mesh, kind, max, n: 0 };
    },

    // `tilt`: how far the picture's right end is lifted.
    put(b, x, y, z, w, h, yaw = 0, tilt = 0) {
        if (b.n >= b.max || !(w > 0)) {
            return;
        }
        const o = this._o;
        o.position.set(x, y, z);
        if (b.kind === 'face') {
            o.quaternion.copy(camera.quaternion);
            o.scale.set(w, h, 1);
        } else {
            o.rotation.set(0, yaw, tilt, 'YXZ');
            o.scale.set(w, b.kind === 'floor' ? 1 : h, b.kind === 'floor' ? h : w);
        }
        o.updateMatrix();
        b.mesh.setMatrixAt(b.n++, o.matrix);
    },

    flush(b) {
        b.mesh.count = b.n;
        b.mesh.instanceMatrix.needsUpdate = true;
        b.n = 0;
    },

    // A small name tag.
    tag(text) {
        const key = 'tag:' + text;
        if (!this.picMats.has(key)) {
            const c = document.createElement('canvas');
            c.width = 256;
            c.height = 64;
            const g = c.getContext('2d');
            g.font = '700 italic 40px "Barlow Condensed", sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            const w = g.measureText(text).width + 36;
            g.fillStyle = 'rgba(12,9,14,.78)';
            g.fillRect(128 - w / 2, 6, w, 52);
            g.fillStyle = '#fff6df';
            g.fillText(text, 128, 34);
            this.picMats.set(key, new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
        }
        const t = new THREE.Sprite(this.picMats.get(key));
        t.scale.set(1.3, 0.325, 1);
        t.userData.shared = true;
        t.visible = false;
        Twists.group.add(t);
        return t;
    },

    // Host: an enemy's speed times `k` (1 puts it back).
    pace(e, k) {
        if (k !== (e.twPace || 1)) {
            e.spd *= k / (e.twPace || 1);
            e.twPace = k;
        }
    },

    reset() {
        this.marks.length = 0;
        this.gold = null;
    },

    // Swaps an enemy's materials for tinted copies (made once each, same shaders).
    tint(e, kind) {
        const [color, light] = this.looks[kind];
        e.root.traverse(o => {
            if (!o.isMesh || !o.material || o.material.isMaterial !== true) {
                return;
            }
            const key = o.material.uuid + kind;
            let m = this.mats.get(key);
            if (!m) {
                m = o.material.clone();
                if (m.color) {
                    m.color.multiply(new THREE.Color(color));
                }
                if (m.emissive) {
                    m.emissive.add(new THREE.Color(light));
                }
                this.mats.set(key, m);
            }
            o.material = m;
            if (o.userData.base) {
                o.userData.base = m;
            }
        });
    },

    glowTex() {
        this.glowMap = this.glowMap || Turrets.glowTexture();
        return this.glowMap;
    },

    // A soft light behind marked enemies, and the picture of that name over their heads if there is one.
    // Called in a twist's `build`.
    makeGlow(kind) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({
            map: this.glowTex(), color: this.color[kind], transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending
        }));
        s.userData.shared = true;
        s.visible = false;
        Twists.group.add(s);
        let icon = null;
        if (this.FX.includes(kind)) {
            icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(kind), transparent: true, depthWrite: false }));
            icon.userData.shared = true;
            icon.visible = false;
            Twists.group.add(icon);
        }
        this.marks.push({ kind: Twists.MARK[kind], color: this.color[kind], sprite: s, icon, e: null });
    },

    // Every frame while a twist is on, every client.
    update(dt) {
        for (const m of this.marks) {
            if (!m.e || m.e.dead) {
                m.e = Enemies.list.find(e => !e.dead && e.mark === m.kind && !this.marks.some(o => o.e === e)) || null;
            }
            const e = m.e;
            m.sprite.visible = !!e;
            if (m.icon) {
                m.icon.visible = !!e;
            }
            if (!e) {
                continue;
            }
            const h = e.height;
            m.sprite.position.set(e.pos.x, e.visY + h * 0.55, e.pos.z);
            m.sprite.scale.setScalar(h * (2.3 + 0.2 * Math.sin(Enemies.time * 5)));
            if (m.icon) {
                m.icon.position.set(e.pos.x, e.visY + h * 1.3 + 0.1 * Math.sin(Enemies.time * 3), e.pos.z);
                m.icon.scale.setScalar(h * 0.45);
            }
            if (Math.random() < dt * 14) {
                Enemies.fx.emit(e.pos.x + (Math.random() - 0.5) * h * 0.7, e.visY + Math.random() * h, e.pos.z + (Math.random() - 0.5) * h * 0.7,
                    0, 0.6 + Math.random() * 0.6, 0, m.color, 0.8, -0.2, 1);
            }
            if (m.kind === Twists.MARK.golden) {
                this.gold = e;
            }
        }
        // The golden runner went down: coins for everyone to see and hear.
        if (this.gold && this.gold.dead) {
            const p = this.gold.pos;
            if (!this.gold.vanished) {
                Enemies.fx.burst(this._v.set(p.x, p.y + 0.6, p.z), 70, this.color.golden, 6, 1.3, { up: 3, grav: 9 });
                Sfx.clip('twist-coin', null, { gain: 0.8 });
            }
            this.gold = null;
        }
    },

    // An open nav cell that passes `test`, from the twist's seeded stream (or another one).
    cell(test, rnd = Twists.rnd, tries = 300) {
        const nav = Enemies.nav;
        for (let t = 0; t < tries; t++) {
            const i = Math.floor(rnd() * nav.n);
            if (!nav.blocked[i] && !nav.over[i] && test(i)) {
                return i;
            }
        }
        return -1;
    },

    // Health and armour together.
    weaken(e, k) {
        e.scaleHealth(k);
        for (const pl of e.plates || []) {
            pl.max = Math.max(1, Math.round(pl.max * k));
            pl.hp = pl.max;
        }
    },

    flat(a, b) {
        return Math.hypot(a.x - b.x, a.z - b.z);
    },

    // An explosion on the floor, every client.
    blast(p, R, color, gain = 1, sound = 'twist-boom') {
        GroundFX.init();
        GroundFX.sync();
        const pt = new THREE.Vector3(p.x, p.y, p.z);
        const fl = GroundFX.sample(p.x, p.y + 0.6, p.z, 2.2);
        if (fl.hit) {
            pt.copy(fl.point);
            GroundFX.spawnFlash(pt, R * 0.9, color);
            GroundFX.spawnRing(pt, R, color, 0.5);
        }
        Enemies.fx.burst(this._v.copy(pt).setY(pt.y + 0.3), 34, new THREE.Color(color), 5, 0.8, { up: 2, grav: 6 });
        Enemies.shake(0.5, pt);
        Sfx.clip(sound, pt, { gain: 0.8 * gain, rate: 0.9 + Math.random() * 0.2, gap: 0.05 });
    },

    enemyOf(o) {
        while (o) {
            if (o.userData.enemy) {
                return o.userData.enemy;
            }
            o = o.parent;
        }
        return null;
    },

    // Giant bullets: the nearest enemy whose body passes within `reach` of the shot, before any wall.
    fatHit(origin, dir, range, hit) {
        const on = hit && this.enemyOf(hit.object);
        if (on && !on.dead) {
            return hit;
        }
        const far = hit ? hit.distance + 0.6 : range;
        const reach = (Twists.fx('giant').shots[Arsenal.current.id] || [0, 0.9])[1];
        const cands = [];
        for (const e of Enemies.list) {
            if (e.dead || e.friend) {
                continue;
            }
            const lo = e.pos.y + e.height * 0.2;
            const hi = e.pos.y + e.height * 0.8;
            const t = (e.pos.x - origin.x) * dir.x + ((lo + hi) / 2 - origin.y) * dir.y + (e.pos.z - origin.z) * dir.z;
            if (t < 0.5 || t > far) {
                continue;
            }
            const y = origin.y + dir.y * t;
            const aim = new THREE.Vector3(e.pos.x, Math.max(lo, Math.min(hi, y)), e.pos.z);
            const miss = Math.hypot(origin.x + dir.x * t - aim.x, y - aim.y, origin.z + dir.z * t - aim.z);
            if (miss < e.radius + reach) {
                cands.push({ e, aim, t });
            }
        }
        cands.sort((a, b) => a.t - b.t);
        for (const c of cands.slice(0, 3)) {
            Arsenal.ray.set(origin, this._v.copy(c.aim).sub(origin).normalize());
            Arsenal.ray.far = range;
            const h = Arsenal.ray.intersectObject(Game.room.group, true)[0];
            if (h && this.enemyOf(h.object) === c.e) {
                return h;
            }
        }
        return hit;
    },

    // A gun's projectile, as much larger as its calibre deserves (`giant.shots`).
    giantCfg(cfg, weapon) {
        let c = this.cfgs.get(cfg);
        if (!c) {
            const k = (Twists.fx('giant').shots[weapon] || [6])[0];
            const r = cfg.radius || 0.015;
            const imp = cfg.impact || {};
            c = Object.assign({}, cfg, {
                radius: r * k, trailWidth: (cfg.trailWidth || r * 2) * k * 0.8, length: (cfg.length || 0.2) * (1 + k * 0.14), speed: cfg.speed * (k > 15 ? 0.6 : 0.75),
                impact: Object.assign({}, imp, { size: (imp.size || 0.012) * (1 + k * 0.35), sparks: Math.min(20, 6 + k * 0.6), ring: (imp.ring || 0.1) * (1 + k * 0.35) })
            });
            this.cfgs.set(cfg, c);
        }
        return c;
    }
};

// ---------------------------------------------------------------------- minds

// Runs for its life, from cover to cover, and never fights.
class TwistRunnerMind extends HiveMind {
    constructor(def) {
        super(def);
        this.engaged = false;
        this.frenzy = 0;
        this.alert = 0;
        this.scared = false;
    }

    hear(e, n) {
        this.scared = this.scared || n.kind === 'shot';
    }
    onHurt() {
        this.scared = true;
    }
    died() {}

    update(dt, now) {
        const F = CONFIG.twists.fx.golden;
        const ps = Players.active();
        for (const e of this.members) {
            if (e.dead) {
                continue;
            }
            if (e.action) {
                e.stop();
                if (!e.action.air && e.action.t > (e.action.dur || 0.3)) {
                    e.action = null;
                }
                continue;
            }
            const gap = (x, z) => ps.reduce((m, p) => Math.min(m, Math.hypot(p.pos.x - x, p.pos.z - z)), 99);
            this.scared = this.scared || gap(e.pos.x, e.pos.z) < 20;
            if (!this.scared || !ps.length) {
                e.stop();
                continue;
            }
            Enemies.enterLayer(e);
            e.goalT = (e.goalT || 0) - dt;
            // On to the next spot before it gets there, so it never brakes.
            const there = Math.hypot(e.goal.x - e.pos.x, e.goal.z - e.pos.z) < 4;
            if (!e.goalSet || there || e.goalT <= 0 || gap(e.goal.x, e.goal.z) < 9) {
                const nav = Enemies.nav;
                let best = -1;
                let bs = -Infinity;
                for (let k = 0; k < 14; k++) {
                    const c = TwistKit.cell(() => true, Rng.ai, 20);
                    if (c < 0) {
                        continue;
                    }
                    const x = nav.cx(c);
                    const z = nav.cz(c);
                    // Far from everyone, and not through the player chasing it.
                    const mid = gap((x + e.pos.x) / 2, (z + e.pos.z) / 2);
                    const s = Math.min(24, gap(x, z)) + Math.min(10, mid) * 1.5 - 0.25 * Math.hypot(x - e.pos.x, z - e.pos.z);
                    if (s > bs) {
                        bs = s;
                        best = c;
                    }
                }
                if (best >= 0) {
                    e.goal.set(nav.cx(best), nav.h[best], nav.cz(best));
                    e.goalSet = true;
                    e.goalT = 4;
                    e.path = null;
                }
            }
            e.intent = 'retreat';
            e.thought = 'mine! all mine!';
            e.navTo(e.goal.x, e.goal.z, F.speed, now);
        }
        Enemies.enterLayer(null);
    }
}

// Follows the nearest player and rakes whatever they are fighting.
class TwistFriendMind extends HiveMind {
    constructor(def) {
        super(def);
        this.engaged = false;
        this.frenzy = 0;
        this.alert = 0;
    }

    hear() {}
    onHurt() {}
    died() {}

    update(dt, now) {
        const F = CONFIG.twists.fx.friends;
        const ps = Players.active();
        const foes = Enemies.list.filter(o => Twists.foe(o) && !o.immune);
        const war = foes.some(o => o.engaged);
        for (const e of this.members) {
            if (e.dead) {
                continue;
            }
            Enemies.enterLayer(e);
            const a = e.action;
            if (a) {
                e.stop();
                if (a.name === 'claw') {
                    const o = Enemies.get(a.prey);
                    if (o) {
                        e.face(o.pos.x, o.pos.z);
                    }
                    if (!a.hit && a.t >= a.wind) {
                        a.hit = true;
                        if (o && TwistKit.flat(e.pos, o.pos) < 1.9 + o.radius) {
                            Twists.strike(o, F.damage, null, e.rec.eye.clone(), e.rec);
                        }
                    }
                }
                if (!a.air && a.t >= (a.dur || 0.4)) {
                    e.action = null;
                }
                continue;
            }
            let prey = null;
            let bd = war ? Infinity : 7;
            for (const o of foes) {
                const d = e.pos.distanceTo(o.pos);
                if (d < bd) {
                    bd = d;
                    prey = o;
                }
            }
            if (prey) {
                const d = TwistKit.flat(e.pos, prey.pos);
                e.intent = 'chase';
                e.thought = 'fighting for you';
                if (d < 1.1 + prey.radius && Math.abs(prey.pos.y - e.pos.y) < 1.5) {
                    e.stop();
                    e.face(prey.pos.x, prey.pos.z);
                    if (e.onGround && e.cool('claw')) {
                        e.cd.claw = F.every;
                        e.action = { name: 'claw', t: 0, dur: 0.55, wind: 0.24, side: Rng.ai() < 0.5 ? 1 : 0, hit: false, lock: true, prey: prey.id };
                    }
                } else {
                    e.navTo(prey.pos.x, prey.pos.z, F.speed, now);
                }
                continue;
            }
            let P = null;
            for (const p of ps) {
                if (!P || e.pos.distanceTo(p.pos) < e.pos.distanceTo(P.pos)) {
                    P = p;
                }
            }
            e.intent = 'idle';
            e.thought = 'following';
            if (P && TwistKit.flat(e.pos, P.pos) > F.follow) {
                e.navTo(P.pos.x, P.pos.z, F.speed, now);
            } else {
                e.stop();
            }
        }
        Enemies.enterLayer(null);
    }
}

{
    const M = Twists.MARK;
    const fx = id => CONFIG.twists.fx[id];
    const host = () => Twists.host();
    const me = () => Players.local;
    const add = (id, def) => Twists.register(id, def);
    const K = TwistKit;

    // Host: every hazard of `kind` goes off once, `at` s after it appeared. Whoever stands within `R` gets
    // `hurt(T, k, z)`, and enemies `foe(e, k, z)`; `k` is 1 in the middle, `edge` at the rim.
    const goOff = (kind, at, R, edge, hurt, foe) => {
        for (const z of Hazards.list) {
            if (z.kind !== kind || z.hit || z.t < at) {
                continue;
            }
            z.hit = true;
            const share = p => {
                const d = K.flat(p, z.pos);
                return d < R && Math.abs(p.y - z.pos.y) < 2.4 ? 1 - (1 - edge) * d / R : 0;
            };
            for (const T of Enemies.targets) {
                const k = share(T.pos);
                if (k > 0) {
                    hurt(T, k, z);
                }
            }
            for (const e of foe ? Enemies.list.slice() : []) {
                const k = share(e.pos);
                if (k > 0) {
                    foe(e, k, z);
                }
            }
        }
    };
    // A blow away from the middle of `z`.
    const shove = (T, damage, z, push) => {
        const dir = new THREE.Vector3(T.pos.x - z.pos.x, 0, T.pos.z - z.pos.z);
        Players.hurt(T, damage, { from: z.pos, dir: dir.lengthSq() > 1e-6 ? dir.normalize() : null, push, shake: 0.4 });
    };
    // Players a rule may pick on.
    const prey = () => Enemies.targets.filter(p => !p.turret && !p.friend);

    // -------------------------------------------------------------- bad: the room and the enemies

    add('splitters', {
        name: 'Splitters', bad: true,
        desc: () => 'Every kill bursts into two small, fast Caplings',
        death(e) {
            const F = fx('splitters');
            if (e.mark === M.split || Enemies.list.length >= F.cap) {
                return;
            }
            const n = e.type === 'hoardmane' ? F.big : F.n;
            const from = Rng.ai() * Math.PI * 2;
            for (let i = 0; i < n; i++) {
                const a = from + i * Math.PI * 2 / n;
                const c = Enemies.spawnLive('capling', e.pos.x + Math.sin(a) * 0.3, e.pos.y + 0.1, e.pos.z + Math.cos(a) * 0.3, m => {
                    Twists.dress(m, F.size, M.split);
                    TwistKit.weaken(m, F.hp);
                    m.spd *= F.speed;
                });
                if (c) {
                    c.launch(new THREE.Vector3(Math.sin(a) * 3.5, 5.5, Math.cos(a) * 3.5), 0.15);
                    c.mind.engage(c, Enemies.time, 'split off');
                }
            }
        }
    });

    add('rot', {
        name: 'Spreading rot', bad: true, netEvery: 0.25,
        desc: () => 'Giant mushrooms send vines creeping after you',
        build(s) {
            const F = fx('rot');
            const nav = Enemies.nav;
            const spawn = Game.room.spawn;
            s.caps = [];
            s.vines = [];
            for (let n = 0; n < F.n; n++) {
                const c = K.cell(i => nav.h[i] < 0.5 && Math.hypot(nav.cx(i) - spawn.x, nav.cz(i) - spawn.z) > 9 &&
                    s.caps.every(q => Math.hypot(q.x - nav.cx(i), q.z - nav.cz(i)) > F.gap));
                if (c < 0) {
                    break;
                }
                const cap = { x: nav.cx(c), y: nav.h[c], z: nav.cz(c), yaw: Twists.rnd() * 3 };
                s.caps.push(cap);
                for (let i = 0; i < F.vines; i++) {
                    s.vines.push({ cap, i: s.vines.length, pts: [], a: 0, wait: 0.4 + i * 2 + n * 0.7, back: false, hold: 0 });
                }
            }
            s.tall = K.board('rot', 'cut', 'plant', F.n);
            s.rope = K.board('vine', 'cut', 'floor', F.n * F.vines * F.max);
            s.up = 0;
        },
        // Host: a vine grows at its player, holds at full length, pulls back and starts again.
        creep(v, dt) {
            const F = fx('rot');
            if (v.back) {
                v.cut = (v.cut || 0) + dt * F.max / 1.2;
                for (; v.cut >= 1 && v.pts.length; v.cut--) {
                    v.pts.pop();
                }
                if (!v.pts.length) {
                    v.back = false;
                    v.wait = 1.5;
                }
                return;
            }
            v.wait -= dt;
            const ps = prey();
            if (v.wait > 0 || !ps.length) {
                return;
            }
            if (v.pts.length >= F.max) {
                v.hold += dt;
                v.back = v.hold > F.hold;
                return;
            }
            // Nearest to its mushroom, the second vine of each at someone else if there is anyone.
            ps.sort((a, b) => K.flat(a.pos, v.cap) - K.flat(b.pos, v.cap));
            const T = ps[v.i % F.vines % ps.length];
            if (!v.pts.length) {
                v.x = v.cap.x;
                v.z = v.cap.z;
                v.hold = 0;
                v.a = Math.atan2(T.pos.x - v.x, T.pos.z - v.z) + (Rng.ai() - 0.5) * 2;
                v.pts.push({ x: v.x, y: v.cap.y, z: v.z, t: 0 });
            }
            v.a += clampN(wrapAngle(Math.atan2(T.pos.x - v.x, T.pos.z - v.z) - v.a), -F.turn * dt, F.turn * dt);
            const a = v.a + Math.sin(v.pts.length * 0.9 + v.i * 2) * 0.5;
            const b = Game.room.bounds;
            v.x = clampN(v.x + Math.sin(a) * F.speed * dt, -b.W + 0.5, b.W - 0.5);
            v.z = clampN(v.z + Math.cos(a) * F.speed * dt, -b.L + 0.5, b.L - 0.5);
            const q = v.pts[v.pts.length - 1];
            if (Math.hypot(v.x - q.x, v.z - q.z) > F.step) {
                v.pts.push({ x: v.x, y: Enemies.floorAt(v.x, q.y + 1, v.z), z: v.z, t: 0 });
            }
        },
        update(dt, s, foes) {
            const F = fx('rot');
            s.up = clamp01(s.up + (foes ? dt * 1.4 : -dt * 1.2));
            const grown = 1 - Math.pow(1 - s.up, 3);
            for (const c of s.caps) {
                const w = F.size * grown * (1 + 0.02 * Math.sin(Enemies.time * 1.7 + c.x));
                K.put(s.tall, c.x, c.y - 0.05, c.z, w, F.size * grown * 2 - w, c.yaw);
            }
            K.flush(s.tall);
            for (const v of s.vines) {
                v.back = v.back || !foes;
                if (host() && (foes || v.pts.length)) {
                    this.creep(v, dt);
                } else if (!foes) {
                    v.pts.length = Math.max(0, v.pts.length - 1);
                }
                const n = v.pts.length;
                for (let i = 0; i < n; i++) {
                    const q = v.pts[i];
                    q.t += dt;
                    if (!i) {
                        continue;
                    }
                    const p = v.pts[i - 1];
                    const dx = q.x - p.x;
                    const dz = q.z - p.z;
                    const len = Math.hypot(dx, dz);
                    // Thin where it is new and at the tip.
                    const w = F.width * Math.min(1, 0.2 + q.t * 2.5) * Math.min(1, (n - i + 0.6) / 5);
                    K.put(s.rope, (p.x + q.x) / 2, (p.y + q.y) / 2 + 0.05 + (i % 2) * 0.012, (p.z + q.z) / 2, Math.hypot(len, q.y - p.y) * 1.22, w,
                        Math.atan2(-dz, dx), Math.atan2(q.y - p.y, len));
                }
            }
            K.flush(s.rope);
            s.tick = (s.tick || 0) - dt;
            if (!host() || !foes || s.tick > 0) {
                return;
            }
            s.tick = 0.4;
            for (const T of Enemies.targets) {
                const on = q => Math.hypot(q.x - T.pos.x, q.z - T.pos.z) < F.reach && Math.abs(q.y - T.pos.y) < 0.9;
                if (s.vines.some(v => v.pts.some(on))) {
                    Players.hurt(T, F.dps * 0.4, { shake: 0.06 });
                    Players.slow(T, F.slow[0], F.slow[1]);
                }
            }
        },
        // Each vine: is it pulling back, how long it is, and its last few points.
        net: s => s.vines.map(v => [v.back ? 1 : 0, v.pts.length].concat(...v.pts.slice(-4).map(q => [q.x, q.y, q.z].map(n => Math.round(n * 100))))),
        fromNet(d, s) {
            if (!Array.isArray(d)) {
                return;
            }
            s.vines.forEach((v, i) => {
                const row = d[i];
                if (!Array.isArray(row)) {
                    return;
                }
                const n = Math.max(0, Math.min(fx('rot').max, row[1] | 0));
                const tail = [];
                for (let j = 2; j + 2 < row.length; j += 3) {
                    tail.push({ x: row[j] / 100, y: row[j + 1] / 100, z: row[j + 2] / 100, t: 0 });
                }
                v.back = !!row[0];
                v.pts.length = Math.min(v.pts.length, n);
                // Joined late: the part we never saw goes straight to where it is now.
                const gap = n - v.pts.length - tail.length;
                if (gap > 0 && tail.length) {
                    const a = v.pts[v.pts.length - 1] || v.cap;
                    for (let j = 0; j < gap; j++) {
                        const k = (j + 1) / (gap + 1);
                        v.pts.push({ x: a.x + (tail[0].x - a.x) * k, y: a.y + (tail[0].y - a.y) * k, z: a.z + (tail[0].z - a.z) * k, t: 0 });
                    }
                }
                v.pts.push(...tail.slice(tail.length - (n - v.pts.length)));
            });
        }
    });

    add('bounty', {
        name: 'Bounty', bad: true,
        desc: () => 'A huge champion hunts you. Until it dies, the others barely take damage',
        build(s) {
            TwistKit.makeGlow('bounty');
            if (!host()) {
                return;
            }
            const F = fx('bounty');
            const list = Enemies.list.filter(e => Twists.foe(e));
            for (const type of ['shellcap', 'capling', 'thumpcap', 'hoardmane']) {
                const some = list.filter(e => e.type === type);
                if (some.length) {
                    s.e = some[Math.floor(Twists.rnd() * some.length)];
                    break;
                }
            }
            if (!s.e) {
                return;
            }
            Twists.dress(s.e, s.e.type === 'capling' ? F.small : s.e.type === 'shellcap' ? F.size : 1.15, M.bounty);
            TwistKit.weaken(s.e, F.hp);
            s.e.spd *= F.hunt;
            for (const e of list) {
                e.spd *= F.speed;
                e.atk *= F.rate;
            }
            s.pack = list;
        },
        update(dt, s, foes) {
            s.t = (s.t || 0) - dt;
            if (!host() || !foes || !s.e || s.e.dead || s.t > 0) {
                return;
            }
            // It always knows where the nearest player is.
            s.t = 2;
            let T = null;
            for (const p of Enemies.targets) {
                if (!p.turret && (!T || s.e.pos.distanceTo(p.pos) < s.e.pos.distanceTo(T.pos))) {
                    T = p;
                }
            }
            if (T) {
                s.e.mind.hear(s.e, { pos: T.pos, src: T.pos, loud: 1, kind: 'shot', by: T }, Enemies.time);
            }
        },
        hit(e, shot, s) {
            return s.e && !s.e.dead && e !== s.e ? fx('bounty').guard : 1;
        },
        death(e, s) {
            if (e !== s.e) {
                return;
            }
            const F = fx('bounty');
            for (const o of s.pack) {
                o.spd /= F.speed;
                o.atk /= F.rate;
            }
        },
        // Its blows, and whatever it throws.
        taken: (p, amount, o, s) => (s.e && o.by !== undefined && (o.by === s.e.id || o.by === s.e) ? amount * fx('bounty').damage : amount)
    });

    add('shield', {
        name: 'Energy shield', bad: true, netEvery: 0.25,
        desc: () => 'Every enemy has a shield that comes back if you leave it alone',
        build(s) {
            s.b = K.board('shield', 'add', 'face', 48);
        },
        // `e.sh`: how full it is, 0 to 1. `e.shT`: seconds since it was last hit.
        soak(e, damage, point, shot, s) {
            const F = fx('shield');
            const full = e.maxHp * F.share;
            const had = (e.sh === undefined ? 1 : e.sh) * full;
            e.shT = 0;
            if (had <= 0 || !(damage > 0)) {
                return 1;
            }
            const eaten = Math.min(had, damage);
            e.sh = (had - eaten) / full;
            e.shHit = 1;
            Enemies.dealt(e, eaten, point, 'shell', shot);
            return 1 - eaten / damage;
        },
        update(dt, s) {
            const F = fx('shield');
            for (const e of Enemies.list) {
                if (e.dead || !Twists.foe(e)) {
                    continue;
                }
                if (e.sh === undefined) {
                    e.sh = 1;
                    e.shT = 99;
                }
                if (host()) {
                    e.shT += dt;
                    if (e.shT > F.wait) {
                        e.sh = Math.min(1, e.sh + dt / F.fill);
                    }
                }
                const at = K._v.set(e.pos.x, e.visY + e.height * 0.52, e.pos.z);
                // Broken, or back again.
                const up = e.sh > 0.001;
                if (e.shUp !== undefined && up !== e.shUp) {
                    Enemies.fx.burst(at, up ? 8 : 26, K.color.shield, up ? 1.5 : 5, 0.7, { up: 1, grav: 4 });
                    if (!up) {
                        Sfx.clip('twist-shield', at, { gain: 0.8, rate: 0.95 + Math.random() * 0.1, gap: 0.05 });
                    }
                    e.shHit = 1;
                }
                e.shUp = up;
                e.shHit = Math.max(0, (e.shHit || 0) - dt * 6);
                if (up) {
                    const w = Math.max(e.height, e.radius * 2.8) * 1.3 * (0.8 + 0.2 * e.sh) * (1 + 0.12 * e.shHit);
                    K.put(s.b, at.x, at.y, at.z, w, w);
                }
            }
            K.flush(s.b);
        },
        net: () => [].concat(...Enemies.list.filter(e => !e.dead && e.sh < 1).map(e => [e.id, Math.ceil(e.sh * 100)])),
        fromNet(d) {
            const left = new Map();
            for (let i = 0; Array.isArray(d) && i + 1 < d.length; i += 2) {
                left.set(d[i], d[i + 1] / 100);
            }
            for (const e of Enemies.list) {
                const sh = left.has(e.id) ? left.get(e.id) : 1;
                if (sh < e.sh) {
                    e.shHit = 1;
                }
                e.sh = sh;
            }
        }
    });

    add('acid', {
        name: 'Acid death', bad: true,
        desc: () => 'Dying enemies burst into acid and spit globs of it',
        death(e) {
            Hazards.spawn('tw-acid', e.pos);
        },
        // Host: the burst throws globs outward, evenly round it, to land past the pool's edge.
        spit(z) {
            const G = fx('acid').glob;
            const turn = Rng.ai() * Math.PI * 2;
            const from = z.pos.clone().setY(z.pos.y + 0.7);
            for (let i = 0; i < G.n; i++) {
                const a = turn + (i + (Rng.ai() - 0.5) * 0.5) * Math.PI * 2 / G.n;
                const out = G.out[0] + Rng.ai() * (G.out[1] - G.out[0]);
                EnemyShots.fire('tw-acid-glob', from, new THREE.Vector3(Math.sin(a) * out, G.up[0] + Rng.ai() * (G.up[1] - G.up[0]), Math.cos(a) * out));
            }
        },
        update(dt, s) {
            if (!host()) {
                return;
            }
            const F = fx('acid');
            goOff('tw-acid', F.fuse, F.radius, F.edge, (T, k, z) => shove(T, F.damage * k, z, 6));
            for (const z of Hazards.list) {
                if (z.kind === 'tw-acid' && z.hit && !z.spat) {
                    z.spat = true;
                    this.spit(z);
                }
            }
            s.tick = (s.tick || 0) - dt;
            if (s.tick > 0) {
                return;
            }
            s.tick = 0.5;
            for (const T of Enemies.targets) {
                if (Hazards.list.some(z => z.kind === 'tw-acid' && z.t > F.fuse + 0.3 && z.t < z.dur - 0.4 && K.flat(z.pos, T.pos) < F.radius * 0.85 && Math.abs(z.pos.y - T.pos.y) < 0.8)) {
                    Players.hurt(T, F.dps * 0.5, { shake: 0.04 });
                }
            }
        }
    });
    {
        const F = CONFIG.twists.fx.acid;
        Hazards.register('tw-acid', {
            radius: F.radius, dur: F.fuse + F.pool, height: 2.4,
            look: {
                type: 'mesh',
                mesh: () => K.pic('acid', 'soft', 'floor'),
                draw(obj, z) {
                    // Swells and shakes, bursts, lies there, dries up.
                    const k = Math.min(1, z.t / F.fuse);
                    const size = k < 1 ? 0.3 + 0.45 * k + 0.05 * Math.sin(z.t * 46) * k : Math.min(1, 0.75 + (z.t - F.fuse) * 3) * Math.min(1, (z.dur - z.t) / 0.5);
                    obj.scale.setScalar(Math.max(0.01, F.radius * 2.4 * size));
                    if (Math.random() < 0.25) {
                        const a = Math.random() * 6.3;
                        const r = Math.random() * F.radius * size;
                        Enemies.fx.emit(z.pos.x + Math.sin(a) * r, z.pos.y + 0.1, z.pos.z + Math.cos(a) * r, 0, 1 + Math.random() * 1.5, 0, K.color.acid, 0.7, 1, 1.2);
                    }
                    if (k >= 1 && !z.boom) {
                        z.boom = true;
                        K.blast(z.pos, F.radius, 0x9dff2a, 1, 'twist-acid');
                    }
                }
            }
        });
        const G = F.glob;
        EnemyShots.register('tw-acid-glob', {
            radius: 0.3, life: 4,
            mesh() {
                const m = K.pic('acid-glob', 'cut', 'face');
                m.scale.setScalar(G.size);
                return m;
            },
            trail(p) {
                p.mesh.quaternion.copy(camera.quaternion);
                if (Math.random() < 0.35) {
                    Enemies.fx.emit(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, K.color.acid, 0.5, 1, 4);
                }
            },
            burst(p, point) {
                Enemies.fx.burst(point, 12, K.color.acid, 3, 0.6, { up: 1.5, grav: 8 });
                Sfx.clip('twist-splat', point, { gain: 0.45, rate: 1.2 + Math.random() * 0.2, gap: 0.05 });
            },
            // A direct hit, or landing right beside someone.
            hit(p, point, who) {
                for (const T of Enemies.targets) {
                    if (T === who || (K.flat(T.pos, point) < G.splash && Math.abs(T.pos.y - point.y) < 1.2)) {
                        Players.hurt(T, G.damage, { from: point, shake: 0.2 });
                    }
                }
            }
        });
    }

    add('rain', {
        name: 'Spore rain', bad: true,
        desc: () => 'Spore bombs fall from the ceiling. Watch the floor',
        update(dt, s, foes) {
            if (!host()) {
                return;
            }
            const F = fx('rain');
            const B = CONFIG.twists.hazards.bomb;
            goOff('tw-bomb', B.fall, B.radius, F.edge, (T, k, z) => shove(T, F.damage * k, z, 5),
                (e, k, z) => Twists.strike(e, F.enemies * k, null, z.pos.clone().setY(z.pos.y + 1)));
            s.t = (s.t === undefined ? 1 : s.t) - dt;
            const ps = prey();
            if (s.t > 0 || !foes || !ps.length) {
                return;
            }
            s.t = F.every / Math.sqrt(ps.length) * (0.7 + Rng.ai() * 0.6);
            const T = ps[Math.floor(Rng.ai() * ps.length)];
            const b = Game.room.bounds;
            // Some where a player will be, the rest scattered round them.
            const near = Rng.ai() < 0.45;
            const a = Rng.ai() * Math.PI * 2;
            const r = near ? Rng.ai() : 2 + Rng.ai() * F.spread;
            const lead = near ? F.lead : 0;
            Hazards.spawn('tw-bomb', new THREE.Vector3(
                clampN(T.pos.x + T.vel.x * lead + Math.sin(a) * r, -b.W + 1, b.W - 1), T.pos.y + 0.6,
                clampN(T.pos.z + T.vel.z * lead + Math.cos(a) * r, -b.L + 1, b.L - 1)));
        }
    });
    {
        const B = CONFIG.twists.hazards.bomb;
        Hazards.register('tw-bomb', {
            radius: B.radius, dur: B.fall + 0.5, height: 2.4,
            look: {
                type: 'mesh',
                // A red X on the floor, and the bomb: its picture on two crossed planes.
                mesh() {
                    const g = new THREE.Group();
                    g.add(K.pic('cross', 'soft', 'floor'), K.pic('bomb', 'cut', 'cross'));
                    return g;
                },
                draw(obj, z) {
                    const [mark, bomb] = obj.children;
                    const k = Math.min(1, z.t / B.fall);
                    // The X beats faster as the bomb comes down.
                    mark.scale.setScalar(B.radius * 2 * Math.min(1, z.t * 6) * (1 + 0.1 * Math.sin(z.t * z.t * 16)));
                    // Slow at first, then it drops.
                    bomb.scale.setScalar(1.5);
                    bomb.position.y = 0.6 + (Math.min(B.height, Game.room && Game.room.bounds ? Game.room.bounds.H - 0.8 : B.height)) * (1 - k * k);
                    bomb.rotation.y = z.t * 5;
                    if (k >= 1 && !z.boom) {
                        z.boom = true;
                        obj.visible = false;
                        K.blast(z.pos, B.radius, 0xffa040);
                    }
                }
            }
        });
    }

    add('ring', {
        name: 'Shrinking ring', bad: true,
        desc: () => 'Toxic fog closes in. Stay inside the ring',
        radius(s) {
            const b = Game.room.bounds;
            const from = Math.hypot(b.W, b.L);
            const k = Math.min(1, (s.t || 0) / fx('ring').time);
            return from + (fx('ring').end - from) * k;
        },
        build(s) {
            const c = document.createElement('canvas');
            c.width = 8;
            c.height = 128;
            const g = c.getContext('2d');
            const grad = g.createLinearGradient(0, 0, 0, 128);
            grad.addColorStop(0, 'rgba(255,255,255,0)');
            grad.addColorStop(0.45, 'rgba(255,255,255,.35)');
            grad.addColorStop(0.93, 'rgba(255,255,255,.8)');
            grad.addColorStop(1, 'rgba(255,255,255,1)');
            g.fillStyle = grad;
            g.fillRect(0, 0, 8, 128);
            s.wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({
                map: new THREE.CanvasTexture(c), color: 0xc23cff, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, fog: false
            }));
            s.wall.frustumCulled = false;
            s.wall.renderOrder = 4;
            Twists.group.add(s.wall);
            this.draw(s);
        },
        draw(s) {
            const R = this.radius(s);
            s.R = R;
            s.wall.scale.set(R, Game.room.bounds.H, R);
        },
        update(dt, s, foes) {
            if (!foes) {
                s.wall.visible = false;
                s.out = false;
                return;
            }
            s.t = (s.t || 0) + dt;
            this.draw(s);
            const out = p => Math.hypot(p.pos.x, p.pos.z) > s.R;
            s.out = out(me());
            s.tick = (s.tick || 0) - dt;
            if (host() && s.tick <= 0) {
                s.tick = 0.5;
                for (const p of Enemies.targets) {
                    if (!p.turret && out(p)) {
                        Players.hurt(p, fx('ring').dps * 0.5, { shake: 0.08 });
                    }
                }
            }
        },
        net: s => s.t || 0,
        fromNet(d, s) {
            s.t = Math.max(0, +d || 0);
        },
        meter: s => (s.out ? { text: 'Get back inside the ring', k: 1, hot: true } : null)
    });

    // -------------------------------------------------------------- bad: curses

    // Glass until it breaks: hits crack it instead of costing health.
    add('glass', {
        name: 'Glass', bad: true, netEvery: 0.25,
        desc() {
            const F = fx('glass');
            return `You deal x${F.deal} damage, but ${F.hits} hits shatter you. Then you deal x${F.broken}`;
        },
        build(s) {
            s.n = {};           // player id -> hits taken (host; guests get it)
            s.at = {};
            s.mine = 0;
        },
        hit(e, shot, s) {
            const F = fx('glass');
            const by = shot.by || me();
            return by.turret ? 1 : (s.n[by.id] || 0) >= F.hits ? F.broken : F.deal;
        },
        taken(p, amount, o, s) {
            const F = fx('glass');
            const n = s.n[p.id] || 0;
            if (n >= F.hits || !(amount > 0)) {
                return amount;
            }
            // Burns and quick double hits count once.
            if (!(Enemies.time - s.at[p.id] < F.gap)) {
                s.at[p.id] = Enemies.time;
                s.n[p.id] = n + 1;
                s.netT = 0;
            }
            return 0;
        },
        update(dt, s) {
            const F = fx('glass');
            const n = s.n[me().id] || 0;
            const img = Twists.el.cracks;
            if (n > s.mine) {
                s.mine = n;
                const broke = n >= F.hits;
                img.hidden = false;
                img.className = '';
                img.style.opacity = broke ? 1 : (0.35 + 0.5 * n / F.hits).toFixed(2);
                Sfx.clip(broke ? 'twist-shatter' : 'twist-crack', null, { gain: broke ? 0.9 : 0.8 });
                Enemies.shake(broke ? 0.9 : 0.4, Player.pos);
                if (broke) {
                    void img.offsetWidth;
                    img.className = 'gone';
                    s.goneT = 0.8;
                }
            }
            if (s.goneT > 0) {
                s.goneT -= dt;
                img.hidden = s.goneT <= 0;
            }
        },
        clear() {
            Twists.el.cracks.hidden = true;
        },
        net: s => s.n,
        fromNet(d, s) {
            s.n = typeof d === 'object' ? d : s.n;
        },
        meter(s) {
            const F = fx('glass');
            const left = F.hits - s.mine;
            if (Twists.over) {
                return null;
            }
            return left > 0 ? { icon: 'glass', text: left + (left === 1 ? ' hit left' : ' hits left'), k: left / F.hits, hot: left === 1 }
                : { icon: 'glass', text: 'Shattered: half damage', size: 0.6 };
        }
    });

    add('moving', {
        name: 'Keep moving', bad: true,
        desc: () => 'Standing still burns your health',
        update(dt, s, foes) {
            const F = fx('moving');
            const L = me();
            s.on = foes > 0;
            // Holding E on a downed teammate is allowed to take its time.
            if (!foes || L.down || Life.reviveT > 0) {
                s.still = 0;
                return;
            }
            const idle = Math.hypot(Player.vel.x, Player.vel.z) < F.speed;
            s.still = idle ? (s.still || 0) + dt : Math.max(0, (s.still || 0) - dt * 4);
            s.tick = (s.tick || 0) - dt;
            if (s.still > F.grace) {
                s.still = Math.min(s.still, F.grace + 0.2);
                if (s.tick <= 0) {
                    s.tick = 0.5;
                    Players.hurt(L, F.dps * 0.5, { shake: 0.15 });
                }
            }
        },
        meter(s) {
            const k = (s.still || 0) / fx('moving').grace;
            return s.on ? { icon: 'move', text: k > 0.15 ? 'MOVE!' : 'Keep moving', k: 1 - k, hot: k > 0.15, size: 1 + 0.9 * Math.min(1, k) } : null;
        }
    });

    add('roulette', {
        name: 'Weapon roulette', bad: true,
        desc: () => `Your weapon changes after a full magazine ${fx('roulette').hits} melee hits or ${fx('roulette').casts} spells`,
        swap() {
            const F = fx('roulette');
            const list = Weapons.order.filter(id => !F.skip.includes(id) && id !== Arsenal.current.id);
            Arsenal.select(list[Math.floor(Twists.rnd() * list.length)]);
            const w = Arsenal.current;
            w.ammo = w.reloadFrom = w.stats.mag;
            Magic.fill();
            Sfx.clip('twist-swap', null, { gain: 0.6 });
        },
        land() {
            this.swap();
        },
        // How many shots or hits this weapon has left.
        left(s) {
            const w = Arsenal.current;
            return this.full(w) - (w.melee ? s.hits || 0 : w.magic ? s.casts || 0 : s.used || 0);
        },
        full: w => (w.melee ? fx('roulette').hits : w.magic ? w.def.roulette || fx('roulette').casts : w.stats.mag),
        // A spell counts when it is cast (what it hits comes later, with no `dirs`).
        myShot(shot, s) {
            if (Arsenal.current.magic && shot.weapon === Arsenal.current.id && shot.dirs.length) {
                s.casts = (s.casts || 0) + 1;
            }
        },
        // One swing counts once, however many it hits.
        myHit(s) {
            if (Arsenal.current.melee && !(Enemies.time - s.hitAt < 0.2)) {
                s.hitAt = Enemies.time;
                s.hits = (s.hits || 0) + 1;
            }
        },
        update(dt, s, foes) {
            s.on = foes > 0;
            const w = Arsenal.current;
            if (s.w !== w) {
                s.w = w;
                s.ammo = w.ammo;
                s.used = s.hits = s.casts = 0;
                s.wait = 0.35;
            }
            // Shots, not what is in the magazine: reloading early does not put it off.
            s.used += Math.max(0, s.ammo - w.ammo);
            s.ammo = w.ammo;
            if (!foes || me().down || Game.state !== 'playing' || this.left(s) > 0 || (w.def.busy && w.def.busy(w))) {
                return;
            }
            // Long enough to see the last one land.
            s.wait -= dt;
            if (s.wait <= 0) {
                this.swap();
            }
        },
        meter(s) {
            if (!s.on || s.w !== Arsenal.current) {
                return null;
            }
            const n = Math.max(0, this.left(s));
            const w = Arsenal.current;
            return { icon: 'swap', text: n + (w.melee ? ' hit' : w.magic ? ' spell' : ' shot') + (n === 1 ? '' : 's') + ' left', k: n / this.full(w), hot: n <= 1 };
        }
    });

    add('potato', {
        name: 'Hot potato', bad: true,
        desc: () => 'A bomb is stuck to you. A kill resets it. More enemies, less time',
        // The more there is to shoot, the shorter the fuse.
        light(s) {
            const F = fx('potato');
            s.t = s.max = Math.max(F.least, F.time - F.per * Twists.foes());
        },
        land(s) {
            this.light(s);
        },
        myKill(s) {
            this.light(s);
        },
        update(dt, s, foes) {
            const F = fx('potato');
            s.on = foes > 0;
            if (!foes || me().down || s.t === undefined) {
                this.light(s);
                return;
            }
            const was = s.t;
            s.t = was - dt;
            // Ticks once a second, then faster and faster.
            const beat = s.t > 4 ? 1 : s.t > 2 ? 0.5 : 0.2;
            if (Math.floor(was / beat) !== Math.floor(s.t / beat)) {
                Sfx.clip('twist-tick', null, { gain: s.t > 4 ? 0.25 : 0.5, rate: s.t > 4 ? 1 : 1.4, gap: 0.05 });
            }
            if (s.t <= 0) {
                TwistKit.blast(Player.pos, 3, 0xff7030, 1.2);
                Players.hurt(me(), F.damage, { shake: 0.8 });
                this.light(s);
            }
        },
        meter: s => (s.on ? { icon: 'potato', text: Math.max(0, s.t).toFixed(1), k: s.t / s.max, hot: s.t < 4, size: 1 + 0.8 * clamp01(1 - s.t / s.max) } : null)
    });

    add('close', {
        name: 'Close quarters', bad: true,
        desc: () => 'Your shots only hurt enemies near you',
        hit(e, shot) {
            const F = fx('close');
            const by = shot.by || me();
            const k = clamp01((by.pos.distanceTo(e.pos) - e.radius - F.full) / (F.none - F.full));
            return 1 - (1 - F.least) * k;
        }
    });

    add('marked', {
        name: 'Marked', bad: true,
        desc: () => 'You leave burning footprints. Enemies on them run much faster',
        build(s) {
            s.max = 260;
            s.prints = K.board('trail', 'add', 'floor', s.max);
            s.eyes = K.board('marked', 'cut', 'face', 48);
            s.pts = [];
            s.last = new Map();
        },
        update(dt, s, foes) {
            const F = fx('marked');
            s.on = foes > 0;
            for (const p of Players.list) {
                if (!p.inRoom || p.down || !foes) {
                    continue;
                }
                const at = s.last.get(p);
                if (!at || K.flat(at, p.pos) > F.step) {
                    const yaw = at ? Math.atan2(p.pos.x - at.x, p.pos.z - at.z) : 0;
                    const q = { x: p.pos.x, y: Enemies.floorAt(p.pos.x, p.pos.y, p.pos.z), z: p.pos.z, t: 0, yaw, side: at ? -at.side : 1 };
                    s.last.set(p, q);
                    s.pts.push(q);
                    if (s.pts.length > s.max) {
                        s.pts.shift();
                    }
                }
            }
            for (let i = s.pts.length - 1; i >= 0; i--) {
                const q = s.pts[i];
                q.t += dt;
                if (q.t >= F.life) {
                    s.pts.splice(i, 1);
                    continue;
                }
                // Left foot, right foot, flickering, burning out at the end.
                const k = Math.min(1, q.t * 6) * Math.min(1, (F.life - q.t) / 2.5) * (1 + 0.06 * Math.sin(q.t * 11 + i));
                K.put(s.prints, q.x + Math.cos(q.yaw) * 0.22 * q.side, q.y + 0.04, q.z - Math.sin(q.yaw) * 0.22 * q.side, 0.62 * k, 0.95 * k, q.yaw + Math.PI);
            }
            K.flush(s.prints);
            // Every client works out who is on the trail (an eye over their head); only the host's speed counts.
            s.hunt = 0;
            for (const e of Enemies.list) {
                if (e.dead) {
                    continue;
                }
                e.fast = (e.fast || 0) - dt;
                for (const q of s.pts) {
                    if (Math.abs(q.x - e.pos.x) < F.reach && Math.abs(q.z - e.pos.z) < F.reach && Math.abs(q.y - e.pos.y) < 1) {
                        e.fast = F.dur;
                        break;
                    }
                }
                if (e.fast > 0) {
                    s.hunt++;
                    K.put(s.eyes, e.pos.x, e.visY + e.height * 1.25 + 0.15, e.pos.z, 0.75, 0.75);
                }
                if (host()) {
                    K.pace(e, e.fast > 0 ? F.speed : 1);
                }
            }
            K.flush(s.eyes);
        },
        meter: s => (s.on ? { icon: 'marked', text: s.hunt ? s.hunt + ' on your trail' : 'You are marked', hot: s.hunt > 0, size: s.hunt ? 1.25 : 1 } : null)
    });

    // -------------------------------------------------------------- good: the room and the enemies

    add('gravity', {
        name: 'Low gravity', bad: false,
        desc: () => 'Everyone floats: jump high, and shoot enemies into the air',
        light: e => !e.fixed && e.type !== 'hoardmane' && !e.def.noKill,
        // Enemies bounce along instead of walking.
        update(dt, s, foes) {
            const F = fx('gravity');
            if (!host() || !foes) {
                return;
            }
            for (const e of Enemies.list) {
                if (e.dead || e.action || !e.onGround || !this.light(e) || Math.hypot(e.vel.x, e.vel.z) < 1) {
                    continue;
                }
                e.hopT = (e.hopT === undefined ? Rng.ai() * F.every[1] : e.hopT) - dt;
                if (e.hopT <= 0) {
                    e.hopT = F.every[0] + Rng.ai() * (F.every[1] - F.every[0]);
                    e.vel.y = F.hop;
                    e.onGround = false;
                }
            }
        },
        // Not in the middle of an attack: those keep their feet, so they stay readable.
        after(e) {
            const a = e.action;
            if (!e.dead && e.onGround && this.light(e) && (!a || !a.lock || ['stagger', 'howl', 'screech'].includes(a.name))) {
                e.vel.y = fx('gravity').pop;
                e.onGround = false;
            }
        }
    });

    add('golden', {
        name: 'Golden runner', bad: false, gold: true,
        desc: () => 'Catch the golden Capling before the room is cleared',
        build(s) {
            TwistKit.makeGlow('golden');
            if (!host()) {
                return;
            }
            const nav = Enemies.nav;
            const spawn = Game.room.spawn;
            const c = TwistKit.cell(i => nav.cz(i) < spawn.z - 20 && nav.h[i] < 0.5);
            if (c < 0) {
                return;
            }
            const F = fx('golden');
            s.e = Enemies.spawnLive('capling', nav.cx(c), nav.h[c], nav.cz(c), e => {
                e.mind.remove(e);
                Enemies.minds.runner = Enemies.minds.runner || new TwistRunnerMind(e.def);
                Enemies.minds.runner.add(e);
                Twists.dress(e, 1.1, M.golden);
                e.scaleHealth(F.hp);
                e.spd = 1;
                e.accel = F.accel;
                e.turnRate = 14;
            });
        },
        death(e, s) {
            if (e === s.e) {
                const F = fx('golden');
                Spores.add(F.spores + F.perLayer * (RunMap.current ? RunMap.current.layer : 0), 'kill');
            }
        },
        clear(s) {
            if (host() && s.e && !s.e.dead) {
                s.e.vanished = true;
                Twists.vanish(s.e);
            }
        }
    });

    add('tiny', {
        name: 'Tiny enemies', bad: false,
        desc: () => 'Everything is half the size and much weaker',
        spawn(e) {
            const F = fx('tiny');
            Twists.dress(e, F.size, 0);
            TwistKit.weaken(e, F.hp);
        }
    });

    add('friends', {
        name: 'Friendly fungus', bad: false,
        desc: () => `${fx('friends').n} Caplings fight on your side`,
        build(s) {
            const F = fx('friends');
            for (let i = 0; i < F.n; i++) {
                TwistKit.makeGlow('friend');
            }
            if (!host()) {
                return;
            }
            const nav = Enemies.nav;
            const p = Game.room.spawn;
            for (let i = 0; i < F.n; i++) {
                const c = nav.nearest(p.x + (i - (F.n - 1) / 2) * 1.8, p.z - 3.5, j => !nav.blocked[j] && !nav.over[j], 10);
                if (c < 0) {
                    continue;
                }
                Enemies.spawnLive('capling', nav.cx(c), nav.h[c], nav.cz(c), e => {
                    e.mind.remove(e);
                    Enemies.minds.friends = Enemies.minds.friends || new TwistFriendMind(e.def);
                    Enemies.minds.friends.add(e);
                    Twists.dress(e, 1.05, M.friend);
                    e.hp = e.maxHp = F.hp;
                    e.spd = 1;
                    e.accel = 18;
                    e.yaw = e.faceYaw = Math.PI;
                    e.rec = Players.make('friend' + e.id, { name: 'Capling', pos: e.pos, vel: e.vel });
                    e.rec.friend = e;
                });
            }
        }
    });

    add('pads', {
        name: 'Mushroom pads', bad: false,
        desc: () => 'Step on mushrooms: they bounce you, explode, heal or speed you up',
        KINDS: ['bounce', 'boom', 'heal', 'speed'],
        build(s) {
            const F = fx('pads');
            const nav = Enemies.nav;
            const spawn = Game.room.spawn;
            const H = Game.room.bounds.H;
            s.pads = [];
            for (let n = 0; n < F.n; n++) {
                const c = K.cell(i => nav.h[i] < H - 5 && Math.abs(nav.cz(i) - spawn.z) > 3 &&
                    s.pads.every(p => Math.hypot(p.x - nav.cx(i), p.z - nav.cz(i)) > F.gap));
                if (c < 0) {
                    break;
                }
                // `t`: since it was touched, `gone`: seconds until it grows back, `fuse`: until it explodes.
                s.pads.push({ kind: this.KINDS[n % 4], x: nav.cx(c), y: nav.h[c], z: nav.cz(c), yaw: Twists.rnd() * 3, t: 9, gone: 0, fuse: 0, up: 1 });
            }
            s.boards = {};
            s.tags = {};
            for (const k of this.KINDS) {
                s.boards[k] = K.board('pad-' + k, 'cut', 'plant', F.n);
                s.tags[k] = K.tag(F[k].name);
            }
        },
        // Every client sees who steps on what; health and speed are each player's own.
        step(m, p, s) {
            const F = fx('pads')[m.kind];
            const mine = p === me();
            const at = K._v.set(m.x, m.y + 0.9, m.z);
            if (m.kind === 'heal' && p.hpF >= 1) {
                return;
            }
            m.t = 0;
            if (m.kind === 'bounce') {
                Sfx.clip('twist-bounce', at, { gain: 0.8, rate: 0.95 + Math.random() * 0.1 });
                Enemies.fx.burst(at, 16, K.color.spore, 2.5, 0.8, { up: 1.5, grav: 1 });
                if (mine) {
                    Player.vel.y = F.up;
                    Player.vel.x *= F.push;
                    Player.vel.z *= F.push;
                    Player.onGround = false;
                }
                return;
            }
            if (m.kind === 'boom') {
                m.fuse = F.fuse;
                m.by = p;
                Sfx.clip('twist-tick', at, { gain: 0.8, rate: 1.5 });
                return;
            }
            m.gone = F.back;
            Sfx.clip('twist-pop', at, { gain: 0.8, rate: m.kind === 'speed' ? 1.25 : 1 });
            Enemies.fx.burst(at, 30, K.color[m.kind], 3.5, 0.9, { up: 2, grav: 2 });
            if (mine && m.kind === 'heal') {
                Players.heal(p, F.heal);
            } else if (mine) {
                s.fast = F.time;
            }
        },
        explode(m) {
            const F = fx('pads').boom;
            m.gone = F.back;
            K.blast(m, F.radius, 0xff6a2a, 1.2);
            if (!host()) {
                return;
            }
            const from = new THREE.Vector3(m.x, m.y + 0.6, m.z);
            for (const e of Enemies.list.slice()) {
                const d = K.flat(e.pos, m) - e.radius;
                if (e.dead || e.friend || d > F.radius || Math.abs(e.pos.y - m.y) > 3) {
                    continue;
                }
                const k = 1 - 0.5 * clamp01(d / F.radius);
                Twists.strike(e, F.damage * k, m.by, from.clone());
                if (!e.dead && !e.fixed) {
                    const out = new THREE.Vector3(e.pos.x - m.x, 0, e.pos.z - m.z).normalize().multiplyScalar(5 * k);
                    e.launch(out.setY(F.up * k), 0.5);
                }
            }
        },
        update(dt, s) {
            const F = fx('pads');
            const L = me();
            s.fast = Math.max(0, (s.fast || 0) - dt);
            const near = {};
            for (const m of s.pads) {
                m.t += dt;
                m.gone = Math.max(0, m.gone - dt);
                m.up = m.gone > 0 ? 0 : Math.min(1, m.up + dt * 2.5);
                if (m.fuse > 0) {
                    m.fuse -= dt;
                    if (m.fuse <= 0) {
                        m.fuse = 0;
                        this.explode(m);
                    }
                }
                if (m.gone > 0) {
                    continue;
                }
                for (const p of Players.list) {
                    const up = p.pos.y - m.y;
                    if (p.inRoom && !p.down && m.t > 0.3 && !m.fuse && m.up >= 1 && Math.hypot(p.pos.x - m.x, p.pos.z - m.z) < 1.05 && up > -0.3 && up < 1.3 && p.vel.y < 1) {
                        this.step(m, p, s);
                        break;
                    }
                }
                // Squash, then wobble back; about to explode, it swells and shakes.
                const q = Math.exp(-m.t * 5) * Math.cos(m.t * 26) * 0.5;
                const swell = m.fuse > 0 ? 1 + 0.5 * (1 - m.fuse / F.boom.fuse) + 0.06 * Math.sin(m.t * 70) : 1;
                const w = F.size * m.up * swell;
                K.put(s.boards[m.kind], m.x, m.y - 0.04, m.z, w * (1 + q * 0.4), w * (1 - q), m.yaw);
                const d = Math.hypot(L.pos.x - m.x, L.pos.z - m.z);
                if (d < F.tag && (!near[m.kind] || d < near[m.kind].d)) {
                    near[m.kind] = { d, m };
                }
            }
            for (const k of this.KINDS) {
                K.flush(s.boards[k]);
                const n = near[k];
                s.tags[k].visible = !!n;
                if (n) {
                    s.tags[k].position.set(n.m.x, n.m.y + F.size + 0.3, n.m.z);
                }
            }
        },
        move: s => (s.fast > 0 ? fx('pads').speed.k : 1),
        net: s => s.pads.map(m => Math.ceil(m.gone)),
        fromNet(d, s) {
            s.pads.forEach((m, i) => {
                if (d[i] > 1 && !m.gone) {
                    m.gone = +d[i] || 0;
                }
            });
        },
        meter: s => (s.fast > 0 ? { icon: 'pad-speed', text: 'Speed', k: s.fast / fx('pads').speed.time } : null)
    });

    // -------------------------------------------------------------- good: powers

    add('frenzy', {
        name: 'Frenzy', bad: false,
        desc: () => 'Every kill makes you faster. Do not stop',
        myKill(s) {
            const F = fx('frenzy');
            s.stacks = Math.min(F.max, (s.stacks || 0) + 1);
            s.t = F.hold;
        },
        update(dt, s) {
            const F = fx('frenzy');
            if (!s.stacks) {
                return;
            }
            s.t -= dt;
            if (s.t <= 0) {
                s.stacks--;
                s.t = F.drop;
            }
        },
        move: s => 1 + (s.stacks || 0) * fx('frenzy').speed,
        meter(s) {
            const F = fx('frenzy');
            return s.stacks ? { icon: 'frenzy', text: 'Frenzy x' + s.stacks, k: s.t / F.hold, size: 0.75 + 0.85 * s.stacks / F.max, hot: s.stacks === F.max } : null;
        }
    });

    add('endless', {
        name: 'Endless ammo', bad: false,
        desc: () => 'No reloading and no ammo use',
        land() {
            for (const id in Arsenal.weapons) {
                const w = Arsenal.weapons[id];
                w.ammo = w.reloadFrom = w.stats.mag;
            }
        }
    });

    add('vampire', {
        name: 'Vampire', bad: false,
        desc: () => `${Math.round(fx('vampire').share * 100)}% of the damage you deal heals you`
    });

    add('aura', {
        name: 'Spore aura', bad: false,
        desc: () => 'The ground around you slows enemies and eats at them',
        build(s) {
            s.b = K.board('aura', 'soft', 'floor', CONFIG.maxPlayers);
            s.a = 0;
        },
        update(dt, s) {
            const F = fx('aura');
            s.a = (s.a + dt * 0.35) % (Math.PI * 2);
            const ps = Players.list.filter(p => p.inRoom && !p.down);
            for (const p of ps) {
                p.auraY = Enemies.floorAt(p.pos.x, p.pos.y, p.pos.z);
                const w = F.radius * 2.2 * (1 + 0.02 * Math.sin(Enemies.time * 3));
                K.put(s.b, p.pos.x, p.auraY + 0.05, p.pos.z, w, w, s.a);
            }
            K.flush(s.b);
            if (!host()) {
                return;
            }
            for (const e of Enemies.list.slice()) {
                if (e.dead || e.friend) {
                    continue;
                }
                const p = ps.find(p => K.flat(e.pos, p.pos) < F.radius + e.radius && Math.abs(e.pos.y - p.auraY) < 2.2);
                K.pace(e, p ? F.slow : 1);
                if (p && !(e.twHit > Enemies.time)) {
                    e.twHit = Enemies.time + F.every;
                    Twists.strike(e, F.damage, p, p.pos.clone().setY(p.auraY + 0.2));
                }
            }
        }
    });

    add('dash', {
        name: 'Dash', bad: false,
        desc: () => `Press ${Keys.key('dash')} to dash through enemies. You keep your speed`,
        // The local player pressed the key: along the movement keys, or straight ahead.
        go(s) {
            const F = fx('dash');
            const L = me();
            if (s.cd > 0 || L.down || BossCam.active) {
                return;
            }
            const stick = Mobile.on ? Mobile.axis() : null;
            let f = (Keys.held('forward') ? 1 : 0) - (Keys.held('back') ? 1 : 0);
            let r = (Keys.held('right') ? 1 : 0) - (Keys.held('left') ? 1 : 0);
            if (stick) {
                f = stick.fwd;
                r = stick.str;
            }
            if (!f && !r) {
                f = 1;
            }
            const sin = Math.sin(Player.yaw);
            const cos = Math.cos(Player.yaw);
            s.dir = new THREE.Vector3(r * cos - f * sin, 0, -r * sin - f * cos).normalize();
            s.t = F.time;
            s.glide = 0;
            s.cd = F.cooldown;
            L.dash = true;
            Sfx.clip('twist-dash', null, { gain: 0.6, rate: 0.95 + Math.random() * 0.1 });
        },
        update(dt, s) {
            const F = fx('dash');
            const L = me();
            s.cd = Math.max(0, (s.cd || 0) - dt);
            if (s.t > 0) {
                s.t -= dt;
                if (s.t > 0 && !L.down) {
                    Player.vel.x = s.dir.x * F.speed;
                    Player.vel.z = s.dir.z * F.speed;
                    Player.vel.y = Math.max(0, Player.vel.y);
                    Player.stun = 0;
                } else {
                    s.t = 0;
                    L.dash = false;
                    // The momentum stays, and wears off once back on the ground (`Twists.grip`).
                    Player.vel.x = s.dir.x * F.speed * F.keep;
                    Player.vel.z = s.dir.z * F.speed * F.keep;
                    s.glide = L.down ? 0 : 1;
                }
            } else if (s.glide > 0) {
                s.glide = Math.max(0, s.glide - dt / F.glide * (Player.onGround ? 1 : 0.2));
            }
            for (const p of Players.list) {
                if (!p.dash || !p.inRoom || p.down) {
                    continue;
                }
                Enemies.fx.burst(TwistKit._v.copy(p.pos).setY(p.pos.y + 0.7), 3, TwistKit.color.spore, 1, 0.5, {});
                if (!host()) {
                    continue;
                }
                for (const e of Enemies.list.slice()) {
                    if (e.dead || e.friend || e.twHit > Enemies.time || Math.abs(e.pos.y - p.pos.y) > 1.8 ||
                        TwistKit.flat(e.pos, p.pos) > e.radius + F.reach) {
                        continue;
                    }
                    e.twHit = Enemies.time + 0.4;
                    Twists.strike(e, F.damage, p);
                }
            }
        },
        meter: s => ({ icon: 'dash', text: s.cd > 0 ? 'Dash' : Keys.key('dash') + ': dash', k: 1 - (s.cd || 0) / fx('dash').cooldown, size: s.cd > 0 ? 0.7 : 0.9 })
    });

    add('giant', {
        name: 'Giant bullets', bad: false,
        desc: () => 'Huge guns, huge bullets. Melee reaches further and hits everything around',
        hit: (e, shot) => (shot.weapon === 'turret' || shot.weapon === 'twist' ? 1 : fx('giant').damage),
        // Host: a melee hit also hurts whatever stands round the first enemy it lands on.
        after(e, shot, point) {
            const F = fx('giant');
            const def = Weapons.get(shot.weapon);
            if (shot.wide || !def || !def.melee) {
                return;
            }
            shot.wide = true;
            for (const o of Enemies.list.slice()) {
                if (o !== e && !o.dead && !o.friend && K.flat(o.pos, e.pos) < F.blast + o.radius && Math.abs(o.pos.y - e.pos.y) < 3) {
                    Twists.strike(o, shot.damage * F.damage * F.share, shot.by, e.pos.clone().setY(e.pos.y + 1));
                }
            }
        },
        myShot(shot) {
            const def = Weapons.get(shot.weapon);
            const on = def && def.melee && (shot.hits || []).find(h => h && K.enemyOf(h.object));
            if (on) {
                K.blast(on.point, fx('giant').blast, 0xffc070, 0.6);
            }
        }
    });
}
