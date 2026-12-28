// The global leaderboard: the screen on the main menu, and sending the local player's finished runs.
// - Three sections: total damage, total floors (rooms cleared) and fastest win.
// - `begin` asks the server for a run id when a run starts (its clock starts there); `finish` sends the
//   run's numbers on the death and run complete screens. The server adds them up and checks them
//   (`start_run`, `finish_run`, `get_leaderboard` in supabase/migrations/20261228120000_leaderboard.sql).
// - Runs with dev mode on at any point (`RunStats.dev`) or on a dev start's short map are never sent.
//   Offline the game plays on as usual and the run is not counted.
const Leaderboard = {
    SECTIONS: {
        damage: { unit: 'Damage', hint: 'Damage dealt to enemies, all runs together.', show: v => v.toLocaleString('en') },
        floors: { unit: 'Floors', hint: 'Rooms cleared, all runs together.', show: v => v.toLocaleString('en') },
        fastest: { unit: 'Time', hint: 'Fastest run that beat the boss.', show: v => RunStats.clock(Math.floor(v / 1000)) }
    },
    section: 'damage',
    run: null,          // this run's id from the server
    asking: null,       // the request for it, while it is on its way
    runN: 0,            // counts runs, so a late answer for an old run is dropped
    asked: 0,           // the same for the lists
    el: {},

    init() {
        for (const id of ['leaderTabs', 'leaderHint', 'leaderHead', 'leaderUnit', 'leaderList', 'leaderMsg']) {
            this.el[id] = document.getElementById(id);
        }
        for (const btn of this.el.leaderTabs.children) {
            btn.addEventListener('click', () => this.load(btn.dataset.section));
        }
        // Once the connection is up: the list if it is open, the run id if a run began without one.
        let was = DB.online;
        DB.watch(() => {
            const now = DB.online;
            if (now && !was) {
                if (Game.state === 'leaderboard') {
                    this.load(this.section);
                } else if (RunStats.running && !this.run && !this.asking) {
                    this.ask();
                }
            }
            was = now;
        });
    },

    open() {
        Game.setState('leaderboard');
        this.load(this.section);
    },

    async load(section) {
        const e = this.el;
        const S = this.SECTIONS[section];
        const n = ++this.asked;
        this.section = section;
        for (const btn of e.leaderTabs.children) {
            btn.classList.toggle('on', btn.dataset.section === section);
            btn.setAttribute('aria-pressed', btn.dataset.section === section);
        }
        e.leaderHint.textContent = S.hint;
        e.leaderUnit.textContent = S.unit;
        this.fill([], 'Loading...');
        const res = await DB.rpc('get_leaderboard', { p_board: section });
        if (n !== this.asked) {
            return;
        }
        this.fill(res.data || [], res.error || (res.data.length ? '' : 'Nobody is on here yet. Finish a run to be the first.'));
    },

    fill(rows, msg) {
        const e = this.el;
        e.leaderList.textContent = '';
        for (const r of rows) {
            const li = document.createElement('li');
            li.classList.toggle('me', !!r.me);
            for (const text of [r.place, this.country(r.country), r.name, this.SECTIONS[this.section].show(Number(r.value))]) {
                const span = document.createElement('span');
                span.textContent = text;
                span.title = text;
                li.appendChild(span);
            }
            e.leaderList.appendChild(li);
        }
        e.leaderHead.hidden = !rows.length;
        e.leaderMsg.textContent = msg;
    },

    // 'PL' -> the Polish flag and 'Poland'. A flag emoji is the code's two letters as regional
    // indicators; the font in css/glass.css draws them, since Windows cannot.
    country(code) {
        if (!code) {
            return '-';
        }
        const flag = String.fromCodePoint(...[...code].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
        let name = code;
        try {
            name = new Intl.DisplayNames('en', { type: 'region' }).of(code) || code;
        } catch (e) {
        }
        return flag + ' ' + name;
    },

    // ------------------------------------------------------------------ this player's runs

    begin() {
        this.run = null;
        this.asking = null;
        this.runN++;
        this.ask();
    },

    ask() {
        if (!DB.online || !this.counts()) {
            return;
        }
        const n = this.runN;
        const asking = DB.rpc('start_run').then(res => {
            if (n === this.runN) {
                this.run = res.data || null;
                this.asking = null;
            }
        });
        this.asking = asking;
    },

    counts() {
        return !RunStats.dev && !Settings.values.devMode && (!RunMap.layers.length || RunMap.layers.length === CONFIG.stages);
    },

    // Sends the run that just ended and says in `line` what came of it.
    async finish(line, won, floors) {
        const say = text => {
            line.textContent = text;
        };
        const n = this.runN;
        const run = { p_damage: Math.round(RunStats.damage), p_floors: floors, p_won: won, p_ms: Math.round(RunStats.t1 - RunStats.t0) };
        if (!this.counts()) {
            say('Leaderboard: dev mode runs do not count.');
            return;
        }
        say('Leaderboard: sending...');
        await this.asking;
        if (n !== this.runN) {
            return;
        }
        if (!this.run) {
            say('Leaderboard: not counted, there was no connection to the server.');
            return;
        }
        run.p_run = this.run;
        this.run = null;
        run.p_country = await this.lookUp();
        const res = await DB.rpc('finish_run', run);
        if (n === this.runN) {
            say(res.error ? 'Leaderboard: ' + res.error
                : `Leaderboard: added ${run.p_damage.toLocaleString('en')} damage and ${floors} floor${floors === 1 ? '' : 's'}.`);
        }
    },

    // The country the connection comes from, as Cloudflare in front of Supabase sees it. The server
    // only uses it when the request itself does not say.
    async lookUp() {
        try {
            const res = await fetch(DB.url + '/cdn-cgi/trace', { signal: AbortSignal.timeout(3000) });
            const m = /^loc=([A-Z]{2})$/m.exec(await res.text());
            return m ? m[1] : null;
        } catch (e) {
            return null;
        }
    }
};
