// The Hoard King: chapter 1's final boss, in the Midden (event `hoardKing`, js/rooms/midden.js; built by the Boss room). A Hoardmane scaled
// up `scale` (2.1x) with a bigger backpack, asleep on a trash heap in the middle of a sealed hall.
// Numbers: `CONFIG.hoardKing`. Loads after hoardmane.js and thumpcap.js.
//
// - Its own look: tinted flesh and shell, gold eyes, a golden crown and heavy brows that knit when
//   it is angry (`regalia`, `browFx`). Its pile is no weak point (same damage as its body, no crit).
// - Asleep until a player comes within `wakeRange`, sets foot on the pile, or hurts it or one of its
//   pile's supports. Waking is the `intro` action (`intro.dur`): it rises, beats its chest and roars,
//   while every player in the room gets the intro camera (`BossCam`, skippable); the title card comes
//   with the roar. It cannot be hurt for `wakeTime` s.
// - Phase 1, the Throne: on top of the pile: its item deck, a Junk Barrage (alternating fists), a
//   Wreck (a car hauled overhead, lobbed; it explodes and leaves a fire, `hk-fire`), a Shockwave (a
//   wall of force rolling out from the pile, jump it), a Trash Avalanche, a Throne Slam on anyone up
//   on the pile, the backhand. HP stops at `floors[0]`. Breaking the four supports (`hk-support`), or
//   reaching the floor, caves in the top of the pile (`HKPile.collapse` stage 1) and it crashes down.
// - Phase 2, the Rot Bloom: the four mounds grow healing pods (`hk-mound`, breakable from now on),
//   rooted to it; it heals `regen` x max HP a second x (pods alive / 4) and stops at `floors[1]`.
//   Each pod spills Caplings; the last one starts phase 3.
// - Phase 3, the Falling: it reels, then the ceiling chains come down (`HKPile.chains`) and trash
//   rains off them and onto players (`rain`, landing spots marked) while it keeps up its seated
//   attacks. It stops at `floors[2]`; reaching it brings the whole pile down (stage 2), rips its
//   backpack off and starts phase 4.
// - Phase 4, the Ruin: on foot and faster, it tears the nearest standing pillar off and fights with
//   it two-handed (`club`): Slam (tracks you, cracks the floor along the pillar), Slash (once or twice,
//   jump it), Whirl (spins after you; jump the pillar as it comes round; ends in a slam), Bowl (rolls
//   the pillar at you like a log, then fetches it) and the Trash Tsunami (a wall of junk with low gaps
//   you jump through). Now and then a Ground Pound or Bull Rush.
// - Supports and pods are tiny brainless enemies (`HKProp`), so shots, co-op hits, deaths and late
//   joiners all use the normal enemy pipeline. They are never kills.
// - Co-op: the host runs the brain. `packState` carries phase, collapse stage, pillar, club state and
//   where the log lies; every client works out the collapse, chains, roots, pods, door seal and boss
//   bar from it and the enemy list. Its actions are normal `a` events (the tsunami carries its start,
//   direction, length and gaps). Projectiles `hk-junk` / `hk-wreck` (`f` / `x`), hazards `hk-mark`
//   and `hk-fire` (`z`).

const HK = {
    s: CONFIG.hoardKing.scale,
    name: 'The Hoard King',
    sub: 'Lord of the Midden',
    phases: ['', '', 'The Rot Bloom', 'The Falling', 'The Ruin'],
    win: 'THE HOARD KING HAS FALLEN',
    glow: 0xe0a83a,
    gold: 0xffc83a,
    locked: ['smash', 'stagger', 'pound', 'quake', 'cslam', 'slash', 'whirl', 'bowl', 'tear', 'lift', 'intro', 'tsunami'],
    floor: 0x3a3226,
    UP: new THREE.Vector3(0, 1, 0),
    // One shared material for the thrown car, the tsunami junk (in hand and in flight).
    carMat() {
        return this.car || (this.car = new THREE.MeshLambertMaterial({ vertexColors: true }));
    },
    // Its own tinted copies of the Hoardmane's materials (dusky violet flesh, pale gold shell), gold
    // regalia and gold eyes, so it never looks like a big Hoardmane.
    mats() {
        if (this.km) {
            return this.km;
        }
        const M = HoardmaneKit.mat;
        const matte = M.matte.clone();
        matte.color.setHex(0xa596c4);
        const shell = M.shell.clone();
        shell.color.setHex(0xd2c2e0);
        const gold = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xffe7a0, shininess: 90, flatShading: true, vertexColors: true });
        const eye = new THREE.MeshBasicMaterial({ color: HK.gold });
        return (this.km = { matte, shell, gold, eye });
    },
    // The whirl's turn so far (host and every client work it out from the action alone).
    spinAt(a) {
        return a.turns * Math.PI * 2 * clamp01((a.t - a.wind) / a.spin);
    },
    // The slash's club angle (relative to its facing) at time t: one sweep, or a sweep and back.
    slashYaw(a, t) {
        const S = CONFIG.hoardKing.club.slash;
        const from = -1.6;
        const to = 1.5;
        if (t < a.wind) {
            return from;
        }
        const u = (t - a.wind) / a.sweep;
        if (u <= 1) {
            return hmLerp(from, to, hmEase(u));
        }
        if (a.n < 2 || u < 1 + S.twice) {
            return to;
        }
        return hmLerp(to, from, hmEase(u - 1 - S.twice));
    },
    slashEnd(a) {
        return a.wind + a.sweep * (a.n < 2 ? 1 : 2 + CONFIG.hoardKing.club.slash.twice);
    }
};

const _hkq = new THREE.Quaternion();
const _hkz = new THREE.Vector3(0, 0, 1);

// ---- the breakable pieces: pile supports, trash mounds and the Rot Heart

class HKProp extends Enemy {
    constructor(def, x, y, z) {
        super(def, x, y, z);
        HoardmaneKit.build();
        this.kind = def.prop;
        this.fixed = true;
        this.parts = [];
        this.flashT = 0;
        this.immune = def.prop === 'mound';
        this.dying = null;
        this.phase = Math.random() * 6.3;
        // Facing the pile (cosmetic, the same on every client).
        const P = CONFIG.hoardKing.pile;
        this.yaw = this.faceYaw = Math.atan2(-x, P.z - z);
        this.slot = HKProp.slotOf(def.prop, x, z);
        this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
        const add = (geo, mat, mult) => {
            const m = new THREE.Mesh(geo, mat);
            m.userData.part = { zone: 'body', mult, id: this.parts.length };
            this.parts.push(m);
            this.root.add(m);
            return m;
        };
        const G = HKProp.geo(def.prop);
        this.body = add(G.body, this.mat, def.prop === 'heart' ? 1.5 : 1);
        if (G.glow) {
            this.glow = add(G.glow, HKProp.glowMat(def.prop), def.prop === 'heart' ? 1.5 : 1);
        }
        this.root.position.copy(this.pos);
        this.root.rotation.y = this.yaw;
    }

    // Which support / mound this is (0-3), from the room's list; the heart takes its mound's.
    static slotOf(kind, x, z) {
        const hk = Enemies.room && Enemies.room.hk;
        const list = hk ? (kind === 'support' ? hk.supports : hk.mounds) : [];
        let best = -1;
        let bd = Infinity;
        list.forEach((p, i) => {
            const d = Math.hypot(p[0] - x, p[2] - z);
            if (d < bd) {
                bd = d;
                best = i;
            }
        });
        return best;
    }

    static glowMat(kind) {
        const M = HKProp.mats || (HKProp.mats = {});
        if (!M[kind]) {
            M[kind] = new THREE.MeshBasicMaterial({ color: kind === 'heart' ? 0x9dff6a : kind === 'mound' ? 0x6dd85a : 0xe8a65c });
        }
        return M[kind];
    }

    // Models, built once per kind: painted vertex colours (one Lambert mesh) plus a glow mesh.
    static geo(kind) {
        const cache = HKProp.geos || (HKProp.geos = {});
        if (cache[kind]) {
            return cache[kind];
        }
        const L = [];
        const glow = [];
        const r = (a, b) => a + Math.random() * (b - a);
        const cyl = (rt, rb, h, n) => new THREE.CylinderGeometry(rt, rb, h, n);
        if (kind === 'support') {
            // Two oil drums and a crate, strapped with glowing rope, holding the pile up.
            L.push([cyl(0.62, 0.62, 1.15, 12).translate(0, 0.58, 0), 0x8e3b20]);
            L.push([cyl(0.62, 0.62, 1.15, 12).rotateZ(0.06).translate(0.05, 1.74, 0.02), 0x7b4a2b]);
            L.push([new THREE.BoxGeometry(1.3, 0.9, 1.2).rotateY(0.3).translate(0, 2.78, 0), 0x8b6440]);
            L.push([new THREE.BoxGeometry(1.45, 0.08, 0.6).rotateY(0.3).translate(0, 3.25, 0), 0x5b3f26]);
            for (const y of [0.35, 0.85, 1.5, 2.0]) {
                L.push([new THREE.TorusGeometry(0.64, 0.05, 4, 14).rotateX(Math.PI / 2).translate(0, y, 0), 0x2b2722]);
            }
            for (const y of [1.15, 2.55]) {
                glow.push(new THREE.TorusGeometry(0.7, 0.07, 4, 16).rotateX(Math.PI / 2).translate(0, y, 0));
            }
            glow.push(new THREE.BoxGeometry(0.1, 3.3, 0.1).translate(0.66, 1.6, 0.1));
        } else if (kind === 'mound') {
            // A healing pod: a fat, veined fungal bulb on a heap of junk, roots gripping the trash.
            const sacks = [0x3e6fa6, 0x2b2e30, 0x777247, 0xb08a5a, 0x44494c, 0x4d4a2c];
            for (let i = 0; i < 11; i++) {
                const a = r(0, Math.PI * 2);
                const d = r(0.9, 2.0);
                const s = r(0.5, 0.85);
                L.push([new THREE.DodecahedronGeometry(s, 0).scale(1, r(0.55, 0.8), r(0.8, 1.2))
                    .translate(Math.cos(a) * d, s * 0.45, Math.sin(a) * d), sacks[i % sacks.length]]);
            }
            L.push([new THREE.TorusGeometry(0.5, 0.2, 5, 10).rotateX(0.5).translate(-1.5, 0.4, 0.9), 0x262826]);
            L.push([cyl(0.35, 0.35, 0.9, 8).rotateZ(1.2).translate(1.6, 0.5, -0.6), 0x8e959b]);
            // Stalk and root claws.
            L.push([cyl(0.55, 0.85, 1.4, 7).translate(0, 0.7, 0), 0x3b2c22]);
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2 + 0.3;
                L.push([cyl(0.08, 0.2, 1.9, 5).rotateZ(1.0).rotateY(a).translate(Math.cos(a) * 0.95, 0.35, -Math.sin(a) * 0.95), 0x2e231b]);
            }
            // The bulb: lobed, with leathery ridges and a crown of curled lips at the top.
            L.push([new THREE.DodecahedronGeometry(1.35, 1).scale(1, 1.25, 1).translate(0, 2.6, 0), 0x2f4a2a]);
            for (let i = 0; i < 5; i++) {
                const a = (i / 5) * Math.PI * 2;
                L.push([new THREE.DodecahedronGeometry(0.75, 0).scale(0.7, 1.35, 0.7).translate(Math.cos(a) * 0.95, 2.4, Math.sin(a) * 0.95), 0x3a5a2e]);
                L.push([new THREE.ConeGeometry(0.22, 0.7, 4).rotateZ(Math.PI + 0.5).rotateY(-a).translate(Math.cos(a) * 0.55, 4.25, Math.sin(a) * 0.55), 0x5a3a4a]);
            }
            // Glowing veins running up the bulb, spots and the core showing through the lips.
            for (let i = 0; i < 10; i++) {
                const a = (i / 10) * Math.PI * 2;
                glow.push(new THREE.BoxGeometry(0.07, 2.1, 0.07).rotateZ(0.15).rotateY(-a).translate(Math.cos(a) * 1.28, 2.55, Math.sin(a) * 1.28));
            }
            for (let i = 0; i < 12; i++) {
                const a = r(0, Math.PI * 2);
                const y = r(1.8, 3.6);
                const rr = 1.3 * Math.sqrt(Math.max(0.1, 1 - Math.pow((y - 2.6) / 1.75, 2)));
                glow.push(new THREE.SphereGeometry(r(0.09, 0.17), 5, 4).translate(Math.cos(a) * rr, y, Math.sin(a) * rr));
            }
            glow.push(new THREE.SphereGeometry(0.42, 7, 5).translate(0, 4.05, 0));
        } else {
            // The Rot Heart: a fat, pulsing fungal bulb on a knot of roots.
            L.push([new THREE.DodecahedronGeometry(0.95, 1).scale(1, 1.15, 1).translate(0, 1.2, 0), 0x6b2f4a]);
            L.push([new THREE.DodecahedronGeometry(0.55, 0).translate(0.5, 0.45, 0.3), 0x4a2a33]);
            L.push([new THREE.DodecahedronGeometry(0.5, 0).translate(-0.55, 0.4, -0.2), 0x4a2a33]);
            for (let i = 0; i < 5; i++) {
                const a = (i / 5) * Math.PI * 2;
                L.push([cyl(0.12, 0.2, 1.6, 5).rotateZ(1.25).rotateY(a).translate(Math.cos(a) * 0.9, 0.2, -Math.sin(a) * 0.9), 0x3a2a22]);
            }
            for (let i = 0; i < 9; i++) {
                const a = r(0, Math.PI * 2);
                const y = r(0.6, 1.9);
                glow.push(new THREE.SphereGeometry(r(0.12, 0.24), 6, 4).translate(Math.cos(a) * 0.9, y, Math.sin(a) * 0.9));
            }
        }
        const body = HKPile.junk(L, null).geometry;
        let g = null;
        if (glow.length) {
            g = mergeGeos(glow);
        }
        return (cache[kind] = { body, glow: g });
    }

    partById(id) {
        const m = this.parts[id];
        return m ? { part: m.userData.part, mesh: m } : null;
    }

    syncBatch() {}

    update(dt, now) {
        this.onScreen = true;
        this.animate(dt, now);
    }

    puppetUpdate(dt, now) {
        this.update(dt, now);
    }

    animate(dt) {
        this.phase += dt;
        if (this.flashT > 0) {
            this.flashT -= dt;
            this.mat.emissive.setRGB(0.5, 0.35, 0.2).multiplyScalar(Math.max(0, this.flashT / 0.12));
        }
        const k = 1 - Math.max(0, this.hp) / this.maxHp;
        this.root.position.set(this.pos.x, this.pos.y, this.pos.z);
        this.root.rotation.set(0, this.yaw, 0);
        if (this.kind === 'support') {
            // Leans and creaks as it gives.
            this.root.rotation.z = 0.16 * k * k + Math.sin(this.phase * 9) * 0.01 * k;
        } else if (this.kind === 'heart') {
            const p = 1 + 0.07 * Math.sin(this.phase * 5.2) + 0.04 * Math.sin(this.phase * 11);
            this.body.scale.set(p, 1 + (p - 1) * 1.4, p);
            this.glow.scale.setScalar(p);
            if (Math.random() < dt * 6) {
                _hkv.set(this.pos.x + (Math.random() - 0.5), this.pos.y + 1 + Math.random(), this.pos.z + (Math.random() - 0.5));
                Enemies.fx.emit(_hkv.x, _hkv.y, _hkv.z, 0, 0.8, 0, HKProp.spore, 1.2, -0.3, 1);
            }
        } else if (this.kind === 'mound') {
            const p = this.immune ? 1 : 1 + 0.05 * Math.sin(this.phase * 4.4) + 0.025 * Math.sin(this.phase * 9.1);
            this.root.scale.set(p, 1 + (p - 1) * 1.5, p);
            HKProp.glowMat('mound').color.setHex(this.immune ? 0x3d6a34 : 0xa6ff70);
            // Feeding the King: spores drift off the pod and stream toward it.
            const K = !this.immune && Math.random() < dt * 9 && Enemies.list.find(o => o.type === 'hoardking' && !o.dead);
            if (K) {
                _hkv.set(this.pos.x + (Math.random() - 0.5) * 1.6, this.pos.y + 3 + Math.random() * 1.2, this.pos.z + (Math.random() - 0.5) * 1.6);
                const dx = K.pos.x - _hkv.x;
                const dy = K.pos.y + 6 - _hkv.y;
                const dz = K.pos.z - _hkv.z;
                const d = Math.hypot(dx, dy, dz) || 1;
                const v = 9;
                Enemies.fx.emit(_hkv.x, _hkv.y, _hkv.z, dx / d * v, dy / d * v, dz / d * v, HKProp.spore, Math.min(3.2, d / v), 0, 0.05);
            }
        }
    }

    hurt(dmg, part, point, dir) {
        this.hp -= dmg;
        this.flashT = 0.12;
        Enemies.fx.burst(point, 5, this.kind === 'heart' ? HKProp.spore : HoardmaneKit.scrap, 2.5, 0.5, { grav: 4 });
        this.netHit(part, point, dir);
        if (this.hp <= 0) {
            this.die(dir);
            return 'kill';
        }
        return this.kind === 'heart' ? 'crit' : 'break';
    }

    takeHit(amount, part, hit, dir, shot) {
        if (this.dead) {
            return null;
        }
        if (shot && shot.by) {
            this.hitBy = shot.by;
            this.hitT = Enemies.time;
        }
        HKProp.tell('hurt', this);
        if (this.immune) {
            Enemies.fx.burst(hit.point, 3, HoardmaneKit.scrap, 2, 0.3, { grav: 6 });
            return 'shell';
        }
        return this.hurt(amount * ((part && part.mult) || 1), part, hit.point, dir);
    }

    takeBlast(hits, shot) {
        if (this.dead) {
            return null;
        }
        if (shot.by) {
            this.hitBy = shot.by;
            this.hitT = Enemies.time;
        }
        HKProp.tell('hurt', this);
        if (this.immune) {
            return 'shell';
        }
        let dmg = 0;
        for (const h of hits) {
            dmg += shot.damage * ((h.part && h.part.mult) || 1);
        }
        return this.hurt(dmg, hits[0].part, hits[0].hit.point, hits[0].dir);
    }

    netHit(part, point, dir) {
        if (!Enemies.record) {
            return;
        }
        const r = v => Math.round(v * 100) / 100;
        Enemies.out.push(['h', this.id, part ? part.id : -1, r(point.x), r(point.y), r(point.z), r(dir.x), r(dir.z), 0, 0]);
    }

    showHit(partId, point) {
        this.flashT = 0.12;
        Enemies.fx.burst(point, 5, this.kind === 'heart' ? HKProp.spore : HoardmaneKit.scrap, 2.5, 0.5, { grav: 4 });
    }

    kick() {}
    launch() {}

    packState() {
        return [this.immune ? 1 : 0];
    }

    applyState(arr) {
        this.immune = !!arr[0];
    }

    die(dir) {
        const r = v => Math.round(v * 100) / 100;
        Enemies.emit(['d', this.id, r(dir.x), r(dir.y), r(dir.z), 0]);
        Enemies.kill(this);
        this.dying = { t: 0 };
        const simple = DETAIL.deathFx === 'simple';
        _hkv.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
        Enemies.fx.burst(_hkv, simple ? 10 : 28, this.kind === 'heart' ? HKProp.spore : HoardmaneKit.dust, 3.5, 1, { up: 0.6, grav: 1, drag: 2 });
        if (this.kind === 'mound') {
            // The pod bursts: a gush of glowing spores.
            _hkv.y += 1.6;
            Enemies.fx.burst(_hkv, simple ? 16 : 48, HKProp.spore, 7, 1.4, { up: 0.8, grav: 3, drag: 1.5 });
        }
        if (this.kind !== 'heart') {
            HoardmaneKit.spill(_hkv, simple ? 4 : 12, 4, HM_BITS);
        }
        Enemies.shake(this.kind === 'heart' ? 0.8 : 0.45, this.pos);
        Sfx.at(this.kind === 'heart' ? 'boomHeavy' : 'boom', this.pos);
        HKProp.tell('broken', this);
    }

    updateDying(dt) {
        const d = this.dying;
        d.t += dt;
        const k = Math.min(1, d.t / 0.6);
        this.root.scale.set(1 + 0.3 * k, Math.max(0.02, 1 - k), 1 + 0.3 * k);
        if (d.t >= 0.7) {
            this.mat.dispose();
            return true;
        }
        return false;
    }

    debugText() {
        return `${this.def.name.toUpperCase()} #${this.id}  ${Math.max(0, Math.round(this.hp))} / ${this.maxHp}` +
            `${this.immune ? '  [IMMUNE]' : ''}  slot ${this.slot}`;
    }

    // Tells the King (host only) that one of its pieces was hurt or broken.
    static tell(kind, prop) {
        if (Enemies.puppets) {
            return;
        }
        const k = Enemies.list.find(o => o.type === 'hoardking' && !o.dead);
        if (k && k.mind) {
            k.mind.prop(k, kind, prop, Enemies.time);
        }
    }
}
HKProp.spore = new THREE.Color(0x9dff6a);

