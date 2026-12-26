// Interface and gameplay sounds. The older ones (menu, Spitecap) are synthesized with the Web Audio
// API (oscillators and filtered noise); newer ones are mp3 files (`files`, media/audio), and new
// sounds should be files too. The context is only created on the first user gesture (never autoplays), and everything
// is silent and harmless when Web Audio is unavailable. Volume: Settings > Audio
// (`Sfx.setVolumes`): menu sounds are master x interface (`play`), gameplay sounds are master x
// effects (`at`: synthesized, `clip`: an mp3 from `files`; both placed in the room, quieter and
// duller with distance from the camera), music is master x music (`music` / `stopMusic`).
// Files are fetched and decoded on demand (`preload`); a file that fails to load stays silent.
//
// The aim is soft and warm: low, rounded notes (sine and triangle with a small overtone, like a
// felt mallet), slow attacks, almost no hiss, everything through a gentle low-pass and a short
// generated room reverb.
const Sfx = {
    ctx: null,
    bus: null,
    fx: null,
    dest: null,
    clean: null,
    musicBus: null,
    noiseBuf: null,
    failed: false,
    vol: { master: 0.8, ui: 0.7, sfx: 0.8, music: 0.6 },
    last: {},
    // Sound files (media/audio): a name -> one path, or several takes that `clip` picks from at
    // random. `bufs[name]` is a list of AudioBuffers, 'loading' or 'failed'.
    files: (() => {
        const f = {
            roar: 'media/audio/roar.mp3',
            charge: 'media/audio/charge.mp3',
            'music-hoardking': 'media/audio/music-hoardking.mp3'
        };
        // Hoardmane (hm-) and Hoard King (hk-) effects, media/audio/sfx/<name>-<take>.mp3: how many
        // takes of each.
        const takes = {
            'hm-step': 3, 'hm-grunt': 3, 'hm-growl': 2, 'hm-roar': 1, 'hm-whoosh': 2, 'hm-rummage': 3,
            'hm-clatter': 3, 'hm-squelch': 2, 'hm-puff': 1, 'hm-hiss': 1, 'hm-clink': 1, 'hm-snap': 1,
            'hm-rip': 1, 'hm-logbump': 1,
            'hk-step': 3, 'hk-grunt': 3, 'hk-growl': 2, 'hk-roar': 1, 'hk-whoosh': 2, 'hk-clatter': 2,
            'hk-rip': 1, 'hk-swing': 3, 'hk-tear': 1, 'hk-logroll': 2, 'hk-logbump': 2, 'hk-junkwave': 2,
            'hk-skid': 1, 'hk-chains': 1, 'hk-fallwarn': 2, 'hk-whistle': 1,
            // Room twists (js/twists.js): the card strip, then what the twists themselves need.
            'twist-tick': 2, 'twist-rise': 1, 'twist-bad': 1, 'twist-good': 1,
            'twist-boom': 1, 'twist-bounce': 1, 'twist-dash': 1, 'twist-coin': 1, 'twist-swap': 1,
            'twist-crack': 1, 'twist-shatter': 1, 'twist-shield': 1, 'twist-splat': 1, 'twist-acid': 1, 'twist-pop': 1,
            // Weapons (`Weapon.sound`): <weapon>-fire is the main attack, the others are named after the attack
            // or state they belong to (`ready`: the end of a reload, `hit`: it struck an enemy). Then turrets.
            'weapon-draw': 2,
            'shotgun-charge': 1, 'shotgun-charged': 1, 'shotgun-fire': 2, 'shotgun-ready': 1, 'shotgun-reload': 1,
            'rifle-fire': 3, 'rifle-ready': 1, 'rifle-reload': 1,
            'sniper-fire': 2, 'sniper-ready': 1, 'sniper-reload': 1,
            'pistols-fire': 3, 'pistols-hit': 2, 'pistols-ready': 1, 'pistols-reload': 1, 'pistols-throw': 1,
            'spear-charge': 1, 'spear-fire': 3, 'spear-hit': 2, 'spear-regrow': 1, 'spear-throw': 1,
            'hammer-fire': 2, 'hammer-hit': 2, 'hammer-impact': 1, 'hammer-slam': 1, 'hammer-slamAir': 1,
            'sword-fire': 3, 'sword-hit': 2, 'sword-wave': 1,
            'wand-spark': 3, 'wand-hit': 2, 'wand-blink': 1,
            'staff-wave': 2, 'staff-hit': 2, 'staff-ring': 1, 'magic-chain': 2, 'magic-empty': 1,
            'symbols-symbol': 3, 'symbols-clap': 1, 'magic-stick': 2, 'magic-full': 1, 'magic-blast': 2,
            'doll-conjure': 1, 'doll-needle': 2, 'doll-burst': 1, 'magic-needles': 1,
            'ragdoll-rise': 1, 'ragdoll-step': 2, 'ragdoll-hit': 2, 'ragdoll-break': 1, 'ragdoll-crush': 1,
            'wrench-fire': 2, 'wrench-hit': 2, 'wrench-mark': 1,
            'turret-break': 1, 'turret-fire': 2, 'turret-heal': 1, 'turret-place': 1, 'turret-slime': 2
        };
        for (const k in takes) {
            f[k] = [];
            for (let i = 1; i <= takes[k]; i++) {
                f[k].push('media/audio/sfx/' + k + '-' + i + '.mp3');
            }
        }
        return f;
    })(),
    bufs: {},
    wanted: [],
    song: null,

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
        // Recorded clips skip the warm low-pass (they are mixed already) but share the compressor.
        this.clean = ctx.createGain();
        this.clean.connect(comp);
        // Music goes straight out, so the compressor never pumps it.
        this.musicBus = ctx.createGain();
        this.musicBus.connect(ctx.destination);
        this.bus.connect(warm);
        this.fx.connect(warm);
        warm.connect(dry);
        warm.connect(verb);
        verb.connect(wet);
        dry.connect(comp);
        wet.connect(comp);
        comp.connect(ctx.destination);
        this.applyVolume();
        for (const name of this.wanted) {
            this.load(name);
        }
        this.wanted = [];
        this.startSong();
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

    setVolumes(master, ui, sfx, music) {
        this.vol.master = master;
        this.vol.ui = ui;
        if (sfx !== undefined) {
            this.vol.sfx = sfx;
        }
        if (music !== undefined) {
            this.vol.music = music;
        }
        this.applyVolume();
    },

    applyVolume() {
        if (this.bus) {
            const fx = Math.max(0, Math.min(1, this.vol.master * this.vol.sfx));
            this.bus.gain.value = Math.max(0, Math.min(1, this.vol.master * this.vol.ui));
            this.fx.gain.value = fx;
            this.clean.gain.value = fx * CONFIG.sfx.clips;
            this.musicBus.gain.value = Math.max(0, Math.min(1, this.vol.master * this.vol.music)) * CONFIG.sfx.music.level;
        }
    },

    // ---- recorded sounds

    // Starts fetching and decoding files ahead of time (before the first gesture: once it comes).
    preload(names) {
        for (const name of names) {
            if (this.ctx) {
                this.load(name);
            } else if (!this.wanted.includes(name)) {
                this.wanted.push(name);
            }
        }
    },

    // Every file name starting with `prefix` (for `preload`).
    group(prefix) {
        return Object.keys(this.files).filter(k => k.startsWith(prefix));
    },

    load(name) {
        const urls = this.files[name];
        if (!this.ctx || !urls || this.bufs[name] !== undefined) {
            return;
        }
        this.bufs[name] = 'loading';
        // Takes that fail to load are skipped (so swapping in fewer files never silences a sound);
        // only when none load is the sound 'failed'.
        Promise.all([].concat(urls).map(url => fetch(url)
            .then(r => {
                if (!r.ok) {
                    throw new Error(r.status);
                }
                return r.arrayBuffer();
            })
            .then(data => this.ctx.decodeAudioData(data))
            .catch(() => null)))
            .then(found => {
                const list = found.filter(Boolean);
                if (!list.length) {
                    throw new Error('no takes');
                }
                this.bufs[name] = list;
                if (this.song && this.song.name === name) {
                    this.startSong();
                }
            })
            .catch(() => {
                this.bufs[name] = 'failed';
            });
    },

    ready(name) {
        const b = this.bufs[name];
        if (b === undefined) {
            this.load(name);
        }
        return Array.isArray(b) ? b[Math.floor(Math.random() * b.length)] : null;
    },

    // Plays a recorded sound at a point in the room (or `pos` null: everywhere, unplaced).
    // o: gain, rate (playback speed, also pitch), reach (x the distances of `at`), delay (s),
    // gap (shortest time between two of this clip, default 0.12 s).
    clip(name, pos, o = {}) {
        const ctx = this.ctx;
        const buf = ctx && this.ready(name);
        if (!buf || ctx.state !== 'running' || this.vol.master * this.vol.sfx <= 0) {
            return;
        }
        const p = pos ? this.place(pos, o.reach || 1) : { gain: 1, f: 0, pan: 0 };
        if (!p) {
            return;
        }
        const now = ctx.currentTime;
        const key = 'c:' + name;
        if (now - (this.last[key] || -1) < (o.gap !== undefined ? o.gap : 0.12)) {
            return;
        }
        this.last[key] = now;
        try {
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.playbackRate.value = o.rate || 1;
            const nodes = this.chain(p, o.gain === undefined ? 1 : o.gain, this.clean, 18000);
            src.connect(nodes[0]);
            nodes.push(src);
            src.onended = () => {
                for (const n of nodes) {
                    try {
                        n.disconnect();
                    } catch (e) {
                    }
                }
            };
            src.start(now + 0.005 + (o.delay || 0));
        } catch (e) {
        }
    },

    // Music: one looping track at a time, faded in over `fade` s. Asking for the track already
    // playing does nothing, so it can be called every frame. Waits for the file if needed.
    music(name, fade) {
        if (this.song && this.song.name === name) {
            return;
        }
        this.stopMusic(1);
        this.song = { name, fade: fade === undefined ? CONFIG.sfx.music.fadeIn : fade, src: null, g: null };
        this.startSong();
    },

    startSong() {
        const s = this.song;
        const ctx = this.ctx;
        const buf = s && !s.src && ctx && this.ready(s.name);
        if (!buf) {
            return;
        }
        try {
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.loop = true;
            const g = ctx.createGain();
            const now = ctx.currentTime;
            g.gain.setValueAtTime(0, now);
            g.gain.linearRampToValueAtTime(1, now + Math.max(0.05, s.fade));
            src.connect(g);
            g.connect(this.musicBus);
            src.start(now + 0.01);
            s.src = src;
            s.g = g;
        } catch (e) {
        }
    },

    // Fades the music out over `fade` s and stops it.
    stopMusic(fade) {
        const s = this.song;
        this.song = null;
        if (!s || !s.src) {
            return;
        }
        const f = Math.max(0.05, fade === undefined ? CONFIG.sfx.music.fadeOut : fade);
        try {
            const now = this.ctx.currentTime;
            const v = s.g.gain.value;
            s.g.gain.cancelScheduledValues(now);
            s.g.gain.setValueAtTime(v, now);
            s.g.gain.linearRampToValueAtTime(0, now + f);
            s.src.onended = () => {
                s.src.disconnect();
                s.g.disconnect();
            };
            s.src.stop(now + f + 0.05);
        } catch (e) {
        }
    },

    // Where a sound at `pos` sits for the listener: gain (full within `near` x reach of the camera,
    // silent at `far` x reach), how far toward dull (`f`, 0..1) and the pan. Null when out of earshot.
    place(pos, reach) {
        const W = CONFIG.sfx.world;
        const cam = camera.position;
        const dx = pos.x - cam.x;
        const dz = pos.z - cam.z;
        const d = Math.hypot(dx, pos.y - cam.y, dz);
        const f = Math.max(0, Math.min(1, (d - W.near * reach) / ((W.far - W.near) * reach)));
        const gain = (1 - f) * (1 - f);
        if (gain < 0.01) {
            return null;
        }
        let pan = 0;
        if (d > 0.5) {
            // Camera right in the floor plane, from its yaw.
            const yaw = camera.rotation.y;
            const side = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, Math.hypot(dx, dz));
            pan = Math.max(-0.7, Math.min(0.7, side * 0.7));
        }
        return { gain, f, pan };
    },

    // gain -> low-pass -> panner -> `out`. Returns the nodes, the input first.
    chain(p, gain, out, bright) {
        const ctx = this.ctx;
        const W = CONFIG.sfx.world;
        const g = ctx.createGain();
        g.gain.value = p.gain * gain;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = (bright || W.bright) * Math.pow(W.dull / (bright || W.bright), p.f);
        lp.Q.value = 0.5;
        g.connect(lp);
        const nodes = [g, lp];
        if (ctx.createStereoPanner && p.pan) {
            const pan = ctx.createStereoPanner();
            pan.pan.value = p.pan;
            lp.connect(pan);
            pan.connect(out);
            nodes.push(pan);
        } else {
            lp.connect(out);
        }
        return nodes;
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
    // its side as it gets further. Effects volume, not interface. `reach` scales the distances.
    at(name, pos, reach = 1) {
        const ctx = this.ctx;
        const fn = this.world[name];
        if (!ctx || !fn || ctx.state !== 'running' || this.vol.master * this.vol.sfx <= 0 || !pos) {
            return;
        }
        const p = this.place(pos, reach);
        if (!p) {
            return;
        }
        const now = ctx.currentTime;
        const key = 'w:' + name;
        if (now - (this.last[key] || -1) < 0.03) {
            return;
        }
        this.last[key] = now;
        let nodes = [];
        try {
            nodes = this.chain(p, 1, this.fx);
            this.dest = nodes[0];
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
