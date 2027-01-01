const GRAV = 25;
const _ev = new THREE.Vector3();
const _ev2 = new THREE.Vector3();
const _sphere = new THREE.Sphere();

function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}
function clampN(v, a, b) {
    return v < a ? a : v > b ? b : v;
}
function wrapAngle(a) {
    while (a > Math.PI) {
        a -= Math.PI * 2;
    }
    while (a < -Math.PI) {
        a += Math.PI * 2;
    }
    return a;
}

const _ik = {
    d: new THREE.Vector3(), u: new THREE.Vector3(), v: new THREE.Vector3(), p: new THREE.Vector3(),
    k: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(),
    m: new THREE.Matrix4(), q: new THREE.Quaternion()
};

function boneQuat(dir, pole, out) {
    const y = _ik.y.copy(dir).negate();
    const z = _ik.z.copy(pole).addScaledVector(y, -pole.dot(y));
    if (z.lengthSq() < 1e-6) {
        z.set(0, 0, 1).addScaledVector(y, -y.z);
    }
    z.normalize();
    const x = _ik.x.crossVectors(y, z);
    _ik.m.makeBasis(x, y, z);
    return out.setFromRotationMatrix(_ik.m);
}

function solveTwoBone(rootPos, target, a, b, pole, qUpper, qLower) {
    const d = _ik.d.subVectors(target, rootPos);
    const dist = clampN(d.length(), Math.abs(a - b) + 0.02, (a + b) * 0.999);
    d.normalize();
    const A = Math.acos(clampN((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1));
    const pp = _ik.p.copy(pole).addScaledVector(d, -pole.dot(d));
    if (pp.lengthSq() < 1e-6) {
        pp.set(0, 0, 1);
    }
    pp.normalize();
    const u = _ik.u.copy(d).multiplyScalar(Math.cos(A)).addScaledVector(pp, Math.sin(A));
    const knee = _ik.k.copy(rootPos).addScaledVector(u, a);
    const v = _ik.v.copy(rootPos).addScaledVector(d, dist).sub(knee).normalize();
    boneQuat(u, pp, qUpper);
    boneQuat(v, pp, _ik.q);
    qLower.copy(qUpper).invert().multiply(_ik.q);
}

class SporeCloud {
    constructor(max = 1200) {
        this.max = max;
        this.cap = max;
        this.next = 0;
        this.pos = new Float32Array(max * 3);
        this.col = new Float32Array(max * 3);
        this.base = new Float32Array(max * 3);
        this.vel = new Float32Array(max * 3);
        this.age = new Float32Array(max);
        this.life = new Float32Array(max);
        this.grav = new Float32Array(max);
        this.drag = new Float32Array(max);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
        const c = document.createElement('canvas');
        c.width = c.height = 32;
        const ctx = c.getContext('2d');
        const grd = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
        grd.addColorStop(0, '#fff');
        grd.addColorStop(0.35, 'rgba(255,255,255,.6)');
        grd.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, 32, 32);
        this.points = new THREE.Points(g, new THREE.PointsMaterial({
            size: 0.09, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true,
            blending: THREE.AdditiveBlending, depthWrite: false
        }));
        this.points.frustumCulled = false;
        this.reset();
    }
    reset() {
        this.age.fill(1);
        this.life.fill(0);
        this.col.fill(0);
        this.pos.fill(0);
        this.points.geometry.attributes.color.needsUpdate = true;
    }
    setAmount(k) {
        this.cap = Math.max(32, Math.round(this.max * k));
        this.next %= this.cap;
        for (let i = this.cap; i < this.max; i++) {
            this.age[i] = 1;
            this.life[i] = 0;
        }
        this.points.geometry.setDrawRange(0, this.cap);
    }
    emit(x, y, z, vx, vy, vz, color, life, grav = 0, drag = 1) {
        if (DETAIL.skip()) {
            return;
        }
        const i = this.next;
        this.next = (i + 1) % this.cap;
        const j = i * 3;
        this.pos[j] = x;
        this.pos[j + 1] = y;
        this.pos[j + 2] = z;
        this.vel[j] = vx;
        this.vel[j + 1] = vy;
        this.vel[j + 2] = vz;
        this.base[j] = color.r;
        this.base[j + 1] = color.g;
        this.base[j + 2] = color.b;
        this.age[i] = 0;
        this.life[i] = life;
        this.grav[i] = grav;
        this.drag[i] = drag;
    }
    burst(p, n, color, speed, life, o = {}) {
        for (let k = 0; k < n; k++) {
            const u = Math.random() * 2 - 1;
            const a = Math.random() * Math.PI * 2;
            const r = Math.sqrt(1 - u * u);
            const s = speed * (0.4 + Math.random() * 0.6);
            this.emit(p.x, p.y, p.z, Math.cos(a) * r * s, u * s + (o.up || 0), Math.sin(a) * r * s,
                color, life * (0.6 + Math.random() * 0.6), o.grav || 0, o.drag || 2);
        }
    }
    update(dt) {
        const { pos, vel, col, base, age, life, grav, drag } = this;
        let live = false;
        for (let i = 0; i < this.cap; i++) {
            const j = i * 3;
            if (age[i] >= life[i]) {
                if (col[j] || col[j + 1] || col[j + 2]) {
                    col[j] = col[j + 1] = col[j + 2] = 0;
                    live = true;
                }
                continue;
            }
            live = true;
            age[i] += dt;
            const k = Math.exp(-drag[i] * dt);
            vel[j] *= k;
            vel[j + 1] = vel[j + 1] * k - grav[i] * dt;
            vel[j + 2] *= k;
            pos[j] += vel[j] * dt;
            pos[j + 1] += vel[j + 1] * dt;
            pos[j + 2] += vel[j + 2] * dt;
            const f = 1 - age[i] / life[i];
            const fade = f * f;
            col[j] = base[j] * fade;
            col[j + 1] = base[j + 1] * fade;
            col[j + 2] = base[j + 2] * fade;
        }
        // Nothing alive and nothing just cleared: the GPU copy is already up to date.
        if (!live) {
            return;
        }
        const a = this.points.geometry.attributes;
        a.position.needsUpdate = true;
        a.color.needsUpdate = true;
    }
}

// Blood: falling drops, the picture media/weapons/fx/blood.png in one draw call. Not part of the spore
// cloud, whose points only add light and cannot show anything dark.
const Blood = {
    MAX: 96,
    list: [],
    mesh: null,

    init() {
        if (this.mesh) {
            return;
        }
        this.mesh = new THREE.InstancedMesh(TwistKit.geo('face'), TwistKit.mat('weapons/fx/blood', 'cut'), this.MAX);
        this.mesh.count = 0;
        this.mesh.frustumCulled = false;
        this.mesh.userData.shared = true;
        scene.add(this.mesh);
    },

    drop(x, y, z, vx, vy, vz, size) {
        if (DETAIL.skip()) {
            return;
        }
        this.init();
        if (this.list.length >= this.MAX) {
            this.list.shift();
        }
        this.list.push({ x, y, z, vx, vy, vz, size, t: 0, life: 0.5 + Math.random() * 0.35 });
    },

    clear() {
        this.list.length = 0;
        if (this.mesh) {
            this.mesh.count = 0;
        }
    },

    update(dt) {
        const list = this.list;
        if (!this.mesh || (!list.length && !this.mesh.count)) {
            return;
        }
        const o = TwistKit._o;
        for (let i = list.length - 1; i >= 0; i--) {
            const d = list[i];
            d.t += dt;
            d.vy -= 9 * dt;
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.z += d.vz * dt;
            if (d.t >= d.life) {
                list.splice(i, 1);
            }
        }
        list.forEach((d, i) => {
            const s = d.size * Math.min(1, (d.life - d.t) / 0.15);
            o.position.set(d.x, d.y, d.z);
            o.quaternion.copy(camera.quaternion);
            o.scale.set(s, s * 1.25, s);
            o.updateMatrix();
            this.mesh.setMatrixAt(i, o.matrix);
        });
        this.mesh.count = list.length;
        this.mesh.instanceMatrix.needsUpdate = true;
    }
};

class Memory {
    constructor() {
        this.tracks = new Map();
    }
    byId(id) {
        let s = this.tracks.get(id);
        if (!s) {
            s = {
                id, pos: new THREE.Vector3(), vel: new THREE.Vector3(), t: -1e9,
                shotPos: new THREE.Vector3(), shotT: -1e9, searched: []
            };
            this.tracks.set(id, s);
        }
        return s;
    }
    track(who) {
        return this.byId(who.id);
    }
    known(who) {
        return this.track(who).t > -1e8;
    }
    age(who, now) {
        return now - this.track(who).t;
    }
    freshest() {
        let best = null;
        for (const s of this.tracks.values()) {
            if (s.t > -1e8 && (!best || s.t > best.t)) {
                best = s;
            }
        }
        return best;
    }
    saw(who, pos, vel, now) {
        const s = this.track(who);
        s.pos.copy(pos);
        if (vel) {
            s.vel.set(vel.x, 0, vel.z);
        } else {
            s.vel.set(0, 0, 0);
        }
        s.t = now;
        s.searched.length = 0;
    }
    heard(who, pos, now) {
        const s = this.track(who);
        if (now - s.t > 1.5) {
            s.pos.copy(pos);
            s.vel.set(0, 0, 0);
            s.t = now - 1.5;
        }
    }
    shot(who, pos, now) {
        const s = this.track(who);
        s.shotPos.copy(pos);
        s.shotT = now;
    }
    predict(who, now, out) {
        const s = this.track(who);
        const k = Math.min(now - s.t, 2.5) * 0.8;
        return out.copy(s.pos).addScaledVector(s.vel, k);
    }
    mark(who, x, z) {
        const list = this.track(who).searched;
        list.push({ x, z });
        if (list.length > 32) {
            list.shift();
        }
    }
    searchedNear(who, x, z, r = 3) {
        for (const s of this.track(who).searched) {
            if (Math.hypot(s.x - x, s.z - z) < r) {
                return true;
            }
        }
        return false;
    }
    absorb(o) {
        for (const from of o.tracks.values()) {
            const s = this.byId(from.id);
            if (from.t > s.t) {
                s.pos.copy(from.pos);
                s.vel.copy(from.vel);
                s.t = from.t;
            }
            if (from.shotT > s.shotT) {
                s.shotPos.copy(from.shotPos);
                s.shotT = from.shotT;
            }
            for (const p of from.searched) {
                if (!this.searchedNear(s, p.x, p.z, 1)) {
                    this.mark(s, p.x, p.z);
                }
            }
        }
    }
}

class Enemy {
    constructor(def, x, y, z) {
        this.def = def;
        this.type = def.id;
        const mv = def.move || {};
        this.accel = mv.accel || 6;
        this.decel = mv.decel || 9;
        this.turnRate = mv.turn || 4;
        this.reach = mv.reach || 1.4;
        this.pos = new THREE.Vector3(x, y, z);
        this.home = new THREE.Vector3(x, y, z);
        this.vel = new THREE.Vector3();
        this.want = new THREE.Vector3();
        this.wantS = new THREE.Vector3();
        this.strafe = false;
        this.yaw = Rng.ai() * Math.PI * 2;
        this.faceYaw = this.yaw;
        this.yawVel = 0;
        this.visY = y;
        this.onGround = true;
        this.radius = def.radius;
        this.height = def.height;
        this.size = 1;      // see `resize`
        this.hp = this.maxHp = def.hp;
        // Threat scaling (js/threat.js), set by `Enemies.spawn`: move speed (`locomote`) and attack
        // rate (named cooldowns in `cd` run this much faster). Elite modifiers can raise them too.
        this.spd = 1;
        this.atk = 1;
        // What slows from players leave of its move speed and attack rate (`Enemies.slow`).
        this.slowMove = 1;
        this.slowAtk = 1;
        // Bleeding (`Enemies.bleed`): stacks and until when, for the drips.
        this.bleedN = 0;
        this.bleedT = 0;
        this.stakeT = 0;
        this.dr = 0;
        this.crouch = 0;
        this.crouchTarget = 0;
        this.dead = false;
        this.root = new THREE.Group();
        this.root.name = def.id;
        this.root.rotation.order = 'YXZ';
        this.root.userData.enemy = this;

        this.mind = null;
        this.pack = null;
        this.engaged = false;
        this.intent = 'idle';
        this.role = null;
        this.thought = 'idle';
        this.alert = 0;
        this.alertFloor = 0;
        this.seesPlayer = false;
        this.mem = new Memory();
        this.id = 0;
        this.target = null;
        this.targetT = 0;
        this.hitBy = null;
        this.hitT = -1e9;
        this.goal = new THREE.Vector3(x, y, z);
        this.goalSet = false;
        this.spot = new THREE.Vector3();
        this.action = null;
        this.cd = {};
        this.senseT = Rng.ai() * 0.25;
        this.thinkT = Rng.ai() * 0.35;

        this.path = null;
        this.pathI = 0;
        this.pathT = 0;
        this.goalCell = -1;
        this.chain = [];
        this.dbgCells = null;
        this.dbgI = 0;
        this.climbing = false;
        this.stuckT = 0;
        this.stuckRef = new THREE.Vector3(x, y, z);
        this.onScreen = true;
    }

    // Makes the whole body bigger or smaller (room twists). Growing barely widens it, so it still fits
    // through the gaps the nav grid allows.
    resize(k) {
        this.size *= k;
        this.root.scale.multiplyScalar(k);
        this.height *= k;
        this.radius *= Math.min(k, 1.15);
    }

    cool(name) {
        return !(this.cd[name] > 0);
    }

