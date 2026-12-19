Rooms.register('elite', {
    name: 'Elite',
    color: 0xe67e22,
    // The door stays locked until every enemy is dead; then the event board (js/board.js).
    sealed: true,
    build(b, node) {
        RoomKit.arena(b, {
            color: this.color,
            width: 46,
            length: 66,
            height: 10,
            ledges: RoomKit.pick([[-1], [1], [-1, 1]]),
            features: { pillars: 3, cover: 4, wall: 3, mound: 2, crates: 2, balcony: 3, empty: 1 }
        });
        const C = CONFIG.caplings;
        b.enemies = [
            { type: 'shellcap', count: C.eliteShellcaps, clusters: [2, 3] },
            { type: 'capling', count: C.elite, clusters: C.clusters }
        ];
        // Rare Hoardmane, more likely deeper in. Last, so the other spawns are where they always were.
        const H = CONFIG.hoardmane;
        const n = RoomKit.rare(H.elite, node);
        if (n) {
            b.enemies.push({ type: 'hoardmane', count: n, max: H.maxCount, clusters: [1] });
        }
        // Rare Thumpcaps (mortar gunners), rolled after everything else for the same reason. Each
        // takes the place of two Shellcaps.
        RoomKit.thumpcaps(b, CONFIG.thumpcap.elite, node);
    }
});
