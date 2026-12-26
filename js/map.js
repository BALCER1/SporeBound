const rand = (a, b) => a + Rng.w() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));

const RunMap = {
    GAP: 200,
    HEIGHT: 820,
    layers: [],
    current: null,

    generate(stages) {
        const counts = [1];
        for (let i = 1; i < stages - 1; i++) {
            counts.push(Math.min(randInt(2, 4), counts[i - 1] * 3));
        }
        counts.push(1);

        this.layers = counts.map((n, layer) => {
            const inner = layer > 0 && layer < stages - 1;
            return Array.from({ length: n }, (_, index) => ({
                layer,
                index,
                type: this.pickType(layer, stages),
                arms: layer === CONFIG.loadout.layer,     // clearing it gives a weapon (js/loadout.js)
                next: [],
                visited: false,
                x: layer * this.GAP + (inner ? rand(-25, 25) : 0),
                y: this.HEIGHT * (index + 1) / (n + 1) + (n > 1 ? rand(-30, 30) : 0)
            }));
        });
        for (let i = 0; i < stages - 1; i++) {
            this.connect(this.layers[i], this.layers[i + 1]);
        }
        this.current = null;
    },

    // A one-room map (the DEV seed's test arena).
    single(type) {
        this.line([type]);
    },

    // One room after another, no branches.
    line(types) {
        this.layers = types.map((type, layer) => [{ layer, index: 0, type, arms: type === 'elite', next: [], visited: false, x: layer * this.GAP, y: this.HEIGHT / 2 }]);
        this.layers.forEach((l, i) => l[0].next.push(...(this.layers[i + 1] || [])));
        this.current = null;
    },

    pickType(layer, stages) {
        if (layer === 0) {
            return 'start';
        }
        if (layer === stages - 1) {
            return 'boss';
        }
        if (layer === stages - 2) {
            return 'rest';
        }
        // Half way: an elite room on every path, with a weapon behind it.
        if (layer === CONFIG.loadout.layer) {
            return 'elite';
        }
        const weights = {
            combat: 40,
            event: 18,
            shop: 10,
            treasure: 8,
            elite: layer >= 3 ? 12 : 0,
            rest: layer >= 4 ? 5 : 0,
            cellar: layer >= 2 ? 7 : 0
        };
        let r = Rng.w() * Object.values(weights).reduce((a, b) => a + b, 0);
        // The Unique room layer still takes its draw above, so every other room is the same as before.
        if (layer === CONFIG.unique.layer) {
            return 'unique';
        }
        for (const [type, w] of Object.entries(weights)) {
            r -= w;
            if (r < 0) {
                return type;
            }
        }
        return 'combat';
    },

    connect(A, B) {
        if (B.length === 1) {
            A.forEach(n => n.next.push(B[0]));
            return;
        }
        const centre = i => A.length === 1 ? (B.length - 1) / 2 : i * (B.length - 1) / (A.length - 1);
        A.forEach((n, i) => {
            const c = Math.round(centre(i));
            let lo = c;
            let hi = c;
            if (Rng.w() < 0.5 && lo > 0) {
                lo--;
            }
            if (Rng.w() < 0.4 && hi < B.length - 1 && hi - lo < 2) {
                hi++;
            }
            for (let j = lo; j <= hi; j++) {
                n.next.push(B[j]);
            }
        });
        B.forEach((m, j) => {
            if (A.some(n => n.next.includes(m))) {
                return;
            }
            let best = null;
            let bestDist = Infinity;
            A.forEach((n, i) => {
                const d = Math.abs(centre(i) - j);
                if (n.next.length < 3 && d < bestDist) {
                    best = n;
                    bestDist = d;
                }
            });
            (best || A[A.length - 1]).next.push(m);
        });
        A.forEach(n => n.next.sort((p, q) => p.index - q.index));
    },

    choices() {
        return this.current ? this.current.next : this.layers[0];
    },

    visit(node) {
        node.visited = true;
        this.current = node;
    }
};

