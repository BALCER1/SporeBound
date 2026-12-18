// Event rooms host one random event each. An event registers itself with `Events.register(id, def)`:
// `{ name, build(b, node), update(dt, room) }`. The `event` room asks `Events.pick(node)` which one
// (rolled on the room stream with `Rng.w`, so every client builds the same) and builds that event's
// own room instead of the plain arena. When to roll and how often: `CONFIG.events[id]`.
// Dev testing: with dev mode on, picking an event in the dev start list beside the main menu's DEV
// button gives a one-room map with that event (`Events.devSeed`; a def's `devName` labels it there);
// guests get the same seed from the host.
const Events = {
    defs: {},
    order: [],

    register(id, def) {
        def.id = id;
        this.defs[id] = def;
        this.order.push(id);
    },

    get(id) {
        return this.defs[id];
    },

    pick(node) {
        const forced = this.fromSeed(Rng.seed);
        if (forced) {
            return forced;
        }
        for (const id of this.order) {
            const c = CONFIG.events[id];
            if (c && node.layer >= c.from && Rng.w() < c.chance) {
                return id;
            }
        }
        return null;
    },

    devSeed(id) {
        return Rng.hash('sporebound-dev-event:' + id);
    },

    fromSeed(seed) {
        for (const id of this.order) {
            if ((seed >>> 0) === this.devSeed(id)) {
                return id;
            }
        }
        return null;
    }
};
