// Sealed rooms, the pick-1-of-3 event board and the inventory screen (dragging with the real mouse).
export default async function (t) {
    t.section('Offers');
    t.report(await t.page(() => {
        Rng.start(12345);
        RunMap.generate(CONFIG.stages);
        const L = RunMap.layers.length - 1;
        const rare = layer => {
            let n = 0;
            let all = 0;
            for (let s = 0; s < 300; s++) {
                for (const id of Board.offers(layer + ':' + s, 0)) {
                    all++;
                    if (Items.get(id).rarity !== 'common') {
                        n++;
                    }
                }
            }
            return n / all;
        };
        const first = rare(1);
        const last = rare(L);
        return [
            ['a room offers the same three cards every time', Board.offers('1:0', 0).join() === Board.offers('1:0', 0).join() && Board.offers('1:0', 0).length === 3],
            ['the three cards are different items', [...Array(200).keys()].every(s => new Set(Board.offers('2:' + s, 0)).size === 3)],
            ['deeper rooms offer rarer items', last > first, Math.round(first * 100) + '% -> ' + Math.round(last * 100) + '% not common']
        ];
    }));

    t.section('Sealed room');
    await t.enterRoom(777, 'combat');
    await t.page(() => {
        window.godHp = setInterval(() => {
            Vitals.hp = Vitals.max;
        }, 50);
    });
    const s0 = await t.page(() => ({ sealed: !!Game.def.sealed, locked: Game.room.door.locked, left: Board.left, enemies: Enemies.list.length, clock: Threat.running }));
    t.ok('a combat room is sealed with enemies in it', s0.sealed && s0.locked && s0.left > 0 && s0.left <= s0.enemies, s0);
    t.ok('the run clock runs in a fight', s0.clock);
    await t.page(() => {
        Game.state = 'playing';
        Game.room.door.open();
    });
    t.ok('the sealed door will not open', await t.page(() => !Game.room.door.isOpen));
    await t.page(() => DevArena.clear());
    await t.play(3);
    const s1 = await t.page(() => ({ cleared: Board.cleared.has(Game.roomKey), locked: Game.room.door.locked, left: Board.left, note: !document.getElementById('clearNote').hidden, owed: Board.owed() }));
    t.ok('killing every enemy clears the room and unlocks the door', s1.cleared && !s1.locked && s1.left === 0, s1);
    t.ok('the ROOM CLEARED note shows', s1.note);
    t.ok('a board is owed for the cleared room', !!s1.owed);
    await t.shot('cleared');

    t.section('Event board');
    await t.page(() => {
        const d = Game.room.door;
        Game.state = 'playing';
        d.open();
        Player.pos.set(d.x, Player.pos.y, d.z - 2);
    });
    for (let i = 0; i < 10 && !await t.page(() => Board.active); i++) {
        await t.play(0.3);
    }
    const b = await t.page(() => ({ state: Game.state, active: Board.active, cards: Board.cards, dom: document.querySelectorAll('.bCard').length, want: Board.offers(Game.roomKey, Coop.colorOf ? 0 : 0) }));
    t.ok('walking through the door opens the board', b.active && b.state === 'board', b.state);
    t.equal('the board shows three cards', b.dom, 3);
    t.equal('the cards are the room offers', b.cards, b.want);
    await t.shot('board');
    const key = await t.page(() => Game.roomKey);
    await t.page(() => document.querySelector('.bTake').click());
    await t.sleep(400);
    const a = await t.page(key => ({ active: Board.active, owned: Items.owned.map(i => i.id), claimed: Board.claimed.has(key), state: Game.state, tiles: document.querySelectorAll('#itemRow .itemTile').length }), key);
    t.ok('taking a card gives the item and closes the board', !a.active && a.owned.length === 1 && a.owned[0] === b.cards[0], a);
    t.ok('the room is claimed (one board per room)', a.claimed);
    t.ok('the HUD item row shows it', a.tiles >= 1);
    t.equal('then the map opens to pick the next room', a.state, 'map');

    // The rest needs a room again.
    await t.enterRoom(778, 'combat');
    await t.page(() => {
        DevArena.clear();
        window.godHp = setInterval(() => {
            Vitals.hp = Vitals.max;
        }, 50);
    });
    await t.play(2);

    t.section('Turning a card down');
    t.report(await t.page(() => {
        Items.clear();
        Spores.reset();
        Board.claimed.delete(Game.roomKey);
        Game.state = 'playing';
        Board.open(() => {});
        const card = Board.cards[1];
        Board.turnDown(1);
        const r = [['turning a card down pays its worth, gives no item', Spores.total === Items.worth(card) && Items.owned.length === 0, Spores.total]];
        r.push(['and closes the board', !Board.active]);
        return r;
    }));

    t.section('Inventory screen');
    await t.page(() => {
        Items.clear();
        for (const id of ['kingsSporecap', 'sporeFang', 'runnerGills', 'puffballLung', 'brassRivet', 'brassTrigger', 'heartcap', 'shellShard']) {
            Items.give(id);
        }
        Game.state = 'playing';
        Inventory.open();
    });
    await t.sleep(500);
    t.ok('I opens the inventory with every item drawn', await t.page(() => Game.state === 'inventory' && document.querySelectorAll('#invItems .itemPic').length === Items.owned.length));
    await t.shot('inventory');
    const cell = (x, y) => t.page((x, y) => {
        const r = document.getElementById('invGrid').getBoundingClientRect();
        const c = r.width / Items.gridSize().w;
        return [r.left + (x + 0.5) * c, r.top + (y + 0.5) * c];
    }, x, y);
    const where = id => t.page(id => (i => [i.x, i.y, i.rot])(Items.owned.find(i => i.id === id)), id);
    const drag = async (from, to) => {
        await t.mouse('mouseMoved', from[0], from[1]);
        await t.mouse('mousePressed', from[0], from[1]);
        for (let k = 1; k <= 5; k++) {
            await t.mouse('mouseMoved', from[0] + (to[0] - from[0]) * k / 5, from[1] + (to[1] - from[1]) * k / 5, { buttons: 1 });
        }
        await t.mouse('mouseReleased', to[0], to[1]);
        await t.sleep(200);
    };
    const free = await t.page(() => {
        const o = Items.occupied(Items.owned);
        const g = Items.gridSize();
        for (let y = g.h - 1; y >= 0; y--) {
            for (let x = g.w - 1; x >= 0; x--) {
                if (!o.has(x + ',' + y)) {
                    return [x, y];
                }
            }
        }
        return null;
    });
    const fang = await where('sporeFang');
    await drag(await cell(fang[0], fang[1]), await cell(free[0], free[1]));
    t.equal('dragging moves an item to a free cell', (await where('sporeFang')).slice(0, 2), free);

    const g0 = await where('runnerGills');
    const r0 = await where('brassRivet');
    await drag(await cell(g0[0], g0[1]), await cell(r0[0], r0[1]));
    const sw = await t.page(() => ({ held: Inventory.held && Inventory.held.it.id, hand: !document.getElementById('invHand').hidden }));
    t.ok('dropping on one item swaps: the other one is now in hand', sw.held === 'brassRivet' && sw.hand, sw);
    t.equal('... and the dragged one took its place', (await where('runnerGills')).slice(0, 2), r0.slice(0, 2));
    await t.key('KeyR', 'r');
    const spot = await cell(g0[0], g0[1]);
    await t.mouse('mouseMoved', spot[0], spot[1]);
    await t.mouse('mousePressed', spot[0], spot[1]);
    await t.mouse('mouseReleased', spot[0], spot[1]);
    await t.sleep(200);
    const rv = await t.page(() => ({ held: !!Inventory.held, rivet: (i => [i.x, i.y, i.rot])(Items.owned.find(i => i.id === 'brassRivet')), loose: Items.owned.filter(i => i.x < 0).length }));
    t.ok('R turns the held item and a click puts it down', !rv.held && rv.rivet[0] === g0[0] && rv.rivet[1] === g0[1] && rv.rivet[2] === 1 && rv.loose === 0, rv);

    await t.page(() => Spores.reset());
    const crown = await where('kingsSporecap');
    const sell = await t.page(() => (r => [r.left + r.width / 2, r.top + r.height / 2])(document.getElementById('invSell').getBoundingClientRect()));
    await drag(await cell(crown[0], crown[1]), sell);
    t.ok('dropping on "Turn into Spores" converts it', await t.page(() => !Items.owned.some(i => i.id === 'kingsSporecap') && Spores.total === Items.worth('kingsSporecap')));
    await t.key('KeyI', 'i');
    await t.sleep(300);
    t.ok('I closes the inventory again', await t.page(() => Game.state !== 'inventory'));

    t.section('Full grid');
    await t.page(() => {
        Items.clear();
        Spores.reset();
        let n = 0;
        while (Items.findSpot(Items.owned, 'sporeFang') && n++ < 80) {
            Items.give('sporeFang');
        }
        Game.state = 'playing';
        Board.claimed.delete(Game.roomKey);
        Board.cleared.add(Game.roomKey);
        Game.leaveRoom();
    });
    await t.sleep(300);
    t.ok('the board still opens with a full grid', await t.page(() => Board.active));
    await t.page(() => {
        window.tookCard = Board.cards[0];
        Board.take(0);
    });
    await t.sleep(300);
    const m = await t.page(() => ({ state: Game.state, held: Inventory.held && Inventory.held.it.id, must: Inventory.opts && Inventory.opts.must }));
    t.ok('taking a card with no room opens the inventory with it in hand', m.state === 'inventory' && m.held === await t.page(() => window.tookCard) && m.must, m);
    await t.shot('must');
    await t.page(() => document.getElementById('invClose').click());
    await t.sleep(300);
    t.ok('closing without a spot turns it into Spores', await t.page(() => Game.state !== 'inventory' && Spores.total === Items.worth(window.tookCard) && Items.owned.every(i => i.x >= 0)));
    await t.page(() => clearInterval(window.godHp));
}
