const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
const camera = new THREE.PerspectiveCamera(CONFIG.fov, innerWidth / innerHeight, 0.1, 400);
camera.rotation.order = 'YXZ';
// `let`: replaced by `rebuildRenderer` when antialiasing changes. Code must read `renderer` (and
// `renderer.domElement`) when it needs it, never keep its own reference.
let renderer = new THREE.WebGLRenderer({ antialias: DETAIL.antialias });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.prepend(renderer.domElement);

// WebGL only chooses antialiasing when a canvas is created, so changing it means a new renderer.
// The new canvas takes the old one's place, and three.js re-uploads every mesh, texture and shader
// to it on its first frame (a short freeze while shaders compile). The run, the room and any co-op
// connection carry on untouched.
function rebuildRenderer(antialias) {
    const old = renderer;
    const next = new THREE.WebGLRenderer({ antialias });
    next.setPixelRatio(old.getPixelRatio());
    next.setSize(innerWidth, innerHeight);
    next.domElement.style.cssText = old.domElement.style.cssText;
    old.domElement.replaceWith(next.domElement);
    renderer = next;
    DETAIL.antialias = antialias;
    old.dispose();
    old.forceContextLoss();
}

scene.add(new THREE.HemisphereLight(0xffffff, 0xd0d0d0, 0.75));
const sun = new THREE.DirectionalLight(0xffffff, 0.45);
sun.position.set(6, 10, 4);
scene.add(sun);

addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
});

const Input = {
    keys: {},
    lookSkip: 0,
    lastLook: 0,

    lookDelta(e) {
        const x = e.movementX || 0;
        const y = e.movementY || 0;
        if (this.lookSkip > 0) {
            this.lookSkip--;
            return null;
        }
        const m = Math.hypot(x, y);
        if (m > 400 && m > this.lastLook * 4 + 100) {
            return null;
        }
        this.lastLook = m;
        return { x, y };
    },

    resetLook() {
        this.lookSkip = 1;
        this.lastLook = 0;
    },

    init() {
        addEventListener('keydown', e => {
            this.keys[e.code] = true;
            if (e.code === 'Space' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) {
                e.preventDefault();
            }
            // In game, Tab belongs to the game (party screen, or nothing if rebound): never let the
            // browser move focus to a button or the address bar.
            if (e.code === 'Tab' && typeof Game !== 'undefined' && Game.state === 'playing') {
                e.preventDefault();
            }
        });
        addEventListener('keyup', e => {
            this.keys[e.code] = false;
        });
        addEventListener('mousedown', e => {
            this.keys['Mouse' + e.button] = true;
        });
        addEventListener('mouseup', e => {
            this.keys['Mouse' + e.button] = false;
        });
        addEventListener('blur', () => {
            this.keys = {};
        });
    }
};

function snapDown(p, body, reach) {
    const y = p.y;
    p.y = y - reach;
    const h = body.hits(p);
    p.y = y;
    if (!h) {
        return false;
    }
    const top = colTop(h, p.x, p.z);
    if (top > y + 1e-3 || top < y - reach) {
        return false;
    }
    p.y = top;
    body.vel.y = 0;
    body.onGround = true;
    return true;
}

function colTop(c, x, z) {
    const s = c.slope;
    if (!s) {
        return c.max.y;
    }
    const h = s.base + ((s.axis === 'x' ? x : z) - s.start) * s.dir * s.k;
    return h < 0 ? 0 : h > s.top ? s.top : h;
}