class HKPropMind extends HiveMind {
    update() {}
}

for (const [id, name, kind] of [['hk-support', 'Pile support', 'support'], ['hk-mound', 'Healing pod', 'mound'], ['hk-heart', 'Rot Heart', 'heart']]) {
    const P = CONFIG.hoardKing.props[kind];
    Enemies.register(id, {
        name, prop: kind, noKill: true, color: kind === 'heart' ? 0x9dff6a : 0xb08a5a,
        hp: P.hp, radius: P.radius, height: kind === 'mound' ? 4.6 : kind === 'support' ? 3.3 : 2.2, cull: 4,
        brain: { senseEvery: 1, thinkEvery: 1, sight: 0.01, cone: 0.1 },  // no senses (dev view still draws a cone)
        mind: def => new HKPropMind(def),
        create: (def, x, y, z) => new HKProp(def, x, y, z)
    });
}

// ---- the King

class HoardKing extends Hoardmane {
    constructor(def, x, y, z) {
        super(def, x, y, z);
        this.bphase = 0;
        this.stage = 0;
        this.heartMound = -1;
        this.heartDead = false;
        this.immuneT = 0;
        this.packLocked = true;
        this.fixed = true;
        this.packMax = this.packHp = CONFIG.hoardmane.packPool * 2;
        this.yaw = this.faceYaw = 0;
        this.atkAt = { avalanche: 0, slam: 0, pound: 0, rush: 0, barrage: 0, wave: 0, wreck: 0, club: 0, any: 0 };
        this.rushAt = new THREE.Vector3();
        this.carM = null;
        this.waveM = null;
        this.uiDone = false;
        this.kFor = null;
        this.kMask = 0;
        this.snoreT = 1;
        this.applied = false;
        this.hits = new Set();
        // Phase 3: the torn pillar (index), the club (0 none, 1 in hand, 2 lying where it rolled).
        this.pillar = -1;
        this.club = 0;
        this.lie = { x: 0, z: 0, yaw: 0 };
        this.phi = this.phiT = 1.3;
        this.phiK = 8;
        this.spinYaw = 0;
        this.log = null;
        // The club, drawn in the room from both hands: `two` how far the grip sits between them,
        // `cyaw` its yaw off the body's facing, `cfloor` (not null) keeps the tip that high off the
        // floor, `gripAt` where along the pillar the hands are.
        this.clubG = null;
        this.two = this.twoT = 1;
        this.cyaw = this.cyawT = 0;
        this.cfloor = null;
        this.gripAt = this.gripT = CONFIG.hoardKing.club.grip;
        this.cdir = new THREE.Vector3(0, -1, 0);
        this.ctip = new THREE.Vector3();
        this.tsu = null;
        this.tsuFor = null;
        this.anger = 0;
        this.fellStage = 0;
        this.podAlive = 4;
        // Sounds: grain timers for the rolling log and the tsunami, the log's last bounce, the
        // whirl's last half turn.
        this.logT = 0;
        this.logFor = null;
        this.logB = 0;
        this.tsuT = 0;
        this.whirlFor = null;
        this.whirlN = -1;
        Sfx.preload(Sfx.group('hk-').concat(['music-hoardking', 'roar', 'charge']));
    }

    // The recorded roar (media/audio/roar.mp3) when it wakes and when the Ruin starts; its other
    // roars are the Hoardmane's, deeper.
    roarSound(a) {
        if ((a && a.wake) || this.bphase >= 4) {
            Sfx.clip('roar', this.pos, { reach: 3, gap: 2 });
        } else {
            this.snd('roar');
        }
    }

    landSound(at) {
        Sfx.at('boomHeavy', at, 2);
        this.snd('clatter', at);
    }

    // The boss music (media/audio/music-hoardking.mp3): fades in as it wakes and loops until it
    // dies, while this player is in the hall (every client, so late joiners get it too).
    musicFx() {
        const a = this.action;
        if (Game.present && (this.bphase >= 1 || (a && a.wake))) {
            Sfx.music('music-hoardking');
        }
    }

    buildModel() {
        super.buildModel();
        this.regalia();
        const g = new THREE.Group();
        g.name = 'king-scale';
        g.scale.setScalar(HK.s);
        while (this.root.children.length) {
            g.add(this.root.children[0]);
        }
        this.root.add(g);
        this.packS = HM.packScale * CONFIG.hoardKing.packScale;
        this.j.pack.scale.setScalar(this.packS);
    }

