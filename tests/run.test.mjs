// A short piece of a real run: a fight, its rewards, the event board, the shop, then the start room's way out.
export default async function (t) {
    await t.page(() => {
        CONFIG.twists.chance = 1;
    });
    await t.enterRoom(777, 'combat');
    t.ok('a combat room starts sealed with enemies in it', await t.page(() => Game.room.door.locked && Enemies.list.length > 0));

    t.ok('the room twist spins on arrival, in slow motion', await t.page(() => {
        Twists.update(0);
        return Twists.spinning && Twists.enemyClock() < 1 && Twists.playerClock() < 1;
    }));
    t.ok('then it stops and time runs normally', await t.until(() => !Twists.spinning && Twists.enemyClock() === 1));

    t.ok('whoever skips the stands gets two weapons of their offer, and no others', await t.page(() => {
        const [a, b] = Loadout.startOffer();
        const got = Loadout.own.join() === [a, b].join() && !Loadout.has(Loadout.startOffer()[2]);
        const next = Loadout.list().includes(Arsenal.current.id);
        Loadout.gain('shotgun');
        return got && next && Arsenal.current.id === 'shotgun';
    }));
    await t.page(() => {
        window.ammo = Arsenal.current.ammo;
        Arsenal.current.setTrigger(true);
    });
    t.ok('the gun shoots', await t.until(() => Arsenal.current.ammo < window.ammo));
    await t.page(() => {
        Arsenal.current.setTrigger(false);
    });
    t.ok('a spell costs mana, and there is no casting without it', await t.page(() => {
        Loadout.gain('wand');
        Arsenal.select('wand');
        const w = Arsenal.current;
        Magic.mana = 5;
        const could = w.def.canFire(w);
        w.fire(w.def.fireOpts(w));
        return could && Magic.mana === 1 && Magic.sparks.length === 1 && !w.def.canFire(w);
    }));
    t.ok('the curse ring slows who is inside, and a root wave holds a Capling', await t.page(() => {
        const e = Enemies.list[0];
        Magic.castRing(Players.local, e.pos.clone().setY(e.pos.y + 1), new THREE.Vector3(0, -1, 0), Weapons.get('staff').ring);
        Magic.updateRings(0.01);
        const cap = Enemies.spawnLive('capling', Player.pos.x, Player.pos.y, Player.pos.z);
        Magic.root(cap);
        Enemies.updateSlows(0, Enemies.time);
        const ok = e.slowMove === 0.6 && e.slowAtk === 0.7 && cap.rooted;
        Enemies.remove(cap);
        return ok;
    }));
    t.ok('five symbols burn, and a clap sets them all off', await t.page(() => {
        const e = Enemies.spawnLive('capling', Player.pos.x, Player.pos.y, Player.pos.z);
        e.hp = e.maxHp = 1000;
        for (let i = 0; i < 6; i++) {
            Magic.brand(e, { by: Players.local });
        }
        Magic.updateBurns(1);
        const burned = 1000 - e.hp;
        Magic.detonate(Players.local, []);
        const ok = burned === 20 && e.hp === 830 && !e.brands.size;
        Enemies.remove(e);
        return ok;
    }));
    t.ok('the doll makes one puppet, needles never kill it, and crushing it fires them', await t.page(() => {
        const me = Players.local;
        Puppets.conjure(me);
        Puppets.conjure(me);
        const P = Puppets.of(me.id);
        const one = Enemies.list.filter(e => e.type === 'ragdoll').length === 1 && P.hp === 200;
        P.action = null;
        P.hp = 15;
        Puppets.needle(me);
        Puppets.needle(me);
        DevView.draw(Enemies, performance.now() / 1000);     // the dev overlay can label it
        const alive = P.hp === 1 && P.needles === 2 && Enemies.targets && Puppets.addTargets([]).length === 1;
        const e = Enemies.spawnLive('capling', P.pos.x, P.pos.y, P.pos.z);
        e.hp = e.maxHp = 1000;
        Puppets.pop(P, me);
        const crushed = e.hp === 960 && e.rot.dps === 10 && Magic.needles.length === 4;
        for (const p of Magic.needles) {
            Magic.stepNeedle(p, 0.09);
        }
        const ok = one && alive && P.dead && crushed && e.hp === 880;
        Magic.needles.length = 0;
        Enemies.remove(e);
        Puppets.reset();
        return ok;
    }));
    t.ok('a third turret replaces the oldest, whatever the kinds', await t.page(() => {
        for (const kind of Turrets.KINDS) {
            Turrets.spawn(Turrets.localId(), Player.pos, 0, kind);
        }
        return Turrets.list.map(x => x.kind).join() === 'slime,heal';
    }));
    // Errors thrown in here fail the check.
    t.ok('every twist sets up, runs and cleans up', await t.page(() => {
        const key = Twists.key;
        for (const id of Twists.order) {
            Twists.leave();
            Twists.given[key] = id;
            Twists.enter(key, 'combat');
            Twists.loaded();
            for (let i = 0; i < 10; i++) {
                Twists.update(0.05);
            }
            if (!Twists.is(id)) {
                return false;
            }
        }
        Twists.leave();
        return true;
    }));
    t.ok('killing everything unlocks the door', await t.until(() => {
        DevArena.clear();
        return !Game.room.door.locked;
    }));
    t.ok('kills give Spores and EXP', await t.page(() => Spores.total > 0 && Levels.total() > 0));

    await t.page(() => {
        RunMap.current.arms = true;     // as in the elite room half way
        const d = Game.room.door;
        d.open();
        Player.pos.set(d.x, Player.pos.y, d.z - 2);
    });
    t.ok('the door leads to the event board, which gives a new weapon first', await t.until(() => {
        const n = Loadout.own.length;
        if (!Board.active || Board.page !== 'arms' || Board.cards.some(id => Loadout.has(id))) {
            return false;
        }
        Board.take(0);
        return Loadout.own.length === n + 1 && Board.page === 'items' && document.querySelectorAll('.bCard').length === 3;
    }));
    await t.page(() => document.querySelector('.bTake').click());
    t.ok('taking a card gives the item and opens the map', await t.until(() => Items.owned.length === 1 && Game.state === 'map'));

    await t.enterRoom(31337, 'shop');
    t.report(await t.page(() => {
        const r = [];
        const id = Shop.stock(Game.roomKey)[0];
        const at = Shop.spot(0);
        Player.pos.x = at.x;
        Player.pos.z = at.z;
        Shop.buy(0);
        r.push(['the shop sells nothing without Spores', Items.count(id) === 0]);
        Spores.add(500, 'dev');
        Shop.buy(0);
        r.push(['buying gives the item and takes its price', Items.count(id) === 1 && Spores.total === 500 - Items.value(id), Spores.total]);
        Shop.buy(0);
        r.push(['a sold stall cannot be bought again', Items.count(id) === 1]);
        const arm = Loadout.shopSpot();
        Player.pos.x = arm.x;
        Player.pos.z = arm.z;
        const has = Spores.total;
        Loadout.buy();
        Loadout.buy();
        r.push(['the weapon stall sells one weapon', Loadout.own.length === 3 && Spores.total === has - CONFIG.loadout.price]);
        return r;
    }));

    t.section('Start room');
    await t.enterRoom(31337, 'start');
    t.ok('the minecart waits for two weapons', await t.page(() => {
        CONFIG.startRoom.ride = 0.8;
        const cart = Game.room.door;
        cart.board();
        const stood = cart.t < 0 && cart.locked;
        Loadout.startOffer().slice(0, 2).forEach(id => Loadout.toggle(id));
        Game.updateRoom(0);
        cart.board();
        return stood && cart.t === 0;
    }));
    t.ok('and takes you up to the map', await t.until(() => Game.state === 'map'));
}