const Player = {
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    onGround: false,
    room: null,

    reset(room) {
        const spawn = room.spawn;
        this.room = room;
        this.pos.set(spawn.x, 0, spawn.z);
        this.vel.set(0, 0, 0);
        this.yaw = spawn.yaw;
        this.pitch = 0;
        this.stun = 0;
        this.slowK = 1;
        this.slowT = 0;
        this.crouching = false;
        this.crouchK = 0;
        this.moveScale = 1;
        this.noJump = false;
        this.syncCamera();
    },

    // Slowed by an enemy (`Players.slow`): move speed is multiplied by `slowK` for `slowT` seconds.
    // The strongest slow that is still running wins, and the longest time.
    slowK: 1,
    slowT: 0,
    slow(k, dur) {
        this.slowK = this.slowT > 0 ? Math.min(this.slowK, k) : k;
        this.slowT = Math.max(this.slowT, dur);
    },
    slowScale() {
        return this.slowT > 0 ? this.slowK : 1;
    },

    // Set every frame by Arsenal from the held weapon (`def.move`), e.g. a hammer slam that commits
    // you. 1 and false for every weapon that does not ask for it.
    moveScale: 1,
    noJump: false,

    // Crouch lowers the camera only. The collision box stays full height, so crouching never
    // lets you squeeze under anything and standing up can never get stuck.
    crouching: false,
    crouchK: 0,
    eyeY() {
        return CONFIG.eye - (CONFIG.eye - CONFIG.crouch.eye) * this.crouchK;
    },

    stun: 0,
    knock(dir, power, stun) {
        this.vel.x += dir.x * power;
        this.vel.z += dir.z * power;
        this.vel.y = Math.max(this.vel.y, power * 0.3);
        this.stun = Math.max(this.stun, stun);
        this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch + 0.12));
        this.yaw += (Math.random() - 0.5) * 0.16;
    },

    look(dx, dy) {
        this.yaw -= dx * CONFIG.sensitivity;
        this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - dy * CONFIG.sensitivity));
    },

    hits(p) {
        const r = CONFIG.radius;
        const h = CONFIG.height;

        for (const b of this.room.colliders) {
            if (
                !b.off &&
                p.x + r > b.min.x &&
                p.x - r < b.max.x &&
                p.z + r > b.min.z &&
                p.z - r < b.max.z &&
                p.y + h > b.min.y &&
                p.y < colTop(b, p.x, p.z) - 1e-4
            ) {
                return b;
            }
        }
        return null;
    },

    slide(p, axis) {
        const b = this.hits(p);
        if (!b) {
            return;
        }
        if (b.slope && (this.onGround || this.vel.y <= 0)) {
            const y = p.y;
            const top = colTop(b, p.x, p.z);
            if (top - y <= 0.65) {
                p.y = top;
                if (!this.hits(p)) {
                    return;
                }
                p.y = y;
            }
        }
        if (this.onGround) {
            const y = p.y;
            p.y = y + CONFIG.step;
            if (!this.hits(p)) {
                return;
            }
            p.y = y;
        }
        p[axis] = this.pos[axis];
        this.vel[axis] = 0;
    },

    update(dt) {
        let fwd = (Keys.held('forward') ? 1 : 0) - (Keys.held('back') ? 1 : 0);
        let str = (Keys.held('right') ? 1 : 0) - (Keys.held('left') ? 1 : 0);
        // Touch stick: analog, so a half push walks at half speed.
        let push = 1;
        const stick = Mobile.on ? Mobile.axis() : null;
        if (stick) {
            fwd = stick.fwd;
            str = stick.str;
            push = stick.push;
        }
        this.crouching = Keys.held('crouch');
        this.crouchK += ((this.crouching ? 1 : 0) - this.crouchK) * (1 - Math.exp(-CONFIG.crouch.rate * dt));
        if (this.slowT > 0) {
            this.slowT = Math.max(0, this.slowT - dt);
        }
        const speed = (this.crouching ? CONFIG.crouch.speed : Keys.held('sprint') ? CONFIG.sprint : CONFIG.walk) * this.moveScale * this.slowScale();

        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        let wx = str * cos - fwd * sin;
        let wz = -str * sin - fwd * cos;
        const len = Math.hypot(wx, wz);
        if (len > 0) {
            wx = wx / len * speed * push;
            wz = wz / len * speed * push;
        }

        let accel = CONFIG.accel;
        if (this.stun > 0) {
            this.stun -= dt;
            wx *= 0.25;
            wz *= 0.25;
            accel = 2.5;
        }
        const t = 1 - Math.exp(-accel * Twists.grip() * dt);
        this.vel.x += (wx - this.vel.x) * t;
        this.vel.z += (wz - this.vel.z) * t;

        if (Keys.held('jump') && this.onGround && !this.noJump) {
            this.vel.y = CONFIG.jump;
            this.onGround = false;
        }
        this.vel.y -= CONFIG.gravity * Twists.gravity() * dt;

        const p = this.pos.clone();
        p.x += this.vel.x * dt;
        this.slide(p, 'x');
        p.z += this.vel.z * dt;
        this.slide(p, 'z');
        p.y += this.vel.y * dt;
        const wasGround = this.onGround;
        this.onGround = false;
        const hit = this.hits(p);
        if (hit) {
            if (this.vel.y < 0) {
                p.y = colTop(hit, p.x, p.z);
                this.onGround = true;
            } else {
                p.y = this.pos.y;
            }
            this.vel.y = 0;
        }
        if (!this.onGround && wasGround && this.vel.y <= 0 && p.y > 0) {
            snapDown(p, this, 0.45);
        }
        if (p.y <= 0) {
            p.y = 0;
            this.vel.y = 0;
            this.onGround = true;
        }
        this.pos.copy(p);
        this.syncCamera();
    },

    syncCamera() {
        camera.position.set(this.pos.x, this.pos.y + this.eyeY(), this.pos.z);
        camera.rotation.set(this.pitch, this.yaw, 0);
    }
};

class RoomBuilder {
    constructor() {
        this.group = new THREE.Group();
        this.colliders = [];
        this.door = null;
        this.spawn = { x: 0, z: 0, yaw: 0 };
        this.background = 0x000000;
        this.fog = null;
        scene.add(this.group);
    }
    mat(color) {
        return new THREE.MeshLambertMaterial({ color });
    }
    deco(x, y, z, w, h, d, color) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mat(color));
        mesh.position.set(x, y + h / 2, z);
        this.group.add(mesh);
        return mesh;
    }
    solid(x, y, z, w, h, d) {
        const c = {
            min: new THREE.Vector3(x - w / 2, y, z - d / 2),
            max: new THREE.Vector3(x + w / 2, y + h, z + d / 2),
            off: false
        };
        this.colliders.push(c);
        return c;
    }
    ramp(x0, x1, z0, z1, slope) {
        const c = {
            min: new THREE.Vector3(Math.min(x0, x1), 0, Math.min(z0, z1)),
            max: new THREE.Vector3(Math.max(x0, x1), slope.top, Math.max(z0, z1)),
            off: false,
            slope
        };
        this.colliders.push(c);
        return c;
    }
    box(x, y, z, w, h, d, color) {
        this.solid(x, y, z, w, h, d);
        return this.deco(x, y, z, w, h, d, color);
    }
    dark(x, y, z, w, h, d, isSolid = true) {
        const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            new THREE.MeshBasicMaterial({ color: 0x000000 })
        );
        mesh.position.set(x, y + h / 2, z);
        this.group.add(mesh);
        if (isSolid) {
            this.solid(x, y, z, w, h, d);
        }
        return mesh;
    }
    dispose() {
        scene.remove(this.group);
        this.group.traverse(o => {
            if (o.geometry) {
                o.geometry.dispose();
            }
            if (o.material) {
                o.material.dispose();
            }
        });
        this.colliders.length = 0;
    }
}
