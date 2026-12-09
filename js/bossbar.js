// Souls-style boss HUD: a long thin health bar at the bottom of the screen with the boss's name in
// Grenze Gotisch above it, a pale trail that shows the health just lost (it holds, then drains), the
// local player's damage added up on the right, phase notches, a phase name under the bar, a green
// edge while the boss regenerates, the title card when the boss wakes (letters stamped in, two
// flashes, a subtitle, then it slides into the bar) and the victory text. Generic: any enemy with
// `hp` / `maxHp` can have it. Styles in css/hud.css (`--boss-*`). Shown on every client from the
// enemy's own replicated state; `Game.unloadRoom` hides it.
const BossBar = {
    enemy: null,
    el: null,
    shownK: 0,      // bar fill-in after the title card, 0..1
    trail: 1,
    trailHold: 0,
    last: 1,
    dmg: 0,
    dmgT: 0,
    phaseT: 0,
    title: null,    // { t } while the title card plays
    winT: 0,

    init() {
        if (this.el) {
            return;
        }
        const hud = document.getElementById('hud');
        const bar = document.createElement('div');
        bar.id = 'bossBar';
        bar.hidden = true;
        bar.innerHTML = '<div class="bb-top"><span class="bb-name"></span><span class="bb-dmg"></span></div>' +
            '<div class="bb-frame"><div class="bb-trail"></div><div class="bb-fill"></div><div class="bb-notches"></div></div>' +
            '<div class="bb-phase"></div>';
        const title = document.createElement('div');
        title.id = 'bossTitle';
        title.hidden = true;
        title.innerHTML = '<div class="bt-name"></div><div class="bt-sub"></div>';
        const win = document.createElement('div');
        win.id = 'bossWin';
        win.hidden = true;
        hud.append(bar, title, win);
        const q = (root, s) => root.querySelector(s);
        this.el = {
            bar, title, win,
            name: q(bar, '.bb-name'), dmg: q(bar, '.bb-dmg'), trail: q(bar, '.bb-trail'), fill: q(bar, '.bb-fill'),
            notches: q(bar, '.bb-notches'), phase: q(bar, '.bb-phase'),
            tName: q(title, '.bt-name'), tSub: q(title, '.bt-sub')
        };
    },

    // The stamped title card: `keep` leaves the bar up (a phase card), `tone` colours it (css).
    card(name, sub, keep, tone) {
        const E = this.el;
        E.tName.innerHTML = Array.from(name.toUpperCase()).map((c, i) =>
            c === ' ' ? '<span class="sp"> </span>' : `<span style="animation-delay:${(0.06 * i).toFixed(2)}s">${c}</span>`).join('');
        E.tSub.textContent = sub || '';
        E.title.classList.remove('flash', 'out', 'sub');
        E.title.classList.toggle('phase', !!keep);
        E.title.dataset.tone = tone || '';
        E.title.hidden = false;
        this.title = { t: 0, n: name.length, keep: !!keep };
    },

    // A phase change: its own title card over the bar and the bar flashing.
    stamp(name, sub, tone) {
        if (!this.el || !this.enemy) {
            return;
        }
        this.card(name, sub, true, tone);
        this.phase(name);
    },

    // o: { name, subtitle, notches: [share...], title: true to play the title card first }
    show(enemy, o) {
        this.init();
        const E = this.el;
        this.enemy = enemy;
        this.name = o.name;
        E.name.textContent = o.name;
        E.notches.innerHTML = (o.notches || []).map(p => `<i style="left:${(p * 100).toFixed(1)}%"></i>`).join('');
        E.phase.textContent = '';
        E.phase.classList.remove('on');
        E.bar.classList.remove('regen', 'flash', 'gone');
        E.win.hidden = true;
        this.winT = 0;
        this.dmg = 0;
        this.dmgT = 0;
        E.dmg.textContent = '';
        const k = enemy.maxHp ? enemy.hp / enemy.maxHp : 1;
        this.trail = this.last = k;
        this.trailHold = 0;
        if (o.title) {
            this.card(o.name, o.subtitle, false, '');
            this.shownK = 0;
            E.bar.hidden = true;
        } else {
            this.title = null;
            E.title.hidden = true;
            this.shownK = 1;
            E.bar.hidden = false;
        }
    },

    // The local player's hits on the boss, added up while they keep hitting.
    hit(id, amount) {
        if (this.enemy && this.enemy.id === id && amount > 0) {
            this.dmg += amount;
            this.dmgT = 2;
        }
    },

    phase(name) {
        if (!this.el || !this.enemy) {
            return;
        }
        const E = this.el;
        E.phase.textContent = name;
        E.phase.classList.remove('on');
        void E.phase.offsetWidth;
        E.phase.classList.add('on');
        E.bar.classList.remove('flash');
        void E.bar.offsetWidth;
        E.bar.classList.add('flash');
        this.phaseT = 2.8;
    },

    regen(on) {
        if (this.el) {
            this.el.bar.classList.toggle('regen', !!on);
        }
    },

    victory(text) {
        this.init();
        const E = this.el;
        E.win.textContent = text;
        E.win.hidden = false;
        E.win.classList.remove('on');
        void E.win.offsetWidth;
        E.win.classList.add('on');
        E.bar.classList.add('gone');
        E.title.hidden = true;
        this.title = null;
        this.winT = 5;
    },

    hide(now) {
        if (!this.el) {
            return;
        }
        this.enemy = null;
        this.title = null;
        this.el.bar.hidden = true;
        this.el.title.hidden = true;
        if (now) {
            this.el.win.hidden = true;
            this.winT = 0;
        }
    },

    update(dt) {
        if (!this.el) {
            return;
        }
        const E = this.el;
        if (this.winT > 0) {
            this.winT -= dt;
            if (this.winT <= 0) {
                E.win.hidden = true;
                E.bar.hidden = true;
                this.enemy = null;
            }
        }
        const e = this.enemy;
        if (!e) {
            return;
        }
        // Only for players in the boss's room (a co-op host waiting on the map is not).
        const here = Game.present && !!Game.room;
        if (this.title) {
            const T = this.title;
            T.t += dt;
            const lettersDone = 0.06 * T.n + 0.45;
            if (T.t > lettersDone && !E.title.classList.contains('flash')) {
                E.title.classList.add('flash', 'sub');
            }
            if (T.t > lettersDone + 1.9 && !E.title.classList.contains('out')) {
                E.title.classList.add('out');
            }
            if (T.t > lettersDone + 2.4) {
                E.title.hidden = true;
                this.title = null;
                E.bar.hidden = !here;
            }
            E.title.style.visibility = here ? '' : 'hidden';
            if (!T.keep) {
                return;
            }
        }
        if (this.winT > 0) {
            return;
        }
        E.bar.hidden = !here;
        this.shownK = Math.min(1, this.shownK + dt);
        const k = Math.max(0, Math.min(1, e.maxHp ? e.hp / e.maxHp : 0));
        if (k < this.last - 1e-4) {
            this.trailHold = 0.6;
        }
        this.last = k;
        if (k > this.trail) {
            this.trail = k;
        } else if ((this.trailHold -= dt) <= 0) {
            this.trail = Math.max(k, this.trail - dt * 0.35);
        }
        const fill = k * this.shownK;
        E.fill.style.width = (fill * 100).toFixed(2) + '%';
        E.trail.style.width = (Math.max(fill, this.trail * this.shownK) * 100).toFixed(2) + '%';
        if (this.dmgT > 0) {
            this.dmgT -= dt;
            E.dmg.textContent = Math.round(this.dmg);
            E.dmg.style.opacity = Math.min(1, this.dmgT / 0.4).toFixed(2);
            if (this.dmgT <= 0) {
                this.dmg = 0;
                E.dmg.textContent = '';
            }
        }
        if (this.phaseT > 0 && (this.phaseT -= dt) <= 0) {
            E.phase.classList.remove('on');
        }
    }
};

