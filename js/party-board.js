// Party screen: hold the party key (Tab) while playing. One row per player: a small static picture
// of their blob in their party colour (tipped over when downed, grey when dead), name, status and
// held weapon and run items, health, ping with signal bars, and how the connection travels (direct, LAN, relay).
// Ping and route come from Net.links (measured by the host, see Net.ping). Singleplayer shows
// just you. Rows are rebuilt when the roster changes; values refresh CONFIG.party.refresh times
// a second while it is open, and nothing runs while it is closed.
const PartyBoard = {
    el: null,
    rows: [],
    rowKey: '',
    open: false,
    refreshT: 0,
    pics: new Map(),
    ROUTES: { direct: 'Direct', lan: 'LAN', relay: 'Relay' },

    init() {
        const el = document.createElement('div');
        el.id = 'partyBoard';
        el.hidden = true;
        el.innerHTML =
            '<div class="pbHead"><b data-h="title"></b><span data-h="sub"></span></div>' +
            '<div class="pbCols"><span></span><span>Player</span><span>Health</span><span>Ping</span><span>Link</span></div>' +
            '<div data-h="rows"></div>' +
            '<div class="pbFoot" data-h="foot"></div>';
        this.head = {};
        el.querySelectorAll('[data-h]').forEach(n => {
            this.head[n.dataset.h] = n;
        });
        document.body.appendChild(el);
        this.el = el;
    },

    update(dt) {
        const want = Game.state === 'playing' && !!Game.room && Keys.held('party');
        if (want !== this.open) {
            this.open = want;
            this.el.hidden = !want;
            this.refreshT = 0;
        }
        if (!want) {
            return;
        }
        this.refreshT -= dt;
        if (this.refreshT > 0) {
            return;
        }
        this.refreshT = 1 / CONFIG.party.refresh;
        this.refresh();
    },

    // Who is in the party, in roster order, each in their party colour (Coop.colorOf).
    entries() {
        if (!Coop.running) {
            return [{ id: 'local', name: DB.name || 'You', host: true, me: true, color: Coop.COLORS[0], p: Players.local }];
        }
        return Net.roster.map((r, i) => {
            const me = r.id === Net.id;
            return {
                id: r.id,
                name: r.name,
                host: r.host,
                me,
                color: Coop.colorOf(r.id),
                p: me ? Players.local : Players.get(r.id)
            };
        });
    },

    refresh() {
        const list = this.entries();
        const key = list.map(e => e.id + ':' + e.name).join('|');
        if (key !== this.rowKey) {
            this.rowKey = key;
            this.build(list);
        }
        const H = this.head;
        if (Coop.running) {
            H.title.textContent = (Net.lobby && Net.lobby.name) || 'Party';
            H.sub.textContent = `${list.length} / ${CONFIG.maxPlayers} players`;
        } else {
            H.title.textContent = 'Singleplayer';
            H.sub.textContent = '';
        }
        H.foot.textContent = this.footer();
        list.forEach((e, i) => this.fill(this.rows[i], e));
    },

    footer() {
        if (!Coop.running) {
            return 'Playing solo: no connection needed.';
        }
        if (Net.isHost) {
            return 'You are hosting. Ping is the round trip from you to each player.';
        }
        const link = Net.links[Net.id];
        const ms = link && link[0] >= 0 ? link[0] + ' ms' : 'measuring';
        const route = link && this.ROUTES[link[1]];
        return `Your connection to the host: ${ms}${route ? ', ' + route.toLowerCase() : ''}.`;
    },

    build(list) {
        const box = this.head.rows;
        box.textContent = '';
        this.rows = list.map(e => {
            const row = document.createElement('div');
            row.className = 'pbRow' + (e.me ? ' me' : '');
            row.innerHTML =
                '<img alt="">' +
                '<div class="pbWho"><div class="pbName"><b data-r="name"></b><span data-r="tags"></span></div>' +
                '<div class="pbStatus" data-r="status"></div><div class="pbItems" data-r="items"></div></div>' +
                '<div class="pbHp"><div class="pbBar"><i data-r="hp"></i></div><span data-r="hpText"></span></div>' +
                '<div class="pbPing"><span class="pbSig" data-r="sig"><i></i><i></i><i></i><i></i></span><span data-r="ms"></span></div>' +
                '<div class="pbRoute" data-r="route"></div>';
            const r = { row, img: row.querySelector('img') };
            row.querySelectorAll('[data-r]').forEach(n => {
                r[n.dataset.r] = n;
            });
            r.img.src = this.picture(e.color);
            r.name.textContent = e.name || 'Player';
            r.tags.textContent = [e.host && Coop.running ? 'HOST' : '', e.me ? 'YOU' : ''].filter(Boolean).join(' · ');
            box.appendChild(row);
            return r;
        });
    },

    fill(r, e) {
        const p = e.p;
        let status = '';
        let state = '';
        if (!p) {
            status = 'Connecting...';
        } else if (p.dead) {
            status = 'Dead - spectating';
            state = 'dead';
        } else if (p.down) {
            status = 'Downed - needs a revive';
            state = 'down';
        } else if (Coop.running && Coop.partyKey && p.room !== Coop.partyKey) {
            status = 'Travelling';
        } else {
            const w = p.weapon && Weapons.get(p.weapon);
            status = w ? w.name : '';
        }
        r.status.textContent = status;
        r.row.dataset.state = state;

        // Run items in their grid (each item once, with a count for repeats).
        const counts = Inventory.countsOf(Items.of(p));
        const key = [...counts].map(([id, n]) => id + n).join(',');
        if (r.itemKey !== key) {
            r.itemKey = key;
            Inventory.tiles(r.items, counts, CONFIG.party.items);
        }

        // Max HP follows each player's run items.
        const max = e.me ? Vitals.max : Items.maxHpOf(Items.of(p));
        const hp = !p ? 0 : e.me ? Math.max(0, Math.ceil(Vitals.hp)) : Math.round(p.hpF * max);
        const f = p ? Math.max(0, Math.min(1, hp / max)) : 0;
        r.hp.style.width = (f * 100).toFixed(1) + '%';
        r.hp.className = f > 0.5 ? 'ok' : f > 0.25 ? 'mid' : 'low';
        r.hpText.textContent = p ? (p.dead ? '-' : `${hp} / ${max}`) : '';

        const link = this.linkOf(e);
        r.ms.textContent = link.text;
        r.sig.dataset.n = link.bars;
        r.sig.dataset.q = link.quality;
        r.route.textContent = link.route;
    },

    // Ping text, signal bars (0-4), quality class and route label for one player.
    linkOf(e) {
        if (!Coop.running) {
            return { text: '-', bars: 4, quality: 'good', route: 'Local' };
        }
        // A guest that has not heard from the host for a while: every link through it is suspect.
        const cut = Net.isGuest && performance.now() - Net.heard > CONFIG.party.stale * 1000;
        if (e.host) {
            return cut ? { text: 'lost', bars: 0, quality: 'bad', route: 'Host' }
                : { text: Net.isHost ? '-' : this.msOf(Net.links[Net.id]), bars: 4, quality: 'good', route: 'Host' };
        }
        const link = Net.links[e.id];
        const route = (link && this.ROUTES[link[1]]) || '';
        if (cut || (link && link[2])) {
            return { text: 'lagging', bars: 0, quality: 'bad', route };
        }
        if (!link || link[0] < 0) {
            return { text: '...', bars: 0, quality: 'wait', route };
        }
        const ms = link[0];
        const B = CONFIG.party.bars;
        const bars = ms <= B[0] ? 4 : ms <= B[1] ? 3 : ms <= B[2] ? 2 : 1;
        return { text: ms + ' ms', bars, quality: ['bad', 'bad', 'poor', 'fair', 'good'][bars], route };
    },

    msOf(link) {
        return link && link[0] >= 0 ? link[0] + ' ms' : '...';
    },

    // A small static picture of a player's blob (the Avatar body: a capsule with two dark eyes),
    // drawn once per colour.
    picture(color) {
        if (this.pics.has(color)) {
            return this.pics.get(color);
        }
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        const ctx = c.getContext('2d');
        const hex = '#' + color.toString(16).padStart(6, '0');
        ctx.fillStyle = 'rgba(0, 0, 0, .25)';
        ctx.beginPath();
        ctx.ellipse(32, 59, 15, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
        const body = new Path2D();
        const x = 18;
        const w = 28;
        const top = 6;
        const bottom = 58;
        const r = w / 2;
        body.moveTo(x, top + r);
        body.arc(x + r, top + r, r, Math.PI, 0);
        body.lineTo(x + w, bottom - r * 0.6);
        body.quadraticCurveTo(x + w, bottom, x + r, bottom);
        body.quadraticCurveTo(x, bottom, x, bottom - r * 0.6);
        body.closePath();
        ctx.fillStyle = hex;
        ctx.fill(body);
        const shade = ctx.createLinearGradient(x, 0, x + w, 0);
        shade.addColorStop(0, 'rgba(255, 255, 255, .28)');
        shade.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
        shade.addColorStop(1, 'rgba(0, 0, 0, .28)');
        ctx.fillStyle = shade;
        ctx.fill(body);
        ctx.fillStyle = '#15171c';
        for (const ex of [26.5, 37.5]) {
            ctx.beginPath();
            ctx.arc(ex, 19, 2.6, 0, Math.PI * 2);
            ctx.fill();
        }
        const url = c.toDataURL();
        this.pics.set(color, url);
        return url;
    }
};
