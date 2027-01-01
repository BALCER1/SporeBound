// Every sound in the game: mp3 files in media/audio (`files`), nothing is made in code. The context is only
// created on the first user gesture (never autoplays), and everything is silent and harmless when Web
// Audio is unavailable. Volume: Settings > Audio (`Sfx.setVolumes`): menu sounds are master x interface
// (`play`), gameplay sounds are master x effects (`clip`, placed in the room: quieter and duller with
// distance from the camera; `at` is the short form for blasts), music is master x music (`music` /
// `stopMusic`). Files are fetched and decoded on demand (`preload`); a file that fails to load stays silent.
//
// Where each file comes from and who made it: media/audio/CREDITS.md.
const Sfx = {
    ctx: null,
    bus: null,
    clean: null,
    musicBus: null,
    failed: false,
    vol: { master: 0.8, ui: 0.7, sfx: 0.8, music: 0.6 },
    last: {},
    // Sound files (media/audio): a name -> one path, or several takes that `clip` picks from at
    // random. `bufs[name]` is a list of AudioBuffers, 'loading' or 'failed'.
    files: (() => {
        const f = {
            roar: 'media/audio/roar.mp3',
            charge: 'media/audio/charge.mp3',
            'music-hoardking': 'media/audio/music-hoardking.mp3',
            'music-mushrooms': 'media/audio/music-mushrooms.mp3'
        };
        // media/audio/sfx/<name>-<take>.mp3: how many takes of each.
        const takes = {
            // Menus (`play`).
            'menu-hover': 1, 'menu-click': 1, 'menu-back': 1, 'menu-open': 1, 'menu-close': 1, 'menu-error': 1,
            'menu-join': 1, 'menu-leave': 1, 'menu-start': 1, 'menu-complete': 1, 'menu-death': 1,
            // The Spitecap's cannon and every big blast (`at`).
            'mortar': 1, 'mortarHeavy': 1, 'boom': 1, 'boomHeavy': 1,
            // Hoardmane (hm-) and Hoard King (hk-). hk-logroll and hk-junkwave are short pieces that overlap
            // while the thing rolls past.
            'hm-clatter': 3, 'hm-clink': 1, 'hm-growl': 2, 'hm-grunt': 3, 'hm-hiss': 1, 'hm-logbump': 1, 'hm-puff': 1,
            'hm-rip': 1, 'hm-roar': 1, 'hm-rummage': 3, 'hm-snap': 1, 'hm-squelch': 2, 'hm-step': 2, 'hm-whoosh': 2,
            'hk-chains': 1, 'hk-clatter': 2, 'hk-fallwarn': 2, 'hk-growl': 2, 'hk-grunt': 3, 'hk-junkwave': 6,
            'hk-logbump': 2, 'hk-logroll': 4, 'hk-rip': 1, 'hk-roar': 1, 'hk-skid': 1, 'hk-step': 2, 'hk-swing': 3,
            'hk-tear': 1, 'hk-whistle': 1, 'hk-whoosh': 2,
            // The start room's cart on its chain lift (js/rooms/start.js).
            'cart-catch': 1, 'cart-clack': 3, 'man-talk': 5,
            // Wading through the treasure cave's water (js/rooms/treasure.js).
            'water-step': 6, 'water-plunge': 1,
            // Room twists (js/twists.js): the card strip, then what the twists themselves need.
            'twist-tick': 2, 'twist-rise': 1, 'twist-bad': 1, 'twist-good': 1,
            'twist-acid': 1, 'twist-boom': 1, 'twist-bounce': 1, 'twist-coin': 1, 'twist-crack': 1, 'twist-dash': 1,
            'twist-pop': 1, 'twist-shatter': 1, 'twist-shield': 1, 'twist-splat': 1, 'twist-swap': 1,
            // Weapons (`Weapon.sound`): <weapon>-fire is the main attack, the others are named after the attack
            // or state they belong to (`ready`: the end of a reload, `hit`: it struck an enemy). Then turrets.
            // sniper-ram1, 2 and 3 are the three shoves that seat the stake.
            'weapon-draw': 2,
            'shotgun-charge': 1, 'shotgun-charged': 1, 'shotgun-fire': 2, 'shotgun-ready': 1, 'shotgun-reload': 1,
            'rifle-fire': 3, 'rifle-ready': 1, 'rifle-reload': 1,
            'sniper-fire': 1, 'sniper-ram1': 1, 'sniper-ram2': 1, 'sniper-ram3': 1, 'sniper-ready': 1,
            'sniper-reload': 1, 'sniper-stake': 1, 'sniper-stuck': 1,
            'pistols-fire': 3, 'pistols-hit': 2, 'pistols-ready': 1, 'pistols-reload': 1, 'pistols-throw': 1,
            'spear-charge': 1, 'spear-fire': 3, 'spear-hit': 2, 'spear-regrow': 1, 'spear-throw': 1,
            'hammer-fire': 2, 'hammer-hit': 2, 'hammer-impact': 1, 'hammer-slam': 1, 'hammer-slamAir': 1,
            'sword-fire': 3, 'sword-hit': 2, 'sword-wave': 1,
            'wand-blink': 1, 'wand-hit': 2, 'wand-spark': 3,
            'staff-hit': 2, 'staff-ring': 1, 'staff-wave': 2,
            'symbols-clap': 1, 'symbols-symbol': 3,
            'doll-burst': 1, 'doll-conjure': 1, 'doll-needle': 2,
            'magic-blast': 2, 'magic-chain': 2, 'magic-empty': 1, 'magic-full': 1, 'magic-needles': 1, 'magic-stick': 2,
            'ragdoll-break': 1, 'ragdoll-crush': 1, 'ragdoll-hit': 2, 'ragdoll-rise': 1, 'ragdoll-step': 2,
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
    // Fetched as soon as there is sound at all: the menus' and the blasts many things share.
    wanted: ['hover', 'click', 'back', 'open', 'close', 'error', 'join', 'leave', 'start', 'complete', 'death']
        .map(k => 'menu-' + k).concat(['mortar', 'mortarHeavy', 'boom', 'boomHeavy']),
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

    // bus (interface volume) and clean (effects volume) -> soft compressor -> speakers.
    build(ctx) {
        this.ctx = ctx;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.ratio.value = 3;
        comp.attack.value = 0.01;
        comp.release.value = 0.25;
        comp.connect(ctx.destination);
        this.bus = ctx.createGain();
        this.bus.connect(comp);
        this.clean = ctx.createGain();
        this.clean.connect(comp);
        // Music goes straight out, so the compressor never pumps it.
        this.musicBus = ctx.createGain();
        this.musicBus.connect(ctx.destination);
        this.applyVolume();
        for (const name of this.wanted) {
            this.load(name);
        }
        this.wanted = [];
        this.startSong();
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
            this.clean.gain.value = fx * CONFIG.sfx.clips;
            this.musicBus.gain.value = Math.max(0, Math.min(1, this.vol.master * this.vol.music)) * CONFIG.sfx.music.level;
        }
    },

    // ---- the files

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

    // Plays a sound at a point in the room (or `pos` null: everywhere, unplaced): full volume within
    // `CONFIG.sfx.world.near` m of the camera, silent at `far`, duller and panned toward its side on the way.
    // o: gain, rate (playback speed, also pitch), reach (x those distances), delay (s), endAt (s from now
    // at which it should be over: it starts late enough for that), gap (shortest time between two of this
    // clip, default 0.12 s). Returns what `fade` needs to end it early, or null.
    clip(name, pos, o = {}) {
        const ctx = this.ctx;
        const buf = ctx && this.ready(name);
        if (!buf || ctx.state !== 'running' || this.vol.master * this.vol.sfx <= 0) {
            return null;
        }
        const p = pos ? this.place(pos, o.reach || 1) : { gain: 1, f: 0, pan: 0 };
        if (!p) {
            return null;
        }
        const now = ctx.currentTime;
        const key = 'c:' + name;
        if (now - (this.last[key] || -1) < (o.gap !== undefined ? o.gap : 0.12)) {
            return null;
        }
        this.last[key] = now;
        try {
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.playbackRate.value = o.rate || 1;
            const nodes = this.chain(p, o.gain === undefined ? 1 : o.gain);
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
            const delay = o.endAt ? Math.max(0, o.endAt - buf.duration / src.playbackRate.value) : o.delay || 0;
            src.start(now + 0.005 + delay);
            return { src, g: nodes[0] };
        } catch (e) {
            return null;
        }
    },

    // Ends a sound that `clip` started, over `s` seconds.
    fade(h, s) {
        if (!h) {
            return;
        }
        try {
            const now = this.ctx.currentTime;
            h.g.gain.setValueAtTime(h.g.gain.value, now);
            h.g.gain.linearRampToValueAtTime(0, now + s);
            h.src.stop(now + s + 0.02);
        } catch (e) {
        }
    },

    // The short form for blasts, which can come close together.
    at(name, pos, reach = 1) {
        this.clip(name, pos, { reach, gap: 0.03 });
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

    // gain -> low-pass -> panner -> effects volume. Returns the nodes, the input first.
    chain(p, gain) {
        const ctx = this.ctx;
        const W = CONFIG.sfx.world;
        const g = ctx.createGain();
        g.gain.value = p.gain * gain;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = W.bright * Math.pow(W.dull / W.bright, p.f);
        lp.Q.value = 0.5;
        g.connect(lp);
        const nodes = [g, lp];
        if (ctx.createStereoPanner && p.pan) {
            const pan = ctx.createStereoPanner();
            pan.pan.value = p.pan;
            lp.connect(pan);
            pan.connect(this.clean);
            nodes.push(pan);
        } else {
            lp.connect(this.clean);
        }
        return nodes;
    },

    // Plays a menu sound (`menu-<name>`). Repeats closer than `CONFIG.sfx.gap` are dropped.
    play(name) {
        const ctx = this.ctx;
        const buf = ctx && this.ready('menu-' + name);
        if (!buf || ctx.state !== 'running' || this.vol.master * this.vol.ui <= 0) {
            return;
        }
        const now = ctx.currentTime;
        const gap = CONFIG.sfx.gap[name] !== undefined ? CONFIG.sfx.gap[name] : CONFIG.sfx.gap.any;
        if (now - (this.last[name] || -1) < gap) {
            return;
        }
        this.last[name] = now;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.bus);
        src.onended = () => src.disconnect();
        src.start();
    }
};

Sfx.init();