const MapView = {
    R: 24,
    // Canvas colours per theme, matching the menu palette (css/base.css).
    themes: {
        light: { bg: '#ece8de', label: '#9a9fab', path: '#262c3a', option: '#7d71b0', edge: '#a9a79f', faint: '#d9d5cb', outline: '#3a4152', current: '#262c3a', ring: '#4a8a7a', hover: '#8d7444', name: '#262c3a', ink: '#1b2030' },
        dark: { bg: '#161a23', label: '#5f687a', path: '#e6eaf1', option: '#c9c1e2', edge: '#4a5366', faint: '#252b38', outline: '#0e1118', current: '#e6eaf1', ring: '#afd5c8', hover: '#ece2cd', name: '#e6eaf1', ink: '#1b2030' }
    },
    // Map node colour per room type (pastel, readable on both themes). The room's own `color` is
    // still what its 3D room is built with.
    nodeColors: {
        start: '#e6e9ee', combat: '#e9b1a8', elite: '#ecc9a4', event: '#cbc3e3', shop: '#b0d7c9',
        treasure: '#ece0b0', rest: '#b6cfe6', boss: '#dc9ba8', cellar: '#cdbba6', unique: '#f1d77a'
    },
    // Room type icons on a 24 x 24 grid centred on 12, 12: [SVG path data, 'f' fill (even-odd) or
    // 's' stroke]. Drawn on the canvas with Path2D and in the legend as inline SVG.
    ICONS: {
        start: [['M7 21V3.5', 's'], ['M7 4h10.5l-2.6 3.6 2.6 3.6H7z', 'f']],
        combat: [['M4.5 4.5L15 15', 's'], ['M13 17.5l4.5-4.5', 's'], ['M16.5 16.5l3 3', 's'],
            ['M19.5 4.5L9 15', 's'], ['M6.5 13l4.5 4.5', 's'], ['M7.5 16.5l-3 3', 's']],
        elite: [['M7 11.5a5 5 0 0 1 10 0v3l-1.5 1.2V18.5h-7v-2.8L7 14.5z' +
            'M9 11.6a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0-2.7 0zM12.3 11.6a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0-2.7 0z', 'f'],
        ['M7.4 9.2C5 8.4 3.9 6.2 4.4 3.6c.9 2 2.2 3 4.3 3.4z', 'f'], ['M16.6 9.2c2.4-.8 3.5-3 3-5.6-.9 2-2.2 3-4.3 3.4z', 'f']],
        event: [['M9 9a3 3 0 1 1 4.3 2.7c-.9.4-1.3 1.1-1.3 2v.8', 's'], ['M10.7 18.2a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0z', 'f']],
        shop: [['M8.5 9h7c2.6 2.4 4.5 4.8 4.5 7.3 0 2.7-1.9 4.2-4.6 4.2H8.6C5.9 20.5 4 19 4 16.3 4 13.8 5.9 11.4 8.5 9z' +
            'M11 12.5h2.6v1.4H11zM10.4 15h3.2v1.4h-3.2zM11 17.5h2.6v1.4H11z', 'f'], ['M9.3 8.5L7.8 4.5h8.4l-1.5 4', 's']],
        treasure: [['M4 11V9.2A4.2 4.2 0 0 1 8.2 5h7.6A4.2 4.2 0 0 1 20 9.2V11z', 'f'], ['M4 12.8h16v7H4z', 's'], ['M10.8 11.5h2.4v4h-2.4z', 'f']],
        rest: [['M12 2.8c1 3 4.6 4.6 4.6 8.7a4.6 4.6 0 0 1-9.2 0c0-2 1-3.2 2-4.1.3 1.5 1 2.3 2 2.3-.5-2.5 0-4.7.6-6.9z', 'f'], ['M5 20.5l14-3.2M5 17.3l14 3.2', 's']],
        boss: [['M4.2 18L3 7.8l5 4.2 4-7 4 7 5-4.2L19.8 18z', 'f'], ['M4.5 20.6h15', 's']],
        cellar: [['M3 7h5v4h4v4h4v4h5', 's'], ['M18 3.5v6M15.4 7.2L18 9.8l2.6-2.6', 's']],
        unique: [['M7.5 4.5h9l3.8 4.6L12 19.8 3.7 9.1z', 's'], ['M3.9 9.1h16.2', 's'], ['M10 4.6L8.4 9.1 12 19.5 15.6 9.1 14 4.6', 's']]
    },
    running: false,
    done: false,
    drag: null,

    init() {
        this.canvas = document.getElementById('mapCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.info = document.getElementById('mapInfo');
        this.hint = document.getElementById('mapHint');
        document.getElementById('legend').innerHTML = Rooms.all().filter(d => !d.hidden)
            .map(d => `<span>${this.iconSvg(d.type)}${d.name}</span>`)
            .join('') + '<span><img src="media/twists/spinner-tag.png" alt="Spinner">Random card changes the fight</span>' +
                '<span><img src="media/weapons/weapon-tag.png" alt="Weapon">Gives a new weapon</span>';
        // The tag on rooms with a room twist: one whole picture (240 x 72).
        this.tag = new Image();
        this.tag.src = 'media/twists/spinner-tag.png';
        // And on the elite rooms that give a weapon.
        this.armsTag = new Image();
        this.armsTag.src = 'media/weapons/weapon-tag.png';
        this.paths = {};
        for (const type in this.ICONS) {
            this.paths[type] = this.ICONS[type].map(([d, mode]) => [new Path2D(d), mode]);
        }
        this.frame = this.frame.bind(this);

        addEventListener('resize', () => {
            if (this.running) {
                this.resize();
            }
        });
        this.canvas.addEventListener('mousedown', e => {
            this.finishAnim();
            this.drag = { x: e.clientX, y: e.clientY, moved: 0 };
        });
        addEventListener('mousemove', e => {
            if (!this.running) {
                return;
            }
            if (this.drag) {
                const dx = e.clientX - this.drag.x;
                const dy = e.clientY - this.drag.y;
                this.drag.x = e.clientX;
                this.drag.y = e.clientY;
                this.drag.moved += Math.abs(dx) + Math.abs(dy);
                this.cam.x -= dx / this.cam.zoom;
                this.cam.y -= dy / this.cam.zoom;
                this.clampCam();
            } else if (this.done) {
                const hover = this.pick(e);
                if (hover && hover !== this.hover) {
                    Sfx.play('hover');
                }
                this.hover = hover;
            }
            // Themed cursors from css/base.css (each falls back to the plain cursor of that name).
            this.canvas.style.cursor = this.drag ? 'var(--cur-grabbing)' : this.hover ? 'var(--cur-hand)' : 'var(--cur-grab)';
        });
        addEventListener('mouseup', e => {
            if (!this.drag) {
                return;
            }
            const click = this.drag.moved < 5;
            this.drag = null;
            if (click && this.running) {
                const node = this.pick(e);
                if (node) {
                    Sfx.play('click');
                    this.close();
                    this.onPick(node);
                }
            }
        });
        this.canvas.addEventListener('wheel', e => {
            e.preventDefault();
            this.finishAnim();
            const before = this.toMap(e);
            const fit = this.fitView().zoom;
            this.cam.zoom = Math.max(fit * 0.8, Math.min(3, this.cam.zoom * Math.exp(-e.deltaY * 0.0015)));
            const after = this.toMap(e);
            this.cam.x += before.x - after.x;
            this.cam.y += before.y - after.y;
            this.clampCam();
        }, { passive: false });
        addEventListener('keydown', e => {
            if (this.running && !e.repeat) {
                this.finishAnim();
            }
        });
    },

    open(opts) {
        this.onPick = opts.onPick;
        this.browse = !!opts.browse;
        this.readOnly = !!opts.readOnly;
        this.choices = this.browse ? [] : RunMap.choices();
        this.hover = null;
        this.drag = null;
        this.reachable = this.findReachable();
        const total = RunMap.layers.length;
        const here = RunMap.current;
        if (opts.info) {
            this.info.textContent = opts.info;
        } else if (this.browse) {
            this.info.textContent = `Stage ${here.layer + 1} of ${total} - ${Rooms.get(here.type).name}. Press ${Keys.key('map')} to return`;
        } else if (here) {
            const n = this.choices.length;
            this.info.textContent = `Stage ${here.layer + 2} of ${total} - choose your next room (${n} option${n > 1 ? 's' : ''})`;
        } else {
            this.info.textContent = `Stage 1 of ${total} - click the start room to begin`;
        }
        this.resize();
        this.buildAnim(opts.animate);
        this.running = true;
        this.last = performance.now();
        // One draw loop at most: opening again while the old loop is still scheduled (closed and
        // reopened in the same frame, or opened twice) reuses it instead of starting a second one.
        if (!this.looping) {
            this.looping = true;
            requestAnimationFrame(this.frame);
        }
    },

    close() {
        this.running = false;
        this.drag = null;
    },

    // Legend icon: the node disc with its icon, as inline SVG.
    iconSvg(type) {
        const ink = this.themes.dark.ink;
        const parts = (this.ICONS[type] || []).map(([d, mode]) => mode === 'f'
            ? `<path d="${d}" fill="${ink}" fill-rule="evenodd"/>`
            : `<path d="${d}" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
        return `<svg viewBox="-4 -4 32 32" aria-hidden="true"><circle cx="12" cy="12" r="15" fill="${this.nodeColors[type] || '#ccc'}" ` +
            `style="stroke:var(--map-legend)" stroke-width="1.5"/><g transform="translate(12 12) scale(.82) translate(-12 -12)">${parts}</g></svg>`;
    },

    // Draws a room type's icon centred on x, y, `size` px across (map units).
    drawIcon(ctx, type, x, y, size, ink) {
        const list = this.paths[type];
        if (!list) {
            return;
        }
        const k = size / 24;
        ctx.save();
        ctx.translate(x - 12 * k, y - 12 * k);
        ctx.scale(k, k);
        ctx.fillStyle = ink;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const [path, mode] of list) {
            if (mode === 'f') {
                ctx.fill(path, 'evenodd');
            } else {
                ctx.stroke(path);
            }
        }
        ctx.restore();
    },

    findReachable() {
        const seen = new Set();
        const stack = RunMap.current ? [RunMap.current] : [...RunMap.layers[0]];
        while (stack.length) {
            const n = stack.pop();
            if (!seen.has(n)) {
                seen.add(n);
                stack.push(...n.next);
            }
        }
        return seen;
    },

    resize() {
        this.dpr = Math.min(devicePixelRatio, 2);
        this.cw = innerWidth;
        this.ch = innerHeight;
        this.canvas.width = this.cw * this.dpr;
        this.canvas.height = this.ch * this.dpr;
    },

    fitView() {
        const w = (RunMap.layers.length - 1) * RunMap.GAP;
        const zoom = Math.min((this.cw - 40) / (w + 120), (this.ch - 130) / (RunMap.HEIGHT + 60));
        return { x: w / 2, y: RunMap.HEIGHT / 2 - 10, zoom };
    },

    focusView(nodes) {
        const xs = nodes.map(n => n.x);
        const ys = nodes.map(n => n.y);
        const minX = Math.min(...xs) - 150;
        const maxX = Math.max(...xs) + 150;
        const minY = Math.min(...ys) - 110;
        const maxY = Math.max(...ys) + 110;
        const zoom = Math.min(this.cw / (maxX - minX), (this.ch - 130) / (maxY - minY), 1.3);
        return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom: Math.max(zoom, this.fitView().zoom) };
    },

    buildAnim(animate) {
        const here = RunMap.current || this.choices[0];
        const ahead = this.choices.length ? this.choices : here.next;
        const focus = this.focusView([here, ...ahead, ...ahead.flatMap(n => n.next)]);
        if (animate) {
            const fit = this.fitView();
            const close = { x: here.x, y: here.y, zoom: focus.zoom * 1.8 };
            this.keys = [
                { t: 0, v: close },
                { t: 0.5, v: close },
                { t: 1.7, v: fit },
                { t: 2.5, v: fit },
                { t: 3.7, v: focus }
            ];
        } else {
            this.keys = [{ t: 0, v: focus }];
        }
        this.end = this.keys[this.keys.length - 1].t;
        this.t = 0;
        this.done = false;
        this.cam = this.sample(0);
    },

    finishAnim() {
        if (this.running && !this.done) {
            this.t = this.end;
            this.cam = this.sample(this.end);
            this.done = true;
        }
    },

    sample(t) {
        const k = this.keys;
        if (t >= this.end) {
            return { ...k[k.length - 1].v };
        }
        if (t <= 0) {
            return { ...k[0].v };
        }
        let i = 0;
        while (t > k[i + 1].t) {
            i++;
        }
        const a = k[i];
        const b = k[i + 1];
        const u = (t - a.t) / (b.t - a.t);
        const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        return {
            x: a.v.x + (b.v.x - a.v.x) * e,
            y: a.v.y + (b.v.y - a.v.y) * e,
            zoom: Math.exp(Math.log(a.v.zoom) + (Math.log(b.v.zoom) - Math.log(a.v.zoom)) * e)
        };
    },

    clampCam() {
        const w = (RunMap.layers.length - 1) * RunMap.GAP;
        this.cam.x = Math.max(-100, Math.min(w + 100, this.cam.x));
        this.cam.y = Math.max(-100, Math.min(RunMap.HEIGHT + 100, this.cam.y));
    },

    toMap(e) {
        const c = this.cam;
        return {
            x: (e.clientX - this.cw / 2) / c.zoom + c.x,
            y: (e.clientY - this.ch / 2) / c.zoom + c.y
        };
    },

    pick(e) {
        if (this.readOnly) {
            return null;
        }
        const p = this.toMap(e);
        return this.choices.find(n => Math.hypot(n.x - p.x, n.y - p.y) < this.R * 1.4) || null;
    },

    frame(now) {
        if (!this.running) {
            this.looping = false;
            return;
        }
        if (!this.done) {
            // A loop that was already scheduled can get a frame time from just before `open`.
            this.t += Math.max(0, Math.min((now - this.last) / 1000, 0.05));
            this.cam = this.sample(this.t);
            this.done = this.t >= this.end;
        }
        this.last = now;
        const hint = this.done ? 'Drag to move - scroll to zoom' : 'Click or press any key to skip';
        if (this.hint.textContent !== hint) {
            this.hint.textContent = hint;
        }
        this.draw(now / 1000);
        requestAnimationFrame(this.frame);
    },

    draw(time) {
        const ctx = this.ctx;
        const c = this.cam;
        const z = c.zoom;
        const P = this.themes[document.documentElement.classList.contains('dark') ? 'dark' : 'light'];
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.fillStyle = P.bg;
        ctx.fillRect(0, 0, this.cw, this.ch);
        ctx.translate(this.cw / 2, this.ch / 2);
        ctx.scale(z, z);
        ctx.translate(-c.x, -c.y);

        ctx.font = '600 15px Grenze, Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = P.label;
        RunMap.layers.forEach((layer, i) => {
            ctx.fillText(`Stage ${i + 1}`, i * RunMap.GAP, -10);
        });

        for (const layer of RunMap.layers) {
            for (const n of layer) {
                for (const m of n.next) {
                    const path = n.visited && m.visited;
                    const option = this.done && n === RunMap.current && this.choices.includes(m);
                    ctx.strokeStyle = path ? P.path : option ? P.option : this.reachable.has(m) ? P.edge : P.faint;
                    ctx.lineWidth = (path ? 4 : option ? 3 : 2) / z;
                    ctx.setLineDash(option ? [8 / z, 6 / z] : []);
                    ctx.beginPath();
                    ctx.moveTo(n.x, n.y);
                    ctx.lineTo(m.x, m.y);
                    ctx.stroke();
                }
            }
        }
        ctx.setLineDash([]);

        for (const layer of RunMap.layers) {
            for (const n of layer) {
                const def = Rooms.get(n.type);
                const dim = !n.visited && !this.reachable.has(n);
                ctx.globalAlpha = dim ? 0.25 : 1;
                ctx.fillStyle = this.nodeColors[n.type] || Rooms.css(def.color);
                ctx.beginPath();
                ctx.arc(n.x, n.y, this.R, 0, Math.PI * 2);
                ctx.fill();
                ctx.lineWidth = 2 / z;
                ctx.strokeStyle = P.outline;
                ctx.stroke();
                if (this.paths[n.type]) {
                    this.drawIcon(ctx, n.type, n.x, n.y, this.R * 1.25, P.ink);
                } else {
                    ctx.font = 'bold 16px system-ui, sans-serif';
                    ctx.fillStyle = P.ink;
                    ctx.fillText(def.icon || def.name[0], n.x, n.y + 1);
                }
                ctx.globalAlpha = 1;

                if (n === RunMap.current) {
                    ctx.strokeStyle = P.current;
                    ctx.lineWidth = 4 / z;
                    ctx.beginPath();
                    ctx.arc(n.x, n.y, this.R + 7, 0, Math.PI * 2);
                    ctx.stroke();
                }
                if (this.done && this.choices.includes(n)) {
                    const pulse = n === this.hover ? 12 : 7 + Math.sin(time * 5) * 3;
                    ctx.strokeStyle = n === this.hover ? P.hover : P.ring;
                    ctx.lineWidth = 3 / z;
                    ctx.beginPath();
                    ctx.arc(n.x, n.y, this.R + pulse, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.fillStyle = P.name;
                    ctx.font = '600 14px Grenze, Georgia, serif';
                    ctx.fillText(def.name, n.x, n.y + this.R + 28);
                }
                // Over the rings, on the lower edge of the disc.
                if (this.tag.naturalWidth && Twists.has(n)) {
                    ctx.globalAlpha = dim ? 0.25 : 1;
                    ctx.drawImage(this.tag, n.x - 35, n.y + this.R - 8, 70, 21);
                    ctx.globalAlpha = 1;
                }
                if (n.arms && this.armsTag.naturalWidth) {
                    ctx.globalAlpha = dim ? 0.25 : 1;
                    ctx.drawImage(this.armsTag, n.x - 35, n.y - this.R - 13, 70, 21);
                    ctx.globalAlpha = 1;
                }
            }
        }
    }
};
