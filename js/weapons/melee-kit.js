// Shared bits for the rough melee weapons (the wrench, and the aim and hits of the twin swords, which
// have their own poses): a one-handed horizontal swing that alternates forehand / backhand, a small aim assist so a swing near an enemy connects,
// a blade trail and scrape sparks. A def is built with `MeleeKit.def({...})`; its own keys win.
//   arcs: { rest, wind, end }: [rot x, y, z, pos x, y, z] of the model (order YXZ, model +y is the
//         blade / handle direction, grip at the model's origin). A backhand swaps wind and end.
//   assist: degrees either side of the crosshair an enemy within reach still gets hit.
const MeleeKit = {
    base: {
        melee: true,
        replayAtSwing: true,
        noise: 10,
        sprintYaw: 0.3,
        hands: { right: 'grip' },
        assist: 28,
        arcs: {
            rest: [-0.5, 0.1, 0.25, 0, 0, 0],
            wind: [-1.2, -1.3, -0.1, 0.1, 0.1, 0.04],
            end: [-1.3, 1.2, 0.2, -0.32, 0.06, -0.08]
        },

        init(w) {
            const d = w.data;
            d.combo = 0;
            d.lastSwing = -99;
            d.v = new THREE.Vector3();
            d.v2 = new THREE.Vector3();
            d.pose = [0, 0, 0, 0, 0, 0];
            // Weapon.pose copies the rest rotation back every frame, order included.
            const m = w.parts.model;
            m.rotation.order = 'YXZ';
            m.userData.rest.r.order = 'YXZ';
            m.userData.prev.q.setFromEuler(m.rotation);
            if (this.initExtra) {
                this.initExtra(w);
            }
        },

        isSwing(mode) {
            return mode === 'swingL' || mode === 'swingR';
        },

        fireOpts(w) {
            const d = w.data;
            if (w.time - d.lastSwing > 1 / this.stats.rate + 0.8) {
                d.combo = 0;
            }
            const mode = d.combo % 2 ? 'swingR' : 'swingL';
            d.combo++;
            d.lastSwing = w.time;
            return { mode };
        },

        // The crosshair trace, or failing that the nearest enemy within reach and `assist` degrees
        // of the aim with nothing solid in between (the hammer's line of sight test).
        onTrace(w, shot) {
            const H = Weapons.get('hammer');
            const first = shot.hits && shot.hits[0];
            if (w.remote) {
                if (first && !H.enemyOf(first.object)) {
                    H.scrape(w, first);
                }
                shot.hits = [];
                return;
            }
            if (first && H.enemyOf(first.object)) {
                return;
            }
            const o = shot.origin;
            const range = this.stats.range * Twists.reach(this);
            const cos = Math.cos(this.assist * Math.PI / 180);
            let best = null;
            let bestD = Infinity;
            for (const e of Enemies.list) {
                if (e.dead || e.friend) {
                    continue;
                }
                const to = w.data.v.set(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z).sub(o);
                const dist = to.length();
                if (dist - e.radius > range || dist >= bestD || dist < 1e-3) {
                    continue;
                }
                if (to.multiplyScalar(1 / dist).dot(shot.aim) < cos && dist > e.radius + 0.4) {
                    continue;
                }
                const h = H.losHit(w, o, e);
                if (h && h.distance <= range + e.radius + 0.4) {
                    best = h;
                    bestD = dist;
                }
            }
            if (best) {
                shot.hits = [best];
            } else if (first) {
                H.scrape(w, first);
            }
        },

        // Model pose for this frame: rest, or the swing laid over it.
        meleePose(w, out) {
            const K = WeaponKit;
            const A = this.arcs;
            const f = w.fireT;
            const cycle = 1 / w.stats.rate;
            const H = w.stats.hitDelay;
            for (let i = 0; i < 6; i++) {
                out[i] = A.rest[i];
            }
            if (w.state !== 'ready' || f >= cycle || !this.isSwing(w.lastMode)) {
                return out;
            }
            const back = w.lastMode === 'swingR';
            const from = back ? A.end : A.wind;
            const to = back ? A.wind : A.end;
            // Wind up, then a sweep whose middle (straight ahead) lands on the hit.
            const a = K.e('outCubic', f, 0, Math.max(0.04, H - 0.07));
            const b = K.e('inOutSine', f, Math.max(0.04, H - 0.07), H + 0.07);
            const r = K.e('inOutCubic', f, H + 0.12, cycle);
            for (let i = 0; i < 6; i++) {
                let v = K.lerp(A.rest[i], from[i], a);
                v = K.lerp(v, to[i], b);
                out[i] = K.lerp(v, A.rest[i], r);
            }
            return out;
        },

        pose(w, dt) {
            const m = w.parts.model;
            const p = this.meleePose(w, w.data.pose);
            m.rotation.x += p[0];
            m.rotation.y += p[1];
            m.rotation.z += p[2];
            m.position.x += p[3];
            m.position.y += p[4];
            m.position.z += p[5];
            if (this.poseExtra) {
                this.poseExtra(w, dt);
            }
        },

        handPose(w, H) {
            H.left.hide();
            const f = w.fireT;
            const hd = w.stats.hitDelay;
            if (w.state === 'ready' && this.isSwing(w.lastMode)) {
                H.right.squeeze(0.2 * WeaponKit.hump(f, hd - 0.1, hd + 0.2));
            }
        },

        effects(w, dt) {
            const K = WeaponKit;
            const P = w.parts;
            const f = w.fireT;
            const hd = w.stats.hitDelay;
            if (w.state !== 'ready' || !this.isSwing(w.lastMode) || f < hd * 0.5 || f > hd + 0.12 || !P.tip) {
                return;
            }
            const n = w.fx.rate('trail', 110, dt);
            for (let i = 0; i < n; i++) {
                const p = w.localPos(P.tip, [0, -K.rand(0, this.trailLen || 0.3), 0]);
                w.fx.emit({ pos: p, vel: K.sphereDir().multiplyScalar(0.03), life: K.rand(0.15, 0.3), size: 0.004, sizeEnd: 0.001, color: i % 3 ? this.color : 0xffffff, opacity: 0.55, drag: 4 });
            }
        }
    },

    def(o) {
        return Object.assign({}, this.base, o);
    }
};
