// Spores: the party's one wallet for the run. Tunables in `CONFIG.spores`.
//
// The host (or singleplayer, a host with nobody connected) is the only one that changes it
// (`writer`). Guests mirror it from the host's `sw` broadcasts and ask the host to spend it.
// Lost when the run ends (`reset` from `Game.startRun`), never saved to Supabase.
//
// Where Spores come from:
// - Kills: `Enemies.kill` on the host calls `onKill`, which pays `CONFIG.spores.drop[type]`.
//   Enemies spawned mid-fight (`Enemies.spawnLive`: thrown Caplings, the Hoard King's pods) are
//   `noLoot` and pay nothing; the DEV arena's summons are the exception. `noKill` enemies never pay.
// - Items turned into Spores (`Items.convert` -> `Items.onConvert` -> `converted`): their worth
//   (`CONFIG.items.convert` of the value). A guest's owned item goes to the host as `cv` (sent before
//   its new layout, so the host still has the item in `Items.party` and pays only for what it saw).
//   A guest's turned-down board card is paid by the host from the `pk` message (`Board.remotePick`).
// - Bleeding out (`Life.toSpectator` -> `bleedOut`): `CONFIG.spores.bleed` of the value of every item
//   the player held. A guest sends `bo`; the host pays from its own copy of that guest's items, only
//   while the guest is down, and empties the copy so it pays once.
//
// Spending: `spend(kind, data, done)`. `kinds[kind]` = { cost(by, data) -> Spores or -1 (refused),
// apply(by, data) -> reply fields }. On the host it runs at once; a guest sends `buy` { q, w: kind,
// ...data } and the host answers `buy` { q, ok, ...reply }, then `done(ok, reply)` runs.
//
// Messages: `sw` { n: total, d: change, w: why } host -> all; `cv` { i: item id } and `bo` {} guest ->
// host; `buy` both ways.
const Spores = {
    total: 0,
    rerolls: 0,         // the local player's event board rerolls this run (sets the price)
    kinds: {},
    pending: {},        // guest: request id -> done callback
    serial: 0,
    watchers: [],       // called after every change (`watch`)
    pop: null,          // the "+n" popup being merged into
    el: {},

    init() {
        const hud = document.getElementById('hud');
        const w = document.createElement('div');
        w.id = 'wallet';
        w.appendChild(this.icon());
        w.appendChild(document.createElement('b'));
        hud.appendChild(w);
        this.el.wallet = w;
        this.el.value = w.querySelector('b');
        Items.onConvert = (n, it, owned) => this.converted(n, it, owned);
        Net.on('sw', msg => this.fromHost(msg));
        Net.on('cv', (msg, from) => this.remoteConvert(msg, from));
        Net.on('bo', (msg, from) => this.remoteBleed(msg, from));
        Net.on('buy', (msg, from) => {
            if (Net.isHost) {
                this.remoteBuy(msg, from);
            } else {
                this.reply(msg);
            }
        });
        this.draw();
    },

    // The spore picture (media/hud/spore.png), for the HUD, the board and the inventory.
    icon() {
        const img = document.createElement('img');
        img.className = 'sporeIcon';
        img.src = 'media/hud/spore.png';
        img.alt = '';
        img.draggable = false;
        return img;
    },

    reset() {
        this.total = 0;
        this.rerolls = 0;
        this.pending = {};
        this.pop = null;
        if (this.el.wallet) {
            for (const p of this.el.wallet.querySelectorAll('.sporePop')) {
                p.remove();
            }
        }
        this.changed(0, 'reset');
    },

    watch(fn) {
        this.watchers.push(fn);
    },

    // True where the wallet may change: singleplayer or the co-op host.
    writer() {
        return !Coop.running || Net.isHost;
    },

    // Host / singleplayer: adds to the wallet. `why`: 'kill', 'convert', 'bleed' (or 'dev').
    add(n, why) {
        n = Math.round(n);
        if (!(n > 0) || !this.writer()) {
            return;
        }
        this.total += n;
        this.changed(n, why);
        this.share(n, why);
    },

    // Host / singleplayer: takes from the wallet (spending). Never below 0.
    take(n) {
        n = Math.min(this.total, Math.round(n));
        if (!(n > 0) || !this.writer()) {
            return;
        }
        this.total -= n;
        this.changed(-n, 'spend');
        this.share(-n, 'spend');
    },

    share(d, why) {
        if (Coop.running && Net.isHost) {
            Net.broadcast({ t: 'sw', n: this.total, d, w: why });
        }
    },

    fromHost(msg) {
        if (!Coop.running || Net.isHost) {
            return;
        }
        this.total = Math.max(0, msg.n | 0);
        this.changed(msg.d | 0, String(msg.w || ''));
    },

    changed(d, why) {
        this.draw();
        if (d > 0 && why === 'kill') {
            this.popup(d);
        }
        for (const fn of this.watchers) {
            fn(d, why);
        }
    },

    draw() {
        if (this.el.value) {
            this.el.value.textContent = String(this.total);
        }
    },

    // A "+n" floating up beside the wallet; kills close together add to the same one.
    popup(n) {
        const now = performance.now();
        const p = this.pop;
        if (p && p.el.isConnected && now - p.t < CONFIG.spores.popMerge * 1000) {
            p.n += n;
            p.t = now;
            p.el.textContent = '+' + p.n;
            p.el.classList.remove('go');
            void p.el.offsetWidth;
            p.el.classList.add('go');
            return;
        }
        const el = document.createElement('span');
        el.className = 'sporePop go';
        el.textContent = '+' + n;
        el.addEventListener('animationend', () => el.remove());
        this.el.wallet.appendChild(el);
        this.pop = { el, n, t: now };
    },

    // ------------------------------------------------------------------ earning

    onKill(e) {
        this.add(CONFIG.spores.drop[e.type] || 0, 'kill');
    },

    // `Items.onConvert`: runs before an owned item leaves the grid (see `Items.convert`).
    converted(n, it, owned) {
        if (this.writer()) {
            this.add(n, 'convert');
        } else if (owned) {
            Net.send({ t: 'cv', i: it.id });
        }
    },

    // The local player bled out: their items are about to be cleared.
    bleedOut() {
        if (this.writer()) {
            this.add(this.bleedWorth(Items.owned), 'bleed');
        } else if (Coop.running) {
            Net.send({ t: 'bo' });
        }
    },

    bleedWorth(list) {
        let v = 0;
        for (const it of list) {
            v += Items.value(it.id);
        }
        return Math.round(v * CONFIG.spores.bleed);
    },

    remoteConvert(msg, from) {
        if (!Coop.running || !Net.isHost || !from) {
            return;
        }
        const list = Items.party[from];
        const i = list ? list.findIndex(it => it.id === msg.i) : -1;
        if (i < 0) {
            return;
        }
        list.splice(i, 1);
        this.add(Items.worth(msg.i), 'convert');
    },

    remoteBleed(msg, from) {
        if (!Coop.running || !Net.isHost || !from) {
            return;
        }
        const p = Players.get(from);
        if (!p || !p.down) {
            return;
        }
        const v = this.bleedWorth(Items.party[from] || []);
        Items.setParty(from, []);
        this.add(v, 'bleed');
    },

    // ------------------------------------------------------------------ spending

    spend(kind, data, done) {
        const k = this.kinds[kind];
        if (!k) {
            done(false, null);
            return;
        }
        if (this.writer()) {
            const cost = k.cost(Players.local, data);
            if (cost < 0 || cost > this.total) {
                done(false, null);
                return;
            }
            this.take(cost);
            done(true, k.apply(Players.local, data) || {});
            return;
        }
        const q = ++this.serial;
        this.pending[q] = done;
        Net.send(Object.assign({}, data, { t: 'buy', q, w: kind }));
    },

    remoteBuy(msg, from) {
        if (!Coop.running || !from) {
            return;
        }
        const p = Players.get(from);
        const k = this.kinds[msg.w];
        let reply = { t: 'buy', q: msg.q, ok: false };
        if (p && k) {
            const cost = k.cost(p, msg);
            if (cost >= 0 && cost <= this.total) {
                this.take(cost);
                reply = Object.assign({}, k.apply(p, msg) || {}, { t: 'buy', q: msg.q, ok: true });
            }
        }
        Net.sendTo(from, reply);
    },

    reply(msg) {
        const done = this.pending[msg.q];
        delete this.pending[msg.q];
        if (done) {
            done(!!msg.ok, msg);
        }
    }
};
