// Every weapon can be drawn, fired and reloaded; run items change the damage it deals; switching
// weapons compiles no new shaders.
export default async function (t) {
    await t.enterRoom(777, 'start');
    await t.page(() => {
        window.shots = [];
        const shoot = Arsenal.shoot;
        Arsenal.shoot = function (shot) {
            const r = shoot.apply(this, arguments);
            window.shots.push({ w: shot.weapon, d: shot.damage, n: shot.dirs.length });
            return r;
        };
        window.programs0 = renderer.info.programs.length;
    });
    const ids = await t.page(() => Weapons.order.slice());
    t.ok('there are weapons', ids.length >= 6, ids);
    for (const id of ids) {
        t.section(id);
        await t.page(id => {
            Arsenal.select(id);
            window.shots.length = 0;
        }, id);
        // Let it be drawn.
        for (let i = 0; i < 20 && await t.page(() => Arsenal.current.state !== 'ready'); i++) {
            await t.play(0.25);
        }
        const st = await t.page(() => ({ id: Arsenal.current.id, state: Arsenal.current.state, ammo: Arsenal.current.ammo, mag: Arsenal.current.stats.mag, melee: !!Arsenal.current.melee }));
        t.ok('it can be drawn', st.id === id && st.state === 'ready', st);
        await t.page(() => Arsenal.current.setTrigger(true));
        await t.play(1.5);
        await t.page(() => Arsenal.current.setTrigger(false));
        await t.play(1.5);
        const fired = await t.page(() => ({ shots: window.shots.length, ammo: Arsenal.current.ammo, state: Arsenal.current.state, dmg: window.shots.map(s => s.d) }));
        t.ok('holding fire shoots', fired.shots > 0, fired);
        t.ok('every shot has a damage number', fired.dmg.every(d => Number.isFinite(d) && d >= 0), fired.dmg);
        if (!st.melee && st.mag > 1) {
            const before = await t.page(() => Arsenal.current.ammo);
            t.ok('shooting uses ammo', before < st.mag || fired.state === 'reload', before);
            await t.page(() => Arsenal.current.reload());
            for (let i = 0; i < 30 && await t.page(() => Arsenal.current.state !== 'ready'); i++) {
                await t.play(0.25);
            }
            t.equal('reloading fills the magazine', await t.page(() => Arsenal.current.ammo), st.mag);
        }
    }

    t.section('Run items and damage');
    await t.page(() => Arsenal.select('rifle'));
    for (let i = 0; i < 20 && await t.page(() => Arsenal.current.state !== 'ready'); i++) {
        await t.play(0.25);
    }
    const fireOnce = async () => {
        await t.page(() => {
            window.shots.length = 0;
            Arsenal.current.setTrigger(true);
        });
        for (let i = 0; i < 12 && !await t.page(() => window.shots.length); i++) {
            await t.sleep(100);
        }
        await t.page(() => Arsenal.current.setTrigger(false));
        return t.page(() => window.shots[0] && window.shots[0].d);
    };
    const plain = await fireOnce();
    await t.page(() => {
        Items.clear();
        Items.give('sporeFang');
    });
    await t.play(0.5);
    const boosted = await fireOnce();
    const want = await t.page(() => Items.mod('damage', 'rifle'));
    t.ok('a damage item raises the damage of every shot', boosted > plain && Math.abs(boosted - plain * want) < 1e-6, plain + ' -> ' + boosted);
    await t.page(() => {
        Items.clear();
        Levels.level = 5;
        Items.recompute();
    });
    const lvl = await fireOnce();
    const lk = await t.page(() => Levels.bonus('damage'));
    t.ok('levels raise it too', lk > 1 && Math.abs(lvl - plain * lk) < 1e-6, plain + ' -> ' + lvl);
    await t.page(() => {
        Levels.reset();
        Items.recompute();
    });

    t.section('Shaders');
    t.ok('drawing and firing every weapon compiled no new shader', await t.page(() => renderer.info.programs.length === window.programs0),
        await t.page(() => window.programs0 + ' -> ' + renderer.info.programs.length));
}
