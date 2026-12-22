// Temporary touch controls for phones and tablets. A floating move stick on the left half, drag
// to look on the right half, and buttons that hold or tap the same actions as their keys
// (`Keys.setVirtual`), so every handler and `Keys.held` check works unchanged.
// On for touch devices with a coarse pointer; `?touch=1` forces it on, `?touch=0` off.
// There is no pointer lock on touch: `Game.lock` starts playing at once and the pause button pauses.
const Mobile = {
    on: false,
    el: null,
    shown: false,
    down: false,
    touches: new Map(),     // touch identifier -> { move(t), end() }
    stick: null,
    mx: 0,
    mz: 0,
    crouch: false,
    mapT: null,
    btns: [],

    // r / b / t: offsets in px from the right, bottom or top edge. hold: action held while the
    // finger is down. toggle: action flipped per tap. tap: function. look: dragging the button
    // also turns the view. always: usable while downed. show: only visible when it returns true.
    layout: [
        { label: 'FIRE', size: 96, r: 24, b: 96, hold: 'fire', look: true },
        { label: 'AIM', size: 64, r: 136, b: 150, hold: 'alt', look: true },
        { label: 'JUMP', size: 64, r: 24, b: 16, hold: 'jump' },
        { label: 'DUCK', size: 56, r: 110, b: 20, toggle: 'crouch' },
        { label: 'RELOAD', size: 56, r: 200, b: 80, hold: 'reload' },
        { label: 'USE', size: 56, r: 212, b: 160, hold: 'interact' },
        { label: 'SWAP', size: 56, r: 40, b: 210, hold: 'nextWeapon' },
        { label: 'DASH', size: 64, r: 120, b: 230, hold: 'dash', show: () => Twists.is('dash') },
        { label: 'II', size: 44, r: 10, t: 10, tap: () => Mobile.pause(), always: true },
        { label: 'MAP', size: 44, r: 62, t: 10, hold: 'map', always: true },
        { label: 'GO', size: 44, r: 114, t: 10, hold: 'travel', always: true, show: () => !!Coop.deadline },
        { label: 'TEAM', size: 44, r: 166, t: 10, hold: 'party', always: true }
    ],

    detect() {
        const q = new URLSearchParams(location.search).get('touch');
        if (q === '1') {
            return true;
        }
        if (q === '0') {
            return false;
        }
        return navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
    },

    init() {
        this.on = this.detect();
        if (!this.on) {
            return;
        }
        document.body.classList.add('touch');
        this.build();
        const opts = { passive: false };
        addEventListener('touchmove', e => this.moved(e), opts);
        addEventListener('touchend', e => this.ended(e), opts);
        addEventListener('touchcancel', e => this.ended(e), opts);
        this.mapTouch();
        requestAnimationFrame(() => this.tick());
    },

    build() {
        const R = CONFIG.touch.stick;
        const css = document.createElement('style');
        css.textContent = `
            body.touch { overscroll-behavior: none; }
            #touchUi { position: fixed; inset: 0; z-index: 20; pointer-events: none; user-select: none;
                -webkit-user-select: none; -webkit-touch-callout: none; touch-action: none; }
            #touchUi .tzone { position: absolute; top: 0; bottom: 0; pointer-events: auto; touch-action: none; }
            #touchUi .tmove { left: 0; width: 42%; }
            #touchUi .tlook { right: 0; width: 58%; }
            #touchUi .tbtn { position: absolute; pointer-events: auto; touch-action: none; box-sizing: border-box;
                border-radius: 50%; border: 2px solid rgba(255,255,255,.45); background: rgba(0,0,0,.28);
                color: #fff; font: 600 12px sans-serif; display: flex; align-items: center; justify-content: center; }
            #touchUi .tbtn[hidden] { display: none; }
            #touchUi .tbtn.on { background: rgba(255,255,255,.35); }
            #touchUi.down .tbtn:not(.always) { opacity: .25; }
            #touchUi .tbase, #touchUi .tknob { position: absolute; border-radius: 50%; pointer-events: none;
                transform: translate(-50%, -50%); }
            #touchUi .tbase { width: ${R * 2}px; height: ${R * 2}px; border: 2px solid rgba(255,255,255,.35);
                background: rgba(0,0,0,.15); }
            #touchUi .tknob { width: 54px; height: 54px; background: rgba(255,255,255,.4); }
        `;
        document.head.appendChild(css);

        const root = this.el = document.createElement('div');
        root.id = 'touchUi';
        root.hidden = true;
        const zone = (cls, start) => {
            const d = document.createElement('div');
            d.className = 'tzone ' + cls;
            root.appendChild(d);
            this.grab(d, start);
        };
        zone('tmove', t => this.stickStart(t));
        zone('tlook', t => this.lookStart(t));
        this.base = document.createElement('div');
        this.base.className = 'tbase';
        this.knob = document.createElement('div');
        this.knob.className = 'tknob';
        this.base.hidden = this.knob.hidden = true;
        root.append(this.base, this.knob);

        for (const def of this.layout) {
            const b = document.createElement('div');
            b.className = 'tbtn' + (def.always ? ' always' : '');
            b.textContent = def.label;
            const safeR = 'env(safe-area-inset-right, 0px)';
            Object.assign(b.style, {
                width: def.size + 'px',
                height: def.size + 'px',
                right: `calc(${def.r}px + ${safeR})`
            });
            if (def.t !== undefined) {
                b.style.top = def.t + 'px';
            } else {
                b.style.bottom = def.b + 'px';
            }
            root.appendChild(b);
            this.btns.push({ def, el: b });
            this.grab(b, t => this.press(def, b, t));
        }
        document.body.appendChild(root);
    },

    // Routes each new finger on `el` to a handler that receives its moves and its release.
    grab(el, start) {
        el.addEventListener('touchstart', e => {
            e.preventDefault();
            for (const t of e.changedTouches) {
                const h = start(t);
                if (h) {
                    this.touches.set(t.identifier, h);
                }
            }
        }, { passive: false });
    },

    moved(e) {
        for (const t of e.changedTouches) {
            const h = this.touches.get(t.identifier);
            if (h) {
                e.preventDefault();
                h.move(t);
            }
        }
    },

    ended(e) {
        for (const t of e.changedTouches) {
            const h = this.touches.get(t.identifier);
            if (h) {
                e.preventDefault();
                this.touches.delete(t.identifier);
                h.end();
            }
        }
    },

    // A drag that turns the view, starting at touch `t`.
    dragLook(t) {
        let x = t.clientX;
        let y = t.clientY;
        return t2 => {
            this.look(t2.clientX - x, t2.clientY - y);
            x = t2.clientX;
            y = t2.clientY;
        };
    },

    look(dx, dy) {
        if (Game.state !== 'playing') {
            return;
        }
        const k = CONFIG.touch.look;
        Player.look(dx * k, dy * k);
        Arsenal.current.look(dx * k, dy * k);
    },

    lookStart(t) {
        // Spectating: a tap watches the next teammate.
        if (Players.local && Players.local.dead) {
            Life.cycle(1);
            return null;
        }
        return { move: this.dragLook(t), end() {} };
    },

    stickStart(t) {
        if (this.stick || this.down) {
            return null;
        }
        const s = this.stick = { x0: t.clientX, y0: t.clientY };
        this.place(this.base, s.x0, s.y0);
        this.place(this.knob, s.x0, s.y0);
        this.base.hidden = this.knob.hidden = false;
        return {
            move: t2 => {
                const R = CONFIG.touch.stick;
                let dx = (t2.clientX - s.x0) / R;
                let dy = (t2.clientY - s.y0) / R;
                const m = Math.hypot(dx, dy);
                if (m > 1) {
                    dx /= m;
                    dy /= m;
                }
                this.mx = dx;
                this.mz = -dy;
                this.place(this.knob, s.x0 + dx * R, s.y0 + dy * R);
            },
            end: () => this.stickEnd()
        };
    },

    stickEnd() {
        this.stick = null;
        this.mx = this.mz = 0;
        this.base.hidden = this.knob.hidden = true;
    },

    place(el, x, y) {
        el.style.left = x + 'px';
        el.style.top = y + 'px';
    },

    // The analog move input for `Player.update`: null when the stick is idle.
    axis() {
        if (!this.stick || this.down) {
            return null;
        }
        const push = Math.min(1, Math.hypot(this.mx, this.mz));
        if (push < CONFIG.touch.dead) {
            return null;
        }
        return { fwd: this.mz, str: this.mx, push };
    },

    press(def, el, t) {
        if (this.down && !def.always) {
            return null;
        }
        if (def.tap) {
            def.tap();
            return null;
        }
        if (def.toggle) {
            this.crouch = !this.crouch;
            el.classList.toggle('on', this.crouch);
            Keys.setVirtual(def.toggle, this.crouch);
            return null;
        }
        el.classList.add('on');
        Keys.setVirtual(def.hold, true);
        const look = def.look ? this.dragLook(t) : null;
        return {
            move: t2 => look && look(t2),
            end: () => {
                el.classList.remove('on');
                Keys.setVirtual(def.hold, false);
            }
        };
    },

    // Lets go of everything: on leaving play, on pause and on going down.
    releaseAll() {
        this.touches.clear();
        this.stickEnd();
        this.crouch = false;
        for (const b of this.btns) {
            b.el.classList.remove('on');
        }
        Keys.releaseVirtual();
    },

    pause() {
        this.releaseAll();
        Game.setState('paused');
    },

    // Called by `Game.lock` (a tap on a menu button): fullscreen and landscape where allowed.
    fullscreen() {
        const d = document.documentElement;
        if (document.fullscreenElement || !d.requestFullscreen) {
            return;
        }
        d.requestFullscreen({ navigationUI: 'hide' }).then(() => {
            if (screen.orientation && screen.orientation.lock) {
                screen.orientation.lock('landscape').catch(() => {});
            }
        }).catch(() => {});
    },

    // The run map is driven by mouse events: turn a one-finger drag or tap into them.
    mapTouch() {
        const c = MapView.canvas;
        if (!c) {
            return;
        }
        const send = (type, t) => (type === 'mousedown' ? c : window).dispatchEvent(
            new MouseEvent(type, { clientX: t.clientX, clientY: t.clientY, bubbles: true }));
        const find = e => [...e.changedTouches].find(t => t.identifier === this.mapT);
        const opts = { passive: false };
        c.addEventListener('touchstart', e => {
            e.preventDefault();
            if (this.mapT === null) {
                const t = e.changedTouches[0];
                this.mapT = t.identifier;
                send('mousedown', t);
            }
        }, opts);
        c.addEventListener('touchmove', e => {
            const t = find(e);
            if (t) {
                e.preventDefault();
                send('mousemove', t);
            }
        }, opts);
        for (const type of ['touchend', 'touchcancel']) {
            c.addEventListener(type, e => {
                const t = find(e);
                if (t) {
                    e.preventDefault();
                    this.mapT = null;
                    send('mouseup', t);
                }
            }, opts);
        }
    },

    tick() {
        requestAnimationFrame(() => this.tick());
        const show = Game.state === 'playing';
        if (show !== this.shown) {
            this.shown = show;
            this.el.hidden = !show;
            if (!show) {
                this.releaseAll();
            }
        }
        if (!show) {
            return;
        }
        const L = Players.local;
        const down = !!(L && L.down);
        if (down !== this.down) {
            this.down = down;
            this.el.classList.toggle('down', down);
            if (down) {
                this.releaseAll();
            }
        }
        for (const b of this.btns) {
            if (b.def.show) {
                b.el.hidden = !b.def.show();
            }
        }
        // Direction and sprint as virtual keys too, for code that only asks whether you move.
        const a = this.axis();
        Keys.setVirtual('forward', !!a && a.fwd > 0.3);
        Keys.setVirtual('back', !!a && a.fwd < -0.3);
        Keys.setVirtual('left', !!a && a.str < -0.3);
        Keys.setVirtual('right', !!a && a.str > 0.3);
        Keys.setVirtual('sprint', !!a && a.push >= CONFIG.touch.sprint && a.fwd > 0.5);
    }
};
