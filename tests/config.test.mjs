// CONFIG sanity: numbers are numbers, tables point at things that exist, layers do not collide.
export default async function (t) {
    t.section('Numbers');
    const bad = await t.page(() => {
        const out = [];
        const walk = (v, p, depth) => {
            if (depth > 8 || v === null || v === undefined) {
                return;
            }
            if (typeof v === 'number' && !Number.isFinite(v)) {
                out.push(p);
            } else if (typeof v === 'object' && !(v instanceof THREE.Color)) {
                for (const k in v) {
                    walk(v[k], p + '.' + k, depth + 1);
                }
            }
        };
        walk(CONFIG, 'CONFIG', 0);
        return out;
    });
    t.equal('every number in CONFIG is finite', bad, []);
    t.ok('netVersion is a whole number', await t.page(() => Number.isInteger(CONFIG.netVersion) && CONFIG.netVersion > 0));

    t.section('Items');
    const r = await t.page(() => {
        const R = CONFIG.items.rarities;
        return {
            rarities: Object.entries(R).filter(([, v]) => !/^#[0-9a-f]{6}$/i.test(v.color) || !(v.power > 0) || !(v.value > 0)).map(([k]) => k),
            rollUnknown: Object.keys(CONFIG.items.roll).filter(k => !R[k]),
            rollSpecial: ['unique', 'cursed'].filter(k => CONFIG.items.roll[k]),
            rollShape: Object.values(CONFIG.items.roll).every(w => w.length === 2 && w.every(n => n >= 0)),
            caps: Object.values(CONFIG.items.caps).every(c => c > 1),
            sets: Object.values(CONFIG.items.sets).every(s => ['damage', 'rate', 'speed', 'maxHp'].includes(s.stat) && s.steps.every((st, i, a) => i === 0 || st[0] > a[i - 1][0]))
        };
    });
    t.equal('every rarity has a colour, power and value', r.rarities, []);
    t.equal('roll weights only name real rarities', r.rollUnknown, []);
    t.equal('unique and cursed items are never rolled', r.rollSpecial, []);
    t.ok('roll weights are [first layer, last layer] pairs', r.rollShape);
    t.ok('item caps are above 1', r.caps);
    t.ok('set bonuses use a real stat and rising steps', r.sets);

    t.section('Enemies, map and rooms');
    const m = await t.page(() => ({
        drops: Object.keys(CONFIG.spores.drop).filter(k => !Enemies.defs[k]),
        exp: Object.keys(CONFIG.levels.exp).filter(k => !Enemies.defs[k]),
        expMissing: Object.keys(CONFIG.spores.drop).filter(k => !(k in CONFIG.levels.exp)),
        stages: CONFIG.stages,
        unique: CONFIG.unique.layer,
        treasure: Math.floor(CONFIG.stages / 2),
        rooms: ['start', 'combat', 'elite', 'event', 'shop', 'treasure', 'rest', 'boss', 'cellar', 'unique'].filter(k => !Rooms.get(k)),
        grid: CONFIG.levels.gridMax.w >= CONFIG.inventory.w && CONFIG.levels.gridMax.h >= CONFIG.inventory.h,
        stalls: CONFIG.shop.stalls.every(s => Math.abs(s[0]) === 1 && Number.isFinite(s[1])),
        plinths: CONFIG.unique.plinths.length
    }));
    t.equal('Spore drops only name real enemies', m.drops, []);
    t.equal('EXP only names real enemies', m.exp, []);
    t.equal('every enemy that drops Spores also gives EXP', m.expMissing, []);
    t.ok('the Unique layer is not the start, rest, boss or treasure layer',
        m.unique > 0 && m.unique < m.stages - 2 && m.unique !== m.treasure, m);
    t.equal('every map room type is registered', m.rooms, []);
    t.ok('the grid can only grow', m.grid);
    t.ok('shop stalls are [side -1 or 1, z]', m.stalls);
    t.equal('one plinth per unique item', m.plinths, await t.page(() => UniqueRoom.offer().length));
}
