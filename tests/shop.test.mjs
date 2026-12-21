// The shop: stock, buying, healing, a full grid, shopkeepers and the co-op host checks.
export default async function (t) {
    t.section('Stock');
    t.report(await t.page(() => {
        Rng.start(9090);
        RunMap.generate(CONFIG.stages);
        const a = Shop.stock('3:1');
        const c = Shop.stock('3:2');
        return [
            ['one item per stall', a.length === CONFIG.shop.stalls.length, a],
            ['the same room always has the same stock', a.join() === Shop.stock('3:1').join()],
            ['another room has other stock', a.join() !== c.join()],
            ['no item twice in one shop, all real items', new Set(a).size === a.length && a.every(id => !!Items.get(id))],
            ['the shop never sells unique items', [1, 2, 3, 4, 5, 6, 7, 8].every(i => Shop.stock('2:' + i).every(id => Items.get(id).rarity !== 'unique'))]
        ];
    }));

    t.section('Buying and healing');
    await t.enterRoom(31337, 'shop');
    const at = async (x, z) => {
        await t.page((x, z) => T.standAt(x, z), x, z);
        await t.play(0.6);
    };
    const prompt = () => t.page(() => Life.roomUse() ? Life.roomUse().text : '');
    t.ok('the room has a stall per item', await t.page(() => !!(Game.room.shop && Game.room.shop.stands.length === CONFIG.shop.stalls.length)));
    await t.page(() => {
        Spores.reset();
        Spores.add(500, 'dev');
    });
    const s0 = await t.page(() => Object.assign({ id: Shop.stock(Game.roomKey)[0], v: Items.value(Shop.stock(Game.roomKey)[0]) }, Shop.spot(0)));
    await at(s0.x, s0.z + 1);
    const p0 = await prompt();
    t.ok('the prompt names the item and price', p0.includes(await t.page(id => Items.get(id).name, s0.id)) && p0.includes(String(s0.v)), p0);
    await t.page(() => Shop.buy(0));
    await t.sleep(200);
    t.equal('buying gives the item', await t.page(id => Items.count(id), s0.id), 1);
    t.equal('buying takes the price', await t.page(() => Spores.total), 500 - s0.v);
    t.ok('the stall shows sold', await t.page(() => Shop.isSold(Game.roomKey, 0) && !Game.room.shop.stands[0].pic.visible));
    await at(s0.x, s0.z + 1);
    t.ok('the prompt says sold', (await prompt()).toLowerCase().includes('sold'));
    const t0 = await t.page(() => Spores.total);
    await t.page(() => Shop.buy(0));
    t.ok('a sold stall cannot be bought again', await t.page(() => Spores.total) === t0 && await t.page(id => Items.count(id), s0.id) === 1);

    const s1 = await t.page(() => Object.assign({ id: Shop.stock(Game.roomKey)[1] }, Shop.spot(1)));
    await t.page(() => {
        Spores.reset();
        Spores.add(5, 'dev');
    });
    await at(s1.x, s1.z + 1);
    await t.page(() => Shop.buy(1));
    t.ok('too few Spores buys nothing', await t.page(id => Spores.total === 5 && Items.count(id) === 0 && !Shop.isSold(Game.roomKey, 1), s1.id));
    await t.page(() => Spores.add(500, 'dev'));
    await at(s1.x + 6, s1.z + 4);
    await t.page(() => Shop.buy(1));
    t.equal('too far away buys nothing', await t.page(id => Items.count(id), s1.id), 0);

    const hs = await t.page(() => Shop.healSpot());
    await t.page(() => {
        Vitals.hp = Math.round(Vitals.max / 2);
        window.h0 = Vitals.hp;
    });
    await at(hs.x + 1, hs.z);
    const ph = await prompt();
    t.ok('the heal prompt shows the price', ph.toLowerCase().includes('heal') && ph.includes(String(await t.page(() => CONFIG.shop.heal.price))), ph);
    let tb = await t.page(() => Spores.total);
    await t.page(() => Shop.heal());
    t.ok('healing heals CONFIG.shop.heal.amount', await t.page(() => Vitals.hp === window.h0 + Math.round(Vitals.max * CONFIG.shop.heal.amount)));
    t.equal('healing costs its price', await t.page(() => Spores.total), tb - await t.page(() => CONFIG.shop.heal.price));
    await t.page(() => {
        Vitals.hp = Vitals.max;
    });
    tb = await t.page(() => Spores.total);
    await t.page(() => Shop.heal());
    t.equal('healing at full health is refused', await t.page(() => Spores.total), tb);

    await t.page(() => {
        let k = 0;
        while (Items.findSpot(Items.owned, 'shellShard') && k < 80) {
            Items.give('shellShard');
            k++;
        }
    });
    const s2 = await t.page(() => Object.assign({ id: Shop.stock(Game.roomKey)[2] }, Shop.spot(2)));
    await t.page(() => Spores.add(500, 'dev'));
    await at(s2.x, s2.z + 1);
    await t.page(() => {
        Game.state = 'playing';
        Shop.buy(2);
    });
    await t.sleep(300);
    t.equal('with a full grid the inventory opens with the item in hand',
        await t.page(() => Game.state === 'inventory' && Inventory.opts && Inventory.opts.must && Inventory.held && Inventory.held.it.id), s2.id);
    await t.page(() => {
        Inventory.close();
        Items.clear();
    });

    t.section('Shopkeepers');
    const stare = () => t.page(() => {
        const ks = (Game.room.shop && Game.room.shop.keepers) || [];
        const v = new THREE.Vector3();
        const h = new THREE.Vector3();
        const d = new THREE.Vector3();
        return ks.map(k => {
            k.head.getWorldDirection(v);
            k.head.getWorldPosition(h);
            d.copy(window.lookAt && window.lookAt(k) || camera.position).sub(h);
            d.y = 0;
            v.y = 0;
            return Math.round(v.normalize().dot(d.normalize()) * 1000) / 1000;
        });
    });
    const settle = async (x, z) => {
        for (let i = 0; i < 6; i++) {
            await t.page((x, z) => T.standAt(x, z), x, z);
            await t.sleep(400);
        }
    };
    await settle(-3, 9.5);
    let dots = await stare();
    t.equal('one shopkeeper per stall, healing stall too', dots.length, await t.page(() => CONFIG.shop.stalls.length + 1));
    t.ok('shopkeepers face the player', dots.every(d => d > 0.97), dots);
    await settle(6, 8);
    dots = await stare();
    t.ok('shopkeepers follow the player', dots.every(d => d > 0.97), dots);
    await t.page(() => {
        const k = Game.room.shop.keepers[0];
        const R = Object.assign(Players.make('R'), { id: 'R', local: false, inRoom: true });
        R.pos.set(k.x - 0.2, 0, k.z + 1.4);
        R.eye.set(R.pos.x, 1.6, R.pos.z);
        Players.list.push(R);
        window.lookAt = kk => kk === Game.room.shop.keepers[0] ? R.eye : camera.position;
    });
    await settle(6, 8);
    dots = await stare();
    t.ok('a shopkeeper turns to a closer teammate', dots[0] > 0.97, dots);
    await t.page(() => {
        T.solo();
        window.lookAt = null;
    });
    await t.shot('shop');

    t.section('Co-op host checks');
    t.report(await t.page(() => {
        const r = [];
        const G = T.host(31337);
        const key = T.key(T.node('shop'));
        const okey = T.key(T.node('combat'));
        const reply = q => T.msgs('to', 'buy').find(m => m.q === q);
        const s0 = Shop.spot(0);
        const id0 = Shop.stock(key)[0];
        const v0 = Items.value(id0);
        G.room = key;
        G.pos.set(s0.x, 0, s0.z + 1);
        G.hpF = 1;
        Spores.reset();
        Spores.add(1000, 'dev');
        Net.handlers.buy({ t: 'buy', q: 1, w: 'shop', r: key, s: 0 }, 'G');
        const sold = T.msgs('all', 'shop')[0];
        r.push(['a guest at the stall can buy', reply(1) && reply(1).ok === true && reply(1).id === id0, reply(1)]);
        r.push(['the price comes out of the shared wallet', Spores.total === 1000 - v0]);
        r.push(['everyone hears the stall is sold', sold && sold.r === key && sold.s.includes(0), sold]);
        r.push(['the bought item is allowed in the guest layout', (Board.allow.G || {})[id0] === 1]);
        Net.handlers.buy({ t: 'buy', q: 2, w: 'shop', r: key, s: 0 }, 'G');
        r.push(['a sold stall is refused', reply(2) && reply(2).ok === false && Spores.total === 1000 - v0]);
        const s1 = Shop.spot(1);
        G.pos.set(s1.x, 0, s1.z + 1);
        G.room = okey;
        Net.handlers.buy({ t: 'buy', q: 3, w: 'shop', r: key, s: 1 }, 'G');
        r.push(['a guest in another room is refused', reply(3) && reply(3).ok === false]);
        G.room = key;
        G.pos.set(s1.x + 8, 0, s1.z + 6);
        Net.handlers.buy({ t: 'buy', q: 4, w: 'shop', r: key, s: 1 }, 'G');
        r.push(['a guest far from the stall is refused', reply(4) && reply(4).ok === false]);
        G.pos.set(s1.x, 0, s1.z + 1);
        G.down = true;
        Net.handlers.buy({ t: 'buy', q: 5, w: 'shop', r: key, s: 1 }, 'G');
        r.push(['a downed guest is refused', reply(5) && reply(5).ok === false]);
        G.down = false;
        Net.handlers.buy({ t: 'buy', q: 6, w: 'shop', r: okey, s: 1 }, 'G');
        r.push(['buying in a room that is not a shop is refused', reply(6) && reply(6).ok === false]);
        Net.handlers.buy({ t: 'buy', q: 61, w: 'shop', r: key, s: 99 }, 'G');
        r.push(['a stall that does not exist is refused', reply(61) && reply(61).ok === false]);

        const hs = Shop.healSpot();
        G.pos.set(hs.x + 1, 0, hs.z);
        G.hpF = 1;
        let n = Spores.total;
        Net.handlers.buy({ t: 'buy', q: 7, w: 'heal', r: key }, 'G');
        r.push(['healing a guest at full health is refused', reply(7) && reply(7).ok === false && Spores.total === n]);
        G.hpF = 0.5;
        Net.handlers.buy({ t: 'buy', q: 8, w: 'heal', r: key }, 'G');
        r.push(['healing a hurt guest works', reply(8) && reply(8).ok === true && Spores.total === n - CONFIG.shop.heal.price]);

        Net.role = 'guest';
        Net.id = 'G2';
        Shop.sold = {};
        Net.handlers.shop({ t: 'shop', r: key, s: [2] }, null);
        r.push(['a guest marks stalls sold from the host', Shop.isSold(key, 2) && !Shop.isSold(key, 0)]);
        Game.roomKey = key;
        Spores.total = 999;
        Items.clear();
        const id1 = Shop.stock(key)[1];
        T.sent.length = 0;
        Shop.buy(1);
        const q = T.msgs('send', 'buy')[0];
        r.push(['a guest asks the host before buying', q && q.w === 'shop' && q.s === 1 && Items.count(id1) === 0 && Shop.busy === true, q]);
        Shop.buy(1);
        r.push(['no second request while waiting', T.msgs('send', 'buy').length === 1]);
        Net.handlers.buy({ t: 'buy', q: q.q, ok: true, id: id1 }, null);
        r.push(['the guest gets the item when the host says yes', Items.count(id1) === 1 && Shop.isSold(key, 1) && !Shop.busy]);
        T.sent.length = 0;
        Shop.buy(3);
        const q2 = T.msgs('send', 'buy')[0];
        Net.handlers.buy({ t: 'buy', q: q2.q, ok: false }, null);
        r.push(['a refused purchase gives nothing and frees the shop', Items.count(Shop.stock(key)[3]) === 0 && !Shop.busy]);
        Items.clear();
        T.solo();
        return r;
    }));
}
