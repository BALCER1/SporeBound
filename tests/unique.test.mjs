// The Unique room: its items, the map layer, taking one per run, and the co-op host checks.
export default async function (t) {
    t.section('Items and map');
    t.report(await t.page(() => {
        const r = [];
        const uniques = Items.order.filter(id => Items.get(id).rarity === 'unique');
        r.push(['there are unique items', uniques.length >= 3, uniques]);
        r.push(['the room offers every unique, one per plinth', UniqueRoom.offer().join() === uniques.join() && uniques.length === CONFIG.unique.plinths.length]);
        const rnd = Rng.make(42);
        let seen = 0;
        for (let i = 0; i < 400; i++) {
            for (const id of Items.roll(rnd, 3, i / 400)) {
                if (Items.get(id).rarity === 'unique') {
                    seen++;
                }
            }
        }
        r.push(['the board and the shop never roll a unique', seen === 0, seen]);
        r.push(['a unique is worth its rarity value', Items.value(uniques[0]) === CONFIG.items.rarities.unique.value]);
        r.push(['the map has an icon and colour for it', !!MapView.ICONS.unique && !!MapView.nodeColors.unique]);
        r.push(['the map legend lists it', document.getElementById('legend').textContent.includes('Unique')]);
        return r;
    }));

    t.section('Taking one');
    await t.devRoom('unique');
    t.ok('the dev start builds the Unique room with every unique', await t.page(() =>
        Game.room.unique && Game.room.unique.stands.map(s => s.id).join() === UniqueRoom.offer().join()));
    const go = async slot => {
        await t.page(slot => {
            const s = Game.room.unique.stands[slot];
            T.standAt(s.x, s.z);
        }, slot);
        await t.play(1);
    };
    const prompt = () => t.page(() => Game.room.use ? Game.room.use.text : '');
    await go(1);
    const name1 = await t.page(() => Items.get(Game.room.unique.stands[1].id).name);
    const p = await prompt();
    t.ok('a plinth prompts to take its item', /take/i.test(p) && p.includes(name1), p);
    await t.page(() => {
        Items.clear();
        Game.room.use.act();
    });
    await t.play(1);
    const id1 = await t.page(() => Game.room.unique.stands[1].id);
    t.ok('taking gives the item', await t.page(id => Items.owned.map(i => i.id).join() === id && UniqueRoom.mine(Game.roomKey) === id, id1));
    t.ok('it is placed on the grid', await t.page(() => Items.owned[0].x >= 0));
    await go(0);
    t.ok('the other plinths say you already chose', /already/i.test(await prompt()), await prompt());
    await t.page(() => Game.room.use && Game.room.use.act());
    await t.play(0.5);
    t.equal('a second unique cannot be taken', await t.page(() => Items.owned.length), 1);
    t.equal('one unique per player per run, in any room', await t.page(() => Spores.kinds.unique.cost(Players.local, { r: 'x:9', s: 0 })), -1);
    t.equal('taking costs no Spores', await t.page(() => Spores.total), 0);
    await t.shot('room');

    await t.page(() => {
        UniqueRoom.reset();
        Items.clear();
        const g = Items.gridSize();
        for (let i = 0; i < g.w * g.h; i++) {
            Items.give('brassRivet');
        }
    });
    await go(2);
    await t.page(() => Game.room.use.act());
    await t.sleep(600);
    const full = await t.page(() => ({ state: Game.state, held: Inventory.held && Inventory.held.it.id, must: !!(Inventory.opts && Inventory.opts.must), want: Game.room.unique.stands[2].id }));
    t.ok('with a full grid the inventory opens with it in hand', full.state === 'inventory' && full.held === full.want && full.must, full);
    await t.page(() => {
        Inventory.opts.must = false;
        Inventory.close();
        Items.clear();
    });
    await t.page(() => Game.startRun(5, 'normal'));
    t.ok('a new run forgets the pick', await t.page(() => UniqueRoom.chosen() === false));

    t.section('Co-op host checks');
    await t.devRoom('unique');
    t.report(await t.page(() => {
        const r = [];
        T.stubNet();
        UniqueRoom.reset();
        const key = Game.roomKey;
        Net.role = 'host';
        Net.id = 'H';
        Coop.running = true;
        const G = Object.assign(Players.make('G'), { id: 'G', local: false, room: key });
        Players.list.push(G);
        const st = Game.room.unique.stands;
        const cost = s => Spores.kinds.unique.cost(G, { r: key, s });
        G.pos.set(0, 0, 999);
        r.push(['a guest too far away is refused', cost(0) === -1]);
        G.pos.set(st[0].x, 0, st[0].z);
        G.room = 'other';
        r.push(['a guest in another room is refused', cost(0) === -1]);
        G.room = key;
        r.push(['a plinth that does not exist is refused', cost(5) === -1 && cost(-1) === -1]);
        r.push(['a guest at a plinth can take it for free', cost(0) === 0]);
        const rep = Spores.kinds.unique.apply(G, { r: key, s: 0 });
        r.push(['the host allows the item in the guest layout', rep && rep.id === st[0].id && (Board.allow.G || {})[st[0].id] === 1, rep]);
        r.push(['the same guest cannot take a second', cost(1) === -1]);
        G.down = true;
        UniqueRoom.reset();
        r.push(['a downed guest is refused', cost(1) === -1]);
        G.down = false;

        Net.role = 'guest';
        T.sent.length = 0;
        UniqueRoom.reset();
        Player.pos.x = st[2].x;
        Player.pos.z = st[2].z;
        UniqueRoom.take(2);
        const sent = T.msgs('send', 'buy')[0];
        r.push(['a guest asks the host first', sent && sent.w === 'unique' && sent.s === 2 && Items.owned.length === 0, sent]);
        Spores.reply({ t: 'buy', q: sent ? sent.q : 0, ok: true, id: st[2].id });
        r.push(['the guest takes it when the host says yes', UniqueRoom.mine(key) === st[2].id && Items.count(st[2].id) === 1]);
        Items.clear();
        T.solo();
        return r;
    }));
}
