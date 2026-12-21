Rooms.register('shop', {
    name: 'Shop',
    icon: '$',
    color: 0x2ecc71,
    build(b, node) {
        // A market hall: stalls along both side walls (js/shop.js), an open aisle down the middle.
        // `Shop.WALL` is this room's half width.
        const { W, L } = RoomKit.basicRoom(b, { color: this.color, width: Shop.WALL * 2, length: 28, height: 5 });
        const pal = RoomKit.palette(this.color);
        RoomKit.crates(b, -W + 3, -L + 3, 3, 2.5, pal.crate);
        // A long rug down the aisle.
        b.deco(0, 0, -1, 4.2, 0.02, L * 2 - 9, 0x7a4a3a);
        b.deco(0, 0.02, -1, 3.6, 0.02, L * 2 - 9.6, 0xa0624a);
        RoomKit.vending(b, W - 0.5, L - 4.5, -Math.PI / 2);
        // Item stands and the healing stand (js/shop.js).
        Shop.build(b, node);
    },
    update(dt, room) {
        Shop.update(dt, room);
    }
});
