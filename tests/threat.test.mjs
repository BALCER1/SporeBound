// Threat: enemy scaling from difficulty, depth, fight time, items and party size, and the run clock.
export default async function (t) {
    t.section('Scaling');
    t.report(await t.page(() => {
        const r = [];
        const C = CONFIG.threat;
        const at = (diff, layer, minutes, items, party = 1) => {
            Game.startRun(5, diff);
            RunMap.current = RunMap.layers[layer][0];
            Threat.minutes = minutes;
            Items.clear();
            for (const id of items) {
                Items.give(id);
            }
            return Threat.calc(party);
        };
        const base = at('normal', 0, 0, []);
        r.push(['normal, the first room and no items give exactly 1', base.threat === 1 && Object.values(base.mult).every(m => m === 1), base.mult]);
        const easy = at('easy', 0, 0, []).threat;
        const hard = at('hard', 0, 0, []).threat;
        r.push(['easy < normal < hard', easy < 1 && hard > 1, [easy, hard]]);
        r.push(['an unknown difficulty is normal', (Threat.start('silly'), Threat.difficulty === 'normal')]);
        const deep = at('normal', 4, 0, []).threat;
        r.push(['deeper rooms are harder', deep > 1 && Math.abs(deep - (1 + C.depth * 4)) < 1e-9, deep]);
        const late = at('normal', 0, 10, []).threat;
        r.push(['a longer fight is harder', late > 1 && Math.abs(late - (1 + C.minutes * 10)) < 1e-9, late]);
        const rich = at('normal', 0, 0, ['kingsSporecap', 'heartcap']).threat;
        r.push(['more item power is harder', rich > 1, rich]);
        const loose = (() => {
            Game.startRun(5, 'normal');
            RunMap.current = RunMap.layers[0][0];
            Items.clear();
            const it = Items.give('kingsSporecap')[0];
            Items.place(it, -1, -1, 0);
            return Threat.calc(1).threat;
        })();
        r.push(['loose items add no threat', loose === 1, loose]);
        const two = at('normal', 0, 0, [], 2).mult;
        r.push(['a second player scales by CONFIG.threat.party', Object.keys(C.party).every(k => !(k in two) || Math.abs(two[k] - (1 + C.party[k])) < 1e-9), two]);
        const huge = at('hard', 6, 600, []).mult;
        r.push(['every multiplier stays inside its min and max', Object.keys(C.stats).every(k => huge[k] <= C.stats[k].max + 1e-9 && huge[k] >= C.stats[k].min - 1e-9), huge]);
        let last = -1;
        let order = true;
        for (let x = 0.5; x < 8; x += 0.05) {
            const i = Threat.tierAt(x).i;
            if (i < last) {
                order = false;
            }
            last = i;
        }
        r.push(['tiers only go up as threat rises', order && last === C.tiers.length - 1]);
        Items.clear();
        return r;
    }));

    t.section('Run clock');
    await t.enterRoom(777, 'combat');
    const m0 = await t.page(() => Threat.minutes);
    await t.play(2);
    const m1 = await t.page(() => ({ m: Threat.minutes, running: Threat.running, text: document.getElementById('runClock').textContent }));
    t.ok('the clock runs in a fight', m1.running && m1.m > m0, m1);
    await t.page(() => DevArena.clear());
    await t.play(2);
    const m2 = await t.page(() => Threat.minutes);
    await t.play(1.5);
    const m3 = await t.page(() => ({ m: Threat.minutes, running: Threat.running }));
    if (await t.page(() => CONFIG.threat.clockNeedsEnemies)) {
        t.ok('the clock stops once the room is clear', !m3.running && m3.m === m2, m3);
    }
    t.ok('the clock is on the HUD', !!m1.text);
    await t.page(() => {
        Game.state = 'paused';
        window.pausedAt = Threat.minutes;
    });
    await t.sleep(1000);
    t.ok('the clock stops while paused in singleplayer', await t.page(() => Threat.minutes === window.pausedAt));
    await t.shot('clock');
}
