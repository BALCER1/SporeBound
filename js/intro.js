// SporeBound title card (#intro in Proj.html, styled in css/menu.css) over the main menu when the
// page opens. It waits for a click, touch or key: browsers allow no fullscreen and no sound before
// the first one, so that one starts both (see `Settings.init` and `Sfx.unlock`). Tunables in
// CONFIG.intro.
const Intro = {
    el: null,
    done: false,

    init() {
        const el = document.getElementById('intro');
        if (!el) {
            this.done = true;
            return;
        }
        this.el = el;
        this.t0 = performance.now();
        const C = CONFIG.intro;
        el.style.transitionDuration = C.fade + 's';
        el.classList.add('ready');
        this.onKey = e => {
            // Browser shortcuts still work, and Esc does not count as a key press for fullscreen.
            if (/^(F\d+|Escape|Control|Alt|Shift|Meta)$/.test(e.key) || e.ctrlKey || e.altKey || e.metaKey) {
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            this.end();
        };
        addEventListener('keydown', this.onKey, true);
        el.addEventListener('pointerdown', e => {
            e.preventDefault();
            this.end();
        });
    },

    end() {
        if (this.done) {
            return;
        }
        this.done = true;
        removeEventListener('keydown', this.onKey, true);
        const el = this.el;
        const wait = Math.max(0, this.t0 + CONFIG.intro.settle * 1000 - performance.now());
        setTimeout(() => {
            el.classList.add('out');
            setTimeout(() => el.remove(), CONFIG.intro.fade * 1000);
        }, wait);
    }
};
