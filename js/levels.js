// Levels: the party's shared EXP bar for the run. Tunables in `CONFIG.levels`.
//
// Kills fill it (`onKill`, from `Enemies.kill` on the host: `CONFIG.levels.exp[type]`, divided by the
// number of players in co-op; enemies spawned mid-fight (`noLoot`) and `noKill` enemies give none).
// Level `n` needs `need(n)` = base x growth^(n - 1) EXP; leftover EXP carries into the next level.
// Every level past 1 gives `perLevel` (+1% damage and +1% max HP: `bonus(key)`, applied in
// `Items.mod` / `modFor` / `applyMaxHp` / `maxHpOf`), and every `gridEvery`-th level grows the
// inventory grid by a column, then a row, up to `gridMax` (`grid()`, read by `Items.gridSize`).
// Levels count toward the enemy threat score (`power()`, in `Threat.partyPower`).
//
// Everyone in the party has the same level, so everyone's grid is the same size. The host (or
// singleplayer) is the only writer; it broadcasts `xp` { l: level, e: EXP into it } on every change
// and guests mirror it. Lost when the run ends (`reset` from `Game.startRun`).
//
// HUD: `#level`, a slim bar centred along the top in the run clock's style, the level on a plate off
// its left end, in the colour from Settings > Interface (`expColor`, CSS `--exp-color`). Placeholder
// pictures in media/hud/level/ (css/hud.css). `frame` moves the shown fill every frame by the wall clock:
// it glides toward the real EXP (`ease`, at most `maxSpeed` levels a second), so quick kills flow
// instead of stuttering; a level-up keeps flowing, the fill runs to the end, wraps to empty (the level
// number ticks up there and pulses) and goes on to the leftover. The light trail (`.lvTrail`) marks the
// real EXP at once. Close to full (`shakeAt`) the bar shakes, harder toward the end (`--lv-shake`).
const Levels = {
    level: 1,
    exp: 0,
    el: {},
    noteT: 0,
    shown: 1,               // the bar as drawn: level + fraction, gliding toward level + exp / need
    drawn: '',              // what the bar's styles were last set to (written only on change)
    lastT: 0,               // performance.now() of the last `frame`

    init() {
        const hud = document.getElementById('hud');
        const bar = document.createElement('div');
        bar.id = 'level';
        bar.innerHTML = '<div class="lvBadge"><span>Lv</span><b></b></div>' +
            '<div class="lvBar"><i class="lvTrail"></i><i class="lvFill"></i><em></em></div>';
        hud.appendChild(bar);
        this.el.bar = bar;
        this.el.trail = bar.querySelector('.lvTrail');
        this.el.fill = bar.querySelector('.lvFill');
        this.el.tag = bar.querySelector('.lvBadge b');
        this.el.text = bar.querySelector('em');
        const note = document.createElement('div');
        note.id = 'levelNote';
        note.hidden = true;
        note.innerHTML = '<b></b><span></span>';
        hud.appendChild(note);
        this.el.note = note;
        Net.on('xp', msg => this.fromHost(msg));
        this.draw();
    },

    reset() {
        this.level = 1;
        this.exp = 0;
        this.noteT = 0;
        this.shown = 1;
        this.drawn = '';
        if (this.el.bar) {
            this.el.bar.classList.remove('up', 'near');
        }
        if (this.el.note) {
            this.el.note.hidden = true;
        }
        this.draw();
    },

    // True where the bar may change: singleplayer or the co-op host.
    writer() {
        return !Coop.running || Net.isHost;
    },

    need(level) {
        const C = CONFIG.levels;
        return Math.round(C.base * Math.pow(C.growth, level - 1));
    },

    // All EXP earned this run (dev view, tests).
    total() {
        let t = this.exp;
        for (let l = 1; l < this.level; l++) {
            t += this.need(l);
        }
        return t;
    },

    // ------------------------------------------------------------------ earning (host / singleplayer)

    onKill(e) {
        const base = CONFIG.levels.exp[e.type] || 0;
        if (base > 0) {
            this.add(base / this.partyCount(), 'kill');
        }
    },

    partyCount() {
        return Coop.running ? Math.max(1, Players.list.filter(p => !p.turret).length) : 1;
    },

    add(n, why) {
        if (!(n > 0) || !this.writer()) {
            return;
        }
        const was = this.level;
        this.exp += n;
        while (this.exp >= this.need(this.level)) {
            this.exp -= this.need(this.level);
            this.level++;
        }
        this.changed(was);
        if (Coop.running && Net.isHost) {
            Net.broadcast({ t: 'xp', l: this.level, e: Math.round(this.exp * 100) / 100 });
        }
    },

    fromHost(msg) {
        if (!Coop.running || Net.isHost) {
            return;
        }
        const was = this.level;
        this.level = Math.max(1, msg.l | 0);
        this.exp = Math.max(0, Number(msg.e) || 0);
        this.changed(was);
    },

    // ------------------------------------------------------------------ what a level gives

    // A multiplier for `damage` or `maxHp` (1 for anything else).
    bonus(key) {
        const k = CONFIG.levels.perLevel[key];
        return k ? 1 + k * (this.level - 1) : 1;
    },

    // The inventory grid at this level: a column, then a row, every `gridEvery` levels.
    grid() {
        const C = CONFIG.levels;
        const I = CONFIG.inventory;
        const steps = Math.floor(this.level / C.gridEvery);
        return {
            w: Math.min(C.gridMax.w, I.w + Math.ceil(steps / 2)),
            h: Math.min(C.gridMax.h, I.h + Math.floor(steps / 2))
        };
    },

    // Threat score weight (in item power points).
    power() {
        return CONFIG.levels.power * (this.level - 1);
    },

    // ------------------------------------------------------------------ show it

    changed(was) {
        if (this.level !== was) {
            Items.applyMaxHp();
            Inventory.refreshHud();
            if (Game.state === 'inventory') {
                Inventory.render();
            }
            if (this.level > was) {
                this.levelUp(was);
            }
        }
        this.draw();
    },

    levelUp(was) {
        const before = Object.assign({}, this.gridAt(was));
        const now = this.grid();
        const L = CONFIG.levels.perLevel;
        const gains = [`+${Math.round(L.damage * 100 * (this.level - was))}% damage`, `+${Math.round(L.maxHp * 100 * (this.level - was))}% max HP`];
        if (now.w !== before.w || now.h !== before.h) {
            gains.push(`Inventory ${now.w} × ${now.h}`);
        }
        const n = this.el.note;
        n.querySelector('b').textContent = 'Level ' + this.level;
        n.querySelector('span').textContent = gains.join('  ·  ');
        n.hidden = false;
        n.classList.remove('show');
        void n.offsetWidth;
        n.classList.add('show');
        this.noteT = CONFIG.levels.note;
        Sfx.play('complete');
    },

    gridAt(level) {
        const keep = this.level;
        this.level = level;
        const g = this.grid();
        this.level = keep;
        return g;
    },

    draw() {
        if (!this.el.fill) {
            return;
        }
        this.el.text.textContent = `${Math.floor(this.exp)} / ${this.need(this.level)} EXP`;
        this.paint();
    },

    // Where the bar is heading: level + fraction of the real EXP.
    target() {
        return this.level + Math.max(0, Math.min(0.9999, this.exp / this.need(this.level)));
    },

    // Glides the shown fill toward `target` by `dt` real seconds.
    glide(dt) {
        const C = CONFIG.levels;
        const goal = this.target();
        const diff = goal - this.shown;
        if (diff <= 0.0005) {
            this.shown = goal;          // there, or the run was reset
            return;
        }
        const step = Math.min(diff * (1 - Math.exp(-C.ease * dt)) + C.minSpeed * dt, C.maxSpeed * dt, diff);
        this.shown += step;
    },

    // Writes the shown state to the bar (only what changed).
    paint() {
        if (!this.el.fill) {
            return;
        }
        const C = CONFIG.levels;
        const lv = Math.floor(this.shown + 1e-6);
        const f = this.shown - lv;
        const goal = this.target();
        const t = Math.floor(goal + 1e-6) > lv ? 1 : goal - lv;
        // In quarter steps: a new amount restarts the shake animation, so it changes rarely.
        const shake = f >= C.shakeAt ? Math.max(0.25, Math.ceil(Math.min(1, (f - C.shakeAt) / (1 - C.shakeAt)) * 4) / 4) : 0;
        const key = lv + '|' + f.toFixed(4) + '|' + t.toFixed(4) + '|' + shake;
        if (key === this.drawn) {
            return;
        }
        const prevLv = +this.drawn.split('|')[0] || lv;
        this.drawn = key;
        // Transforms only (no width), so the glide never re-lays-out the page.
        this.el.fill.style.transform = `translateX(${((f - 1) * 100).toFixed(2)}%)`;
        this.el.trail.style.transform = `translateX(${((t - 1) * 100).toFixed(2)}%)`;
        if (this.el.tag.textContent !== String(lv)) {
            this.el.tag.textContent = lv;
        }
        const b = this.el.bar;
        if (b.classList.contains('near') !== shake > 0) {
            b.classList.toggle('near', shake > 0);
        }
        if (b.style.getPropertyValue('--lv-shake') !== String(shake)) {
            b.style.setProperty('--lv-shake', shake);
        }
        if (lv > prevLv) {
            // The fill wrapped: pulse the new level.
            b.classList.remove('up');
            void b.offsetWidth;
            b.classList.add('up');
        }
    },

    // Every frame (Game.loop): moves the bar (wall clock, so a low frame rate does not slow it) and
    // hides the level-up note.
    frame(dt) {
        const now = performance.now();
        const rdt = Math.min(0.1, Math.max(0, (now - (this.lastT || now)) / 1000));
        this.lastT = now;
        this.glide(rdt);
        this.paint();
        if (this.noteT > 0) {
            this.noteT -= dt;
            if (this.noteT <= 0) {
                this.el.note.hidden = true;
            }
        }
    }
};
