// Run summary on the death and run complete screens: time, rooms cleared, kills and the seed.
// - Time: wall-clock time since `Game.startRun` (pauses and the map included).
// - Rooms cleared: visited map nodes, not counting the start room or the room the run ended in
//   on a death.
// - Kills: the local player's own kills. `Enemies.dealt` sees every enemy a local shot killed
//   (singleplayer and host), and guests get theirs back in the host's `hm` reply (Coop.hitReport).
// - Damage: health the local player's own hits took off enemies, counted in the same two places.
//   Only the leaderboard uses it (js/leaderboard.js).
// - Seed: `Rng.seed`, the number the dev seed box accepts.
const RunStats = {
    t0: 0,
    t1: 0,
    kills: 0,
    damage: 0,
    dev: false,         // dev mode was on at some point in this run (Settings.apply)
    seed: 0,
    running: false,

    start(seed) {
        this.t0 = performance.now();
        this.t1 = 0;
        this.kills = 0;
        this.damage = 0;
        this.dev = Settings.values.devMode;
        this.seed = seed >>> 0;
        this.running = true;
    },

    kill() {
        if (this.running) {
            this.kills++;
        }
    },

    hit(amount) {
        if (this.running) {
            this.damage += amount;
        }
    },

    stop() {
        if (this.running) {
            this.running = false;
            this.t1 = performance.now();
        }
    },

    rooms(died) {
        let n = 0;
        for (const layer of RunMap.layers) {
            for (const node of layer) {
                if (node.visited && node.type !== 'start' && !(died && node === RunMap.current)) {
                    n++;
                }
            }
        }
        return n;
    },

    time() {
        return this.clock(Math.max(0, Math.floor(((this.t1 || performance.now()) - this.t0) / 1000)));
    },

    clock(s) {
        const h = Math.floor(s / 3600);
        const m = Math.floor(s / 60) % 60;
        const two = n => String(n).padStart(2, '0');
        return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
    },

    // Fills the screen's stats grid and seed line (`prefix` 'dead' or 'end').
    show(prefix, died) {
        this.stop();
        const stats = document.getElementById(prefix + 'Stats');
        const seedEl = document.getElementById(prefix + 'Seed');
        stats.textContent = '';
        for (const [label, value] of [['Time', this.time()], ['Rooms cleared', this.rooms(died)], ['Kills', this.kills]]) {
            const cell = document.createElement('div');
            cell.className = 'stat';
            const name = document.createElement('span');
            name.textContent = label;
            const num = document.createElement('b');
            num.textContent = value;
            cell.append(name, num);
            stats.appendChild(cell);
        }
        seedEl.textContent = 'Seed';
        const code = document.createElement('code');
        code.textContent = String(this.seed);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mini ghost';
        btn.textContent = 'Copy';
        btn.addEventListener('click', () => this.copy(code, btn));
        seedEl.append(code, btn);
        Leaderboard.finish(document.getElementById(prefix + 'Board'), !died, this.rooms(died));
    },

    async copy(code, btn) {
        try {
            await navigator.clipboard.writeText(code.textContent);
            btn.textContent = 'Copied';
        } catch (e) {
            const range = document.createRange();
            range.selectNodeContents(code);
            const sel = getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            btn.textContent = 'Ctrl+C';
        }
        setTimeout(() => {
            btn.textContent = 'Copy';
        }, 1600);
    }
};
