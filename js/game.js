const Game = {
    state: 'menu',
    room: null,
    def: null,
    optionsBack: 'menu',
    roomKey: '',
    present: false,
    liveStates: { paused: true, options: true, mapview: true, entering: true, map: true, inventory: true, board: true },
    el: {},

    init() {
        for (const id of ['mainMenu', 'multiMenu', 'hostMenu', 'joinMenu', 'lobbyMenu', 'profileMenu', 'optionsMenu', 'pauseMenu', 'mapScreen', 'boardScreen', 'invScreen', 'endScreen', 'deadScreen', 'deadInfo', 'creditsScreen', 'leaderMenu', 'quitScreen', 'hud', 'tip', 'mapBackBtn', 'stageLabel', 'warn', 'pauseTitle', 'pauseNote']) {
            this.el[id] = document.getElementById(id);
        }
        Input.init();
        Keys.init();
        Settings.init();
        Profile.init();
        Leaderboard.init();
        Net.init();
        Lobby.init();
        Coop.init();
        PartyBoard.init();
        Inventory.init();
        Board.init();
        Spores.init();
        Levels.init();
        Shop.init();
        UniqueRoom.init();
        Hollow.init();
        Loadout.init();
        Twists.init();
        DevTwists.init();
        Arsenal.init();
        Vitals.init();
        Players.init();
        Enemies.init();
        Turrets.init();
        Magic.init();
        MapView.init();
        Life.init();
        Mobile.init();
        Loading.init();
        Intro.init();
        Menus.init();
        DevArena.initMenu();

        const on = (id, fn) => document.getElementById(id).addEventListener('click', fn);
        on('singleBtn', () => this.startRun());
        Threat.initHud();
        Threat.picker(document.getElementById('menuDiff'),
            () => Threat.valid(Settings.values.difficulty), d => Settings.set('difficulty', d));
        on('multiBtn', () => Lobby.openMulti());
        on('profileBtn', () => Profile.open());
        on('profileBackBtn', () => this.setState('menu'));
        on('leaderBtn', () => Leaderboard.open());
        on('leaderBackBtn', () => this.setState('menu'));
        on('optionsBtn', () => this.openOptions('menu'));
        on('creditsBtn', () => this.setState('credits'));
        on('creditsBackBtn', () => this.setState('menu'));
        on('quitBtn', () => this.quit());
        on('resumeBtn', () => this.lock());
        on('pauseOptionsBtn', () => this.openOptions('paused'));
        on('abandonBtn', () => this.toMenu());
        on('optionsBackBtn', () => this.setState(this.optionsBack));
        on('endMenuBtn', () => this.toMenu());
        on('deadMenuBtn', () => this.toMenu());
        on('quitBackBtn', () => this.setState('menu'));
        on('mapBackBtn', () => this.closeBrowse());

        addEventListener('keydown', e => {
            if (e.code === 'Escape') {
                this.pause();
            }
        });
        Keys.onPress('pause', e => {
            if (e.repeat) {
                return;
            }
            if (this.state === 'paused') {
                this.lock();
            } else {
                this.pause();
            }
        });
        Keys.onPress('map', e => {
            if (e.repeat) {
                return;
            }
            if (this.state === 'playing') {
                this.browseMap();
            } else if (this.state === 'mapview') {
                this.closeBrowse();
            }
        });
        Keys.onPress('interact', () => {
            if (this.state === 'playing' && this.room.door && this.room.door.near(Player.pos) &&
                !Players.local.down && !Life.claimsE()) {
                this.room.door.open();
            }
        });
        document.addEventListener('pointerlockchange', () => {
            if (document.pointerLockElement === renderer.domElement) {
                Input.resetLook();
                if (!Loading.active) {
                    this.setState('playing');
                }
            } else if (this.state === 'playing') {
                this.setState('paused');
            }
        });
        document.addEventListener('pointerlockerror', () => {
            if (Loading.active) {
                return;
            }
            this.setState('paused');
            this.el.warn.hidden = false;
        });
        document.addEventListener('mousemove', e => {
            if (this.state !== 'playing') {
                return;
            }
            const d = Input.lookDelta(e);
            if (d) {
                Player.look(d.x, d.y);
                Arsenal.current.look(d.x, d.y);
            }
        });

        this.setState('menu');
        this.last = performance.now();
        requestAnimationFrame(t => this.loop(t));
    },

    setState(s) {
        const prev = this.state;
        this.state = s;
        const screens = {
            menu: 'mainMenu',
            multi: 'multiMenu',
            host: 'hostMenu',
            join: 'joinMenu',
            lobby: 'lobbyMenu',
            profile: 'profileMenu',
            options: 'optionsMenu',
            paused: 'pauseMenu',
            map: 'mapScreen',
            mapview: 'mapScreen',
            board: 'boardScreen',
            inventory: 'invScreen',
            complete: 'endScreen',
            dead: 'deadScreen',
            credits: 'creditsScreen',
            leaderboard: 'leaderMenu',
            quit: 'quitScreen'
        };
        for (const id of new Set(Object.values(screens))) {
            this.el[id].hidden = id !== screens[s];
        }
        this.el.mapBackBtn.hidden = s !== 'mapview';
        this.el.hud.hidden = s !== 'playing';
        this.el.warn.hidden = true;
        this.el.pauseTitle.textContent = Coop.running ? 'Menu' : 'Paused';
        this.el.pauseNote.hidden = !Coop.running;
        Menus.onState(prev, s);
    },

    openOptions(back) {
        this.optionsBack = back;
        this.setState('options');
    },

    // Esc and the `pause` key. Letting the mouse go is what pauses (`pointerlockchange`); fullscreen stays.
    pause() {
        if (this.state !== 'playing') {
            return;
        }
        if (document.pointerLockElement) {
            document.exitPointerLock();
        } else {
            this.setState('paused');
        }
    },

    lock() {
        // Touch has no pointer lock: start playing straight away.
        if (Mobile.on) {
            Mobile.fullscreen();
            Input.resetLook();
            this.setState('playing');
            return;
        }
        this.requestLock();
    },

    requestLock() {
        const el = renderer.domElement;
        // Fullscreen goes after the lock: it uses up the click that both of them need.
        const full = () => Settings.restoreFullscreen();
        let req;
        try {
            req = el.requestPointerLock({ unadjustedMovement: true });
        } catch (err) {
            el.requestPointerLock();
            full();
            return;
        }
        if (req && req.then) {
            req.then(full, err => {
                if (err && err.name === 'NotSupportedError') {
                    el.requestPointerLock();
                }
                full();
            });
        } else {
            full();
        }
    },

    // `difficulty`: the co-op vote's result; singleplayer uses the main menu's pick.
    startRun(seed, difficulty) {
        this.unloadRoom();
        Items.party = {};
        Board.reset();
        Spores.reset();
        Levels.reset();
        Shop.reset();
        UniqueRoom.reset();
        Hollow.reset();
        Twists.reset();
        Items.clear();
        Threat.start(difficulty || Settings.values.difficulty);
        Vitals.reset();
        Life.reset();
        if (seed === undefined && Settings.values.devMode) {
            // The dev start picked beside the menu's DEV button, else the typed run seed.
            seed = DevArena.startSeed();
            if (seed === undefined) {
                seed = Rng.parse(document.getElementById('setSeed').value);
            }
        }
        Rng.start(seed === undefined || seed === null ? Rng.fresh() : seed);
        RunStats.start(Rng.seed);
        Rng.use('map');
        // The one-room DEV starts come with every weapon.
        let all = true;
        if (DevArena.is(Rng.seed)) {
            RunMap.single('devarena');
        } else if (DevArena.isItems(Rng.seed)) {
            RunMap.single('devitems');
        } else if (DevArena.isUnique(Rng.seed)) {
            RunMap.single('unique');
        } else if (DevArena.isTreasure(Rng.seed)) {
            RunMap.single('treasure');
        } else if (DevArena.isTwists(Rng.seed)) {
            RunMap.single('devtwists');
        } else if (Events.fromSeed(Rng.seed)) {
            RunMap.single('event');
        } else {
            all = false;
            if (DevArena.isWeapons(Rng.seed)) {
                RunMap.line(['start', 'elite', 'shop']);
            } else {
                RunMap.generate(CONFIG.stages);
            }
        }
        Loadout.reset(all);
        Hideout.preload();
        Hollow.preload();
        Leaderboard.begin();
        this.openMap();
    },

    openMap() {
        this.setState('map');
        if (document.pointerLockElement) {
            document.exitPointerLock();
        }
        const here = RunMap.current;
        const animate = !here || here.type === 'boss';
        if (Coop.running && Net.isGuest) {
            this.unloadRoom();
            MapView.open({ readOnly: true, info: Coop.WAIT_TEXT, animate });
        } else if (Coop.running) {
            MapView.open({ onPick: node => Coop.hostPick(node), animate });
        } else {
            this.unloadRoom();
            MapView.open({ onPick: node => this.enterRoom(node), animate });
        }
    },

    browseMap() {
        this.setState('mapview');
        document.exitPointerLock();
        MapView.open({ browse: true });
    },

    closeBrowse() {
        MapView.close();
        this.setState('entering');
        this.lock();
    },

    enterRoom(node, after) {
        this.unloadRoom();
        this.setState('loading');
        if (Mobile.on) {
            Mobile.fullscreen();
        } else if (document.pointerLockElement !== renderer.domElement) {
            this.requestLock();
        }
        Loading.start(node, () => {
            this.buildRoom(node);
            if (after) {
                after();
            }
        });
    },

    buildRoom(node) {
        RunMap.visit(node);
        this.def = Rooms.get(node.type);
        const b = new RoomBuilder();
        const key = node.layer + ':' + node.index;
        Rng.use('room/' + key);
        this.def.build(b, node);
        b.merge();
        this.room = b;
        this.roomKey = key;
        this.present = true;
        Board.roomBuilt(b, this.def);
        Player.reset(b);
        Life.enteredRoom();
        Loadout.enter(node);
        Arsenal.reset();
        Magic.fill();
        Twists.enter(key, node.type);
        Rng.use('spawn/' + key);
        Rng.think('ai/' + key);
        if (Coop.running && Net.isGuest) {
            Enemies.loadPuppets(b);
            Coop.askEnemies();
        } else {
            Enemies.load(b);
        }
        Twists.loaded();
        scene.background = new THREE.Color(b.background);
        scene.fog = b.fog;
        // The stage number is on the run clock (js/threat.js).
        this.el.stageLabel.textContent = (b.event ? Events.get(b.event).name : this.def.name) +
            (Settings.values.devMode ? ` - seed ${Rng.seed}` : '');
    },

    roomReady() {
        if (document.pointerLockElement === renderer.domElement) {
            Input.resetLook();
            this.setState('playing');
        } else {
            this.setState('entering');
            this.lock();
        }
    },

    unloadRoom() {
        Loading.cancel();
        BossBar.hide(true);
        BossCam.stop();
        Sfx.stopMusic(1.5);
        Enemies.clear();
        Turrets.clear();
        Magic.reset();
        Twists.leave();
        GroundFX.clear();
        this.roomKey = '';
        this.present = false;
        if (this.room) {
            this.room.dispose();
            this.room = null;
            this.def = null;
        }
    },

    leaveRoom() {
        // The event board first (a cleared combat or elite room), then on as before.
        if (Board.active) {
            return;
        }
        if (Board.owed()) {
            Board.open(() => this.leaveRoom());
            return;
        }
        if (Coop.running) {
            Coop.atDoor();
            return;
        }
        if (RunMap.current.next.length) {
            this.openMap();
            return;
        }
        this.finishRun();
    },

    finishRun() {
        MapView.close();
        Board.cancel();
        RunStats.show('end', false);
        this.setState('complete');
        if (document.pointerLockElement) {
            document.exitPointerLock();
        }
        this.unloadRoom();
    },

    toMenu() {
        MapView.close();
        Board.cancel();
        Threat.paintTier(0);
        Coop.end();
        if (Net.active) {
            Net.leave();
        }
        this.unloadRoom();
        this.setState('menu');
    },

    die() {
        const node = RunMap.current;
        const who = Coop.running ? 'The party was consumed' : 'Consumed';
        this.el.deadInfo.textContent = node ? `${who} on stage ${node.layer + 1} of ${RunMap.layers.length}.` : '';
        MapView.close();
        Board.cancel();
        RunStats.show('dead', true);
        Sfx.stopMusic(2);
        this.setState('dead');
        document.exitPointerLock();
        this.unloadRoom();
    },

    quit() {
        window.close();
        this.setState('quit');
    },

    updateRoom(dt) {
        if (this.def.update) {
            this.def.update(dt, this.room);
        }
        const door = this.room.door;
        if (!door) {
            return;
        }
        door.update(dt);
        if (!this.present || Players.local.down) {
            if (!this.el.tip.hidden) {
                this.el.tip.hidden = true;
            }
            return;
        }
        const noTip = door.isOpen || !door.near(Player.pos) || Life.claimsE();
        if (this.el.tip.hidden !== noTip) {
            this.el.tip.hidden = noTip;
        }
        // A sealed combat or elite room says how many enemies are left.
        const n = Board.left;
        const sealed = !door.locked ? '' : this.def.sealed ? `Sealed - ${n} ${n === 1 ? 'enemy' : 'enemies'} left` :
            this.def.lockText ? this.def.lockText() : 'Sealed';
        if (!this.el.tip.hidden && sealed !== this.tipSealed) {
            this.tipSealed = sealed;
            this.el.tip.dataset.sealed = sealed;
            this.el.tip.classList.toggle('sealed', !!sealed);
        }
        if (door.passed(Player.pos)) {
            this.leaveRoom();
        }
    },

    loop(now) {
        // Ask for the next frame first: an error thrown later in this frame then costs one frame
        // (and shows in the console) instead of stopping the loop and freezing the game.
        requestAnimationFrame(t => this.loop(t));
        const start = performance.now();
        const interval = now - this.last;
        const dt = Math.min(interval / 1000, 0.05);
        this.last = now;
        const coop = Coop.running;
        if (this.room && (this.state === 'playing' || (coop && this.liveStates[this.state]))) {
            if (this.state !== 'playing') {
                Input.keys = {};
            }
            // While a room twist's cards slide the player and the enemy side run in slow motion.
            Twists.update(dt);
            const slow = Twists.enemyClock();
            if (this.present && !Players.local.dead) {
                if (Players.local.down || BossCam.active) {
                    Input.keys = {};
                }
                Player.update(dt * Twists.playerClock());
            }
            Players.update(dt);
            if (!Loading.holds()) {
                Enemies.update(dt * slow);
                Turrets.update(dt);
                Threat.tick(dt * slow);
            }
            Threat.updateHud(dt);
            Board.update(dt);
            this.updateRoom(dt);
            Arsenal.update(dt);
            Magic.update(dt);
            GroundFX.update(dt);
            Vitals.update(dt);
            Life.update(dt);
        }
        if (coop) {
            Coop.frame(interval / 1000);
        }
        Loading.update(dt);
        Board.frame();
        Inventory.frame();
        Levels.frame(dt);
        if (this.room && this.state !== 'mapview' && this.state !== 'map') {
            Life.view(dt);
            BossCam.view(dt);
            DamageNumbers.update(dt);
            BossBar.update(dt);
            Arsenal.render();
        }
        PartyBoard.update(interval / 1000);
        Perf.frame(interval, performance.now() - start);
    }
};

Game.init();
