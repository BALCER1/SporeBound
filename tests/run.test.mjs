// A short piece of a real run: a fight, its rewards, the event board, then the shop.
export default async function (t) {
    await t.enterRoom(777, 'combat');
    t.ok('a combat room starts sealed with enemies in it', await t.page(() => Game.room.door.locked && Enemies.list.length > 0));

    await t.page(() => {
        window.ammo = Arsenal.current.ammo;
        Arsenal.current.setTrigger(true);
    });
    t.ok('the gun shoots', await t.until(() => Arsenal.current.ammo < window.ammo));
    await t.page(() => {
        Arsenal.current.setTrigger(false);
        DevArena.clear();
    });
    t.ok('killing everything unlocks the door', await t.until(() => !Game.room.door.locked));
    t.ok('kills give Spores and EXP', await t.page(() => Spores.total > 0 && Levels.total() > 0));

    await t.page(() => {
        const d = Game.room.door;
        d.open();
        Player.pos.set(d.x, Player.pos.y, d.z - 2);
    });
    t.ok('the door leads to the event board', await t.until(() => Board.active && document.querySelectorAll('.bCard').length === 3));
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
        return r;
    }));
}