    // Merged into a few draw calls at every detail level (a Shellcap is 41 meshes).
    syncBatch() {
        const want = Batch.supported();
        if (want && !this.batch) {
            this.batch = new MeshBatch(this.root, { bounds: new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.5) });
        } else if (!want) {
            this.dropBatch();
        }
        if (this.batch) {
            this.batch.sync();
        }
    }

    dropBatch() {
        if (this.batch) {
            this.batch.dispose();
            this.batch = null;
        }
    }

    stop() {
        this.want.set(0, 0, 0);
    }
    face(x, z) {
        this.faceYaw = Math.atan2(x - this.pos.x, z - this.pos.z);
    }
    steer(x, z, speed, face = true) {
        const dx = x - this.pos.x;
        const dz = z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.1) {
            this.stop();
            return d;
        }
        const s = Math.min(speed, d * 2.2);
        this.want.set(dx / d * s, 0, dz / d * s);
        if (face) {
            this.faceYaw = Math.atan2(dx, dz);
        }
        return d;
    }

    navTo(x, z, speed, now) {
        const nav = Enemies.nav;
        let goal = nav.cell(x, z);
        if (nav.blocked[goal]) {
            goal = nav.nearest(x, z, i => nav.open(i), 6);
            if (goal < 0) {
                this.stop();
                return 0;
            }
        }
        const here = this.navCell();
        const d = Math.hypot(x - this.pos.x, z - this.pos.z);
        if (goal === here || (d < 3 && Math.abs(nav.h[goal] - this.pos.y) < Nav.STEP && nav.straight(here, goal))) {
            this.path = null;
            this.dbgCells = null;
            this.steer(x, z, speed);
            return d;
        }
        const stale = !this.path || now > this.pathT || nav.cellDist(goal, this.goalCell) > 3;
        if (stale && Enemies.pathBudget > 0) {
            Enemies.pathBudget--;
            this.path = nav.path(here, goal);
            this.pathI = 1;
            this.goalCell = goal;
            this.pathT = now + 0.8 + Rng.ai() * 0.5;
        }
        if (!this.path || this.pathI >= this.path.length) {
            this.steer(x, z, speed);
            return d;
        }
        const p = this.path;
        while (this.pathI < p.length - 1 && this.reached(p[this.pathI])) {
            this.pathI++;
        }
        this.dbgCells = p;
        this.dbgI = this.pathI;
        this.travel(p, this.pathI, here, speed);
        return d;
    }

    chase(speed, now) {
        const nav = Enemies.nav;
        const T = this.target;
        const P = T.pos;
        const dx = P.x - this.pos.x;
        const dz = P.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        const dy = P.y - this.pos.y;
        if (d < this.reach && Math.abs(dy) < 0.9) {
            this.stop();
            this.face(P.x, P.z);
            return d;
        }
        if (d < 3 && Math.abs(dy) < 0.9) {
            this.path = null;
            this.dbgCells = null;
            this.steer(P.x, P.z, speed);
            return d;
        }
        const here = this.navCell();
        const f = nav.flowTo(T, Enemies.chaseCell, now);
        if (dy > 1 && d < (this.def.climbReach || 3.6) && this.onGround && this.cool('leap') && !this.action) {
            const viaNav = f.dist[here];
            const direct = d / nav.cs + nav.climbCost(dy);
            if (!isFinite(viaNav) || viaNav > direct * 1.15) {
                this.cd.leap = 1.6;
                this.leap(P.x, P.y, P.z, P.y + 0.8, 'climb');
                return d;
            }
        }
        if (!isFinite(f.dist[here])) {
            return this.navTo(P.x, P.z, speed, now);
        }
        const chain = this.chain;
        chain.length = 0;
        chain.push(here);
        let c = here;
        for (let k = 0; k < 8; k++) {
            const n = nav.downhill(c, f);
            if (n < 0) {
                break;
            }
            chain.push(n);
            c = n;
        }
        if (chain.length < 2) {
            if (this.onGround && this.pos.y - nav.h[here] > Nav.STEP) {
                let dx = nav.cx(here) - this.pos.x;
                let dz = nav.cz(here) - this.pos.z;
                let l = Math.hypot(dx, dz);
                if (l < 0.1) {
                    dx = this.pos.x - P.x;
                    dz = this.pos.z - P.z;
                    l = Math.hypot(dx, dz) || 1;
                }
                this.steer(this.pos.x + dx / l * 1.5, this.pos.z + dz / l * 1.5, Math.max(2, speed * 0.6));
                return d;
            }
            this.steer(P.x, P.z, speed);
            return d;
        }
        this.dbgCells = chain;
        this.dbgI = 1;
        this.travel(chain, 1, here, speed);
        return d;
    }

    navCell() {
        const nav = Enemies.nav;
        const c = nav.cell(this.pos.x, this.pos.z);
        if (!nav.blocked[c]) {
            return c;
        }
        const n = nav.nearest(this.pos.x, this.pos.z, i => nav.open(i) && Math.abs(nav.h[i] - this.pos.y) < Nav.STEP + 0.3, 2);
        return n >= 0 ? n : c;
    }

    reached(cell) {
        const nav = Enemies.nav;
        return Math.hypot(nav.cx(cell) - this.pos.x, nav.cz(cell) - this.pos.z) < 0.55 &&
            Math.abs(nav.h[cell] - this.pos.y) < Nav.STEP + 0.2;
    }

    travel(cells, i, here, speed) {
        const nav = Enemies.nav;
        const next = cells[i];
        const prev = i > 0 ? cells[i - 1] : here;
        const below = nav.h[here] - this.pos.y > Nav.STEP;
        if (nav.ramp[here] || nav.ramp[next]) {
            speed *= 1.3;
        }
        if (nav.h[next] - this.pos.y > Nav.STEP && (below || (nav.h[next] - Math.min(nav.h[prev], nav.h[here]) > Nav.STEP &&
            nav.h[next] - nav.h[prev] > Nav.STEP))) {
            const dx = nav.cx(next) - this.pos.x;
            const dz = nav.cz(next) - this.pos.z;
            if (this.onGround && !this.action && Math.hypot(dx, dz) < 1.5) {
                this.jumpUp(cells, i);
            } else {
                this.steer(nav.cx(next), nav.cz(next), Math.min(speed, 2.5));
            }
            return;
        }
        if (nav.h[next] - this.pos.y < -Nav.STEP && this.onGround && !this.action && this.dropOff(cells, i)) {
            return;
        }
        let t = i;
        for (let k = Math.min(cells.length - 1, i + 7); k > i; k--) {
            if (nav.h[cells[k]] - this.pos.y <= Nav.STEP && nav.straight(here, cells[k])) {
                t = k;
                break;
            }
        }
        this.steer(nav.cx(cells[t]), nav.cz(cells[t]), speed);
    }

    jumpUp(cells, i) {
        const nav = Enemies.nav;
        const c = cells[i];
        const top = nav.h[c];
        if (top - this.pos.y < Nav.VAULT) {
            let peak = top;
            for (let j = i + 1; j < Math.min(cells.length, i + 5); j++) {
                const h = nav.h[cells[j]];
                if (h <= this.pos.y + Nav.STEP) {
                    this.leap(nav.cx(cells[j]), h, nav.cz(cells[j]), peak + 0.5, 'vault');
                    return;
                }
                peak = Math.max(peak, h);
            }
        }
        const dx = nav.cx(c) - this.pos.x;
        const dz = nav.cz(c) - this.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        this.leap(nav.cx(c) + dx / d * 0.5, top, nav.cz(c) + dz / d * 0.5, top + 0.6,
            top - this.pos.y > Nav.VAULT ? 'climb' : 'hop');
    }

    leap(x, y, z, apex, kind) {
        const up = Math.max(0.3, apex - this.pos.y);
        const g = GRAV * Twists.gravity();
        const vy = Math.sqrt(2 * g * up);
        const T = vy / g + Math.sqrt(2 * Math.max(0.05, apex - y) / g);
        const dx = x - this.pos.x;
        const dz = z - this.pos.z;
        const d = Math.hypot(dx, dz);
        const vh = Math.min(8, d / T);
        if (d > 0.01) {
            this.vel.x = dx / d * vh;
            this.vel.z = dz / d * vh;
            this.faceYaw = Math.atan2(dx, dz);
        }
        this.vel.y = vy;
        this.onGround = false;
        this.climbing = kind === 'climb';
        this.action = { name: kind, t: 0, dur: T + 0.6, air: true, land: new THREE.Vector3(x, y, z), vh };
    }

    // Thrown through the air by a hit (hammer swipe or slam): `vel` is the new velocity, `stun` the
    // seconds of stagger after landing (`afterLaunch`). It is an `air` + `lock` action, so minds
    // leave it alone like a leap, and it reaches guest puppets through the normal action events.
    launch(vel, stun = 0.4) {
        if (this.dead) {
            return;
        }
        this.vel.copy(vel);
        this.onGround = false;
        this.climbing = false;
        this.path = null;
        const dir = new THREE.Vector3(vel.x, 0, vel.z);
        if (dir.lengthSq() > 1e-6) {
            dir.normalize();
        }
        this.action = { name: 'launched', t: 0, dur: 3, air: true, lock: true, stun, dir };
    }

    // Landed from `launch`. Enemy types add their stagger here.
    afterLaunch() {}

    dash(dx, dz, speed, dur, name, extra = {}) {
        const d = Math.hypot(dx, dz) || 1;
        this.vel.x = dx / d * speed;
        this.vel.z = dz / d * speed;
        this.action = Object.assign({ name, t: 0, dur, dash: true, dir: new THREE.Vector3(dx / d, 0, dz / d), speed }, extra);
    }

    update(dt, now) {
        if (this.action && this.action.carry) {
            this.carried(dt, now);
            return;
        }
        for (const k in this.cd) {
            this.cd[k] -= dt * this.atk * this.slowAtk;
        }
        const a = this.action;
        if (a) {
            a.t += dt;
        }
        this.wantS.lerp(this.want, 1 - Math.exp(-7 * dt));

        if (a && a.air) {
            if (a.land) {
                const dx = a.land.x - this.pos.x;
                const dz = a.land.z - this.pos.z;
                const d = Math.hypot(dx, dz);
                if (d > 0.15) {
                    const k = 1 - Math.exp(-6 * dt);
                    this.vel.x += (dx / d * a.vh - this.vel.x) * k;
                    this.vel.z += (dz / d * a.vh - this.vel.z) * k;
                }
            }
            if (this.onGround && a.t > 0.12) {
                this.action = null;
                this.climbing = false;
                this.landed();
                if (a.name === 'launched') {
                    this.afterLaunch(a);
                }
            } else if (a.t > a.dur) {
                this.action = null;
                this.climbing = false;
            }
        } else if (a && a.dash && a.t < a.dur) {
            this.vel.x = a.dir.x * a.speed;
            this.vel.z = a.dir.z * a.speed;
        } else if (a && a.coast && !this.onGround) {
        } else {
            this.locomote(dt);
        }
        this.physics(dt);

        const turn = wrapAngle(this.faceYaw - this.yaw);
        const target = clampN(turn * 5, -this.turnRate, this.turnRate);
        this.yawVel += (target - this.yawVel) * (1 - Math.exp(-10 * dt));
        this.yaw = wrapAngle(this.yaw + this.yawVel * dt);
        this.crouch += (this.crouchTarget - this.crouch) * (1 - Math.exp(-7 * dt));
        this.visY = this.onGround ? this.visY + (this.pos.y - this.visY) * (1 - Math.exp(-16 * dt)) : this.pos.y;

        const wantSpeed = Math.hypot(this.want.x, this.want.z);
        this.stuckT += dt;
        if (this.stuckT > 1.2) {
            if (wantSpeed > 1 && this.onGround && !this.action && this.pos.distanceTo(this.stuckRef) < 0.3) {
                this.path = null;
                this.pathT = 0;
                this.unstick();
            }
            this.stuckT = 0;
            this.stuckRef.copy(this.pos);
        }

        _sphere.center.set(this.pos.x, this.pos.y + this.height * 0.5, this.pos.z);
        _sphere.radius = this.def.cull || 1.6;
        this.onScreen = Enemies.frustum.intersectsSphere(_sphere);
        this.root.position.set(this.pos.x, this.visY, this.pos.z);
        this.root.rotation.y = this.yaw;
        if (this.onScreen || Players.local.pos.distanceTo(this.pos) < 8) {
            this.animate(dt, now);
        }
    }

    // Held by another enemy (a Hoardmane holding up live Caplings it pulled out of its pack): an
    // action with `carry`, `by` (the holder's id), `dy` (how far below the holder's hand), `ox` /
    // `oz` (sideways / forward offset in the holder's frame, so several can hang from one hand) and
    // `turn` (yaw relative to the holder). The holder's `holdPoint(out)` gives the hand position.
    // Minds leave it alone (`lock`, `air`), and the holder ends it, usually with a `launch`. If the
    // holder is gone the host drops it; a puppet waits for the host's next action.
    carried(dt, now) {
        const a = this.action;
        a.t += dt;
        const h = Enemies.get(a.by);
        if (!h || h.dead || !h.holdPoint) {
            if (!this.puppet) {
                this.launch(_ev2.set(0, 0, 0), 0.3);
            }
            return;
        }
        h.holdPoint(_ev);
        const ox = a.ox || 0;
        const oz = a.oz || 0;
        const s = Math.sin(h.yaw);
        const c = Math.cos(h.yaw);
        this.pos.set(_ev.x + ox * c + oz * s, _ev.y + (a.dy || 0), _ev.z - ox * s + oz * c);
        this.vel.set(0, 0, 0);
        this.onGround = false;
        this.visY = this.pos.y;
        this.yaw = this.faceYaw = wrapAngle(h.yaw + (a.turn || 0));
        this.yawVel = 0;
        this.root.position.set(this.pos.x, this.visY, this.pos.z);
        this.root.rotation.y = this.yaw;
        this.onScreen = true;
        this.animate(dt, now);
    }

    dropOff() {
        return false;
    }

    unstick() {
        this.vel.y = 6.5;
        this.vel.x += (Rng.ai() - 0.5) * 3;
        this.vel.z += (Rng.ai() - 0.5) * 3;
        this.onGround = false;
    }

    // Held in place (a root wave got it, `Enemies.slow` with nothing left).
    get rooted() {
        return this.slowMove <= 0;
    }

    locomote(dt) {
        const spd = this.spd * this.slowMove;
        if (this.rooted) {
            if (this.onGround) {
                this.vel.x = this.vel.z = 0;
            }
            // Not stuck, so no hop when it is over.
            this.stuckT = 0;
            return;
        }
        let tx = this.wantS.x * spd;
        let tz = this.wantS.z * spd;
        const ws = Math.hypot(tx, tz);
        if (ws > 0.05 && !this.strafe) {
            const diff = wrapAngle(Math.atan2(tx, tz) - this.yaw);
            const k = clampN(0.15 + 0.85 * Math.cos(diff), 0.15, 1);
            tx *= k;
            tz *= k;
        }
        const dx = tx - this.vel.x;
        const dz = tz - this.vel.z;
        const dv = Math.hypot(dx, dz);
        const speeding = Math.hypot(tx, tz) > Math.hypot(this.vel.x, this.vel.z);
        const lim = (this.onGround ? (speeding ? this.accel : this.decel) : 1.5) * spd * dt;
        const k = dv > lim ? lim / dv : 1;
        this.vel.x += dx * k;
        this.vel.z += dz * k;
    }

    bodyHeight() {
        return this.height * (1 - 0.35 * this.crouch);
    }

    physics(dt) {
        const h = this.bodyHeight();
        const r = this.radius;
        const a = this.action;
        this.vel.y -= GRAV * Twists.gravity() * dt;
        const p = _ev.copy(this.pos);
        p.x += this.vel.x * dt;
        this.slide(p, 'x', r, h);
        p.z += this.vel.z * dt;
        this.slide(p, 'z', r, h);
        p.y += this.vel.y * dt;
        const was = this.onGround;
        this.onGround = false;
        const hit = Enemies.hits(p, r, h);
        if (hit) {
            if (this.vel.y <= 0) {
                p.y = colTop(hit, p.x, p.z);
                this.onGround = true;
            } else {
                p.y = this.pos.y;
            }
            this.vel.y = 0;
        }
        if (!this.onGround && was && this.vel.y <= 0 && p.y > 0 && !(this.action && (this.action.air || this.action.coast))) {
            const y = p.y;
            p.y = y - 0.6;
            const below = Enemies.hits(p, r, h);
            p.y = y;
            const top = below ? colTop(below, p.x, p.z) : -1;
            if (below && top <= y + 1e-3 && top >= y - 0.6) {
                p.y = top;
                this.vel.y = 0;
                this.onGround = true;
            }
        }
        if (p.y <= 0) {
            p.y = 0;
            this.vel.y = 0;
            this.onGround = true;
        }
        this.pos.copy(p);
        if (!was && this.onGround && !(this.action && this.action.air)) {
            this.landed();
        }
    }

    slide(p, axis, r, h) {
        const b = Enemies.hits(p, r, h);
        if (!b) {
            return;
        }
        const y = p.y;
        const top = colTop(b, p.x, p.z);
        const lift = this.onGround || b.slope ? (top - y <= Nav.STEP + 0.1 ? top - y + 1e-3 : 0)
            : (top - y <= 1.1 && this.vel.y > -5 ? top - y + 0.02 : 0);
        if (lift > 0) {
            p.y = y + lift;
            if (!Enemies.hits(p, r, h)) {
                return;
            }
            p.y = y;
        }
        if (this.climbing && top - y < 3.8) {
            this.vel.y = Math.max(this.vel.y, 7.5);
        }
        p[axis] = this.pos[axis];
        this.vel[axis] = 0;
    }

    // The label in the dev overlay. Types with more to say have their own.
    debugText() {
        return `${this.type.toUpperCase()} #${this.id}\nhp ${Math.ceil(this.hp)}/${this.maxHp}`;
    }

    setMood(i) {
        this.mood = i;
    }
    kick() {}
    packState() {
        return null;
    }
    applyState() {}
    scaleHealth(k) {
        this.hp = this.maxHp = Math.round(this.maxHp * k);
    }
    showHit(partId, point) {
        Enemies.fx.burst(point, 5, new THREE.Color(this.def.color), 2.6, 0.55, { grav: 2 });
    }

    packNet() {
        const a = this.action;
        const p = this.pos;
        const v = this.vel;
        const flags = (this.onGround ? 1 : 0) | (this.blockT > 0 ? 2 : 0) | (this.blockZone === 'low' ? 4 : 0) |
            (this.seesPlayer ? 8 : 0) | (this.engaged ? 16 : 0) | (this.side > 0 ? 32 : 0);
        return [
            this.id, Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round(this.yaw * 100),
            Math.round(v.x * 10), Math.round(v.y * 10), Math.round(v.z * 10), flags, Math.round(this.crouch * 100),
            Math.max(0, Enemies.INTENTS.indexOf(this.intent)), this.mood || 0, -1,
            Math.max(0, Math.round(100 * this.hp / this.maxHp)), a ? Math.round(a.t * 100) : -1
        ];
    }

    applyNet(s, i, players) {
        const first = !this.net;
        const n = this.net || (this.net = {});
        n.x = s[i + 1] / 100;
        n.y = s[i + 2] / 100;
        n.z = s[i + 3] / 100;
        n.yaw = s[i + 4] / 100;
        n.vx = s[i + 5] / 10;
        n.vy = s[i + 6] / 10;
        n.vz = s[i + 7] / 10;
        n.crouch = s[i + 9] / 100;
        n.age = 0;
        const f = s[i + 8];
        const a = this.action;
        const climbing = !!a && a.name === 'mantle';
        const ground = !!(f & 1);
        if (!climbing) {
            if (ground && !this.onGround && !first) {
                this.landed();
            }
            this.onGround = ground;
        }
        this.blockT = f & 2 ? 1 : 0;
        this.blockZone = f & 4 ? 'low' : 'high';
        this.seesPlayer = !!(f & 8);
        this.engaged = !!(f & 16);
        this.side = f & 32 ? 1 : -1;
        this.intent = Enemies.INTENTS[s[i + 10]] || 'idle';
        if (this.mood !== s[i + 11]) {
            this.setMood(s[i + 11]);
        }
        this.target = players[s[i + 12]] || null;
        this.hp = this.maxHp * s[i + 13] / 100;
        const t = s[i + 14] / 100;
        if (a && !climbing && t >= 0 && Math.abs(a.t - t) > 0.2) {
            a.t = t;
        }
    }

    setAction(seq, packed) {
        const same = this.actSeq === seq;
        this.actSeq = seq;
        if (!packed) {
            if (!(this.action && this.action.name === 'dying')) {
                this.action = null;
            }
            return;
        }
        const a = Enemies.unpackAction(packed);
        if (same && this.action) {
            for (const k in a) {
                if (!Enemies.VOLATILE[k]) {
                    this.action[k] = a[k];
                }
            }
            return;
        }
        if (same) {
            return;
        }
        a.t = a.t || 0;
        if (a.beats && !a.done) {
            a.done = [];
        }
        this.action = a;
    }

    puppetUpdate(dt, now) {
        if (this.action && this.action.carry) {
            this.carried(dt, now);
            return;
        }
        const n = this.net;
        const a = this.action;
        if (a) {
            a.t += dt;
        }
        if (n) {
            n.age += dt;
            // Launched: predict along a falling arc, so a 20 Hz snapshot still draws a smooth curve.
            const fly = !!a && a.name === 'launched' && !this.onGround;
            const lead = Math.min(n.age, fly ? 0.25 : 0.12);
            _ev.set(n.x + n.vx * lead, n.y + n.vy * lead, n.z + n.vz * lead);
            if (fly) {
                _ev.y = Math.max(_ev.y - 0.5 * GRAV * Twists.gravity() * lead * lead, Enemies.floorAt(_ev.x, n.y, _ev.z));
            }
            if (this.pos.distanceToSquared(_ev) > 25) {
                this.pos.copy(_ev);
            } else {
                this.pos.lerp(_ev, 1 - Math.exp(-16 * dt));
            }
            this.yaw = wrapAngle(this.yaw + wrapAngle(n.yaw - this.yaw) * (1 - Math.exp(-14 * dt)));
            this.vel.set(n.vx, n.vy, n.vz);
            this.crouch += (n.crouch - this.crouch) * (1 - Math.exp(-12 * dt));
        }
        this.visY = this.onGround ? this.visY + (this.pos.y - this.visY) * (1 - Math.exp(-16 * dt)) : this.pos.y;
        _sphere.center.set(this.pos.x, this.pos.y + this.height * 0.5, this.pos.z);
        _sphere.radius = this.def.cull || 1.6;
        this.onScreen = Enemies.frustum.intersectsSphere(_sphere);
        this.root.position.set(this.pos.x, this.visY, this.pos.z);
        this.root.rotation.y = this.yaw;
        if (this.onScreen || Players.local.pos.distanceTo(this.pos) < 8) {
            this.animate(dt, now);
        }
    }

    landed() {}
    animate() {}
}

