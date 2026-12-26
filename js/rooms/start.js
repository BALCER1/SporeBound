Rooms.register('start', {
    name: 'Start',
    color: 0xf2f2f2,
    // The door opens once the player has picked their weapons (js/loadout.js).
    lockText() {
        const n = Loadout.own.length;
        return 'Take ' + (CONFIG.loadout.start - n) + (n ? ' more weapon first' : ' weapons first');
    },
    build(b, node) {
        const { W, L, H } = RoomKit.basicRoom(b, { color: this.color, width: 18, length: 28, height: 6 });
        const pal = RoomKit.palette(this.color);
        for (const x of [-1, 1]) {
            RoomKit.pillar(b, x * (W - 3), -L / 3, 1.2, H, pal.pillar);
            RoomKit.pillar(b, x * (W - 3), L / 3, 1.2, H, pal.pillar);
        }
        RoomKit.stairs(b, -W + 2, 3, 3, 1.6, 0, -1, pal.stairs);
        b.box(-W + 2, 0, -1.4, 3, 1.6, 4, pal.raised);
        RoomKit.crates(b, W - 3, 0, 3, 5, pal.crate);
        Loadout.build(b);
    },
    update(dt, room) {
        Loadout.update(dt, room);
    }
});
