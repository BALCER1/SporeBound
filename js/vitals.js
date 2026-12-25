const Vitals = {
    max: 100,
    hp: 100,
    dead: false,
    flash: 0,
    marks: [],
    el: {},

    init() {
        const hud = document.getElementById('hud');
        const bar = document.createElement('div');
        bar.style.cssText = 'position:fixed;left:16px;bottom:16px;width:13.75rem;color:var(--hud-text);font:600 .8125rem var(--hud-font);' +
            'letter-spacing:.03em;text-shadow:var(--hud-shadow)';
        bar.innerHTML = '<div style="display:flex;justify-content:space-between;margin-bottom:4px"><span>HP</span><span data-v></span></div>' +
            '<div style="height:.5rem;background:rgba(10,13,20,.55);border:1px solid var(--hud-line);border-radius:2px;overflow:hidden">' +
            '<i data-b style="display:block;height:100%;width:100%;background:var(--hud-hp);transition:width .12s"></i></div>';
        hud.appendChild(bar);
        this.el.value = bar.querySelector('[data-v]');
        this.el.bar = bar.querySelector('[data-b]');

        const vig = document.createElement('div');
        vig.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 45%,rgba(190,10,30,.85) 100%)';
        hud.appendChild(vig);
        this.el.vig = vig;

        // Hits softened by a guard (the hammer) flash steel-blue instead of the full red.
        const guard = document.createElement('div');
        guard.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 50%,rgba(120,170,205,.7) 100%)';
        hud.appendChild(guard);
        this.el.guard = guard;

        const glow = document.createElement('div');
        glow.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 55%,rgba(120,230,140,.45) 100%)';
        hud.appendChild(glow);
        this.el.glow = glow;

        // Slowed (`Player.slowT`, an enemy's slime): green drips at the screen edge and a tag by the HP bar.
        const slime = document.createElement('div');
        slime.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;' +
            'background:radial-gradient(ellipse 120% 70% at 50% 0%,transparent 58%,rgba(70,230,90,.55) 100%),radial-gradient(ellipse at center,transparent 60%,rgba(40,170,60,.45) 100%)';
        hud.appendChild(slime);
        this.el.slime = slime;
        const tag = document.createElement('span');
        tag.textContent = 'SLOWED';
        tag.style.cssText = 'display:none;margin-left:8px;color:var(--dmg-flesh);letter-spacing:.06em';
        bar.firstChild.firstChild.appendChild(tag);
        this.el.slowTag = tag;

        const ring = document.createElement('div');
        ring.style.cssText = 'position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none';
        hud.appendChild(ring);
        this.el.ring = ring;
        this.draw();
    },

    reset() {
        this.hp = this.max;
        this.dead = false;
        this.flash = 0;
        this.guardFlash = 0;
        for (const m of this.marks) {
            m.el.remove();
        }
        this.marks.length = 0;
        this.draw();
    },

    hurt(n, from, reduced) {
        if (this.dead) {
            return;
        }
        this.hp = Math.max(0, this.hp - n);
        if (reduced) {
            this.flash = Math.min(1, this.flash + 0.12 + n / 80);
            this.guardFlash = 1;
        } else {
            this.flash = Math.min(1, this.flash + 0.3 + n / 40);
        }
        if (from) {
            this.indicate(from);
        }
        this.draw();
        if (this.hp <= 0) {
            this.dead = true;
        }
    },

    revive(hp) {
        this.hp = Math.max(1, Math.min(this.max, Math.round(hp)));
        this.dead = false;
        this.flash = 0;
        this.draw();
    },

    // `glow` (0..1): how green the screen flashes; small steady healing keeps it faint.
    heal(n, glow = 1) {
        this.hp = Math.min(this.max, this.hp + n);
        this.healGlow = Math.max(this.healGlow || 0, glow);
        this.draw();
    },

    indicate(from) {
        const dx = from.x - Player.pos.x;
        const dz = from.z - Player.pos.z;
        const s = Math.sin(Player.yaw);
        const c = Math.cos(Player.yaw);
        const right = dx * c - dz * s;
        const ahead = -dx * s - dz * c;
        const el = document.createElement('div');
        el.style.cssText = 'position:absolute;left:-14px;top:-150px;width:0;height:0;border-left:14px solid transparent;border-right:14px solid transparent;' +
            'border-bottom:22px solid rgba(255,40,60,.9);transform-origin:14px 150px;filter:drop-shadow(0 0 4px #f00)';
        el.style.transform = `rotate(${Math.atan2(right, ahead)}rad)`;
        this.el.ring.appendChild(el);
        this.marks.push({ el, t: 0.9 });
    },

    update(dt) {
        const god = Settings.god();
        if (god !== this.godShown) {
            this.godShown = god;
            this.draw();
        }
        this.flash = Math.max(0, this.flash - dt * 1.6);
        const spectating = typeof Players !== 'undefined' && Players.local && Players.local.dead;
        const low = this.hp / this.max < 0.3 && !spectating ?0.25 + 0.1 * Math.sin(performance.now() / 160) : 0;
        this.el.vig.style.opacity = Math.max(this.flash, low).toFixed(3);
        this.healGlow = Math.max(0, (this.healGlow || 0) - dt * 1.4);
        this.el.glow.style.opacity = this.healGlow.toFixed(3);
        this.guardFlash = Math.max(0, (this.guardFlash || 0) - dt * 2.6);
        this.el.guard.style.opacity = this.guardFlash.toFixed(3);
        const slowed = Player.slowT > 0;
        const slime = slowed ? Math.min(1, Player.slowT / 0.6) * (0.75 + 0.15 * Math.sin(performance.now() / 260)) : 0;
        if (slime !== this.slimeShown) {
            this.slimeShown = slime;
            this.el.slime.style.opacity = slime.toFixed(3);
        }
        if (slowed !== this.slowShown) {
            this.slowShown = slowed;
            this.el.slowTag.style.display = slowed ? 'inline' : 'none';
        }
        for (let i = this.marks.length - 1; i >= 0; i--) {
            const m = this.marks[i];
            m.t -= dt;
            m.el.style.opacity = Math.max(0, m.t / 0.9).toFixed(3);
            if (m.t <= 0) {
                m.el.remove();
                this.marks.splice(i, 1);
            }
        }
    },

    draw() {
        if (!this.el.bar) {
            return;
        }
        const f = this.hp / this.max;
        this.el.value.textContent = Math.ceil(this.hp) + ' / ' + this.max + (this.godShown ? '  GOD' : '');
        this.el.bar.style.width = (f * 100) + '%';
        this.el.bar.style.background = f < 0.3 ? 'var(--hud-low)' : f < 0.6 ? 'var(--hud-mid)' : 'var(--hud-hp)';
    }
};