    // Its own look: tinted flesh and shell, gold eyes, a golden crown on the hump and two heavy
    // brows over the eyes (they lower and knit when it is angry, `anger`).
    regalia() {
        const K = HK.mats();
        const M = HoardmaneKit.mat;
        const swap = new Map([[M.matte, K.matte], [M.shell, K.shell], [M.eye, K.eye]]);
        this.root.traverse(o => {
            if (o.isMesh && swap.has(o.material)) {
                o.material = swap.get(o.material);
                if (o.userData.base) {
                    o.userData.base = o.material;
                }
            }
        });
        const J = this.j;
        const V = THREE.Vector3;
        // The highest point of the hump (near the middle), where the crown sits.
        const pos = HoardmaneKit.geo.torso.attributes.position;
        let top = -Infinity;
        let tx = 0;
        let tz = 0;
        for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            if (y > top && Math.abs(pos.getX(i)) < 0.25) {
                top = y;
                tx = pos.getX(i);
                tz = pos.getZ(i);
            }
        }
        const L = [];
        const R = 0.36;
        const H = 0.17;
        const ring = [new THREE.Vector2(R - 0.05, 0), new THREE.Vector2(R, 0), new THREE.Vector2(R + 0.02, H), new THREE.Vector2(R - 0.04, H), new THREE.Vector2(R - 0.05, 0)];
        L.push([new THREE.LatheGeometry(ring, 12), 0xf2c14e]);
        L.push([new THREE.TorusGeometry(R + 0.01, 0.025, 4, 12).rotateX(Math.PI / 2).translate(0, 0.02, 0), 0xc9921f]);
        const gems = [0xb3202a, 0x2a8a3a, 0x2a4ab3];
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const c = Math.cos(a);
            const sn = Math.sin(a);
            const tall = i % 2 ? 0.2 : 0.3;
            L.push([new THREE.ConeGeometry(0.065, tall, 4).translate(c * (R - 0.01), H + tall / 2, sn * (R - 0.01)), 0xf2c14e]);
            L.push([new THREE.OctahedronGeometry(0.04).translate(c * (R - 0.01), H + tall + 0.02, sn * (R - 0.01)), 0xffe08a]);
            L.push([new THREE.OctahedronGeometry(0.05).scale(1, 1.3, 0.6).rotateY(-a + Math.PI / 2).translate(c * (R + 0.025), H * 0.5, sn * (R + 0.025)), gems[i % 3]]);
        }
        const crown = new THREE.Mesh(HKPile.junk(L, null).geometry, K.gold);
        crown.position.set(tx, top - 0.1, tz);
        crown.rotation.set(-0.1, 0.2, 0.16);
        crown.userData.base = K.gold;
        crown.userData.part = { zone: 'body', mult: 1, id: this.parts.length };
        this.parts.push(crown);
        J.spine.add(crown);
        // Brows over the two inner eyes.
        const bg = HKPile.junk([[new THREE.BoxGeometry(0.34, 0.08, 0.12), 0x241812], [new THREE.BoxGeometry(0.3, 0.04, 0.1).translate(0, 0.05, -0.02), 0x3a281c]], null).geometry;
        J.brows = [];
        for (const sg of [1, -1]) {
            const p = hmTorso(0.17 * sg, 0.46, new V());
            const n = hmTorsoNormal(0.17 * sg, 0.46, new V());
            const j = new THREE.Object3D();
            j.position.copy(p).addScaledVector(n, 0.06);
            j.position.y += 0.13;
            j.lookAt(j.position.clone().add(n));
            j.userData.q = j.quaternion.clone();
            j.userData.y = j.position.y;
            j.userData.sg = sg;
            const m = new THREE.Mesh(bg, K.matte);
            m.userData.base = K.matte;
            m.raycast = () => {};
            j.add(m);
            J.spine.add(j);
            J.brows.push(j);
        }
    }

    // Brows: relaxed asleep, knitted and lowered when angry.
    browFx(dt) {
        const a = this.action;
        const want = this.dead ? 0.3 : a && a.name === 'intro' ? (a.t > 1 ? 1.2 : 0.2) : this.bphase >= 4 ? 1.1 : this.bphase >= 1 ? 0.85 : 0;
        this.anger += (want - this.anger) * Math.min(1, dt * 4);
        const B = this.j.brows;
        if (!B) {
            return;
        }
        for (const j of B) {
            const u = j.userData;
            _hkq.setFromAxisAngle(_hkz, u.sg * 0.5 * this.anger);
            j.quaternion.copy(u.q).multiply(_hkq);
            j.position.y = u.y - 0.035 * this.anger;
        }
    }

    syncBatch() {
        const want = Batch.supported();
        if (want && !this.batch) {
            this.batch = new MeshBatch(this.root, { bounds: new THREE.Sphere(new THREE.Vector3(0, 2.4 * HK.s, -0.4 * HK.s), 3.9 * HK.s * 1.3), colors: true });
        } else if (!want) {
            this.dropBatch();
        }
        if (this.batch) {
            this.batch.sync();
        }
    }

    // Its share of max HP it cannot be brought below in this phase.
    floorK() {
        const F = CONFIG.hoardKing.floors;
        return this.bphase <= 1 ? F[0] : this.bphase === 2 ? F[1] : this.bphase === 3 ? F[2] : 0;
    }

    absorb(d) {
        if (Enemies.time < this.immuneT) {
            return 0;
        }
        return Math.max(0, Math.min(d, this.hp - this.floorK() * this.maxHp));
    }

    // Its pile is no weak point: as tough as the rest of it, never a crit, and it cannot be torn off.
    hitPart(amount, part, hit, dir, shot, quiet) {
        if (part && part.zone === 'pack' && !this.ripped) {
            Enemies.fx.burst(hit.point, quiet ? 2 : 5, HoardmaneKit.scrap, 3, 0.45, { grav: 8 });
            this.swKick(0.25);
            this.lastPack = true;
            this.netHit(part, hit.point, dir, 'flesh');
            this.lastDmg = amount;
            return 'flesh';
        }
        return super.hitPart(amount, part, hit, dir, shot, quiet);
    }

    takeHit(amount, part, hit, dir, shot) {
        const before = this.hp;
        const kind = super.takeHit(amount, part, hit, dir, shot);
        return kind && kind !== 'kill' && this.hp >= before ? 'shell' : kind;
    }

    takeBlast(hits, shot) {
        const before = this.hp;
        const kind = super.takeBlast(hits, shot);
        return kind && kind !== 'kill' && this.hp >= before ? 'shell' : kind;
    }

    packState() {
        const L = this.lie;
        return super.packState().concat([this.bphase, this.stage, this.heartMound, this.heartDead ? 1 : 0,
            this.pillar, this.club, Math.round(L.x * 100) / 100, Math.round(L.z * 100) / 100, Math.round(L.yaw * 100) / 100]);
    }

    applyState(arr) {
        super.applyState(arr);
        const first = !this.applied;
        this.applied = true;
        this.enterPhase(arr[2], arr[3], arr[4], arr[5], first);
        if (arr.length > 10) {
            this.pillar = arr[6];
            this.club = arr[7];
            this.lie.x = arr[8];
            this.lie.z = arr[9];
            this.lie.yaw = arr[10];
            if (this.pillar >= 0 && this.club > 0) {
                HKPile.tear(Enemies.room, this.pillar, first);
            }
        }
    }

    // Phase, pile collapse, the heart's mound: on the host from the brain, on guests from packState.
    // `instant`: a late joiner catching up (no fall, no flash).
    enterPhase(phase, stage, heartMound, heartDead, instant) {
        const room = Enemies.room;
        if (heartMound !== undefined && heartMound !== null) {
            this.heartMound = heartMound;
        }
        this.heartDead = !!heartDead;
        if (stage > this.stage) {
            this.stage = stage;
            HKPile.collapse(room, stage, instant);
            if (!instant) {
                Sfx.at('boomHeavy', this.pos);
            }
        }
        if (phase > this.bphase) {
            const prev = this.bphase;
            this.bphase = phase;
            if (phase >= 2) {
                HKPile.roots(room);
            }
            if (HKPile.chains && (phase === 3 || (phase >= 4 && prev === 3))) {
                HKPile.chains(room, phase === 3, instant);
            }
            HKPile.mood(room, phase, instant);
            if (!instant && prev >= 1 && phase >= 2) {
                if (BossBar.enemy === this) {
                    BossBar.stamp(HK.phases[phase], ['', '', 'Phase II', 'Phase III', 'Phase IV'][phase], ['', '', 'rot', 'fall', 'ruin'][phase]);
                }
                Enemies.shake(2);
                Sfx.at('boomHeavy', this.pos);
                if (phase === 3) {
                    // The ceiling chains let go.
                    Sfx.clip('hk-chains', this.pos, { reach: 3 });
                }
                for (let i = 0; i < 12; i++) {
                    HKPile.spillAt(1 + Math.random() * 4, 2);
                }
            }
            if (phase >= 4) {
                this.fixed = false;
            }
        }
        if (BossBar.enemy === this) {
            BossBar.regen(this.bphase === 2 && this.podAlive > 0);
        }
    }

    // Every client, every frame: which healing pods still live (from the enemy list, so a late
    // joiner gets it too), for the roots and the boss bar's regen tag.
    pods() {
        const hk = Enemies.room && Enemies.room.hk;
        if (!hk || this.bphase < 2) {
            return;
        }
        if (!hk.podDead) {
            hk.podDead = [false, false, false, false];
        }
        let alive = 0;
        for (let i = 0; i < 4; i++) {
            const live = Enemies.list.some(o => o.type === 'hk-mound' && o.slot === i && !o.dead);
            hk.podDead[i] = !live;
            alive += live ? 1 : 0;
        }
        if (alive !== this.podAlive) {
            this.podAlive = alive;
            if (BossBar.enemy === this) {
                BossBar.regen(this.bphase === 2 && alive > 0);
            }
        }
    }

    update(dt, now) {
        super.update(dt, now);
        this.ui();
        this.pods();
    }

    puppetUpdate(dt, now) {
        super.puppetUpdate(dt, now);
        this.ui();
        this.pods();
    }

    // The boss bar (and the title card when it is waking), on every client.
    ui() {
        if (this.dead || this.uiDone) {
            return;
        }
        const a = this.action;
        // The title card comes with the roar at the end of the intro.
        if (a && a.name === 'intro' && a.t < 3.4) {
            return;
        }
        if (this.bphase >= 1 || (a && a.wake)) {
            this.uiDone = true;
            BossBar.show(this, { name: HK.name, subtitle: HK.sub, notches: CONFIG.hoardKing.floors, title: !!(a && a.wake) });
            BossBar.regen(this.bphase === 2 && this.podAlive > 0);
        }
    }

    // On the host a pound's landing starts the shockwave.
    landed() {
        super.landed();
        if (this.stage !== this.fellStage) {
            // The pile gave way under it: it crashes down onto what is left.
            this.fellStage = this.stage;
            _hkv.set(this.pos.x, this.pos.y + 0.1, this.pos.z);
            GroundFX.slam({ point: _hkv, radius: 10, color: new THREE.Color(HK.floor), glow: HK.glow, power: 1 });
            Enemies.fx.burst(_hkv, 50, HoardmaneKit.dust, 6, 1.4, { up: 0.6, grav: 1, drag: 2 });
            HoardmaneKit.spill(_hkv, DETAIL.deathFx === 'simple' ? 6 : 16, 6, HM_BITS);
            Enemies.shake(1.8);
            Sfx.at('boomHeavy', this.pos);
            this.landSound(_hkv);
        }
        if (!this.puppet && this.mind && this.pounding) {
            this.pounding = false;
            this.mind.quake(this, Enemies.time);
        }
    }

    die(dir) {
        super.die(dir);
        if (this.waveM) {
            this.waveM.visible = false;
        }
        if (this.carM) {
            this.carM.visible = false;
        }
        if (this.clubG) {
            this.clubG.visible = false;
        }
        if (this.tsu) {
            this.dropTsunami();
        }
        BossBar.victory(HK.win);
        Sfx.at('boomHeavy', this.pos);
        Sfx.stopMusic();
        Enemies.shake(1.2);
    }

    settle(dt, now) {
        super.settle(dt, now);
        this.kingBeats(this.action, dt);
        this.clubFx(dt);
        this.carFx();
        this.waveFx(dt);
        this.tsunamiFx(dt);
        this.browFx(dt);
        this.musicFx();
        // Asleep: a slow, rumbling snore, a puff of dust off its back.
        if (this.bphase === 0 && !this.engaged && (this.snoreT -= dt) <= 0) {
            this.snoreT = 2.6 + Math.random();
            const at = this.j.pack.getWorldPosition(_hkv2);
            Enemies.fx.burst(at, 6, HoardmaneKit.dust, 0.8, 1.4, { up: 0.8, grav: -0.2, drag: 1.5 });
        }
    }

    // The wrecked car hauled overhead while it winds up a throw (every client, from the action).
    carFx() {
        const a = this.action;
        const show = !!a && a.name === 'smash' && a.kind === 'wreck' && a.t < a.wind;
        if (show && !this.carM) {
            const hold = this.j.arms[1].hold;
            this.carM = new THREE.Mesh(HKPile.wreck(), HK.carMat());
            this.carM.raycast = () => {};
            this.carM.scale.setScalar(1 / hold.getWorldScale(_hkv).x);
            this.carM.rotation.set(0, Math.PI / 2, 0.3);
            hold.add(this.carM);
        }
        if (this.carM) {
            this.carM.visible = show;
        }
    }

    // Loading (`Loading.warmEffects`): builds the shockwave wall now, hidden, so its shader compiles
    // behind the loading screen instead of on the first pound.
    warm() {
        this.makeWave();
    }

    makeWave() {
        const room = Enemies.room && Enemies.room.group;
        if (this.waveM || !room) {
            return;
        }
        this.waveM = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 72, 1, true), new THREE.MeshBasicMaterial({
            color: HK.glow, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
        }));
        this.waveM.raycast = () => {};
        this.waveM.renderOrder = 3;
        this.waveM.visible = false;
        room.add(this.waveM);
    }

    // The shockwave (pound and wave): a glowing wall of force rolling out along the floor, exactly
    // where the host's damage band is (`quakeStep`), low enough to jump over.
    waveFx(dt) {
        const a = this.action;
        const on = !!a && a.name === 'quake' && !!a.at;
        if (on) {
            this.makeWave();
        }
        if (!this.waveM) {
            return;
        }
        this.waveM.visible = false;
        if (!on) {
            return;
        }
        const R = CONFIG.hoardKing[a.cfg || 'pound'];
        const r = (a.r0 || 0) + a.t * R.speed;
        if (r > R.range) {
            return;
        }
        const h = 0.9;
        this.waveM.visible = true;
        this.waveM.position.set(a.at.x, a.at.y + h / 2, a.at.z);
        this.waveM.scale.set(Math.max(0.3, r), h, Math.max(0.3, r));
        this.waveM.material.opacity = 0.6 * (1 - r / R.range * 0.6);
        // Dust kicked up along the front.
        const n = Math.min(6, Math.round(r * dt * 4 * DETAIL.particles)) || (Math.random() < 0.5 ? 1 : 0);
        for (let k = 0; k < n; k++) {
            const ang = Math.random() * Math.PI * 2;
            _hkv.set(a.at.x + Math.cos(ang) * r, a.at.y + 0.2, a.at.z + Math.sin(ang) * r);
            Enemies.fx.emit(_hkv.x, _hkv.y, _hkv.z, Math.cos(ang) * 2, 1.2, Math.sin(ang) * 2, HoardmaneKit.dust, 1, 0.7, 1.5);
        }
    }

    // What the club is doing as this client sees it: 0 none, 1 in hand, 2 lying (or rolling).
    clubView() {
        const a = this.action;
        if (a && a.name === 'tear') {
            return a.t >= a.at ? 1 : 0;
        }
        if (a && a.name === 'bowl') {
            return a.t >= a.rel ? 2 : 1;
        }
        if (a && a.name === 'lift') {
            return a.t >= a.at ? 1 : 2;
        }
        return this.club;
    }

    mustPose() {
        const a = this.action;
        return super.mustPose() || this.clubView() === 1 || (!!a && (a.name === 'smash' || a.name === 'intro'));
    }

    drawPose(dt, now) {
        super.drawPose(dt, now);
        this.phi += (this.phiT - this.phi) * Math.min(1, dt * this.phiK);
    }

    // The club and the rolled log: world meshes in the room (shots pass through them). The club sits
    // between both hands (`two`), pointing along its yaw (`cyaw` off the facing, plus the whirl's
    // spin) and pitch `phi` (from straight down toward the front), or with its tip held `cfloor` off
    // the floor (a slam lands flat on it, a slash skims it).
    clubFx(dt) {
        const view = this.clubView();
        const sa = this.action;
        this.spinYaw = sa && sa.name === 'whirl' ? HK.spinAt(sa) : 0;
        this.root.rotation.y += this.spinYaw;
        const room = Enemies.room && Enemies.room.group;
        if (!room) {
            return;
        }
        const PL = CONFIG.hoardKing.pillars;
        const C = CONFIG.hoardKing.club;
        const Ls = PL.height - PL.stump;
        const R = PL.radius * C.thick;
        if (view && (!this.clubG || this.clubG.parent !== room)) {
            const hk = Enemies.room.hk;
            let mat = null;
            const p0 = hk && hk.pillars && hk.pillars[0];
            if (p0 && p0.mesh) {
                p0.mesh.traverse(o => {
                    if (!mat && o.isMesh) {
                        mat = o.material;
                    }
                });
            }
            mat = mat || HK.carMat();
            const shaft = () => {
                const m = new THREE.Mesh(HKPile.shaft(), mat);
                m.scale.set(C.thick, 1, C.thick);
                m.raycast = () => {};
                return m;
            };
            this.clubG = new THREE.Group();
            this.clubMesh = shaft();
            this.clubG.add(this.clubMesh);
            room.add(this.clubG);
            this.log = new THREE.Group();
            this.logSpin = new THREE.Group();
            const m2 = shaft();
            m2.rotation.z = -Math.PI / 2;
            m2.position.x = -Ls / 2;
            this.logSpin.add(m2);
            this.log.add(this.logSpin);
            room.add(this.log);
        }
        if (!this.clubG) {
            return;
        }
        const k = Math.min(1, dt * 10);
        this.two += (this.twoT - this.two) * k;
        this.gripAt += (this.gripT - this.gripAt) * k;
        this.cyaw += wrapAngle(this.cyawT - this.cyaw) * Math.min(1, dt * this.phiK);
        this.clubG.visible = view === 1;
        this.log.visible = view === 2;
        if (view === 1) {
            const g = this.j.arms[1].hold.getWorldPosition(this.clubG.position);
            const hL = this.j.arms[0].hold.getWorldPosition(_hkv2);
            g.lerp(hL, this.two * 0.5);
            if (this.cfloor !== null) {
                const c = (g.y - (this.pos.y + this.cfloor + R)) / Math.max(1, Ls - this.gripAt);
                this.phiT = Math.acos(clampN(c, -1, 1));
            }
            const yaw = this.yaw + this.spinYaw + this.cyaw;
            const sp = Math.sin(this.phi);
            this.cdir.set(sp * Math.sin(yaw), -Math.cos(this.phi), sp * Math.cos(yaw));
            this.clubG.quaternion.setFromUnitVectors(HK.UP, this.cdir);
            this.clubMesh.position.y = -this.gripAt;
            this.ctip.copy(g).addScaledVector(this.cdir, Ls - this.gripAt);
        } else if (view === 2) {
            const a = this.action;
            const S = C.bowl;
            if (a && a.name === 'bowl' && a.from) {
                const s = Math.min(a.dist, Math.max(0, a.t - a.rel) * S.speed);
                const x = a.from.x + a.dir.x * s;
                const z = a.from.z + a.dir.z * s;
                const hop = s < a.dist ? Math.abs(Math.sin(s * 0.7)) * 0.35 : 0;
                this.log.position.set(x, R + hop + Enemies.floorAt(x, 3, z), z);
                this.log.rotation.y = Math.atan2(a.dir.x, a.dir.z);
                this.logSpin.rotation.x = s / R;
                if (this.logFor !== a) {
                    this.logFor = a;
                    this.logB = 0;
                }
                if (s > 0 && s < a.dist) {
                    // The roll's rumble follows the log; a knock at every bounce.
                    if ((this.logT -= dt) <= 0) {
                        this.logT = 0.6;
                        this.snd('logRoll', this.log.position);
                    }
                    const b = Math.floor(s * 0.7 / Math.PI);
                    if (b !== this.logB) {
                        this.logB = b;
                        this.snd('logBump', this.log.position);
                    }
                }
                if (s < a.dist) {
                    const n = Math.random() < dt * 30 ? 2 : 0;
                    for (let i = 0; i < n; i++) {
                        const off = (Math.random() - 0.5) * Ls;
                        _hkv.set(x + a.dir.z * off, 0.2 + Enemies.floorAt(x, 3, z), z - a.dir.x * off);
                        Enemies.fx.burst(_hkv, 3, HoardmaneKit.dust, 4, 0.8, { up: 0.5, grav: 1, drag: 2 });
                    }
                }
            } else {
                this.log.position.set(this.lie.x, R + Enemies.floorAt(this.lie.x, 3, this.lie.z), this.lie.z);
                this.log.rotation.y = this.lie.yaw;
            }
        }
    }

    // Two-handed club poses: the arms, how the club is held (`phiT`, `cyawT`, `cfloor`, `gripT`).
    clubPose(P, a, now) {
        const ease = hmEase;
        const C = CONFIG.hoardKing.club;
        const Ls = CONFIG.hoardKing.pillars.height - CONFIG.hoardKing.pillars.stump;
        this.phiK = 8;
        this.cfloor = null;
        this.twoT = 1;
        this.gripT = C.grip;
        // Blend both arms (and the body) toward one two-handed pose; `out` brings the hands together.
        const pose = (g, t) => {
            for (let i = 0; i < 2; i++) {
                if (t.sh !== undefined) {
                    P.sh[i] = hmLerp(P.sh[i], t.sh, g);
                }
                if (t.elb !== undefined) {
                    P.elb[i] = hmLerp(P.elb[i], t.elb, g);
                }
                if (t.shY !== undefined) {
                    P.shY[i] = hmLerp(P.shY[i], t.shY, g);
                }
                P.shOut[i] = hmLerp(P.shOut[i], (i ? 1 : -1) * (t.out === undefined ? 0.3 : t.out), g);
                P.grip[i] = hmLerp(P.grip[i], 1, g);
                if (t.knee !== undefined) {
                    P.knee[i] = hmLerp(P.knee[i], t.knee, g);
                }
            }
            if (t.lean !== undefined) {
                P.lean = hmLerp(P.lean, t.lean, g);
            }
            if (t.twist !== undefined) {
                P.twist = hmLerp(P.twist, t.twist, g);
            }
        };
        // Armed and between moves: dragging the pillar behind it, tip scraping the floor.
        const armed = (g) => {
            pose(g, { sh: -0.45, elb: -0.25, shY: -0.45, out: 0.25 });
            this.cyawT = Math.PI - 0.55;
            this.cfloor = 0;
            this.phiK = 5;
        };
        if (a.name === 'tear') {
            const g = ease(a.t / 0.4);
            pose(g, { sh: -1.55, elb: -0.55, shY: 0, out: 0.35, lean: -0.18 + 0.1 * Math.sin(a.t * 11), knee: 0.45 });
            if (a.t >= a.at) {
                const u = ease((a.t - a.at) / 0.6);
                pose(u, { sh: -2.9, elb: -0.5, lean: -0.25, knee: 0.1 });
                this.phiT = Math.PI + 0.3;
                this.cyawT = 0;
                this.phiK = 6;
            }
            return 14;
        }
        if (a.name === 'lift') {
            const g = ease(a.t / 0.35) * (1 - ease((a.t - a.at) / 0.5));
            pose(g, { sh: -0.35, elb: -0.15, out: 0.4, lean: 1.1, knee: 0.75 });
            if (a.t >= a.at) {
                armed(ease((a.t - a.at) / 0.5));
            }
            return 12;
        }
        if (a.name === 'cslam' || a.name === 'tsunami') {
            const S = C.slam;
            const strike = a.wind;
            const g = ease(a.t / (a.wind * 0.6));
            const back = ease((a.t - a.dur + 0.5) / 0.5);
            if (a.t < strike) {
                // Hoisted high behind its head, rocking back.
                pose(g, { sh: -3.05, elb: -0.55, shY: 0, out: 0.22, lean: -0.3, knee: 0.25, twist: 0 });
                this.phiT = Math.PI + 1.0;
                this.cyawT = 0;
                this.phiK = 7;
                return 12;
            }
            pose(1 - back, { sh: -0.8, elb: -0.05, shY: 0, out: 0.25, lean: 1.0, knee: 0.7, twist: 0 });
            this.cyawT = 0;
            this.cfloor = 0;
            this.phiK = 45;
            return a.t < strike + S.strike ? 40 : 10;
        }
        if (a.name === 'slash') {
            const cy = HK.slashYaw(a, a.t);
            const g = ease(a.t / 0.25) * (1 - ease((a.t - a.dur + 0.35) / 0.35));
            pose(g, { sh: -1.2, elb: -0.2, shY: cy * 0.9, out: 0.28, lean: 0.55, knee: 0.55, twist: cy * 0.4 });
            this.cyawT = cy;
            this.cfloor = 0.35;
            this.phiK = 30;
            return a.t >= a.wind && a.t < HK.slashEnd(a) ? 30 : 12;
        }
        if (a.name === 'whirl') {
            const g = ease(a.t / 0.35);
            pose(g, { sh: -1.4, elb: -0.1, shY: 0, out: 0.26, lean: 0.25, knee: 0.4, twist: 0 });
            this.cyawT = 0;
            this.cfloor = 0.55;
            this.phiK = 20;
            return 16;
        }
        if (a.name === 'bowl') {
            // Hefts the pillar crosswise over its head by the middle and hurls it down to roll.
            this.gripT = Ls / 2;
            this.cyawT = Math.PI / 2;
            this.phiT = Math.PI / 2;
            this.phiK = 10;
            if (a.t < a.rel) {
                const g = ease(a.t / (a.wind * 0.6));
                pose(g, { sh: -2.7, elb: -0.7, shY: 0, out: 0.35, lean: -0.25, knee: 0.35, twist: 0 });
                return 12;
            }
            const u = ease((a.t - a.rel) / 0.25) * (1 - ease((a.t - a.dur + 0.4) / 0.4));
            pose(u, { sh: -0.45, elb: -0.1, out: 0.35, lean: 1.0, knee: 0.7 });
            return 24;
        }
        if (this.club === 1 && a.name !== 'swipe') {
            armed(1);
        }
        return 0;
    }

    // Club moments on every client: the tear, the impacts and their cracks, the roll.
    clubBeats(a, beat, foot) {
        const C = CONFIG.hoardKing.club;
        const fx = Enemies.fx;
        const room = Enemies.room;
        const floorC = new THREE.Color(HK.floor);
        const mark = (o) => room && room.hk && HKPile.mark(room, Object.assign({ x: this.pos.x, y: this.pos.y + 0.02, z: this.pos.z, yaw: this.yaw, follow: this, color: HK.glow }, o));
        // The club hits the floor: cracks and chunks along the shaft, a big burst at the tip.
        const impact = (power) => {
            const fwdX = Math.sin(this.yaw);
            const fwdZ = Math.cos(this.yaw);
            const reach = C.slam.reach[1];
            for (let k = 0; k < 4; k++) {
                const d = 4 + (reach - 4) * k / 3;
                _hkv.set(this.pos.x + fwdX * d, this.pos.y + 0.05, this.pos.z + fwdZ * d);
                GroundFX.slam({ point: _hkv, radius: k === 3 ? C.slam.end * power : 3, color: floorC, glow: HK.glow, power: k === 3 ? 1 : 0.6 });
                fx.burst(_hkv, 10, HoardmaneKit.dust, 4, 0.9, { up: 0.7, grav: 1, drag: 2 });
            }
            HoardmaneKit.spill(_hkv, DETAIL.deathFx === 'simple' ? 3 : 8, 5, HM_BITS);
            Enemies.shake(1.6 * power);
            Sfx.at('boomHeavy', _hkv);
        };
        if (a.name === 'tear') {
            if (beat(1, 0)) {
                Enemies.shake(0.6);
                this.snd('growl');
            }
            if (beat(2, a.at)) {
                HKPile.tear(room, a.pillar, false);
                this.snd('tear');
                this.snd('grunt');
            }
            if (beat(4, a.at + 0.6)) {
                Enemies.shake(1.2);
                Sfx.at('boomHeavy', this.pos);
            }
            return true;
        }
        if (a.name === 'cslam') {
            if (beat(8, Math.max(0, a.wind - 0.3))) {
                this.snd('grunt');
                this.snd('swing');
            }
            if (beat(1, Math.max(0, a.wind - 0.45))) {
                mark({ kind: 'strip', r0: 2, r1: C.slam.reach[1], w: C.slam.width * 2, turn: true, dur: Math.min(a.wind, 0.45) + a.strike });
            }
            if (beat(2, a.wind + a.strike)) {
                impact(1);
            }
            return true;
        }
        if (a.name === 'tsunami') {
            if (beat(1, 0)) {
                Sfx.at('mortarHeavy', this.pos);
                this.snd('growl');
                if (Math.random() < 0.5) {
                    Sfx.clip('charge', this.pos, { reach: 2.5, gap: 5 });
                }
            }
            if (beat(2, a.wind + 0.12)) {
                impact(1.3);
            }
            return true;
        }
        if (a.name === 'slash') {
            if (beat(1, Math.max(0, a.wind - 0.35))) {
                mark({ kind: 'arc', a0: -C.slash.arc / 2, a1: C.slash.arc / 2, r0: 2, r1: C.slash.reach[1], dur: 0.35 + a.sweep * 0.5 });
            }
            if (beat(2, a.wind) || (a.n > 1 && beat(4, a.wind + a.sweep * (1 + C.slash.twice)))) {
                this.snd('grunt');
                this.snd('swing');
            }
            if (a.t > a.wind && a.t < HK.slashEnd(a) && this.clubG && Math.random() < 0.6) {
                _hkv.set(this.ctip.x, this.pos.y + 0.2, this.ctip.z);
                fx.burst(_hkv, 3, HoardmaneKit.dust, 5, 0.6, { up: 0.5, grav: 1, drag: 2 });
            }
            return true;
        }
        if (a.name === 'whirl') {
            if (beat(1, 0)) {
                mark({ kind: 'ring', r0: C.whirl.reach[0], r1: C.whirl.reach[1], dur: a.wind + 0.4 });
                this.snd('growl');
            }
            // A swing sound every half turn.
            if (this.whirlFor !== a) {
                this.whirlFor = a;
                this.whirlN = -1;
            }
            if (a.t > a.wind) {
                const n = Math.floor(HK.spinAt(a) / Math.PI);
                if (n > this.whirlN) {
                    this.whirlN = n;
                    this.snd('swing', this.clubG ? this.ctip : this.pos);
                }
            }
            if (a.t > a.wind && this.clubG && Math.random() < 0.7) {
                _hkv.set(this.ctip.x, this.pos.y + 0.2, this.ctip.z);
                fx.burst(_hkv, 3, HoardmaneKit.dust, 5, 0.7, { up: 0.5, grav: 1, drag: 2 });
            }
            return true;
        }
        if (a.name === 'bowl') {
            if (beat(1, Math.max(0, a.wind - 0.5))) {
                mark({ kind: 'strip', r0: 3, r1: 45, w: (CONFIG.hoardKing.pillars.height - CONFIG.hoardKing.pillars.stump) + 1, turn: true, dur: 0.5 });
            }
            if (beat(8, 0)) {
                this.snd('growl');
                Sfx.clip('charge', this.pos, { reach: 2.5, gap: 5 });
            }
            if (beat(2, a.rel)) {
                Sfx.at('mortarHeavy', this.pos);
                this.snd('grunt');
                Enemies.shake(1);
                _hkv.set(this.pos.x + Math.sin(this.yaw) * 4, this.pos.y + 0.1, this.pos.z + Math.cos(this.yaw) * 4);
                GroundFX.slam({ point: _hkv, radius: 5, color: floorC, glow: HK.glow, power: 0.8 });
            }
            if (a.dist && beat(4, a.rel + a.dist / C.bowl.speed)) {
                Enemies.shake(1.2);
                if (this.log) {
                    Sfx.at('boomHeavy', this.log.position);
                    this.snd('clatter', this.log.position);
                    HoardmaneKit.spill(this.log.position, DETAIL.deathFx === 'simple' ? 4 : 12, 5, HM_BITS);
                    fx.burst(this.log.position, 30, HoardmaneKit.dust, 5, 1.1, { up: 0.6, grav: 1, drag: 2 });
                }
            }
            return true;
        }
        if (a.name === 'lift') {
            if (beat(1, a.at)) {
                this.snd('grunt');
                Enemies.shake(0.5);
                fx.burst(foot, 16, HoardmaneKit.dust, 4, 0.9, { up: 0.6, grav: 1, drag: 2 });
            }
            return true;
        }
        return false;
    }

    // Trash tsunami (every client, from the action): a wall of junk rolling out from the club's
    // impact, high everywhere but its gaps (`a.gaps`, lateral offsets), which you jump through.
    tsunamiFx(dt) {
        const a = this.action;
        const T = CONFIG.hoardKing.club.tsunami;
        const on = !!a && a.name === 'tsunami' && !!a.from && a.t >= a.go && (a.t - a.go) * T.speed < a.dist;
        if (!on) {
            if (this.tsu) {
                this.dropTsunami();
            }
            return;
        }
        const room = Enemies.room && Enemies.room.group;
        if (!room) {
            return;
        }
        if (this.tsuFor !== a) {
            this.dropTsunami();
            this.tsuFor = a;
            const L = [];
            const cols = [0x3e6fa6, 0x2b2e30, 0x777247, 0xb08a5a, 0x8e3b20, 0x6e7a3a, 0x8e959b, 0x5b3f26, 0xe0b12a];
            const r = (x, y) => x + Math.random() * (y - x);
            for (let u = -T.width / 2; u <= T.width / 2; u += 0.85) {
                const gap = a.gaps.some(g => Math.abs(u - g) < T.gapW / 2);
                const h = gap ? T.low : T.high * r(0.85, 1.15);
                for (let y = 0; y < h;) {
                    const s = gap ? r(0.25, 0.4) : r(0.45, 0.9);
                    const lean = (y / Math.max(1, h)) * 0.9;
                    const kind = Math.random();
                    const geo = kind < 0.35 ? new THREE.BoxGeometry(s * 1.4, s, s) : kind < 0.6 ? new THREE.CylinderGeometry(s * 0.5, s * 0.5, s * 1.4, 7).rotateZ(r(0, 3)) :
                        new THREE.DodecahedronGeometry(s * 0.7, 0);
                    geo.rotateY(r(0, 3)).rotateX(r(-0.5, 0.5)).translate(u + r(-0.3, 0.3), y + s * 0.5, lean + r(-0.3, 0.3));
                    L.push([geo, cols[Math.floor(Math.random() * cols.length)]]);
                    y += s * 0.75;
                }
            }
            const m = new THREE.Mesh(HKPile.junk(L, null).geometry, HK.carMat());
            m.raycast = () => {};
            this.tsu = new THREE.Group();
            this.tsu.add(m);
            this.tsu.rotation.y = Math.atan2(a.dir.x, a.dir.z);
            room.add(this.tsu);
        }
        const s = (a.t - a.go) * T.speed;
        const x = a.from.x + a.dir.x * s;
        const z = a.from.z + a.dir.z * s;
        this.tsu.position.set(x, Enemies.floorAt(x, 3, z), z);
        // Tumbling: the junk churns as it rolls (and roars, the sound following the wall).
        this.tsu.children[0].position.y = 0.15 * Math.sin(a.t * 14);
        if ((this.tsuT -= dt) <= 0) {
            this.tsuT = 0.6;
            this.snd('junkWave', this.tsu.position);
        }
        const n = Math.min(8, Math.round(dt * 60 * DETAIL.particles));
        for (let i = 0; i < n; i++) {
            const off = (Math.random() - 0.5) * T.width;
            _hkv.set(x + a.dir.z * off, this.tsu.position.y + 0.4 + Math.random() * 2.5, z - a.dir.x * off);
            Enemies.fx.emit(_hkv.x, _hkv.y, _hkv.z, a.dir.x * T.speed * 0.8, 2 + Math.random() * 2, a.dir.z * T.speed * 0.8, HoardmaneKit.dust, 0.9, 2, 1.5);
        }
        if (Math.random() < dt * 6) {
            Enemies.shake(0.35, this.tsu.position);
        }
    }

    dropTsunami() {
        if (this.tsu) {
            if (this.tsu.parent) {
                this.tsu.parent.remove(this.tsu);
            }
            this.tsu.children[0].geometry.dispose();
            this.tsu = null;
        }
        this.tsuFor = null;
    }

    // Cosmetic moments of the King's own actions (every client).
    kingBeats(a, dt) {
        if (!a) {
            return;
        }
        if (a !== this.kFor) {
            this.kFor = a;
            this.kMask = 0;
        }
        const beat = (bit, at) => {
            if (!(this.kMask & bit) && a.t >= at) {
                this.kMask |= bit;
                return true;
            }
            return false;
        };
        const fx = Enemies.fx;
        const foot = _hkv2.set(this.pos.x, this.pos.y + 0.1, this.pos.z);
        if (a.name === 'intro') {
            const I = CONFIG.hoardKing.intro;
            if (beat(1, 0)) {
                BossCam.play(this, Object.assign({}, I, {
                    start: Math.PI * 2 - I.spin,
                    action: 'intro',
                    shake: t => (t > 3.4 ? 1.6 * Math.max(0, 1 - (t - 3.4) / 1.6) : 0)
                }));
            }
            // Chest pounding: a thud each time a fist lands.
            for (let k = 0; k < 8; k++) {
                if (beat(2 << k, 1.0 + (k + 0.5) / 3.4)) {
                    Enemies.shake(0.3, this.pos);
                    Sfx.at('boom', this.pos);
                    const at = this.j.spine.getWorldPosition(_hkv);
                    at.y += 1.5;
                    fx.burst(at, 8, HoardmaneKit.dust, 2.5, 0.8, { up: 0.4, grav: 0.5, drag: 2 });
                }
            }
            // The roar (the recording's loud part starts 0.5 s in, so it lands with the shake).
            if (beat(2048, 2.9)) {
                this.roarSound(a);
            }
            if (beat(1024, 3.4)) {
                Enemies.shake(1.6);
                Sfx.at('boomHeavy', this.pos);
                for (let i = 0; i < 8; i++) {
                    HKPile.spillAt(1 + Math.random() * 4, 2);
                }
            }
        } else if (a.name === 'roar' && a.wake && beat(8, 0.25)) {
            Enemies.shake(CONFIG.hoardKing.roarShake);
            Sfx.at('boomHeavy', this.pos);
            for (let i = 0; i < 6; i++) {
                HKPile.spillAt(1 + Math.random() * 3, 2);
            }
        } else if (a.name === 'smash') {
            // Fists come down on the pile: a thud each time, a big one at the hit.
            if (a.kind === 'wreck' || a.kind === 'barrage') {
                // Throws: a grunt and a shove of dust at each release, no ground slam.
                if (beat(16, 0)) {
                    this.snd('growl');
                    if (Math.random() < (a.kind === 'wreck' ? 0.5 : 0.3)) {
                        Sfx.clip('charge', this.pos, { reach: 2.5, gap: 5 });
                    }
                }
                if (beat(1, a.wind)) {
                    Enemies.shake(a.kind === 'wreck' ? 0.9 : 0.4);
                    Sfx.at('mortarHeavy', this.pos);
                    this.snd('grunt');
                    this.snd('whoosh', this.j.arms[1].hold.getWorldPosition(_hkv));
                }
            } else {
                // Slams: a grunt as the fists go up.
                if (beat(16, Math.max(0, a.wind - 0.35))) {
                    this.snd('grunt');
                }
                if (beat(1, a.wind)) {
                    GroundFX.slam({ point: foot, radius: a.kind === 'slam' ? 9.5 : 6, color: new THREE.Color(HK.floor), glow: HK.glow, power: 1 });
                    Enemies.shake(a.kind === 'slam' ? 1.1 : 0.8);
                    Sfx.at('boomHeavy', this.pos);
                    fx.burst(foot, 30, HoardmaneKit.dust, 4, 1, { up: 0.6, grav: 1, drag: 2 });
                }
            }
            if (a.kind === 'avalanche' && (beat(2, a.wind + 0.45) || beat(4, a.wind + 0.9))) {
                Enemies.shake(0.5);
                fx.burst(foot, 14, HoardmaneKit.dust, 3, 0.8, { up: 0.5, grav: 1, drag: 2 });
            }
        } else if (a.name === 'stagger' && beat(1, 0.05)) {
            fx.burst(foot, 30, HoardmaneKit.dust, 4, 1.1, { up: 0.6, grav: 1, drag: 2 });
            Enemies.shake(1);
            this.snd('growl');
        } else if (a.name === 'rush' && beat(1, 0)) {
            // Bull rush: the charge sting and a growl as it breaks into a run.
            Sfx.clip('charge', this.pos, { reach: 2.5, gap: 5 });
            this.snd('growl');
        } else if (a.name === 'skid' && beat(1, 0)) {
            this.snd('skid');
        } else if (a.name === 'dazed' && beat(1, 0)) {
            // It ran into a wall.
            Sfx.at('boom', this.pos, 2);
            this.snd('growl');
        } else if (this.clubBeats(a, beat, foot)) {
            // (club moves)
        } else if (a.name === 'quake' && beat(1, 0)) {
            const R = CONFIG.hoardKing[a.cfg || 'pound'];
            const at = a.at || foot;
            GroundFX.slam({ point: a.cfg === 'wave' ? foot : at, radius: a.cfg === 'wave' ? 6 : 9.5, color: new THREE.Color(HK.floor), glow: HK.glow, power: 1 });
            Enemies.shake(1.4);
            Sfx.at('boomHeavy', at);
        }
    }

    // Poses for its own actions (on top of the Hoardmane's).
    extraPose(P, a, now, rate) {
        if (!a) {
            return rate;
        }
        const ease = hmEase;
        if (a.name === 'smash' && a.kind === 'barrage' && a.t > a.wind) {
            // Hurling junk from alternating fists: one comes over from high behind, the other reloads.
            const B = CONFIG.hoardKing.barrage;
            const q = (a.t - a.wind) / B.gap;
            const k = Math.floor(q);
            const u = q - k;
            const back = ease((a.t - a.dur + 0.4) / 0.4);
            for (let i = 0; i < 2; i++) {
                const throwing = k % 2 === i;
                const s = throwing ? hmLerp(-2.8, -0.7, ease(Math.min(1, u * 1.8))) : hmLerp(-0.7, -2.6, ease(u));
                P.sh[i] = hmLerp(s, P.sh[i], back);
                P.elb[i] = hmLerp(throwing ? -0.15 : -0.6, P.elb[i], back);
                P.grip[i] = 1;
            }
            P.twist = hmLerp((k % 2 ? 0.3 : -0.3) * (1 - u), P.twist, back);
            P.lean = hmLerp(0.35, P.lean, back);
            return 22;
        }
        if (a.name === 'smash') {
            // Both fists raised high, then brought down on the pile (pounding on for an avalanche).
            const up = ease(a.t / Math.max(0.1, a.wind * 0.8));
            const down = ease((a.t - a.wind + 0.12) / 0.12);
            const after = a.kind === 'avalanche' ? Math.max(0, Math.sin((a.t - a.wind) * 7)) * (a.t > a.wind ? 1 : 0) : 0;
            const back = ease((a.t - a.dur + 0.4) / 0.4);
            for (let i = 0; i < 2; i++) {
                const sg = i ? -1 : 1;
                const raised = hmLerp(P.sh[i], -2.7, up);
                P.sh[i] = hmLerp(hmLerp(raised, -0.85 - 0.9 * after, down), P.sh[i], back);
                P.shOut[i] = hmLerp(P.shOut[i], sg * 0.32, up * (1 - back));
                P.elb[i] = hmLerp(P.elb[i], down > 0 ? -0.15 : -0.5, up * (1 - back));
                P.grip[i] = 1;
            }
            P.lean = hmLerp(P.lean, down > 0 ? 0.85 : 0.05, up * (1 - back));
            return down > 0 && down < 1 ? 30 : 12;
        }
        if (a.name === 'intro') {
            // Rises, beats its chest with alternate fists, then throws its arms wide and roars.
            const t = a.t;
            if (t < 1.0) {
                return rate;
            }
            if (t < 3.4) {
                const p = (t - 1.0) * 3.4;
                const k = Math.floor(p);
                const u = p - k;
                const hit = Math.sin(Math.min(1, u * 1.6) * Math.PI);
                for (let i = 0; i < 2; i++) {
                    const mine = k % 2 === i;
                    P.sh[i] = mine ? -1.25 - 0.25 * hit : -0.9;
                    P.elb[i] = mine ? -1.0 - 1.1 * hit : -1.2;
                    P.shOut[i] = (i ? 1 : -1) * (mine ? 0.35 : 0.1);
                    P.grip[i] = 1;
                }
                P.lean = -0.18 + 0.05 * Math.sin(p * Math.PI);
                P.twist = (k % 2 ? -0.12 : 0.12);
                return 20;
            }
            const g = hmEase((t - 3.4) / 0.35);
            const tremble = 0.04 * Math.sin(t * 40);
            for (let i = 0; i < 2; i++) {
                P.sh[i] = hmLerp(P.sh[i], -2.3 + tremble, g);
                P.elb[i] = hmLerp(P.elb[i], -0.35, g);
                P.shOut[i] = hmLerp(P.shOut[i], (i ? -1 : 1) * 0.95, g);
                P.grip[i] = 0.2;
            }
            P.lean = hmLerp(P.lean, -0.4, g);
            P.roll = tremble;
            return 14;
        }
        const club = this.clubPose(P, a, now);
        if (club) {
            return club;
        }
        if (a.name === 'stagger' || a.name === 'dazed') {
            // Reeling: rocking back, arms limp, swaying.
            const g = ease(a.t / 0.25) * (1 - ease((a.t - a.dur + 0.5) / 0.5));
            P.lean = hmLerp(P.lean, -0.05 + 0.08 * Math.sin(now * 2.3), g);
            P.twist = hmLerp(P.twist, 0.28 * Math.sin(now * 1.7), g);
            P.roll = hmLerp(P.roll, 0.1 * Math.sin(now * 2.9), g);
            for (let i = 0; i < 2; i++) {
                P.sh[i] = hmLerp(P.sh[i], 0.05, g);
                P.elb[i] = hmLerp(P.elb[i], -0.1, g);
                P.grip[i] = hmLerp(P.grip[i], 0.15, g);
            }
            return 6;
        }
        if (a.name === 'pound') {
            for (let i = 0; i < 2; i++) {
                P.sh[i] = -2.6;
                P.elb[i] = -0.35;
                P.grip[i] = 1;
            }
            P.lean = 0.1;
            return 14;
        }
        if (a.name === 'quake') {
            const g = 1 - ease((a.t - 0.35) / 0.4);
            for (let i = 0; i < 2; i++) {
                P.sh[i] = hmLerp(P.sh[i], -0.5, g);
                P.elb[i] = hmLerp(P.elb[i], -0.05, g);
                P.grip[i] = 1;
            }
            P.lean = hmLerp(P.lean, 0.95, g);
            return 26;
        }
        return rate;
    }

    debugText(now) {
        const F = this.floorK();
        const c = this.atkAt;
        const left = (t) => Math.max(0, t - Enemies.time).toFixed(1);
        const sup = Enemies.list.filter(o => o.type === 'hk-support' && !o.dead).length;
        return `HOARD KING  phase ${this.bphase}  pile stage ${this.stage}  floor ${Math.round(F * 100)}%` +
            `${this.bphase === 2 && this.podAlive ? '  [REGEN]' : ''}  supports ${sup}  pods ${this.podAlive}\n` +
            `next: avalanche ${left(c.avalanche)}s  barrage ${left(c.barrage)}s  wreck ${left(c.wreck)}s  wave ${left(c.wave)}s  slam ${left(c.slam)}s  any ${left(c.any)}s\n` +
            `phase 3: club ${['none', 'in hand', 'lying'][this.club]}  pillar ${this.pillar}  next club move ${c.club === Infinity ? '-' : left(c.club)}s  tsunami ${left(c.tsunami || 0)}s  pound ${left(c.pound)}s  rush ${left(c.rush)}s\n` +
            super.debugText(now).replace('HOARDMANE', 'KING');
    }
}