// The boss intro: a short cinematic camera for the local player (the Hoard King's wake). The
// camera circles the boss and closes in on its face; the player cannot move or shoot meanwhile
// (Game.loop clears Input.keys, Arsenal ignores presses, the gun pass is skipped). Any key or
// click skips it for this player only; the boss's own action runs on its fixed clock anyway.
const BossCam = {
    active: false,
    enemy: null,
    t: 0,
    dur: 5,
    o: null,
    from: new THREE.Vector3(),
    look: new THREE.Vector3(),

    // o: { dur, r0, r1 (orbit radius start / end), h0, h1 (height above its feet), spin (radians
    // round it), eye (look-at height), start (yaw offset from its facing), action (name of the
    // boss's action to take the clock from), shake (t => amount) }
    play(enemy, o) {
        if (this.active || !Game.present || Players.local.dead) {
            return;
        }
        this.enemy = enemy;
        this.o = o;
        this.dur = o.dur;
        this.t = 0;
        this.active = true;
        document.documentElement.classList.add('cinematic');
        if (!this.bound) {
            this.bound = true;
            const skip = () => {
                if (this.active && this.t > 0.4) {
                    this.stop();
                }
            };
            addEventListener('keydown', skip);
            addEventListener('mousedown', skip);
            addEventListener('touchstart', skip);
        }
    },

    stop() {
        this.active = false;
        this.enemy = null;
        document.documentElement.classList.remove('cinematic');
    },

    // Runs after Life.view, right before rendering: puts the camera on its orbit.
    view(dt) {
        if (!this.active) {
            return;
        }
        const e = this.enemy;
        const o = this.o;
        // Follows the boss's own action clock when there is one (`o.action`), so it pauses with the
        // game and stays in step with the animation; otherwise its own clock.
        const a = e && e.action;
        if (o.action && a && a.name === o.action) {
            this.t = a.t;
        } else if (o.action && this.t > 0.3) {
            this.t = this.dur;
        } else {
            this.t += dt;
        }
        if (!e || e.dead || !Game.room || !Game.present || Players.local.down || this.t >= this.dur) {
            this.stop();
            return;
        }
        const u = this.t / this.dur;
        // Fast at first, easing into a slow push on the face.
        const k = 1 - Math.pow(1 - u, 2.2);
        const ang = e.yaw + o.start + o.spin * k;
        const r = o.r0 + (o.r1 - o.r0) * k;
        const h = o.h0 + (o.h1 - o.h0) * k;
        camera.position.set(e.pos.x + Math.sin(ang) * r, e.pos.y + h, e.pos.z + Math.cos(ang) * r);
        this.look.set(e.pos.x, e.pos.y + o.eye, e.pos.z);
        camera.lookAt(this.look);
        // A little shake rides on top (cosmetic).
        const sh = o.shake ? o.shake(this.t) : 0;
        if (sh > 0) {
            camera.rotation.x += (Math.random() - 0.5) * 0.02 * sh;
            camera.rotation.y += (Math.random() - 0.5) * 0.02 * sh;
        }
    }
};
