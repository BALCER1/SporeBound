const Loading = {
    STORY: [
        'After-the-Moult', 'Armour-Polish', 'Brine-Steps', 'Cable-Crossing', 'Cap-Ferry', 'Cinder-Garden',
        'Hanging-Bells', 'Passage', 'Puffball-Procession', 'Salvage-Exchange', 'Spore-Snowfield',
        'The-Drum-Call', 'The-Nursery', 'The-Reedbed', 'The-Toll'
    ],
    active: false,
    run: null,
    deck: [],
    next: null,
    last: null,
    el: {},

    init() {
        for (const id of ['loading', 'loadBack', 'loadArt', 'loadTitle', 'loadRoom', 'loadFill', 'loadPct']) {
            this.el[id] = document.getElementById(id);
        }
        this.el.loading.style.transitionDuration = CONFIG.loading.fade + 's';
        this.next = this.draw();
        this.preload(this.next);
    },

    draw() {
        if (!this.deck.length) {
            const cards = [];
            for (const name of this.STORY) {
                cards.push({ src: 'media/loading/' + name + '.jpg', title: name.replace(/-/g, ' ') });
            }
            for (let i = cards.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [cards[i], cards[j]] = [cards[j], cards[i]];
            }
            if (this.last && cards[cards.length - 1].src === this.last.src) {
                cards.unshift(cards.pop());
            }
            this.deck = cards;
        }
        return this.deck.pop();
    },

    preload(card) {
        if (!card.img) {
            card.img = new Image();
            card.img.decoding = 'async';
            card.img.src = card.src;
        }
        return card.img;
    },

    ready(card) {
        return !!card.img && card.img.complete && card.img.naturalWidth > 0;
    },

    // Shaders for things that first appear mid-run: the held gun batched (it batches on its first
    // update), gun particles, ground effects, every enemy shot and area effect, the room's own
    // markers (`room.warm(group)`) and pieces enemies build when first needed (`enemy.warm(group)`).
    // A hidden sample of each is added for the compile, then removed. Their materials are never
    // disposed, so three.js keeps the shaders for the session (it frees a shader once no live
    // material uses it, and effects dispose theirs when they end, so the next one would compile it
    // again: a stutter in the middle of a fight). Returns the function that removes the samples.
    warmEffects() {
        const added = [];
        const add = (parent, o) => {
            if (o && parent) {
                parent.add(o);
                added.push(o);
            }
        };
        const gun = Arsenal.current;
        if (gun) {
            gun.syncBatch();
            if (gun.fx && gun.fx.bucket) {
                gun.fx.bucket(false, 'dot', true);
            }
            // A shot's trail and glowing body (every gun shares their shaders). The sample goes into the
            // pool afterwards, so its materials live on and the first real shot reuses it.
            const pr = gun.projectiles;
            if (pr && pr.make && !pr.pool.length && !pr.live.length) {
                const p = pr.make();
                p.trail.material.map = pr.trailTex(0xffffff, 0xffffff);
                add(scene, p.trail);
                add(scene, p.body);
                pr.pool.push(p);
            }
        }
        GroundFX.init();
        Blood.init();
        for (const def of Object.values(EnemyShots.kinds)) {
            if (def.mesh) {
                add(EnemyShots.group, def.mesh());
            }
        }
        for (const def of Object.values(Hazards.kinds)) {
            const z = Hazards.make(def, -1, 0, -500, 0, def.radius || 1, def.dur || 1);
            Hazards.list.splice(Hazards.list.indexOf(z), 1);
            added.push(z.obj);
        }
        const g = new THREE.Group();
        g.visible = false;
        add(scene, g);
        if (Game.room && Game.room.warm) {
            Game.room.warm(g);
        }
        // Wrench turrets, their tracers and the target mark; the swords' X.
        Turrets.warm(g);
        g.add(Weapons.get('sword').wavePic());
        // The magic weapons' pictures (they stay in the scene, so the compile finds them there).
        Magic.boards();
        Magic.warm(g);
        for (const e of Enemies.list) {
            if (e.warm) {
                e.warm(g);
            }
        }
        // Caplings join fights late (pulled from a Hoardmane's pile, spilled by the Hoard King's
        // pods): their batched (skinned) materials.
        const batches = [];
        if (typeof CaplingKit !== 'undefined' && Batch.supported()) {
            CaplingKit.build();
            const M = CaplingKit.mat;
            batches.push(this.warmBatch(g, [M.matte, M.shell, M.glow[0]]));
            // The doll's puppet, which only ever appears mid-fight.
            batches.push(this.warmBatch(g, RagKit.mats().list, true));
            if (Coop.running) {
                batches.push(this.warmBatch(g, [this.mateSkin()], true));
            }
        }
        return () => {
            for (const b of batches) {
                b.dispose();
            }
            for (const o of added) {
                if (o.parent) {
                    o.parent.remove(o);
                }
            }
        };
    },

    // Teammates' guns can be less detailed than your own, which is a shader of its own (no height map).
    mateSkin() {
        const m = this.mate = this.mate || {};
        return m[DETAIL.lighting] = m[DETAIL.lighting] || DETAIL.litMaterial({
            map: WeaponSkin.map('surfaces'), vertexColors: true, roughness: 0.8
        });
    },

    // A stand-in model of one small painted box per material, batched like a real one (`colors`:
    // vertex-coloured), so the batch's skinned shaders compile. Returns the batch to dispose.
    warmBatch(parent, mats, uvs) {
        const root = new THREE.Group();
        for (const m of mats) {
            const geo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
            const n = geo.attributes.position.count;
            geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
            root.add(new THREE.Mesh(geo, m));
        }
        parent.add(root);
        const b = new MeshBatch(root, { colors: true, uvs });
        b.sync();
        return b;
    },

    start(node, build) {
        this.cancel();
        const card = this.next;
        this.last = card;
        this.next = this.draw();
        const run = {
            card, build, step: 'paint', frames: 0, progress: 0,
            t0: performance.now() / 1000, stepT: 0, guns: [], warm: 0
        };
        this.run = run;
        this.active = true;
        Players.local.loading = true;
        const img = this.preload(card);
        const e = this.el;
        for (const el of [e.loadBack, e.loadArt]) {
            el.style.backgroundImage = '';
            el.classList.remove('in');
        }
        const show = () => {
            if (this.run === run) {
                for (const el of [e.loadBack, e.loadArt]) {
                    el.style.backgroundImage = `url("${card.src}")`;
                    el.classList.add('in');
                }
            }
        };
        if (this.ready(card)) {
            show();
        } else {
            img.addEventListener('load', show, { once: true });
        }
        e.loadTitle.textContent = card.title;
        const def = Rooms.get(node.type);
        e.loadRoom.textContent = `Stage ${node.layer + 1} / ${RunMap.layers.length} - ${def ? def.name : ''}`;
        e.loadFill.style.transform = 'scaleX(0)';
        e.loadPct.textContent = '0%';
        e.loading.classList.remove('out');
        e.loading.hidden = false;
    },

    cancel() {
        if (this.fadeTimer) {
            clearTimeout(this.fadeTimer);
            this.fadeTimer = 0;
        }
        this.run = null;
        this.active = false;
        if (Players.local) {
            Players.local.loading = false;
        }
        if (this.el.loading) {
            this.el.loading.hidden = true;
            this.el.loading.classList.remove('out');
        }
    },

    update(dt) {
        const r = this.run;
        if (!r) {
            return;
        }
        const C = CONFIG.loading;
        const now = performance.now() / 1000;
        r.frames++;
        switch (r.step) {
            case 'paint':
                if (r.frames >= 2) {
                    r.step = 'build';
                    r.progress = 0.1;
                }
                break;
            case 'build':
                try {
                    r.build();
                } catch (err) {
                    console.error(err);
                    this.cancel();
                    Game.toMenu();
                    return;
                }
                if (this.run !== r) {
                    return;
                }
                this.preload(this.next);
                r.step = 'sync';
                r.stepT = now;
                r.progress = 0.45;
                break;
            case 'sync':
                if (((!Enemies.puppets || Enemies.synced) && WeaponSkin.ready()) || now - r.stepT >= C.syncWait) {
                    r.step = 'world';
                    r.progress = 0.55;
                }
                break;
            case 'world': {
                for (const e of Enemies.list) {
                    if (!e.dead) {
                        e.syncBatch();
                    }
                }
                WeaponSkin.upload();
                // What a throw needs (roots, a trail) is made now, so it is in the scene for this compile.
                for (const w of Object.values(Arsenal.weapons)) {
                    if (w && w.def.warm) {
                        w.def.warm(w);
                    }
                }
                const undo = this.warmEffects();
                renderer.compile(scene, camera);
                undo();
                r.guns = Weapons.order.filter(id => Arsenal.weapons[id] && Arsenal.weapons[id] !== Arsenal.current);
                // Teammates can switch to any weapon: their models are made here too, once per session.
                r.mates = Coop.running ? Weapons.order.filter(id => !WeaponModels.has(id, DETAIL.remoteGuns)) : [];
                r.gunsTotal = r.guns.length + r.mates.length;
                r.step = 'guns';
                r.progress = 0.7;
                break;
            }
            case 'guns': {
                if (r.mates.length) {
                    WeaponModels.get(r.mates.shift(), DETAIL.remoteGuns);
                }
                const id = r.guns.shift();
                const w = id && Arsenal.weapons[id];
                if (w && w !== Arsenal.current && !w.root.parent) {
                    // Batched (skinned) is how it is drawn, so that is the shader to compile.
                    w.syncBatch();
                    camera.add(w.root);
                    renderer.compile(scene, camera);
                    camera.remove(w.root);
                }
                r.progress = 0.7 + 0.2 * (1 - (r.guns.length + r.mates.length) / Math.max(1, r.gunsTotal));
                if (!r.guns.length && !r.mates.length) {
                    r.step = 'warm';
                }
                break;
            }
            case 'warm':
                r.warm++;
                r.progress = 0.9 + 0.1 * Math.min(1, r.warm / C.warmFrames);
                if (r.warm >= C.warmFrames) {
                    r.step = 'done';
                    r.progress = 1;
                }
                break;
        }
        this.el.loadFill.style.transform = `scaleX(${r.progress.toFixed(3)})`;
        this.el.loadPct.textContent = Math.floor(r.progress * 100) + '%';
        if (r.step === 'done') {
            this.finish();
        }
    },

    finish() {
        this.run = null;
        this.active = false;
        Players.local.loading = false;
        const el = this.el.loading;
        el.classList.add('out');
        this.fadeTimer = setTimeout(() => {
            this.fadeTimer = 0;
            el.hidden = true;
            el.classList.remove('out');
        }, CONFIG.loading.fade * 1000);
        Game.roomReady();
    },

    holds() {
        const max = CONFIG.loading.holdMax;
        if (!max || !Coop.running || !Net.isHost) {
            return false;
        }
        const now = performance.now() / 1000;
        return Players.list.some(p => !p.local && p.inRoom && p.loading && now - p.loadT < max);
    }
};
