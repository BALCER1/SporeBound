// Co-op rules the host enforces, tested on one page with the network replaced by a recorder (T.sent).
export default async function (t) {
    t.section('Guest items and picks');
    t.report(await t.page(() => {
        const r = [];
        T.host(4242);
        const node = T.node('combat');
        node.visited = true;
        const key = T.key(node);
        const offers = Board.offers(key, 1);
        r.push(['a guest gets other cards than the host', offers.join() !== Board.offers(key, 0).join()]);
        Coop.inventory({ g: [['kingsSporecap', 0, 0, 0]] }, 'G');
        r.push(['an item the guest was never offered is dropped', Items.party.G.length === 0]);
        Board.remotePick({ r: key, k: 1 }, 'G');
        Coop.inventory({ g: [[offers[1], 0, 0, 0]] }, 'G');
        r.push(['a picked card is kept', Items.party.G.length === 1 && Items.party.G[0].id === offers[1] && Items.party.G[0].x === 0]);
        const inv = T.msgs('all', 'inv').pop();
        r.push(['the host passes the guest layout on to everyone', inv && inv.p === 'G' && inv.g.length === 1, inv]);
        Board.remotePick({ r: key, k: 0 }, 'G');
        Coop.inventory({ g: [[offers[1], 0, 0, 0], [offers[0], 3, 3, 0]] }, 'G');
        r.push(['only one pick per room', Items.party.G.length === 1]);
        const other = RunMap.layers.flat().find(n => (n.type === 'combat' || n.type === 'elite') && n !== node);
        Board.remotePick({ r: T.key(other), k: 0 }, 'G');
        r.push(['no pick from a room nobody has been to', !(Board.allow.G || {})[Board.offers(T.key(other), 1)[0]] || Board.offers(T.key(other), 1)[0] === offers[1], Board.allow.G]);
        Board.remotePick({ r: key, k: 7 }, 'G');
        Board.remotePick({ r: 12, k: 'x' }, 'G');
        r.push(['bad pick messages do nothing', Object.keys(Board.allow.G || {}).length <= 2, Board.allow.G]);
        Coop.inventory({ g: 'junk' }, 'G');
        r.push(['a junk layout gives no items', Items.party.G.length === 0]);
        Coop.inventory({ g: [[offers[1], 0, 0, 0]] }, 'X');
        r.push(['a layout from someone not in the party is ignored', !Items.party.X]);

        Settings.values.devMode = true;
        Coop.inventory({ g: [['chitinCrown', 0, 0, 0], ['chitinCrown', 1, 1, 0]] }, 'G');
        r.push(['with dev mode on the host takes any item, but overlaps go loose', Items.party.G.length === 2 && Items.party.G[1].x === -1]);
        Settings.values.devMode = false;
        T.solo();
        return r;
    }));

    t.section('Guest damage clamp');
    await t.enterRoom(777, 'combat');
    t.report(await t.page(() => {
        const r = [];
        T.stubNet();
        Net.role = 'host';
        Net.id = 'H';
        Net.roster = [{ id: 'H', name: 'Host', host: true, c: 0 }, { id: 'G', name: 'Guest', host: false, c: 1 }];
        Coop.running = true;
        const G = Object.assign(Players.make('G'), { id: 'G', local: false, inRoom: true, room: Game.roomKey });
        Players.list.push(G);
        const e = Enemies.list.find(x => !x.dead);
        G.pos.copy(e.pos).add(new THREE.Vector3(3, 0, 0));
        G.eye.copy(G.pos).add(new THREE.Vector3(0, 1.6, 0));
        const seen = [];
        const apply = Enemies.applyHit;
        Enemies.applyHit = function (en, part, hit, shot) {
            seen.push(shot.damage);
            return apply.apply(this, arguments);
        };
        const part = e.partById(0) ? 0 : e.parts && e.parts[0] && e.parts[0].name;
        const shoot = (d, w = 'rifle') => {
            seen.length = 0;
            Coop.remoteShot({ t: 'sh', w, m: '', d, p: 1, o: [G.eye.x, G.eye.y, G.eye.z], h: [[e.id, part, e.pos.x, e.pos.y + 1, e.pos.z]] }, 'G');
            return seen[0];
        };
        const base = Weapons.get('rifle').stats.damage;
        e.hp = e.maxHp = 1e9;
        r.push(['a fair shot goes through as sent', shoot(base * 0.5) === base * 0.5]);
        const big = shoot(99999);
        r.push(['a guest cannot deal more than its weapon does', big <= base + 0.01, big]);
        Items.setParty('G', [['sporeFang', 0, 0, 0], ['sporeFang', 1, 1, 0]]);
        const boost = Items.modFor(Items.party.G, 'damage', 'rifle');
        const withItems = shoot(99999);
        r.push(['the guest items raise its damage cap', boost > 1 && Math.abs(withItems - (base * boost + 0.01)) < 1e-6, withItems]);
        Levels.level = 5;
        const withLevels = shoot(99999);
        r.push(['the party level raises it too', withLevels > withItems, withLevels]);
        Levels.reset();
        r.push(['a negative shot deals nothing', !(shoot(-50) > 0)]);
        r.push(['an unknown weapon is ignored', shoot(10, 'laser') === undefined]);
        G.inRoom = false;
        r.push(['a guest in another room cannot shoot here', shoot(10) === undefined]);
        Enemies.applyHit = apply;
        Items.party = {};
        T.solo();
        return r;
    }));

    t.section('Guest board countdown');
    t.report(await t.page(() => {
        const r = [];
        T.stubNet();
        Items.clear();
        Net.role = 'guest';
        Net.id = 'G';
        Coop.running = true;
        window.waitWas = CONFIG.board.coopWait;
        CONFIG.board.coopWait = 1.5;
        const node = RunMap.layers.flat().find(n => n.type === 'combat');
        Game.roomKey = T.key(node);
        Game.def = Rooms.get('combat');
        Coop.partyKey = Game.roomKey;
        Board.claimed.clear();
        Board.cleared.add(Game.roomKey);
        window.boardDone = 0;
        Board.open(() => {
            window.boardDone++;
        });
        r.push(['no countdown while the host is still here', Board.deadline === 0]);
        Coop.partyKey = 'x:y';
        Board.hostMoved();
        r.push(['the countdown starts when the host moves on', Board.deadline > 0]);
        return r;
    }));
    await t.sleep(2600);
    t.report(await t.page(() => {
        const r = [];
        const order = Object.keys(CONFIG.items.rarities);
        const best = Math.max(...Board.cards.map(id => order.indexOf(Items.get(id).rarity)));
        r.push(['when time runs out the board takes the rarest card', !Board.active && Items.owned.length === 1 && order.indexOf(Items.get(Items.owned[0].id).rarity) === best]);
        r.push(['and goes on', window.boardDone === 1]);
        const sent = T.sent.filter(s => s[0] === 'send').map(s => s[1].t);
        r.push(['the pick is sent before the new layout', sent.indexOf('pk') >= 0 && sent.indexOf('pk') < sent.indexOf('inv'), sent]);
        const n2 = RunMap.layers.flat().find(n => n.type === 'elite') || RunMap.layers.flat().filter(n => n.type === 'combat')[1];
        Game.roomKey = T.key(n2);
        Board.cleared.add(Game.roomKey);
        Coop.partyKey = 'other';
        Board.open(() => {});
        r.push(['a board opened after the host left starts its countdown at once', Board.deadline > 0]);
        Board.cancel();
        CONFIG.board.coopWait = window.waitWas;
        Items.clear();
        T.solo();
        Game.setState('menu');
        return r;
    }));

    t.section('Network messages');
    t.report(await t.page(() => {
        const r = [];
        T.host(5150);
        const before = Spores.total;
        for (const type of Object.keys(Net.handlers)) {
            for (const junk of [{}, { t: type, q: 'x', r: null, s: -1, k: 'k', i: 5, g: 7, l: 'a', e: {} }]) {
                try {
                    Net.handlers[type](Object.assign({ t: type }, junk), 'G');
                } catch (e) {
                    r.push(['the host survives a junk "' + type + '" message', false, e.message]);
                }
            }
        }
        r.push(['every message type was tried', Object.keys(Net.handlers).length > 20, Object.keys(Net.handlers).length]);
        r.push(['junk messages never add Spores', Spores.total === before]);
        T.solo();
        return r;
    }));
}