class Pack {
    constructor() {
        this.members = [];
        this.mem = new Memory();
        this.anger = 0;
        this.lust = 0;
        this.base = 0.15;
        this.mood = 'wary';
        this.engaged = false;
        this.hunting = false;
        this.dirty = true;
        this.roleT = 0;
    }
    get aggression() {
        return clamp01(this.base + this.anger + this.lust);
    }
    share(who, pos, now, vel) {
        this.mem.saw(who, pos, vel, now);
    }
}

class HiveMind {
    constructor(def) {
        this.def = def;
        this.cfg = def.brain;
        this.members = [];
        this.packs = [];
        this.packT = 0;
    }

    add(e) {
        this.members.push(e);
        e.mind = this;
    }
    remove(e) {
        const i = this.members.indexOf(e);
        if (i >= 0) {
            this.members.splice(i, 1);
        }
        if (e.pack) {
            this.leave(e);
        }
    }

    update(dt, now) {
        const targets = Enemies.targets;
        this.packT -= dt;
        if (this.packT <= 0) {
            this.packT = 0.4;
            if (targets.length) {
                for (let i = this.packs.length - 1; i >= 0; i--) {
                    this.assess(this.packs[i], now);
                }
            }
        }
        const cfg = this.cfg;
        for (const e of this.members) {
            if (e.dead) {
                continue;
            }
            if (!targets.length) {
                e.target = null;
                e.seesPlayer = false;
                e.stop();
                continue;
            }
            if (!e.target || !targets.includes(e.target)) {
                this.retarget(e, now);
            }
            Enemies.enterLayer(e);
            if ((e.senseT -= dt) <= 0) {
                e.senseT += cfg.senseEvery;
                this.sense(e, now);
            }
            if ((e.thinkT -= dt) <= 0) {
                e.thinkT += cfg.thinkEvery * (e.engaged ? 1 : 1.6);
                this.think(e, now);
            }
            this.act(e, dt, now);
        }
    }

    retarget(e, now) {
        const K = CONFIG.targeting;
        const list = Enemies.targets;
        const prev = e.target;
        const cur = list.includes(prev) ? prev : null;
        let best = null;
        let bestScore = -Infinity;
        let bestSee = 0;
        let curSee = 0;
        for (const p of list) {
            const see = this.vision(e, p);
            let score = -e.pos.distanceTo(p.pos);
            if (see > 0) {
                score += K.seen;
            }
            if (p === cur) {
                score += K.stick;
                curSee = see;
            }
            if (p === e.hitBy && now - e.hitT < K.attackerFor) {
                score += K.attacker;
            }
            score += this.lure(e, p);
            if (score > bestScore) {
                best = p;
                bestScore = score;
                bestSee = see;
            }
        }
        if (cur && best !== cur && (now < e.targetT || (e.action && e.action.lock))) {
            return curSee;
        }
        if (best !== prev) {
            e.target = best;
            e.targetT = now + K.hold;
            if (prev) {
                this.onRetarget(e, prev);
            }
        }
        return bestSee;
    }

    // What draws an enemy to a target besides distance and sight: a doll's puppet close by.
    lure(e, p) {
        const L = p.lure;
        return L && e.pos.distanceTo(p.pos) < L[1] ? L[0] : 0;
    }

    onRetarget(e) {
        e.path = null;
        e.pathT = 0;
        e.thinkT = 0;
        if (e.pack) {
            e.pack.dirty = true;
        }
    }

    newPack(e) {
        const p = new Pack();
        p.base = this.cfg.baseAggro !== undefined ? this.cfg.baseAggro : 0.15;
        this.packs.push(p);
        this.join(p, e);
        return p;
    }
    join(p, e) {
        if (e.pack === p) {
            return;
        }
        if (e.pack) {
            this.leave(e);
        }
        p.members.push(e);
        e.pack = p;
        p.mem.absorb(e.mem);
        p.dirty = true;
    }
    leave(e) {
        const p = e.pack;
        e.pack = null;
        e.role = null;
        if (!p) {
            return;
        }
        const i = p.members.indexOf(e);
        if (i >= 0) {
            p.members.splice(i, 1);
        }
        p.dirty = true;
        if (!p.members.length) {
            const k = this.packs.indexOf(p);
            if (k >= 0) {
                this.packs.splice(k, 1);
            }
        }
    }
    merge(into, from) {
        if (into === from) {
            return;
        }
        into.mem.absorb(from.mem);
        into.anger = Math.max(into.anger, from.anger);
        into.lust = Math.max(into.lust, from.lust);
        for (const m of from.members.slice()) {
            this.join(into, m);
        }
    }
    memOf(e) {
        return e.pack ? e.pack.mem : e.mem;
    }

    broadcast(e, radius, now) {
        const p = e.pack || this.newPack(e);
        p.mem.absorb(e.mem);
        const kin = [];
        for (const k of this.members) {
            if (k === e || k.dead || k.pos.distanceTo(e.pos) > radius) {
                continue;
            }
            kin.push(k);
            if (k.pack && k.pack !== p) {
                this.merge(p, k.pack);
            } else if (!k.pack) {
                this.join(p, k);
            }
        }
        p.engaged = true;
        p.hunting = true;
        for (const k of kin) {
            this.called(k, e, now);
        }
        Enemies.commFx(e, kin, this.def.color);
        return kin.length;
    }

    assess() {}
    called() {}
    sense() {}
    think() {}
    act() {}
    hear() {}
    vision() {
        return 0;
    }
}

