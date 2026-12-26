// Sealed rooms and the event board.
//
// A room def with `sealed: true` (combat, elite) keeps its door locked until every enemy that
// counts (not `noKill`) is dead. The moment it is cleared (`update`, every client: the host from its
// own enemies, a guest once it has the host's enemy list) the door unlocks, the run clock stops
// (`CONFIG.threat.clockNeedsEnemies`) and a ROOM CLEARED note shows. The clear is remembered per
// room key, so a guest whose puppets are reloaded later still counts it.
//
// Going through the door of a cleared sealed room opens the event board before the map
// (`Game.leaveRoom`, and `Coop.travel` for a guest the party moved on without). Its first kind is
// the pick 1 of 3: `CONFIG.board.cards` items rolled on a stream of their own for this room and
// this player's slot (`offers`), so every player gets their own cards and the host can work out
// anyone's. Click a card to take it; it goes to the first free spot of the grid, and if there is
// none the inventory opens with it in hand (place it, swap something out, or turn what is left in
// hand into Spores). Each card can also be turned into Spores instead (`CONFIG.items.convert`).
// Later kinds (take a curse for a reward...) go in the same screen.
//
// Singleplayer pauses on the board. Co-op keeps running; once the host has chosen the next room,
// anyone still on the board (or its inventory) gets `CONFIG.board.coopWait` seconds, then the
// rarest card is taken for them (turned into Spores if it does not fit).
//
// The elite room that gives a weapon (`node.arms`, js/loadout.js) has a page of weapons first (`page`
// 'arms'): one of them is taken, then the items come as usual.
//
// Reroll: the board's Reroll button spends Spores (`CONFIG.spores.reroll`: base, then +step for each
// reroll this player has made this run) on new cards: `offers(key, slot, n)` with the reroll count
// `n` in the seed. It goes through `Spores.spend('reroll')`, so a guest's reroll is the host's call.
//
// Clearing a sealed room heals each player in it `CONFIG.spores.clearHeal` of their max HP.
//
// Co-op checks: a guest sends `pk` (room key, card index or -1 for turned into Spores, then `c` the
// card turned down) before its new layout. The host works out the same cards (with that guest's
// rerolls for the room, `rolls`) and allows that item once more for that guest, or pays the turned-down
// card's worth into the wallet; `allowed` drops any item in a guest's `inv` that was never allowed
// (all are allowed while the host has dev mode on, for the dev console and the Item room).
const Board = {
    active: false,
    key: '',
    page: 'items',          // or 'arms'
    cards: [],
    done: null,
    deadline: 0,
    cleared: new Set(),     // room keys cleared this run
    claimed: new Set(),     // room keys whose board this player has had
    left: 0,                // enemies still alive in the current sealed room
    noteT: 0,
    granted: {},            // host: guest id -> Set of room keys already picked from
    allow: {},              // host: guest id -> { item id: copies allowed }
    roll: 0,                // rerolls on the open board
    rolling: false,         // a guest's reroll is waiting for the host
    rolls: {},              // host: guest id -> { count: rerolls this run, [room key]: rerolls there }
    el: {},

    init() {
        const $ = id => document.getElementById(id);
        this.el = {
            screen: $('boardScreen'),
            title: $('boardTitle'),
            lead: $('boardLead'),
            cards: $('boardCards'),
            timer: $('boardTimer'),
            note: $('clearNote'),
            spores: $('boardSpores'),
            reroll: $('boardReroll')
        };
        this.el.reroll.addEventListener('click', () => this.reroll());
        Spores.watch(() => this.drawFoot());
        // Rerolling: `by` is a player record (the local one, or a guest on the host).
        Spores.kinds.reroll = {
            cost: (by, data) => {
                if (by === Players.local) {
                    return this.active ? this.rerollPrice(Spores.rerolls) : -1;
                }
                const key = String(data.r);
                const [l, i] = key.split(':').map(Number);
                const node = RunMap.layers[l] && RunMap.layers[l][i];
                const def = node && Rooms.get(node.type);
                if (!def || !def.sealed || !node.visited) {
                    return -1;
                }
                return this.rerollPrice((this.rolls[by.id] || {}).count || 0);
            },
            apply: (by, data) => {
                if (by === Players.local) {
                    Spores.rerolls++;
                    return { n: this.roll + 1 };
                }
                const r = this.rolls[by.id] || (this.rolls[by.id] = { count: 0 });
                const key = String(data.r);
                r.count++;
                r[key] = (r[key] || 0) + 1;
                return { n: r[key] };
            }
        };
        // 1, 2, 3 take a card (the number shown in its corner).
        addEventListener('keydown', e => {
            if (!this.active || Game.state !== 'board' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) {
                return;
            }
            const k = /^Digit([1-9])$/.exec(e.code);
            if (k && this.cards[+k[1] - 1]) {
                e.preventDefault();
                this.take(+k[1] - 1);
            }
        });
    },

    // ------------------------------------------------------------------ run and room

    reset() {
        this.cancel();
        this.cleared.clear();
        this.claimed.clear();
        this.granted = {};
        this.allow = {};
        this.rolls = {};
        this.roll = 0;
        this.rolling = false;
        this.left = 0;
        this.noteT = 0;
        this.el.note.hidden = true;
    },

    // Called after a room is built: a sealed room starts with its door locked.
    roomBuilt(room, def) {
        if (def && def.sealed && room.door) {
            room.door.locked = !this.cleared.has(Game.roomKey);
        }
    },

    // Every frame the room runs: watches for the clear.
    update(dt) {
        const def = Game.def;
        const room = Game.room;
        if (this.noteT > 0) {
            this.noteT -= dt;
            if (this.noteT <= 0) {
                this.el.note.hidden = true;
            }
        }
        if (!room || !def || !def.sealed) {
            this.left = 0;
            return;
        }
        const key = Game.roomKey;
        let left = 0;
        for (const e of Enemies.list) {
            if (Twists.foe(e)) {
                left++;
            }
        }
        this.left = left;
        if (!this.cleared.has(key) && Game.present && !left && (!Enemies.puppets || Enemies.synced)) {
            this.cleared.add(key);
            this.noteT = CONFIG.board.clearNote;
            this.el.note.hidden = false;
            this.el.note.classList.remove('show');
            void this.el.note.offsetWidth;
            this.el.note.classList.add('show');
            Sfx.play('join');
            if (!Players.local.down) {
                Vitals.heal(Math.round(Vitals.max * CONFIG.spores.clearHeal));
            }
        }
        if (room.door) {
            room.door.locked = !this.cleared.has(key);
        }
    },

    // Whether the local player still has this room's board to come.
    owed() {
        const key = Game.roomKey;
        return !!key && !!Game.def && !!Game.def.sealed && this.cleared.has(key) && !this.claimed.has(key) &&
            !Players.local.dead;
    },

    // ------------------------------------------------------------------ offers

    // A player's slot: their party colour index in co-op (fixed for the session), 0 in singleplayer.
    slotOf(id) {
        if (!Coop.running) {
            return 0;
        }
        const i = Net.roster.findIndex(r => r.id === id);
        const r = Net.roster[i];
        return r && Number.isInteger(r.c) ? r.c : Math.max(0, i);
    },

    // The cards for one room and slot: item ids, rolled on their own seeded stream (never the world
    // stream), so they are the same on every client and whatever else was rolled. `n`: rerolls.
    // `who`: the player (items for a weapon they do not have are left out).
    offers(key, slot, n = 0, who = Players.local.id) {
        const l = Number(String(key).split(':')[0]) || 0;
        const t = Math.max(0, Math.min(1, l / Math.max(1, RunMap.layers.length - 1)));
        const rnd = Rng.make(Rng.hash(Rng.seed + '/pick/' + key + '/' + slot + (n > 0 ? '/r' + n : '')));
        const own = Loadout.of(who);
        return Items.roll(rnd, CONFIG.board.cards, t, def => !def.weapon || own.includes(def.weapon));
    },

    // ------------------------------------------------------------------ the board

    open(done) {
        if (this.active) {
            return;
        }
        this.active = true;
        this.key = Game.roomKey;
        this.claimed.add(this.key);
        this.done = done;
        this.roll = 0;
        this.rolling = false;
        const node = Shop.node(this.key);
        this.page = 'arms';
        this.cards = node && node.arms && !Loadout.all ? Loadout.offer(this.key) : [];
        if (!this.cards.length) {
            this.itemPage();
        }
        this.deadline = 0;
        // A guest whose party has already moved on gets the countdown at once.
        if (Coop.running && Net.isGuest && Coop.partyKey && Coop.partyKey !== this.key) {
            this.hostMoved();
        }
        this.build();
        Game.setState('board');
        if (document.pointerLockElement) {
            document.exitPointerLock();
        }
    },

    itemPage() {
        this.page = 'items';
        this.cards = this.offers(this.key, this.slotOf(Players.local.id));
    },

    // The weapon page's cards.
    buildArms(box) {
        this.el.title.textContent = 'New weapon';
        this.el.lead.textContent = 'Choose one to keep for this run. Your item comes next.';
        this.cards.forEach((id, k) => {
            const def = Weapons.get(id);
            const card = document.createElement('div');
            card.className = 'bCard bArms';
            card.style.setProperty('--rar', Loadout.css(id));
            card.style.animationDelay = (k * 0.06) + 's';
            const take = document.createElement('button');
            take.type = 'button';
            take.className = 'bTake';
            take.dataset.sfx = 'none';
            take.innerHTML = '<kbd class="bKey"></kbd><span class="bRar"></span><span class="bArt"><img alt=""></span><b class="bName"></b>' +
                '<span class="bDesc"></span><span class="bDesc bAlt"><kbd></kbd><span></span></span><span class="bCta">Take</span>';
            take.querySelector('.bKey').textContent = k + 1;
            take.querySelector('.bRar').textContent = def.about.kind;
            take.querySelector('.bArt img').src = Loadout.picture(id);
            take.querySelector('.bName').textContent = def.name;
            take.querySelector('.bDesc').textContent = def.about.main;
            take.querySelector('.bAlt kbd').textContent = Keys.key('alt');
            take.querySelector('.bAlt span').textContent = def.about.alt;
            take.addEventListener('click', () => this.take(k));
            card.appendChild(take);
            box.appendChild(card);
        });
        this.el.timer.hidden = true;
        this.drawFoot();
    },

    build() {
        const box = this.el.cards;
        box.textContent = '';
        if (this.page === 'arms') {
            this.buildArms(box);
            return;
        }
        this.el.title.textContent = 'Spoils';
        this.el.lead.textContent = 'Choose one to keep.';
        const order = Object.keys(CONFIG.items.rarities);
        this.cards.forEach((id, k) => {
            const def = Items.get(id);
            const R = CONFIG.items.rarities[def.rarity];
            const card = document.createElement('div');
            card.className = 'bCard';
            card.style.setProperty('--rar', R.color);
            card.style.animationDelay = (k * 0.06) + 's';
            const take = document.createElement('button');
            take.type = 'button';
            take.className = 'bTake';
            take.dataset.sfx = 'none';
            take.innerHTML = '<kbd class="bKey"></kbd><span class="bRar"></span><span class="bArt"></span><b class="bName"></b>' +
                '<span class="bStats"></span><span class="bTags"></span><span class="bDesc"></span><span class="bCta">Take</span>';
            take.querySelector('.bKey').textContent = k + 1;
            take.querySelector('.bRar').textContent = def.rarity;
            take.querySelector('.bArt').appendChild(Inventory.picture(id, 0, 2.6));
            take.querySelector('.bName').textContent = def.name;
            const stats = take.querySelector('.bStats');
            for (const [label, value] of Items.describe(def.stats)) {
                const row = document.createElement('span');
                row.innerHTML = '<i></i><em></em>';
                row.firstChild.textContent = label;
                row.lastChild.textContent = value;
                stats.appendChild(row);
            }
            Inventory.tagChips(take.querySelector('.bTags'), def.tags);
            take.querySelector('.bDesc').textContent = def.weapon ? 'Only while the ' + (Weapons.get(def.weapon) ? Weapons.get(def.weapon).name : def.weapon) + ' is held.' : '';
            take.addEventListener('click', () => this.take(k));
            const sell = document.createElement('button');
            sell.type = 'button';
            sell.className = 'bSell mini';
            sell.textContent = `Turn into ${Items.worth(id)} Spores`;
            sell.addEventListener('click', () => this.turnDown(k));
            card.appendChild(take);
            card.appendChild(sell);
            card.dataset.rank = order.indexOf(def.rarity);
            box.appendChild(card);
        });
        this.el.timer.hidden = true;
        this.drawFoot();
    },

    rerollPrice(count) {
        const R = CONFIG.spores.reroll;
        return R.base + R.step * count;
    },

    // The wallet line and the Reroll button under the cards.
    drawFoot() {
        if (!this.el.spores) {
            return;
        }
        const price = this.rerollPrice(Spores.rerolls);
        this.el.reroll.hidden = this.page === 'arms';
        this.el.spores.textContent = '';
        this.el.spores.appendChild(Spores.icon());
        this.el.spores.appendChild(document.createTextNode(` ${Spores.total} Spores`));
        this.el.reroll.textContent = 'Reroll  ';
        this.el.reroll.appendChild(Spores.icon());
        this.el.reroll.appendChild(document.createTextNode(` ${price}`));
        this.el.reroll.disabled = !this.active || this.rolling || !this.cards.length || Spores.total < price;
        this.el.reroll.title = Spores.total < price ? 'Not enough Spores' : 'New cards for Spores';
    },

    reroll() {
        if (!this.active || this.page === 'arms' || this.rolling || !this.cards.length || Spores.total < this.rerollPrice(Spores.rerolls)) {
            return;
        }
        const key = this.key;
        this.rolling = Coop.running && Net.isGuest;
        this.drawFoot();
        Spores.spend('reroll', { r: key }, (ok, reply) => {
            this.rolling = false;
            if (!ok || !this.active || this.key !== key) {
                this.drawFoot();
                if (!ok) {
                    Sfx.play('error');
                }
                return;
            }
            if (!Spores.writer()) {
                Spores.rerolls++;
            }
            this.roll = reply && reply.n > 0 ? reply.n : this.roll + 1;
            this.cards = this.offers(key, this.slotOf(Players.local.id), this.roll);
            Sfx.play('open');
            this.build();
        });
    },

    take(k, auto) {
        // While a guest's reroll waits for the host, the cards on screen are about to change.
        if (!this.active || !this.cards[k] || this.rolling) {
            return;
        }
        const id = this.cards[k];
        if (this.page === 'arms') {
            Loadout.take(this.key, id);
            Sfx.play('open');
            this.itemPage();
            this.build();
            return;
        }
        this.send(k);
        Sfx.play('click');
        const it = Items.give(id)[0];
        this.hide();
        if (it.x >= 0) {
            this.finish();
        } else if (auto) {
            Items.convert(it);
            this.finish();
        } else {
            // No room: the inventory opens with it in hand.
            Inventory.open({ hold: it, must: true, deadline: this.deadline, then: () => this.finish() });
        }
    },

    turnDown(k) {
        if (!this.active || !this.cards[k] || this.rolling) {
            return;
        }
        this.send(-1, k);
        Sfx.play('click');
        Items.convert({ id: this.cards[k] });
        this.hide();
        this.finish();
    },

    // Guest: tells the host which card was taken (or, with k -1, which card `c` was turned into
    // Spores), before the new layout goes out.
    send(k, c) {
        if (Coop.running && Net.isGuest) {
            const msg = { t: 'pk', r: this.key, k };
            if (k < 0) {
                msg.c = c;
            }
            Net.send(msg);
        }
    },

    hide() {
        this.el.timer.hidden = true;
        this.el.cards.textContent = '';
    },

    finish() {
        this.active = false;
        this.deadline = 0;
        const done = this.done;
        this.done = null;
        if (done) {
            done();
        }
    },

    // Leaving the run (menu, death, run complete): drop the board without going on.
    cancel() {
        if (this.active) {
            this.active = false;
            this.done = null;
            this.deadline = 0;
            this.hide();
        }
        if (Inventory.opts && Inventory.opts.must) {
            Inventory.cancel();
        }
    },

    // Co-op: the host has chosen the next room. Anyone still choosing gets `coopWait` seconds.
    hostMoved() {
        const until = performance.now() + CONFIG.board.coopWait * 1000;
        if (this.active && !this.deadline) {
            this.deadline = until;
        }
        if (Inventory.opts && Inventory.opts.must && !Inventory.opts.deadline) {
            Inventory.opts.deadline = until;
        }
    },

    // Every frame: the countdown and the pick made for a player who ran out of time.
    frame() {
        if (!this.active || !this.deadline) {
            return;
        }
        const left = (this.deadline - performance.now()) / 1000;
        if (left > 0) {
            this.el.timer.hidden = false;
            this.el.timer.textContent = `The party has moved on - choosing for you in ${Math.ceil(left)}s`;
            return;
        }
        // A reroll still waiting for the host: pick from its cards once they arrive.
        if (this.rolling) {
            return;
        }
        // The first weapon, then (next frame) the rarest card (the first of them on a tie).
        if (this.page === 'arms') {
            this.take(0);
            return;
        }
        const order = Object.keys(CONFIG.items.rarities);
        let best = 0;
        this.cards.forEach((id, k) => {
            if (order.indexOf(Items.defs[id].rarity) > order.indexOf(Items.defs[this.cards[best]].rarity)) {
                best = k;
            }
        });
        this.take(best, true);
    },

    // ------------------------------------------------------------------ host checks

    remotePick(msg, from) {
        if (!Coop.running || !Net.isHost || !from) {
            return;
        }
        const key = String(msg.r);
        const [l, i] = key.split(':').map(Number);
        const node = RunMap.layers[l] && RunMap.layers[l][i];
        const def = node && Rooms.get(node.type);
        const done = this.granted[from] || (this.granted[from] = new Set());
        if (!def || !def.sealed || !node.visited || done.has(key)) {
            return;
        }
        done.add(key);
        const k = msg.k | 0;
        const cards = this.offers(key, this.slotOf(from), (this.rolls[from] || {})[key] || 0, from);
        if (k >= 0) {
            const id = cards[k];
            if (id) {
                const a = this.allow[from] || (this.allow[from] = {});
                a[id] = (a[id] || 0) + 1;
            }
        } else if (cards[msg.c | 0] && msg.c !== undefined) {
            // Turned down: its worth goes into the wallet (once per room, like a pick).
            Spores.add(Items.worth(cards[msg.c | 0]), 'convert');
        }
    },

    // A guest's layout rows with every item it was never allowed taken out. What it holds now is
    // then all it is allowed (an item it turned into Spores or lost cannot come back).
    allowed(from, rows) {
        if (!Array.isArray(rows)) {
            return [];
        }
        if (Settings.values.devMode) {
            return rows;
        }
        const left = Object.assign({}, this.allow[from] || {});
        const out = [];
        for (const r of rows) {
            if (Array.isArray(r) && left[r[0]] > 0) {
                left[r[0]]--;
                out.push(r);
            }
        }
        const now = {};
        for (const r of out) {
            now[r[0]] = (now[r[0]] || 0) + 1;
        }
        this.allow[from] = now;
        return out;
    }
};
