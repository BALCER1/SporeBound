// Enemy scaling: one threat number per room, worked out by the host (or singleplayer) when the
// room's enemies load (`Enemies.load`), from the run's difficulty, the room's map layer, minutes
// spent fighting and the party's average item power. Formula and every number: `CONFIG.threat`.
// Normal difficulty, the first room and no items give exactly 1, so the game plays as before.
//
// The threat turns into per-stat multipliers (`stats`): enemy HP (`Enemies.healthScale`), damage to
// players (`Players.damageScale`), attack rate (`e.atk`, cooldowns), move speed (`e.spd`) and count
// (`Enemies.countScale`). The extra per teammate (`CONFIG.threat.party`) goes on top.
//
// Difficulty: Easy / Normal / Hard. Singleplayer uses the picker on the main menu (saved as
// `Settings.values.difficulty`). In co-op everyone votes in the lobby (`v` in the roster); the host's
// vote breaks a tie (`Net.voteResult`) and `start` carries the result to the guests.
//
// Run clock (HUD, top right, Risk of Rain 2 style): stage, difficulty, the current tier's icon, the fight time and a strip of named tiers (`CONFIG.threat.tiers`) that slides along
// with the live threat, the number the next room would get. The time dims while
// the clock is stopped (map, shop, rest rooms, pause). Co-op: the host owns the clock and sends
// `clk` (minutes, running) every `clockSync` s; guests run it on between messages.
const Threat = {
    LEVELS: ['easy', 'normal', 'hard'],
    NAMES: { easy: 'Easy', normal: 'Normal', hard: 'Hard' },
    difficulty: 'normal',
    minutes: 0,
    running: false,
    last: null,
    syncT: 0,
    hud: null,
    hudT: 0,

    valid(d) {
        return this.LEVELS.includes(d) ? d : 'normal';
    },

    start(difficulty) {
        this.difficulty = this.valid(difficulty);
        this.minutes = 0;
        this.running = false;
        this.last = null;
        this.syncT = 0;
        this.resetHud();
    },

    // The fight clock, called from the game loop while the room simulates. Host or singleplayer:
    // runs while the local player is in a combat, elite or boss room (and, with `clockNeedsEnemies`,
    // only while enemies live there). Guests run on the host's last `clk`.
    tick(dt) {
        if (Net.isGuest) {
            if (this.running) {
                this.minutes += dt / 60;
            }
            return;
        }
        const C = CONFIG.threat;
        const node = RunMap.current;
        this.running = !!(Game.present && node && C.clockRooms.includes(node.type) &&
            (!C.clockNeedsEnemies || Enemies.list.some(e => Twists.foe(e))));
        if (this.running) {
            this.minutes += dt / 60;
        }
        if (Coop.running && Net.isHost) {
            this.syncT -= dt;
            if (this.syncT <= 0) {
                this.syncT = C.clockSync;
                Net.broadcast({ t: 'clk', m: Math.round(this.minutes * 6000) / 6000, r: this.running });
            }
        }
    },

    // Guests: the host's clock.
    fromHost(msg) {
        if (typeof msg.m === 'number' && isFinite(msg.m)) {
            this.minutes = Math.max(0, msg.m);
        }
        this.running = !!msg.r;
    },

    // Average summed item power over the party (every player in `Players.list`, turrets aside).
    partyPower() {
        const ps = Players.list.filter(p => !p.turret);
        if (!ps.length) {
            return Levels.power();
        }
        let sum = 0;
        for (const p of ps) {
            sum += Items.powerOf(Items.of(p));
        }
        // The party's level counts as item power too (everyone shares it).
        return sum / ps.length + Levels.power();
    },

    // The threat for the room being loaded now, kept in `last` (dev panel).
    compute(partySize = 1) {
        this.last = this.calc(partySize);
        return this.last;
    },

    // The threat right now, with its parts and the stat multipliers.
    calc(partySize = 1) {
        const C = CONFIG.threat;
        const layer = RunMap.current ? RunMap.current.layer : 0;
        const power = this.partyPower();
        const parts = {
            depth: C.depth * layer,
            time: C.minutes * this.minutes,
            items: C.items * power
        };
        const diff = C.difficulty[this.difficulty] || 1;
        const threat = diff * (1 + parts.depth + parts.time + parts.items);
        const extra = Math.max(0, partySize - 1);
        const mult = {};
        for (const k in C.stats) {
            const s = C.stats[k];
            const v = Math.max(s.min, Math.min(s.max, 1 + s.k * (threat - 1)));
            mult[k] = v * (1 + (C.party[k] || 0) * extra);
        }
        return { threat, diff: this.difficulty, layer, minutes: this.minutes, power, parts, mult, party: partySize };
    },

    // Which tier a threat is in, and how far through it (0..1).
    tierAt(threat) {
        const T = CONFIG.threat.tiers;
        let i = 0;
        while (i + 1 < T.length && threat >= T[i + 1][1]) {
            i++;
        }
        const next = T[i + 1] ? T[i + 1][1] : T[i][1] + 0.8;
        const frac = Math.max(0, Math.min(0.98, (threat - T[i][1]) / (next - T[i][1])));
        return { i, frac };
    },

    // ------------------------------------------------------------------ run clock (HUD)
    // Layout like Risk of Rain 2's: stage and difficulty on the left plate, the current tier's icon, the time with hundredths on the right plate, moving gills, and the tier strip
    // sliding under a marker. Accents, gills and the glow behind the icon take the current tier's colour
    // (`--rc-tint`). Art: `media/hud/runclock/`. The tier names are drawn into `tiers/tier-N.png`, so
    // renaming or adding a tier needs new pictures. Tier icons: `icons/tier-N.png`, 256 x 256. Sizes
    // and sprite sheets: css/hud.css.

    ART: 'media/hud/runclock/',
    LAST_TINT: '#ff3d5e',   // the last tier's glow (its strip colour is too dark to glow)

    initHud() {
        const el = document.createElement('div');
        el.id = 'runClock';
        el.innerHTML = '<i class="rcPanel"></i><i class="rcGlow"></i><i class="rcAccent"></i><i class="rcGills"></i>' +
            '<div class="rcInfo"><b class="rcStage">Stage 1</b>' +
            '<b class="rcDiff"></b></div>' +
            '<div class="rcBadge"><i class="rcHalo"></i><i class="rcEmb"></i><i class="rcEmb"></i></div>' +
            '<div class="rcClock"><span class="rcTime">00:00</span><span class="rcMs">.00</span></div>' +
            '<div class="rcBar"><div class="rcStrip"></div></div>' +
            '<i class="rcLine"></i><i class="rcMark"></i>';
        document.getElementById('hud').appendChild(el);
        const strip = el.querySelector('.rcStrip');
        const T = CONFIG.threat.tiers;
        T.forEach(([name, , color], k) => {
            const s = document.createElement('span');
            s.setAttribute('role', 'img');
            s.setAttribute('aria-label', name);
            s.style.setProperty('--tier', color);
            // A full URL: a relative url() inside a custom property resolves against the stylesheet
            // that uses it (css/), not the page.
            s.style.setProperty('--img', 'url("' + new URL(this.ART + 'tiers/tier-' + k + '.png', document.baseURI).href + '")');
            if (k === T.length - 1) {
                s.classList.add('last');
            }
            s.addEventListener('animationend', e => {
                if (e.animationName === 'rc-flash') {
                    s.classList.remove('flash');
                }
            });
            strip.appendChild(s);
            new Image().src = this.ART + 'icons/tier-' + k + '.png';
        });
        // Fetch the sprite sheets now so the first tier change doesn't pop in.
        for (const f of ['anim/tier-flash.png', 'anim/tier-last.png']) {
            new Image().src = this.ART + f;
        }
        this.hud = {
            el, strip,
            stage: el.querySelector('.rcStage'),
            diff: el.querySelector('.rcDiff'),
            time: el.querySelector('.rcTime'),
            ms: el.querySelector('.rcMs'),
            bar: el.querySelector('.rcBar'),
            badge: el.querySelector('.rcBadge'),
            emb: [...el.querySelectorAll('.rcEmb')],
            embI: 0
        };
        this.resetHud();
    },

    // A fresh run: forget what's on screen so everything redraws, and play the intro.
    resetHud() {
        const H = this.hud;
        if (!H) {
            return;
        }
        Object.assign(H, { text: '', cs: '', stageN: -1, diffK: '', tierI: -1, h: -1, x: null });
        this.hudT = 0;
        this.paintTier(0);
        H.el.classList.remove('haha', 'tierup');
        this.replay(H.el, 'intro');
    },

    // The menus' accent follows the threat tier (css/glass.css): `--tier` is the tier's glow colour
    // (bright enough to read on the dark glass) and `--tier-ink` the text colour on a `--tier` fill,
    // dark or white, whichever contrasts more. Tier 0 outside a run.
    paintTier(i) {
        const T = CONFIG.threat.tiers;
        i = Math.max(0, Math.min(T.length - 1, i | 0));
        const hex = i === T.length - 1 ? this.LAST_TINT : this.glowColor(T[i][2]);
        const n = parseInt(hex.slice(1), 16);
        const lin = v => (v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        const L = 0.2126 * lin(n >> 16) + 0.7152 * lin(n >> 8 & 255) + 0.0722 * lin(n & 255);
        const dark = (L + 0.05) / (0.012 + 0.05);   // against #16181d
        const white = 1.05 / (L + 0.05);
        const root = document.documentElement.style;
        root.setProperty('--tier', hex);
        root.setProperty('--tier-ink', dark >= white ? '#16181d' : '#ffffff');
    },

    // A tier colour bright enough to glow: dark ones (deep purples) are lifted to 62% lightness.
    glowColor(hex) {
        const n = parseInt(hex.slice(1), 16);
        let r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const l = (max + min) / 2;
        if (l >= 0.62 || max === min) {
            return hex;
        }
        // Scale away from black, keeping hue and saturation: lightness l -> 0.62.
        const k = 0.62 / l;
        const lift = v => Math.min(1, 0.62 + (v - l) * Math.min(k, (1 - 0.62) / (max - l)));
        [r, g, b] = [lift(r), lift(g), lift(b)];
        return '#' + [r, g, b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
    },

    // Restart a one-shot CSS animation keyed to a class.
    replay(node, cls) {
        node.classList.remove(cls);
        void node.offsetWidth;
        node.classList.add(cls);
    },

    // Every frame while a room simulates. The hundredths change every frame; everything else
    // touches the page 4 times a second.
    updateHud(dt) {
        const H = this.hud;
        if (!H) {
            return;
        }
        const secs = this.minutes * 60;
        // New text makes the page lay out again, so the hundredths tick 20 times a second, not every frame.
        this.msT = (this.msT || 0) - dt;
        if (this.msT <= 0) {
            this.msT = 0.05;
            const cs = '.' + String(Math.floor((secs % 1) * 100)).padStart(2, '0');
            if (cs !== H.cs) {
                H.cs = cs;
                H.ms.textContent = cs;
            }
        }
        this.hudT -= dt;
        if (this.hudT > 0) {
            return;
        }
        this.hudT = 0.25;
        const total = Math.floor(secs);
        const text = String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
        if (text !== H.text) {
            H.text = text;
            H.time.textContent = text;
        }
        H.el.classList.toggle('paused', !this.running);
        const stageN = RunMap.current ? RunMap.current.layer + 1 : 1;
        if (stageN !== H.stageN) {
            if (H.stageN > 0) {
                this.replay(H.stage, 'bump');
            }
            H.stageN = stageN;
            H.stage.textContent = 'Stage ' + stageN;
        }
        if (this.difficulty !== H.diffK) {
            H.diffK = this.difficulty;
            H.diff.textContent = this.NAMES[this.difficulty];
            H.el.dataset.diff = this.difficulty;
        }

        const live = this.calc(1).threat;
        const { i, frac } = this.tierAt(live);
        const segs = H.strip.children;
        if (i !== H.tierI) {
            this.setTier(i, H.tierI >= 0 && i > H.tierI);
        }
        H.el.title = CONFIG.threat.tiers[i][0] + ' - threat ' + live.toFixed(2);
        // Slide the strip so the current point sits under the marker (a third of the way in).
        // Segments differ in width (the last one is long and repeats), so go by the current one's place.
        // Nothing to measure while the HUD is hidden (menus): try again next time.
        const seg = segs[i];
        if (!seg.offsetWidth) {
            return;
        }
        const bw = H.bar.clientWidth;
        let along = frac * seg.offsetWidth;
        if (i === segs.length - 1) {
            along = Math.min(along, seg.offsetWidth - bw * 2 / 3);   // never run off the end
        }
        const x = Math.round(bw / 3 - (seg.offsetLeft + along));
        if (x !== H.x) {
            H.x = x;
            H.strip.style.transform = 'translateX(' + x + 'px)';
        }
        // Push the dev panel below the clock.
        const h = H.el.offsetHeight ? H.el.offsetHeight + 8 : 0;
        if (h !== H.h) {
            H.h = h;
            document.documentElement.style.setProperty('--clock-h', h + 'px');
        }
    },

    // Show tier `i`: strip states, tint, the tier icon (cross-fade), and on the way up the
    // segment flash, the icon bouncing in with a little shake and the time flashing in the new colour.
    setTier(i, up) {
        const H = this.hud;
        const T = CONFIG.threat.tiers;
        const segs = H.strip.children;
        const last = i === T.length - 1;
        H.tierI = i;
        for (let k = 0; k < segs.length; k++) {
            segs[k].classList.toggle('past', k < i);
            segs[k].classList.toggle('now', k === i);
        }
        H.el.style.setProperty('--rc-tint', last ? this.LAST_TINT : this.glowColor(T[i][2]));
        this.paintTier(i);
        H.el.classList.toggle('haha', last);
        // Two icon layers: the new icon fades in on the one that's hidden.
        H.embI ^= 1;
        const show = H.emb[H.embI];
        show.style.backgroundImage = 'url("' + this.ART + 'icons/tier-' + i + '.png")';
        show.classList.add('on');
        H.emb[H.embI ^ 1].classList.remove('on');
        if (up) {
            segs[i].classList.remove('flash');
            void segs[i].offsetWidth;
            segs[i].classList.add('flash');
            this.replay(H.badge, 'pop');
            this.replay(H.el, 'tierup');
        }
    },

    // One line for the dev panel.
    devText() {
        const t = this.last;
        if (!t) {
            return `threat -   ${this.NAMES[this.difficulty]}   fight ${this.minutes.toFixed(1)} min`;
        }
        const m = t.mult;
        const f = v => v.toFixed(2);
        return `threat ${f(t.threat)}  ${this.NAMES[t.diff]}  layer ${t.layer}  fight ${t.minutes.toFixed(1)}m (now ${this.minutes.toFixed(1)})  ` +
            `items ${t.power.toFixed(1)}  party ${t.party}\n` +
            `  hp x${f(m.hp)}  dmg x${f(m.damage)}  atk x${f(m.rate)}  spd x${f(m.speed)}  count x${f(m.count)}\n${Twists.devText()}`;
    },

    // A row of three buttons (Easy / Normal / Hard) in `el`. `get()` gives the picked level, `set(d)`
    // picks one. `refresh()` on the returned object redraws after the value changes elsewhere.
    picker(el, get, set) {
        el.textContent = '';
        el.classList.add('diffPick');
        el.setAttribute('role', 'radiogroup');
        const btns = this.LEVELS.map(d => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'mini';
            b.dataset.diff = d;
            b.textContent = this.NAMES[d];
            b.setAttribute('role', 'radio');
            b.addEventListener('click', () => {
                set(d);
                ui.refresh();
            });
            el.appendChild(b);
            return b;
        });
        const ui = {
            refresh() {
                const v = get();
                for (const b of btns) {
                    const on = b.dataset.diff === v;
                    b.classList.toggle('on', on);
                    b.setAttribute('aria-checked', on ? 'true' : 'false');
                }
            }
        };
        ui.refresh();
        return ui;
    }
};