const Enemies = {
    defs: {},
    list: [],
    minds: {},
    nav: null,
    room: null,
    group: null,
    debris: [],
    dying: [],
    shakeAmt: 0,
    slowColor: new THREE.Color(0x8df05a),
    time: 0,
    pathBudget: 0,
    chaseCell: 0,
    targets: [],
    nextId: 1,
    byId: new Map(),
    noKill: new Set(),      // ids of enemies whose deaths are no kill (the Hoard King's pile pieces)
    puppets: false,
    synced: false,
    record: false,
    out: [],
    remote: null,
    partySize: 1,
    countScale: 1,
    healthScale: 1,
    speedScale: 1,
    rateScale: 1,
    netTick: 0,
    // Sent by index in snapshots: only ever add to the end.
    INTENTS: ['idle', 'roam', 'investigate', 'search', 'chase', 'rush', 'flank', 'lurk', 'retreat', 'regen',
        'sit', 'hold', 'dig', 'throw', 'rage', 'plant', 'load', 'fire', 'panic', 'sleep', 'throne', 'charge'],
    VOLATILE: {
        t: true, phase: true, u: true, armW: true, scrab: true, stepW: true, gripped: true, stepped: true,
        done: true, pulse: true, sent: true, hit: true, thud: true
    },
    dev: false,
    overlay: true,
    ready: false,

    register(id, def) {
        def.id = id;
        this.defs[id] = def;
    },

    init() {
        Arsenal.onHit = (hit, shot) => this.onHit(hit, shot);
        Arsenal.onFire = shot => this.onFire(shot);
        Arsenal.onShotEnd = shot => this.onShotEnd(shot);
        CommFX.init();
        EnemyShots.init();
        Hazards.init();
        this.fx = new SporeCloud(1400);
        this.fx.setAmount(DETAIL.particles);
        this.junk = new THREE.Group();
        this.junk.name = 'enemy-debris';
        scene.add(this.junk);
        this.junk.add(this.fx.points);
        this.frustum = new THREE.Frustum();
        this.projM = new THREE.Matrix4();
        this.perf = { ms: 0, fps: 60, t: 0 };

        const hud = document.getElementById('hud');
        this.hitEl = document.createElement('div');
        this.hitEl.style.cssText = 'position:fixed;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;pointer-events:none;opacity:0;' +
            'background:linear-gradient(45deg,transparent 45%,currentColor 45%,currentColor 55%,transparent 55%),linear-gradient(-45deg,transparent 45%,currentColor 45%,currentColor 55%,transparent 55%);' +
            '-webkit-mask:radial-gradient(circle,transparent 4px,#000 5px);mask:radial-gradient(circle,transparent 4px,#000 5px)';
        hud.appendChild(this.hitEl);
        this.hitT = 0;

        DevView.init(hud);
        this.ready = true;
        this.setDev(!!Settings.values.devMode);
        Keys.onPress('devOverlay', e => {
            if (!e.repeat && this.dev) {
                this.overlay = !this.overlay;
                DevView.show(this.dev && this.overlay);
            }
        });
    },

    setDev(on) {
        this.dev = on;
        if (this.ready) {
            DevView.show(on && this.overlay);
        }
    },

    load(room) {
        this.clear();
        this.room = room;
        // Threat scaling for this room (js/threat.js): difficulty, depth, fight time, party items
        // and party size.
        const T = Threat.compute(this.partySize).mult;
        // The room's twist goes on top (js/twists.js).
        this.countScale = Twists.count(T.count);
        this.healthScale = T.hp * Twists.mult('hp');
        this.speedScale = T.speed * Twists.mult('speed');
        this.rateScale = T.rate;
        Players.damageScale = T.damage;
        // Rooms without enemies need these too: the DEV arena's plates, a doll's puppet.
        if (!room.bounds) {
            return;
        }
        this.nav = new NavGrid(room, { radius: 0.48 });
        this.group = new THREE.Group();
        this.group.name = 'enemies';
        room.group.add(this.group);
        for (const spec of room.enemies || []) {
            this.populate(spec);
        }
    },

    // The room's walkable shape changed (the Hoard King's pile caving in): a fresh nav grid, and
    // every cached path or wide grid built on the old one is dropped.
    rebuildNav() {
        if (!this.room || !this.nav) {
            return;
        }
        const t0 = performance.now();
        this.nav = new NavGrid(this.room, { radius: 0.48 });
        for (const id in this.minds) {
            if (this.minds[id].big) {
                this.minds[id].big = null;
            }
        }
        for (const e of this.list) {
            e.path = null;
            e.goalCell = -1;
            e.dbgCells = null;
        }
        if (this.dev) {
            console.log('nav rebuilt in ' + (performance.now() - t0).toFixed(1) + ' ms');
        }
    },

    clear() {
        if (this.group && this.group.parent) {
            this.group.parent.remove(this.group);
        }
        for (const d of this.debris) {
            this.junk.remove(d.mesh);
        }
        this.debris.length = 0;
        for (const e of this.list) {
            DevView.drop(e);
            e.dropBatch();
            if (e.root.parent) {
                e.root.parent.remove(e.root);
            }
        }
        for (const e of this.dying) {
            e.dropBatch();
            this.junk.remove(e.root);
        }
        this.dying.length = 0;
        this.shakeAmt = 0;
        this.list.length = 0;
        this.byId.clear();
        this.noKill.clear();
        this.nextId = 1;
        this.puppets = false;
        this.synced = false;
        this.out.length = 0;
        this.minds = {};
        this.group = null;
        this.nav = null;
        this.room = null;
        this.blast = null;
        this.fx.reset();
        Blood.clear();
        Stakes.clear();
        CommFX.clear();
        EnemyShots.clear();
        Hazards.clear();
        DamageNumbers.clear();
        DevView.reset();
    },

    populate(spec) {
        const nav = this.nav;
        // `spec.at`: one at each of these exact points ([x, y, z]); no count, no world randomness
        // (the Hoard King, its pile supports and mounds).
        if (spec.at) {
            for (const p of spec.at) {
                this.spawn(spec.type, p[0], p[1], p[2]);
            }
            return;
        }
        const k = this.countScale;
        // With teammates every spec gets at least one more (as before the threat score).
        const floor = this.partySize > 1 && k > 1 ? 1 : 0;
        const grow = n => floor ? Math.max(n + floor, Math.round(n * k)) : Math.round(n * k);
        let count = Array.isArray(spec.count)
            ? grow(spec.count[0]) + Math.floor(Rng.w() * (grow(spec.count[1]) - grow(spec.count[0]) + 1))
            : grow(spec.count || 1);
        // `spec.max` caps the count after co-op scaling (the Hoardmane: at most 2 in a room).
        if (spec.max) {
            count = Math.min(count, spec.max);
        }
        const spawnZ = this.room.spawn.z;
        // A def may add its own test for where it can stand (`spawnFits`: room for a big body).
        const def = this.defs[spec.type];
        const fits = def && def.spawnFits;
        const ok = i => !nav.blocked[i] && !nav.over[i] && nav.cz(i) < spawnZ - 18 &&
            this.list.every(e => Math.hypot(e.pos.x - nav.cx(i), e.pos.z - nav.cz(i)) > 2 + (fits ? e.radius : 0)) &&
            (!fits || fits(nav, i, this.room));
        const anchors = [];
        let left = count;
        while (left > 0) {
            const size = Math.min(left, RoomKit.pick(spec.clusters || [1, 2, 2, 3]));
            left -= size;
            let a = -1;
            for (let t = 0; t < 30; t++) {
                a = nav.randomCell(ok);
                if (a < 0 || anchors.every(b => Math.hypot(nav.cx(a) - nav.cx(b), nav.cz(a) - nav.cz(b)) > 10)) {
                    break;
                }
            }
            if (a < 0) {
                break;
            }
            anchors.push(a);
            for (let k = 0; k < size; k++) {
                const c = k === 0 ? a : nav.nearest(nav.cx(a) + RoomKit.rand(-3, 3), nav.cz(a) + RoomKit.rand(-3, 3), ok, 8);
                if (c >= 0) {
                    this.spawn(spec.type, nav.cx(c), nav.h[c], nav.cz(c));
                }
            }
        }
    },

    spawn(type, x, y, z) {
        const def = this.defs[type];
        const mind = this.minds[type] || (this.minds[type] = def.mind(def));
        const e = def.create(def, x, y, z);
        this.group.add(e.root);
        e.id = this.nextId++;
        if (def.noKill) {
            this.noKill.add(e.id);
        }
        this.byId.set(e.id, e);
        this.list.push(e);
        mind.add(e);
        e.root.position.copy(e.pos);
        if (this.healthScale !== 1) {
            e.scaleHealth(this.healthScale);
        }
        e.spd = this.speedScale;
        e.atk = this.rateScale;
        Twists.onSpawn(e);
        return e;
    },

    // An enemy that joins mid-fight (a Capling pulled out of a Hoardmane's pack). Host only. Its
    // looks are picked from the AI stream, so the seeded world stream (layout, spawns, loot) is
    // untouched by when or how often this happens. Guests get it through an `n` event, which holds
    // the same row as `fullState`.
    // `dress(e)` runs before that event goes out (a room twist changing its size or side).
    spawnLive(type, x, y, z, dress) {
        if (this.puppets || !this.group || !this.defs[type]) {
            return null;
        }
        const w = Rng.w;
        Rng.w = Rng.ai;
        let e;
        try {
            e = this.spawn(type, x, y, z);
        } finally {
            Rng.w = w;
        }
        // Mid-fight spawns (thrown Caplings, pods) drop no Spores; the DEV arena clears this.
        e.noLoot = true;
        if (dress) {
            dress(e);
        }
        const r = v => Math.round(v * 100) / 100;
        this.emit(['n', e.id, e.type, r(e.pos.x), r(e.pos.y), r(e.pos.z), r(e.yaw), e.packState(), 0, null, Twists.packOf(e)]);
        return e;
    },

    // ---- guests: enemies are puppets driven by the host

    loadPuppets(room) {
        this.clear();
        this.room = room;
        this.puppets = true;
        if (room.bounds) {
            this.nav = new NavGrid(room, { radius: 0.48 });
        }
        this.group = new THREE.Group();
        this.group.name = 'enemies';
        room.group.add(this.group);
    },

    spawnPuppets(list) {
        for (const row of list) {
            const def = this.defs[row[1]];
            if (!def || this.byId.has(row[0])) {
                continue;
            }
            const e = def.create(def, row[2], row[3], row[4]);
            e.id = row[0];
            e.puppet = true;
            if (def.noKill) {
                this.noKill.add(e.id);
            }
            e.yaw = e.faceYaw = row[5];
            this.group.add(e.root);
            e.root.position.copy(e.pos);
            e.root.rotation.y = e.yaw;
            this.byId.set(e.id, e);
            this.list.push(e);
            if (row[6]) {
                e.applyState(row[6]);
            }
            if (row[9]) {
                Twists.dress(e, +row[9][0] || 1, row[9][1] | 0);
            }
            e.setAction(row[7], row[8]);
        }
        this.synced = true;
    },

    applySnapshot(s, players) {
        for (let i = 0; i + 14 < s.length; i += 15) {
            const e = this.byId.get(s[i]);
            if (e) {
                e.applyNet(s, i, players);
            }
        }
    },

    applyEvents(list) {
        for (const ev of list) {
            const kind = ev[0];
            if (kind === 'n') {
                this.spawnPuppets([ev.slice(1)]);
                continue;
            }
            if (kind === 'f' || kind === 'x') {
                EnemyShots.fromNet(ev);
                continue;
            }
            if (kind === 'z' || kind === 'q') {
                Hazards.fromNet(ev);
                continue;
            }
            // Chain lightning: x, y, z of every point it runs through.
            if (kind === 'l') {
                const pts = [];
                for (let i = 1; i + 2 < ev.length; i += 3) {
                    pts.push(new THREE.Vector3(ev[i], ev[i + 1], ev[i + 2]));
                }
                Magic.showChain(pts);
                continue;
            }
            // A clap or a puppet went off: what, where, how far.
            if (kind === 'c') {
                Magic.showBlast(ev[1], new THREE.Vector3(ev[2], ev[3], ev[4]), ev[5], ev[6]);
                continue;
            }
            if (kind === 'g') {
                Twists.vanish(this.byId.get(ev[1]));
                continue;
            }
            // Marked by a twist after it joined (the dev twist room).
            if (kind === 'm') {
                const e = this.byId.get(ev[1]);
                if (e && e.mark !== ev[3]) {
                    Twists.dress(e, +ev[2] || 1, ev[3] | 0);
                }
                continue;
            }
            if (kind === 'v') {
                const from = new THREE.Vector3(ev[1], ev[2], ev[3]);
                for (const id of ev[5]) {
                    const kin = this.byId.get(id);
                    if (kin) {
                        CommFX.vine(from, kin.pos, ev[4]);
                    }
                }
                continue;
            }
            const e = this.byId.get(ev[1]);
            if (!e) {
                continue;
            }
            if (kind === 'h') {
                e.showHit(ev[2], new THREE.Vector3(ev[3], ev[4], ev[5]), new THREE.Vector3(ev[6], 0, ev[7]), ev[8], ev[9]);
            } else if (kind === 'b') {
                this.showBleed(e, ev[2], ev[3]);
            } else if (kind === 'j') {
                Stakes.show(e, ev[2], new THREE.Vector3(ev[3], ev[4], ev[5]), new THREE.Vector3(ev[6], ev[7], ev[8]), ev[9]);
            } else if (kind === 'r') {
                Magic.showRoot(e, ev[2]);
            } else if (kind === 'y') {
                Magic.showSymbols(e, ev[2], ev[3], ev[4]);
            } else if (kind === 'i') {
                Magic.showRot(e, ev[2]);
            } else if (kind === 'k') {
                e.kick(ev[2], new THREE.Vector3(ev[3], 0, ev[4]));
            } else if (kind === 'd') {
                if (e.die) {
                    e.lastHeavy = !!ev[5];
                    e.die(new THREE.Vector3(ev[2], ev[3], ev[4]));
                } else {
                    this.remove(e);
                }
            } else if (kind === 'a') {
                e.setAction(ev[2], ev[3]);
            } else if (kind === 'p') {
                e.applyState(ev[2]);
            }
        }
    },

    updatePuppets(dt) {
        this.time += dt;
        const now = this.time;
        this.projM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        this.frustum.setFromProjectionMatrix(this.projM);
        for (const e of this.list) {
            if (!e.dead) {
                e.puppetUpdate(dt, now);
                if (!e.dead) {
                    e.syncBatch();
                }
            }
        }
        for (let i = this.list.length - 1; i >= 0; i--) {
            if (this.list[i].dead) {
                this.list.splice(i, 1);
            }
        }
        this.pushLocal();
        this.effects(dt, now);
        if (this.dev && this.overlay) {
            DevView.draw(this, now);
        }
    },

    pushLocal() {
        if (!Players.local.inRoom || Players.local.down) {
            return;
        }
        for (const a of this.list) {
            const dx = Player.pos.x - a.pos.x;
            const dz = Player.pos.z - a.pos.z;
            const min = a.radius + CONFIG.radius + 0.05;
            const d2 = dx * dx + dz * dz;
            if (!a.dead && d2 < min * min && d2 > 1e-6 && Math.abs(Player.pos.y - a.pos.y) < 1.4) {
                const d = Math.sqrt(d2);
                const o = min - d;
                const p = _ev2.copy(Player.pos);
                p.x += dx / d * o * 0.6;
                p.z += dz / d * o * 0.6;
                if (!Player.hits(p)) {
                    Player.pos.copy(p);
                }
            }
        }
    },

    // ---- host: what guests need to draw the enemies

    emit(ev) {
        if (this.record) {
            this.out.push(ev);
        }
    },

    packValue(v) {
        if (typeof v === 'number') {
            return Math.round(v * 1000) / 1000;
        }
        if (typeof v === 'string' || typeof v === 'boolean') {
            return v;
        }
        if (v && v.isVector3) {
            return { v: [Math.round(v.x * 1000) / 1000, Math.round(v.y * 1000) / 1000, Math.round(v.z * 1000) / 1000] };
        }
        if (Array.isArray(v)) {
            return v.map(x => this.packValue(x)).filter(x => x !== undefined);
        }
        return undefined;
    },

    packAction(a) {
        const out = {};
        for (const k in a) {
            const v = this.packValue(a[k]);
            if (v !== undefined) {
                out[k] = v;
            }
        }
        return out;
    },

    reviveValue(v) {
        if (Array.isArray(v)) {
            return v.map(x => this.reviveValue(x));
        }
        if (v && typeof v === 'object' && Array.isArray(v.v)) {
            return new THREE.Vector3(+v.v[0] || 0, +v.v[1] || 0, +v.v[2] || 0);
        }
        return v;
    },

    unpackAction(packed) {
        const a = {};
        for (const k in packed) {
            a[k] = this.reviveValue(packed[k]);
        }
        a.name = String(a.name || '');
        return a;
    },

    actionSig(a) {
        let sig = '';
        for (const k in a) {
            if (!this.VOLATILE[k]) {
                const v = this.packValue(a[k]);
                if (v !== undefined) {
                    sig += k + ':' + JSON.stringify(v) + ';';
                }
            }
        }
        return sig;
    },

    diff(e) {
        const a = e.action;
        if (a !== e.netAct) {
            e.netAct = a;
            e.netSeq = (e.netSeq || 0) + 1;
            e.netSig = null;
        }
        const sig = a ? this.actionSig(a) : '';
        if (sig !== e.netSig) {
            e.netSig = sig;
            this.out.push(['a', e.id, e.netSeq, a ? this.packAction(a) : null]);
        }
        if ((this.netTick + e.id) % 5 === 0) {
            const st = e.packState();
            const key = st ? st.join() : '';
            if (key !== e.netState) {
                e.netState = key;
                if (st) {
                    this.out.push(['p', e.id, st]);
                }
            }
        }
    },

    snapshot(indexOf) {
        const s = [];
        this.netTick++;
        for (const e of this.list) {
            if (e.dead) {
                continue;
            }
            this.diff(e);
            const row = e.packNet();
            row[12] = e.target ? indexOf(e.target) : -1;
            for (const v of row) {
                s.push(v);
            }
        }
        return s;
    },

    fullState() {
        const r = v => Math.round(v * 100) / 100;
        const out = [];
        for (const e of this.list) {
            if (e.dead) {
                continue;
            }
            this.diff(e);
            out.push([
                e.id, e.type, r(e.pos.x), r(e.pos.y), r(e.pos.z), r(e.yaw), e.packState(), e.netSeq || 0,
                e.action ? this.packAction(e.action) : null, Twists.packOf(e)
            ]);
        }
        return out;
    },

    remoteShot(shot, hits, miss, fired) {
        const rank = { shell: 1, flesh: 2, break: 3, crit: 4, kill: 5 };
        let best = null;
        const better = res => {
            if (res && (!best || rank[res] > rank[best])) {
                best = res;
            }
        };
        if (fired) {
            this.onFire(shot);
        } else {
            this.blast = null;
        }
        for (const h of hits) {
            const e = this.byId.get(h[0]);
            const found = e && !e.dead && e.partById ? e.partById(h[1]) : null;
            const point = new THREE.Vector3(+h[2] || 0, +h[3] || 0, +h[4] || 0);
            if (!found || point.distanceTo(e.pos) > Math.max(5, e.height + 1.5)) {
                continue;
            }
            better(this.applyHit(e, found.part, { point, object: found.mesh }, shot));
        }
        if (miss && this.nav) {
            this.noise(miss, 7, 'impact', shot.origin, shot.by);
        }
        better(this.finishShot(shot));
        return best;
    },

    get(id) {
        return this.byId.get(id) || null;
    },

    remove(e) {
        e.dead = true;
        this.byId.delete(e.id);
        if (e.root.parent) {
            e.root.parent.remove(e.root);
        }
        if (e.mind) {
            e.mind.remove(e);
        }
        DevView.drop(e);
    },

    kill(e) {
        e.dead = true;
        this.byId.delete(e.id);
        // Spores and EXP for the kill: host side only (puppet deaths are the host's kills), never for enemies
        // that joined mid-fight (`noLoot`) or are no kill.
        if (!this.puppets && !e.noLoot && !e.def.noKill) {
            Spores.onKill(e);
            Levels.onKill(e);
        }
        if (!this.puppets && !e.def.noKill) {
            Twists.onDeath(e);
        }
        if (!this.puppets) {
            Magic.onDeath(e);
        }
        e.dropBatch();
        if (e.mind) {
            e.mind.remove(e);
        }
        DevView.drop(e);
        this.junk.attach(e.root);
        this.dying.push(e);
    },

    shake(amount, pos) {
        const d = pos ? pos.distanceTo(Players.local.pos) : 0;
        const k = amount * clamp01(1 - d / 14);
        if (k > this.shakeAmt) {
            this.shakeAmt = k;
        }
    },

    applyShake(dt) {
        const s = this.shakeAmt;
        if (s <= 0.001) {
            return;
        }
        camera.position.x += (Math.random() - 0.5) * s * 0.1;
        camera.position.y += (Math.random() - 0.5) * s * 0.1;
        camera.rotation.z += (Math.random() - 0.5) * s * 0.03;
        this.shakeAmt = Math.max(0, s - dt * 3);
    },

    hits(p, r, h) {
        for (const b of this.room.colliders) {
            if (!b.off && p.x + r > b.min.x && p.x - r < b.max.x && p.z + r > b.min.z && p.z - r < b.max.z &&
                p.y + h > b.min.y && p.y < colTop(b, p.x, p.z) - 1e-4) {
                return b;
            }
        }
        return null;
    },

    update(dt) {
        if (this.puppets) {
            this.updatePuppets(dt);
            return;
        }
        if (!this.nav) {
            return;
        }
        const t0 = performance.now();
        this.time += dt;
        const now = this.time;
        this.pathBudget = 3;
        this.targets = Puppets.addTargets(Twists.addTargets(Turrets.addTargets(Players.active())));
        this.readPlayers(dt);
        this.projM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        this.frustum.setFromProjectionMatrix(this.projM);

        for (const id in this.minds) {
            this.minds[id].update(dt, now);
        }
        this.separate();
        for (const e of this.list) {
            if (!e.dead) {
                this.enterLayer(e);
                e.update(dt, now);
                if (!e.dead) {
                    e.syncBatch();
                }
            }
        }
        this.enterLayer(null);
        for (let i = this.list.length - 1; i >= 0; i--) {
            if (this.list[i].dead) {
                this.list.splice(i, 1);
            }
        }
        this.effects(dt, now);

        const P = this.perf;
        P.ms += (performance.now() - t0 - P.ms) * 0.1;
        P.fps += (1 / Math.max(dt, 1e-3) - P.fps) * 0.1;
        if (this.dev && this.overlay) {
            DevView.draw(this, now);
        }
    },

    effects(dt, now) {
        for (let i = this.dying.length - 1; i >= 0; i--) {
            const e = this.dying[i];
            // Low gravity: the body drifts up while its own death animation plays.
            const lift = Twists.drift() * dt;
            e.root.position.y -= e.lift || 0;
            if (e.updateDying(dt, now)) {
                this.junk.remove(e.root);
                this.dying.splice(i, 1);
                continue;
            }
            e.lift = (e.lift || 0) + lift;
            e.root.position.y += e.lift;
        }
        this.updateDebris(dt);
        EnemyShots.update(dt);
        Hazards.update(dt);
        this.updateSlows(dt, now);
        this.updateBleed(dt, now);
        this.fx.update(dt);
        Blood.update(dt);
        Stakes.update(dt);
        CommFX.update(dt);
        this.applyShake(dt);
        this.hitT = Math.max(0, this.hitT - dt);
        this.hitEl.style.opacity = (this.hitT / 0.18).toFixed(2);
    },

    enterLayer(e) {
        const nav = this.nav;
        if (!nav) {
            return;
        }
        const T = (e && e.target) || this.targets[0];
        let low = !(T && T.nav.top);
        if (low && e) {
            const c = nav.cell(e.pos.x, e.pos.z);
            if (e.pos.y > nav.hLow[c] + 1.2) {
                low = false;
            }
        }
        nav.setLayer(low);
        this.chaseCell = T ? T.nav.cells[low ? 1 : 0] : 0;
    },

    readPlayers(dt) {
        const nav = this.nav;
        for (const P of this.targets) {
            const pos = P.pos;
            const c0 = nav.cell(pos.x, pos.z);
            const py = P.onGround ? pos.y : this.floorAt(pos.x, pos.y, pos.z);
            P.nav.floor = py;
            P.nav.top = !!nav.deck[c0] && py > nav.hTop[c0] - 1.2;
            for (const low of [false, true]) {
                nav.setLayer(low);
                let c = c0;
                if (nav.blocked[c] || nav.over[c] || Math.abs(py - nav.h[c]) > 1.2) {
                    let n = nav.nearest(pos.x, pos.z, i => nav.open(i) && !nav.over[i] && Math.abs(nav.h[i] - py) < 1.2, 10);
                    if (n < 0) {
                        n = nav.nearest(pos.x, pos.z, i => nav.open(i) && !nav.over[i], 10);
                    }
                    if (n >= 0) {
                        c = n;
                    }
                }
                P.nav.cells[low ? 1 : 0] = c;
            }
        }
        this.enterLayer(null);

        for (const P of this.targets) {
            const s = P.step;
            const sp = Math.hypot(P.vel.x, P.vel.z);
            if (P.onGround) {
                if (!s.ground && s.vy < -9) {
                    this.noise(P.pos, 9, 'land', null, P);
                }
                s.t -= dt * sp;
                if (sp > 1 && s.t <= 0) {
                    s.t = 1.7;
                    const loud = P.sprinting ? 14 : 5;
                    this.noise(P.pos, loud, 'step', null, P, P.crouching ? Math.min(loud, CONFIG.crouch.step) : loud);
                }
            } else {
                s.vy = P.vel.y;
            }
            s.ground = P.onGround;
        }
    },

    separate() {
        const L = this.list;
        for (let i = 0; i < L.length; i++) {
            const a = L[i];
            if (a.dead || a.fixed) {
                continue;
            }
            for (let j = i + 1; j < L.length; j++) {
                const b = L[j];
                if (b.dead || b.fixed || Math.abs(a.pos.y - b.pos.y) > 1.2) {
                    continue;
                }
                const dx = b.pos.x - a.pos.x;
                const dz = b.pos.z - a.pos.z;
                const min = a.radius + b.radius;
                const d2 = dx * dx + dz * dz;
                if (d2 < min * min && d2 > 1e-6) {
                    const d = Math.sqrt(d2);
                    const push = (min - d) * 3;
                    a.vel.x -= dx / d * push;
                    a.vel.z -= dz / d * push;
                    b.vel.x += dx / d * push;
                    b.vel.z += dz / d * push;
                }
            }
            for (const P of this.targets) {
                const dx = P.pos.x - a.pos.x;
                const dz = P.pos.z - a.pos.z;
                const min = a.radius + CONFIG.radius + 0.05;
                const d2 = dx * dx + dz * dz;
                if (d2 < min * min && d2 > 1e-6 && Math.abs(P.pos.y - a.pos.y) < 1.4) {
                    const d = Math.sqrt(d2);
                    const o = min - d;
                    a.vel.x -= dx / d * o * 4;
                    a.vel.z -= dz / d * o * 4;
                    if (P.local) {
                        const p = _ev2.copy(Player.pos);
                        p.x += dx / d * o * 0.6;
                        p.z += dz / d * o * 0.6;
                        if (!Player.hits(p)) {
                            Player.pos.copy(p);
                        }
                    }
                }
            }
        }
    },

    onHit(hit, shot) {
        let o = hit.object;
        let part = null;
        let e = null;
        while (o) {
            if (!part && o.userData.part) {
                part = o.userData.part;
            }
            if (o.userData.enemy) {
                e = o.userData.enemy;
                break;
            }
            if (o.userData.struck) {
                // Something in the room that feels a shot, but is no enemy (the treasure cave's plant).
                o.userData.struck(hit, shot);
                return;
            }
            o = o.parent;
        }
        if (e && !e.dead) {
            if (this.puppets) {
                if (this.remote) {
                    this.remote.hit(e, part, hit, shot);
                }
                return;
            }
            this.hitmark(this.applyHit(e, part, hit, shot));
            return;
        }
        if (this.puppets) {
            if (this.remote) {
                this.remote.miss(hit, shot);
            }
            return;
        }
        if (this.nav) {
            this.noise(hit.point, 7, 'impact', shot.origin || (shot.by || Players.local).pos, shot.by || Players.local);
        }
    },

    // Slows an enemy (host): `move` and `atk` are what is left of its move speed and attack rate
    // (0.65 = 35% slower) for `dur` seconds. `key` names the source: hitting again with the same one
    // only restarts its time. Slows do not add up, the strongest running one counts. `def.slowResist`
    // is the share a boss takes. On a guest's puppet it only shows the drips.
    slow(e, key, move, atk, dur) {
        if (!e || e.dead || e.friend || e.immune || e.def.noKill || !(dur > 0)) {
            return;
        }
        const share = e.def.slowResist === undefined ? 1 : e.def.slowResist;
        e.slows = e.slows || {};
        e.slows[key] = { move: 1 - (1 - move) * share, atk: 1 - (1 - atk) * share, until: this.time + dur };
    },

    updateSlows(dt, now) {
        for (const e of this.list) {
            if (!e.slows || e.dead) {
                continue;
            }
            let move = 1;
            let atk = 1;
            let left = 0;
            for (const key in e.slows) {
                const s = e.slows[key];
                if (now >= s.until) {
                    delete e.slows[key];
                    continue;
                }
                left++;
                move = Math.min(move, s.move);
                atk = Math.min(atk, s.atk);
            }
            if (!this.puppets) {
                e.slowMove = move;
                e.slowAtk = atk;
            }
            if (!left) {
                e.slows = null;
            } else if (e.slows.slime && this.fx && Math.random() < dt * 9) {
                const a = Math.random() * Math.PI * 2;
                _ev.set(e.pos.x + Math.cos(a) * e.radius, e.pos.y + e.height * (0.2 + 0.5 * Math.random()), e.pos.z + Math.sin(a) * e.radius);
                this.fx.burst(_ev, 1, this.slowColor, 0.3, 0.6, { grav: 7 });
            }
        }
    },

    // Makes an enemy bleed (host): one more stack of `o` { dps: damage a second per stack, max: stacks,
    // time: seconds after the last hit, tick: seconds between hurts }. Every player has their own stacks
    // on it. The damage ignores armour. Guests get the drips through event `b`.
    bleed(e, by, o) {
        if (this.puppets || !e || e.dead || e.friend || e.immune || e.def.noKill) {
            return;
        }
        const all = e.bleeds || (e.bleeds = new Map());
        // `o.key`: a wound of its own, beside what else this player makes it bleed with.
        const key = by.id + (o.key ? '/' + o.key : '');
        let B = all.get(key);
        if (!B) {
            all.set(key, B = { by, n: 0, t: 0 });
        }
        B.n = Math.min(o.max, B.n + 1);
        B.dps = o.dps;
        B.tick = o.tick;
        B.until = this.time + o.time;
        let n = 0;
        for (const b of all.values()) {
            n += b.n;
        }
        this.showBleed(e, n, o.time);
        this.emit(['b', e.id, n, o.time]);
    },

    showBleed(e, n, time) {
        e.bleedN = n;
        e.bleedT = this.time + time;
    },

    updateBleed(dt, now) {
        for (const e of this.list) {
            if (e.dead) {
                continue;
            }
            if (now < e.bleedT && Math.random() < dt * (8 + 3 * Math.min(10, e.bleedN))) {
                this.bleedDrip(e, 1);
            }
            if (!e.bleeds || this.puppets) {
                continue;
            }
            for (const [id, B] of e.bleeds) {
                B.t += dt;
                const over = now >= B.until;
                if (B.t >= B.tick || over) {
                    this.drain(e, B.n * B.dps * B.t, B.by);
                    B.t = 0;
                }
                if (over) {
                    e.bleeds.delete(id);
                }
                if (e.dead) {
                    break;
                }
            }
        }
    },

    bleedDrip(e, count) {
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const x = Math.cos(a);
            const z = Math.sin(a);
            Blood.drop(e.pos.x + x * e.radius, e.pos.y + e.height * (0.35 + 0.4 * Math.random()), e.pos.z + z * e.radius,
                x * 0.5, 0.6 * Math.random(), z * 0.5, 0.07 + 0.05 * Math.random());
        }
    },

    // Host: health lost to bleeding (or `kind` 'burn', 'rot': js/magic.js). No blow behind it: no flinch, no
    // armour, no hit marker (but a kill has one). It still stops at an energy shield and at a boss's phase
    // limits.
    drain(e, amount, by, kind = 'bleed') {
        const shot = { weapon: kind, mode: kind, damage: amount, dirs: [], by, origin: by.eye.clone(), remote: !by.local, dealt: [] };
        const point = new THREE.Vector3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z);
        let d = amount * this.harm(e, shot);
        d *= Twists.soak(e, d, point, shot);
        if (e.absorb) {
            d = e.absorb(d);
        }
        const before = e.hp;
        e.hp -= d;
        if (kind === 'bleed') {
            this.bleedDrip(e, 4);
        }
        if (e.hp <= 0) {
            kind = 'kill';
            e.lastHeavy = false;
            e.die(point.clone().sub(shot.origin).setY(0).normalize());
        }
        this.dealt(e, before - Math.max(0, e.hp), point, kind, shot);
        if (by.local) {
            this.hitmark(kind);
        } else if (Coop.running && shot.dealt.length) {
            Net.sendTo(by.id, { t: 'hm', k: kind, d: shot.dealt });
        }
    },

    applyHit(e, part, hit, shot) {
        if (e.friend) {
            return null;
        }
        const from = shot.origin || (shot.by || Players.local).eye;
        const dir = _ev2.copy(hit.point).sub(from).normalize().clone();
        if (this.blast && this.blast.shot === shot) {
            let list = this.blast.by.get(e);
            if (!list) {
                this.blast.by.set(e, list = []);
            }
            list.push({ part, hit, dir });
            return null;
        }
        // The weapon's own business with whoever it hits (the wrench marks it for its turrets).
        const def = Weapons.get(shot.weapon);
        if (def && def.struck) {
            def.struck(shot, e);
        }
        const before = e.hp;
        const shape = this.shapeHit(e, hit, shot);
        const damage = shot.damage * (shape ? shape.scale : 1) * this.harm(e, shot);
        // Share of it that gets past the enemy's energy shield (a room twist).
        const through = Twists.soak(e, damage, hit.point, shot);
        if (!through) {
            return 'shell';
        }
        const kind = e.takeHit(damage * through, part, hit, dir, shot);
        this.dealt(e, before - Math.max(0, e.hp), hit.point, kind, shot);
        Twists.afterHit(e, shot, hit.point);
        // What the weapon does once the damage is in (the wand's lightning, the staff's roots).
        if (def && def.landed) {
            def.landed(shot, e, hit.point, part);
        }
        if (shape && shape.push && !e.dead && e.launch) {
            e.launch(shape.push, shape.stun);
        }
        return kind;
    },

    // What this enemy takes of any damage: more under some room twists and with a stake in it.
    harm(e, shot) {
        return Twists.hitScale(e, shot) * Stakes.scale(e);
    },

    // A weapon's `def.shapeHit(shot, e, hit)` gives one enemy's share of a shot: `scale` (damage
    // multiplier), `push` (launch velocity) and `stun`. Runs on the host only, for local and guest
    // shots alike, and works only from shot data, so a guest cannot choose its own numbers.
    shapeHit(e, hit, shot) {
        const def = Weapons.get(shot.weapon);
        return def && def.shapeHit ? def.shapeHit(shot, e, hit) : null;
    },

    // Health a shot took off an enemy, for damage numbers. Only the shooter sees them: a guest's
    // amounts are collected on the shot and sent back in the host's `hm` reply.
    dealt(e, amount, point, kind, shot) {
        if (!kind || !(amount > 0)) {
            return;
        }
        if (shot && shot.remote) {
            if (shot.dealt && shot.dealt.length < 24) {
                const r = v => Math.round(v * 100) / 100;
                shot.dealt.push([e.id, r(amount), r(point.x), r(point.y), r(point.z), kind]);
            }
            return;
        }
        // A turret's shot counts for the player who placed it (`owner`).
        const who = shot && (shot.owner || shot.by);
        if (!who || who === Players.local) {
            DamageNumbers.add(e.id, amount, point, kind);
            Twists.onMyDamage(amount);
            RunStats.hit(amount);
            if (kind === 'kill' && !e.def.noKill) {
                RunStats.kill();
                Twists.onMyKill();
            }
        }
    },

    onShotEnd(shot) {
        if (this.puppets) {
            if (this.remote) {
                this.remote.end(shot);
            }
            return;
        }
        this.hitmark(this.finishShot(shot));
    },

    finishShot(shot) {
        const b = this.blast;
        this.blast = null;
        if (!b || b.shot !== shot) {
            return null;
        }
        const rank = { shell: 1, flesh: 2, break: 3, crit: 4, kill: 5 };
        let best = null;
        for (const [e, hits] of b.by) {
            if (e.dead) {
                continue;
            }
            const before = e.hp;
            const base = shot.damage;
            shot.damage = base * this.harm(e, shot);
            const through = Twists.soak(e, shot.damage * hits.length, hits[0].hit.point, shot);
            if (!through) {
                shot.damage = base;
                best = best || 'shell';
                continue;
            }
            shot.damage *= through;
            const res = e.takeBlast ? e.takeBlast(hits, shot) : hits.map(h => e.takeHit(shot.damage, h.part, h.hit, h.dir, shot)).pop();
            shot.damage = base;
            const at = new THREE.Vector3();
            for (const h of hits) {
                at.add(h.hit.point);
            }
            this.dealt(e, before - Math.max(0, e.hp), at.divideScalar(hits.length), res, shot);
            if (res && (!best || rank[res] > rank[best])) {
                best = res;
            }
        }
        return best;
    },

    onFire(shot) {
        if (this.puppets) {
            if (this.remote) {
                this.remote.fire(shot);
            }
            return;
        }
        this.blast = shot.dirs.length > 1 ? { shot, by: new Map() } : null;
        if (!this.nav) {
            return;
        }
        const def = Weapons.get(shot.weapon);
        const loud = (def && def.noise) || { shotgun: 42, rifle: 34, pistols: 28, sniper: 58 }[shot.weapon] || 32;
        const by = shot.by || Players.local;
        this.noise(by.pos, loud, 'shot', null, by);
    },

    // `calm` (optional) is the radius heard by enemies that have not engaged yet, e.g. crouched steps.
    // Engaged enemies always hear the full radius.
    noise(pos, radius, kind, src, by, calm) {
        for (const e of this.list) {
            if (e.dead) {
                continue;
            }
            const r = (calm === undefined || e.engaged ? radius : calm) * (e.def.hearing || 1);
            const d = e.pos.distanceTo(pos);
            if (d < r) {
                e.mind.hear(e, { pos, src: src || pos, loud: 1 - d / r, kind, by: by || null }, this.time);
            }
        }
    },

    hitmark(kind) {
        const mode = Settings.values.hitmarkers;
        if (!kind || kind === 'bleed' || kind === 'burn' || kind === 'rot' || mode === 'off') {
            return;
        }
        this.hitEl.style.color = mode === 'white' ? '#fff' : DamageNumbers.colors[kind] || '#fff';
        this.hitT = kind === 'kill' ? 0.3 : 0.18;
    },

    commFx(from, kin, color) {
        if (this.record && kin.length) {
            this.out.push([
                'v', Math.round(from.pos.x * 100) / 100, Math.round(from.pos.y * 100) / 100, Math.round(from.pos.z * 100) / 100,
                color && color.isColor ? color.getHex() : color, kin.map(k => k.id)
            ]);
        }
        for (const k of kin) {
            CommFX.vine(from.pos, k.pos, color);
        }
    },

    detach(mesh, vel, life = 2) {
        mesh.updateWorldMatrix(true, false);
        this.junk.attach(mesh);
        mesh.userData.part = null;
        this.debris.push({
            mesh, vel: vel.clone(), life, t: 0, settled: false,
            spin: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9)
        });
    },

    floorAt(x, y, z) {
        let best = 0;
        if (!this.room) {
            return best;
        }
        for (const b of this.room.colliders) {
            if (b.off || x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z) {
                continue;
            }
            const top = colTop(b, x, z);
            if (top <= y + 0.35 && top > best) {
                best = top;
            }
        }
        return best;
    },

    groundAt(x, z) {
        const nav = this.nav;
        if (!nav) {
            return 0;
        }
        return nav.raw[nav.cell(x, z)];
    },

    updateDebris(dt) {
        for (let i = this.debris.length - 1; i >= 0; i--) {
            const d = this.debris[i];
            const m = d.mesh;
            d.t += dt;
            if (!d.settled) {
                d.vel.y -= GRAV * Twists.gravity() * dt;
                const nx = m.position.x + d.vel.x * dt;
                const nz = m.position.z + d.vel.z * dt;
                if (this.groundAt(nx, nz) > m.position.y + 0.15) {
                    d.vel.x *= -0.4;
                    d.vel.z *= -0.4;
                } else {
                    m.position.x = nx;
                    m.position.z = nz;
                }
                m.position.y += d.vel.y * dt;
                m.rotation.x += d.spin.x * dt;
                m.rotation.y += d.spin.y * dt;
                m.rotation.z += d.spin.z * dt;
                const g = this.groundAt(m.position.x, m.position.z) + 0.03;
                if (m.position.y < g) {
                    m.position.y = g;
                    if (d.vel.y < -2) {
                        d.vel.y *= -0.28;
                        d.vel.x *= 0.5;
                        d.vel.z *= 0.5;
                        d.spin.multiplyScalar(0.5);
                    } else {
                        d.settled = true;
                    }
                }
            }
            if (d.t > d.life) {
                const k = d.t - d.life;
                m.position.y -= dt * (0.12 + k * 0.25);
                m.scale.multiplyScalar(1 - dt * 0.35);
                if (k > 2) {
                    this.junk.remove(m);
                    this.debris.splice(i, 1);
                }
            }
        }
    }
};

