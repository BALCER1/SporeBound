// The inventory screen (the `inventory` key, I), the item row on the HUD and item pictures.
//
// The screen shows the local player's grid (`Items`, `CONFIG.inventory`). Drag an item to move it;
// R, right click or the mouse wheel turns the one in hand. Dropping it on another single item swaps
// them (that one is then in hand). Dropping it on "Turn into Spores" breaks it down
// (`Items.convert`). Loose items (only the dev console makes them) sit in a tray under the grid and
// do not count until placed; nothing can be put back there. Hovering an item shows its details,
// otherwise the totals and set groups. Linked items (sharing a tag, touching) get one outline round
// the whole group in the tag's colour (`drawLinks`).
//
// Singleplayer pauses while it is open (state `'inventory'`); co-op keeps running with the player
// standing still. I closes it and goes back to the game, Esc goes to the pause menu.
//
// `open({ hold, must, deadline, then })` is how the event board uses it: `hold` starts in hand,
// `must` means whatever is still in hand when it closes is turned into Spores (and Esc does
// nothing), `deadline` closes it by itself (co-op), and `then` runs instead of going back to the game.
//
// Pictures (`picture`): media/items/<id>.png, 64 px a grid cell (a 2 x 1 item is 128 x 64), drawn
// for the unturned shape and turned with CSS. Coloured cells sit under it, so a missing picture
// still shows the shape.
const Inventory = {
    opts: null,
    held: null,
    hover: null,
    el: {},
    hudKey: '',
    pointer: { x: 0, y: 0 },

    init() {
        const $ = id => document.getElementById(id);
        this.el = {
            screen: $('invScreen'),
            grid: $('invGrid'),
            items: $('invItems'),
            links: $('invLinks'),
            preview: $('invPreview'),
            loose: $('invLoose'),
            looseBox: $('invLooseBox'),
            info: $('invInfo'),
            sell: $('invSell'),
            close: $('invClose'),
            timer: $('invTimer'),
            hint: $('invHint'),
            count: $('invCount'),
            spores: $('invSpores'),
            hand: $('invHand'),
            row: $('itemRow')
        };
        Spores.watch(() => this.drawSpores());
        const C = CONFIG.inventory;
        this.el.screen.style.setProperty('--cell', (C.cell / 16) + 'rem');
        this.el.close.addEventListener('click', () => this.close());
        Items.watch(() => {
            this.refreshHud();
            if (Game.state === 'inventory') {
                this.render();
            }
        });
        Keys.onPress('inventory', e => {
            if (e.repeat) {
                return;
            }
            if (Game.state === 'playing') {
                this.open();
            } else if (Game.state === 'inventory' && !(this.opts && this.opts.must)) {
                this.close();
            }
        });
        addEventListener('keydown', e => {
            if (Game.state !== 'inventory') {
                return;
            }
            if (e.code === 'Escape' && !(this.opts && this.opts.must)) {
                this.close(true);
            } else if (e.code === 'KeyR' && !e.repeat && this.held) {
                this.turn();
            }
        });
        addEventListener('pointermove', e => {
            this.pointer.x = e.clientX;
            this.pointer.y = e.clientY;
            if (Game.state === 'inventory' && this.held) {
                this.drawHeld();
            }
        });
        addEventListener('pointerup', e => {
            if (Game.state === 'inventory' && this.held && this.held.pressed && e.button === 0) {
                this.drop(e);
            }
        });
        addEventListener('pointerdown', e => {
            if (Game.state === 'inventory' && this.held && e.button === 0) {
                this.held.pressed = true;
            }
        });
        this.el.screen.addEventListener('contextmenu', e => {
            e.preventDefault();
            if (this.held) {
                this.turn();
            }
        });
        this.el.screen.addEventListener('wheel', e => {
            if (this.held) {
                e.preventDefault();
                this.turn();
            }
        }, { passive: false });
        this.refreshHud();
    },

    // ------------------------------------------------------------------ open and close

    canOpen() {
        return Game.state === 'playing' && !!Game.room && Game.present && !Players.local.down &&
            !Players.local.dead && !BossCam.active;
    },

    open(opts) {
        opts = opts || {};
        if (!opts.must && !this.canOpen()) {
            return;
        }
        this.opts = opts;
        this.held = null;
        this.hover = null;
        if (opts.hold) {
            this.pickUp(opts.hold, null, 0, 0);
        }
        Game.setState('inventory');
        if (document.pointerLockElement) {
            document.exitPointerLock();
        }
        Sfx.play('open');
        this.render();
    },

    // `toPause`: Esc in singleplayer, so the game does not try to take the pointer back without a
    // click (the browser refuses that).
    close(toPause) {
        if (Game.state !== 'inventory') {
            return;
        }
        const opts = this.opts || {};
        if (this.held) {
            const h = this.held;
            this.held = null;
            if (opts.must) {
                Items.convert(h.it);
            } else {
                this.putBack(h);
            }
        }
        this.opts = null;
        this.el.hand.hidden = true;
        Sfx.play('close');
        if (opts.then) {
            opts.then();
        } else if (toPause) {
            Game.setState('paused');
        } else {
            Game.setState('entering');
            Game.lock();
        }
    },

    // Leaving the run while the board's inventory is open: drop it without going on.
    cancel() {
        this.held = null;
        this.opts = null;
        this.el.hand.hidden = true;
    },

    // Every frame: the co-op countdown of the board's inventory.
    frame() {
        // Closed some other way (the run ended, the connection dropped): put the hand away.
        if (Game.state !== 'inventory' && (this.held || this.opts)) {
            const h = this.held;
            this.held = null;
            this.opts = null;
            this.el.hand.hidden = true;
            if (h) {
                this.putBack(h);
            }
        }
        const o = this.opts;
        if (!o || !o.deadline || Game.state !== 'inventory') {
            if (!this.el.timer.hidden) {
                this.el.timer.hidden = true;
            }
            return;
        }
        const left = (o.deadline - performance.now()) / 1000;
        if (left <= 0) {
            this.close();
            return;
        }
        this.el.timer.hidden = false;
        const what = this.held ? ' - what is in your hand turns into Spores' : '';
        this.el.timer.textContent = `The party has moved on: ${Math.ceil(left)}s${what}`;
    },

    // ------------------------------------------------------------------ the hand

    // `gx`, `gy`: the cell of the shape the pointer holds it by.
    pickUp(it, from, gx, gy) {
        this.held = { it, rot: it.rot, from, gx, gy, pressed: false };
        Sfx.play('click');
    },

    turn() {
        const h = this.held;
        const s = Items.shape(h.it.id, h.rot);
        [h.gx, h.gy] = [s.h - 1 - h.gy, h.gx];
        h.rot = (h.rot + 1) % 4;
        Sfx.play('hover');
        this.drawHeld();
    },

    // Back where it came from, else the first free spot, else loose.
    putBack(h) {
        const list = Items.owned;
        if (h.from && Items.fits(list, h.it.id, h.from.x, h.from.y, h.from.rot, h.it)) {
            Items.place(h.it, h.from.x, h.from.y, h.from.rot);
            return;
        }
        const spot = Items.findSpot(list, h.it.id, h.it);
        if (spot) {
            Items.place(h.it, spot.x, spot.y, spot.rot);
        } else if (h.it.x >= 0) {
            Items.place(h.it, -1, -1, h.it.rot);
        }
    },

    // The grid cell the held item's top left would land on, from the pointer.
    target() {
        const h = this.held;
        const r = this.el.grid.getBoundingClientRect();
        const g = Items.gridSize();
        const cw = r.width / g.w;
        const ch = r.height / g.h;
        return {
            x: Math.floor((this.pointer.x - r.left) / cw) - h.gx,
            y: Math.floor((this.pointer.y - r.top) / ch) - h.gy,
            inside: this.pointer.x >= r.left && this.pointer.x < r.right && this.pointer.y >= r.top && this.pointer.y < r.bottom
        };
    },

    over(el) {
        const r = el.getBoundingClientRect();
        return this.pointer.x >= r.left && this.pointer.x < r.right && this.pointer.y >= r.top && this.pointer.y < r.bottom;
    },

    drop() {
        const h = this.held;
        h.pressed = false;
        if (this.over(this.el.sell)) {
            this.held = null;
            Items.convert(h.it);
            Sfx.play('back');
            this.render();
            return;
        }
        const t = this.target();
        const hit = t.inside ? Items.covers(Items.owned, h.it.id, t.x, t.y, h.rot, h.it) : null;
        if (hit && hit.size <= 1) {
            const other = hit.size ? [...hit][0] : null;
            this.held = null;
            if (other) {
                // Swap: the one under it comes into the hand, held by the cell under the pointer.
                const r = this.el.grid.getBoundingClientRect();
                const cell = r.width / Items.gridSize().w;
                const px = Math.floor((this.pointer.x - r.left) / cell) - other.x;
                const py = Math.floor((this.pointer.y - r.top) / cell) - other.y;
                const s = Items.shape(other.id, other.rot);
                const from = { x: other.x, y: other.y, rot: other.rot };
                Items.place(other, -1, -1, other.rot);
                this.pickUp(other, from, Math.max(0, Math.min(s.w - 1, px)), Math.max(0, Math.min(s.h - 1, py)));
            }
            Items.place(h.it, t.x, t.y, h.rot);
            Sfx.play('click');
            this.render();
            return;
        }
        // Nowhere it can go: an item picked out of the grid goes back, one from the board stays in hand.
        if (h.from) {
            this.held = null;
            this.putBack(h);
            this.render();
        } else {
            Sfx.play('error');
            this.drawHeld();
        }
    },

    // ------------------------------------------------------------------ drawing

    // An item's picture turned `rot`, `cell` rem a grid square: coloured cells with the picture on top.
    picture(id, rot, cell) {
        const def = Items.get(id);
        const s = Items.shape(id, rot);
        const s0 = Items.shape(id, 0);
        const box = document.createElement('div');
        box.className = 'itemPic';
        box.style.width = (s.w * cell) + 'rem';
        box.style.height = (s.h * cell) + 'rem';
        box.style.setProperty('--rar', def ? CONFIG.items.rarities[def.rarity].color : '#888');
        for (const [x, y] of s.cells) {
            const c = document.createElement('i');
            c.style.left = (x * cell) + 'rem';
            c.style.top = (y * cell) + 'rem';
            c.style.width = cell + 'rem';
            c.style.height = cell + 'rem';
            box.appendChild(c);
        }
        const img = document.createElement('img');
        img.alt = '';
        img.draggable = false;
        img.src = 'media/items/' + id + '.png';
        img.style.width = (s0.w * cell) + 'rem';
        img.style.height = (s0.h * cell) + 'rem';
        img.style.transform = `translate(-50%, -50%) rotate(${rot * 90}deg)`;
        img.onerror = () => img.remove();
        box.appendChild(img);
        return box;
    },

    tagChips(el, tags) {
        el.textContent = '';
        for (const t of tags) {
            const S = CONFIG.items.sets[t];
            const chip = document.createElement('span');
            chip.className = 'tagChip';
            chip.textContent = S ? S.name : t;
            if (S) {
                chip.style.setProperty('--tag', S.color);
            }
            el.appendChild(chip);
        }
    },

    // One outline round each group of linked items (two or more that share a tag and touch), in
    // the tag's colour: solid for the group that gives the bonus, dashed for smaller ones, with a
    // knot on every edge where two of its items touch. Each tag that has a group gets its own lane
    // (drawn a little further in), so an item in two groups shows both. A group with the item in
    // hand is left out until it is dropped.
    drawLinks() {
        const el = this.el.links;
        el.textContent = '';
        const cell = CONFIG.inventory.cell / 16;
        const held = this.held && this.held.it;
        const knots = [];
        let lane = 0;
        for (const tag in CONFIG.items.sets) {
            const g = Items.groups[tag];
            if (!g) {
                continue;
            }
            const color = CONFIG.items.sets[tag].color;
            const inset = lane * 4;
            let drew = false;
            for (const group of g.all) {
                if (group.size < 2 || group.has(held)) {
                    continue;
                }
                const owner = new Map();
                for (const it of group) {
                    for (const [cx, cy] of Items.shape(it.id, it.rot).cells) {
                        owner.set((it.x + cx) + ',' + (it.y + cy), it);
                    }
                }
                const cells = new Set(owner.keys());
                const on = group === g.items && g.step >= 0;
                const has = (x, y) => cells.has(x + ',' + y);
                // A knot where two different items of the group meet (right and lower neighbours,
                // so each shared edge is counted once), slid along the edge by lane.
                const knot = (px, py) => {
                    const n = document.createElement('b');
                    n.className = on ? 'on' : '';
                    n.style.setProperty('--tag', color);
                    n.style.left = `calc(${px}rem + ${lane * 9}px)`;
                    n.style.top = `calc(${py}rem + ${lane * 9}px)`;
                    knots.push(n);
                };
                for (const k of cells) {
                    const [x, y] = k.split(',').map(Number);
                    // Sides that face another cell of the group run on into it (no border, no inset).
                    const t = has(x, y - 1);
                    const r = has(x + 1, y);
                    const b = has(x, y + 1);
                    const l = has(x - 1, y);
                    const d = document.createElement('i');
                    d.className = on ? 'on' : '';
                    d.style.setProperty('--tag', color);
                    d.style.left = `calc(${x * cell}rem + ${l ? 0 : inset}px)`;
                    d.style.top = `calc(${y * cell}rem + ${t ? 0 : inset}px)`;
                    d.style.width = `calc(${cell}rem - ${(l ? 0 : inset) + (r ? 0 : inset)}px)`;
                    d.style.height = `calc(${cell}rem - ${(t ? 0 : inset) + (b ? 0 : inset)}px)`;
                    d.style.borderWidth = [t, r, b, l].map(n => n ? '0' : '3px').join(' ');
                    el.appendChild(d);
                    const me = owner.get(k);
                    if (r && owner.get((x + 1) + ',' + y) !== me) {
                        knot((x + 1) * cell, (y + 0.5) * cell);
                    }
                    if (b && owner.get(x + ',' + (y + 1)) !== me) {
                        knot((x + 0.5) * cell, (y + 1) * cell);
                    }
                }
                drew = true;
            }
            if (drew) {
                lane++;
            }
        }
        // Knots last, over every outline.
        for (const n of knots) {
            el.appendChild(n);
        }
    },

    // The party's wallet in the header (Spores, js/spores.js).
    drawSpores() {
        const el = this.el.spores;
        if (!el) {
            return;
        }
        el.textContent = '';
        el.appendChild(Spores.icon());
        el.appendChild(document.createTextNode(` ${Spores.total} Spores`));
    },

    render() {
        const C = CONFIG.inventory;
        const cell = C.cell / 16;
        // The grid grows with the party's level (`Levels.grid`).
        const g = Items.gridSize();
        this.el.screen.style.setProperty('--gw', g.w);
        this.el.screen.style.setProperty('--gh', g.h);
        const box = this.el.items;
        box.textContent = '';
        const h = this.held;
        for (const it of Items.owned) {
            if (it.x < 0 || (h && h.it === it)) {
                continue;
            }
            const pic = this.picture(it.id, it.rot, cell);
            pic.style.left = (it.x * cell) + 'rem';
            pic.style.top = (it.y * cell) + 'rem';
            this.hookItem(pic, it);
            box.appendChild(pic);
        }
        this.drawLinks();
        // Loose items (the dev console's overflow).
        const loose = Items.owned.filter(it => it.x < 0 && !(h && h.it === it));
        this.el.loose.hidden = !loose.length;
        this.el.looseBox.textContent = '';
        for (const it of loose) {
            const pic = this.picture(it.id, it.rot, cell * 0.6);
            this.hookItem(pic, it);
            this.el.looseBox.appendChild(pic);
        }
        const must = this.opts && this.opts.must;
        this.el.close.textContent = must ? (h ? `Turn ${Items.get(h.it.id).name} into ${Items.worth(h.it.id)} Spores and go on` : 'Done') : 'Close';
        this.el.close.classList.toggle('danger', !!(must && h));
        this.el.close.classList.toggle('esc', !must);
        const warn = !!(must && h);
        this.el.hint.classList.toggle('warn', warn);
        this.el.hint.innerHTML = warn ? 'No room: place it, swap something out, or turn something into Spores.'
            : '<span>Drag to move</span><span><kbd>R</kbd> or right click to turn</span><span>Drop on an item to swap</span>' +
              '<span>Touching items that share a tag link up; your biggest group of each tag counts</span>';
        const placed = Items.placed();
        let used = 0;
        for (const it of placed) {
            used += Items.shape(it.id, it.rot).cells.length;
        }
        this.drawSpores();
        this.el.count.textContent = `${placed.length} item${placed.length === 1 ? '' : 's'}  ·  ${used} / ${g.w * g.h} cells`;
        this.el.sell.querySelector('span').textContent = h ? `${Items.worth(h.it.id)} Spores` : 'Drop an item here';
        this.drawInfo();
        this.drawHeld();
    },

    hookItem(pic, it) {
        pic.addEventListener('pointerenter', () => {
            this.hover = it;
            this.drawInfo();
        });
        pic.addEventListener('pointerleave', () => {
            if (this.hover === it) {
                this.hover = null;
                this.drawInfo();
            }
        });
        pic.addEventListener('pointerdown', e => {
            if (e.button !== 0 || this.held) {
                return;
            }
            e.preventDefault();
            const r = pic.getBoundingClientRect();
            const s = Items.shape(it.id, it.rot);
            const gx = Math.max(0, Math.min(s.w - 1, Math.floor((e.clientX - r.left) / (r.width / s.w))));
            const gy = Math.max(0, Math.min(s.h - 1, Math.floor((e.clientY - r.top) / (r.height / s.h))));
            this.pickUp(it, it.x >= 0 ? { x: it.x, y: it.y, rot: it.rot } : null, gx, gy);
            this.held.pressed = true;
            this.hover = null;
            this.render();
        });
    },

    // The item in hand follows the pointer; the cells it would land on are shown on the grid.
    drawHeld() {
        const h = this.held;
        const hand = this.el.hand;
        const pre = this.el.preview;
        pre.textContent = '';
        if (!h) {
            hand.hidden = true;
            return;
        }
        const C = CONFIG.inventory;
        const cell = C.cell / 16;
        const key = h.it.uid + '/' + h.rot;
        if (hand.dataset.key !== key) {
            hand.dataset.key = key;
            hand.textContent = '';
            hand.appendChild(this.picture(h.it.id, h.rot, cell));
        }
        const g = Items.gridSize();
        const px = this.el.grid.getBoundingClientRect().width / g.w;
        hand.hidden = false;
        hand.style.transform = `translate(${this.pointer.x - (h.gx + 0.5) * px}px, ${this.pointer.y - (h.gy + 0.5) * px}px)`;
        this.el.sell.classList.toggle('armed', this.over(this.el.sell));
        const t = this.target();
        if (!t.inside) {
            return;
        }
        const hit = Items.covers(Items.owned, h.it.id, t.x, t.y, h.rot, h.it);
        const kind = !hit || hit.size > 1 ? 'bad' : hit.size ? 'swap' : 'ok';
        for (const [x, y] of Items.shape(h.it.id, h.rot).cells) {
            const gx = t.x + x;
            const gy = t.y + y;
            if (gx < 0 || gy < 0 || gx >= g.w || gy >= g.h) {
                continue;
            }
            const c = document.createElement('i');
            c.className = kind;
            c.style.left = (gx * cell) + 'rem';
            c.style.top = (gy * cell) + 'rem';
            pre.appendChild(c);
        }
    },

    // Details of the hovered (or held) item, else the totals and set groups.
    drawInfo() {
        const el = this.el.info;
        el.textContent = '';
        const it = this.hover || (this.held && this.held.it);
        const add = (tag, cls, text) => {
            const n = document.createElement(tag);
            if (cls) {
                n.className = cls;
            }
            if (text !== undefined) {
                n.textContent = text;
            }
            el.appendChild(n);
            return n;
        };
        const lines = (rows, cls) => {
            const box = add('div', cls);
            for (const [label, value] of rows) {
                const row = document.createElement('div');
                row.innerHTML = '<span></span><b></b>';
                row.firstChild.textContent = label;
                row.lastChild.textContent = value;
                box.appendChild(row);
            }
            return box;
        };
        if (it) {
            const def = Items.get(it.id);
            const head = add('div', 'invInfoHead');
            head.style.setProperty('--rar', CONFIG.items.rarities[def.rarity].color);
            head.innerHTML = '<b></b><span></span>';
            head.firstChild.textContent = def.name;
            head.lastChild.textContent = def.rarity;
            lines(Items.describe(def.stats), 'invLines');
            this.tagChips(add('div', 'invTags'), def.tags);
            if (def.weapon) {
                const w = Weapons.get(def.weapon);
                add('p', 'invNote', 'Only counts while the ' + (w ? w.name : def.weapon) + ' is held.');
            }
            if (it.x < 0) {
                add('p', 'invNote', 'Loose: does not count until it is in the grid.');
            }
            add('p', 'invWorth', `Worth ${Items.worth(it.id)} Spores`);
            return;
        }
        add('h3', '', 'Totals');
        const w = Arsenal.current ? Arsenal.current.id : '';
        const pct = v => (v >= 1 ? '+' : '') + Math.round((v - 1) * 100) + '%';
        lines([
            ['Damage', pct(Items.mod('damage', w))],
            ['Fire rate', pct(Items.mod('rate', w))],
            ['Move speed', pct(Items.mod('speed', w))],
            ['Max HP', String(Vitals.max)]
        ], 'invTotals');
        add('h3', '', 'Sets');
        const sets = add('div', 'invSets');
        for (const tag in CONFIG.items.sets) {
            const S = CONFIG.items.sets[tag];
            const g = Items.groups[tag];
            const size = g ? g.size : 0;
            const step = g ? g.step : -1;
            const next = S.steps[step + 1];
            const row = document.createElement('div');
            row.className = step >= 0 ? 'on' : '';
            row.style.setProperty('--tag', S.color);
            const bonus = step >= 0 ? Items.describe({ [S.stat]: S.steps[step][1] })[0][1] + ' ' + Items.describe({ [S.stat]: 1 })[0][0].toLowerCase() : 'no bonus';
            row.innerHTML = '<i></i><span></span><b></b><em></em>';
            row.children[1].textContent = `${S.name} x${size}`;
            row.children[2].textContent = bonus;
            row.children[3].textContent = next ? `next at ${next[0]}` : 'full';
            sets.appendChild(row);
        }
    },

    // ------------------------------------------------------------------ HUD row

    // Small tiles above the HP bar: each item once (in the order taken), with a count for repeats.
    refreshHud() {
        const row = this.el.row;
        if (!row) {
            return;
        }
        const counts = new Map();
        for (const it of Items.placed()) {
            counts.set(it.id, (counts.get(it.id) || 0) + 1);
        }
        const key = [...counts].map(([id, n]) => id + n).join(',');
        if (key === this.hudKey) {
            return;
        }
        this.hudKey = key;
        this.tiles(row, counts, CONFIG.inventory.hudMax);
    },

    // Fills `el` with item tiles from an id -> count map.
    tiles(el, counts, max) {
        el.textContent = '';
        let n = 0;
        for (const [id, count] of counts) {
            if (n++ >= max) {
                const more = document.createElement('span');
                more.className = 'itemMore';
                more.textContent = '+' + (counts.size - max);
                el.appendChild(more);
                break;
            }
            const def = Items.get(id);
            const tile = document.createElement('span');
            tile.className = 'itemTile';
            tile.title = def.name;
            tile.style.setProperty('--rar', CONFIG.items.rarities[def.rarity].color);
            const img = document.createElement('img');
            img.alt = '';
            img.src = 'media/items/' + id + '.png';
            img.onerror = () => img.remove();
            tile.appendChild(img);
            if (count > 1) {
                const c = document.createElement('b');
                c.textContent = count;
                tile.appendChild(c);
            }
            el.appendChild(tile);
        }
    },

    // Id -> count of the placed items in any list (the party board).
    countsOf(list) {
        const counts = new Map();
        for (const it of Items.placed(list)) {
            counts.set(it.id, (counts.get(it.id) || 0) + 1);
        }
        return counts;
    }
};
