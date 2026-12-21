Rooms.register('unique', {
    name: 'Unique',
    color: 0x8a6d2c,
    build(b, node) {
        // A dim reliquary: a carpet from the entrance to three plinths (js/unique.js), pillars along
        // the walls. No enemies; the door is open.
        const { W, L, H } = RoomKit.basicRoom(b, { color: this.color, width: 22, length: 24, height: 6 });
        const pal = RoomKit.palette(this.color);
        b.deco(0, 0, 4.5, 3.2, 0.02, 2 * L - 9, 0x5a2a2a);
        b.deco(0, 0.02, 4.5, 2.6, 0.02, 2 * L - 9.6, 0x7a3a34);
        for (const z of [-7, -1, 5]) {
            RoomKit.pillar(b, -W + 0.9, z, 1.1, H, pal.pillar);
            RoomKit.pillar(b, W - 0.9, z, 1.1, H, pal.pillar);
        }
        RoomKit.crates(b, -W + 2.5, -L + 3, 2.5, 2.5, pal.crate);
        RoomKit.crates(b, W - 2.5, -L + 3, 2.5, 2.5, pal.crate);
        UniqueRoom.build(b, node);
    },
    update(dt, room) {
        UniqueRoom.update(dt, room);
    }
});
