// Run items: definitions, pictures, the grid, set bonuses and stat caps.
export default async function (t) {
    t.section('Definitions');
    t.report(await t.page(() => {
        const r = [];
        const stats = ['damage', 'rate', 'speed', 'maxHp'];
        const tags = Object.keys(CONFIG.items.sets);
        const bad = { stats: [], tags: [], shape: [], weapon: [], text: [] };
        for (const id of Items.order) {
            const d = Items.get(id);
            if (Object.keys(d.stats).some(k => !stats.includes(k) || !Number.isFinite(d.stats[k]))) {
                bad.stats.push(id);
            }
            if (d.tags.some(k => !tags.includes(k))) {
                bad.tags.push(id);
            }
            const rows = d.shape;
            const w = Math.max(...rows.map(x => x.length));
            if (!rows.length || !rows.flat().some(v => v) || w > 4 || rows.length > 4) {
                bad.shape.push(id);
            }
            if (d.weapon && !Weapons.get(d.weapon)) {
                bad.weapon.push(id);
            }
            if (!d.name || !d.desc) {
                bad.text.push(id);
            }
        }
        r.push(['at least 15 items', Items.order.length >= 15, Items.order.length]);
        r.push(['item stats are known stats with numbers', !bad.stats.length, bad.stats]);
        r.push(['item tags all have a set bonus', !bad.tags.length, bad.tags]);
        r.push(['item shapes are 1-4 cells across and not empty', !bad.shape.length, bad.shape]);
        r.push(['weapon items name a real weapon', !bad.weapon.length, bad.weapon]);
        r.push(['every item has a name and a description', !bad.text.length, bad.text]);
        let threw = false;
        try {
            Items.register('__bad', { rarity: 'nope' });
        } catch (e) {
            threw = true;
        }
        r.push(['an unknown rarity is refused', threw && !Items.get('__bad')]);
        r.push(['value is the rarity value', Items.value('sporeFang') === CONFIG.items.rarities.common.value]);
        r.push(['worth is value x convert', Items.worth('sporeFang') === Math.round(Items.value('sporeFang') * CONFIG.items.convert)]);
        r.push(['an unknown item is worth nothing', Items.value('nothing') === 0 && Items.give('nothing').length === 0]);
        return r;
    }));

    t.section('Pictures');
    const pics = await t.page(() => Promise.all(Items.order.map(id => new Promise(done => {
        const img = new Image();
        const s = Items.shape(id, 0);
        img.onload = () => done([id, img.naturalWidth === 64 * s.w && img.naturalHeight === 64 * s.h, img.naturalWidth + 'x' + img.naturalHeight + ' for ' + s.w + 'x' + s.h]);
        img.onerror = () => done([id, false, 'missing']);
        img.src = 'media/items/' + id + '.png';
    }))));
    const badPics = pics.filter(p => !p[1]).map(p => p[0] + ' ' + p[2]);
    t.ok('every item picture loads at 64 px a cell', !badPics.length, badPics.join(', '));

    t.section('Shapes and the grid');
    t.report(await t.page(() => {
        const r = [];
        Items.clear();
        const turns = Items.order.filter(id => {
            const a = Items.shape(id, 0);
            const b = Items.shape(id, 4);
            const q = Items.shape(id, 1);
            return a !== b || a.cells.length !== q.cells.length || q.w !== a.h || q.h !== a.w;
        });
        r.push(['four quarter turns come back to the start, one swaps width and height', !turns.length, turns]);
        r.push(['negative turns wrap round', Items.shape('brassHive', -1) === Items.shape('brassHive', 3)]);
        const L = Items.shape('mycelialHeart', 1);
        r.push(['turned cells stay inside the turned box', L.cells.every(([x, y]) => x >= 0 && y >= 0 && x < L.w && y < L.h), L]);

        const g = Items.gridSize();
        r.push(['the grid starts at the inventory size', g.w === CONFIG.inventory.w && g.h === CONFIG.inventory.h, g]);
        const list = [];
        r.push(['a 1x1 fits in the corner', Items.fits(list, 'sporeFang', 0, 0, 0)]);
        r.push(['nothing fits off the grid', !Items.fits(list, 'sporeFang', g.w, 0, 0) && !Items.fits(list, 'sporeFang', -1, 0, 0) && Items.covers(list, 'sporeFang', 0, g.h, 0) === null]);
        r.push(['a 2x2 does not fit in the last column', !Items.fits(list, 'crownOfRot', g.w - 1, 0, 0)]);
        const a = { id: 'crownOfRot', x: 0, y: 0, rot: 0 };
        list.push(a);
        r.push(['items cannot overlap', !Items.fits(list, 'sporeFang', 1, 1, 0) && Items.fits(list, 'sporeFang', 2, 0, 0)]);
        r.push(['covers names the item underneath', Items.covers(list, 'sporeFang', 1, 1, 0).has(a)]);
        r.push(['an item can be checked against its own old spot (skip)', Items.fits(list, 'crownOfRot', 1, 1, 0, a)]);
        const spot = Items.findSpot(list, 'sporeFang');
        r.push(['findSpot takes the first free cell, row by row', spot && spot.x === 2 && spot.y === 0, spot]);

        // Fill the grid with 1x1 items: the next one goes loose.
        const made = Items.give('sporeFang', g.w * g.h);
        r.push(['give fills the grid', made.every(it => it.x >= 0), made.filter(it => it.x < 0).length + ' loose']);
        const extra = Items.give('sporeFang')[0];
        r.push(['a full grid gives a loose item', extra.x === -1]);
        const before = Items.sum.damage;
        r.push(['loose items do not count', Math.abs(before - g.w * g.h * Items.get('sporeFang').stats.damage) < 1e-9, before]);
        Items.take(extra.uid);
        Items.take('sporeFang');
        r.push(['take removes one copy', Items.count('sporeFang') === g.w * g.h - 1]);
        Items.clear();
        r.push(['clear empties the run items', Items.owned.length === 0 && Items.sum.damage === 0]);
        return r;
    }));

    t.section('Network layouts');
    t.report(await t.page(() => {
        const r = [];
        const s = Items.sanitize([['sporeFang', 0, 0, 0], ['sporeFang', 0, 0, 0], ['nope', 1, 1, 0], 'junk', ['crownOfRot', 99, 0, 0], ['brassHive', 2.7, 1, 6]], 'G');
        r.push(['unknown ids and junk rows are dropped', s.length === 4, s.map(i => i.id)]);
        r.push(['an item on top of another goes loose', s[0].x === 0 && s[1].x === -1]);
        r.push(['an item off the grid goes loose', s[2].x === -1]);
        r.push(['numbers are made whole and turns wrap', s[3].x === 2 && s[3].rot === 2]);
        r.push(['sanitized items belong to the sender', s.every(i => i.owner === 'G')]);
        r.push(['at most 300 rows are read', Items.sanitize(Array(400).fill(['sporeFang', -1, 0, 0]), 'G').length === 300]);
        r.push(['a non-list gives nothing', Items.sanitize(null, 'G').length === 0 && Items.sanitize({}, 'G').length === 0]);
        return r;
    }));

    t.section('Sets and stats');
    t.report(await t.page(() => {
        const r = [];
        const tag = Object.keys(CONFIG.items.sets)[0];
        const S = CONFIG.items.sets[tag];
        const ones = Items.order.filter(id => Items.get(id).tags.includes(tag) && Items.shape(id, 0).cells.length === 1 && !Items.get(id).weapon && Items.get(id).rarity !== 'unique');
        const id = ones[0];
        const need = S.steps[0][0];
        r.push(['a 1x1 item with the first set tag exists', !!id, tag]);
        if (!id) {
            return r;
        }
        const row = [];
        for (let i = 0; i < need; i++) {
            row.push({ id, x: i, y: 0, rot: 0 });
        }
        let sets = Items.sets(row);
        r.push(['touching items make one group', sets[tag] && sets[tag].size === need, sets[tag] && sets[tag].size]);
        r.push(['a big enough group gives the first step', sets[tag] && sets[tag].step === 0 && sets[tag].amount === S.steps[0][1]]);
        const apart = row.map((it, i) => ({ id, x: i * 2, y: 0, rot: 0 })).filter(it => it.x < Items.gridSize().w);
        sets = Items.sets(apart);
        r.push(['items that only touch corners or nothing are separate groups', sets[tag].size === 1 && sets[tag].all.length === apart.length]);
        const diag = [{ id, x: 0, y: 0, rot: 0 }, { id, x: 1, y: 1, rot: 0 }];
        r.push(['diagonal neighbours do not link', Items.sets(diag)[tag].size === 1]);
        const loose = row.map(it => Object.assign({}, it, { x: -1, y: -1 }));
        r.push(['loose items make no group', !Items.sets(loose)[tag]]);

        const roll = Items.rollup(row);
        const plain = need * (Items.get(id).stats[S.stat] || 0);
        r.push(['the set bonus adds to its stat', Math.abs(roll.sum[S.stat] - plain - S.steps[0][1]) < 1e-9, roll.sum]);

        Levels.reset();
        const many = Array.from({ length: 60 }, () => ({ id: 'sporeFang', x: 0, y: 0, rot: 0 }));
        many.forEach((it, i) => {
            it.x = i % Items.gridSize().w;
            it.y = Math.floor(i / Items.gridSize().w);
        });
        r.push(['damage is capped', Items.modFor(many, 'damage') <= CONFIG.items.caps.damage + 1e-9, Items.modFor(many, 'damage')]);
        r.push(['no items is exactly 1', Items.modFor([], 'damage') === 1 && Items.modFor([], 'rate') === 1 && Items.modFor([], 'speed') === 1]);
        r.push(['base max HP with no items', Items.maxHpOf([]) === CONFIG.items.hp]);
        const wItem = Items.order.find(i => Items.get(i).weapon);
        if (wItem) {
            const d = Items.get(wItem);
            const list = [{ id: wItem, x: 0, y: 0, rot: 0 }];
            const other = Weapons.order.find(w => w !== d.weapon);
            const k = Object.keys(d.stats).find(s => s !== 'maxHp');
            r.push(['a weapon item only helps its weapon', Items.modFor(list, k, d.weapon) > 1 && Items.modFor(list, k, other) === 1, wItem]);
        }
        return r;
    }));

    t.section('Run items reset');
    t.report(await t.page(() => {
        Items.give('sporeFang', 2);
        Game.startRun(5, 'normal');
        return [['a new run starts with no items', Items.owned.length === 0]];
    }));
}
