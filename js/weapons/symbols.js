// Emberbrand Hands (rough): bare hands that write burning characters, no model of their own.
//   LMB   held: left and right take turns throwing a symbol that sticks and burns, up to five on one enemy.
//         A miss sticks to the wall or floor.
//   RMB   clap: every symbol you have out goes off, harder and wider the more there are on one enemy.
// The hands start bare: every throw inks a bit more of the tattoo (media/weapons/fx/tattoo.png) onto the hand that
// threw, from the wrist to the fingertips. It fades when they rest, and a clap burns it off. It dims with the mana.
// Symbols (media/weapons/fx/symbol-1..5.png), burning and blasts: js/magic.js.
Weapons.register('symbols', Magic.def({
    name: 'Emberbrand Hands',
    altName: 'Clap',
    about: { kind: 'Magic', main: 'Burning symbols that stick to enemies', alt: 'clap to blow them all up' },
    offset: [0, -0.2, -0.5],
    stats: {
        mag: 0, rate: 3, auto: true, damage: 10, pellets: 1, spread: 0, range: 25, hitDelay: 0.07, drawTime: 0.4,
        kick: { back: 0.012, up: 0.012, roll: 0.03 }
    },
    replayAtSwing: true,
    main: 'symbol',
    cost: { symbol: 5, clap: 10 },
    // Highest damage per mode, also used by the co-op host to clamp guest shots.
    modeDamage: { symbol: 10, clap: 0 },
    // speed: m/s, range: metres, hit: metres it may miss a body by, size: metres it is drawn.
    throw: { damage: 10, speed: 34, range: 25, hit: 0.15, size: 0.95 },
    // Tattoos: how much of a hand one throw inks, seconds of rest before it fades, how much fades a second.
    ink0: { step: 0.25, hold: 4, fade: 0.25 },
    // How much larger than usual the hands are drawn.
    big: 0.22,
    // Seconds: the hands meet at `hit`, `time` is the whole move.
    clap: { hit: 0.16, time: 0.5 },
    altEvery: 0.5,
    noise: 18,
    color: 0x3f9bff,
    sprintYaw: 0,
    // Where the hands are when nothing else is asked of them (`hold` and its mirror image).
    hands: {
        left: { p: [-0.165, 0.005, 0], fingers: [0.24, 0.8, -0.55], back: [-0.3, 0.5, 0.85], curl: 0.25 },
        right: { p: [0.165, 0.005, 0], fingers: [-0.24, 0.8, -0.55], back: [0.3, 0.5, 0.85], curl: 0.25 }
    },
    // The other poses, the right hand's; `build` mirrors them for the left.
    // A throw: `load` (drawn back, fingers closing round the character), `push` (palm out, fingers spread),
    // `flick` (the wrist drops after it), `swing` (back round the outside). `ready`: the hand whose turn is next.
    load: { p: [0.2, 0.035, 0.05], fingers: [-0.5, 0.7, -0.5], back: [0.75, 0.25, 0.6], curl: 0.6 },
    push: { p: [0.065, 0.09, -0.27], fingers: [-0.1, 0.98, 0.05], back: [0.05, 0.02, 1], curl: -0.2 },
    flick: { p: [0.05, 0.055, -0.29], fingers: [-0.3, 0.5, -0.8], back: [0.1, 0.85, 0.5], curl: 0.08 },
    swing: { p: [0.22, -0.045, -0.12], fingers: [-0.35, 0.5, -0.8], back: [0.55, 0.65, 0.5], curl: 0.4 },
    ready: { p: [0.18, 0.045, 0.01], fingers: [-0.4, 0.8, -0.4], back: [0.55, 0.3, 0.8], curl: 0.42 },
    wide: { p: [0.27, 0.03, -0.03], fingers: [0.1, 0.8, -0.6], back: [0.95, 0.1, 0.35], curl: 0 },
    meet: { p: [0.021, 0.045, -0.12], fingers: [0, 0.72, -0.7], back: [1, 0, 0.12], curl: -0.05 },

    build(b) {
        const model = b.part(b.group());
        const palms = [-1, 1].map(s => b.group(model, [0.17 * s, 0, 0]));
        // Worn on the wrists (`onHands`), in the hand's space: linen strips, a string of beads, paper charms.
        // Pictures: media/weapons/skin/symbols.png.
        const low = b.lod === 'potato';
        const cuffs = [-1, 1].map(s => {
            const g = b.group(model);
            b.loft([[0, 0.0022, 0.036, 0.0272, 0.0195], [0, 0.0024, 0.0385, 0.0315, 0.0238], [0, 0.0025, 0.056, 0.0355, 0.0272], [0, 0.0025, 0.088, 0.0375, 0.0305], [0, 0.0025, 0.118, 0.041, 0.034], [0, 0.0025, 0.123, 0.037, 0.03]],
                'linen', g, { rows: 9, radial: 16, u: 0.8, from: s * 0.2, ends: true, endTint: 0x4a4038 });
            b.loft([[0, 0.0025, 0.046, 0.033, 0.0252], [0, 0.0025, 0.0475, 0.0372, 0.0294], [0, 0.0025, 0.0545, 0.0378, 0.03], [0, 0.0025, 0.056, 0.034, 0.0262]],
                'cord', g, { rows: 3, radial: 16, u: 0.3 });
            const n = low ? 8 : 13;
            const bead = new THREE.SphereGeometry(0.0062, b.n(6, 4), b.n(4, 3));
            for (let i = 0; i < n; i++) {
                const a = i / n * Math.PI * 2;
                b.paint(b.mesh(bead, b.skin(), g, [Math.cos(a) * 0.0405, 0.0025 + Math.sin(a) * 0.0325, 0.066], [0, 0, a]), 'bead', { u: [i * 0.13, i * 0.13 + 0.12] });
            }
            b.bit('charm1', 0.019, g, [s * 0.012, 0.0355, 0.066], [1.35, s * 0.12, 0], { hang: true });
            b.bit('charm2', 0.017, g, [-s * 0.016, 0.034, 0.068], [1.2, -s * 0.2, 0], { hang: true });
            b.bit('ends', 0.034, g, [s * 0.036, 0.006, 0.09], [0, s * Math.PI / 2, 0], { hang: true });
            b.bake(g, low ? 0.4 : 0.7);
            return g;
        });
        return { model, palms, cuffs, muzzle: palms[1] };
    },

    dress(w) {
        const flip = o => ({ p: [-o.p[0], o.p[1], o.p[2]], fingers: [-o.fingers[0], o.fingers[1], o.fingers[2]], back: [-o.back[0], o.back[1], o.back[2]], curl: o.curl });
        w.data.poses = { hold: [this.hands.left, this.hands.right] };
        for (const k of ['load', 'push', 'flick', 'swing', 'ready', 'wide', 'meet']) {
            const o = this[k];
            w.data.poses[k] = [flip(o), { p: o.p, fingers: o.fingers, back: o.back, curl: o.curl }];
        }
        // The next character, forming in front of the hand that will throw it.
        w.parts.glyphs = this.GLYPHS.map(n => {
            const m = w.b.part(TwistKit.pic('weapons/fx/symbol-' + n, 'soft', 'face'));
            w.parts.model.add(m);
            m.visible = false;
            return m;
        });
    },

    GLYPHS: [1, 2, 3, 4, 5],

    initExtra(w) {
        Object.assign(w.data, { thrown: [-9, -9], inked: [0, 0], shown: [0, 0], restT: 0, inks: [this.ink(), this.ink()], worn: [], met: false });
        // The wraps join the hands, whose batch cannot merge painted meshes.
        for (const g of w.parts.cuffs) {
            g.traverse(o => {
                o.userData.noBatch = true;
            });
        }
    },

    side(w) {
        return w.shots % 2;
    },
    muzzle(w, side) {
        return w.parts.palms[side ? 1 : 0];
    },

    // ---- the tattoos

    // One hand's ink: a picture shown up to `ink` (0 at the wrist, 1 at the middle fingertip) with a bright ragged
    // edge, that glows evenly (`base`) and in a band `wave` strong around `head`.
    ink() {
        return new THREE.ShaderMaterial({
            uniforms: { map: { value: TwistKit.tex('weapons/fx/tattoo') }, ink: { value: 0 }, base: { value: 0.6 }, head: { value: -1 }, wave: { value: 0 } },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: 'uniform sampler2D map; uniform float ink; uniform float base; uniform float head; uniform float wave; varying vec2 vUv;' +
                'void main() { vec4 t = texture2D(map, vUv); float d = (vUv.y - head) * 4.5; float g = base + wave * exp(-d * d);' +
                'float y = vUv.y + 0.025 * sin(vUv.x * 47.0) + 0.02 * sin(vUv.x * 19.0 + 2.0); float e = ink * 1.12 - 0.05;' +
                'float on = 1.0 - smoothstep(e - 0.03, e + 0.03, y); g += 0.9 * exp(-60.0 * (y - e) * (y - e));' +
                'vec3 c = mix(vec3(0.02, 0.16, 0.85), t.rgb, clamp(0.25 + g, 0.0, 1.0)); gl_FragColor = vec4(mix(c, vec3(0.9, 0.98, 1.0), clamp(g - 1.0, 0.0, 0.8)), clamp(t.a * (0.55 + 1.1 * g), 0.0, 1.0) * on); }',
            transparent: true, depthWrite: false,
            polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4
        });
    },

    // Called when hands start or stop holding this weapon: the ink is a second skin on the backs of the hands.
    onHands(w, hands) {
        for (const m of w.data.worn) {
            if (m.parent) {
                m.parent.remove(m);
            }
        }
        w.data.worn.length = 0;
        w.parts.cuffs.forEach((g, i) => {
            g.visible = !!hands;
            (hands ? hands.both[i].root : w.parts.model).add(g);
        });
        if (hands) {
            hands.both.forEach((h, i) => {
                for (const skin of h.meshes.shell) {
                    const m = new THREE.Mesh(skin.geometry, w.data.inks[i]);
                    m.renderOrder = 2;
                    skin.add(m);
                    w.data.worn.push(m);
                }
            });
        }
    },

    dispose(w) {
        this.onHands(w, null);
        w.data.inks.forEach(m => m.dispose());
    },

    // ---- casting

    onFire(w, side, o) {
        if (!w.remote) {
            Magic.spend(this.cost[o.mode] || 0);
        }
        if (o.mode === 'symbol') {
            const d = w.data;
            d.thrown[side] = w.time;
            d.inked[side] = Math.min(1, d.inked[side] + this.ink0.step);
            d.restT = 0;
        }
    },

    launch(w, shot) {
        if (shot.mode === 'symbol') {
            Magic.symbol(w, shot, this.throw, (w.shots + 4) % 5);
            return;
        }
        // Everyone's copy takes its symbols off the walls; the host sets the blasts off.
        w.data.inked[0] = w.data.inked[1] = 0;
        const mine = Magic.stuck.filter(s => s.w === w);
        Magic.stuck = Magic.stuck.filter(s => s.w !== w);
        if (!w.remote) {
            Enemies.shake(0.15);
            if (!Enemies.puppets) {
                Magic.detonate(Players.local, mine.map(s => s.pos.clone().addScaledVector(s.normal, 0.15)));
            }
        }
    },

    out(w) {
        return Magic.symbolCount(Players.local.id, w);
    },

    altCast(w) {
        w.data.buffer = 0;
        // With nothing out it is just a clap, for free.
        if (this.out(w) && !Magic.can(this.cost.clap)) {
            Magic.refuse();
            return;
        }
        w.data.met = false;
        w.setState('clasp');
    },

    altTick(w, dt, move) {
        if (w.state === 'clasp') {
            if (!w.remote && !w.data.met && w.actT >= this.clap.hit - this.stats.hitDelay) {
                w.data.met = true;
                if (this.out(w)) {
                    w.fire({ mode: 'clap', cooldown: 0.25 });
                } else {
                    w.sound('clap', { gain: CONFIG.sfx.weapons.own * 0.6 });
                }
            }
            if (w.actT >= this.clap.time) {
                w.setState('ready', false);
            }
            return;
        }
        Magic.base.altTick.call(this, w, dt, move);
    },

    // A teammate's: the fire event must not end the clap that is on its hands.
    replay(w, o) {
        if (o.mode !== 'clap' && w.state !== 'ready') {
            w.setState('ready', false);
        }
        w.fire(o);
    },

    // Host: it stuck to someone.
    landed(shot, e, point, part) {
        if (shot.mode === 'symbol') {
            Magic.brand(e, shot, part);
        }
    },

    // Co-op, host. A symbol leaves in one message and reports who it hit in another; one that never does is on
    // the wall it was thrown at, which the host works out by itself.
    check(shot, hits, by, N) {
        const now = performance.now() / 1000;
        const S = this.throw;
        const life = CONFIG.magic.symbol.time;
        N.symbols = N.symbols.filter(p => now - p.t < p.d / S.speed + life);
        if (shot.mode === 'clap') {
            const there = p => now - p.t > p.d / S.speed - 0.1;
            const walls = N.symbols.filter(p => p.wall && there(p)).map(p => p.wall.pos.clone().addScaledVector(p.wall.normal, 0.15));
            N.symbols = N.symbols.filter(p => !there(p));
            Magic.detonate(by, walls);
            return [];
        }
        if (!hits.length) {
            const wall = Magic.wallOn(shot.origin, shot.aim, S.range);
            N.symbols.push({ t: now, o: shot.origin.clone(), dir: shot.aim.clone(), wall, d: wall ? wall.d : S.range });
            return hits;
        }
        return Magic.matchHit(N.symbols, shot, hits, S, 0.95);
    },

    // ---- looks

    handPose(w, H) {
        const K = WeaponKit;
        const d = w.data;
        const P = d.poses;
        [H.left, H.right].forEach((h, i) => {
            const t = w.time - d.thrown[i];
            const other = w.time - d.thrown[1 - i];
            h.pop(this.big);
            // While casting, the hand whose turn it is comes up and draws the character.
            if (w.shots % 2 === i && other < 1.2) {
                h.to(P.ready[i], K.e('inOutCubic', other, 0.05, 0.28) * (1 - K.e('inOutCubic', other, 0.7, 1.2)));
            }
            if (t < 0.62) {
                h.track(t, [[0, 0.045, P.load[i], 'outCubic'], [0.045, 0.115, P.push[i], 'outCubic'], [0.15, 0.25, P.flick[i], 'inOutCubic'], [0.25, 0.42, P.swing[i], 'inOutCubic'], [0.4, 0.62, P.hold[i], 'inOutCubic']]);
                // Fingers snap open one after another, then close again.
                for (let f = 0; f < 5; f++) {
                    h.bend(f, 0.35 * K.hump(t, 0, 0.08 + f * 0.012) - 0.18 * K.hump(t, 0.06 + f * 0.012, 0.24));
                }
            }
            // The body follows the throw: the other hand is pulled back a little.
            h.nudge(0, 0, 0.03 * K.hump(other, 0.03, 0.3));
            // At rest they are never quite still.
            const calm = Math.min(1, Math.max(0, t - 0.6) * 2);
            for (let f = 0; f < 5; f++) {
                h.bend(f, calm * 0.09 * Math.sin(w.time * 2.1 - f * 0.7 + i * 2));
            }
            h.nudge(0, 0.004 * Math.sin(w.time * 1.7 + i * 2), 0.003 * Math.sin(w.time * 1.1 + i));
            if (w.state === 'clasp') {
                h.track(w.actT, [[0, 0.09, P.wide[i], 'outCubic'], [0.09, this.clap.hit, P.meet[i], 'inCubic'], [0.3, this.clap.time, P.hold[i], 'inOutCubic']]);
            }
        });
    },

    charge(w) {
        return w.remote ? 0.7 : Magic.free() ? 1 : Magic.mana / CONFIG.magic.mana;
    },

    effects(w, dt) {
        const K = WeaponKit;
        const d = w.data;
        const k = this.charge(w);
        const clap = w.state === 'clasp' ? w.actT : -1;
        if (!w.hands) {
            return;
        }
        w.hands.both.forEach((h, i) => {
            const U = d.inks[i].uniforms;
            const t = clap >= 0 ? clap : w.time - d.thrown[i];
            // What it has inked glides in, and burns off quickly after a clap.
            d.shown[i] += (d.inked[i] - d.shown[i]) * (1 - Math.exp(-(d.inked[i] > d.shown[i] ? 9 : clap >= 0 ? 7 : 3) * dt));
            U.ink.value = d.shown[i];
            U.base.value = (0.15 + 0.55 * k) * (0.92 + 0.08 * Math.sin(w.time * 3 + i)) + (clap >= this.clap.hit ? 0.9 * Math.max(0, 1 - (clap - this.clap.hit) / 0.25) : 0);
            U.head.value = -0.2 + 1.5 * K.clamp(t / 0.18);
            U.wave.value = 1.3 * (1 - K.e('inCubic', t, 0.12, 0.35));
            // Where the next symbol leaves from: just off the palm.
            const at = w.parts.palms[i].position.copy(h.root.position);
            at.y += 0.03;
            at.z -= 0.05;
            const n = w.fx.rate('ember' + i, t < 0.2 ? 70 : 7 * k * d.shown[i], dt);
            for (let j = 0; j < n; j++) {
                const p = at.clone().add(K.sphereDir().multiplyScalar(0.04));
                w.fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.08), life: K.rand(0.3, 0.7), size: 0.0035, sizeEnd: 0.001, color: j % 3 ? this.color : 0xd8f4ff, additive: true, opacity: 0.8, drag: 2, gravity: -0.35 });
            }
        });
        d.restT += dt;
        if (d.restT > this.ink0.hold) {
            d.inked = d.inked.map(v => Math.max(0, v - this.ink0.fade * dt));
        }
        // The character in the next hand.
        const next = w.shots % 2;
        const since = w.time - Math.max(d.thrown[0], d.thrown[1]);
        const grown = clap >= 0 || w.state !== 'ready' ? 0 : K.e('outBack', since, 0.12, 0.3) * (1 - K.e('inCubic', since, 0.7, 1));
        w.parts.glyphs.forEach((m, i) => {
            m.visible = i === w.shots % 5 && grown > 0.02;
            if (m.visible) {
                const at = w.parts.palms[next].position;
                m.position.set(at.x * 0.86, at.y + 0.1, at.z - 0.06);
                m.scale.setScalar(0.085 * grown * (1 + 0.05 * Math.sin(w.time * 20)));
            }
        });
        // The graphics settings may have swapped the hands' shapes.
        for (const m of d.worn) {
            if (m.geometry !== m.parent.geometry) {
                m.geometry = m.parent.geometry;
            }
        }
    },

    status(w) {
        const n = this.out(w);
        return n ? n + (n === 1 ? ' symbol out' : ' symbols out') : 'No symbols out';
    }
}));