class HoardKingMind extends HoardmaneMind {
    // Asleep it only wakes for a player close by or on its pile (or a hit, through onHurt / prop).
    sense(e, now) {
        if (e.engaged) {
            super.sense(e, now);
            return;
        }
        const C = CONFIG.hoardKing;
        for (const T of Enemies.targets) {
            const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z);
            const pile = this.onPile(T);
            if (d < C.wakeRange || pile) {
                e.target = T;
                this.engage(e, now, pile ? 'someone climbed its hoard' : 'someone came too close');
                return;
            }
        }
        e.thought = 'asleep on its hoard';
    }

    hear(e, n, now) {
        if (e.engaged) {
            super.hear(e, n, now);
        }
    }

    onPile(T) {
        const P = CONFIG.hoardKing.pile;
        const hk = Enemies.room && Enemies.room.hk;
        const rim = hk && hk.rim ? hk.rim(Math.atan2(T.pos.z - P.z, T.pos.x)) : P.radius;
        return T.pos.y > 0.3 && Math.hypot(T.pos.x, T.pos.z - P.z) < rim * 1.05;
    }

    idle(e) {
        e.stop();
        e.crouchTarget = 1;
        e.intent = 'sleep';
    }

    engage(e, now, why) {
        if (e.engaged) {
            return;
        }
        super.engage(e, now, why);
        if (e.bphase === 0) {
            const C = CONFIG.hoardKing;
            e.enterPhase(1, 0, -1, 0, false);
            e.immuneT = now + C.wakeTime;
            e.action = { name: 'intro', t: 0, dur: C.intro.dur, lock: true, wake: 1 };
            e.intent = 'throne';
            e.thought = 'THE KING WAKES';
            e.digT = C.wakeTime + 1.5;
            e.atkAt.avalanche = now + C.wakeTime + 5;
            e.atkAt.slam = now + C.wakeTime + 1;
        }
    }

    onHurt(e, hit, now) {
        if (e.bphase === 0 && hit.by) {
            e.target = hit.by;
        }
        super.onHurt(e, hit, now);
        // Shooting its pack does not spin it round on the throne the way it does the Hoardmane.
        if (e.bphase < 4) {
            e.panicT = 0;
        }
    }

    // Supports and mounds report in here (host).
    prop(e, kind, p, now) {
        const C = CONFIG.hoardKing;
        if (kind === 'hurt') {
            if (!e.engaged) {
                if (p.hitBy && Enemies.targets.includes(p.hitBy)) {
                    e.target = p.hitBy;
                }
                this.engage(e, now, 'its hoard was disturbed');
            }
            return;
        }
        if (p.kind === 'mound' && e.bphase === 2) {
            // A healing pod burst: Caplings spill out; the last one ends the phase.
            const n = C.decoyCaplings[0] + Math.floor(Rng.ai() * (C.decoyCaplings[1] - C.decoyCaplings[0] + 1));
            let first = null;
            for (let k = 0; k < n; k++) {
                const a = Rng.ai() * Math.PI * 2;
                const c = Enemies.spawnLive('capling', p.pos.x + Math.cos(a) * 2.6, p.pos.y, p.pos.z + Math.sin(a) * 2.6);
                first = first || c;
            }
            if (first && first.mind && first.mind.engage) {
                first.mind.engage(first, now, 'burst out of a healing pod');
            }
            const left = Enemies.list.filter(o => o.type === 'hk-mound' && !o.dead).length;
            e.thought = left ? `a pod burst - ${left} still feeding it` : 'its last pod burst!';
            if (!left) {
                this.collapse2(e, now);
            }
        }
    }

    supportsLeft() {
        return Enemies.list.filter(o => o.type === 'hk-support' && !o.dead).length;
    }

    collapse1(e, now) {
        const C = CONFIG.hoardKing;
        e.hp = Math.min(e.hp, e.maxHp * C.floors[0]);
        this.dropHeld(e);
        e.enterPhase(2, 1, -1, 0, false);
        e.rainT = 3;
        for (const o of Enemies.list) {
            if (o.type === 'hk-mound') {
                o.immune = false;
            }
        }
        e.action = { name: 'stagger', t: 0, dur: C.stagger, lock: true };
        e.intent = 'throne';
        e.thought = 'its hoard gives way!';
        e.digT = C.stagger + 1.5;
        e.atkAt.avalanche = now + C.stagger + 4;
        e.atkAt.slam = now + C.stagger + 1;
    }

    // Every pod burst: phase 3, the Falling. It reels, then brings the ceiling down: the chains
    // lower and trash rains until it is beaten down to `floors[2]`.
    collapse2(e, now) {
        const C = CONFIG.hoardKing;
        e.hp = Math.min(e.hp, e.maxHp * C.floors[1]);
        this.dropHeld(e);
        e.enterPhase(3, 1, -1, 1, false);
        e.action = { name: 'stagger', t: 0, dur: 2.5, lock: true };
        e.thought = 'its pods are gone - it roars at the ceiling';
        e.rainT = 3;
        e.atkAt.avalanche = now + 6;
        e.atkAt.slam = now + 3;
    }

    // Phase 4, the Ruin: the whole pile comes down, its backpack rips, berserk on foot.
    collapse3(e, now) {
        const C = CONFIG.hoardKing;
        e.hp = Math.min(e.hp, e.maxHp * C.floors[2]);
        this.dropHeld(e);
        e.packLocked = false;
        e.action = null;
        e.enterPhase(4, 2, e.heartMound, 1, false);
        e.fixed = false;
        e.rip(new THREE.Vector3(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)), false);
        e.atkAt.pound = now + 5;
        e.atkAt.rush = now + 8;
    }

    think(e, now) {
        if (!e.engaged || !e.target) {
            return;
        }
        if (e.bphase >= 4) {
            this.nearest(e, now);
            e.lostT = e.seesPlayer ? 0 : e.lostT + this.cfg.thinkEvery;
            return;
        }
        // On its throne: it never walks, never runs, only turns and fights.
        e.goalSet = false;
        e.fleeing = false;
        e.lostT = e.seesPlayer ? 0 : e.lostT + this.cfg.thinkEvery;
        if (!(e.action && e.action.lock)) {
            e.intent = 'throne';
            e.thought = e.bphase === 2 ? 'fed by its pods' : e.bphase === 3 ? 'bringing the ceiling down' : 'enthroned, watching';
        }
    }

    act(e, dt, now) {
        const C = CONFIG.hoardKing;
        if (e.bphase === 2) {
            const pods = Enemies.list.filter(o => o.type === 'hk-mound' && !o.dead).length;
            e.hp = Math.min(e.maxHp, e.hp + e.maxHp * C.regen * pods / 4 * dt);
        }
        this.rainDue(e, now);
        if (e.bphase === 3) {
            if (e.engaged && (e.rainT -= dt) <= 0) {
                e.rainT = C.rain.every[0] + Rng.ai() * (C.rain.every[1] - C.rain.every[0]);
                this.rain(e, now);
            }
            // Brought down to the last floor: the pile gives way for good and it goes berserk.
            if (e.hp <= e.maxHp * C.floors[2] + 0.5 && !(e.action && e.action.lock)) {
                this.collapse3(e, now);
                return;
            }
        }
        if (e.bphase === 1 && e.engaged && (e.hp <= e.maxHp * C.floors[0] + 0.5 || this.supportsLeft() === 0) &&
            !(e.action && e.action.wake)) {
            this.collapse1(e, now);
            return;
        }
        // The backhand may cut into its digging and throwing (as the Hoardmane's does), never into
        // its own big moves or the wake-up.
        const a = e.action;
        const own = !!a && (HK.locked.includes(a.name) || !!a.wake);
        if (!own && !(e.bphase >= 4 && e.club === 1) && this.trySwipe(e, now)) {
            return;
        }
        if (a && this.runAction(e, a, dt, now)) {
            return;
        }
        if (!e.engaged || !e.target) {
            this.idle(e);
            return;
        }
        if (e.bphase >= 4) {
            this.act3(e, dt, now);
            return;
        }
        this.move(e, now);
        if (this.attack12(e, now)) {
            return;
        }
        const T = e.target;
        e.digT -= dt;
        if (e.digT <= 0 && e.mem.known(T) && e.mem.age(T, now) < this.cfg.digMemory) {
            this.startDig(e, now);
        }
    }

    // Seated attacks: the Throne Slam for anyone up on the pile, the Trash Avalanche now and then.
    attack12(e, now) {
        const C = CONFIG.hoardKing;
        if (now >= e.atkAt.slam && Enemies.targets.some(T => this.onPile(T))) {
            e.action = { name: 'smash', t: 0, dur: C.slam.dur, wind: C.slam.wind, kind: 'slam', lock: true };
            e.atkAt.slam = now + C.slam.every;
            e.intent = 'throne';
            e.thought = 'THRONE SLAM - off my hoard!';
            return true;
        }
        if (now < (e.atkAt.any || 0)) {
            return false;
        }
        const pace = (C.pace[0] + Rng.ai() * (C.pace[1] - C.pace[0])) * (e.bphase >= 2 ? C.pace2 : 1);
        if (now >= (e.atkAt.barrage || 0) && e.mem.known(e.target) && Rng.ai() < 0.6) {
            const B = C.barrage;
            const n = B.count[0] + Math.floor(Rng.ai() * (B.count[1] - B.count[0] + 1));
            e.action = { name: 'smash', t: 0, dur: B.wind + n * B.gap + 0.6, wind: B.wind, kind: 'barrage', n, lock: true };
            e.atkAt.barrage = now + B.every[0] + Rng.ai() * (B.every[1] - B.every[0]);
            e.atkAt.any = now + e.action.dur + pace;
            e.thought = 'BARRAGE of junk';
            return true;
        }
        if (now >= (e.atkAt.wreck || 0) && e.seesPlayer && Rng.ai() < 0.5) {
            const W = C.wreck;
            e.action = { name: 'smash', t: 0, dur: W.wind + 0.7, wind: W.wind, kind: 'wreck', lock: true };
            e.atkAt.wreck = now + W.every[0] + Rng.ai() * (W.every[1] - W.every[0]);
            e.atkAt.any = now + e.action.dur + pace;
            e.thought = 'hauling a WRECK overhead';
            return true;
        }
        if (now >= (e.atkAt.wave || 0) && Rng.ai() < 0.5) {
            const W = C.wave;
            e.action = { name: 'smash', t: 0, dur: W.wind + 0.3, wind: W.wind, kind: 'wave', lock: true };
            e.atkAt.wave = now + W.every[0] + Rng.ai() * (W.every[1] - W.every[0]);
            e.atkAt.any = now + W.wind + W.range / W.speed + pace;
            e.thought = 'SHOCKWAVE - jump it';
            return true;
        }
        if (now >= e.atkAt.avalanche && e.mem.known(e.target)) {
            e.atkAt.any = now + C.avalanche.dur + pace;
            const A = C.avalanche;
            const n = A.count[0] + Math.floor(Rng.ai() * (A.count[1] - A.count[0] + 1));
            e.action = { name: 'smash', t: 0, dur: A.dur, wind: A.wind, kind: 'avalanche', n, lock: true };
            e.atkAt.avalanche = now + A.every[0] + Rng.ai() * (A.every[1] - A.every[0]);
            e.intent = 'throne';
            e.thought = 'pounding its hoard - avalanche!';
            return true;
        }
        return false;
    }

    // On foot: the Bull Rush at range, the Ground Pound closer in.
    // `only`: 'rush' or 'pound' to allow just that one (the Ruin's move mix picks which).
    attack3(e, now, only) {
        const C = CONFIG.hoardKing;
        const T = e.target;
        if (!T || e.action) {
            return false;
        }
        const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z);
        if (only !== 'pound' && now >= e.atkAt.rush && d > 9 && d < C.rush.max && e.seesPlayer) {
            e.action = { name: 'paw', t: 0, dur: C.rush.paw, lock: true };
            e.atkAt.rush = now + C.rush.every[0] + Rng.ai() * (C.rush.every[1] - C.rush.every[0]);
            e.atkAt.pound = Math.max(e.atkAt.pound, now + 3);
            e.stop();
            e.face(T.pos.x, T.pos.z);
            e.intent = 'charge';
            e.thought = 'pawing the ground...';
            return true;
        }
        if (only !== 'rush' && now >= e.atkAt.pound && d > 4 && d < 17 && e.onGround) {
            const P = this.predict(T, 0.9, _hkv);
            e.leap(P.x, Enemies.floorAt(P.x, T.pos.y + 0.5, P.z), P.z, e.pos.y + 4.5, 'pound');
            e.action.lock = true;
            e.pounding = true;
            e.atkAt.pound = now + C.pound.every[0] + Rng.ai() * (C.pound.every[1] - C.pound.every[0]);
            e.thought = 'GROUND POUND';
            return true;
        }
        return false;
    }

    runAction(e, a, dt, now) {
        const C = CONFIG.hoardKing;
        const T = e.target;
        switch (a.name) {
            case 'intro':
                e.stop();
                e.crouchTarget = 1 - hmEase(a.t / 1.0);
                if (T && a.t < 1.2) {
                    e.face(T.pos.x, T.pos.z);
                }
                if (a.t >= a.dur) {
                    e.crouchTarget = 0;
                    e.action = null;
                }
                return true;
            case 'rise':
                if (!a.wake) {
                    break;
                }
                e.stop();
                e.crouchTarget = 1 - hmEase(a.t / a.dur);
                if (a.t >= a.dur) {
                    e.crouchTarget = 0;
                    e.action = { name: 'roar', t: 0, dur: C.wakeTime - a.dur, lock: true, wake: 1 };
                }
                return true;
            case 'smash':
                e.stop();
                if (T && a.t < a.wind) {
                    e.face(T.pos.x, T.pos.z);
                }
                if (!a.sent && a.t >= a.wind) {
                    a.sent = true;
                    if (a.kind === 'slam') {
                        this.throneSlam(e);
                    } else if (a.kind === 'wave') {
                        this.quake(e, now, 'wave');
                        return true;
                    } else if (a.kind === 'avalanche') {
                        this.avalanche(e, a, now);
                    } else if (a.kind === 'wreck' && T) {
                        this.wreckThrow(e, T);
                    }
                }
                if (a.kind === 'barrage' && T && a.t >= a.wind) {
                    this.barrage(e, a, now);
                }
                if (a.t >= a.dur) {
                    e.action = null;
                }
                return true;
            case 'stagger':
            case 'skid':
                e.stop();
                if (a.t >= a.dur) {
                    e.action = null;
                }
                return true;
            case 'paw':
                e.stop();
                if (T && a.t < a.dur * 0.8) {
                    e.turnRate = this.def.move.turn * 4;
                    e.face(T.pos.x, T.pos.z);
                }
                if (a.t >= a.dur) {
                    e.turnRate = this.def.move.turn;
                    this.charge(e);
                }
                return true;
            case 'rush':
                this.rushStep(e, a, dt, now);
                return true;
            case 'dazed':
                e.stop();
                if (a.t >= a.dur) {
                    e.action = null;
                }
                return true;
            case 'pound':
                return true;
            case 'cslam':
            case 'slash':
            case 'whirl':
            case 'bowl':
            case 'tear':
            case 'lift':
            case 'tsunami':
                this.clubStep(e, a, dt, now);
                return true;
            case 'quake':
                e.stop();
                this.quakeStep(e, a);
                if (a.t >= a.dur) {
                    e.action = null;
                }
                return true;
        }
        return super.runAction(e, a, dt, now);
    }

    // Phase 3: no club, go and tear a pillar off; club lying, go and pick it up; club in hand, fight.
    act3(e, dt, now) {
        const C = CONFIG.hoardKing.club;
        const T = e.target;
        const hk = Enemies.room && Enemies.room.hk;
        e.turnRate = this.def.move.turn * this.cfg.rageTurn;
        e.accel = e.decel = this.cfg.fleeAccel;
        e.intent = 'rage';
        if (!hk || !hk.pillars.length) {
            this.hunt(e, now);
            return;
        }
        if (e.club === 0) {
            let best = -1;
            let bd = Infinity;
            hk.pillars.forEach((p, i) => {
                const d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z);
                if (!p.torn && d < bd) {
                    bd = d;
                    best = i;
                }
            });
            if (best < 0) {
                this.hunt(e, now);
                return;
            }
            const p = hk.pillars[best];
            const sx = p.x - Math.sign(p.x) * (CONFIG.hoardKing.pillars.radius + e.radius + 0.6);
            e.thought = 'tearing a pillar loose!';
            this.goAndDo(e, sx, p.z, p.x, p.z, now, () => {
                e.action = { name: 'tear', t: 0, dur: C.tear, at: C.tearAt, pillar: best, lock: true };
                e.pillar = best;
            });
            return;
        }
        if (e.club === 2) {
            const L = e.lie;
            e.thought = 'fetching its club';
            this.goAndDo(e, L.x - Math.sin(L.yaw) * (e.radius + 1.6), L.z - Math.cos(L.yaw) * (e.radius + 1.6), L.x, L.z, now, () => {
                e.action = { name: 'lift', t: 0, dur: C.lift, at: C.liftAt, lock: true };
            }, 3.5);
            return;
        }
        if (!T) {
            return;
        }
        const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z);
        if (now >= e.atkAt.club) {
            const pick = this.pickClub(e, d, now);
            if (pick === 'pound' || pick === 'rush') {
                if (this.attack3(e, now, pick)) {
                    this.noteClub(e, pick);
                    e.atkAt.club = now + 1.5;
                    return;
                }
            } else if (pick) {
                this.noteClub(e, pick);
                this.club(e, pick, now);
                return;
            }
        }
        if (d > C.keep) {
            e.walkTo(T.pos.x, T.pos.z, (this.def.tune || CONFIG.hoardmane).enrageSpeed, now);
        } else {
            e.stop();
            e.face(T.pos.x, T.pos.z);
        }
    }

    // The Ruin's move mix: every move it can use at this range gets a weight (`club.mix`), the last
    // moves are made less likely (`club.repeat`), then one is drawn. Null: nothing fits, walk closer.
    pickClub(e, d, now) {
        const C = CONFIG.hoardKing;
        const W = C.club.mix;
        const T = e.target;
        const sees = e.seesPlayer;
        const opts = [];
        const add = (name, w) => {
            if (w > 0) {
                opts.push([name, w]);
            }
        };
        if (now >= (e.atkAt.tsunami || 0) && d > 8 && d < 34) {
            add('tsunami', W.tsunami);
        }
        if (d < 15) {
            add('slash', W.slash * (d < 6 ? 1.6 : 1));
        }
        if (d < 26) {
            add('whirl', W.whirl * (d > 15 ? 1.5 : 1));
        }
        if (d > 2.5 && d < 16) {
            add('cslam', W.cslam);
        }
        if (d > 11 && sees) {
            add('bowl', W.bowl * (d > 26 ? 2 : 1));
        }
        if (now >= e.atkAt.pound && d > 4 && d < 17 && e.onGround) {
            add('pound', W.pound);
        }
        if (now >= e.atkAt.rush && d > 9 && d < C.rush.max && sees && T) {
            add('rush', W.rush);
        }
        const hist = e.clubHist || [];
        let sum = 0;
        for (const o of opts) {
            hist.forEach((h, i) => {
                if (h === o[0]) {
                    o[1] *= C.club.repeat[i] !== undefined ? C.club.repeat[i] : 1;
                }
            });
            sum += o[1];
        }
        let r = Rng.ai() * sum;
        for (const [name, w] of opts) {
            r -= w;
            if (r < 0) {
                return name;
            }
        }
        return null;
    }

    noteClub(e, name) {
        // The whirl always ends in a slam, so that slam counts as its last move too.
        const done = name === 'whirl' ? ['cslam', 'whirl'] : [name];
        e.clubHist = [...done, ...(e.clubHist || [])].slice(0, CONFIG.hoardKing.club.repeat.length);
    }

    // Walk to (x, z), then face (fx, fz) and start `go` once turned.
    goAndDo(e, x, z, fx, fz, now, go, near = 1.5) {
        if (e.goKey !== `${x.toFixed(1)},${z.toFixed(1)}`) {
            e.goKey = `${x.toFixed(1)},${z.toFixed(1)}`;
            e.goSince = now;
        }
        const d = Math.hypot(x - e.pos.x, z - e.pos.z);
        if (d > near && now - e.goSince < 12) {
            e.walkTo(x, z, (this.def.tune || CONFIG.hoardmane).enrageSpeed, now);
            return;
        }
        e.stop();
        e.face(fx, fz);
        if (Math.abs(wrapAngle(e.faceYaw - e.yaw)) < 0.3) {
            go();
        }
    }

    club(e, name, now) {
        const C = CONFIG.hoardKing.club;
        const T = e.target;
        e.stop();
        e.face(T.pos.x, T.pos.z);
        e.hitsAt = {};
        e.cPrev = null;
        if (name === 'cslam') {
            const S = C.slam;
            e.action = { name, t: 0, wind: S.wind, strike: S.strike, dur: S.wind + S.strike + S.recover, lock: true };
            e.thought = 'CLUB SLAM - step aside';
        } else if (name === 'slash') {
            const S = C.slash;
            const n = Rng.ai() < 0.5 ? 2 : 1;
            e.action = { name, t: 0, wind: S.wind, sweep: S.sweep, n, lock: true };
            e.action.dur = HK.slashEnd(e.action) + S.recover;
            e.thought = n > 1 ? 'DOUBLE SLASH - jump, then jump again' : 'SWEEPING SLASH - jump it';
        } else if (name === 'whirl') {
            const S = C.whirl;
            e.action = { name, t: 0, wind: S.wind, spin: S.spin, turns: S.turns, dur: S.wind + S.spin, lock: true };
            e.thought = 'WHIRLWIND - jump the club';
        } else if (name === 'tsunami') {
            const S = C.tsunami;
            const fx = Math.sin(e.yaw);
            const fz = Math.cos(e.yaw);
            const from = new THREE.Vector3(e.pos.x + fx * 5, e.pos.y, e.pos.z + fz * 5);
            // How far it rolls before it leaves the floor.
            const R = CONFIG.hoardKing.room;
            let dist = 0;
            while (dist < S.range && Math.abs(from.x + fx * dist) < R.width / 2 - 1 && Math.abs(from.z + fz * dist) < R.length / 2 - 1) {
                dist += 0.5;
            }
            // Gaps: one near where the target stands now (sideways), the rest anywhere.
            const gaps = [];
            for (let k = 0; k < S.gaps; k++) {
                let g = (Rng.ai() - 0.5) * (S.width - S.gapW);
                if (k === 0) {
                    const lat = (T.pos.x - from.x) * fz - (T.pos.z - from.z) * fx;
                    g = clampN(lat + (Rng.ai() < 0.5 ? -1 : 1) * (6 + Rng.ai() * 6), -(S.width - S.gapW) / 2, (S.width - S.gapW) / 2);
                }
                gaps.push(Math.round(g * 10) / 10);
            }
            e.action = { name, t: 0, wind: S.wind, go: S.wind + 0.12, from, dir: new THREE.Vector3(fx, 0, fz), dist, gaps, lock: true };
            e.action.dur = e.action.go + dist / S.speed + 0.4;
            e.atkAt.tsunami = now + S.every[0] + Rng.ai() * (S.every[1] - S.every[0]);
            e.thought = 'TRASH TSUNAMI - find a gap and jump';
        } else {
            const S = C.bowl;
            e.action = { name: 'bowl', t: 0, wind: S.wind, rel: S.wind, dur: S.wind + 6, lock: true };
            e.thought = 'BOWLING the pillar';
        }
        e.atkAt.club = Infinity;
    }

    // Host side of the club moves: when each one hits, and who.
    clubStep(e, a, dt, now) {
        const C = CONFIG.hoardKing.club;
        const T = e.target;
        const fwdX = Math.sin(e.yaw);
        const fwdZ = Math.cos(e.yaw);
        const hurt = (P, dmg, knock, dx, dz) => {
            const dir = new THREE.Vector3(dx, 0, dz);
            if (dir.lengthSq() < 1e-4) {
                dir.set(fwdX, 0, fwdZ);
            }
            dir.normalize();
            Players.hurt(P, dmg, { from: e.pos, dir, knock, stun: 0.4, push: 5, shake: 1.2, by: e.id });
        };
        const air = P => P.pos.y - Enemies.floorAt(P.pos.x, P.pos.y + 0.3, P.pos.z);
        const done = () => {
            if (a.t >= a.dur) {
                e.action = null;
                e.atkAt.club = now + C.every[0] + Rng.ai() * (C.every[1] - C.every[0]);
            }
        };
        // Faces where the target will be when the blow lands (harder to sidestep late).
        const track = (until, land) => {
            if (T && a.t < until) {
                const P = this.predict(T, Math.max(0, land - a.t), _hkv);
                e.face(P.x, P.z);
            }
        };
        // Did the club's bearing sweep across this player since last frame?
        const swept = (P, prev, cur) => {
            const b = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
            const span = cur - prev;
            const off = wrapAngle(b - prev);
            return span >= 0 ? off >= 0 && off <= span : off <= 0 && off >= span;
        };
        if (a.name === 'cslam') {
            const S = C.slam;
            track(a.wind * S.track, a.wind + a.strike);
            if (!e.hitsAt.slam && a.t >= a.wind + a.strike) {
                e.hitsAt.slam = 1;
                for (const P of Enemies.targets) {
                    const dx = P.pos.x - e.pos.x;
                    const dz = P.pos.z - e.pos.z;
                    const along = dx * fwdX + dz * fwdZ;
                    const lat = Math.abs(dx * fwdZ - dz * fwdX);
                    const tip = Math.hypot(along - S.reach[1], lat);
                    if (Math.abs(P.pos.y - e.pos.y) < 3 && ((along > S.reach[0] && along < S.reach[1] && lat < S.width) || tip < S.end)) {
                        hurt(P, S.damage, S.knock, dx, dz);
                    }
                }
            }
            done();
            return;
        }
        if (a.name === 'slash') {
            const S = C.slash;
            track(a.wind * 0.8, a.wind + a.sweep * 0.5);
            const cur = e.yaw + HK.slashYaw(a, a.t);
            const prev = e.cPrev === null ? cur : e.cPrev;
            e.cPrev = cur;
            if (a.t > a.wind && a.t < HK.slashEnd(a) + 0.05) {
                const sweep = a.t < a.wind + a.sweep * (1 + S.twice * 0.5) ? 0 : 1;
                for (const P of Enemies.targets) {
                    const key = P.id + ':' + sweep;
                    const d = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
                    if (!e.hitsAt[key] && d > S.reach[0] && d < S.reach[1] && air(P) < S.jump && swept(P, prev, cur)) {
                        e.hitsAt[key] = 1;
                        const side = Math.sign(cur - prev) || 1;
                        hurt(P, S.damage, S.knock, -(P.pos.z - e.pos.z) * side, (P.pos.x - e.pos.x) * side);
                    }
                }
            }
            done();
            return;
        }
        if (a.name === 'whirl') {
            const S = C.whirl;
            const cur = e.yaw + HK.spinAt(a);
            const prev = e.cPrev === null ? cur : e.cPrev;
            e.cPrev = cur;
            if (a.t > a.wind && T) {
                e.walkTo(T.pos.x, T.pos.z, S.speed, now, true);
                for (const P of Enemies.targets) {
                    const dx = P.pos.x - e.pos.x;
                    const dz = P.pos.z - e.pos.z;
                    const d = Math.hypot(dx, dz);
                    if (d > S.reach[0] && d < S.reach[1] && air(P) < S.jump && now >= (e.hitsAt[P.id] || 0) && swept(P, prev, cur)) {
                        e.hitsAt[P.id] = now + 0.4;
                        hurt(P, S.damage, S.knock, -dz, dx);
                    }
                }
            } else {
                e.stop();
            }
            if (a.t >= a.dur) {
                // Straight out of the spin into a slam.
                e.stop();
                if (T) {
                    e.face(T.pos.x, T.pos.z);
                }
                const L = C.slam;
                e.hitsAt = {};
                e.action = { name: 'cslam', t: 0, wind: 0.5, strike: L.strike, dur: 0.5 + L.strike + L.recover, lock: true };
                e.thought = 'whirl into SLAM';
            }
            return;
        }
        if (a.name === 'tsunami') {
            const S = C.tsunami;
            track(a.wind * 0.5, a.wind);
            if (a.t >= a.go) {
                const s = (a.t - a.go) * S.speed;
                for (const P of Enemies.targets) {
                    if (e.hitsAt[P.id] || s > a.dist) {
                        continue;
                    }
                    const dx = P.pos.x - a.from.x;
                    const dz = P.pos.z - a.from.z;
                    const along = dx * a.dir.x + dz * a.dir.z;
                    const lat = dx * a.dir.z - dz * a.dir.x;
                    if (Math.abs(along - s) > S.band || Math.abs(lat) > S.width / 2 || P.pos.y - a.from.y > S.high + 1) {
                        continue;
                    }
                    // `lat` is the wave's own local x, where the gaps were laid out.
                    const gap = a.gaps.some(g => Math.abs(lat - g) < S.gapW / 2);
                    if (!gap || air(P) < 0.45) {
                        e.hitsAt[P.id] = 1;
                        hurt(P, S.damage, S.knock, a.dir.x, a.dir.z);
                    }
                }
            }
            done();
            return;
        }
        if (a.name === 'bowl') {
            const S = C.bowl;
            if (T && a.t < a.wind * 0.85) {
                const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z);
                const P = this.predict(T, (a.wind - a.t) + d / S.speed * S.lead, _hkv);
                e.face(P.x, P.z);
            }
            if (!a.from && a.t >= a.rel) {
                // Half sizes, like `room.bounds`.
                const W = { W: CONFIG.hoardKing.room.width / 2, L: CONFIG.hoardKing.room.length / 2 };
                const dir = new THREE.Vector3(fwdX, 0, fwdZ);
                const from = new THREE.Vector3(e.pos.x + fwdX * 4, e.pos.y, e.pos.z + fwdZ * 4);
                const half = (CONFIG.hoardKing.pillars.height - CONFIG.hoardKing.pillars.stump) / 2;
                let dist = 0;
                const cols = (Enemies.room.colliders || []).filter(c => !c.off && c.max && c.max.y > from.y + 1.3 && c.min.y < from.y + 1.5);
                const blocked = (x, z) => {
                    if (Math.abs(x) > W.W - 0.5 || Math.abs(z) > W.L - 0.5) {
                        return true;
                    }
                    return cols.some(c => x > c.min.x && x < c.max.x && z > c.min.z && z < c.max.z);
                };
                while (dist < 60) {
                    const cx = from.x + dir.x * (dist + 0.4);
                    const cz = from.z + dir.z * (dist + 0.4);
                    let hit = false;
                    for (const k of [-0.9, -0.45, 0, 0.45, 0.9]) {
                        if (blocked(cx - dir.z * half * k, cz + dir.x * half * k)) {
                            hit = true;
                        }
                    }
                    if (hit) {
                        break;
                    }
                    dist += 0.4;
                }
                a.from = from;
                a.dir = dir;
                a.dist = dist;
                a.dur = a.rel + dist / S.speed + S.recover;
                e.club = 2;
                e.lie.x = from.x + dir.x * dist;
                e.lie.z = from.z + dir.z * dist;
                e.lie.yaw = Math.atan2(dir.x, dir.z);
            }
            if (a.from) {
                const s = Math.min(a.dist, (a.t - a.rel) * S.speed);
                const half = (CONFIG.hoardKing.pillars.height - CONFIG.hoardKing.pillars.stump) / 2;
                const R = CONFIG.hoardKing.pillars.radius * C.thick;
                for (const P of Enemies.targets) {
                    if (e.hitsAt[P.id] || s >= a.dist) {
                        continue;
                    }
                    const dx = P.pos.x - (a.from.x + a.dir.x * s);
                    const dz = P.pos.z - (a.from.z + a.dir.z * s);
                    const along = dx * a.dir.x + dz * a.dir.z;
                    const lat = Math.abs(dx * a.dir.z - dz * a.dir.x);
                    if (Math.abs(along) < R + 0.6 && lat < half + 0.4 && P.pos.y - a.from.y < R * 2 + 0.6) {
                        e.hitsAt[P.id] = 1;
                        hurt(P, S.damage, S.knock, a.dir.x, a.dir.z);
                    }
                }
            }
            done();
            return;
        }
        if (a.name === 'tear') {
            e.stop();
            if (a.t >= a.at && e.club === 0) {
                e.club = 1;
                e.pillar = a.pillar;
                HKPile.tear(Enemies.room, a.pillar, false);
            }
            if (a.t >= a.dur) {
                e.action = null;
                e.atkAt.club = now + 0.6;
            }
            return;
        }
        if (a.name === 'lift') {
            e.stop();
            if (a.t >= a.at && e.club === 2) {
                e.club = 1;
            }
            if (a.t >= a.dur) {
                e.action = null;
                e.atkAt.club = now + 0.6;
            }
        }
    }

    // Phase 2: the chains are down; trash rains off them and onto the players, each landing marked.
    rain(e, now) {
        const C = CONFIG.hoardKing;
        const R = C.rain;
        const room = Enemies.room;
        const hk = room && room.hk;
        const list = Enemies.targets;
        if (!list.length) {
            return;
        }
        const B = room.bounds;
        const top = (B ? B.H : C.room.height) - 2;
        const at = new THREE.Vector3();
        let from = null;
        const pts = hk && hk.chainPts;
        if (Rng.ai() < R.onPlayer || !pts || !pts.length) {
            const T = list[Math.floor(Rng.ai() * list.length)];
            this.predict(T, R.warn, at);
            at.x += (Rng.ai() - 0.5) * 2;
            at.z += (Rng.ai() - 0.5) * 2;
            from = new THREE.Vector3(at.x, top, at.z);
        } else {
            const c = pts[Math.floor(Rng.ai() * pts.length)];
            at.set(c.x + (Rng.ai() - 0.5) * 3, 0, c.z + (Rng.ai() - 0.5) * 3);
            from = new THREE.Vector3(at.x, c.y - 0.5, at.z);
        }
        at.x = clampN(at.x, -C.room.width / 2 + 1.5, C.room.width / 2 - 1.5);
        at.z = clampN(at.z, -C.room.length / 2 + 1.5, C.room.length / 2 - 1.5);
        from.x = at.x;
        from.z = at.z;
        at.y = Enemies.floorAt(at.x, from.y - 1, at.z);
        // It always lands `warn` s after the X appears: from high up it is thrown down a little; from
        // low (the lowered chains) it hangs on until it would land in time, then drops (`rainDue`).
        const h = Math.max(1, from.y - at.y);
        const free = Math.sqrt(2 * h / GRAV);
        Hazards.spawn('hk-fall', at, { radius: R.splash * R.size, dur: Math.max(free, R.warn) + 0.15 });
        if (free < R.warn) {
            (e.rainQ || (e.rainQ = [])).push({ t: now + R.warn - free, from });
            return;
        }
        const vy = -Math.max(0, (h - 0.5 * GRAV * R.warn * R.warn) / R.warn);
        EnemyShots.fire('hk-junk', from, new THREE.Vector3(0, vy, 0), e, { damage: R.damage, splash: R.splash, knock: R.knock });
    }

    // Drops held back by `rain` until their warning has run.
    rainDue(e, now) {
        const q = e.rainQ;
        if (!q || !q.length) {
            return;
        }
        const R = CONFIG.hoardKing.rain;
        for (let i = q.length - 1; i >= 0; i--) {
            if (now >= q[i].t) {
                EnemyShots.fire('hk-junk', q[i].from, new THREE.Vector3(0, -0.1, 0), e, { damage: R.damage, splash: R.splash, knock: R.knock });
                q.splice(i, 1);
            }
        }
    }

    // Everyone standing on the pile is thrown off it (jump to avoid).
    throneSlam(e) {
        const S = CONFIG.hoardKing.slam;
        const P = CONFIG.hoardKing.pile;
        for (const T of Enemies.targets) {
            if (!this.onPile(T) || !T.onGround) {
                continue;
            }
            const dir = new THREE.Vector3(T.pos.x, 0, T.pos.z - P.z);
            if (dir.lengthSq() < 0.01) {
                dir.set(0, 0, 1);
            }
            dir.normalize();
            Players.hurt(T, S.damage, { from: e.pos, dir, knock: S.knock, stun: 0.4, push: 4, shake: 1.2, by: e.id });
        }
    }

    // Junk flung off the pile in a ring round its base, half of it at where players will be.
    avalanche(e, a, now) {
        const A = CONFIG.hoardKing.avalanche;
        const P = CONFIG.hoardKing.pile;
        const R = CONFIG.hoardKing.room;
        const it = { speed: 12, tMin: 1.0, tMax: 1.9 };
        const data = { damage: A.damage, splash: A.splash, knock: A.knock };
        const from = e.holdPoint(new THREE.Vector3());
        const list = Enemies.targets;
        for (let k = 0; k < a.n; k++) {
            const to = new THREE.Vector3();
            if (k % 2 === 0 && list.length) {
                const T = list[Math.floor(Rng.ai() * list.length)];
                this.predict(T, 1.3, to);
                to.x += (Rng.ai() - 0.5) * 5;
                to.z += (Rng.ai() - 0.5) * 5;
            } else {
                const ang = Rng.ai() * Math.PI * 2;
                const r = A.ring[0] + Rng.ai() * (A.ring[1] - A.ring[0]);
                to.set(Math.cos(ang) * r, 0, P.z + Math.sin(ang) * r);
            }
            to.x = clampN(to.x, -R.width / 2 + 1.5, R.width / 2 - 1.5);
            to.z = clampN(to.z, -R.length / 2 + 1.5, R.length / 2 - 1.5);
            to.y = Enemies.floorAt(to.x, 6, to.z);
            const v = this.ballistic(from, to, it, 0.85 + 0.4 * k / a.n);
            Hazards.spawn('hk-mark', to, { dur: Math.hypot(to.x - from.x, to.z - from.z) / Math.max(1, Math.hypot(v.x, v.z)) });
            EnemyShots.fire('hk-junk', from, v, e, data);
        }
    }

    // A wrecked car lobbed at where the target will be, its landing spot marked for the whole flight.
    wreckThrow(e, T) {
        const W = CONFIG.hoardKing.wreck;
        const R = CONFIG.hoardKing.room;
        const from = e.holdPoint(new THREE.Vector3());
        const to = this.predict(T, W.flight, new THREE.Vector3());
        to.x = clampN(to.x, -R.width / 2 + 2, R.width / 2 - 2);
        to.z = clampN(to.z, -R.length / 2 + 2, R.length / 2 - 2);
        to.y = Enemies.floorAt(to.x, T.pos.y + 0.5, to.z);
        const v = this.ballistic(from, to, { speed: 1, tMin: W.flight, tMax: W.flight });
        const flight = Math.hypot(to.x - from.x, to.z - from.z) / Math.max(0.1, Math.hypot(v.x, v.z));
        Hazards.spawn('hk-mark', to, { radius: W.radius, dur: flight + 0.2 });
        EnemyShots.fire('hk-wreck', from, v, e, { damage: W.damage, radius: W.radius, knock: W.knock });
        e.thought = 'WRECK incoming - get out of the ring';
    }

    // Junk hurled one piece at a time from alternating fists, each at where its player will be.
    barrage(e, a, now) {
        const B = CONFIG.hoardKing.barrage;
        const R = CONFIG.hoardKing.room;
        if (e.bkFor !== a) {
            e.bkFor = a;
            e.bk = 0;
        }
        const list = Enemies.targets;
        while (e.bk < a.n && a.t >= a.wind + e.bk * B.gap && list.length) {
            const T = list[e.bk % list.length];
            const from = e.j.arms[e.bk % 2].hold.getWorldPosition(new THREE.Vector3());
            const to = this.predict(T, Math.hypot(T.pos.x - from.x, T.pos.z - from.z) / B.speed, new THREE.Vector3());
            to.x = clampN(to.x + (Rng.ai() - 0.5) * 2 * B.spread, -R.width / 2 + 1, R.width / 2 - 1);
            to.z = clampN(to.z + (Rng.ai() - 0.5) * 2 * B.spread, -R.length / 2 + 1, R.length / 2 - 1);
            to.y = T.pos.y;
            EnemyShots.fire('hk-junk', from, this.ballistic(from, to, { speed: B.speed, tMin: 0.45, tMax: 1.2 }), e,
                { damage: B.damage, splash: B.splash, knock: B.knock });
            e.bk++;
        }
    }

    charge(e) {
        const C = CONFIG.hoardKing.rush;
        const T = e.target;
        const tx = T ? T.pos.x : e.pos.x + Math.sin(e.yaw);
        const tz = T ? T.pos.z : e.pos.z + Math.cos(e.yaw);
        const d = Math.hypot(tx - e.pos.x, tz - e.pos.z);
        e.hits.clear();
        e.rushAt.copy(e.pos);
        e.dash(tx - e.pos.x, tz - e.pos.z, C.speed, Math.min(C.max, d + 8) / C.speed, 'rush', { lock: true });
        e.intent = 'charge';
        e.thought = 'BULL RUSH';
    }

    rushStep(e, a, dt, now) {
        const C = CONFIG.hoardKing.rush;
        if (a.t >= a.dur) {
            e.action = { name: 'skid', t: 0, dur: 0.7, lock: true };
            return;
        }
        for (const T of Enemies.targets) {
            if (e.hits.has(T.id)) {
                continue;
            }
            const d = Math.hypot(T.pos.x - e.pos.x, T.pos.z - e.pos.z);
            if (d < e.radius + 1.0 && Math.abs(T.pos.y - e.pos.y) < 2.5) {
                e.hits.add(T.id);
                const side = (T.pos.x - e.pos.x) * a.dir.z - (T.pos.z - e.pos.z) * a.dir.x > 0 ? 1 : -1;
                const dir = new THREE.Vector3(a.dir.x - a.dir.z * side * 0.7, 0, a.dir.z + a.dir.x * side * 0.7).normalize();
                Players.hurt(T, C.damage, { from: e.pos, dir, knock: C.knock, stun: 0.6, push: 6, shake: 1.4, by: e.id });
            }
        }
        // Barely moving at full charge: it ran into a wall.
        const moved = Math.hypot(e.pos.x - e.rushAt.x, e.pos.z - e.rushAt.z);
        e.rushAt.copy(e.pos);
        if (a.t > 0.3 && moved < a.speed * dt * 0.3) {
            this.daze(e, now);
        }
    }

    daze(e, now) {
        const C = CONFIG.hoardKing.rush;
        const R = CONFIG.hoardKing.room;
        e.vel.x = e.vel.z = 0;
        e.action = { name: 'dazed', t: 0, dur: C.daze, lock: true };
        e.thought = 'dazed!';
        const nav = Enemies.nav;
        const n = C.junk[0] + Math.floor(Rng.ai() * (C.junk[1] - C.junk[0] + 1));
        for (let k = 0; k < n; k++) {
            const a = Rng.ai() * Math.PI * 2;
            const r = 3 + Rng.ai() * 9;
            let x = e.pos.x + Math.cos(a) * r;
            let z = e.pos.z + Math.sin(a) * r;
            x = clampN(x, -R.width / 2 + 1.5, R.width / 2 - 1.5);
            z = clampN(z, -R.length / 2 + 1.5, R.length / 2 - 1.5);
            const c = nav.cell(x, z);
            if (nav.blocked[c]) {
                const o = nav.nearest(x, z, i => nav.open(i), 6);
                if (o >= 0) {
                    x = nav.cx(o);
                    z = nav.cz(o);
                }
            }
            const y = Enemies.floorAt(x, 6, z);
            Hazards.spawn('hk-mark', new THREE.Vector3(x, y, z), { dur: C.junkDelay + 0.5 });
            EnemyShots.fire('hk-junk', new THREE.Vector3(x, R.height - 1, z), new THREE.Vector3(0, -2, 0), e,
                { damage: C.junkDmg, splash: 2.2, knock: 6 });
        }
    }

    // A pound landed: the shockwave rolls out from here.
    quake(e, now, cfg) {
        const R = CONFIG.hoardKing[cfg || 'pound'];
        e.hits.clear();
        const P = CONFIG.hoardKing.pile;
        const at = cfg === 'wave' ? new THREE.Vector3(0, Enemies.floorAt(0, 0.5, P.z - P.radius - 1), P.z) : e.pos.clone();
        e.action = { name: 'quake', t: 0, dur: R.range / R.speed + 0.4, lock: true, at, cfg: cfg || 'pound', r0: 0 };
        e.thought = 'shockwave';
    }

    quakeStep(e, a) {
        const R = CONFIG.hoardKing[a.cfg || 'pound'];
        const r = (a.r0 || 0) + a.t * R.speed;
        if (r > R.range + R.band) {
            return;
        }
        for (const T of Enemies.targets) {
            if (e.hits.has(T.id) || !T.onGround || Math.abs(T.pos.y - a.at.y) > 1.6) {
                continue;
            }
            const dx = T.pos.x - a.at.x;
            const dz = T.pos.z - a.at.z;
            const d = Math.hypot(dx, dz);
            if (Math.abs(d - r) < R.band || (a.cfg === 'pound' && d < 2.5)) {
                e.hits.add(T.id);
                const dir = new THREE.Vector3(dx, 0, dz);
                if (dir.lengthSq() < 0.01) {
                    dir.set(0, 0, 1);
                }
                dir.normalize();
                Players.hurt(T, R.damage, { from: a.at, dir, knock: R.knock, stun: 0.35, push: 4, shake: 1, by: e.id });
            }
        }
    }
}

