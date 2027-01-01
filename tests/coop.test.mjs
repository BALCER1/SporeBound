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

        const arm = (r, w, d = 1) => Net.handlers.arm({ t: 'arm', r, w, d }, 'G');
        const offer = Loadout.startOffer('G');
        const wrong = Weapons.order.find(id => !offer.includes(id));
        [wrong, offer[0], offer[1], offer[2]].forEach(id => arm('0:0', id));
        r.push(['a guest gets two weapons of its own offer', Loadout.of('G').join() === offer.slice(0, 2).join()]);
        const half = RunMap.layers[CONFIG.loadout.layer][0];
        const [one, two] = Loadout.offer(T.key(half), 'G');
        arm(T.key(half), one);
        half.visited = true;
        arm(T.key(half), one);
        arm(T.key(half), two);
        r.push(['and one more from the elite room half way, once it is reached', half.type === 'elite' && Loadout.of('G').join() === [offer[0], offer[1], one].join()]);
        r.push(['shots with a weapon it does not have do not count', !Loadout.allows('G', two) && Loadout.allows('G', one)]);

        G.inRoom = G.spin = true;
        G.spinT = performance.now() / 1000;
        r.push(['enemies stay slowed while a guest has the twist cards up', Twists.enemyClock() < 1]);
        G.spinT -= 60;
        r.push(['but not for a guest that went quiet', Twists.enemyClock() === 1]);
        G.spin = false;

        // Guests report their own hits: the host checks the swords' against their reach and the X's path.
        const sword = Weapons.get('sword');
        const at = (id, z) => Enemies.byId.set(id, { id, pos: new THREE.Vector3(0, 0, z), radius: 0.5, height: 2 });
        at(901, -2);
        at(902, -10);
        at(903, 5);
        G.pos.set(0, 0, 0);
        G.eye.set(0, 1.6, 0);
        G.aim.set(0, 0, -1);
        const hits = (mode, ...ids) => {
            const list = ids.map(id => [id, 0, 0, 1, Enemies.get(id).pos.z]);
            const kept = sword.validate({ mode, origin: G.eye.clone(), aim: G.aim.clone() }, list, G);
            return kept && kept.map(h => h[0]).join();
        };
        r.push(['a guest cannot cut an enemy out of reach', hits('swingL', 902) === '']);
        r.push(['its X slash hits what is in the way, once', hits('wave') === '' && hits('wave', 901, 902, 903) === '901,902' && hits('wave', 902) === '']);
        const cut = Object.assign(Enemies.get(901), { hp: 100, maxHp: 100, def: {} });
        Enemies.list.push(cut);
        sword.struck({ mode: 'swingL', damage: sword.stats.damage, by: G }, cut);
        Enemies.updateBleed(1, Enemies.time);
        Enemies.list.pop();
        const told = T.msgs('to', 'hm').pop();
        r.push(["what a guest cuts bleeds, and the guest hears how much", cut.hp === 100 - sword.bleed.dps && !!told && told.k === 'bleed' && told.d[0][1] === sword.bleed.dps]);

        // Its spells: enough mana, and only what they can have reached.
        const staff = Weapons.get('staff');
        const floor = Enemies.room;
        Enemies.room = { colliders: [] };
        const cast = (mode, ...ids) => {
            const list = ids.map(id => [id, 0, 0, 1, Enemies.get(id).pos.z]);
            const kept = staff.validate({ weapon: 'staff', mode, origin: G.eye.clone(), aim: new THREE.Vector3(0, 0, -1) }, list, G);
            return kept && kept.map(h => h[0]).join();
        };
        Magic.netOf(G).mana = -20;
        r.push(['a guest cannot cast without the mana', cast('wave') === null && cast('ring') === null && !Magic.rings.length]);
        Magic.netOf(G).mana = 100;
        r.push(['its root wave hits what it has reached, once', cast('wave') === '' && cast('wave', 901, 902, 903) === '901' && cast('wave', 901) === '']);
        r.push(['its curse ring is the host\'s to place, and everyone hears of it', cast('ring') === '' && Magic.ringOf('G') && T.msgs('all', 'rg').pop().l.length === 1]);
        const brand = Weapons.get('symbols');
        const shot = mode => ({ weapon: 'symbols', mode, origin: G.eye.clone(), aim: new THREE.Vector3(0, 0, -1) });
        const near = [901, 0, 0, 0, Enemies.get(901).pos.z];
        Magic.netOf(G).mana = 100;
        const unseen = brand.validate(shot('symbol'), [near], G) === null;
        const thrown = brand.validate(shot('symbol'), [], G);
        Magic.netOf(G).symbols[0].t -= 1;
        r.push(['a symbol only hits if the host saw it thrown, and once', unseen && !!thrown && brand.validate(shot('symbol'), [near], G).length === 1 && brand.validate(shot('symbol'), [near], G) === null]);
        Magic.reset();
        Enemies.room = floor;
        for (const id of [901, 902, 903]) {
            Enemies.byId.delete(id);
        }

        const shop = T.key(T.node('shop'));
        const price = Items.value(Shop.stock(shop)[0]);
        const stall = Shop.spot(0);
        const buy = q => {
            Net.handlers.buy({ t: 'buy', q, w: 'shop', r: shop, s: 0 }, 'G');
            return T.msgs('to', 'buy').find(m => m.q === q).ok;
        };
        Spores.add(1000, 'dev');
        G.room = shop;
        G.pos.set(stall.x + 20, 0, stall.z);
        r.push(['a guest too far from a stall cannot buy', !buy(1) && Spores.total === 1000]);
        G.pos.set(stall.x, 0, stall.z);
        r.push(['a guest at the stall can, from the shared wallet', buy(2) && Spores.total === 1000 - price]);
        r.push(['but not the same item twice', !buy(3) && Spores.total === 1000 - price]);

        const cave = T.key(T.node('treasure'));
        G.room = cave;
        G.pos.set(Hollow.AT[0] + 12, 0, Hollow.AT[1]);
        const gift = q => {
            Net.handlers.buy({ t: 'buy', q, w: 'treasure', r: cave }, 'G');
            return T.msgs('to', 'buy').find(m => m.q === q).ok;
        };
        const far = gift(4);
        G.pos.set(Hollow.AT[0] + 1, 0, Hollow.AT[1]);
        r.push(['a guest takes one item from the treasure room, and only there', !far && gift(5) && !gift(6)]);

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