const CommFX = {
    init() {
        this.group = new THREE.Group();
        this.group.name = 'hive-comms';
        scene.add(this.group);
        this.ringGeo = new THREE.RingGeometry(0.88, 1, 56);
        this.list = [];
    },

    mat(color, opacity) {
        return new THREE.MeshBasicMaterial({
            color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
        });
    },

    ring(pos, color, radius, dur = 0.8) {
        const m = new THREE.Mesh(this.ringGeo, this.mat(color, 0.9));
        m.position.copy(pos);
        m.scale.setScalar(0.2);
        this.group.add(m);
        this.list.push({ kind: 'ring', obj: m, t: 0, dur, radius });
    },

    thread(a, b, color, travel = 0.38) {
        const N = 30;
        const mid = a.clone().lerp(b, 0.5);
        mid.y += a.distanceTo(b) * 0.22 + 0.5;
        const curve = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
        const g = new THREE.BufferGeometry().setFromPoints(curve.getPoints(N - 1));
        g.setDrawRange(0, 0);
        const line = new THREE.Line(g, new THREE.LineBasicMaterial({
            color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false
        }));
        line.frustumCulled = false;
        this.group.add(line);
        this.list.push({ kind: 'thread', obj: line, t: 0, dur: travel + 0.55, travel, curve, N, color: new THREE.Color(color) });
    },

    ribbon(pts, w0, w1, color) {
        const n = pts.length;
        const pos = new Float32Array(n * 2 * 3);
        const idx = [];
        for (let i = 0; i < n; i++) {
            const a = pts[Math.max(0, i - 1)];
            const b = pts[Math.min(n - 1, i + 1)];
            let sx = -(b.z - a.z);
            let sz = b.x - a.x;
            const l = Math.hypot(sx, sz) || 1;
            const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
            sx = sx / l * w;
            sz = sz / l * w;
            const p = pts[i];
            pos.set([p.x + sx, p.y, p.z + sz, p.x - sx, p.y, p.z - sz], i * 6);
            if (i < n - 1) {
                const k = i * 2;
                idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.setDrawRange(0, 0);
        const m = new THREE.Mesh(g, this.mat(color, 1));
        m.frustumCulled = false;
        m.renderOrder = 2;
        this.group.add(m);
        return { mesh: m, tris: idx.length, pts };
    },

    floorPath(a, b, wobble, seed) {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        const px = -dz / len;
        const pz = dx / len;
        const n = Math.max(6, Math.round(len / 0.3));
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            const w = Math.sin(t * Math.PI) * (Math.sin(t * 9 + seed) * wobble + Math.sin(t * 23 + seed * 2) * wobble * 0.35);
            const x = a.x + dx * t + px * w;
            const z = a.z + dz * t + pz * w;
            pts.push(new THREE.Vector3(x, Enemies.groundAt(x, z) + 0.035, z));
        }
        return pts;
    },

    vine(from, to, color, grow = 0.45) {
        const seed = Math.random() * 10;
        const main = this.floorPath(from, to, 0.35, seed);
        const parts = [Object.assign(this.ribbon(main, 0.26, 0.1, color), { start: 0, grow })];
        for (let i = 0; i < 4; i++) {
            const at = 0.15 + Math.random() * 0.7;
            const p = main[Math.floor(at * (main.length - 1))];
            const dir = Math.atan2(to.x - from.x, to.z - from.z) + (Math.random() < 0.5 ? 1 : -1) * (0.6 + Math.random() * 0.7);
            const len = 0.6 + Math.random() * 1.2;
            const end = new THREE.Vector3(p.x + Math.sin(dir) * len, 0, p.z + Math.cos(dir) * len);
            parts.push(Object.assign(this.ribbon(this.floorPath(p, end, 0.12, seed + i), 0.13, 0.01, color), { start: at * grow, grow: grow * 0.5 }));
        }
        this.list.push({ kind: 'vine', parts, t: 0, dur: grow + 1.2, grow, color: new THREE.Color(color) });
    },

    update(dt) {
        for (let i = this.list.length - 1; i >= 0; i--) {
            const f = this.list[i];
            f.t += dt;
            const u = Math.min(1, f.t / f.dur);
            if (f.kind === 'vine') {
                const fade = f.t < f.grow + 0.4 ? 1 : 1 - (f.t - f.grow - 0.4) / (f.dur - f.grow - 0.4);
                for (const p of f.parts) {
                    const g = clamp01((f.t - p.start) / p.grow);
                    const e = 1 - (1 - g) * (1 - g);
                    p.mesh.geometry.setDrawRange(0, Math.floor(e * p.tris / 6) * 6);
                    p.mesh.material.opacity = Math.max(0, fade);
                    if (g > 0 && g < 1 && p.start === 0) {
                        const tip = p.pts[Math.min(p.pts.length - 1, Math.floor(e * (p.pts.length - 1)))];
                        Enemies.fx.emit(tip.x, tip.y + 0.05, tip.z, (Math.random() - 0.5) * 0.8, 0.6 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8, f.color, 0.5, 0.5, 2);
                    }
                }
                if (f.t >= f.dur) {
                    for (const p of f.parts) {
                        this.group.remove(p.mesh);
                        p.mesh.geometry.dispose();
                        p.mesh.material.dispose();
                    }
                    this.list.splice(i, 1);
                }
                continue;
            }
            if (f.kind === 'ring') {
                const e = 1 - Math.pow(1 - u, 3);
                f.obj.scale.setScalar(0.2 + (f.radius - 0.2) * e);
                f.obj.quaternion.copy(camera.quaternion);
                f.obj.material.opacity = 0.9 * (1 - u) * (1 - u);
            } else {
                const head = Math.min(1, f.t / f.travel);
                const hi = Math.ceil(head * (f.N - 1)) + 1;
                const lo = head < 1 ? Math.max(0, hi - Math.floor(f.N * 0.45)) : Math.min(f.N, Math.floor((f.t - f.travel) / (f.dur - f.travel) * f.N));
                f.obj.geometry.setDrawRange(lo, Math.max(0, hi - lo));
                f.obj.material.opacity = head < 1 ? 1 : 1 - u * 0.6;
                if (head < 1) {
                    const p = f.curve.getPoint(head);
                    Enemies.fx.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, f.color, 0.45, 0, 2);
                }
            }
            if (f.t >= f.dur) {
                this.drop(f);
                this.list.splice(i, 1);
            }
        }
    },

    drop(f) {
        this.group.remove(f.obj);
        f.obj.material.dispose();
        if (f.kind === 'thread') {
            f.obj.geometry.dispose();
        }
    },

    clear() {
        if (!this.list) {
            return;
        }
        for (const f of this.list) {
            if (f.kind === 'vine') {
                for (const p of f.parts) {
                    this.group.remove(p.mesh);
                    p.mesh.geometry.dispose();
                    p.mesh.material.dispose();
                }
            } else {
                this.drop(f);
            }
        }
        this.list.length = 0;
    }
};