const HOARDKING_DEF = (() => {
    const D = HOARDMANE_DEF;
    const C = CONFIG.hoardKing;
    const s = C.scale;
    const k = C.dmgScale;
    return Object.assign({}, D, {
        name: 'Hoard King',
        color: 0xffd27a,
        hp: C.hp,
        slowResist: C.slowResist,
        radius: D.radius * s,
        height: D.height * s,
        cull: D.cull * s * 1.3,
        navRadius: D.navRadius * s,
        move: Object.assign({}, D.move, { reach: D.move.reach * s, turn: 1.05 }),
        shotScale: C.shotScale,
        // Sounds (`Hoardmane.snd`): its own bigger, lower takes (hk-*), heard across the hall.
        sfx: 'hk',
        earshot: 2,
        brain: Object.assign({}, D.brain, {
            sight: 55, near: 9, eye: D.brain.eye * s,
            swipeReach: C.swipeRange + 1.4, swipeDmg: Math.round(D.brain.swipeDmg * k), swipeKnock: D.brain.swipeKnock * k,
            roarTime: 2.2, firstDig: [2, 3], digEvery: [3.5, 5], healChance: 0
        }),
        items: Object.assign({}, D.items, {
            capling: Object.assign({}, D.items.capling, { count: C.caplings }),
            rock: Object.assign({}, D.items.rock, { damage: Math.round(D.items.rock.damage * k), splashDmg: Math.round(D.items.rock.splashDmg * k), splash: D.items.rock.splash * 1.2 }),
            log: Object.assign({}, D.items.log, { damage: Math.round(D.items.log.damage * k), splashDmg: Math.round(D.items.log.splashDmg * k), splash: D.items.log.splash * 1.2 })
        }),
        // Its own copy of the Hoardmane's tunables (read through `def.tune`).
        tune: Object.assign({}, CONFIG.hoardmane, { swipeRange: C.swipeRange, enrageSpeed: C.enrageSpeed, caplingCap: 14, heal: 0, packMult: 1 }),
        spawnFits: null,
        mind: def => new HoardKingMind(def),
        create: (def, x, y, z) => new HoardKing(def, x, y, z)
    });
})();

