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
// Run clock (HUD, top right): the fight time and a strip of named tiers (`CONFIG.threat.tiers`)
// that slides along with the live threat, the number the next room would get. The time dims while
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
            (!C.clockNeedsEnemies || Enemies.list.some(e => !e.dead && !e.def.noKill)));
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
            return 0;
        }
        let sum = 0;
        for (const p of ps) {
            sum += Items.powerOf(Items.idsOf(p));
        }
        return sum / ps.length;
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

    initHud() {
        const el = document.createElement('div');
        el.id = 'runClock';
        el.innerHTML = '<div class="rcTop"><span class="rcDiff"></span><span class="rcTime">00:00</span></div>' +
            '<div class="rcBar"><div class="rcStrip"></div><i class="rcMark"></i></div>' +
            '<div class="rcTier"></div>';
        document.getElementById('hud').appendChild(el);
        const strip = el.querySelector('.rcStrip');
        for (const [name, , color] of CONFIG.threat.tiers) {
            const s = document.createElement('span');
            s.textContent = name;
            s.style.setProperty('--tier', color);
            strip.appendChild(s);
        }
        this.hud = {
            el, strip,
            diff: el.querySelector('.rcDiff'),
            time: el.querySelector('.rcTime'),
            bar: el.querySelector('.rcBar'),
            tier: el.querySelector('.rcTier'),
            text: '', tierI: -1, h: -1, x: null
        };
    },

    // Every frame while a room simulates; touches the page 4 times a second.
    updateHud(dt) {
        const H = this.hud;
        if (!H) {
            return;
        }
        this.hudT -= dt;
        if (this.hudT > 0) {
            return;
        }
        this.hudT = 0.25;
        const total = Math.floor(this.minutes * 60);
        const text = String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
        if (text !== H.text) {
            H.text = text;
            H.time.textContent = text;
        }
        H.el.classList.toggle('paused', !this.running);
        H.diff.textContent = this.NAMES[this.difficulty];
        H.el.dataset.diff = this.difficulty;

        const live = this.calc(1).threat;
        const { i, frac } = this.tierAt(live);
        const tier = CONFIG.threat.tiers[i];
        if (i !== H.tierI) {
            H.tierI = i;
            H.tier.textContent = tier[0];
            H.tier.style.color = tier[2];
            [...H.strip.children].forEach((s, k) => s.classList.toggle('now', k === i));
        }
        H.tier.title = 'Threat ' + live.toFixed(2);
        // Slide the strip so the current point sits under the marker (a third of the way in).
        // Nothing to measure while the HUD is hidden (menus): try again next time.
        const seg = H.strip.firstChild.offsetWidth;
        if (!seg) {
            return;
        }
        const x = Math.round(H.bar.clientWidth / 3 - (i + frac) * seg);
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
            `  hp x${f(m.hp)}  dmg x${f(m.damage)}  atk x${f(m.rate)}  spd x${f(m.speed)}  count x${f(m.count)}`;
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
