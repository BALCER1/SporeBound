// Settings screen and saved settings (localStorage `sporebound.settings`). Pages: Video, Gameplay,
// Controls (key binds, js/keys.js), Interface, Audio and Dev. Every value has a default here;
// only known keys are read back from storage.
const Settings = {
    key: 'sporebound.settings',
    values: {
        renderScale: 1,
        fov: CONFIG.fov,
        sensitivity: 4,
        windowed: false,
        devMode: false,
        godMode: false,
        // Dev start picked beside the main menu's DEV button: '' normal, 'arena' or an event id
        // (js/rooms/devarena.js checks it against the list once events are registered).
        devStart: '',
        // Dev: the twist every room gets, '' for the normal roll (js/twists.js checks it).
        devTwist: '',
        // Singleplayer difficulty (js/threat.js): 'easy', 'normal' or 'hard'. Co-op votes in the lobby.
        difficulty: 'normal',
        // One preset (DETAIL.presets) instead of separate detail, lighting, particle, death effect
        // and antialiasing options.
        quality: 'high',
        hitmarkers: 'color',
        damageNumbers: 'off',
        fps: 'off',
        fpsColor: 'white',
        fpsPos: 'tl',
        // Interface. `reducedMotion` null = follow the system's prefers-reduced-motion.
        uiScale: 1,
        reducedMotion: null,
        crossStyle: 'dot',
        crossSize: 1,
        crossColor: '#ffffff',
        crossOpacity: 0.7,
        crossOutline: false,
        // HUD: the EXP bar's colour (js/levels.js, CSS `--exp-color`).
        expColor: '#4a9dff',
        // Audio (0..1): interface sounds, gameplay effects, music (the boss fight). js/sfx.js.
        volMaster: 0.8,
        volUi: 0.7,
        volSfx: 0.8,
        volMusic: 0.6
    },
    defaults: null,
    choices: {
        quality: ['high', 'medium', 'low'],
        hitmarkers: ['color', 'white', 'off'],
        damageNumbers: ['off', 'stack', 'each'],
        fps: ['off', 'basic', 'detailed'],
        fpsPos: ['tl', 'tc', 'tr'],
        crossStyle: ['dot', 'cross', 'gap', 'circle']
    },
    // Sliders: element id (output is id + 'Out'), value name, how the value is shown.
    ranges: [
        ['setScale', 'renderScale', v => Math.round(v * 100) + '%'],
        ['setFov', 'fov', v => v + '°'],
        ['sens', 'sensitivity', v => v],
        ['setUiScale', 'uiScale', v => Math.round(v * 100) + '%'],
        ['setCrossSize', 'crossSize', v => Math.round(v * 100) + '%'],
        ['setCrossOpacity', 'crossOpacity', v => Math.round(v * 100) + '%'],
        ['setVolMaster', 'volMaster', v => Math.round(v * 100) + '%'],
        ['setVolUi', 'volUi', v => Math.round(v * 100) + '%'],
        ['setVolSfx', 'volSfx', v => Math.round(v * 100) + '%'],
        ['setVolMusic', 'volMusic', v => Math.round(v * 100) + '%']
    ],
    // Checkboxes: element id, value name.
    toggles: [
        ['setDev', 'devMode'],
        ['setGod', 'godMode'],
        ['setCrossOutline', 'crossOutline']
    ],
    // The FPS counter colour is a button that cycles through these.
    fpsColors: [['white', 'White'], ['black', 'Black'], ['invert', 'Inverted']],

    init() {
        this.defaults = Object.assign({}, this.values);
        let saved = {};
        try {
            saved = JSON.parse(localStorage.getItem(this.key)) || {};
        } catch (e) {
        }
        for (const k in this.defaults) {
            const d = this.defaults[k];
            if (k in saved && (typeof saved[k] === typeof d || (d === null && (saved[k] === null || typeof saved[k] === 'boolean')))) {
                this.values[k] = saved[k];
            }
        }
        this.motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
        const onMotion = () => {
            if (this.values.reducedMotion === null) {
                this.apply();
                this.sync();
            }
        };
        if (this.motionQuery.addEventListener) {
            this.motionQuery.addEventListener('change', onMotion);
        }

        const $ = id => document.getElementById(id);
        this.el = {
            fullscreen: $('setFullscreen'),
            res: $('setRes'),
            quality: $('setQuality'),
            hitmarkers: $('setHitmarkers'),
            damageNumbers: $('setDamageNumbers'),
            fps: $('setFps'),
            fpsColor: $('setFpsColor'),
            fpsPos: $('setFpsPos'),
            crossStyle: $('setCrossStyle'),
            crossColor: $('setCrossColor'),
            expColor: $('setExpColor'),
            reduce: $('setReduceMotion'),
            resetAll: $('setResetAll'),
            resetAsk: $('setResetAsk')
        };

        document.querySelectorAll('#optionsMenu .tabs button').forEach(btn => {
            btn.addEventListener('click', () => this.showTab(btn.dataset.tab));
        });

        for (const [id, name] of this.ranges) {
            const input = $(id);
            const min = +input.min;
            const max = +input.max;
            if (typeof this.values[name] !== 'number' || !(this.values[name] >= min && this.values[name] <= max)) {
                this.values[name] = Math.min(max, Math.max(min, +this.values[name] || this.defaults[name]));
            }
            input.oninput = () => this.set(name, +input.value);
        }
        for (const [id, name] of this.toggles) {
            const input = $(id);
            input.onchange = () => this.set(name, input.checked);
        }
        for (const k in this.choices) {
            if (!this.choices[k].includes(this.values[k])) {
                this.values[k] = this.choices[k][0];
            }
            this.el[k].onchange = () => this.set(k, this.el[k].value);
        }
        if (!/^#[0-9a-f]{6}$/i.test(this.values.crossColor)) {
            this.values.crossColor = this.defaults.crossColor;
        }
        this.el.crossColor.oninput = () => this.set('crossColor', this.el.crossColor.value);
        if (!/^#[0-9a-f]{6}$/i.test(this.values.expColor)) {
            this.values.expColor = this.defaults.expColor;
        }
        this.el.expColor.oninput = () => this.set('expColor', this.el.expColor.value);
        this.el.reduce.onchange = () => this.set('reducedMotion', this.el.reduce.checked);
        const colors = this.fpsColors.map(c => c[0]);
        if (!colors.includes(this.values.fpsColor)) {
            this.values.fpsColor = colors[0];
        }
        this.el.fpsColor.onclick = () => {
            this.set('fpsColor', colors[(colors.indexOf(this.values.fpsColor) + 1) % colors.length]);
        };

        // Reset all settings, after a short confirmation in the header.
        const ask = on => {
            this.el.resetAsk.hidden = !on;
            this.el.resetAll.hidden = on;
        };
        this.el.resetAll.onclick = () => ask(true);
        $('setResetNo').onclick = () => ask(false);
        $('setResetYes').onclick = () => {
            ask(false);
            this.resetAll();
        };
        $('optionsBackBtn').addEventListener('click', () => ask(false));

        // The choice is saved; leaving fullscreen with Esc or F11 does not change it.
        this.el.fullscreen.onchange = () => {
            this.set('windowed', this.el.fullscreen.value === 'windowed');
            this.setFullscreen(!this.values.windowed);
        };
        // Esc belongs to the game while fullscreen, so it pauses instead of leaving fullscreen (holding
        // it still leaves). Chrome and Edge need this call, Firefox and Safari the option in
        // `setFullscreen`. The price: Chrome shows its "how to exit" message again whenever the mouse
        // is captured or let go.
        document.addEventListener('fullscreenchange', () => {
            const kb = navigator.keyboard;
            if (kb && kb.lock) {
                if (document.fullscreenElement) {
                    kb.lock(['Escape']).catch(() => {});
                } else {
                    kb.unlock();
                }
            }
        });
        addEventListener('resize', () => this.applyResolution());

        // Browsers only allow fullscreen from a click or key press on this page, so the first one
        // (normally on the title card) does it. After that `Game.requestLock` brings it back.
        // Only once: a request uses up the click, and later clicks are needed for the mouse lock.
        const restore = () => {
            if (navigator.userActivation && !navigator.userActivation.isActive) {
                return;     // Esc and the like
            }
            removeEventListener('pointerdown', restore, true);
            removeEventListener('keydown', restore, true);
            this.restoreFullscreen();
        };
        addEventListener('pointerdown', restore, true);
        addEventListener('keydown', restore, true);

        this.showTab('video');
        this.sync();
        this.apply();
    },

    // God mode is per browser, so it only ever affects the player who turned it on.
    god() {
        return this.values.devMode && this.values.godMode;
    },

    // Reduced motion: the saved choice, or the system setting while there is none.
    reducedMotion() {
        const r = this.values.reducedMotion;
        return r === null ? !!(this.motionQuery && this.motionQuery.matches) : !!r;
    },

    // The twist cards are part of the game, not decoration: only the player's own choice here stops them
    // sliding, never the system setting alone (Windows' "Animation effects" switch).
    stillCards() {
        return this.values.reducedMotion === true;
    },

    showTab(name) {
        document.querySelectorAll('#optionsMenu .tabs button').forEach(b => {
            b.classList.toggle('active', b.dataset.tab === name);
        });
        document.querySelectorAll('#optionsMenu .tab').forEach(t => {
            t.hidden = t.dataset.tab !== name;
        });
    },

    // Puts every control on the screen in line with `values`.
    sync() {
        const v = this.values;
        const $ = id => document.getElementById(id);
        for (const [id, name] of this.ranges) {
            $(id).value = v[name];
        }
        for (const [id, name] of this.toggles) {
            $(id).checked = !!v[name];
        }
        for (const k in this.choices) {
            this.el[k].value = v[k];
        }
        this.el.crossColor.value = v.crossColor;
        this.el.expColor.value = v.expColor;
        this.el.reduce.checked = this.reducedMotion();
        this.el.fullscreen.value = v.windowed ? 'windowed' : 'fullscreen';
    },

    set(name, value) {
        this.values[name] = value;
        this.apply();
        this.save();
    },

    save() {
        try {
            localStorage.setItem(this.key, JSON.stringify(this.values));
        } catch (e) {
        }
    },

    resetAll() {
        Object.assign(this.values, this.defaults);
        this.setFullscreen(!this.values.windowed);
        Keys.resetDefaults('Settings and controls reset to defaults.');
        this.sync();
        this.apply();
        this.save();
    },

    apply() {
        const v = this.values;
        RunStats.dev = RunStats.dev || v.devMode;   // this run stays off the leaderboard
        // Antialiasing is fixed per canvas, so a change swaps in a new renderer on the spot.
        if (DETAIL.preset(v.quality).antialias !== DETAIL.antialias) {
            rebuildRenderer(DETAIL.preset(v.quality).antialias);
        }
        this.applyResolution();
        const root = document.documentElement;
        root.classList.add('dark');   // always dark (css/glass.css)
        root.classList.toggle('reduce-motion', this.reducedMotion());
        root.classList.toggle('still-cards', this.stillCards());
        // Low quality skips the blur behind the pause menu (the run keeps drawing in co-op).
        root.classList.toggle('q-low', v.quality === 'low');
        root.style.setProperty('--ui-scale', v.uiScale);
        root.style.setProperty('--exp-color', v.expColor);
        Crosshair.apply(v);
        Sfx.setVolumes(v.volMaster, v.volUi, v.volSfx, v.volMusic);

        CONFIG.fov = v.fov;
        camera.fov = v.fov;
        camera.updateProjectionMatrix();
        CONFIG.sensitivity = v.sensitivity * 0.0005;
        if (typeof Enemies !== 'undefined' && Enemies.ready) {
            Enemies.setDev(v.devMode);
        }
        if (typeof DevArena !== 'undefined') {
            DevArena.syncMenu();
        }
        if (typeof Twists !== 'undefined') {
            Twists.syncMenu();
        }
        const P = DETAIL.preset(v.quality);
        if (DETAIL.enemies !== P.enemies) {
            DETAIL.enemies = P.enemies;
            if (typeof ShellcapKit !== 'undefined') {
                ShellcapKit.setDetail(P.enemies);
            }
            if (typeof CaplingKit !== 'undefined') {
                CaplingKit.setDetail(P.enemies);
            }
            if (typeof HoardmaneKit !== 'undefined') {
                HoardmaneKit.setDetail(P.enemies);
            }
            if (typeof ThumpcapKit !== 'undefined') {
                ThumpcapKit.setDetail(P.enemies);
            }
        }
        const relight = DETAIL.lighting !== P.lighting;
        const remote = DETAIL.remoteGuns !== P.remoteGuns;
        if (DETAIL.guns !== P.guns || relight || remote) {
            DETAIL.guns = P.guns;
            DETAIL.lighting = P.lighting;
            DETAIL.remoteGuns = P.remoteGuns;
            if (typeof Arsenal !== 'undefined' && Arsenal.hands) {
                Arsenal.hands.setDetail(P.guns);
            }
            if (typeof Arsenal !== 'undefined' && Arsenal.current) {
                Arsenal.rebuild();
                if (relight) {
                    Arsenal.hands.relight();
                }
                if (typeof Coop !== 'undefined') {
                    Coop.rebuildWeapons();
                }
            }
        }
        const particles = DETAIL.particleLevels[P.particles];
        if (DETAIL.particles !== particles) {
            DETAIL.particles = particles;
            if (typeof Enemies !== 'undefined' && Enemies.fx) {
                Enemies.fx.setAmount(particles);
            }
        }
        DETAIL.deathFx = P.deathFx;
        Perf.configure(v.fps, v.fpsColor, v.fpsPos);
        const color = this.fpsColors.find(c => c[0] === v.fpsColor);
        this.el.fpsColor.innerHTML = `<i class="swatch ${color[0]}"></i>${color[1]}`;

        for (const [id, name, show] of this.ranges) {
            const out = document.getElementById(id + 'Out');
            const text = String(show(v[name]));
            if (out.textContent !== text) {
                out.textContent = text;
            }
        }
    },

    applyResolution() {
        renderer.setPixelRatio(Math.min(devicePixelRatio, DETAIL.preset(this.values.quality).pixelCap) * this.values.renderScale);
        renderer.setSize(innerWidth, innerHeight);
        const size = renderer.getDrawingBufferSize(new THREE.Vector2());
        const card = this.graphicsCard();
        this.el.res.textContent = `Rendering at ${size.x} × ${size.y}` + (card ? ` on ${card}` : '');
    },

    // The graphics card the browser gave the game, so a laptop running on its slower one can be spotted.
    graphicsCard() {
        if (this.card === undefined) {
            const gl = renderer.getContext();
            const info = gl.getExtension('WEBGL_debug_renderer_info');
            const full = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
            // Chrome on Windows: "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x...) Direct3D11 vs_5_0 ps_5_0, D3D11)".
            const m = /^ANGLE \([^,]*, (.*?)(?: \(0x[0-9a-f]+\))?(?: Direct3D.*| OpenGL.*)?(?:, [^,]*)?\)$/i.exec(full);
            this.card = (m ? m[1] : full).trim();
        }
        return this.card;
    },

    // Does nothing where the browser has no fullscreen (iPhones) or refuses it.
    setFullscreen(on) {
        const d = document.documentElement;
        if (on === !!document.fullscreenElement || !d.requestFullscreen) {
            return;
        }
        // `keyboardLock`: Esc goes to the game (see the `fullscreenchange` listener in `init`).
        // Browsers that do not know the option ignore it; one that rejects its value gets a plain request.
        const req = on ? d.requestFullscreen({ keyboardLock: 'browser' }) : document.exitFullscreen();
        Promise.resolve(req).catch(err => on && err && err.name === 'TypeError' && !document.fullscreenElement
            ? d.requestFullscreen() : null).catch(() => {});
    },

    // Back to fullscreen unless the player chose Windowed. Only works inside a click or key press.
    // Touch has its own (`Mobile.fullscreen`, which also turns the screen to landscape).
    restoreFullscreen() {
        if (!this.values.windowed && !Mobile.on) {
            this.setFullscreen(true);
        }
    }
};
