Rooms.register('combat', {
    name: 'Combat',
    color: 0xd9534f,
    build(b, node) {
        RoomKit.arena(b, { color: this.color, width: 40, length: 60, height: 9 });
        const C = CONFIG.caplings;
        b.enemies = RoomKit.rand(0, 1) < C.colonyChance
            ? [{ type: 'capling', count: C.colony, clusters: C.clusters }]
            : [{ type: 'shellcap', count: C.combatShellcaps }, { type: 'capling', count: C.combat, clusters: C.clusters }];
        // Rare Hoardmane, more likely deeper in. Last, so the other spawns are where they always were.
        const H = CONFIG.hoardmane;
        const n = RoomKit.rare(H.combat, node);
        if (n) {
            b.enemies.push({ type: 'hoardmane', count: n, max: H.maxCount, clusters: [1] });
        }
        // Rare Thumpcaps (mortar gunners), rolled after everything else for the same reason. Each
        // takes the place of two Shellcaps.
        RoomKit.thumpcaps(b, CONFIG.thumpcap.combat, node);
    }
});
