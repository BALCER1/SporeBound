// Turrets placed with the wrench's RMB. Numbers in CONFIG.turret: shared ones, then one
// block per kind (`kinds`, read as `t.cfg`). Three kinds, chosen on a wheel (hold RMB, `openWheel`):
//   gun    shoots.
//   slime  weak shots that slow what they hit (`Enemies.slow`).
//   heal   a glowing jar that heals its owner within `range` while enemies are alive, until `total` HP
//          is used up. One can be built every `cooldown` s.
//
// The wrench's swing marks an enemy (`mark`, host, one per player): that player's turrets aim at it
// first and hit it harder. Only its owner sees the mark and only the owner's turrets care.
//
// The host (or singleplayer) owns every turret and runs it. For `warmup` s after placing it rises
// into place; then it looks for the nearest enemy within `range` that it can see from its head and
// that lies inside its tilt limits (`pitch`), turns its head (`turn` rad/s) and tilts its barrel
// (`tilt` rad/s) toward it, and fires only once the barrel points within `onTarget` rad of it. A
// shot is a ray from the head along the barrel: the first thing it meets takes the hit (walls and
// cover stop it), and the tracer is drawn from the barrel tip to that point. It falls apart after
// `life` s or when its health runs out. At most `max` per player; placing another removes that
// player's oldest.
//
// Enemies fight turrets like players: each turret has a player-like record (`t.rec`, from
// `Players.make`, with `turret` set) that `Enemies.update` adds to `Enemies.targets`, so targeting,
// chasing, projectiles and area effects all work on it. Damage to it still goes through
// `Players.hurt`, which hands it to `Turrets.hurt`. Its shots carry `by` = that record (enemies hit
// by it get angry at the turret) and `owner` = the placing player (damage numbers and kills).
//
// Looks: an amber eye with an additive glow sprite, a muzzle flash sprite and a glowing tracer (a
// little fake bloom; there is no post-processing). The HUD meter under the crosshair (`#turretMeter`)
// shows the local player's turret slots and the placing cooldown while the wrench is held. Dev mode
// with the overlay on shows a stats label over each turret and its range as a ring on the floor.
//
// Co-op: a guest sends `tp` (place: position, yaw, kind) and the host checks it. The host broadcasts the
// whole list as `tl` (room key, [id, owner, x, y, z, yaw, hp %, age, aim yaw, aim pitch, kind, jar left %]
// per turret, and the marks `m`: [owner, enemy id, seconds left]) whenever it changes and every `sync` s
// while any exist, `tf` (id, hit point, slowed enemy id) per shot for the tracer and flash, and `th` (id,
// HP) per heal, which the owner's client applies.
const Turrets = {
    list: [],
    tracers: [],
    group: null,
    nextId: 1,
    KINDS: ['gun', 'slime', 'heal'],        // sent by index: only add to the end
    kind: 'gun',            // the local player's choice
    placedAt: -99,
    healAt: -99,
    time: 0,                // seconds of play, for the marks
    marks: new Map(),       // owner id -> { e, until }
    wheel: { open: false, x: 0, y: 0, pick: '' },
    dirty: false,
    syncT: 0,
    healColor: new THREE.Color(0xff7fa6),
    _kit: null,
    _v: null,
    _v2: null,
    _v3: null,

    init() {
        this.group = new THREE.Group();
        this.group.name = 'turrets';
        scene.add(this.group);
        this._v = new THREE.Vector3();
        this._v2 = new THREE.Vector3();
        this._v3 = new THREE.Vector3();
        this.makeHud();
        Net.on('tp', (msg, from) => this.request(msg, from));
        Net.on('tl', msg => this.applyList(msg));
        Net.on('tf', msg => this.applyFire(msg));
        Net.on('th', msg => this.applyHeal(msg));
        Sfx.preload(Sfx.group('turret-'));
    },

    sound(name, pos, o) {
        Sfx.clip('turret-' + name, pos, Object.assign({ gap: 0.04, gain: CONFIG.sfx.weapons.others, rate: 0.96 + Math.random() * 0.08 }, o));
    },

    // The host or singleplayer runs turrets; guests only draw the host's.
    authority() {
        return !Coop.running || Net.isHost;
    },

    now() {
        return performance.now() / 1000;
    },

    // How long until the local player may place the chosen kind: { left, of } seconds.
    cooldown() {
        const C = CONFIG.turret;
        const now = this.now();
        const place = Math.max(0, C.placeCooldown - (now - this.placedAt));
        const heal = this.kind === 'heal' ? Math.max(0, C.kinds.heal.cooldown - (now - this.healAt)) : 0;
        return heal > place ? { left: heal, of: C.kinds.heal.cooldown } : { left: place, of: C.placeCooldown };
    },

    localId() {
        return Players.local ? Players.local.id : 'local';
    },

    mine() {
        const id = this.localId();
        let n = 0;
        for (const t of this.list) {
            if (t.owner === id) {
                n++;
            }
        }
        return n;
    },

    // Dev mode with the dev overlay showing (backtick toggles it).
    dev() {
        return !!(Enemies.dev && Enemies.overlay);
    },

    // Called by Enemies.update (host): every live turret joins the players enemies may attack.
    addTargets(out) {
        for (const t of this.list) {
            if (t.hp > 0) {
                out.push(t.rec);
            }
        }
        return out;
    },

    // ------------------------------------------------------------------ models

    // A soft round spot for the glow sprites.
    glowTexture() {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
        grad.addColorStop(0.6, 'rgba(255,255,255,0.12)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        return new THREE.CanvasTexture(c);
    },

    // Shared geometry and materials, never disposed (so their shaders stay compiled). Lit materials
    // are remade if the Lighting setting changes.
    kit() {
        const lv = DETAIL.lighting + DETAIL.enemies;
        if (this._kit && this._kit.lv === lv) {
            return this._kit;
        }
        let geo = this._kit && this._kit.geo;
        let unlit = this._kit && this._kit.unlit;
        const C = CONFIG.turret;
        if (!geo) {
            const bar = new THREE.BoxGeometry(0.48, 0.04, 0.012);
            bar.translate(0.24, 0, 0);
            const ring = [];
            for (let i = 0; i < 64; i++) {
                const a = i / 64 * Math.PI * 2;
                ring.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
            }
            geo = {
                bar,
                eye: new THREE.BoxGeometry(0.11, 0.035, 0.01),
                barBack: new THREE.BoxGeometry(0.5, 0.06, 0.01),
                tracer: new THREE.BoxGeometry(0.02, 0.02, 1),
                tracerGlow: new THREE.BoxGeometry(0.09, 0.09, 1),
                ring: new THREE.BufferGeometry().setFromPoints(ring),
                jar: new THREE.CylinderGeometry(0.145, 0.16, 0.42, 9)
            };
        }
        if (!unlit) {
            const tex = this.glowTexture();
            const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
            unlit = {
                eye: new THREE.MeshBasicMaterial({ color: 0xffb347 }),
                slimeEye: new THREE.MeshBasicMaterial({ color: 0x9dff6a }),
                jar: new THREE.MeshBasicMaterial({ color: 0xff8fb4 }),
                slimeTracer: new THREE.MeshBasicMaterial(Object.assign({ color: 0xd8ffb8, opacity: 0.95 }, add)),
                slimeTracerGlow: new THREE.MeshBasicMaterial(Object.assign({ color: 0x6fe03a, opacity: 0.4 }, add)),
                slimeGlow: new THREE.SpriteMaterial(Object.assign({ map: tex, color: 0x7dff4a, opacity: 0.85 }, add)),
                healGlow: new THREE.SpriteMaterial(Object.assign({ map: tex, color: 0xff6f9c, opacity: 0.8 }, add)),
                barBack: new THREE.MeshBasicMaterial({ color: 0x101010, transparent: true, opacity: 0.6, depthWrite: false }),
                bar: new THREE.MeshBasicMaterial({ color: 0x7dff9a }),
                tracer: new THREE.MeshBasicMaterial(Object.assign({ color: 0xfff1c4, opacity: 0.95 }, add)),
                tracerGlow: new THREE.MeshBasicMaterial(Object.assign({ color: 0xffa83a, opacity: 0.28 }, add)),
                glow: new THREE.SpriteMaterial(Object.assign({ map: tex, color: 0xffa83a, opacity: 0.85 }, add)),
                flash: new THREE.SpriteMaterial(Object.assign({ map: tex, color: 0xffe2a0 }, add)),
                ring: new THREE.LineBasicMaterial({ color: 0xffc04d, transparent: true, opacity: 0.55, depthWrite: false }),
                aimLine: new THREE.LineBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.8, depthTest: false })
            };
        }
        // Painted like the wrench (media/weapons/skin/wrench.png), one model per kind and detail level.
        const b = new WeaponBuilder(DETAIL.enemies, null, 'wrench');
        this._kit = { lv, geo, unlit, mat: unlit, b, made: {} };
        return this._kit;
    },

    // The painted parts of one kind: { base: stands on the floor, top: turns and tilts }, merged. Copied by `model`.
    body(kind) {
        const kit = this.kit();
        if (kit.made[kind]) {
            return kit.made[kind];
        }
        const b = kit.b;
        const skin = b.skin();
        const E = CONFIG.turret.eye;
        const low = b.lod === 'potato';
        const base = b.group();
        const top = b.group();
        const drum = (r0, r1, h, band, parent, pos, rot, o) => b.paint(b.mesh(new THREE.CylinderGeometry(r0, r1, h, b.n(14, 7)), skin, parent, pos, rot), band, o);
        if (kind === 'slime') {
            // A bucket on a stump, and a riveted tank with a wide nozzle.
            b.loft([[0, 0, 0, 0.25, 0.25], [0, 0.03, 0, 0.27, 0.27], [0, 0.16, 0, 0.23, 0.23], [0, 0.19, 0, 0.17, 0.17], [0, 0.22, 0, 0.075, 0.075], [0, E - 0.1, 0, 0.07, 0.07]], 'rust', base, { rows: 8, radial: 12, u: 1.4 });
            b.root([[0.2, 0.1, 0.08], [0.33, 0.18, 0.1], [0.3, 0.42, 0.12], [0.13, 0.52, 0.06]], 0.034, 0.028, base, { band: 'thread', seg: 11, radial: 6 });
            b.loft([[0, 0.05, 0.27, 0.05, 0.05], [0, 0.055, 0.24, 0.14, 0.14], [0, 0.06, 0.14, 0.2, 0.2], [0, 0.06, -0.02, 0.2, 0.2], [0, 0.055, -0.115, 0.15, 0.15], [0, 0.05, -0.15, 0.08, 0.08]], 'plate', top, { rows: 9, radial: 14, u: 1, ends: true });
            b.hoop(0.16, 0.05, 0.208, 'tape', top, { y: 0.06, radial: 14, u: 1.6 });
            b.loft([[0, 0, -0.1, 0.09, 0.09], [0, 0, -0.22, 0.055, 0.055], [0, 0, -0.32, 0.055, 0.055], [0, 0, -0.4, 0.09, 0.09]], 'steel', top, { rows: 6, radial: 11, u: 0.8 });
            b.paint(b.disc(0.085, skin, top, [0, 0, -0.395], [0, Math.PI, 0]), 'rust', { u: [0, 0.05], tint: 0x303828 });
            drum(0.055, 0.07, 0.1, 'thread', top, [0, 0.29, 0.06], null, { u: [0, 0.6] });
            drum(0.085, 0.085, 0.035, 'rust', top, [0, 0.35, 0.06], null, { u: [0, 0.8] });
            for (const s of [-1, 1]) {
                b.bit('drip', 0.15, top, [s * 0.214, 0.065, -0.005], [0, s * Math.PI / 2, 0], { mid: true });
            }
        } else if (kind === 'heal') {
            // Four stubby feet, a jar in a cage, a cross on the lid.
            for (let i = 0; i < 4; i++) {
                const a = (i + 0.5) / 4 * Math.PI * 2;
                const x = Math.cos(a);
                const z = Math.sin(a);
                b.root([[x * 0.06, 0.2, z * 0.06], [x * 0.18, 0.18, z * 0.18], [x * 0.24, 0.02, z * 0.24]], 0.045, 0.035, base, { band: 'steel', seg: 6, radial: 6 });
                b.root([[x * 0.175, -0.13, z * 0.175], [x * 0.19, 0.1, z * 0.19], [x * 0.165, 0.33, z * 0.165]], 0.017, 0.017, top, { band: 'steel', seg: 4, radial: 5 });
            }
            b.loft([[0, 0.12, 0, 0.09, 0.09], [0, 0.2, 0, 0.1, 0.1], [0, 0.26, 0, 0.06, 0.06], [0, E - 0.24, 0, 0.06, 0.06]], 'thread', base, { rows: 5, radial: 10, u: 1 });
            b.loft([[0, -0.29, 0, 0.09, 0.09], [0, -0.2, 0, 0.2, 0.2], [0, -0.125, 0, 0.205, 0.205], [0, -0.115, 0, 0.14, 0.14]], 'plate', top, { rows: 5, radial: 14, u: 0.5 });
            b.loft([[0, 0.3, 0, 0.17, 0.17], [0, 0.315, 0, 0.195, 0.195], [0, 0.355, 0, 0.19, 0.19], [0, 0.39, 0, 0.09, 0.09], [0, 0.4, 0, 0.03, 0.03]], 'rust', top, { rows: 6, radial: 14, u: 0.6 });
            b.cross('plaster', 0.22, top, [0, 0.38, 0], 0.4);
        } else {
            // Three bent legs, a plated box of a head, a long barrel, a drum of shells on its side.
            for (let i = 0; i < 3; i++) {
                const a = i / 3 * Math.PI * 2 + Math.PI / 2;
                const x = Math.cos(a);
                const z = Math.sin(a);
                b.root([[x * 0.03, E - 0.16, z * 0.03], [x * 0.13, 0.42, z * 0.13], [x * 0.2, 0.2, z * 0.2], [x * 0.32, 0.02, z * 0.32]], 0.038, 0.026, base, { band: 'rust', from: i * 0.3, seg: 7, radial: 6 });
                b.paint(b.box(0.11, 0.025, 0.09, skin, base, [x * 0.33, 0.0125, z * 0.33], [0, -a, 0]), 'steel', { u: [0, 0.3] });
            }
            b.loft([[0, 0.36, 0, 0.03, 0.03], [0, 0.42, 0, 0.055, 0.055], [0, E - 0.12, 0, 0.055, 0.055], [0, E - 0.08, 0, 0.085, 0.085]], 'thread', base, { rows: 5, radial: 10, u: 0.8 });
            b.loft([[0, 0, 0.17, 0.095, 0.065, 5], [0, 0, 0.145, 0.125, 0.09, 5], [0, 0, -0.12, 0.125, 0.09, 5], [0, 0, -0.15, 0.1, 0.075, 5]], 'plate', top, { rows: 4, radial: 16, u: 0.5, fold: 2, ends: true, endTint: 0xb8b0a0 });
            b.loft([[0, -0.02, -0.14, 0.05, 0.05], [0, -0.01, -0.2, 0.034, 0.034], [0, 0, -0.38, 0.03, 0.03], [0, 0, -0.41, 0.044, 0.044], [0, 0, -0.47, 0.044, 0.044]], 'steel', top, { rows: 8, radial: 10, u: 1 });
            b.paint(b.disc(0.04, skin, top, [0, 0, -0.462], [0, Math.PI, 0]), 'rust', { u: [0, 0.05], tint: 0x2a2420 });
            b.hoop(-0.25, 0.06, 0.04, 'tape', top, { radial: 10, u: 0.7 });
            drum(0.095, 0.095, 0.09, 'rust', top, [0.165, -0.01, 0.02], [0, 0, Math.PI / 2], { u: [0, 1.2] });
            b.bit('dial', 0.13, top, [0.2115, -0.01, 0.02], [0, Math.PI / 2, 0], { mid: true });
            b.bit('gun', 0.19, top, [-0.1345, 0.005, 0.02], [0, -Math.PI / 2, 0], { mid: true });
            b.bit('warn', 0.13, top, [0, 0.0985, 0.05], [-Math.PI / 2, 0, 0], { mid: true });
            b.bit('loose', 0.18, top, [0, 0.02, 0.173], null, { hang: true });
            if (!low) {
                b.root([[-0.06, 0.09, 0.1], [-0.1, 0.17, 0.02], [-0.05, 0.13, -0.12], [-0.02, 0.045, -0.2]], 0.014, 0.014, top, { band: 'wires', seg: 10, radial: 5 });
            }
        }
        for (const g of [base, top]) {
            b.bake(g, low ? 0.5 : 0.8);
            b.compact([g], []);
        }
        return (kit.made[kind] = { base, top });
    },

    model(kind = 'gun') {
        const C = CONFIG.turret;
        const { geo: G, mat: M } = this.kit();
        const obj = new THREE.Group();
        const paint = this.body(kind);
        obj.add(paint.base.clone());
        // `head` turns (yaw), `tiltG` inside it tilts (pitch): body, barrel, eye and muzzle.
        const head = new THREE.Group();
        head.position.y = C.eye;
        obj.add(head);
        const tiltG = new THREE.Group();
        tiltG.add(paint.top.clone());
        head.add(tiltG);
        let eye;
        let glow;
        if (kind === 'slime') {
            eye = new THREE.Mesh(G.eye, M.slimeEye);
            glow = new THREE.Sprite(M.slimeGlow);
        } else if (kind === 'heal') {
            // `juice` sinks to the bottom of the jar as it is used up.
            eye = new THREE.Mesh(G.jar, M.jar);
            glow = new THREE.Sprite(M.healGlow);
        } else {
            eye = new THREE.Mesh(G.eye, M.eye);
            glow = new THREE.Sprite(M.glow);
        }
        const jar = kind === 'heal';
        eye.position.set(0, jar ? 0.1 : kind === 'slime' ? 0.155 : 0.04, jar ? 0 : kind === 'slime' ? -0.165 : -0.151);
        glow.position.set(0, jar ? 0.1 : kind === 'slime' ? 0.155 : 0.04, jar ? 0 : -0.17);
        const flash = new THREE.Sprite(kind === 'slime' ? M.slimeGlow : M.flash);
        flash.position.set(0, 0, -C.barrel);
        flash.visible = false;
        tiltG.add(eye, glow, flash);
        const bar = new THREE.Group();
        bar.position.y = C.eye + 0.32;
        const back = new THREE.Mesh(G.barBack, M.barBack);
        const fill = new THREE.Mesh(G.bar, M.bar);
        fill.position.set(-0.24, 0, 0.008);
        bar.add(back, fill);
        obj.add(bar);
        // The healing jar's reach, drawn on the floor.
        let area = null;
        if (jar) {
            area = TwistKit.pic('weapons/fx/heal-ring', 'soft', 'floor');
            area.position.y = 0.05;
            area.scale.setScalar(C.kinds.heal.range * 2);
            obj.add(area);
        }
        return { obj, head, tiltG, eye, glow, flash, bar, fill, area };
    },

    // Loading screen: one of everything, so no turret shader compiles mid-run.
    warm(parent) {
        const K = this.kit();
        for (const kind of this.KINDS) {
            const m = this.model(kind);
            m.flash.visible = true;
            parent.add(m.obj);
        }
        parent.add(TwistKit.pic('weapons/fx/mark', 'soft', 'face'));
        parent.add(new THREE.Mesh(K.geo.tracer, K.mat.tracer), new THREE.Mesh(K.geo.tracerGlow, K.mat.tracerGlow));
        parent.add(new THREE.LineLoop(K.geo.ring, K.mat.ring), this.lineTo(K.mat.aimLine));
    },

    lineTo(mat) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
        const l = new THREE.Line(g, mat);
        l.frustumCulled = false;
        return l;
    },

    // ------------------------------------------------------------------ HUD meter

    // A thin ring around the crosshair (SVG, `R` px out): one arc per turret slot, filled by that
    // turret's life left, and a thinner inner ring for the placing cooldown that fades out once ready.
    makeHud() {
        const el = document.createElement('div');
        el.id = 'turretMeter';
        el.hidden = true;
        el.innerHTML = '<svg viewBox="-40 -40 80 80" width="80" height="80"><g class="tm-slots"></g>' +
            '<path class="tm-cool" pathLength="100"/></svg>';
        (document.getElementById('hud') || document.body).appendChild(el);
        this.hud = {
            el,
            slots: el.querySelector('.tm-slots'),
            cool: el.querySelector('.tm-cool'),
            list: [],
            n: -1
        };
        this.hud.cool.setAttribute('d', this.arc(24, 0, 359.9));
        this.makeWheel();
    },

    // ------------------------------------------------------------------ the kind wheel

    // Line icons on a 24 x 24 grid.
    ICONS: {
        gun: 'M4 9h9v6H4z M13 11h7v2h-7 M8 15v5 M5 20h6',
        slime: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z M9.5 15a2.5 2.5 0 0 0 2.5 2.5',
        heal: 'M8 7h8v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z M7 4h10v3H7z M12 11v6 M9 14h6'
    },

    // What each choice says under its name.
    kindText(kind) {
        const K = CONFIG.turret.kinds[kind];
        return kind === 'heal' ? 'Heals you' : kind === 'slime' ? 'Slows ' + Math.round((1 - K.slow[0]) * 100) + '%' : K.damage + ' damage';
    },

    // Where a choice sits: evenly round the middle, the first at the top.
    wheelAngle(i) {
        return i / this.KINDS.length * Math.PI * 2;
    },

    makeWheel() {
        const el = document.createElement('div');
        el.id = 'turretWheel';
        el.hidden = true;
        this.wheel.opts = this.KINDS.map((kind, i) => {
            const o = document.createElement('div');
            const a = this.wheelAngle(i);
            o.className = 'tkOpt k-' + kind;
            o.style.left = (50 + Math.sin(a) * 36).toFixed(1) + '%';
            o.style.top = (50 - Math.cos(a) * 36).toFixed(1) + '%';
            o.innerHTML = `<svg viewBox="0 0 24 24"><path d="${this.ICONS[kind]}"/></svg><b>${CONFIG.turret.kinds[kind].name}</b><span></span>`;
            el.appendChild(o);
            return { kind, el: o, text: o.lastChild, last: '' };
        });
        (document.getElementById('hud') || document.body).appendChild(el);
        this.wheel.el = el;
    },

    openWheel() {
        const W = this.wheel;
        if (W.open || !W.el || Players.local.down) {
            return;
        }
        W.open = true;
        W.x = W.y = 0;
        W.pick = this.kind;
        W.el.hidden = false;
        this.drawWheel();
    },

    // Returns whether it was open. `take`: keep the choice.
    closeWheel(take) {
        const W = this.wheel;
        if (!W.open) {
            return false;
        }
        W.open = false;
        W.el.hidden = true;
        if (take && W.pick !== this.kind) {
            this.kind = W.pick;
            Sfx.play('click');
        }
        return true;
    },

    // Mouse movement while the wheel is open picks the choice it points at (`Arsenal.init` asks first
    // before turning the view). Returns whether the wheel took it.
    wheelLook(dx, dy) {
        const W = this.wheel;
        if (!W.open) {
            return false;
        }
        const R = CONFIG.turret.wheel.reach;
        W.x += dx;
        W.y += dy;
        const d = Math.hypot(W.x, W.y);
        if (d > R * 2) {
            W.x *= R * 2 / d;
            W.y *= R * 2 / d;
        }
        if (d >= R) {
            const a = Math.atan2(W.x, -W.y);
            let best = 0;
            let bestD = Infinity;
            this.KINDS.forEach((kind, i) => {
                const off = Math.abs(wrapAngle(a - this.wheelAngle(i)));
                if (off < bestD) {
                    bestD = off;
                    best = i;
                }
            });
            if (W.pick !== this.KINDS[best]) {
                W.pick = this.KINDS[best];
                Sfx.play('hover');
            }
        }
        this.drawWheel();
        return true;
    },

    drawWheel() {
        const left = CONFIG.turret.kinds.heal.cooldown - (this.now() - this.healAt);
        for (const o of this.wheel.opts) {
            o.el.classList.toggle('on', o.kind === this.wheel.pick);
            const text = o.kind === 'heal' && left > 0 ? 'Ready in ' + Math.ceil(left) + 's' : this.kindText(o.kind);
            if (o.last !== text) {
                o.last = text;
                o.text.textContent = text;
            }
        }
    },

    // SVG path of a circular arc of radius `r` from angle `a0` to `a1` (degrees, 0 = top, clockwise).
    arc(r, a0, a1) {
        const p = a => {
            const t = a * Math.PI / 180;
            return (r * Math.sin(t)).toFixed(2) + ' ' + (-r * Math.cos(t)).toFixed(2);
        };
        return 'M ' + p(a0) + ' A ' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + p(a1);
    },

    // Every write is skipped when nothing changed.
    updateHud() {
        const H = this.hud;
        if (!H) {
            return;
        }
        const C = CONFIG.turret;
        const w = Arsenal.current;
        const show = !!(w && w.id === 'wrench' && Game.present && !Players.local.down);
        if (H.el.hidden === show) {
            H.el.hidden = !show;
        }
        if (!show) {
            return;
        }
        if (H.n !== C.max) {
            // Slots share the ring, with a gap between them; the first starts at the top.
            H.n = C.max;
            H.slots.innerHTML = '';
            H.list = [];
            const gap = C.max > 1 ? 14 : 0;
            const span = 360 / C.max;
            for (let i = 0; i < C.max; i++) {
                const a0 = i * span + gap / 2;
                const a1 = (i + 1) * span - gap / 2 - (C.max > 1 ? 0 : 0.1);
                const d = this.arc(30, a0, a1);
                const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
                g.innerHTML = `<path class="tm-track" d="${d}"/><path class="tm-fill" d="${d}" pathLength="100" stroke-dasharray="0 100"/>`;
                H.slots.appendChild(g);
                H.list.push({ el: g, fill: g.lastChild, cls: '', k: '' });
            }
        }
        const id = this.localId();
        const mine = this.list.filter(t => t.owner === id).sort((a, b) => b.age - a.age);
        H.list.forEach((s, i) => {
            const t = mine[i];
            const cls = !t ? '' : 'k-' + t.kind + (t.age < C.warmup ? ' on warm' : C.life - t.age < 3 ? ' on end' : ' on');
            if (s.cls !== cls) {
                s.cls = cls;
                s.el.setAttribute('class', cls);
            }
            const f = !t ? 0 : t.age < C.warmup ? t.age / C.warmup : Math.max(0, 1 - t.age / C.life);
            const k = (Math.round(f * 200) / 2) + ' 100';
            if (s.k !== k) {
                s.k = k;
                s.fill.setAttribute('stroke-dasharray', k);
            }
        });
        if (this.wheel.open) {
            this.drawWheel();
        }
        const { left, of } = this.cooldown();
        const ck = (Math.round((1 - left / of) * 200) / 2) + ' 100';
        if (H._ck !== ck) {
            H._ck = ck;
            H.cool.setAttribute('stroke-dasharray', ck);
        }
        const ready = left <= 0;
        if (H._ready !== ready) {
            H._ready = ready;
            H.cool.classList.toggle('ready', ready);
        }
    },

    // ------------------------------------------------------------------ placing

    // Local player pressed RMB with the wrench. Returns true if a turret was placed or asked for.
    place() {
        if (!Game.room || !Game.present || Game.state !== 'playing' || Players.local.down) {
            return false;
        }
        const { left } = this.cooldown();
        if (left > 0) {
            if (left > CONFIG.turret.placeCooldown) {
                Sfx.play('error');
            }
            return false;
        }
        const spot = this.spot();
        this.placedAt = this.now();
        if (this.kind === 'heal') {
            this.healAt = this.placedAt;
        }
        if (this.authority()) {
            this.spawn(this.localId(), spot, Player.yaw, this.kind);
        } else {
            const r = v => Math.round(v * 100) / 100;
            Net.send({ t: 'tp', p: [r(spot.x), r(spot.y), r(spot.z)], y: r(Player.yaw), k: this.KINDS.indexOf(this.kind) });
        }
        return true;
    },

    // `placeDist` m ahead along the floor, short of any wall, set down on the floor below.
    spot() {
        const C = CONFIG.turret;
        const P = Players.local;
        const dir = this._v.set(P.aim.x, 0, P.aim.z);
        if (dir.lengthSq() < 0.01) {
            dir.set(-Math.sin(Player.yaw), 0, -Math.cos(Player.yaw));
        }
        dir.normalize();
        const from = this._v2.set(Player.pos.x, Player.pos.y + 0.6, Player.pos.z);
        let dist = C.placeDist;
        const hit = Arsenal.trace(from, dir, dist + 0.4);
        if (hit) {
            dist = Math.max(0.4, hit.distance - 0.45);
        }
        const x = Player.pos.x + dir.x * dist;
        const z = Player.pos.z + dir.z * dist;
        let y = Enemies.floorAt(x, Player.pos.y + 0.6, z);
        if (Player.pos.y - y > 3) {
            y = Player.pos.y;
        }
        return new THREE.Vector3(x, y, z);
    },

    // Host: a guest asks for a turret.
    request(msg, from) {
        const C = CONFIG.turret;
        if (!Coop.running || !Net.isHost || !Game.room || !Array.isArray(msg.p)) {
            return;
        }
        const by = Players.get(from);
        if (!by || !by.inRoom || by.down || !Loadout.allows(from, 'wrench')) {
            return;
        }
        const pos = new THREE.Vector3(+msg.p[0] || 0, +msg.p[1] || 0, +msg.p[2] || 0);
        if (Math.hypot(pos.x - by.pos.x, pos.z - by.pos.z) > C.placeDist + 1.5 || Math.abs(pos.y - by.pos.y) > 3.5) {
            return;
        }
        const now = this.now();
        if (now - (by.turretT || -99) < C.placeCooldown * 0.8) {
            return;
        }
        const kind = this.KINDS[msg.k | 0];
        if (!kind || (kind === 'heal' && now - (by.turretHealT || -99) < C.kinds.heal.cooldown * 0.95)) {
            return;
        }
        by.turretT = now;
        if (kind === 'heal') {
            by.turretHealT = now;
        }
        this.spawn(from, pos, +msg.y || 0, kind);
    },

    // Host: a new turret for `owner` (a player id). That player's oldest goes past the limit.
    spawn(owner, pos, yaw, kind = 'gun') {
        const C = CONFIG.turret;
        const mine = this.list.filter(t => t.owner === owner);
        while (mine.length >= C.max) {
            this.destroy(mine.shift());
        }
        this.make(this.nextId++, owner, pos, yaw, C.hp, 0, kind);
        this.dirty = true;
    },

    make(id, owner, pos, yaw, hp, age, kind) {
        const C = CONFIG.turret;
        const m = this.model(kind);
        m.obj.position.copy(pos);
        m.head.rotation.y = yaw;
        this.group.add(m.obj);
        const rec = Players.make('turret' + id, { pos: pos.clone() });
        rec.name = 'Turret';
        rec.eye.set(pos.x, pos.y + C.eye, pos.z);
        rec.yaw = yaw;
        rec.aim.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        const t = Object.assign(m, {
            id, owner, kind, cfg: C.kinds[kind], pos: pos.clone(), yaw, hp, maxHp: C.hp, age, rec,
            given: 0, tickT: 0, pulse: 0,      // the healing jar: HP handed out, time to the next, its flash
            aimYaw: yaw, aimPitch: 0, pitch: 0, cool: 0, seekT: 0, aimE: null, hitT: 0, flashT: 9,
            state: 'warming', shots: 0, dealt: 0, kills: 0, lastHit: ''
        });
        rec.turret = t;
        rec.hpF = hp / C.hp;
        this.list.push(t);
        if (age < 0.5) {
            this.sound('place', pos);
        }
        return t;
    },

    destroy(t) {
        const i = this.list.indexOf(t);
        if (i < 0) {
            return;
        }
        this.list.splice(i, 1);
        this.group.remove(t.obj);
        this.dropDev(t);
        t.hp = 0;
        t.rec.down = true;
        t.rec.inRoom = false;
        if (Enemies.fx) {
            Enemies.fx.burst(this._v.set(t.pos.x, t.pos.y + 0.5, t.pos.z), 8, new THREE.Color(0x9aa3ab), 2.2, 0.5, { grav: 6 });
        }
        this.sound('break', t.pos);
        this.dirty = true;
    },

    clear() {
        for (const t of this.list) {
            this.group.remove(t.obj);
            this.dropDev(t);
            t.rec.down = true;
        }
        this.list = [];
        for (const tr of this.tracers) {
            tr.live = false;
            tr.obj.visible = false;
        }
        this.nextId = 1;
        this.dirty = false;
        this.marks.clear();
        this.closeWheel(false);
        if (this.markPic) {
            this.markPic.visible = false;
        }
    },

    // ------------------------------------------------------------------ the mark

    // Host: `by`'s wrench hit `e`. One mark per player; hitting the same enemy again restarts it.
    mark(by, e) {
        if (!this.authority() || !by || by.turret || !e || e.dead || e.friend) {
            return;
        }
        const was = this.marks.get(by.id);
        this.setMark(by.id, e, CONFIG.turret.mark.time);
        this.dirty = true;
        if (!was || was.e !== e) {
            for (const t of this.list) {
                if (t.owner === by.id) {
                    t.seekT = 0;
                }
            }
        }
    },

    setMark(owner, e, time) {
        const was = this.marks.get(owner);
        this.marks.set(owner, { e, until: this.time + time });
        if (owner === this.localId() && (!was || was.e !== e)) {
            Sfx.clip('wrench-mark', null, { gain: CONFIG.sfx.weapons.own });
        }
    },

    // The enemy `owner` has marked, or null.
    marked(owner) {
        const m = this.marks.get(owner);
        return m && !m.e.dead && m.until > this.time ? m.e : null;
    },

    // The local player's own mark, hanging over the enemy's head.
    drawMark() {
        for (const [owner, m] of this.marks) {
            if (m.e.dead || m.until <= this.time) {
                this.marks.delete(owner);
            }
        }
        const e = this.marked(this.localId());
        if (!e) {
            if (this.markPic) {
                this.markPic.visible = false;
            }
            return;
        }
        if (!this.markPic) {
            this.markPic = TwistKit.pic('weapons/fx/mark', 'soft', 'face');
            this.group.add(this.markPic);
        }
        const p = this.markPic;
        const left = this.marks.get(this.localId()).until - this.time;
        p.visible = left > 1 || Math.sin(left * 30) > -0.3;
        p.position.set(e.pos.x, e.visY + e.height + 0.45 + 0.05 * Math.sin(this.time * 4), e.pos.z);
        p.quaternion.copy(camera.quaternion);
        // Bigger far away, so it stays readable across the room.
        p.scale.setScalar(Math.max(0.5, camera.position.distanceTo(p.position) * 0.08));
    },

    // ------------------------------------------------------------------ damage

    // From Players.hurt (host): an enemy hit a turret.
    hurt(t, dmg) {
        if (!(t.hp > 0) || !(dmg > 0)) {
            return;
        }
        t.hp -= dmg;
        t.rec.hpF = Math.max(0, t.hp / t.maxHp);
        t.hitT = 0.15;
    },

    // ------------------------------------------------------------------ update

    update(dt) {
        const C = CONFIG.turret;
        const host = this.authority();
        const dev = this.dev();
        this.time += dt;
        for (let i = this.list.length - 1; i >= 0; i--) {
            const t = this.list[i];
            t.age += dt;
            if (host && (t.hp <= 0 || t.age >= C.life || (t.kind === 'heal' && t.given >= t.cfg.total))) {
                this.destroy(t);
                continue;
            }
            if (!host && t.age > C.life + 2) {
                this.destroy(t);
                continue;
            }
            if (host) {
                this.think(t, dt);
            }
            this.turn(t, dt);
            this.draw(t, dt);
            if (dev) {
                this.devDraw(t);
            } else if (t.dev) {
                this.dropDev(t);
            }
        }
        if (host && Coop.running) {
            this.syncT -= dt;
            if (this.dirty || ((this.list.length || this.marks.size) && this.syncT <= 0)) {
                this.broadcast();
            }
        }
        this.dirty = false;
        this.updateTracers(dt);
        this.drawMark();
        this.updateHud();
    },

    // The head's pivot: where it sees from and where its shots start.
    head(t, out) {
        return out.set(t.pos.x, t.pos.y + CONFIG.turret.eye, t.pos.z);
    },

    // Unit vector for a yaw / pitch (yaw 0 looks down -z, pitch + looks up).
    dirOf(yaw, pitch, out) {
        const c = Math.cos(pitch);
        return out.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c);
    },

    // Yaw and pitch from the head to an enemy's middle; `ok` is false outside the tilt limits.
    angles(t, e) {
        const h = this.head(t, this._v3);
        const dx = e.pos.x - h.x;
        const dy = e.pos.y + e.height * 0.5 - h.y;
        const dz = e.pos.z - h.z;
        const flat = Math.hypot(dx, dz);
        const pitch = Math.atan2(dy, flat);
        const L = CONFIG.turret.pitch;
        return { yaw: Math.atan2(-dx, -dz), pitch, dist: Math.hypot(flat, dy), ok: pitch >= L[0] && pitch <= L[1] };
    },

    think(t, dt) {
        const C = CONFIG.turret;
        t.cool -= dt;
        t.state = 'warming';
        if (t.age < C.warmup) {
            return;
        }
        if (t.kind === 'heal') {
            this.tend(t, dt);
            return;
        }
        t.seekT -= dt;
        if (t.seekT <= 0 || (t.aimE && t.aimE.dead)) {
            t.seekT = C.seekEvery;
            t.aimE = this.seek(t);
        }
        const e = t.aimE;
        if (!e) {
            t.state = 'idle';
            return;
        }
        const a = this.angles(t, e);
        if (!a.ok || a.dist - e.radius > t.cfg.range) {
            t.aimE = null;
            t.state = 'idle';
            return;
        }
        t.aimYaw = a.yaw;
        t.aimPitch = a.pitch;
        const err = Math.max(Math.abs(wrapAngle(a.yaw - t.head.rotation.y)), Math.abs(a.pitch - t.pitch));
        t.aimErr = err;
        t.state = 'aiming';
        if (err > C.onTarget) {
            return;
        }
        t.state = 'firing';
        if (t.cool <= 0) {
            t.cool = 1 / t.cfg.rate;
            this.fire(t);
        }
    },

    // The healing jar (host): a small dose for its owner every `tick` s while a fight is on.
    tend(t, dt) {
        const K = t.cfg;
        t.state = 'idle';
        t.tickT -= dt;
        if (t.tickT > 0) {
            return;
        }
        t.tickT = K.tick;
        const p = Players.get(t.owner);
        if (!p || !p.inRoom || p.down || p.hpF >= 1 || !Twists.foes()) {
            return;
        }
        if (Math.hypot(p.pos.x - t.pos.x, p.pos.z - t.pos.z) > K.range || Math.abs(p.pos.y - t.pos.y) > 3) {
            return;
        }
        t.state = 'healing';
        const hp = Math.min(K.rate * K.tick, K.total - t.given);
        t.given += hp;
        this.heal(t, hp);
        if (Coop.running) {
            Net.broadcast({ t: 'th', i: t.id, h: hp });
        }
    },

    // Every client: the jar pulses and its owner glows; the owner's own client adds the HP.
    heal(t, hp) {
        const p = Players.get(t.owner);
        t.pulse = 1;
        this.sound('heal', t.pos);
        if (!p) {
            return;
        }
        Players.heal(p, hp, 0.3);
        if (Enemies.fx) {
            Enemies.fx.burst(this._v.set(p.pos.x, p.pos.y + 0.4, p.pos.z), 4, this.healColor, 0.8, 0.7, { up: 1.2 });
            Enemies.fx.burst(this.head(t, this._v), 3, this.healColor, 0.8, 0.6, { up: 1 });
        }
    },

    // Head and barrel move toward the wanted aim at their own speeds (every client).
    turn(t, dt) {
        const C = CONFIG.turret;
        const L = C.pitch;
        const dy = wrapAngle(t.aimYaw - t.head.rotation.y);
        t.head.rotation.y += Math.sign(dy) * Math.min(Math.abs(dy), C.turn * dt);
        const want = Math.max(L[0], Math.min(L[1], t.aimPitch));
        const dp = want - t.pitch;
        t.pitch += Math.sign(dp) * Math.min(Math.abs(dp), C.tilt * dt);
        t.tiltG.rotation.x = t.pitch;
        t.rec.aim.copy(this.dirOf(t.head.rotation.y, t.pitch, this._v));
    },

    // Nearest enemy in range, inside the tilt limits, with a clear line from the head. The one its
    // owner marked comes first.
    seek(t) {
        const cands = [];
        const marked = this.marked(t.owner);
        for (const e of Enemies.list) {
            if (e.dead || e.immune || e.friend) {
                continue;
            }
            const a = this.angles(t, e);
            if (a.ok && a.dist - e.radius <= t.cfg.range) {
                cands.push({ e, a });
            }
        }
        cands.sort((x, y) => (y.e === marked) - (x.e === marked) || x.a.dist - y.a.dist);
        for (let i = 0; i < cands.length && i < 4; i++) {
            const { e, a } = cands[i];
            const s = this.cast(t, this.dirOf(a.yaw, a.pitch, this._v2), a.dist + e.radius + 1);
            if (s && s.e) {
                return s.e;
            }
        }
        return null;
    },

    // A ray from the head along `dir`. Returns { e, part, hit } for the first visible thing it meets
    // (`e` null for a wall or floor), or null if it meets nothing.
    cast(t, dir, far) {
        const room = Game.room;
        if (!room) {
            return null;
        }
        const ray = Arsenal.ray;
        ray.set(this.head(t, this._v), dir);
        ray.far = far;
        for (const h of ray.intersectObject(room.group, true)) {
            if (!h.object.visible) {
                continue;
            }
            let part = null;
            let owner = null;
            for (let o = h.object; o; o = o.parent) {
                if (!part && o.userData.part) {
                    part = o.userData.part;
                }
                if (o.userData.enemy) {
                    owner = o.userData.enemy;
                    break;
                }
            }
            if (owner && owner.dead) {
                continue;
            }
            return { e: owner, part, hit: { point: h.point.clone(), object: h.object, distance: h.distance } };
        }
        return null;
    },

    // One shot along the barrel as it points now.
    fire(t) {
        const C = CONFIG.turret;
        const K = t.cfg;
        const dir = this.dirOf(t.head.rotation.y, t.pitch, new THREE.Vector3());
        const s = this.cast(t, dir, K.range + 1);
        const origin = this.head(t, new THREE.Vector3());
        const end = s ? s.hit.point : origin.clone().addScaledVector(dir, K.range);
        let slowed = 0;
        t.shots++;
        if (s && s.e) {
            const shot = {
                weapon: 'turret', mode: 'turret', damage: K.damage * (s.e === this.marked(t.owner) ? C.mark.damage : 1), origin, aim: dir, dirs: [dir],
                by: t.rec, owner: Players.get(t.owner), turret: true
            };
            const before = s.e.hp;
            const kind = Enemies.applyHit(s.e, s.part, s.hit, shot);
            t.dealt += Math.max(0, before - Math.max(0, s.e.hp));
            t.lastHit = kind || '';
            if (K.slow) {
                slowed = s.e.id;
                Enemies.slow(s.e, 'slime', K.slow[0], 1, K.slow[1]);
            }
            if (kind === 'kill') {
                t.kills++;
            }
        } else {
            t.lastHit = s ? 'wall' : 'miss';
            t.seekT = Math.min(t.seekT, 0.1);
        }
        Enemies.noise(t.pos, C.noise, 'shot', null, t.rec);
        this.shotFx(t, end);
        if (Coop.running) {
            const r = v => Math.round(v * 100) / 100;
            Net.broadcast({ t: 'tf', i: t.id, p: [r(end.x), r(end.y), r(end.z)], e: slowed });
        }
    },

    shotFx(t, end) {
        t.flashT = 0;
        t.flash.material.rotation = Math.random() * Math.PI;
        this.sound(t.kind === 'slime' ? 'slime' : 'fire', t.pos);
        this.tracer(t, end);
    },

    draw(t, dt) {
        const C = CONFIG.turret;
        // Rises out of its base while warming up, then a hit makes it duck.
        const grow = Math.min(1, t.age / 0.25);
        t.obj.scale.setScalar(0.3 + 0.7 * grow);
        const rise = WeaponKit.ease.outCubic(Math.min(1, t.age / C.warmup));
        t.hitT = Math.max(0, t.hitT - dt);
        t.head.position.y = C.eye - 0.22 * (1 - rise) - t.hitT * 0.25;
        // Eye: flickers while warming up, blinks faster and faster in the last 3 s.
        const left = C.life - t.age;
        const on = t.age < C.warmup ? Math.sin(t.age * 30) > 0
            : left > 3 || Math.sin(t.age * (left < 1 ? 45 : 18)) > 0;
        t.eye.visible = on;
        t.glow.visible = on;
        t.glow.scale.setScalar(0.42 + 0.05 * Math.sin(t.age * 7));
        if (t.kind === 'heal') {
            t.pulse = Math.max(0, t.pulse - dt * 3);
            const full = Math.max(0.04, 1 - t.given / t.cfg.total);
            t.eye.scale.y = full;
            t.eye.position.y = 0.1 - 0.21 * (1 - full);
            t.glow.position.y = t.eye.position.y;
            t.glow.scale.setScalar((0.55 + 0.4 * full) * (1 + 0.35 * t.pulse) + 0.05 * Math.sin(t.age * 4));
        }
        t.flashT += dt;
        t.flash.visible = t.flashT < 0.07;
        if (t.flash.visible) {
            t.flash.scale.setScalar(0.55 * (1 - t.flashT / 0.07) + 0.2);
        }
        t.fill.scale.x = Math.max(0.001, t.hp / t.maxHp);
        t.bar.rotation.y = Math.atan2(camera.position.x - t.pos.x, camera.position.z - t.pos.z);
    },

    // ------------------------------------------------------------------ tracers (looks only)

    muzzle(t, out) {
        this.dirOf(t.head.rotation.y, t.pitch, out).multiplyScalar(CONFIG.turret.barrel);
        return out.add(this.head(t, this._v3));
    },

    tracer(t, to) {
        let tr = this.tracers.find(x => !x.live);
        if (!tr) {
            const K = this.kit();
            const obj = new THREE.Group();
            const core = new THREE.Mesh(K.geo.tracer, K.mat.tracer);
            const glow = new THREE.Mesh(K.geo.tracerGlow, K.mat.tracerGlow);
            core.frustumCulled = glow.frustumCulled = false;
            obj.add(core, glow);
            this.group.add(obj);
            tr = { obj, core, glow, from: new THREE.Vector3(), dir: new THREE.Vector3(), end: new THREE.Vector3() };
            this.tracers.push(tr);
        }
        const M = this.kit().mat;
        const slime = t.kind === 'slime';
        tr.core.material = slime ? M.slimeTracer : M.tracer;
        tr.glow.material = slime ? M.slimeTracerGlow : M.tracerGlow;
        tr.slime = slime;
        this.muzzle(t, tr.from);
        tr.end.copy(to);
        tr.dir.copy(to).sub(tr.from);
        tr.dist = tr.dir.length();
        if (tr.dist < 0.05) {
            return;
        }
        tr.dir.multiplyScalar(1 / tr.dist);
        tr.d = 0;
        tr.hit = false;
        tr.live = true;
        tr.obj.visible = false;
        tr.obj.quaternion.setFromUnitVectors(this._v.set(0, 0, 1), tr.dir);
    },

    updateTracers(dt) {
        const C = CONFIG.turret;
        const len = 1.4;
        for (const tr of this.tracers) {
            if (!tr.live) {
                continue;
            }
            tr.d += C.speed * dt;
            const head = Math.min(tr.d, tr.dist);
            const tail = Math.max(0, Math.min(tr.d - len, tr.dist));
            if (!tr.hit && tr.d >= tr.dist) {
                tr.hit = true;
                if (Enemies.fx) {
                    if (tr.slime) {
                        Enemies.fx.burst(tr.end, 9, Enemies.slowColor, 2.2, 0.6, { grav: 7 });
                    } else {
                        Enemies.fx.burst(tr.end, 5, new THREE.Color(0xffd27a), 2.4, 0.3, { grav: 3 });
                    }
                }
            }
            if (head - tail < 0.01) {
                tr.live = false;
                tr.obj.visible = false;
                continue;
            }
            tr.obj.visible = true;
            tr.obj.position.copy(tr.from).addScaledVector(tr.dir, (head + tail) / 2);
            tr.obj.scale.set(1, 1, head - tail);
        }
    },

    // ------------------------------------------------------------------ dev view

    devDraw(t) {
        const C = CONFIG.turret;
        const K = this.kit();
        let d = t.dev;
        if (!d) {
            d = t.dev = {};
            d.ring = new THREE.LineLoop(K.geo.ring, K.mat.ring);
            d.line = this.lineTo(K.mat.aimLine);
            this.group.add(d.ring, d.line);
            d.label = document.createElement('div');
            d.label.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;font:11px/1.3 monospace;color:#fff;white-space:pre;' +
                'background:#000b;padding:3px 6px;border-radius:3px;border-left:3px solid #ffc04d';
            (document.getElementById('hud') || document.body).appendChild(d.label);
        }
        d.ring.position.set(t.pos.x, t.pos.y + 0.05, t.pos.z);
        d.ring.scale.setScalar(t.cfg.range);
        // Line from the barrel along where it points, to the range or what it would hit first.
        const pos = d.line.geometry.attributes.position;
        const a = this.muzzle(t, this._v2);
        const b = this.dirOf(t.head.rotation.y, t.pitch, this._v).multiplyScalar(t.cfg.range).add(this.head(t, this._v3));
        pos.setXYZ(0, a.x, a.y, a.z);
        pos.setXYZ(1, b.x, b.y, b.z);
        pos.needsUpdate = true;
        d.line.visible = t.state === 'aiming' || t.state === 'firing' || !this.authority();

        const deg = v => Math.round(v * 180 / Math.PI);
        const owner = Players.get(t.owner);
        const e = t.aimE;
        const lines = [
            `${t.kind.toUpperCase()} TURRET #${t.id}  ${owner ? owner.name || (owner.local ? 'you' : owner.id) : t.owner}  ${this.authority() ? t.state.toUpperCase() : 'remote'}`,
            `hp ${Math.max(0, Math.ceil(t.hp))}/${t.maxHp}  life ${Math.max(0, C.life - t.age).toFixed(1)}s${t.age < C.warmup ? '  warm ' + (C.warmup - t.age).toFixed(1) + 's' : ''}`,
            e && !e.dead ? `target ${e.type} #${e.id}  ${this.angles(t, e).dist.toFixed(1)}m  err ${deg(t.aimErr || 0)}°` : 'target none',
            `yaw ${deg(wrapAngle(t.head.rotation.y))}°  pitch ${deg(t.pitch)}° (${deg(C.pitch[0])}..${deg(C.pitch[1])})`,
            `shots ${t.shots}  dealt ${Math.round(t.dealt)}  kills ${t.kills}  last ${t.lastHit || '-'}`,
            t.kind === 'heal' ? `heals ${t.cfg.rate}/s  given ${Math.round(t.given)}/${t.cfg.total}`
                : `range ${t.cfg.range}m  ${t.cfg.rate}/s x ${t.cfg.damage}  cool ${Math.max(0, t.cool).toFixed(2)}s`
        ];
        const txt = lines.join('\n');
        if (d.txt !== txt) {
            d.txt = txt;
            d.label.textContent = txt;
        }
        const p = this._v.set(t.pos.x, t.pos.y + C.eye + 0.55, t.pos.z).project(camera);
        const show = p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2;
        d.label.style.display = show ? '' : 'none';
        if (show) {
            const x = (p.x + 1) / 2 * innerWidth;
            const y = (1 - p.y) / 2 * innerHeight;
            d.label.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -100%)`;
        }
    },

    dropDev(t) {
        const d = t.dev;
        if (!d) {
            return;
        }
        this.group.remove(d.ring, d.line);
        d.line.geometry.dispose();
        d.label.remove();
        t.dev = null;
    },

    // ------------------------------------------------------------------ co-op

    broadcast() {
        const r = v => Math.round(v * 100) / 100;
        this.syncT = CONFIG.turret.sync;
        Net.broadcast({
            t: 'tl', r: Game.roomKey,
            l: this.list.map(t => [t.id, t.owner, r(t.pos.x), r(t.pos.y), r(t.pos.z), r(t.yaw), Math.round(100 * t.hp / t.maxHp), r(t.age), r(t.aimYaw), r(t.aimPitch),
                this.KINDS.indexOf(t.kind), t.kind === 'heal' ? Math.round(100 * (1 - t.given / t.cfg.total)) : 0]),
            m: Array.from(this.marks).filter(([owner]) => this.marked(owner)).map(([owner, m]) => [owner, m.e.id, r(m.until - this.time)])
        });
    },

    // Guest: the host's turret list for its room.
    applyList(msg) {
        if (Net.isHost || !Game.room || msg.r !== Game.roomKey || !Array.isArray(msg.l)) {
            return;
        }
        const C = CONFIG.turret;
        const seen = new Set();
        for (const row of msg.l) {
            if (!Array.isArray(row) || row.length < 12 || !this.KINDS[row[10] | 0]) {
                continue;
            }
            const id = row[0] | 0;
            seen.add(id);
            const hp = Math.max(0, Math.min(100, +row[6] || 0)) / 100 * C.hp;
            let t = this.list.find(x => x.id === id);
            if (!t) {
                t = this.make(id, String(row[1]), new THREE.Vector3(+row[2] || 0, +row[3] || 0, +row[4] || 0), +row[5] || 0, hp, +row[7] || 0, this.KINDS[row[10] | 0]);
            } else if (hp < t.hp - 0.5) {
                t.hitT = 0.15;
            }
            t.hp = hp;
            t.age = +row[7] || t.age;
            t.aimYaw = +row[8] || 0;
            t.aimPitch = +row[9] || 0;
            if (t.kind === 'heal') {
                t.given = t.cfg.total * (1 - (+row[11] || 0) / 100);
            }
        }
        // Only our own mark matters here: the host's turrets do the aiming.
        const mine = (Array.isArray(msg.m) ? msg.m : []).find(m => Array.isArray(m) && m[0] === this.localId());
        const e = mine && Enemies.get(mine[1]);
        if (e) {
            this.setMark(this.localId(), e, Math.min(CONFIG.turret.mark.time, +mine[2] || 0));
        } else {
            this.marks.delete(this.localId());
        }
        for (const t of this.list.slice()) {
            if (!seen.has(t.id)) {
                this.destroy(t);
            }
        }
    },

    // Guest: one host turret shot, for the tracer and flash.
    applyFire(msg) {
        if (Net.isHost || !Array.isArray(msg.p)) {
            return;
        }
        const t = this.list.find(x => x.id === (msg.i | 0));
        if (!t) {
            return;
        }
        const p = new THREE.Vector3(+msg.p[0] || 0, +msg.p[1] || 0, +msg.p[2] || 0);
        t.shots++;
        this.shotFx(t, p);
        if (msg.e && t.cfg.slow) {
            Enemies.slow(Enemies.get(msg.e), 'slime', t.cfg.slow[0], 1, t.cfg.slow[1]);
        }
    },

    // Guest: a healing jar's dose. HP lives with its player, so only the owner's client adds it.
    applyHeal(msg) {
        const t = Net.isHost ? null : this.list.find(x => x.id === (msg.i | 0));
        if (t) {
            this.heal(t, Math.max(0, Math.min(t.cfg.total || 0, +msg.h || 0)));
        }
    }
};