(() => {
    const dust = new THREE.Color(0x8a8178);
    const ember = new THREE.Color(0xffa040);
    const fire = new THREE.Color(0xff6a1a);
    const smoke = new THREE.Color(0x3a3430);
    const floorC = new THREE.Color(HK.floor);
    // Junk it hurls (barrage, avalanche) and junk raining from the chains: big, smoking, and it
    // cracks the floor where it lands.
    EnemyShots.register('hk-junk', {
        radius: 0.6, spin: 4, life: 7,
        mesh: () => {
            const m = HoardmaneKit.itemMesh(Math.random() < 0.5 ? 'rock' : 'log');
            m.scale.multiplyScalar(1.3);
            return m;
        },
        trail(p, dt) {
            if (!p.shed) {
                // Falling off a chain bundle: that bundle shakes and sheds bits (every client).
                p.shed = true;
                const hk = Enemies.room && Enemies.room.hk;
                const pts = hk && hk.chainPts;
                if (pts && HKPile.shed) {
                    pts.forEach((c, i) => {
                        if (Math.hypot(c.x - p.pos.x, c.z - p.pos.z) < 2.5 && Math.abs(c.y - p.pos.y) < 2.5) {
                            HKPile.shed(Enemies.room, i);
                        }
                    });
                }
            }
            if (Math.random() < dt * 30) {
                Enemies.fx.emit(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5) * 0.8, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8, smoke, 1.0, -0.4, 1.2);
            }
            if (Math.random() < dt * 14) {
                Enemies.fx.emit(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, ember, 0.5, 2, 1.5);
            }
        },
        burst(p, at) {
            const r = (p.data && p.data.splash) || CONFIG.hoardKing.avalanche.splash;
            if (Enemies.room) {
                GroundFX.slam({ point: at, radius: r, color: floorC, glow: HK.glow, power: 0.7 });
            }
            Enemies.fx.burst(at, 26, HoardmaneKit.dust, 4.5, 0.9, { up: 0.5, grav: 2, drag: 2 });
            HoardmaneKit.spill(at, DETAIL.deathFx === 'simple' ? 2 : 7, 4, HM_BITS);
            Enemies.shake(0.6, at);
            Sfx.at('boom', at, 1.5);
            Sfx.clip('hk-clatter', at, { reach: 1.5, gap: 0.05 });
        },
        hit(p, at, who) {
            const d = p.data;
            for (const T of Enemies.targets) {
                const dist = Math.hypot(T.pos.x - at.x, T.pos.z - at.z);
                if ((T === who || dist < d.splash) && Math.abs(T.pos.y + 0.9 - at.y) < 2.4) {
                    const dir = new THREE.Vector3(T.pos.x - at.x, 0, T.pos.z - at.z);
                    if (dir.lengthSq() > 1e-4) {
                        dir.normalize();
                    }
                    Players.hurt(T, d.damage * (T === who ? 1 : 1 - 0.5 * dist / d.splash), { from: at, dir, knock: d.knock, push: 0, shake: 0.7, by: p.by });
                }
            }
        }
    });
    // A wrecked car: it explodes where it lands (fireball, shock ring, cracks) and leaves a fire.
    EnemyShots.register('hk-wreck', {
        radius: 1.3, spin: 2.2, life: 6,
        mesh: () => {
            const m = new THREE.Mesh(HKPile.wreck(), HK.carMat());
            m.scale.setScalar(0.8);
            return m;
        },
        trail(p, dt) {
            if (Math.random() < dt * 40) {
                Enemies.fx.emit(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5), 0.6 + Math.random(), (Math.random() - 0.5), smoke, 1.4, -0.5, 1);
            }
            if (Math.random() < dt * 30) {
                Enemies.fx.emit(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, fire, 0.4, 0, 1.5);
            }
        },
        burst(p, at) {
            const W = CONFIG.hoardKing.wreck;
            const simple = DETAIL.deathFx === 'simple';
            if (Enemies.room) {
                GroundFX.slam({ point: at, radius: W.radius, color: floorC, glow: 0xff8a2a, power: 1 });
            }
            _hkv.set(at.x, at.y + 1, at.z);
            Enemies.fx.burst(_hkv, simple ? 30 : 80, fire, 10, 0.7, { up: 0.7, grav: -0.5, drag: 2.5 });
            Enemies.fx.burst(_hkv, simple ? 20 : 50, ember, 14, 1.1, { up: 0.6, grav: 4, drag: 1 });
            Enemies.fx.burst(_hkv, simple ? 16 : 40, smoke, 5, 2.4, { up: 1, grav: -1.2, drag: 1.2 });
            Enemies.fx.burst(at, simple ? 14 : 36, HoardmaneKit.dust, 7, 1.2, { up: 0.5, grav: 2, drag: 2 });
            HoardmaneKit.spill(at, simple ? 6 : 16, 8, HM_BITS);
            Enemies.shake(1.6, at);
            Sfx.at('boomHeavy', at, 2);
            Sfx.clip('hk-clatter', at, { reach: 2, gap: 0.05 });
        },
        hit(p, at, who) {
            const d = p.data;
            for (const T of Enemies.targets) {
                const dist = Math.hypot(T.pos.x - at.x, T.pos.z - at.z);
                if ((T === who || dist < d.radius) && Math.abs(T.pos.y + 0.9 - at.y) < 3.5) {
                    const dir = new THREE.Vector3(T.pos.x - at.x, 0, T.pos.z - at.z);
                    if (dir.lengthSq() > 1e-4) {
                        dir.normalize();
                    }
                    Players.hurt(T, d.damage * (T === who ? 1 : 1 - 0.5 * dist / d.radius), { from: at, dir, knock: d.knock, stun: 0.4, push: 0, shake: 1.2, by: p.by });
                }
            }
            const F = CONFIG.hoardKing.wreck.fire;
            Hazards.spawn('hk-fire', at, { radius: F.radius, dur: F.dur, by: p.by });
        }
    });
    // The burning wreck: a fire and smoke cloud that hurts while you stand in it.
    Hazards.register('hk-fire', {
        radius: 4, dur: 5, height: 2.6, tick: 0.5, dps: CONFIG.hoardKing.wreck.fire.dps,
        look: { type: 'cloud', color: 0xff7a1a, color2: 0x3a2a22, puffs: 26, size: 2.2, opacity: 0.55, rise: 1.6 }
    });
    // Where trash from the ceiling or the chains will land (the Falling): a big flashing red X, no
    // damage itself. `dur` is the time to impact plus 0.15 s.
    Hazards.register('hk-fall', {
        radius: 2.6, dur: 1.6, height: 0.4,
        look: HKPile.xMesh ? {
            type: 'mesh',
            mesh: () => HKPile.xMesh(),
            draw: (obj, z, dt) => {
                obj.scale.setScalar(z.radius);
                const left = z.dur - 0.15 - z.t;
                HKPile.xDraw(obj, left, z.dur - 0.15, dt || 0);
                // Sound warnings: a chain rattle and pings as the X appears, a whistle just before
                // it lands (every client draws its own X, so every client hears them). The loading
                // screen's hidden sample (id -1) stays silent.
                if (z.id < 0) {
                    return;
                }
                if (!z.warned) {
                    z.warned = true;
                    Sfx.clip('hk-fallwarn', z.pos, { reach: 1.6, gap: 0.05 });
                }
                if (!z.whistled && left < 0.75) {
                    z.whistled = true;
                    Sfx.clip('hk-whistle', z.pos, { reach: 1.4, gap: 0.05 });
                }
            }
        } : { type: 'puddle', color: 0xff2a1a, color2: 0x801008, opacity: 0.5, spores: 0 }
    });
    // Where something will land (thrown junk, the car, trash from the ceiling): no damage itself.
    Hazards.register('hk-mark', {
        radius: 1.8, dur: 1.6, height: 0.4,
        look: HKPile.spotMesh ? {
            type: 'mesh',
            mesh: () => HKPile.spotMesh(1),
            draw: (obj, z) => {
                obj.scale.setScalar(z.radius);
                HKPile.spotDraw(obj, Math.min(1, z.t / Math.max(0.01, z.dur)));
            }
        } : { type: 'puddle', color: 0xe0b040, color2: 0x6a5020, opacity: 0.3, spores: 0 }
    });
})();

Enemies.register('hoardking', HOARDKING_DEF);
