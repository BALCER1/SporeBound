Rooms.register('event', {
    name: 'Event',
    color: 0x9b59b6,
    build(b, node) {
        // A random event (js/rooms/events.js) builds its own room; otherwise the plain arena.
        const id = Events.pick(node);
        if (id) {
            b.event = id;
            Events.get(id).build(b, node);
            return;
        }
        RoomKit.arena(b, {
            color: this.color,
            width: 30,
            length: 42,
            height: 7,
            ledges: RoomKit.pick([[], [-1], [1]]),
            ledgeHeight: 2.4,
            cell: 10,
            features: { pillars: 3, cover: 2, mound: 2, crates: 2, empty: 3 }
        });
    },
    update(dt, room) {
        const ev = room.event && Events.get(room.event);
        if (ev && ev.update) {
            ev.update(dt, room);
        }
    }
});
