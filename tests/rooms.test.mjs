// Every room type builds and is playable; a room is the same every time it is built; fights compile no
// new shaders (each compile is a visible hitch, see "Rendering performance" in the project notes).
const TYPES = ['start', 'combat', 'elite', 'event', 'shop', 'treasure', 'rest', 'cellar', 'unique', 'boss'];

// What a built room looks like, in numbers: colliders, enemies, door and spawn.
const shape = () => {
    const r = Game.room;
    const n = v => Math.round(v * 100) / 100;
    let sum = 0;
    for (const c of r.colliders) {
        sum += c.min.x * 3 + c.min.y * 5 + c.min.z * 7 + c.max.x * 11 + c.max.y * 13 + c.max.z * 17;
    }
    return {
        key: Game.roomKey,
        type: Game.def.type,
        colliders: r.colliders.length,
        colliderSum: n(sum),
        door: r.door ? [n(r.door.x), n(r.door.z)] : null,
        // Where each enemy was spawned (`home`): they wander from there, so their position changes.
        enemies: Enemies.list.filter(e => !e.def.noKill).map(e => e.type + '@' + n(e.home.x) + ',' + n(e.home.z)).sort()
    };
};

export default async function (t) {
    const seeds = await t.page(types => {
        const out = {};
        for (let s = 1; s < 200 && Object.keys(out).length < types.length; s++) {
            Game.startRun(s, 'normal');
            for (const ty of types) {
                if (!out[ty] && T.node(ty)) {
                    out[ty] = s;
                }
            }
        }
        return out;
    }, TYPES);
    t.equal('every room type turns up on some map', Object.keys(seeds).sort(), TYPES.slice().sort());

    const shapes = [];
    for (const type of TYPES) {
        t.section(type + ' room (seed ' + seeds[type] + ')');
        await t.page(() => {
            window.hpKeep = window.hpKeep || setInterval(() => {
                if (typeof Vitals !== 'undefined') {
                    Vitals.hp = Vitals.max;
                }
            }, 50);
        });
        await t.enterRoom(seeds[type], type);
        const s = await t.page(shape);
        const p = await t.page(() => {
            // bounds: the floor's half sizes.
            const b = Game.room.bounds;
            const P = Player.pos;
            const bad = Enemies.list.filter(e => ![e.pos.x, e.pos.y, e.pos.z].every(Number.isFinite) || Math.abs(e.pos.x) > b.W + 1 || Math.abs(e.pos.z) > b.L + 1);
            return {
                state: Game.state,
                present: Game.present,
                player: [P.x, P.y, P.z].every(Number.isFinite) && Math.abs(P.x) <= b.W + 1 && Math.abs(P.z) <= b.L + 1 && P.y > -1,
                pos: [P.x, P.y, P.z].map(v => Math.round(v * 10) / 10), bounds: b,
                bad: bad.map(e => e.type),
                sealed: !!Game.def.sealed,
                locked: !!(Game.room.door && Game.room.door.locked),
                hud: !document.getElementById('hud').hidden || Game.state === 'paused'
            };
        });
        t.ok('it builds and the player is in it', s.type === type && p.state === 'playing' && p.present, p.state);
        t.ok('it has walls and a door', s.colliders > 4 && !!s.door, s);
        t.ok('the player stands inside it', p.player, { pos: p.pos, bounds: p.bounds });
        t.equal('every enemy stands inside it', p.bad, []);
        if (p.sealed) {
            t.ok('a fight room starts sealed', p.locked);
        }
        shapes.push(s);
        await t.shot(type);
    }
    t.snapshot('room layouts and enemy spawns for one seed of each type', 'rooms', shapes);

    t.section('The same room twice');
    await t.enterRoom(seeds.combat, 'combat');
    const a = await t.page(shape);
    await t.page(() => {
        Game.unloadRoom();
        Rng.start(Rng.seed);
    });
    await t.enterRoom(seeds.combat, 'combat');
    t.equal('entering a room again builds it the same', await t.page(shape), a);
    const order = await t.page(() => {
        // Visiting rooms in another order must not change a room.
        const other = RunMap.layers.flat().find(n => n.type !== 'combat' && n.layer > 0);
        Game.enterRoom(other);
        return 1;
    });
    await t.loaded();
    await t.page(() => {
        const n = T.node('combat');
        Game.enterRoom(n);
    });
    await t.loaded();
    await t.play(1);
    t.equal('visiting another room first changes nothing', order && await t.page(shape), a);

    t.section('No shaders compile in a fight');
    await t.page(() => {
        Settings.values.damageNumbers = 'each';
        window.programs0 = renderer.info.programs.length;
    });
    await t.play(1.5);
    await t.page(() => DevArena.clear());
    await t.play(3);
    const progs = await t.page(() => [window.programs0, renderer.info.programs.length]);
    t.ok('killing every enemy (death effects, debris) compiles no new shader', progs[1] === progs[0], progs[0] + ' -> ' + progs[1]);
    await t.page(() => clearInterval(window.hpKeep));
}
