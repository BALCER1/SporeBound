// Spores: kill drops, the room clear heal, conversions, bleed-out, board rerolls and the co-op host checks.
export default async function (t) {
    t.section('Kills and the clear heal');
    await t.enterRoom(777, 'combat');
    const want = await t.page(() => Enemies.list.filter(e => !e.dead && !e.def.noKill).reduce((s, e) => s + (CONFIG.spores.drop[e.type] || 0), 0));
    t.equal('the wallet starts empty', await t.page(() => Spores.total), 0);
    await t.page(() => {
        Vitals.hp = Math.round(Vitals.max / 2);
        window.hp0 = Vitals.hp;
        DevArena.clear();
    });
    await t.play(3);
    const after = await t.page(() => ({ total: Spores.total, hud: document.querySelector('#wallet b').textContent, hp: Vitals.hp, hp0: window.hp0, max: Vitals.max }));
    t.ok('kills fill the wallet by CONFIG.spores.drop', want > 0 && after.total === want, after.total + ' vs ' + want);
    t.equal('the HUD shows the wallet', after.hud, String(want));
    const heal = await t.page(() => CONFIG.spores.clearHeal);
    t.ok('clearing the room heals', after.hp >= after.hp0 + Math.round(after.max * heal) - 1, after);

    const before = after.total;
    await t.page(() => {
        window.live = Enemies.spawnLive('capling', Player.pos.x + 3, Player.pos.y, Player.pos.z + 3);
    });
    await t.play(0.5);
    await t.page(() => DevArena.clear());
    await t.play(1);
    t.ok('an enemy that joins mid-fight drops nothing', await t.page(() => window.live.dead) && await t.page(() => Spores.total) === before);
    await t.page(() => {
        window.live = Enemies.spawnLive('capling', Player.pos.x + 3, Player.pos.y, Player.pos.z + 3);
        window.live.noLoot = false;
    });
    await t.play(0.5);
    await t.page(() => DevArena.clear());
    await t.play(1);
    t.equal('a dev summon pays like a normal kill', await t.page(() => Spores.total), before + await t.page(() => CONFIG.spores.drop.capling));
    await t.shot('wallet');

    t.section('Conversions and bleed-out');
    t.report(await t.page(() => {
        const r = [];
        Spores.reset();
        Items.clear();
        const a = Items.give('sporeFang')[0];
        Items.convert(a);
        r.push(['turning an owned item into Spores pays its worth', Spores.total === Items.worth('sporeFang') && Items.owned.length === 0]);
        const t0 = Spores.total;
        Items.convert({ id: 'shellShard' });
        r.push(['turning down a card pays its worth', Spores.total === t0 + Items.worth('shellShard')]);
        const t1 = Spores.total;
        Items.give('heartcap');
        Items.give('brassRivet');
        const bleed = Math.round((Items.value('heartcap') + Items.value('brassRivet')) * CONFIG.spores.bleed);
        Life.toSpectator();
        r.push(['bleeding out pays the bleed share and loses the items', Spores.total === t1 + bleed && Items.owned.length === 0, (Spores.total - t1) + ' vs ' + bleed]);
        Spores.reset();
        Spores.add(7, 'dev');
        Spores.take(5);
        r.push(['take spends', Spores.total === 2]);
        Spores.take(5);
        r.push(['the wallet never goes below 0', Spores.total === 0]);
        Spores.add(-3, 'dev');
        Spores.add(NaN, 'dev');
        r.push(['adding nothing or less than nothing does nothing', Spores.total === 0]);
        Game.startRun(1, 'normal');
        r.push(['a new run empties the wallet', Spores.total === 0 && Spores.rerolls === 0]);
        return r;
    }));

    t.section('Board rerolls');
    t.report(await t.page(() => {
        Rng.start(12345);
        RunMap.generate(CONFIG.stages);
        return [
            ['no reroll gives the normal cards', Board.offers('2:0', 0, 0).join() === Board.offers('2:0', 0).join()],
            ['a reroll gives other cards', Board.offers('2:0', 0, 1).join() !== Board.offers('2:0', 0).join()],
            ['a reroll is the same every time', Board.offers('2:0', 0, 1).join() === Board.offers('2:0', 0, 1).join()]
        ];
    }));
    await t.enterRoom(777, 'combat');
    await t.page(() => DevArena.clear());
    await t.play(2);
    await t.page(() => {
        Spores.reset();
        Spores.add(40, 'dev');
        const d = Game.room.door;
        d.open();
        Player.pos.set(d.x, Player.pos.y, d.z - 2);
    });
    for (let i = 0; i < 10 && !await t.page(() => Board.active); i++) {
        await t.play(0.3);
    }
    const base = await t.page(() => CONFIG.spores.reroll);
    const c0 = await t.page(() => Board.cards.join());
    t.ok('the board opens at the door of a cleared room', await t.page(() => Board.active));
    t.ok('the reroll button shows the price', (await t.page(() => document.querySelector('.bReroll').textContent)).includes(String(base.base)));
    t.ok('the board shows the wallet', (await t.page(() => document.getElementById('boardSpores').textContent)).includes('40'));
    await t.shot('board');
    await t.page(() => document.querySelector('.bReroll').click());
    await t.sleep(300);
    t.equal('a reroll spends its price', await t.page(() => Spores.total), 40 - base.base);
    t.ok('a reroll changes the cards', await t.page(() => Board.cards.join()) !== c0);
    t.ok('the next reroll costs more', (await t.page(() => document.querySelector('.bReroll').textContent)).includes(String(base.base + base.step)));
    await t.page(() => document.querySelector('.bReroll').click());
    await t.sleep(300);
    const left = 40 - base.base - (base.base + base.step);
    t.equal('the second reroll spends the higher price', await t.page(() => Spores.total), left);
    if (left < base.base + 2 * base.step) {
        t.ok('the button is off when the wallet is short', await t.page(() => document.querySelector('.bReroll').disabled));
    }
    await t.page(() => document.querySelector('.bTake').click());
    await t.sleep(300);
    await t.page(() => Inventory.open());
    await t.sleep(300);
    t.ok('the inventory shows the wallet', (await t.page(() => document.getElementById('invSpores').textContent)).includes(String(left)));
    await t.page(() => Inventory.opts && Inventory.cancel && Inventory.cancel());

    t.section('Co-op host checks');
    t.report(await t.page(() => {
        const r = [];
        const G = T.host(4242);
        const node = T.node('combat');
        node.visited = true;
        const key = T.key(node);
        Spores.add(10, 'kill');
        const sw = T.msgs('all', 'sw')[0];
        r.push(['the host sends every change', sw && sw.n === 10 && sw.d === 10, sw]);

        const offers = Board.offers(key, 1);
        let n = Spores.total;
        Net.handlers.pk({ t: 'pk', r: key, k: -1, c: 2 }, 'G');
        r.push(['a guest turning down a card is paid its worth', Spores.total === n + Items.worth(offers[2])]);
        n = Spores.total;
        Net.handlers.pk({ t: 'pk', r: key, k: -1, c: 2 }, 'G');
        r.push(['... only once', Spores.total === n]);

        Items.setParty('G', [['sporeFang', 0, 0, 0]]);
        n = Spores.total;
        Net.handlers.cv({ t: 'cv', i: 'kingsSporecap' }, 'G');
        r.push(['a guest cannot convert an item it does not have', Spores.total === n]);
        Net.handlers.cv({ t: 'cv', i: 'sporeFang' }, 'G');
        r.push(['a guest converting its item is paid', Spores.total === n + Items.worth('sporeFang')]);
        n = Spores.total;
        Net.handlers.cv({ t: 'cv', i: 'sporeFang' }, 'G');
        r.push(['... only once', Spores.total === n]);

        Items.setParty('G', [['heartcap', 0, 0, 0], ['brassRivet', 2, 0, 0]]);
        n = Spores.total;
        Net.handlers.bo({ t: 'bo' }, 'G');
        r.push(['a bleed-out from a guest that is not down is ignored', Spores.total === n]);
        G.down = true;
        Net.handlers.bo({ t: 'bo' }, 'G');
        const want = Math.round((Items.value('heartcap') + Items.value('brassRivet')) * CONFIG.spores.bleed);
        r.push(['a downed guest bleeding out pays the bleed share', Spores.total === n + want]);
        n = Spores.total;
        Net.handlers.bo({ t: 'bo' }, 'G');
        r.push(['... only once', Spores.total === n]);
        G.down = false;

        const price = CONFIG.spores.reroll.base;
        Spores.reset();
        Spores.add(price + 5, 'dev');
        T.sent.length = 0;
        Net.handlers.buy({ t: 'buy', q: 7, w: 'reroll', r: key }, 'G');
        const rep = T.msgs('to', 'buy')[0];
        r.push(['a guest can buy a reroll', rep && rep.ok === true && rep.n === 1 && Spores.total === 5, rep]);
        T.sent.length = 0;
        Net.handlers.buy({ t: 'buy', q: 8, w: 'reroll', r: key }, 'G');
        const rep2 = T.msgs('to', 'buy')[0];
        r.push(['a guest cannot buy without the Spores', rep2 && rep2.ok === false && Spores.total === 5]);
        T.sent.length = 0;
        Net.handlers.buy({ t: 'buy', q: 9, w: 'nothing' }, 'G');
        const rep3 = T.msgs('to', 'buy')[0];
        r.push(['an unknown purchase is refused', rep3 && rep3.ok === false && Spores.total === 5]);

        const o1 = Board.offers(key, 1, 1);
        Board.granted = {};
        Board.allow = {};
        Board.remotePick({ r: key, k: 0 }, 'G');
        r.push(['after a reroll a guest gets the rerolled card', (Board.allow.G || {})[o1[0]] === 1, Board.allow.G]);

        Net.role = 'guest';
        Net.id = 'G2';
        T.sent.length = 0;
        Net.handlers.sw({ t: 'sw', n: 99, d: 5, w: 'kill' }, null);
        r.push(['a guest mirrors the host wallet', Spores.total === 99]);
        let got = null;
        Spores.spend('reroll', { r: key }, (ok, reply) => {
            got = [ok, reply && reply.n];
        });
        const q = T.msgs('send', 'buy')[0];
        r.push(['a guest asks the host before spending', q && q.w === 'reroll' && Spores.total === 99]);
        Net.handlers.buy({ t: 'buy', q: q.q, ok: true, n: 1 }, null);
        r.push(['the host reply reaches the guest', got && got[0] === true && got[1] === 1]);
        r.push(['a guest cannot add Spores itself', (Spores.add(50, 'dev'), Spores.total === 99)]);

        T.sent.length = 0;
        const it = Items.give('sporeFang')[0];
        T.sent.length = 0;
        Items.convert(it);
        const order = T.sent.map(s => s[1].t);
        r.push(['a guest sends the conversion before its new layout', order.indexOf('cv') >= 0 && order.indexOf('cv') < order.indexOf('inv'), order]);
        T.sent.length = 0;
        Items.convert({ id: 'shellShard' });
        r.push(['a turned-down card sends no conversion (the pick covers it)', !T.sent.some(s => s[1].t === 'cv')]);
        T.solo();
        return r;
    }));
}