// ---- enemy projectiles and area effects, shared by every enemy type

// Thrown and lobbed things with gravity (a Hoardmane's rocks, slime globs and bombs). The host flies
// them, checks them against the room and the players in `Enemies.targets`, and sends `f` (fired:
// id, kind, start, velocity, thrower id) and `x` (hit: id, kind, point). Gameplay happens only in the
// kind's `hit`, on the host, so every bit of damage still goes through `Players.hurt`. Guests fly a
// copy from the same start and velocity, for the looks only, and burst it when the `x` arrives.
// A kind is registered once:
//   EnemyShots.register(kind, {
//       radius, gravity (times GRAV), life (seconds before it bursts by itself), spin,
//       mesh(),               what is drawn (a new Object3D; shared geometry and materials)
//       trail(p, dt),         looks while flying, every client
//       burst(p, point),      looks when it hits, every client
//       hit(p, point, player) host only: what it does; `player` is the one it hit directly, or null
//   })
// `p.data` holds the thrower's numbers for that one shot (host only). Shots have stable ids.
const EnemyShots = {
    kinds: {},
    list: [],
    next: 1,
    group: null,

    register(kind, def) {
        def.kind = kind;
        this.kinds[kind] = def;
    },

    init() {
        // Not under `Game.room.group`, so player shots pass through projectiles.
        this.group = new THREE.Group();
        this.group.name = 'enemy-shots';
        scene.add(this.group);
    },

    // Host: throw one. `by` is the enemy that threw it.
    fire(kind, from, vel, by, data) {
        const def = this.kinds[kind];
        if (!def || Enemies.puppets) {
            return null;
        }
        const p = this.make(def, this.next++, from, vel, by ? by.id : 0);
        p.data = data || {};
        const r = v => Math.round(v * 100) / 100;
        Enemies.emit(['f', p.id, kind, r(from.x), r(from.y), r(from.z), r(vel.x), r(vel.y), r(vel.z), p.by]);
        return p;
    },

    make(def, id, from, vel, by) {
        const p = {
            id, def, kind: def.kind, by, t: 0, done: false, wait: 0, data: {},
            pos: from.clone(), prev: from.clone(), vel: vel.clone(),
            mesh: def.mesh ? def.mesh() : null,
            // A thrower's `def.shotScale` makes everything it throws bigger (looks and hit radius).
            scale: 1,
            // Cosmetic tumble.
            spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(def.spin || 0)
        };
        const src = by ? Enemies.get(by) : null;
        if (src && src.def.shotScale) {
            p.scale = src.def.shotScale;
            if (p.mesh) {
                p.mesh.scale.multiplyScalar(p.scale);
            }
        }
        if (p.mesh) {
            p.mesh.position.copy(from);
            this.group.add(p.mesh);
        }
        this.list.push(p);
        return p;
    },

    update(dt) {
        for (let i = this.list.length - 1; i >= 0; i--) {
            const p = this.list[i];
            if (this.step(p, dt)) {
                this.drop(p);
                this.list.splice(i, 1);
            }
        }
    },

    // One frame of flight, in short sub-steps so fast throws cannot pass through a player or a
    // thin wall. Returns true when the shot is finished.
    step(p, dt) {
        const def = p.def;
        p.t += dt;
        if (p.done) {
            // A guest's copy that landed first waits (still drawn) for the host's `x`.
            p.wait += dt;
            if (p.wait > 1.2) {
                this.burstAt(p, p.pos);
                return true;
            }
            return false;
        }
        const host = !Enemies.puppets;
        const g = GRAV * (def.gravity === undefined ? 1 : def.gravity);
        const n = Math.max(1, Math.ceil(p.vel.length() * dt / 0.2));
        const h = dt / n;
        for (let s = 0; s < n; s++) {
            p.prev.copy(p.pos);
            p.vel.y -= g * h;
            p.pos.addScaledVector(p.vel, h);
            const who = host ? this.hitPlayer(p) : null;
            const wall = !who && this.hitRoom(p);
            if (who || wall || p.t > (def.life || 6)) {
                if (wall) {
                    p.pos.copy(p.prev);
                }
                if (!host) {
                    p.done = true;
                    break;
                }
                this.impact(p, who);
                return true;
            }
        }
        const m = p.mesh;
        if (m) {
            m.position.copy(p.pos);
            m.rotation.x += p.spin.x * dt;
            m.rotation.y += p.spin.y * dt;
            m.rotation.z += p.spin.z * dt;
        }
        if (def.trail && !p.done) {
            def.trail(p, dt);
        }
        return false;
    },

    // A player's body is a vertical capsule from the feet to the eyes.
    hitPlayer(p) {
        const r = (p.def.radius || 0.3) * p.scale + CONFIG.radius;
        for (const T of Enemies.targets) {
            const top = T.pos.y + (T.crouching ? CONFIG.crouch.eye : CONFIG.eye);
            const y = clampN(p.pos.y, T.pos.y + 0.25, top);
            const dx = p.pos.x - T.pos.x;
            const dy = p.pos.y - y;
            const dz = p.pos.z - T.pos.z;
            if (dx * dx + dy * dy + dz * dz < r * r) {
                return T;
            }
        }
        return null;
    },

    hitRoom(p) {
        const room = Enemies.room;
        if (!room) {
            return true;
        }
        const r = (p.def.radius || 0.3) * p.scale * 0.8;
        const q = p.pos;
        if (q.y - r <= 0) {
            return true;
        }
        const B = room.bounds;
        if (B && (q.y > B.H + 1 || Math.abs(q.x) > B.W + 1 || Math.abs(q.z) > B.L + 8)) {
            return true;
        }
        for (const b of room.colliders) {
            if (!b.off && q.x + r > b.min.x && q.x - r < b.max.x && q.z + r > b.min.z && q.z - r < b.max.z &&
                q.y + r > b.min.y && q.y - r < colTop(b, q.x, q.z)) {
                return true;
            }
        }
        return false;
    },

    impact(p, who) {
        const r = v => Math.round(v * 100) / 100;
        Enemies.emit(['x', p.id, p.kind, r(p.pos.x), r(p.pos.y), r(p.pos.z)]);
        this.burstAt(p, p.pos);
        if (p.def.hit) {
            p.def.hit(p, p.pos, who);
        }
    },

    burstAt(p, point) {
        if (p.def.burst) {
            p.def.burst(p, point);
        }
    },

    // Guests: `f` starts a copy, `x` bursts it where the host says it hit.
    fromNet(ev) {
        const def = this.kinds[ev[2]];
        if (!def) {
            return;
        }
        const v = (a, b, c) => new THREE.Vector3(+a || 0, +b || 0, +c || 0);
        const id = ev[1];
        const i = this.list.findIndex(p => p.id === id);
        if (ev[0] === 'f') {
            if (i < 0) {
                this.make(def, id, v(ev[3], ev[4], ev[5]), v(ev[6], ev[7], ev[8]), ev[9] | 0);
            }
            return;
        }
        const point = v(ev[3], ev[4], ev[5]);
        if (i < 0) {
            this.burstAt({ id, def, kind: def.kind, pos: point, vel: new THREE.Vector3(), data: {} }, point);
            return;
        }
        const p = this.list[i];
        p.pos.copy(point);
        this.burstAt(p, point);
        this.drop(p);
        this.list.splice(i, 1);
    },

    drop(p) {
        if (p.mesh && p.mesh.parent) {
            p.mesh.parent.remove(p.mesh);
        }
    },

    clear() {
        for (const p of this.list) {
            this.drop(p);
        }
        this.list.length = 0;
        this.next = 1;
    }
};

