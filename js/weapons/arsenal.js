const Arsenal = {
    weapons: {},
    current: null,
    view: null,
    ray: new THREE.Raycaster(),
    hud: null,
    hands: null,
    onHit: null,
    onFire: null,
    onShotEnd: null,
    onLocalShot: null,
    onLocalSwing: null,
    firing: false,

    init() {
        scene.add(camera);
        this.ray.layers.enable(BATCH_LAYER);
        this.view = new WeaponView(camera, { fov: 55 });
        this.view.shareLights(scene);
        this.view.addLights();
        this.scope = new ScopeOverlay();
        this.hands = new Hands();
        const look = Player.look.bind(Player);
        Player.look = (dx, dy) => {
            // The wrench's turret wheel is open: the mouse picks from it and the view stays put.
            if (Turrets.wheelLook(dx, dy)) {
                return;
            }
            const k = this.scope.sensitivity(this.current);
            look(dx * k, dy * k);
        };
        this.buildWeapons();
        this.setupMuzzleLights();
        this.makeHud();
        this.cross = document.getElementById('cross');
        this.select(Weapons.order[0]);

        const playing = () => typeof Game !== 'undefined' && Game.state === 'playing' && !(Players.local && Players.local.down) && !BossCam.active && Loadout.armed();
        const press = (id, fn) => Keys.onPress(id, e => {
            if (playing() && !e.repeat) {
                fn();
            }
        });
        press('fire', () => {
            this.firing = true;
            // No attacks while the room twist's cards slide; what is held then starts after it (`resume`).
            if (!Twists.spinning) {
                this.current.setTrigger(true);
            }
        });
        press('alt', () => {
            if (!Twists.spinning) {
                this.current.setAlt(true);
            }
        });
        Keys.onRelease('fire', () => {
            this.firing = false;
            this.current.setTrigger(false);
        });
        Keys.onRelease('alt', () => this.current.setAlt(false));
        addEventListener('contextmenu', e => {
            if (playing()) {
                e.preventDefault();
            }
        });
        const cycle = step => {
            if (Twists.holdsWeapon()) {
                return;
            }
            // The weapons found this run, in the order they were found (js/loadout.js).
            const list = Loadout.list();
            const i = list.indexOf(this.current.id);
            this.select(list[(i + step + list.length) % list.length]);
        };
        press('nextWeapon', () => cycle(1));
        press('prevWeapon', () => cycle(-1));
        for (let n = 1; n <= 8; n++) {
            press('weapon' + n, () => {
                if (n <= Loadout.list().length && !Twists.holdsWeapon()) {
                    this.select(Loadout.list()[n - 1]);
                }
            });
        }
        press('reload', () => this.current.reload());
        press('inspect', () => this.current.inspect());
        document.addEventListener('pointerlockchange', () => {
            if (!document.pointerLockElement) {
                this.firing = false;
                this.current.setTrigger(false);
                this.current.setAlt(false);
                this.current.zoom = 0;
                this.scope.update(this.current, camera, CONFIG.fov);
            }
        });
    },

    buildWeapons() {
        Sfx.preload(['weapon-draw']);
        for (const id of Weapons.order) {
            Sfx.preload(Sfx.group(id + '-'));
            const w = new Weapon(id, {
                worldParent: scene,
                trace: (origin, dir, range) => this.trace(origin, dir, range),
                onShot: shot => this.shoot(shot),
                onSwing: (weapon, o) => {
                    if (this.onLocalSwing) {
                        this.onLocalSwing(weapon, o);
                    }
                }
            });
            this.view.attach(w);
            this.weapons[id] = w;
        }
    },

    rebuild() {
        if (!this.current) {
            return;
        }
        const ammo = {};
        for (const id in this.weapons) {
            ammo[id] = this.weapons[id].ammo;
            this.weapons[id].dispose();
        }
        const id = this.current.id;
        this.current = null;
        this.buildWeapons();
        this.setupMuzzleLights();
        for (const k in ammo) {
            this.weapons[k].ammo = ammo[k];
            this.weapons[k].reloadFrom = ammo[k];
        }
        this.select(id);
    },

    // `quiet`: without the draw sound.
    select(id, quiet) {
        if (this.current && this.current.id === id) {
            return;
        }
        if (this.current) {
            camera.remove(this.current.root);
            this.current.setTrigger(false);
            this.current.setAlt(false);
            this.current.clearEffects();
            this.current.setHands(null);
        }
        this.current = this.weapons[id];
        if (!quiet) {
            Sfx.clip('weapon-draw', null, { gain: CONFIG.sfx.weapons.own * 0.7 });
        }
        camera.add(this.current.root);
        this.current.setHands(this.hands);
        this.current.equip();
        if (this.firing && !Twists.spinning) {
            this.current.setTrigger(true);
        }
        this.updateHud();
    },

    // The room twist's cards have stopped: attack buttons still held start now.
    resume() {
        if (Game.state !== 'playing' || Players.local.down) {
            return;
        }
        if (this.firing) {
            this.current.setTrigger(true);
        }
        if (Keys.held('alt')) {
            this.current.setAlt(true);
        }
    },

    reset() {
        const w = this.current;
        this.firing = false;
        w.setTrigger(false);
        w.setAlt(false);
        w.clearEffects();
        w.equip();
        this.scope.update(w, camera, CONFIG.fov);
        this.updateHud();
    },

    update(dt) {
        Loadout.check();
        const speed = Math.hypot(Player.vel.x, Player.vel.z);
        const moving = Keys.held('forward') || Keys.held('back') || Keys.held('left') || Keys.held('right');
        this.current.update(dt, {
            speed,
            sprinting: Keys.held('sprint') && moving && speed > CONFIG.walk + 0.5,
            grounded: Player.onGround
        });
        const m = this.current.def.move && Loadout.armed() ? this.current.def.move(this.current) : null;
        // Run items: move speed and fire rate for the held weapon (1 with no items).
        Player.moveScale = (m ? m.scale : 1) * Items.mod('speed', this.current.id) * Twists.moveScale();
        this.current.rateScale = Items.mod('rate', this.current.id) * Twists.rateScale();
        this.current.endless = Twists.is('endless');
        Player.noJump = !!(m && m.noJump);
        const z = this.scope.update(this.current, camera, CONFIG.fov + Magic.stretch());
        const cross = this.cross;
        if (cross) {
            const hide = z > 0.6 || Players.local.down;
            if (cross.hidden !== hide) {
                cross.hidden = hide;
            }
        }
        this.syncMuzzleLights();
        this.updateHud();
    },

    // Muzzle flash lights. A fixed number of point lights stays on the camera whatever gun is held
    // (pistols have two flashes, the spear and hammer none), so switching guns or scoping in never
    // changes the scene's light count. Each frame they copy the held gun's flash lights. Only with
    // Lighting on High, as before.
    setupMuzzleLights() {
        for (const l of this.muzzleLights || []) {
            camera.remove(l);
            l.dispose();
        }
        this.muzzleLights = [];
        if (DETAIL.lighting !== 'high') {
            return;
        }
        let n = 0;
        for (const id in this.weapons) {
            n = Math.max(n, (this.weapons[id].parts.flashes || []).length);
        }
        for (let i = 0; i < n; i++) {
            const l = new THREE.PointLight(0xffffff, 0, 2.5, 2);
            l.layers.enable(0);
            l.layers.enable(this.view.layer);
            camera.add(l);
            this.muzzleLights.push(l);
        }
    },

    syncMuzzleLights() {
        const w = this.current;
        const flashes = w.parts.flashes || [];
        // Hidden gun (scoped in): no flash light, as when the light lived inside the gun.
        const shown = w.root.visible && w.root.parent === camera;
        for (let i = 0; i < this.muzzleLights.length; i++) {
            const slot = this.muzzleLights[i];
            const f = flashes[i];
            if (!shown || !f || !(f.light.intensity > 0)) {
                slot.intensity = 0;
                continue;
            }
            f.group.getWorldPosition(slot.position);
            camera.worldToLocal(slot.position);
            slot.color.copy(f.light.color);
            slot.distance = f.light.distance;
            slot.decay = f.light.decay;
            slot.intensity = f.light.intensity;
        }
    },

    render() {
        // The boss intro camera: the gun (a child of the camera) is hidden for the whole frame.
        const cine = BossCam.active && this.current ? this.current.root : null;
        const shown = cine ? cine.visible : true;
        if (cine) {
            cine.visible = false;
        }
        renderer.render(scene, camera);
        Perf.pass();
        if (!Players.local.down && !cine && Loadout.armed()) {
            // Nothing in the room is on the gun's layer: hidden, the renderer need not walk through it again.
            const room = Game.room.group;
            room.visible = false;
            this.view.render(renderer, scene);
            room.visible = true;
            Perf.pass();
        }
        if (cine) {
            cine.visible = shown;
        }
    },

    trace(origin, dir, range) {
        const room = typeof Game !== 'undefined' && Game.room;
        if (!room) {
            return null;
        }
        this.ray.set(origin, dir);
        this.ray.far = range;
        const hit = Twists.fatHit(origin, dir, range, this.ray.intersectObject(room.group, true)[0]);
        if (!hit) {
            return null;
        }
        const normal = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : dir.clone().negate();
        return { point: hit.point, normal, object: hit.object, distance: hit.distance };
    },

    shoot(shot) {
        shot.by = Players.local;
        shot.damage *= Items.mod('damage', shot.weapon);
        if (Settings.god()) {
            shot.damage = CONFIG.god.damage;
        }
        Twists.onMyShot(shot);
        if (this.onLocalShot && shot.dirs.length) {
            this.onLocalShot(shot);
        }
        if (this.onFire && shot.dirs.length) {
            this.onFire(shot);
        }
        if (!this.onHit || !shot.hits) {
            return;
        }
        shot.hits.forEach(hit => {
            if (hit) {
                this.onHit(hit, shot);
            }
        });
        if (this.onShotEnd) {
            this.onShotEnd(shot);
        }
    },

    makeHud() {
        const hud = document.getElementById('hud');
        const el = document.createElement('div');
        el.style.cssText = 'position:fixed;right:16px;bottom:14px;text-align:right;color:var(--hud-text);font:600 .875rem var(--hud-font);' +
            'letter-spacing:.03em;text-shadow:var(--hud-shadow)';
        const shield = '<svg data-g viewBox="0 0 16 18" style="width:13px;height:15px;vertical-align:-2px;margin-right:5px;display:none">' +
            '<path d="M8 1 L15 4 V9 C15 13 12 16 8 17 C4 16 1 13 1 9 V4 Z" fill="#9fc3d8" fill-opacity=".35" stroke="#cfe6f2" stroke-width="1.6" stroke-linejoin="round"/></svg>';
        el.innerHTML = '<div data-w class="wRow"></div><div data-n style="opacity:.8"></div><div><span data-a style="font-size:1.875rem;font-weight:700"></span> ' + shield + '<span data-m style="opacity:.6"></span></div>' +
            '<div style="height:3px;background:#fff3;margin-top:4px"><i data-r style="display:block;height:100%;width:0"></i></div>';
        (hud || document.body).appendChild(el);
        this.hudEl = el;
        this.hud = {
            row: el.querySelector('[data-w]'),
            name: el.querySelector('[data-n]'),
            ammo: el.querySelector('[data-a]'),
            mag: el.querySelector('[data-m]'),
            guard: el.querySelector('[data-g]'),
            bar: el.querySelector('[data-r]')
        };
    },

    updateHud() {
        const w = this.current;
        if (!this.hud || !w) {
            return;
        }
        // Every write is skipped when nothing changed: setting text forces the page to lay out again.
        const h = this.hud;
        const put = (key, el, value) => {
            if (h['_' + key] !== value) {
                h['_' + key] = value;
                el.textContent = value;
            }
        };
        const display = (Players.local && Players.local.down) || !Loadout.armed() ? 'none' : '';
        if (h._display !== display) {
            h._display = display;
            this.hudEl.style.display = display;
        }
        Loadout.drawRow(h.row);
        put('name', h.name, w.name + (w.def.altName ? '  ·  RMB ' + w.def.altName : ''));
        put('ammo', h.ammo, w.noAmmo ? '' : w.endless ? '\u221e' : String(w.ammo));
        put('mag', h.mag, w.noAmmo ? (w.def.status ? w.def.status(w) : '') : '/ ' + w.stats.mag);
        const guard = !!(w.def.damageTaken && w.def.damageTaken(w) < 1);
        if (guard !== h.guardShown) {
            h.guardShown = guard;
            h.guard.style.display = guard ? 'inline' : 'none';
        }
        const charge = w.def.meter ? w.def.meter(w) : w.state === 'charge' ? w.data.charge : 0;
        const width = (Math.max(w.reloadProgress, charge) * 100).toFixed(1) + '%';
        if (h._width !== width) {
            h._width = width;
            h.bar.style.width = width;
        }
        if (h._color !== w.def.color) {
            h._color = w.def.color;
            h.bar.style.background = '#' + new THREE.Color(w.def.color).getHexString();
        }
    }
};
