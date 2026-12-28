// The quick checks that need no room: game data, item pictures, the map, the item grid, saved settings.
export default async function (t) {
    t.report(await t.page(() => {
        const r = [];
        const ids = Items.order;
        r.push(['every item has a name, a description and a real rarity',
            ids.length > 0 && ids.every(id => Items.get(id).name && Items.get(id).desc && CONFIG.items.rarities[Items.get(id).rarity])]);
        r.push(['Spore and EXP tables only name real enemies',
            [...Object.keys(CONFIG.spores.drop), ...Object.keys(CONFIG.levels.exp)].every(k => Enemies.defs[k])]);

        // 20 maps: starts at the start, ends at the boss, every room can be reached.
        const bad = [];
        const map = seed => {
            Game.startRun(seed, 'normal');
            return RunMap.layers.map(ns => ns.map(n => n.type + '>' + n.next.map(m => m.index)).join(' ')).join(' | ');
        };
        for (let s = 1; s <= 20; s++) {
            map(s);
            const L = RunMap.layers;
            const seen = new Set(L[0]);
            for (const n of seen) {
                n.next.forEach(m => seen.add(m));
            }
            if (L[0][0].type !== 'start' || L[L.length - 1][0].type !== 'boss' || seen.size !== L.flat().length ||
                !L.flat().every(n => Rooms.get(n.type))) {
                bad.push(s);
            }
        }
        r.push(['maps run from start to boss and every room can be reached', !bad.length, bad]);
        const fights = RunMap.layers.flat().filter(n => CONFIG.twists.rooms.includes(n.type));
        r.push(['a room has a twist exactly when the map tags it, never the boss', fights.length > 0 &&
            RunMap.layers.flat().every(n => Twists.has(n) === !!Twists.of(T.key(n))) && !RunMap.layers.flat().some(n => n.type === 'boss' && Twists.has(n))]);
        r.push(['the same seed gives the same map, another seed another one', map(42) === map(42) && map(42) !== map(43)]);

        // One pair of hands taken through the three detail levels.
        const pair = new Hands({ lod: 'high' });
        const tris = ['high', 'medium', 'potato'].map(level => {
            pair.setDetail(level);
            return pair.both.reduce((n, h) => n + Object.values(h.meshes).flat().reduce((k, m) => {
                const pos = m.geometry.attributes.position;
                return k + (pos.array.every(Number.isFinite) ? pos.count / 3 : NaN);
            }, 0), 0);
        });
        r.push(['hands get lighter with each detail level', tris[0] > tris[1] && tris[1] > tris[2] && tris[2] <= 2000, tris]);

        // The item grid.
        Items.clear();
        const it = Items.give('sporeFang')[0];
        r.push(['an item goes on the grid and gives its bonus', it.x === 0 && it.y === 0 && Items.mod('damage') > 1]);
        r.push(['items cannot overlap or leave the grid',
            !Items.fits(Items.owned, 'sporeFang', 0, 0, 0) && !Items.fits(Items.owned, 'sporeFang', -1, 0, 0)]);
        Levels.add(Levels.need(1), 'dev');
        r.push(['enough EXP gives a level', Levels.level === 2]);
        Game.startRun(1, 'normal');
        r.push(['a new run starts empty', !Items.owned.length && Levels.level === 1 && Spores.total === 0]);
        return r;
    }));

    const missing = await t.page(() => Promise.all(Items.order.map(id => new Promise(done => {
        const img = new Image();
        img.onload = () => done(null);
        img.onerror = () => done(id);
        img.src = 'media/items/' + id + '.png';
    }))).then(a => a.filter(Boolean)));
    t.equal('every item picture loads', missing, []);

    t.equal('every sound file is there', await t.page(() => Promise.all(Object.values(Sfx.files).flat().map(url =>
        fetch(url, { method: 'HEAD' }).then(r => r.ok ? null : url))).then(a => a.filter(Boolean))), []);

    t.equal('weapons stick to a few colours', await t.page(() => Weapons.order.filter(id => {
        const skin = Object.values(Weapons.create(id, {}).b.mats).find(m => m.map);
        const c = skin && skin.map.image;
        const all = new Set(c ? new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer) : []);
        all.delete(0);
        return all.size < 5 || all.size > 25;
    })), []);

    await t.page(() => {
        Settings.set('fov', 100);
        const s = JSON.parse(localStorage.getItem('sporebound.settings'));
        s.expColor = 'junk';
        localStorage.setItem('sporebound.settings', JSON.stringify(s));
    });
    await t.reload();
    t.ok('settings survive a reload and bad saved ones fall back',
        await t.page(() => Settings.values.fov === 100 && Settings.values.expColor === Settings.defaults.expColor));
}