// Lingering area effects on the floor (a gas cloud, a spore burst's haze, a slime puddle). The host
// spawns them, sends `z` (id, kind, position, radius, duration) and works out what they do to the
// players in `Enemies.targets`: an optional `burst` of damage when it appears (less toward the edge:
// `falloff` 0.5 = half at the edge), damage over time (`dps`, dealt every `tick` seconds) and a slow
// (`slow`: [speed multiplier, seconds], refreshed every tick while inside). All of it goes through
// `Players.hurt` and `Players.slow`. Every client draws its own copy. A kind is registered once:
//   Hazards.register(kind, { radius, dur, height, tick, dps, burst, falloff, push, slow,
//       grow: [start size 0..1, seconds to full size],
//       look: { type: 'cloud' | 'puddle' | 'mesh', color, color2, puffs, size, opacity, rise, spores,
//               mesh() (type 'mesh': a new Object3D, shared materials), draw(obj, z, dt) } })
// A trap (`trigger: true`): armed after `arm` seconds, it springs on the first player to step inside
// (`Hazards.spring`: `snapDmg` through `Players.hurt`, `snapSlow` [k, seconds] through `Players.slow`),
// sends `q` (id) so every copy springs, and is gone `linger` seconds later. `z.sprung` is when.
const Hazards = {
    kinds: {},
    list: [],
    next: 1,
    group: null,

    register(kind, def) {
        def.kind = kind;
        this.kinds[kind] = def;
    },

    init() {
        this.group = new THREE.Group();
        this.group.name = 'enemy-hazards';
        scene.add(this.group);
        // A soft, lumpy puff for cloud particles.
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const ctx = c.getContext('2d');
        for (const [x, y, r, a] of [[32, 32, 30, 0.55], [24, 27, 16, 0.35], [41, 36, 15, 0.3], [30, 42, 13, 0.25]]) {
            const g = ctx.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, `rgba(255,255,255,${a})`);
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 64, 64);
        }
        this.tex = new THREE.CanvasTexture(c);
        this.disc = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
        this.rim = new THREE.RingGeometry(0.78, 1, 28).rotateX(-Math.PI / 2);
    },

    // Host: spawn one at `pos`, dropped onto the floor below it.
    spawn(kind, pos, o = {}) {
        const def = this.kinds[kind];
        if (!def || Enemies.puppets) {
            return null;
        }
        const radius = o.radius || def.radius;
        const dur = o.dur || def.dur;
        const y = Enemies.floorAt(pos.x, pos.y + 0.3, pos.z);
        const z = this.make(def, this.next++, pos.x, y, pos.z, radius, dur);
        const r = v => Math.round(v * 100) / 100;
        Enemies.emit(['z', z.id, kind, r(z.pos.x), r(z.pos.y), r(z.pos.z), r(radius), r(dur)]);
        if (def.burst) {
            for (const T of Enemies.targets) {
                const d = this.reach(z, T, 1);
                if (d < 0) {
                    continue;
                }
                const dir = new THREE.Vector3(T.pos.x - z.pos.x, 0, T.pos.z - z.pos.z);
                if (dir.lengthSq() > 1e-6) {
                    dir.normalize();
                }
                Players.hurt(T, def.burst * (1 - (def.falloff || 0) * d), {
                    from: z.pos, dir, push: def.push || 0, shake: def.shake || 0.3
                });
            }
        }
        return z;
    },

    // How far into the effect a player stands: 0 at the centre, 1 at the edge, -1 outside.
    reach(z, T, grow) {
        const dy = T.pos.y - z.pos.y;
        if (dy < -0.8 || dy > (z.def.height || 2.2)) {
            return -1;
        }
        const d = Math.hypot(T.pos.x - z.pos.x, T.pos.z - z.pos.z) / (z.radius * (grow || z.grow));
        return d <= 1 ? d : -1;
    },

    make(def, id, x, y, zz, radius, dur) {
        const L = def.look || {};
        const z = {
            id, def, kind: def.kind, pos: new THREE.Vector3(x, y, zz), radius, dur, t: 0, tickT: 0,
            grow: def.grow ? def.grow[0] : 1, obj: null, puffs: null, sc: new THREE.Color(L.color2 || L.color || 0xffffff)
        };
        if (L.type === 'mesh') {
            const m = L.mesh();
            m.position.set(x, y + 0.02, zz);
            m.rotation.y = Math.random() * Math.PI * 2;
            z.obj = m;
            z.solid = true;
        } else if (L.type === 'puddle') {
            const mat = new THREE.MeshBasicMaterial({
                color: L.color, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
            });
            const m = new THREE.Mesh(this.disc, mat);
            const rim = new THREE.Mesh(this.rim, new THREE.MeshBasicMaterial({
                color: L.color2 || L.color, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3
            }));
            m.add(rim);
            m.position.set(x, y + 0.03, zz);
            m.rotation.y = Math.random() * Math.PI * 2;
            m.renderOrder = 1;
            z.obj = m;
        } else {
            // A cloud: a handful of big soft puffs drifting around the centre. Cosmetic, so
            // Math.random.
            const n = Math.max(6, Math.round((L.puffs || 24) * DETAIL.particles));
            const col = new Float32Array(n * 3);
            const c1 = new THREE.Color(L.color || 0xffffff);
            const c2 = new THREE.Color(L.color2 || L.color || 0xffffff);
            const c = new THREE.Color();
            z.puffs = [];
            for (let k = 0; k < n; k++) {
                z.puffs.push({ a: Math.random() * Math.PI * 2, r: Math.sqrt(Math.random()), h: Math.random(), sp: (Math.random() - 0.5) * 0.7, ph: Math.random() * 6.3 });
                c.copy(c1).lerp(c2, Math.random());
                col[k * 3] = c.r;
                col[k * 3 + 1] = c.g;
                col[k * 3 + 2] = c.b;
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
            g.setAttribute('color', new THREE.BufferAttribute(col, 3));
            const pts = new THREE.Points(g, new THREE.PointsMaterial({
                size: L.size || 1.6, map: this.tex, transparent: true, opacity: 0, depthWrite: false, vertexColors: true
            }));
            pts.position.set(x, y, zz);
            pts.frustumCulled = false;
            pts.renderOrder = 3;
            z.obj = pts;
        }
        this.group.add(z.obj);
        this.list.push(z);
        this.draw(z, 0);
        return z;
    },

    update(dt) {
        const host = !Enemies.puppets;
        for (let i = this.list.length - 1; i >= 0; i--) {
            const z = this.list[i];
            const def = z.def;
            z.t += dt;
            z.grow = def.grow ? Math.min(1, def.grow[0] + (1 - def.grow[0]) * z.t / def.grow[1]) : 1;
            if (host && def.trigger && z.sprung === undefined && z.t >= (def.arm || 0)) {
                for (const T of Enemies.targets) {
                    if (this.reach(z, T) >= 0) {
                        this.spring(z, T);
                        break;
                    }
                }
            }
            if (host && (def.dps || def.slow)) {
                z.tickT -= dt;
                if (z.tickT <= 0) {
                    const tick = def.tick || 0.5;
                    z.tickT += tick;
                    for (const T of Enemies.targets) {
                        if (this.reach(z, T) < 0) {
                            continue;
                        }
                        if (def.dps) {
                            Players.hurt(T, def.dps * tick, { shake: 0.04 });
                        }
                        if (def.slow) {
                            Players.slow(T, def.slow[0], def.slow[1]);
                        }
                    }
                }
            }
            this.draw(z, dt);
            if (z.t >= z.dur) {
                this.drop(z);
                this.list.splice(i, 1);
            }
        }
    },

    // A trap goes off on a player (host), or on a guest's copy when the `q` arrives (T null).
    spring(z, T) {
        const def = z.def;
        z.sprung = z.t;
        z.dur = Math.min(z.dur, z.t + (def.linger || 0.8));
        if (!T) {
            return;
        }
        Enemies.emit(['q', z.id]);
        if (def.snapDmg) {
            Players.hurt(T, def.snapDmg, { from: z.pos, shake: 0.6 });
        }
        if (def.snapSlow) {
            Players.slow(T, def.snapSlow[0], def.snapSlow[1]);
        }
    },

    draw(z, dt) {
        const L = z.def.look || {};
        if (z.solid) {
            if (L.draw) {
                L.draw(z.obj, z, dt);
            }
            return;
        }
        const fade = Math.max(0, Math.min(1, z.t / 0.35) * Math.min(1, (z.dur - z.t) / Math.min(1.2, z.dur * 0.4)));
        const R = z.radius * z.grow;
        z.obj.material.opacity = (L.opacity || 0.5) * fade;
        if (z.puffs) {
            const arr = z.obj.geometry.attributes.position.array;
            const H = (z.def.height || 2.2) * 0.55;
            for (let k = 0; k < z.puffs.length; k++) {
                const q = z.puffs[k];
                q.a += q.sp * dt;
                const rr = q.r * R * 0.8;
                arr[k * 3] = Math.sin(q.a) * rr;
                arr[k * 3 + 1] = 0.3 + q.h * H + Math.sin(z.t * 1.3 + q.ph) * 0.12 + (L.rise || 0) * z.t;
                arr[k * 3 + 2] = Math.cos(q.a) * rr;
            }
            z.obj.geometry.attributes.position.needsUpdate = true;
            z.obj.material.size = (L.size || 1.6) * (0.55 + 0.45 * z.grow);
        } else {
            z.obj.scale.setScalar(R);
            z.obj.children[0].material.opacity = Math.min(1, (L.opacity || 0.5) * 1.4) * fade;
        }
        if (L.spores && fade > 0.3 && Math.random() < dt * L.spores) {
            const a = Math.random() * Math.PI * 2;
            const r = Math.sqrt(Math.random()) * R;
            Enemies.fx.emit(z.pos.x + Math.sin(a) * r, z.pos.y + 0.1 + Math.random() * (L.type === 'puddle' ? 0.1 : 1.4), z.pos.z + Math.cos(a) * r,
                (Math.random() - 0.5) * 0.3, 0.25 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3, z.sc, 1.1, -0.1, 1);
        }
    },

    fromNet(ev) {
        if (ev[0] === 'q') {
            const z = this.list.find(q => q.id === ev[1]);
            if (z && z.sprung === undefined) {
                this.spring(z, null);
            }
            return;
        }
        const def = this.kinds[ev[2]];
        if (!def || this.list.some(z => z.id === ev[1])) {
            return;
        }
        this.make(def, ev[1], +ev[3] || 0, +ev[4] || 0, +ev[5] || 0, +ev[6] || def.radius, +ev[7] || def.dur);
    },

    drop(z) {
        this.group.remove(z.obj);
        if (z.solid) {
            return;
        }
        z.obj.material.dispose();
        if (z.puffs) {
            z.obj.geometry.dispose();
        } else {
            z.obj.children[0].material.dispose();
        }
    },

    clear() {
        for (const z of this.list) {
            this.drop(z);
        }
        this.list.length = 0;
        this.next = 1;
    }
};

