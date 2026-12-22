// What the host lets a guest do (one page, a fake guest 'G', messages recorded in T.sent).
export default async function (t) {
    t.report(await t.page(() => {
        const r = [];
        const G = T.host(31337);
        const fight = T.node('combat');
        fight.visited = true;
        const key = T.key(fight);
        const cards = Board.offers(key, 1);
        Coop.inventory({ g: [['kingsSporecap', 0, 0, 0]] }, 'G');
        r.push(['a guest cannot keep an item it was never offered', Items.party.G.length === 0]);
        Board.remotePick({ r: key, k: 1 }, 'G');
        Coop.inventory({ g: [[cards[1], 0, 0, 0]] }, 'G');
        r.push(['a guest keeps the card it picked', Items.party.G.length === 1]);

        G.inRoom = G.spin = true;
        G.spinT = performance.now() / 1000;
        r.push(['enemies stay slowed while a guest has the twist cards up', Twists.enemyClock() < 1]);
        G.spinT -= 60;
        r.push(['but not for a guest that went quiet', Twists.enemyClock() === 1]);
        G.spin = false;

        const shop = T.key(T.node('shop'));
        const price = Items.value(Shop.stock(shop)[0]);
        const at = Shop.spot(0);
        const buy = q => {
            Net.handlers.buy({ t: 'buy', q, w: 'shop', r: shop, s: 0 }, 'G');
            return T.msgs('to', 'buy').find(m => m.q === q).ok;
        };
        Spores.add(1000, 'dev');
        G.room = shop;
        G.pos.set(at.x + 20, 0, at.z);
        r.push(['a guest too far from a stall cannot buy', !buy(1) && Spores.total === 1000]);
        G.pos.set(at.x, 0, at.z);
        r.push(['a guest at the stall can, from the shared wallet', buy(2) && Spores.total === 1000 - price]);
        r.push(['but not the same item twice', !buy(3) && Spores.total === 1000 - price]);

        Levels.reset();
        Levels.onKill({ type: 'shellcap', def: {} });
        r.push(['EXP is split between the players', Levels.total() === CONFIG.levels.exp.shellcap / 2]);
        Net.role = 'guest';
        Net.handlers.sw({ t: 'sw', n: 99, d: 5, w: 'kill' }, null);
        Spores.add(50, 'dev');
        r.push(['a guest copies the host wallet and cannot add to it', Spores.total === 99]);
        Coop.partyMoved({ l: fight.layer, i: fight.index, tw: 'glass' });
        r.push(['a guest gets the host room twist', Twists.of(key).id === 'glass']);
        T.solo();
        return r;
    }));
}
