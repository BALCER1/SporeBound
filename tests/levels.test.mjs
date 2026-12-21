// Levels: the EXP curve, level bonuses, the growing grid, the HUD bar and the co-op host checks.
const fillOf = sel => `(e => { const m = /translateX\\((-?[\\d.]+)%/.exec(e.style.transform); return m ? Math.round((100 + parseFloat(m[1])) * 100) / 100 : null; })(document.querySelector('${sel}'))`;

export default async function (t) {
    t.section('Curve and bonuses');
    t.report(await t.page(() => {
        const r = [];
        const C = CONFIG.levels;
        Game.startRun(4040, 'normal');
        r.push(['a run starts at level 1 with no EXP', Levels.level === 1 && Levels.exp === 0]);
        r.push(['level 1 needs base EXP, level 2 base x growth', Levels.need(1) === C.base && Levels.need(2) === Math.round(C.base * C.growth)]);
        Levels.add(Levels.need(1) - 1, 'dev');
        r.push(['one EXP short stays level 1', Levels.level === 1 && Math.round(Levels.exp) === Levels.need(1) - 1]);
        Levels.add(1, 'dev');
        r.push(['reaching the need levels up with nothing left over', Levels.level === 2 && Math.round(Levels.exp) === 0]);
        Levels.reset();
        Levels.add(Levels.need(1) + Levels.need(2) + Levels.need(3) + 5, 'dev');
        r.push(['several levels can come at once, leftover kept', Levels.level === 4 && Math.round(Levels.exp) === 5, [Levels.level, Levels.exp]]);
        Levels.reset();
        Levels.add(-5, 'dev');
        Levels.add(NaN, 'dev');
        r.push(['nothing or less than nothing adds nothing', Levels.level === 1 && Levels.exp === 0]);

        // The grid: a column, then a row, every gridEvery levels, up to gridMax, never smaller.
        const I = CONFIG.inventory;
        let ok = true;
        let last = null;
        const seen = [];
        for (let l = 1; l <= 40; l++) {
            Levels.level = l;
            const g = Items.gridSize();
            const steps = Math.floor(l / C.gridEvery);
            const w = Math.min(C.gridMax.w, I.w + Math.ceil(steps / 2));
            const h = Math.min(C.gridMax.h, I.h + Math.floor(steps / 2));
            if (g.w !== w || g.h !== h || (last && (g.w < last.w || g.h < last.h))) {
                ok = false;
            }
            last = g;
            seen.push(g.w + 'x' + g.h);
        }
        r.push(['the grid grows a column then a row every ' + C.gridEvery + ' levels', ok, seen.slice(0, 12).join(' ')]);
        r.push(['the grid stops at gridMax', last.w === C.gridMax.w && last.h === C.gridMax.h, last]);

        Levels.level = 5;
        Items.clear();
        const k = 1 + 4 * C.perLevel.damage;
        r.push(['each level past 1 adds perLevel damage', Math.abs(Items.mod('damage') - k) < 1e-9, Items.mod('damage')]);
        r.push(['each level past 1 adds perLevel max HP', Vitals.max === Math.round(CONFIG.items.hp * (1 + 4 * C.perLevel.maxHp)) && Items.maxHpOf([]) === Vitals.max, Vitals.max]);
        r.push(['fire rate and speed have no level bonus', Items.mod('rate') === 1 && Items.mod('speed') === 1]);
        r.push(['the level bonus goes on top of the item cap', Math.abs(Items.clampMod('damage', { damage: 99 }, {}) - CONFIG.items.caps.damage * k) < 1e-9]);
        Levels.level = 1;
        const p1 = Threat.calc(1).power;
        Levels.level = 5;
        const p5 = Threat.calc(1).power;
        r.push(['levels add threat power', Math.abs(p5 - p1 - 4 * C.power) < 1e-6, p5 - p1]);
        Levels.reset();
        Items.recompute();
        r.push(['reset goes back to level 1 and base max HP', Levels.level === 1 && Levels.exp === 0 && Vitals.max === CONFIG.items.hp]);
        return r;
    }));

    t.section('EXP from kills');
    await t.enterRoom(777, 'combat');
    const want = await t.page(() => Enemies.list.filter(e => !e.dead && !e.def.noKill).reduce((s, e) => s + (CONFIG.levels.exp[e.type] || 0), 0));
    await t.page(() => DevArena.clear());
    await t.play(3);
    const got = await t.page(() => Math.round(Levels.total() * 100) / 100);
    t.ok('kills give EXP by CONFIG.levels.exp', want > 0 && got === want, got + ' vs ' + want);
    await t.page(() => {
        window.live = Enemies.spawnLive('capling', Player.pos.x + 3, Player.pos.y, Player.pos.z + 3);
    });
    await t.play(0.5);
    await t.page(() => DevArena.clear());
    await t.play(1);
    t.ok('enemies that join mid-fight give no EXP', await t.page(() => window.live.dead) && await t.page(() => Math.round(Levels.total() * 100) / 100) === got);

    t.section('HUD bar');
    await t.page(() => {
        Levels.reset();
        Levels.add(Levels.need(1) / 2, 'dev');
    });
    t.equal('the light trail marks the real EXP at once', await t.page(new Function('return ' + fillOf('#level .lvTrail'))), 50);
    await t.play(3);
    const hud = await t.page(() => {
        document.getElementById('hud').hidden = false;
        const bar = document.querySelector('#level .lvBar').getBoundingClientRect();
        const box = document.getElementById('level').getBoundingClientRect();
        return {
            level: document.querySelector('#level .lvBadge b').textContent,
            text: document.querySelector('#level em').textContent,
            want: Levels.need(1) / 2 + ' / ' + Levels.need(1) + ' EXP',
            top: box.top,
            w: box.width,
            h: bar.height,
            mid: bar.left + bar.width / 2,
            near: document.getElementById('level').classList.contains('near')
        };
    });
    t.equal('the level plate shows the level', hud.level, '1');
    t.equal('the bar shows the EXP count', hud.text, hud.want);
    t.ok('the bar is at the top, long, slim and centred', hud.top < 30 && hud.w > 800 && hud.h < 20 && Math.abs(hud.mid - 800) < 2, hud);
    t.equal('the fill glides to the real EXP', await t.page(new Function('return ' + fillOf('#level .lvFill'))), 50);
    t.ok('no shake at half', !hud.near);
    await t.page(() => Levels.add(Levels.need(1) * 0.45, 'dev'));
    await t.play(3);
    const near = await t.page(() => ({
        near: document.getElementById('level').classList.contains('near'),
        k: +document.getElementById('level').style.getPropertyValue('--lv-shake'),
        anim: getComputedStyle(document.querySelector('#level .lvBar')).animationName
    }));
    t.ok('it shakes close to a level-up', near.near && near.k > 0.5 && near.anim === 'lvShake', near);
    await t.shot('bar-near');
    await t.page(() => Levels.add(Levels.need(1) * 0.05, 'dev'));
    const note = await t.page(() => ({ shown: !document.getElementById('levelNote').hidden, text: document.getElementById('levelNote').textContent }));
    t.ok('a level-up shows the note', note.shown && /level 2/i.test(note.text), note.text);
    await t.play(3);
    t.equal('the fill wraps round to the leftover and the plate says 2',
        [await t.page(new Function('return ' + fillOf('#level .lvFill'))), await t.page(() => document.querySelector('#level .lvBadge b').textContent)], [0, '2']);
    const pics = await t.page(() => Promise.all(['frame', 'fill', 'badge', 'gills'].map(n => new Promise(ok => {
        const i = new Image();
        i.onload = () => ok(true);
        i.onerror = () => ok(n);
        i.src = 'media/hud/level/' + n + '.png';
    }))));
    t.ok('the bar pictures load', pics.every(p => p === true), pics);
    const col = await t.page(() => {
        const f = document.querySelector('#level .lvFill');
        const before = getComputedStyle(f).backgroundColor;
        Settings.set('expColor', '#e0457b');
        const after = getComputedStyle(f).backgroundColor;
        const saved = JSON.parse(localStorage.getItem('sporebound.settings')).expColor;
        Settings.set('expColor', Settings.defaults.expColor);
        return { before, after, saved };
    });
    t.ok('the EXP bar colour setting recolours and saves', col.before === 'rgb(74, 157, 255)' && col.after === 'rgb(224, 69, 123)' && col.saved === '#e0457b', col);

    t.section('A bigger grid');
    await t.page(() => {
        Levels.level = CONFIG.levels.gridEvery;
        Items.clear();
        Items.recompute();
        const it = Items.give('sporeFang')[0];
        Items.place(it, CONFIG.inventory.w, 0, 0);
        Inventory.open({ must: true });
    });
    await t.sleep(400);
    const inv = await t.page(() => ({
        x: Items.owned[0].x,
        sum: Items.sum.damage,
        gw: Inventory.el.screen.style.getPropertyValue('--gw').trim(),
        count: document.getElementById('invCount').textContent,
        cells: Items.gridSize().w * Items.gridSize().h,
        w: Items.gridSize().w
    }));
    t.ok('an item in the new column counts', inv.x === inv.w - 1 && inv.sum > 0, inv);
    t.ok('the inventory screen shows the bigger grid', inv.gw === String(inv.w) && inv.count.includes('/ ' + inv.cells), inv);
    await t.shot('inventory');
    await t.page(() => {
        Inventory.opts.must = false;
        Inventory.close();
    });

    t.section('Co-op host checks');
    t.report(await t.page(() => {
        const r = [];
        T.host(4040);
        Levels.onKill({ type: 'shellcap', def: {} });
        r.push(['EXP from a kill is split between players', Math.abs(Levels.total() - CONFIG.levels.exp.shellcap / 2) < 1e-9, Levels.total()]);
        const xp = T.msgs('all', 'xp').pop();
        r.push(['the host sends every change', xp && xp.l === 1 && xp.e === CONFIG.levels.exp.shellcap / 2, xp]);
        Levels.add(Levels.need(1), 'dev');
        r.push(['and every level-up', T.msgs('all', 'xp').pop().l === 2]);
        Net.handlers.xp({ t: 'xp', l: 9, e: 0 }, 'G');
        r.push(['the host ignores level messages', Levels.level === 2]);
        Net.role = 'guest';
        Net.id = 'G2';
        Levels.reset();
        Net.handlers.xp({ t: 'xp', l: 3, e: 4.5 }, null);
        r.push(['a guest mirrors the host level', Levels.level === 3 && Levels.exp === 4.5 && Items.gridSize().w === CONFIG.inventory.w + 1]);
        Levels.add(500, 'dev');
        r.push(['a guest cannot add EXP itself', Levels.level === 3]);
        Net.handlers.xp({ t: 'xp', l: 'junk', e: -4 }, null);
        r.push(['a bad level message is made safe', Levels.level === 1 && Levels.exp === 0]);
        T.solo();
        return r;
    }));
}