const DevView = {
    init(hud) {
        this.labels = document.createElement('div');
        this.labels.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:11px/1.3 monospace;color:#fff';
        hud.appendChild(this.labels);
        this.panel = document.createElement('div');
        this.panel.style.cssText = 'position:fixed;right:12px;top:calc(12px + var(--perf-r, 0px) + var(--clock-h, 0px));pointer-events:none;font:12px/1.4 monospace;color:#9effc9;background:#000b;padding:6px 9px;border-radius:4px;white-space:pre';
        hud.appendChild(this.panel);
        this.group = new THREE.Group();
        this.group.name = 'dev-overlay';
        scene.add(this.group);
        this.mats = {
            calm: new THREE.LineBasicMaterial({ color: 0x46ffc8, transparent: true, opacity: 0.45 }),
            sus: new THREE.LineBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.7 }),
            hunt: new THREE.LineBasicMaterial({ color: 0xff3b4e, transparent: true, opacity: 0.5 }),
            path: new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false }),
            up: new THREE.MeshBasicMaterial({ color: 0xff8a1e, depthTest: false }),
            down: new THREE.MeshBasicMaterial({ color: 0xc07cff, depthTest: false }),
            seen: new THREE.MeshBasicMaterial({ color: 0xff3b4e, wireframe: true, depthTest: false }),
            guess: new THREE.MeshBasicMaterial({ color: 0xffa22e, wireframe: true, depthTest: false }),
            goal: new THREE.MeshBasicMaterial({ color: 0x6fd3ff, wireframe: true, depthTest: false })
        };
        this.marker = new THREE.OctahedronGeometry(0.35);
        this.arrow = new THREE.ConeGeometry(0.16, 0.42, 8);
        this.cols = {
            path: new THREE.Color(0x6fd3ff),
            stairs: new THREE.Color(0x7dff7a),
            climb: new THREE.Color(0xff8a1e),
            drop: new THREE.Color(0xc07cff)
        };
        this.cones = {};
        this.packMarks = [];
        this.show(false);
    },

    show(on) {
        this.on = on;
        this.group.visible = on;
        this.labels.style.display = on ? '' : 'none';
        this.panel.style.display = on ? '' : 'none';
    },

    coneGeo(half) {
        const key = half.toFixed(3);
        if (!this.cones[key]) {
            const pts = [new THREE.Vector3(0, 0, 0)];
            for (let i = 0; i <= 24; i++) {
                const a = -half + (2 * half * i) / 24;
                pts.push(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)));
            }
            this.cones[key] = new THREE.BufferGeometry().setFromPoints(pts);
        }
        return this.cones[key];
    },

    rig(e) {
        if (e.dev) {
            return e.dev;
        }
        const cfg = e.def.brain;
        // No sight cone for one that does not look for players (the doll's puppet).
        const cone = new THREE.LineLoop(this.coneGeo(cfg.cone || 0), this.mats.calm);
        cone.visible = !!cfg.cone;
        cone.renderOrder = 999;
        const pg = new THREE.BufferGeometry();
        pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(256 * 3), 3));
        pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(256 * 3), 3));
        const path = new THREE.LineSegments(pg, this.mats.path);
        path.frustumCulled = false;
        path.renderOrder = 999;
        const goal = new THREE.Mesh(this.marker, this.mats.goal);
        goal.scale.setScalar(0.5);
        this.group.add(cone, path, goal);
        const arrows = [];
        for (let i = 0; i < 4; i++) {
            const m = new THREE.Mesh(this.arrow, this.mats.up);
            m.renderOrder = 1000;
            m.visible = false;
            arrows.push(m);
            this.group.add(m);
        }
        const label = document.createElement('div');
        label.style.cssText = 'position:absolute;transform:translate(-50%,-100%);white-space:pre;text-align:left;background:#000b;padding:3px 6px;border-radius:3px;border-left:3px solid #46ffc8';
        this.labels.appendChild(label);
        e.dev = { cone, path, goal, label, arrows };
        return e.dev;
    },

    drop(e) {
        const d = e.dev;
        if (!d) {
            return;
        }
        this.group.remove(d.cone, d.path, d.goal, ...d.arrows);
        if (d.extra) {
            this.group.remove(...d.extra);
        }
        d.path.geometry.dispose();
        d.label.remove();
        e.dev = null;
    },

    reset() {
        for (const m of this.packMarks) {
            this.group.remove(m.seen, m.guess);
        }
        this.packMarks.length = 0;
        this.labels.innerHTML = '';
    },

    drawPath(e, d, nav, now) {
        const geo = d.path.geometry;
        const pos = geo.attributes.position.array;
        const col = geo.attributes.color.array;
        const C = this.cols;
        let n = 0;
        let ai = 0;
        const seg = (x0, y0, z0, x1, y1, z1, c) => {
            if (n + 6 > pos.length) {
                return;
            }
            pos[n] = x0;
            pos[n + 1] = y0 + 0.15;
            pos[n + 2] = z0;
            pos[n + 3] = x1;
            pos[n + 4] = y1 + 0.15;
            pos[n + 5] = z1;
            for (let k = 0; k < 6; k += 3) {
                col[n + k] = c.r;
                col[n + k + 1] = c.g;
                col[n + k + 2] = c.b;
            }
            n += 6;
        };
        const arrow = (x, y, z, up) => {
            const m = d.arrows[ai++];
            if (!m) {
                return;
            }
            m.visible = true;
            m.material = up ? this.mats.up : this.mats.down;
            m.rotation.x = up ? 0 : Math.PI;
            m.position.set(x, y + 0.15 + Math.sin(now * 6 + ai) * 0.08, z);
        };
        const a = e.action;
        const mantling = a && a.name === 'mantle';
        let note = '';
        let px = e.pos.x;
        let py = e.pos.y;
        let pz = e.pos.z;
        if (mantling) {
            const phase = ['approach', 'reach', 'pull up', 'mantle', 'stand'][a.phase] || '';
            note = `CLIMBING ${a.H.toFixed(1)}m  (${phase})`;
            seg(px, py, pz, a.A.x, a.oy, a.A.z, C.climb);
            seg(a.A.x, a.oy, a.A.z, a.A.x, a.top, a.A.z, C.climb);
            seg(a.A.x, a.top, a.A.z, a.L.x, a.top, a.L.z, C.climb);
            arrow(a.A.x, a.oy + a.H * 0.5, a.A.z, true);
            px = a.L.x;
            py = a.top;
            pz = a.L.z;
        } else if (a && a.air && a.land) {
            note = `${a.name.toUpperCase()}  (jump)`;
            seg(px, py, pz, a.land.x, a.land.y, a.land.z, a.land.y > py + Nav.STEP ? C.climb : C.drop);
        }
        if (e.dbgCells && (mantling || Math.hypot(e.vel.x, e.vel.z) > 0.05)) {
            let dist = 0;
            let stairs = false;
            for (let i = mantling ? e.dbgCells.length : e.dbgI; i < e.dbgCells.length; i++) {
                const c = e.dbgCells[i];
                const x = nav.cx(c);
                const z = nav.cz(c);
                const y = nav.h[c];
                const dh = y - py;
                if (dh > Nav.STEP) {
                    seg(px, py, pz, px, y, pz, C.climb);
                    seg(px, y, pz, x, y, z, C.climb);
                    arrow(px, py + dh * 0.5, pz, true);
                    if (!note) {
                        note = `next: climb ${dh.toFixed(1)}m in ${dist.toFixed(1)}m`;
                    }
                } else if (dh < -Nav.STEP) {
                    seg(px, py, pz, x, py, z, C.drop);
                    seg(x, py, z, x, y, z, C.drop);
                    arrow(x, y - dh * 0.5, z, false);
                    if (!note) {
                        note = `next: drop ${(-dh).toFixed(1)}m in ${dist.toFixed(1)}m`;
                    }
                } else {
                    const onRamp = nav.ramp[c] && Math.abs(dh) > 0.05;
                    stairs = stairs || onRamp;
                    seg(px, py, pz, x, y, z, onRamp ? C.stairs : C.path);
                }
                dist += Math.hypot(x - px, z - pz);
                px = x;
                py = y;
                pz = z;
            }
            if (!note && stairs) {
                note = 'route: stairs';
            }
        }
        for (; ai < d.arrows.length; ai++) {
            d.arrows[ai].visible = false;
        }
        geo.setDrawRange(0, n / 3);
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
        return note;
    },

    draw(E, now) {
        const w = innerWidth;
        const h = innerHeight;
        const nav = E.nav;
        for (const e of E.list) {
            if (e.dead) {
                continue;
            }
            const d = this.rig(e);
            const cfg = e.def.brain;
            d.cone.position.set(e.pos.x, e.pos.y + 0.06, e.pos.z);
            d.cone.rotation.y = e.yaw;
            d.cone.scale.setScalar(cfg.sight || 1);
            d.cone.material = e.engaged ? this.mats.hunt : e.alert > 0.05 ? this.mats.sus : this.mats.calm;

            E.enterLayer(e);
            const note = this.drawPath(e, d, nav, now);
            E.enterLayer(null);
            d.goal.visible = e.goalSet;
            d.goal.position.set(e.goal.x, e.goal.y + 0.4, e.goal.z);
            if (e.devDraw) {
                // A type's own markers (`d.extra`, removed by `drop`).
                e.devDraw(d, this, now);
            }

            _ev.set(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z).project(camera);
            if (_ev.z > 1 || !e.onScreen) {
                d.label.style.display = 'none';
                continue;
            }
            d.label.style.display = '';
            d.label.style.left = ((_ev.x + 1) / 2 * w) + 'px';
            d.label.style.top = ((1 - _ev.y) / 2 * h) + 'px';
            d.label.style.borderLeftColor = e.engaged ? '#ff3b4e' : e.alert > 0.05 ? '#ffd34d' : '#46ffc8';
            const txt = e.debugText(now);
            const lines = e.pos.distanceTo(Players.local.pos) < 12 ? txt : txt.split('\n').slice(0, 2).join('\n');
            d.label.textContent = note ? lines + '\n' + note : lines;
            d.label.style.zIndex = String(1000 - Math.round(e.pos.distanceTo(Players.local.pos)));
        }

        let k = 0;
        for (const id in E.minds) {
            for (const p of E.minds[id].packs) {
                const tr = p.mem.freshest();
                if (!tr) {
                    continue;
                }
                let m = this.packMarks[k];
                if (!m) {
                    m = { seen: new THREE.Mesh(this.marker, this.mats.seen), guess: new THREE.Mesh(this.marker, this.mats.guess) };
                    this.group.add(m.seen, m.guess);
                    this.packMarks.push(m);
                }
                m.seen.visible = m.guess.visible = true;
                m.seen.position.copy(tr.pos).y += 1;
                p.mem.predict(tr, now, m.guess.position).y += 1;
                m.seen.rotation.y = m.guess.rotation.y = now * 2;
                k++;
            }
        }
        for (; k < this.packMarks.length; k++) {
            this.packMarks[k].seen.visible = this.packMarks[k].guess.visible = false;
        }

        E.perf.t -= 1 / 60;
        if (E.perf.t <= 0) {
            E.perf.t = 0.25;
            const alive = E.list.filter(e => !e.dead);
            let meshes = 0;
            if (alive[0]) {
                alive[0].root.traverse(o => {
                    if (o.isMesh) {
                        meshes++;
                    }
                });
            }
            this.panel.textContent =
                `DEV MODE  (\` hides overlay)\n` +
                `fps ${E.perf.fps.toFixed(0)}   enemy AI+anim ${E.perf.ms.toFixed(2)} ms\n` +
                `enemies ${alive.length}   meshes/enemy ${meshes}   packs ${Object.values(E.minds).reduce((a, m) => a + m.packs.length, 0)}\n` +
                Threat.devText() + '\n' +
                `red = last seen   orange = predicted   blue = path/goal\n` +
                `path: green = stairs   orange ^ = climb   purple v = drop`;
        }
    }
};
