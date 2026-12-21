// The run map: fixed layers, every room reachable, and the same seed always gives the same map.
export default async function (t) {
    t.section('Map rules over 30 seeds');
    t.report(await t.page(() => {
        const r = [];
        const S = CONFIG.stages;
        const fails = { start: [], boss: [], rest: [], treasure: [], unique: [], reach: [], links: [], size: [] };
        for (let s = 1; s <= 30; s++) {
            Rng.start(s * 7919);
            Rng.use('map');
            RunMap.generate(S);
            const L = RunMap.layers;
            const only = (layer, type) => L[layer].every(n => n.type === type);
            if (L.length !== S) {
                fails.size.push(s);
            }
            if (L[0].length !== 1 || !only(0, 'start')) {
                fails.start.push(s);
            }
            if (L[S - 1].length !== 1 || !only(S - 1, 'boss')) {
                fails.boss.push(s);
            }
            if (!only(S - 2, 'rest')) {
                fails.rest.push(s);
            }
            if (!only(Math.floor(S / 2), 'treasure')) {
                fails.treasure.push(s);
            }
            if (!only(CONFIG.unique.layer, 'unique') || L.some((ns, i) => i !== CONFIG.unique.layer && ns.some(n => n.type === 'unique'))) {
                fails.unique.push(s);
            }
            // Every room can be reached from the start, and every room but the boss leads on.
            const seen = new Set([L[0][0]]);
            const todo = [L[0][0]];
            while (todo.length) {
                for (const m of todo.pop().next) {
                    if (!seen.has(m)) {
                        seen.add(m);
                        todo.push(m);
                    }
                }
            }
            if (seen.size !== L.flat().length) {
                fails.reach.push(s);
            }
            if (L.some((ns, i) => ns.some(n => (i < S - 1 ? !n.next.length || n.next.some(m => m.layer !== i + 1) : n.next.length)))) {
                fails.links.push(s);
            }
        }
        r.push(['the map has one layer per stage', !fails.size.length, fails.size]);
        r.push(['the first layer is one start room', !fails.start.length, fails.start]);
        r.push(['the last layer is one boss room', !fails.boss.length, fails.boss]);
        r.push(['the layer before the boss is all rest rooms', !fails.rest.length, fails.rest]);
        r.push(['the middle layer is all treasure rooms', !fails.treasure.length, fails.treasure]);
        r.push(['the Unique layer is all Unique rooms, and only that layer', !fails.unique.length, fails.unique]);
        r.push(['every room can be reached from the start', !fails.reach.length, fails.reach]);
        r.push(['every room leads only to the next layer', !fails.links.length, fails.links]);
        return r;
    }));

    t.section('Seeds');
    t.report(await t.page(() => {
        const r = [];
        const snap = seed => {
            Game.startRun(seed, 'normal');
            return RunMap.layers.map(ns => ns.map(n => n.type + '>' + n.next.map(m => m.index).join('.')).join(' ')).join(' | ');
        };
        const a = snap(424242);
        r.push(['the same seed gives the same map', snap(424242) === a]);
        r.push(['another seed gives another map', snap(424243) !== a]);
        // Board offers and shop stock come from their own streams: visiting rooms in any order gives the same.
        Game.startRun(99, 'normal');
        const offer = Board.offers('2:0', 0).join();
        const stock = JSON.stringify(Shop.stock('3:0'));
        Rng.w();
        Rng.use('room/1:0');
        Rng.w();
        r.push(['board offers do not depend on other draws', Board.offers('2:0', 0).join() === offer]);
        r.push(['shop stock does not depend on other draws', JSON.stringify(Shop.stock('3:0')) === stock]);
        r.push(['party colours get different offers', Board.offers('2:0', 1).join() !== offer]);
        r.push(['Rng.parse reads numbers and hashes words', Rng.parse('123') === 123 && Rng.parse('abc') === Rng.hash('abc') && Rng.parse('  ') === null]);
        const s1 = Rng.make(5);
        const s2 = Rng.make(5);
        const xs = Array.from({ length: 200 }, () => s1());
        r.push(['a seeded stream repeats', xs.every(x => x === s2())]);
        r.push(['a seeded stream stays in 0..1', xs.every(x => x >= 0 && x < 1)]);
        return r;
    }));

    // A change here means a seed now builds a different run: fine on purpose (then UPDATE=1), but a
    // co-op guest on an older build would get different rooms, so bump CONFIG.netVersion too.
    t.section('Seeded runs stay the same');
    const runs = await t.page(() => [1, 2, 3, 777, 4242, 31337, 99999, 123456789].map(seed => {
        Game.startRun(seed, 'normal');
        const nodes = RunMap.layers.flat();
        return {
            seed,
            map: RunMap.layers.map(ns => ns.map(n => n.type + '>' + n.next.map(m => m.index).join('.')).join(' ')),
            offers: nodes.filter(n => n.type === 'combat' || n.type === 'elite').slice(0, 3).map(n => T.key(n) + ' ' + Board.offers(T.key(n), 0).join(',')),
            shop: nodes.filter(n => n.type === 'shop').slice(0, 2).map(n => T.key(n) + ' ' + Shop.stock(T.key(n)).join(','))
        };
    }));
    t.snapshot('maps for 8 seeds', 'maps', runs.map(r => ({ seed: r.seed, map: r.map })));
    t.snapshot('board offers for 8 seeds', 'offers', runs.map(r => ({ seed: r.seed, offers: r.offers })));
    t.snapshot('shop stock for 8 seeds', 'shop-stock', runs.map(r => ({ seed: r.seed, shop: r.shop })));

    t.section('Map screen');
    await t.page(() => {
        Game.startRun(31337, 'normal');
        Game.setState('map');
    });
    await t.sleep(400);
    t.report(await t.page(() => [
        ['the map screen opens', Game.state === 'map' && !document.getElementById('mapScreen')?.hidden],
        ['every room type on the map has a colour', RunMap.layers.flat().every(n => MapView.nodeColors[n.type])],
        ['every room type on the map has an icon', RunMap.layers.flat().every(n => n.type === 'start' || MapView.ICONS[n.type])]
    ]));
    await t.shot('map');
}
