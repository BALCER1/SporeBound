// Interface sounds, synthesized with the Web Audio API (oscillators and filtered noise), so there
// are no files to load. The context is only created on the first user gesture (never autoplays),
// and everything is silent and harmless when Web Audio is unavailable. Volume: Settings > Audio
// (`Sfx.setVolumes`): menu sounds are master x interface (`play`), the few gameplay sounds are
// master x effects (`at`: placed in the room, quieter and duller with distance from the camera).
//
// The aim is soft and warm: low, rounded notes (sine and triangle with a small overtone, like a
// felt mallet), slow attacks, almost no hiss, everything through a gentle low-pass and a short
// generated room reverb.
const Sfx = {
    ctx: null,
    bus: null,
    fx: null,
    dest: null,
    noiseBuf: null,
    failed: false,
    vol: { master: 0.8, ui: 0.7, sfx: 0.8 },
    last: {},

    init() {
        this.unlock = this.unlock.bind(this);
        for (const type of ['pointerdown', 'keydown', 'touchstart']) {
            addEventListener(type, this.unlock, { capture: true, passive: true });
        }
    },

    unlock() {
        if (this.failed) {
            return;
        }
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) {
                this.failed = true;
                return;
            }
            try {
                this.build(new AC());
            } catch (e) {
                this.ctx = null;
                this.failed = true;
                return;
            }
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        if (this.ctx.state === 'running') {
            for (const type of ['pointerdown', 'keydown', 'touchstart']) {
                removeEventListener(type, this.unlock, { capture: true });
            }
        }
    },

    // bus (interface volume) and fx (effects volume) -> warm low-pass -> dry + short reverb ->
    // soft compressor -> speakers.
    build(ctx) {
        const C = CONFIG.sfx;
        this.ctx = ctx;
        this.bus = ctx.createGain();
        this.fx = ctx.createGain();
        const warm = ctx.createBiquadFilter();
        warm.type = 'lowpass';
        warm.frequency.value = C.warmth;
        warm.Q.value = 0.5;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.ratio.value = 3;
        comp.attack.value = 0.01;
        comp.release.value = 0.25;
        const dry = ctx.createGain();
        dry.gain.value = 1;
        const wet = ctx.createGain();
        wet.gain.value = C.reverb;
        const verb = ctx.createConvolver();
        verb.buffer = this.room(ctx, C.room);
        this.bus.connect(warm);
        this.fx.connect(warm);
        warm.connect(dry);
        warm.connect(verb);
        verb.connect(wet);
        dry.connect(comp);
        wet.connect(comp);
        comp.connect(ctx.destination);
        this.applyVolume();
    },

    // A small, dark room: stereo noise with an exponential tail, softened toward the end.
    room(ctx, seconds) {
        const len = Math.floor(ctx.sampleRate * seconds);
        const buf = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
            const d = buf.getChannelData(c);
            let lp = 0;
            for (let i = 0; i < len; i++) {
                const t = i / len;
                lp += ((Math.random() * 2 - 1) - lp) * (0.5 - 0.4 * t);
                d[i] = lp * Math.pow(1 - t, 3);
            }
        }
        return buf;
    },

    setVolumes(master, ui, sfx) {
        this.vol.master = master;
        this.vol.ui = ui;
        if (sfx !== undefined) {
            this.vol.sfx = sfx;
        }
        this.applyVolume();
    },

    applyVolume() {
        if (this.bus) {
            this.bus.gain.value = Math.max(0, Math.min(1, this.vol.master * this.vol.ui));
            this.fx.gain.value = Math.max(0, Math.min(1, this.vol.master * this.vol.sfx));
        }
    },

    // Plays one named sound. Repeats of the same sound closer than `CONFIG.sfx.gap` are dropped.
    play(name) {
        const ctx = this.ctx;
        const fn = this.sounds[name];
        if (!ctx || !fn || ctx.state !== 'running' || this.vol.master * this.vol.ui <= 0) {
            return;
        }
        const now = ctx.currentTime;
        const gap = (CONFIG.sfx.gap[name] !== undefined ? CONFIG.sfx.gap[name] : CONFIG.sfx.gap.any);
        if (now - (this.last[name] || -1) < gap) {
            return;
        }
        this.last[name] = now;
        try {
            fn.call(this, now + 0.005);
        } catch (e) {
        }
    },

    // Plays one gameplay sound from `world` at a point in the room: full volume within
    // `CONFIG.sfx.world.near` m of the camera, silent at `far`, duller (low-pass) and panned toward
    // its side as it gets further. Effects volume, not interface.
    at(name, pos) {
        const ctx = this.ctx;
        const fn = this.world[name];
        const W = CONFIG.sfx.world;
        if (!ctx || !fn || ctx.state !== 'running' || this.vol.master * this.vol.sfx <= 0 || !pos) {
            return;
        }
        const cam = camera.position;
        const dx = pos.x - cam.x;
        const dz = pos.z - cam.z;
        const d = Math.hypot(dx, pos.y - cam.y, dz);
        const f = Math.max(0, Math.min(1, (d - W.near) / (W.far - W.near)));
        const gain = (1 - f) * (1 - f);
        if (gain < 0.01) {
            return;
        }
        const now = ctx.currentTime;
        const key = 'w:' + name;
        if (now - (this.last[key] || -1) < 0.03) {
            return;
        }
        this.last[key] = now;
        const nodes = [];
        try {
            const g = ctx.createGain();
            g.gain.value = gain;
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.value = W.bright * Math.pow(W.dull / W.bright, f);
            lp.Q.value = 0.5;
            g.connect(lp);
            nodes.push(g, lp);
            let out = lp;
            if (ctx.createStereoPanner && d > 0.5) {
                // Camera right in the floor plane, from its yaw.
                const yaw = camera.rotation.y;
                const side = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, Math.hypot(dx, dz));
                const pan = ctx.createStereoPanner();
                pan.pan.value = Math.max(-0.7, Math.min(0.7, side * 0.7));
                lp.connect(pan);
                nodes.push(pan);
                out = pan;
            }
            out.connect(this.fx);
            this.dest = g;
            fn.call(this, now + 0.005);
        } catch (e) {
        }
        this.dest = null;
        // Let go of the per-sound nodes once the longest sound has died away.
        setTimeout(() => {
            for (const n of nodes) {
                try {
                    n.disconnect();
                } catch (e) {
                }
            }
        }, 4000);
    },

    // One oscillator note with a soft envelope. `o.to` glides the pitch, `o.lp` adds a low-pass,
    // `o.attack` / `o.hold` shape the start.
    tone(t, freq, dur, o = {}) {
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(freq, t);
        if (o.to) {
            osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
        }
        if (o.detune) {
            osc.detune.value = o.detune;
        }
        const peak = (o.gain || 0.2) * CONFIG.sfx.level;
        const attack = o.attack || 0.008;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + attack);
        if (o.hold) {
            g.gain.setValueAtTime(peak, t + attack + o.hold);
        }
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        let out = g;
        osc.connect(g);
        if (o.lp) {
            const f = ctx.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = o.lp;
            g.connect(f);
            out = f;
        }
        out.connect(this.dest || this.bus);
        osc.start(t);
        osc.stop(t + dur + 0.05);
    },

    // A soft mallet note: a round fundamental, a faint overtone that dies fast and a low body.
    mallet(t, freq, dur, gain = 0.16) {
        this.tone(t, freq, dur, { gain, attack: 0.006, lp: 2400 });
        this.tone(t, freq * 2, dur * 0.35, { gain: gain * 0.18, attack: 0.004, lp: 3000 });
        this.tone(t, freq / 2, dur * 0.6, { type: 'triangle', gain: gain * 0.35, attack: 0.01, lp: 600 });
    },

    // A low, short thump for presses: a pitch drop gives it weight.
    thump(t, from, to, gain = 0.3) {
        this.tone(t, from, 0.16, { to, glide: 0.09, gain, attack: 0.004, lp: 900 });
    },

    // Filtered noise (`o.type` is the filter: bandpass, lowpass, highpass). Used sparingly.
    noise(t, dur, o = {}) {
        const ctx = this.ctx;
        if (!this.noiseBuf) {
            const len = Math.floor(ctx.sampleRate * 1.5);
            this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
            const d = this.noiseBuf.getChannelData(0);
            for (let i = 0; i < len; i++) {
                d[i] = Math.random() * 2 - 1;
            }
        }
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = o.type || 'lowpass';
        f.frequency.setValueAtTime(o.freq || 800, t);
        if (o.to) {
            f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
        }
        f.Q.value = o.q || 0.7;
        const g = ctx.createGain();
        const peak = (o.gain || 0.05) * CONFIG.sfx.level;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + (o.attack || 0.01));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f);
        f.connect(g);
        g.connect(this.dest || this.bus);
        src.start(t, Math.random() * 0.5);
        src.stop(t + dur + 0.05);
    },

    // Notes (Hz): a calm D major pentatonic, low.
    sounds: {
        // Barely there: a soft, low wooden tick.
        hover(t) {
            this.tone(t, 587, 0.07, { gain: 0.045, attack: 0.006, lp: 1400 });
            this.tone(t, 294, 0.06, { type: 'triangle', gain: 0.03, attack: 0.004, lp: 700 });
        },
        // A felted "thock": low thump plus a short round note.
        click(t) {
            this.thump(t, 190, 95, 0.32);
            this.mallet(t + 0.005, 440, 0.22, 0.09);
        },
        back(t) {
            this.thump(t, 160, 80, 0.3);
            this.mallet(t + 0.005, 330, 0.24, 0.08);
        },
        // Two soft notes rising, with a gentle swell.
        open(t) {
            this.thump(t, 150, 80, 0.2);
            this.mallet(t + 0.01, 294, 0.45, 0.11);
            this.mallet(t + 0.09, 440, 0.55, 0.1);
        },
        close(t) {
            this.thump(t, 140, 75, 0.2);
            this.mallet(t + 0.01, 440, 0.4, 0.1);
            this.mallet(t + 0.08, 294, 0.5, 0.1);
        },
        // Low and muted, never harsh.
        error(t) {
            this.thump(t, 120, 70, 0.3);
            this.tone(t, 185, 0.32, { type: 'triangle', gain: 0.12, attack: 0.01, lp: 600 });
            this.tone(t + 0.13, 165, 0.4, { type: 'triangle', gain: 0.12, attack: 0.01, lp: 550 });
        },
        join(t) {
            [294, 370, 440].forEach((f, i) => this.mallet(t + i * 0.09, f, 0.6, 0.1));
        },
        leave(t) {
            [440, 370, 294].forEach((f, i) => this.mallet(t + i * 0.09, f, 0.6, 0.09));
        },
        // A warm swell into a soft chord.
        start(t) {
            this.noise(t, 0.9, { freq: 180, to: 1400, gain: 0.05, attack: 0.4 });
            this.thump(t + 0.32, 130, 60, 0.32);
            [147, 220, 294, 370].forEach((f, i) => this.tone(t + 0.32 + i * 0.05, f, 1.6, { gain: 0.07, attack: 0.06, lp: 1500 }));
            this.mallet(t + 0.5, 587, 1.0, 0.06);
        },
        complete(t) {
            [294, 370, 440, 587].forEach((f, i) => this.mallet(t + i * 0.13, f, 1.1, 0.1));
            [147, 220].forEach(f => this.tone(t, f, 1.8, { gain: 0.06, attack: 0.15, lp: 1000 }));
        },
        // A slow, low fall with a long dark tail.
        death(t) {
            this.thump(t, 110, 45, 0.4);
            this.tone(t, 147, 2.2, { type: 'triangle', to: 73, gain: 0.12, attack: 0.05, lp: 500 });
            this.tone(t + 0.15, 110, 2.4, { to: 55, gain: 0.12, attack: 0.15 });
            this.tone(t + 0.3, 220, 1.6, { to: 175, gain: 0.05, attack: 0.2, lp: 700 });
            this.noise(t, 1.6, { freq: 500, to: 90, gain: 0.05, attack: 0.08 });
        }
    },

    // Gameplay sounds for `at` (still warm and rounded, but heavier than the menu set).
    world: {
        // Mortar launch: a deep, hollow "thoomp" out of a tube, then a short breath of air.
        mortar(t) {
            this.thump(t, 150, 48, 0.5);
            this.tone(t, 95, 0.45, { to: 42, glide: 0.3, gain: 0.32, attack: 0.004, lp: 500 });
            this.tone(t + 0.01, 230, 0.16, { type: 'triangle', to: 150, gain: 0.08, attack: 0.003, lp: 900 });
            this.noise(t, 0.35, { freq: 700, to: 140, gain: 0.12, attack: 0.005 });
        },
        // All three barrels at once: three thumps a hair apart, lower and longer.
        mortarHeavy(t) {
            [0, 0.025, 0.05].forEach((d, i) => this.thump(t + d, 135 - i * 12, 40, 0.42));
            this.tone(t, 80, 0.7, { to: 34, glide: 0.45, gain: 0.4, attack: 0.004, lp: 420 });
            this.tone(t + 0.01, 190, 0.22, { type: 'triangle', to: 120, gain: 0.09, attack: 0.003, lp: 800 });
            this.noise(t, 0.55, { freq: 600, to: 110, gain: 0.16, attack: 0.006 });
        },
        // Impact: a soft, low boom and a puff of spores (no crack).
        boom(t) {
            this.tone(t, 70, 0.7, { to: 30, glide: 0.5, gain: 0.42, attack: 0.006, lp: 380 });
            this.noise(t, 0.8, { freq: 900, to: 100, gain: 0.22, attack: 0.008 });
            this.noise(t + 0.03, 0.5, { type: 'bandpass', freq: 1400, to: 500, q: 0.9, gain: 0.05, attack: 0.02 });
        },
        boomHeavy(t) {
            this.tone(t, 60, 1.1, { to: 26, glide: 0.8, gain: 0.5, attack: 0.008, lp: 340 });
            this.tone(t + 0.04, 95, 0.6, { type: 'triangle', to: 45, gain: 0.16, attack: 0.01, lp: 400 });
            this.noise(t, 1.2, { freq: 800, to: 80, gain: 0.28, attack: 0.01 });
            this.noise(t + 0.05, 0.7, { type: 'bandpass', freq: 1200, to: 400, q: 0.9, gain: 0.06, attack: 0.03 });
        }
    }
};

Sfx.init();
